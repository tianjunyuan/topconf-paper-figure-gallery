// Run against the local launcher. Isolated mock tab, never use a signed-in profile.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const {mkdirSync}=require('node:fs')
const path=require('node:path')
const origin='http://127.0.0.1:'+require('../../.local/instance.json').port
const dest=path.resolve('.local/forge-acceptance')
mkdirSync(dest,{recursive:true})
const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900"><rect x="0" y="0" width="1600" height="900" fill="#ffffff"/><rect x="150" y="120" width="220" height="110" fill="#99eeee"/><text x="180" y="180" font-size="30">Mock</text></svg>'
const scene={canvas:{width:1280,height:720},nodes:[{id:'bg',type:'rect',x:0,y:0,w:1280,h:720,fill:'#ffffff'},{id:'box',type:'rect',x:100,y:100,w:440,h:210,fill:'#99eeee'},{id:'label',type:'text',x:110,y:105,w:120,h:60,text:'Mock',fontSize:32,fill:'#121212'}]}
const layout={layout:'Left to right',elements:'Three blocks',palette:['#123456'],hierarchy:'Overview then detail',representative:[1],imageRefIds:[1],refinedPrompt:'Clean research diagram.'}
;(async()=>{
 const browser=await chromium.launch({channel:'msedge'})
 const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1540,height:990}})
 page.setDefaultTimeout(10000)
 const errors=[],events=[],leaks=[]
 let stage='models',pixel
 page.on('pageerror',e=>errors.push(e.message.slice(0,130)))
 await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url())
   if(u.origin===origin&&!u.pathname.startsWith('/official/')){
     if(req.headers().authorization||u.pathname.startsWith('/__personal/'))leaks.push('local')
     return route.continue()
   }
   const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,content-type'}
   if(req.method()==='OPTIONS')return route.fulfill({headers,status:204})
   const auth=req.headers().authorization
   if(!['https://api.openai.com','https://mock.invalid',origin].includes(u.origin)){
     if(auth||req.method()==='POST')leaks.push('unexpected host')
     return route.abort()
   }
   const compat=u.hostname==='mock.invalid'
   if(auth!=='Bearer '+(compat?'sample-B':'sample-A'))leaks.push('credential mix')
   const api=u.pathname.replace(/^\/(v1|official)\//,'')
   events.push([stage,api])
   const respond=json=>route.fulfill({headers,json})
   if(api==='models')return respond({data:(compat?['fake-vision','fake-image']:['gpt-6-luna','gpt-image-2.6-flare']).map(id=>({id}))})
   const raw=req.postDataBuffer().toString('latin1')
   if(api==='images/edits'){
     if(!raw.includes('name="image[]"')||!raw.includes('1280x720'))errors.push('bad multipart')
     return respond({data:[{b64_json:pixel}]})
   }
   const body=JSON.parse(req.postData())
   const data=body.input||body.messages
   const parts=data.flatMap(x=>Array.isArray(x.content)?x.content:[])
   if(stage==='pdf'&&!parts.some(x=>x.type==='input_file'))errors.push('PDF absent')
   const n=parts.filter(x=>['image_url','input_image'].includes(x.type)).length
   const analyzing=n===4&&!events.some(e=>e[0]===stage&&e[2]==='4 refs')
   const text=stage==='pdf'?JSON.stringify({selectedSections:[{section:'Method',summary:'Mock summary'}],figurePrompt:'Mock paper'}):
     analyzing?JSON.stringify(layout):stage==='svg'?svg:JSON.stringify(scene)
   if(analyzing)events.at(-1).push('4 refs')
   return respond(api==='responses'?{status:'completed',output:[{type:'message',content:[{type:'output_text',text}]}]}:{choices:[{finish_reason:'stop',message:{content:text}}]})
 })
 try{
  await page.goto(origin+'/forge/')
  await page.waitForSelector('#provider option[value="openai"]',{state:'attached'})
  assert.equal(await page.inputValue('#provider'),'openai')
  assert.equal(await page.locator('#provider option').count(),5)
  await page.screenshot({path:path.join(dest,'original.png')})
  await page.fill('#key','sample-A')
  await page.click('#refreshModels')
  await page.waitForFunction(()=>document.querySelector('#parserCatalogStatus').textContent.includes('2'))
  assert.equal(await page.evaluate(()=>Object.values(localStorage).some(v=>v.includes('sample-A'))),false)
  stage='pdf'
  await page.setInputFiles('#pdfFile',{name:'example.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n%%EOF')})
  await page.waitForSelector('#contentModeHint[data-state="success"]',{state:'attached'})
  console.log('Original PDF and catalog PASS')
  await page.fill('#paper','Robot learning and planning')
  await page.click('#searchBtn')
  await page.waitForSelector('#grid .rc .thumb',{timeout:45000})
  console.log('Local CLIP result cards',await page.locator('#grid .rc').count())
  pixel=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=1280;c.height=720
    const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1280,720);ctx.fillStyle='#99eeee';ctx.fillRect(100,100,440,210)
    ctx.font='32px Arial';ctx.fillStyle='#121212';ctx.fillText('Mock',110,146)
    return c.toDataURL().split(',')[1]
  })
  await page.setInputFiles('#refsUpload',[1,2,3,4].map(i=>({name:'ref'+i+'.png',mimeType:'image/png',buffer:Buffer.from(pixel,'base64')})))
  await page.waitForFunction(()=>!document.querySelector('#refsUploadBtn').disabled)
  await page.click('#passTabs [data-pass=two]')
  stage='svg'
  await page.click('#genBtn')
  await page.waitForFunction(()=>!document.querySelector('#genBtn').disabled)
  await page.waitForFunction(()=>window.__ffExportState?.svg?.includes('Mock'))
  console.log('Two-stage SVG PASS')
  await page.click('#modeTabs [data-mode=image]')
  await page.selectOption('#figureRatio','16:9')
  await page.selectOption('#imageResolution','1K')
  stage='image'
  await page.click('#genBtn')
  await page.waitForFunction(()=>!document.querySelector('#genBtn').disabled)
  await page.waitForFunction(()=>window.__ffExportState?.recon?.audit?.state==='succeeded'&&!window.__ffExportState.reconPending)
  console.log('Two-stage bitmap + automatic native scene PASS')
  for(const ext of ['svg','drawio','pptx','vsdx']){
    await page.click('#exportActions [data-export='+ext+']')
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('#exportConfirm')])
    await download.saveAs(path.join(dest,'mock.'+ext))
  }
  console.log('Four native exports PASS')
  stage='revision'
  pixel=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=1280;c.height=720
    const ctx=c.getContext('2d');ctx.fillStyle='#9cd1d3';ctx.fillRect(0,0,1280,720)
    ctx.font='32px Arial';ctx.fillStyle='#123456';ctx.fillText('Updated label',110,146)
    return c.toDataURL().split(',')[1]
  })
  const count=await page.locator('.ff-version').count()
  await page.locator('.ff-version [data-modify]').last().click()
  await page.locator('.ff-revision-editor textarea').last().fill('Change the title')
  await page.locator('.ff-revision-editor [data-submit]').last().click()
  await page.waitForFunction(n=>document.querySelectorAll('.ff-version').length>n,count)
  console.log('Revision PASS')
  stage='custom'
  await page.selectOption('#provider','compatible')
  await page.fill('#personalBase','https://mock.invalid/v1')
  assert.equal(await page.inputValue('#key'),'')
  await page.fill('#key','sample-B')
  await page.click('#refreshModels')
  await page.waitForFunction(()=>document.querySelector('#model').value==='fake-image')
  await page.click('#genBtn')
  await page.waitForFunction(()=>!document.querySelector('#genBtn').disabled)
  await page.waitForFunction(()=>window.__ffExportState.recon?.audit?.pinnedModel==='fake-vision'&&!window.__ffExportState.reconPending)
  await page.fill('#personalBase','https://other.invalid/v1')
  assert.equal(await page.inputValue('#key'),'')
  await page.selectOption('#provider','openai')
  assert.equal(await page.inputValue('#key'),'sample-A')
  assert.equal(await page.evaluate(()=>Object.values(localStorage).some(v=>/sample-[AB]/.test(v))),false)
  assert(events.some(e=>e[0]==='custom'&&e[1]==='chat/completions'))
  assert(events.some(e=>e[0]==='revision'&&e[1]==='images/edits'))
  assert.equal(events.filter(e=>e[2]==='4 refs').length,3)
  assert.deepEqual(leaks,[])
  assert.deepEqual(errors,[])
  console.log('Custom Chat, endpoint isolation PASS')
 }catch(e){
   for(const id of ['parseErr','parserCatalogStatus','genErr','reconStatus','refsUploadStatus']){
     const n=page.locator('#'+id)
     if(await n.isVisible())console.log(id,(await n.innerText()).slice(0,200))
   }
   console.log('stage',stage,errors,leaks)
   throw e
 }finally{console.log(events);await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,400));process.exitCode=1})
