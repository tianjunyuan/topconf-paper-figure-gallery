// Loaded before the upstream modules capture their transport. Only the
// per-tab virtual routes can resolve to personal credentials.
import {endpoint} from './api.mjs'
const send=globalThis.fetch.bind(globalThis)
const root=location.origin+'/__personal/'
const routes=new Map()
export function register(profile){
  if(profile.route)routes.delete(profile.route)
  profile.route=root+crypto.randomUUID()
  profile.handle='ff-local-'+crypto.randomUUID()
  routes.set(profile.route,profile)
}
function inputPart(p){
  if(p.type==='text')return {type:'input_text',text:p.text}
  if(p.type==='image_url')return {type:'input_image',image_url:p.image_url.url,detail:['low','high'].includes(p.image_url.detail)?p.image_url.detail:'auto'}
  if(p.type==='file')return {type:'input_file',filename:'paper.pdf',file_data:p.file.file_data}
  throw Error('Unsupported content type')
}
function textRequest(c,path,b){
  const official=c.provider==='openai'
  const responses=path==='responses'||c.protocol==='responses'||(official&&/astra/.test(b.model))
  const body={model:b.model}
  if(official)body.store=false
  const effort=b.reasoning_effort||b.reasoning?.effort
  const reasoning=effort&&(!official||/^(gpt-[56]|o[134])/.test(b.model))
  if(responses){
    body.input=b.input||b.messages.map(m=>({role:m.role,content:Array.isArray(m.content)?m.content.map(inputPart):m.content}))
    if(reasoning)body.reasoning={effort}
    if(b.response_format?.type==='json_object')body.text={format:{type:'json_object'}}
    return ['responses',body]
  }
  body.messages=b.messages
  if(reasoning)body.reasoning_effort=effort
  if(b.response_format)body.response_format=b.response_format
  return ['chat/completions',body]
}
function error(status,detail){
  return Response.json({error:{message:detail}},{status})
}
async function perform(c,path,init){
  const base=endpoint(c.provider,c.base)
  if(!c.key&&c.provider==='openai')return error(401,'API Key required')
  const headers={}
  if(c.key)headers.Authorization='Bearer '+c.key
  const relay=c.provider==='openai'&&c.relay
  if(relay)headers['X-FigureForge']='1'
  let body=init.body,actual=path
  if(path==='chat/completions'||path==='responses'){
    const [target,payload]=textRequest(c,path,JSON.parse(body))
    actual=target
    body=JSON.stringify(payload)
  }else if(path.startsWith('images/')){
    const form=body instanceof FormData
    const params=form?body:JSON.parse(body)
    const model=form?params.get('model'):params.model
    if(c.provider==='openai'&&!/^gpt-image-2\.[56]-(flare|sunburst)(-\d{4}-\d{2}-\d{2})?$/.test(model))
      return error(400,'Select an available GPT Image model')
    if(form)params.delete('stream')
    else{delete params.stream;body=JSON.stringify(params)}
  }else if(path!=='models')return error(403,'Unknown path')
  if(body&&!(body instanceof FormData))headers['Content-Type']='application/json'
  const deadline=AbortSignal.timeout(path==='models'?18000:300000)
  const signal=init.signal?AbortSignal.any([deadline,init.signal]):deadline
  const url=(relay?'/official':base)+'/'+actual
  const res=await send(url,{headers,body,signal,method:path==='models'?'GET':'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'})
  if(!res.ok){
    await res.body?.cancel()
    const reason=({400:'模型或参数不兼容',401:'请检查 API Key',403:'访问受限',404:'请核对地址和模型',429:'请核对余额及速率限制',502:'无法连接上游',504:'请求超时'})[res.status]||'请求失败'
    return error(res.status,actual+' · HTTP '+res.status+' · '+reason)
  }
  if(actual==='responses'&&path==='chat/completions'){
    const d=await res.json()
    const content=d.output_text||d.output?.flatMap(m=>m.content||[]).map(p=>p.text||'').join('')
    if(!content||d.status&&d.status!=='completed')return error(422,'Responses 输出为空或不完整，未重试')
    return Response.json({model:d.model,usage:d.usage,choices:[{finish_reason:'stop',message:{role:'assistant',content}}]})
  }
  return res
}
globalThis.fetch=async function(input,init={}){
  const url=String(input instanceof Request?input.url:input)
  const auth=new Headers(init.headers||(input instanceof Request?input.headers:{})).get('authorization')
  if(!url.startsWith(root)){
    if(auth?.startsWith('Bearer ff-local-'))throw Error('Blocked personal credential outside its route')
    return send(input,init)
  }
  const route=url.slice(0,root.length+36)
  const c=routes.get(route)
  if(!c||auth!=='Bearer '+c.handle||!url.startsWith(route+'/'))return error(403,'接口已更换，请重新选择')
  return perform({...c},url.slice(route.length+1),init)
}
