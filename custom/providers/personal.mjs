import {register} from './transport.mjs'
import {config,official,endpoint,call} from './api.mjs'
const el=id=>document.getElementById(id)
const profiles=new Map()
const personal=p=>['openai','compatible'].includes(p)
const lang=(zh,en)=>window.GAL_I18N?.lang==='en'?en:zh
const efforts=['parseReasoningEffort','visualReasoningEffort','reconReasoningEffort']
let current,customBase='',timer,mode,ratio,providers
const labels={openai:'OpenAI 官方',compatible:'自定义 OpenAI-compatible'}
const imageId=id=>/^gpt-image-2\.[56]-(flare|sunburst)(-\d{4}-\d{2}-\d{2})?$/.test(id)
const textId=id=>/^(gpt-[456]|o[134])/.test(id)&&!/(audio|realtime|image|embed|search|tts|transcrib|codex)/i.test(id)
const status=text=>{el('parserCatalogStatus').textContent=text}
function select(id,role){
  const s=el(id),c=current
  s.disabled=false
  const available=c?.models||[]
  const options=c?.provider==='openai'?available.filter(role==='bitmap'?imageId:textId):available
  const value=c?.[role]||''
  const ids=[...new Set([value,...options].filter(Boolean))]
  s.replaceChildren(...ids.map(v=>new Option(v,v)))
  if(!value)s.prepend(new Option(lang('请选择模型','Select a model'),''))
  s.append(new Option(lang('＋ 手动输入模型 ID','＋ Enter model ID'),'__manual__'))
  s.value=value
  s.dataset.personalRole=role
}
function render(){
  if(!personal(el('provider').value))return
  select('parseModel','paper')
  select('analyzeModel','vision')
  select('model',mode()==='image'?'bitmap':'svg')
  select('reconModel','rebuild')
  if(current){
    providers[current.provider].vision=[current.rebuild,current.svg,current.vision,current.paper].filter(Boolean)
    providers[current.provider].image=[current.bitmap].filter(Boolean)
  }
  ratio()
}
function activate(){
  clearTimeout(timer)
  const p=el('provider').value
  current=null
  status('')
  el('step3CatalogStatus').textContent=''
  for(const id of ['modelWarn','parseModelWarn'])el(id).hidden=true
  el('personalSettings').hidden=!personal(p)
  if(!personal(p)){
    for(const id of ['model','parseModel','analyzeModel','reconModel']){
      delete el(id).dataset.personalRole
      el(id).replaceChildren()
    }
    el('parseReasoningEffort').value=localStorage.getItem('ff_parse_reasoning_effort')||''
    el('visualReasoningEffort').value=localStorage.getItem('ff_visual_reasoning_effort')||''
    return false
  }
  const open=p==='openai',base=el('personalBase')
  base.readOnly=open
  base.value=open?official:customBase
  el('personalRelayRow').hidden=!open
  el('useRelay').checked=false
  for(const id of ['infistarSignup','nonelinearSignup','relayRow','customModelRow','parseCustomModelRow','corsNote','baseHint'])el(id).hidden=true
  try{
    const real=endpoint(p,base.value)
    const name=p+' '+real
    if(!profiles.has(name)){
      const next=config(p,real)
      register(next)
      profiles.set(name,next)
    }
    current=profiles.get(name)
  }catch{status(lang('请输入 HTTPS 或本机 HTTP 接口地址（含 /v1）','Enter HTTPS or loopback HTTP base including /v1'))}
  el('key').value=current?.key||''
  el('key').disabled=!current
  el('personalProtocol').value=current?.protocol||'chat'
  el('personalRelay').checked=!!current?.relay
  efforts.forEach(id=>el(id).value=current?.[id]||'')
  providers[p].base=current?.route||''
  render()
  return true
}
async function refresh(){
  clearTimeout(timer)
  const c=current,handle=c?.handle
  if(!c)return
  if(!c.key&&c.provider==='openai'){status(lang('请填写官方 API Key','Enter API key'));return}
  status(lang('正在读取账号模型…','Loading models…'))
  try{
    const ids=await call({...c},'models')
    if(current!==c||handle!==c.handle)return
    c.models=ids
    for(const role of ['paper','vision','svg','bitmap','rebuild']){
      if(c[role]&&ids.includes(c[role]))continue
      const isImage=role==='bitmap'
      const match=c.provider==='openai'?(isImage?imageId:textId):id=>/image|flux|dall-e|seedream/i.test(id)===isImage
      c[role]=ids.find(match)||''
    }
    render()
    status(lang('已连接 · '+ids.length+' 个模型，可在下拉框手填 ID','Connected · '+ids.length+' models'))
  }catch(e){
    if(current===c&&handle===c.handle)status(e.message+lang(' · 可手填模型 ID',' · enter a model ID manually'))
  }
}
function install(man,getMode,syncRatio){
  providers=man.providers;mode=getMode;ratio=syncRatio
  for(const [p,label] of Object.entries(labels))providers[p]={label,base:'',cors:true,proto:'oai',chat:[],vision:[],image:[]}
  el('personalBase').oninput=e=>{
    if(current){current.key='';register(current)}
    customBase=e.target.value
    activate()
  }
  el('personalProtocol').onchange=e=>{if(current)current.protocol=e.target.value}
  el('personalRelay').onchange=e=>{if(current)current.relay=e.target.checked}
  el('key').autocomplete='off'
  el('key').addEventListener('input',e=>{
    if(!personal(el('provider').value))return
    e.stopImmediatePropagation()
    if(!current)return
    current.key=e.target.value.replace(/\s/g,'')
    e.target.value=current.key
    register(current)
    providers[current.provider].base=current.route
    current.models=[]
    clearTimeout(timer)
    status('')
    if(current.key)timer=setTimeout(refresh,850)
  },true)
  el('refreshModels').addEventListener('click',e=>{
    if(!personal(el('provider').value))return
    e.stopImmediatePropagation();refresh()
  },true)
  for(const id of ['model','parseModel','analyzeModel','reconModel',...efforts]){
    el(id).addEventListener('change',e=>{
      if(!personal(el('provider').value))return
      e.stopImmediatePropagation()
      if(!current)return
      const s=e.target,k=s.dataset.personalRole
      if(!k){current[id]=s.value;return}
      const v=s.value==='__manual__'?prompt(lang('输入模型 ID','Model ID'),current[k]||'')?.trim():s.value
      if(v&&!/\s/.test(v))current[k]=v
      render()
    },true)
  }
  function translate(){
    for(const [p,zh] of Object.entries(labels)){
      const opt=el('provider').querySelector('option[value="'+p+'"]')
      if(opt)opt.textContent=lang(zh,p==='openai'?'OpenAI official':'Custom OpenAI-compatible')
    }
    el('personalHint').textContent=lang('密钥仅保存在当前页。云端操作可能计费，位图生成后将自动整图识别。','Key stays in this tab. Bitmap generation also calls the recognition model. Charges may apply.')
    el('proxyLabel').textContent=lang('使用本地代理（跨域受限时）','Local proxy for CORS')
    if(current)render()
  }
  document.addEventListener('langchange',translate)
  queueMicrotask(translate)
}
export const personalAPI={install,activate,render,active:()=>personal(el('provider').value),
  key(){
    if(!personal(el('provider').value))return el('key').value
    if(!current||current.provider!==el('provider').value||current.key!==el('key').value.replace(/\s/g,''))return ''
    return (current.key||current.provider==='compatible')?current.handle:''
  },
  image:id=>!!id&&current?.bitmap===id,
  base:()=>current?.base||'',
  responses:()=>current?.protocol==='responses'||current?.provider==='openai'
}
