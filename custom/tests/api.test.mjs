import {test} from 'node:test'
import assert from 'node:assert/strict'
import {app,exporters,root} from '../local-server/server.mjs'
import {localForge} from '../local-server/forge.mjs'
import {execFileSync} from 'node:child_process'
test('Native UI hooks retain original steps, no private credential read by upstream requests',()=>{
  for(const [name,source] of localForge(root)){
    const html=name.endsWith('.html')
    if(html){
      for(const id of ['provider','personalBase','genBtn','refsUpload','exportConfirm','reconBtn'])assert(source.includes('id="'+id+'"'))
      assert(!source.includes("$('#key').value"))
      assert(source.includes('direct-whole-image-v1'))
      assert(!source.includes('href="/custom/"'))
    }
    const input=html?source.split('<script type="module">')[1].split('</script>')[0]:source
    execFileSync(process.execPath,['--check','--input-type=module'],{input})
  }
})
import {config,endpoint,official,call,plan} from '../providers/api.mjs'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
const profile=()=>({...config('openai',official),key:randomUUID()})
const ref='data:image/png;base64,YQ=='
test('API destinations, model and provider isolation',()=>{
  for(const bad of ['http://bad.test/v1','https://user@bad.test','https://example.org/v1?x=y','file:///foo'])assert.throws(()=>endpoint('compatible',bad))
  assert.throws(()=>endpoint('openai','https://other.test/v1'))
  const c=profile()
  assert.throws(()=>plan({...c,bitmap:c.paper},'bitmap','a'))
  assert.throws(()=>plan({...c,vision:c.bitmap},'vision','a'))
  assert.throws(()=>plan({...c,models:['no']},'paper','a'))
  assert.equal(config('compatible','http://localhost:5000/v1').key,'')
})
test('PDF, multi-reference vision, SVG and editable vector requests',async()=>{
  const c={...profile(),effort:'medium'}
  const pdf='data:application/pdf;base64,JVBERg=='
  const [path,body]=plan(c,'paper','paper',[],pdf)
  assert.equal(path,'responses')
  assert.equal(body.input[0].content[1].file_data,pdf)
  assert.equal(body.reasoning.effort,'medium')
  assert.equal(body.store,false)
  assert.equal(plan(c,'vision','one',[ref,ref])[1].input[0].content.length,3)
  const other={...config('compatible','https://mock.invalid/v1'),vision:'custom-vision'}
  const [chat,p]=plan(other,'vision','v',[ref])
  assert.equal(chat,'chat/completions')
  assert.equal(p.messages[0].content[1].image_url.url,ref)
  for(const role of ['svg','rebuild']){
    assert.equal(await call(c,role,'s',[ref],'',async url=>{
      assert.equal(url,official+'/responses')
      return Response.json({output:[{content:[{text:'<svg/>'}]}]})
    }),'<svg/>')
  }
})
test('generation vs edits, no legacy response_format',()=>{
  const [path,data]=plan(profile(),'bitmap','a')
  assert.equal(path,'images/generations')
  assert(!('response_format' in data))
  const [edit,form]=plan(profile(),'bitmap','b',[ref,ref])
  assert.equal(edit,'images/edits')
  assert.equal(form.getAll('image[]').length,2)
})
test('account list and failed requests never probe or resubmit',async()=>{
  let n=0
  const send=async (url,options)=>{
    n++
    assert.equal(options.redirect,'error')
    if(options.method==='GET')return Response.json({data:[{id:'a'},{id:'a'}]})
    return new Response(null,{status:429})
  }
  assert.deepEqual(await call(profile(),'models',null,[],null,send),['a'])
  await assert.rejects(call(profile(),'bitmap','test',[],null,send),/429/)
  assert.equal(n,2)
  await call({...profile(),relay:true},'models',null,[],null,async (url,opts)=>{
    assert.equal(url,'/official/models')
    assert.equal(opts.headers['X-FigureForge'],'1')
    return Response.json({data:[{id:'a'}]})
  })
})
test('loopback: static allowlist, origin, redirects, SSE, upload, timeout',async t=>{
  const headers={'X-FigureForge':'1',Authorization:'Bearer '+randomUUID()}
  let sent=0
  const s=app({timeout:100,transport:async(url,opts)=>{
    sent++
    assert(url.startsWith(official+'/'))
    assert.equal(opts.redirect,'error')
    if(url.endsWith('/models'))return Response.json({data:[]})
    if(url.endsWith('/responses'))return new Response('data: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}})
    if(url.endsWith('/edits')){
      let raw=''
      for await(const chunk of opts.body)raw+=chunk
      assert.match(raw,/name="image\[\]"/)
      return Response.json({ok:true})
    }
    await new Promise((_,fail)=>opts.signal.addEventListener('abort',()=>fail(opts.signal.reason)))
  }})
  s.listen(0,'127.0.0.1');await once(s,'listening');t.after(()=>s.close())
  const u='http://127.0.0.1:'+s.address().port
  for(const path of ['/.git/config','/.env','/.local/instance.json','/custom/local-server/server.mjs','/official/https://example.org','/official/models?x=1','/_stop']){
    assert([403,404].includes((await fetch(u+path,{headers})).status))
  }
  assert.equal((await fetch(u+'/official/models',{headers:{...headers,origin:'https://example.org'}})).status,403)
  for(const path of ['/','/custom/','/forge/','/custom/exporters.mjs','/official/models']){
    assert.equal((await fetch(u+path,{headers})).status,200)
  }
  const post=(path,body)=>fetch(u+'/official/'+path,{method:'POST',body,headers})
  const json=new Blob(['{}'],{type:'application/json'})
  assert.match(await (await post('responses',json)).text(),/DONE/)
  assert.equal((await post('images/edits',plan(profile(),'bitmap','a',[ref])[1])).status,200)
  assert.equal((await post('chat/completions',json)).status,504)
  assert.equal(sent,4)
  assert.match(exporters(),/function parseSvgScene/)
})
