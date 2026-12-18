export const official='https://api.openai.com/v1'
export const defaults={openai:official,compatible:'',infistar:'https://infistar.cc/v1',nonelinear:'https://api.nonelinear.com.cn/v1'}
export const roles=['paper','vision','svg','bitmap','rebuild']
export function endpoint(provider,raw){
  if(provider!=='compatible'){
    if(!Object.hasOwn(defaults,provider)||raw!==defaults[provider])throw Error('Invalid provider URL')
    return raw
  }
  let u
  try{u=new URL(raw)}catch{throw Error('Invalid Base URL')}
  if(u.username||u.password||u.hash||u.search||u.hostname==='api.openai.com'||
    !(u.protocol==='https:'||u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)))
    throw Error('Use HTTPS or local HTTP, without credentials, query or fragment')
  return u.href.replace(/\/+$/,'')
}
export function config(provider,base){
  const open=provider==='openai'
  return {provider,base:endpoint(provider,base),key:'',protocol:open?'responses':'chat',effort:'',models:[],
    ...Object.fromEntries(roles.map(k=>[k,!open?'':k==='bitmap'?'gpt-image-2.6-flare':'gpt-6-luna']))}
}
export function plan(c,role,prompt='',images=[],pdf=''){
  if(role==='models')return ['models']
  const model=c[role]?.trim()
  if(!roles.includes(role)||!model)throw Error('Choose a model ID · '+role)
  const open=c.provider==='openai'
  if(open&&c.models.length&&!c.models.includes(model))throw Error('Model missing from account list · '+model)
  if(role==='bitmap'){
    if(open&&!/^gpt-image-2\.[56]-(flare|sunburst)(-\d{4}-\d{2}-\d{2})?$/.test(model))throw Error('Choose a supported GPT Image model')
    if(!images.length)return ['images/generations',{model,prompt}]
    const data=new FormData()
    data.set('model',model);data.set('prompt',prompt)
    images.forEach((img,i)=>{
      const [meta,b64]=img.split(',')
      const type=meta.slice(5,-7)
      if(!['image/png','image/jpeg','image/webp'].includes(type))throw Error('PNG, JPEG or WebP required')
      data.append('image[]',new Blob([Uint8Array.from(atob(b64),x=>x.charCodeAt(0))],{type}),'ref'+i+'.'+type.split('/')[1])
    })
    return ['images/edits',data]
  }
  if(open&&/^(gpt-image|dall-e|text-embedding|whisper|tts|omni-moderation)|audio|realtime|transcribe/.test(model))throw Error('Choose a text or vision model')
  const useResponses=c.protocol==='responses'||open&&(/astra/.test(model)||!!pdf)
  const effort=c.effort&&(!open||/^gpt-6(-luna|\.1-terra|\.3-astra)/.test(model))?c.effort:null
  if(useResponses){
    const content=[{type:'input_text',text:prompt},...images.map(image_url=>({type:'input_image',image_url}))]
    if(pdf)content.push({type:'input_file',filename:'paper.pdf',file_data:pdf})
    return ['responses',{model,input:[{role:'user',content}],...(open&&{store:false}),...(effort&&{reasoning:{effort}})}]
  }
  const content=[{type:'text',text:prompt},...images.map(url=>({type:'image_url',image_url:{url}}))]
  if(pdf)content.push({type:'file',file:{filename:'paper.pdf',file_data:pdf}})
  return ['chat/completions',{model,messages:[{role:'user',content:content.length===1?prompt:content}],...(open&&{store:false}),...(effort&&{reasoning_effort:effort})}]
}
export async function call(c,role,prompt,images,pdf,send=fetch){
  const base=endpoint(c.provider,c.base)
  const [path,payload]=plan(c,role,prompt,images,pdf)
  const local=c.provider==='openai'&&c.relay===true
  if(!c.key&&c.provider!=='compatible')throw Error('API Key required')
  const headers={}
  if(c.key)headers.Authorization='Bearer '+c.key
  if(local)headers['X-FigureForge']='1'
  const multipart=payload instanceof FormData
  if(payload&&!multipart)headers['Content-Type']='application/json'
  const url=(local?'/official':base)+'/'+path
  const signal=AbortSignal.timeout(payload?300000:18000)
  let data
  try{
    const res=await send(url,{method:payload?'POST':'GET',headers,body:multipart?payload:JSON.stringify(payload),
      credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal})
    if(!res.ok){
      const hint=({400:'model or parameters',401:'API Key',403:'permission or region',404:'Base URL or model',413:'file size',429:'quota or rate limit',502:'network or upstream',504:'timeout'})[res.status]||'service'
      throw Error('HTTP '+res.status+' · '+path+' · '+hint)
    }
    data=await res.json()
  }catch(err){
    if(err.message.startsWith('HTTP '))throw err
    throw Error(path+' · '+(signal.aborted?'timeout':err instanceof SyntaxError?'invalid JSON':'network / CORS')+' · no retry')
  }
  if(role==='models'){
    const ids=[...new Set((data.data||data.models||[]).map(m=>typeof m==='string'?m:m.id).filter(x=>typeof x==='string'&&x))].sort()
    if(!ids.length)throw Error('Empty /models')
    return ids
  }
  if(role==='bitmap'){
    const img=data.data?.[0]?.b64_json
    if(!img)throw Error('Images API requires b64_json')
    return 'data:image/png;base64,'+img
  }
  const text=data.output_text||data.output?.flatMap(x=>x.content||[]).map(x=>x.text||'').join('')||data.choices?.[0]?.message?.content
  if(!text||data.status==='incomplete'||data.choices?.[0]?.finish_reason==='length')throw Error('Empty or incomplete response')
  return text
}
