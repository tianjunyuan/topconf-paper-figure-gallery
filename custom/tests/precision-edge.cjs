// Synthetic square fixture based on forge/test-reconstruction-browser.cjs.
// Runs in an isolated Edge profile. All nonlocal requests are intercepted.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {once}=require('node:events')
const {mkdirSync}=require('node:fs')
const path=require('node:path')
const dest=path.resolve('.local/precision-acceptance')
mkdirSync(dest,{recursive:true})
const items=[0,1,2].map(i=>({id:'i'+i,kind:'shape',description:'Colored square '+i,x:i*100+30,y:30,w:20,h:20,text:null,expectedCount:null,colors:[{role:'fill',value:'#123456'}]}))
const rect=(item,r={x:0,y:0})=>({type:'rect',x:item.x-r.x,y:item.y-r.y,w:20,h:20,fill:'#123456',stroke:'none'})
const bg={id:'panel',type:'rect',x:0,y:0,w:300,h:100,fill:'#ffffff',stroke:'none'}
const scene={canvas:{width:300,height:100},nodes:[bg,...items.map(item=>rect(item))]}
let scenario='direct',calls=[],checks=0,patches=0
function model(prompt){
  if(scenario==='direct'){calls.push('single');return scene}
  if(prompt.startsWith('Inspect ONLY the original')){
    calls.push('inventory')
    return {canvas:{width:300,height:100,units:'source-pixels'},items,layers:[],connections:[],uncertainties:[]}
  }
  if(prompt.includes('This is ONE native-resolution ORIGINAL region')){
    calls.push('region')
    return {nodes:[{...bg,id:'blank',w:1,h:1}]}
  }
  if(prompt.includes('INDEPENDENT WHOLE-IMAGE ACCEPTANCE GATE')){
    calls.push('inspect');checks++
    const catalog=JSON.parse(prompt.split(' Existing catalog: ')[1])
    const match=item=>catalog.nodes.find(n=>n.fill==='#123456'&&Math.abs(n.x-item.x)<1)
    const missing=items.filter(i=>!match(i))
    const passed=!missing.length
    return {wholeImageAcceptable:passed,summary:passed?'All squares match':'Missing squares',
      coverage:[{region:'all',missingGroups:passed?[]:['squares']}],complete:passed,inventoryComplete:true,
      unlistedSourceItems:[],uncertainties:[],evidence:items.map(item=>({itemId:item.id,status:match(item)?'passed':'failed',
      nodeIds:match(item)?[match(item).id]:[],reason:'Compared squares'})),
      defects:passed?[]:[{x:missing[0].x-5,y:25,w:missing.at(-1).x-missing[0].x+30,h:30,reason:'Missing colored squares',kind:'shape',objectIds:[]}]}
  }
  if(prompt.includes('Diagnose ONLY clearly visible residual')){
    calls.push('compare');return {complete:true,defects:[]}
  }
  if(prompt.includes('Return STRICT JSON {"operations"')){
    calls.push('patch');patches++
    const region=JSON.parse(prompt.split(' sourceRegion: ')[1].split(' defects: ')[0])
    const changes=scenario==='reject'?[]:scenario==='one'?items:scenario==='three'?[items[patches-1]]:patches===1?items.slice(0,2):items.slice(2)
    return {operations:changes.map(item=>({op:'add',node:rect(item,region)})),uncertainties:[]}
  }
  calls.push('layout')
  return {regions:[0,1,2].map(i=>({id:'r'+i,x:i*100,y:0,w:100,h:100})),nodes:[bg]}
}
;(async()=>{
  const {app}=await import('../local-server/server.mjs')
  const server=app({transport:async()=>{throw Error('External transport disabled')}})
  server.listen(0,'127.0.0.1');await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  const b=await chromium.launch({channel:'msedge'})
  const p=await b.newPage({serviceWorkers:'block',viewport:{width:1390,height:960}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(12000)
  await p.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url())
    if(u.origin===origin)return route.continue()
    if(u.origin!=='https://api.openai.com')return route.abort()
    const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,content-type'}
    if(req.method()==='OPTIONS')return route.fulfill({headers,status:204})
    if(u.pathname==='/v1/models')return route.fulfill({headers,json:{data:[{id:'gpt-6-luna'},{id:'gpt-image-2.6-flare'}]}})
    assert.equal(u.pathname,'/v1/responses')
    if(scenario==='error'){calls.push('429');return route.fulfill({headers,status:429,json:{}})}
    if(scenario==='stop'){calls.push('cancel');return}
    const part=req.postDataJSON().input[1].content.find(c=>c.type==='input_text')
    const output=model(part.text)
    return route.fulfill({headers,json:{status:'completed',output_text:JSON.stringify(output)}})
  })
  const state=()=>p.evaluate(()=>{
    const a=window.__ffApiAudit?.reconstruction,s=window.__ffExportState
    return {state:a?.state,rounds:a?.repairRounds,requests:a?.requestCount,quality:s.recon?.qualityState,
      validation:a?.finalValidation?.state,squares:s.scene?.nodes.filter(n=>n.fill==='#123456').length,
      mode:document.querySelector('#ffRecognitionMode').value,status:document.querySelector('#reconStatus').textContent.slice(0,230)}
  })
  try{
    await p.goto(origin+'/forge/')
    await p.waitForSelector('#provider option[value=openai]',{state:'attached'})
    assert.equal(await p.inputValue('#ffRecognitionMode'),'direct')
    await p.fill('#key','synthetic')
    await p.click('#refreshModels')
    await p.waitForFunction(()=>document.querySelector('#parserCatalogStatus').textContent.includes('2'))
    const img=await p.evaluate(()=>{
      const c=document.createElement('canvas');c.width=300;c.height=100
      const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,300,100)
      ctx.fillStyle='#123456';for(let i=0;i<3;i++)ctx.fillRect(i*100+30,30,20,20)
      return c.toDataURL().split(',')[1]
    })
    await p.setInputFiles('#exportBitmapUpload',{name:'sample.png',mimeType:'image/png',buffer:Buffer.from(img,'base64')})
    await p.waitForSelector('#reconBtn:enabled')
    async function run(name,rounds=2,limit=48){
      scenario=name;calls=[];checks=0;patches=0
      if(name!=='direct'){
        await p.selectOption('#ffRecognitionMode','precision')
        await p.selectOption('#ffRounds',String(rounds))
        await p.selectOption('#ffLimit',String(limit))
      }
      if(name==='two')await p.locator('#card4').screenshot({path:path.join(dest,'options.png')})
      if(name==='stop'){
        const wait=p.waitForRequest(r=>r.url().endsWith('/responses')&&r.method()==='POST')
        await p.click('#reconBtn');await wait;await p.click('#stopReconBtn')
      }else await p.click('#reconBtn')
      await p.waitForFunction(()=>!window.__ffExportState.reconPending)
      const s=await state()
      console.log(name,JSON.stringify(s))
      assert.equal(s.mode,'direct')
      if(name!=='direct')assert.equal(s.requests,calls.length)
      return s
    }
    assert.equal((await run('direct')).squares,3);assert.deepEqual(calls,['single'])
    let s=await run('two')
    assert.equal(s.squares,3);assert.equal(s.rounds,2);assert.equal(patches,2);assert.equal(checks,3)
    assert.equal(s.validation,'passed');assert.equal(s.quality,'needs-review')
    await p.locator('#card4').screenshot({path:path.join(dest,'complete.png')})
    for(const ext of ['svg','pptx','vsdx','drawio']){
      await p.click('#exportActions [data-export='+ext+']')
      const [download]=await Promise.all([p.waitForEvent('download'),p.click('#exportConfirm')])
      await download.saveAs(path.join(dest,'squares.'+ext))
    }
    s=await run('error');assert.equal(s.squares,3);assert.equal(calls.length,1);assert.equal(s.state,'interrupted')
    s=await run('stop');assert.equal(s.squares,3);assert.equal(calls.length,1);assert.equal(s.state,'cancelled')
    s=await run('cap',2,12);assert.equal(s.squares,3);assert.equal(calls.length,12);assert.equal(s.state,'interrupted')
    s=await run('one',3);assert.equal(s.squares,3);assert.equal(s.rounds,1);assert.equal(s.validation,'passed')
    await p.setInputFiles('#exportBitmapUpload',{name:'second.png',mimeType:'image/png',buffer:Buffer.from(img,'base64')})
    await p.waitForFunction(()=>document.querySelector('#exportInputStatus').textContent.includes('second.png'))
    s=await run('limit',1);assert.equal(s.squares,2);assert.equal(s.rounds,1);assert.equal(s.validation,'failed')
    s=await run('reject',3);assert.equal(patches,1);assert.equal(s.squares,2)
    s=await run('three',3);assert.equal(s.rounds,3);assert.equal(patches,3);assert.equal(s.validation,'passed');assert.equal(s.squares,3)
    assert.deepEqual(errors,[])
    console.log('PASS: single, two and three repairs, four exports, 429, stop, cap, early acceptance, single-round limit and no improvement')
  }catch(e){console.log('Details',await state(),calls,errors);throw e}
  finally{await b.close();server.close();server.closeAllConnections()}
})().catch(e=>{console.error(e.message.slice(0,420));process.exitCode=1})
