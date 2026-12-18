import {defaults,endpoint,config,roles,call} from './providers/api.mjs'
import {find} from './providers/search.mjs'
import {parseSvgScene,buildNativePptx,zipStore,sceneToDrawio,sceneToVsdxFiles} from './exporters.mjs'
const $=id=>document.getElementById(id)
const say=text=>$('status').textContent=text
const val=id=>$(id).value.trim()
const set=(id,value)=>{ $(id).hidden=false;$(id).value=value }
const labels=['论文解析|Paper','视觉理解|Vision','SVG 生成|SVG','位图生成|Bitmap','可编辑重建|Reconstruction']
roles.forEach((role,i)=>{
  const label=document.createElement('label'),name=document.createElement('span'),input=document.createElement('input')
  ;[name.textContent,name.dataset.en]=labels[i].split('|')
  input.id=role+'Model';input.setAttribute('list',role==='bitmap'?'imageList':'list')
  input.autocomplete='off';input.placeholder='Model ID'
  label.append(name,input);$('roles').append(label)
})
let en=localStorage.getItem('ff.local.language')==='en'
const t=(zh,eng)=>en?eng:zh
function language(){
  document.documentElement.lang=t('zh-CN','en')
  for(const n of document.querySelectorAll('[data-en]')){
    n.dataset.zh??=n.textContent
    n.textContent=t(n.dataset.zh,n.dataset.en)
  }
  $('lang').textContent=t('EN','中文')
  $('revision').placeholder=t('修改要求…','Changes to the image…')
  $('prompt').placeholder=t('描述要画的内容、版式和语言…','Describe content, layout and language…')
}
$('lang').onclick=()=>{en=!en;localStorage.setItem('ff.local.language',en?'en':'zh');language()}
language()
let current,refs=[],bitmap='',vector='',urls=[]
const profiles=new Map()
function catalog(){
  const ids=current?.models||[]
  for(const name of ['list','imageList']){
    const items=current?.provider==='openai'?ids.filter(id=>/^gpt-image-2\.[56]-/.test(id)===(name==='imageList')):ids
    $(name).replaceChildren(...items.map(id=>new Option(id,id)))
  }
  $('connection').textContent=ids.length?ids.length+t(' 个模型 · 可手填 ID',' models · manual ID supported'):''
}
function restore(){
  const provider=val('provider')
  $('base').readOnly=provider!=='compatible'
  if($('base').readOnly)$('base').value=defaults[provider]
  const base=val('base')
  current=null
  try{
    const id=provider+' '+endpoint(provider,base)
    if(!profiles.has(id))profiles.set(id,config(provider,base))
    current=profiles.get(id)
  }catch{}
  $('transport').hidden=provider!=='openai'
  $('relay').value=current?.relay?'local':'direct'
  $('key').value=current?.key||''
  $('key').disabled=!current
  for(const k of roles)$(k+'Model').value=current?.[k]||''
  $('protocol').value=current?.protocol||'chat'
  $('effort').value=current?.effort||''
  catalog()
}
$('relay').onchange=()=>{if(current)current.relay=val('relay')==='local'}
let compatible=''
$('provider').onchange=()=>{if(val('provider')==='compatible')$('base').value=compatible;restore();say('')}
$('base').oninput=()=>{if(current)current.key='';compatible=val('base');restore();say('')}
$('key').oninput=()=>{if(current){current.key=val('key');current.models=[];catalog()}}
for(const k of [...roles,'effort','protocol']){
  $(roles.includes(k)?k+'Model':k).oninput=e=>{if(current)current[k]=e.target.value.trim()}
}
if(new URLSearchParams(location.search).get('provider')==='compatible')$('provider').value='compatible'
restore()
function run(id,fn){
  $(id).onclick=async()=>{
    $('desk').disabled=true
    say(t('处理中…','Working…'))
    try{say(await fn()||t('已完成','Done'))}
    catch(err){say(t('未完成 · ','Failed · ')+err.message)}
    finally{$('desk').disabled=false}
  }
}
function invoke(...args){
  if(!current||current.provider!==val('provider')||current.base!==endpoint(val('provider'),val('base')))throw Error('Check Base URL')
  return call({...current,key:val('key')},...args)
}
run('models',async()=>{
  currentCheck()
  current.models=await invoke('models')
  for(const k of roles){
    const ids=current.models
    if(current.provider==='openai'&&!ids.includes(current[k])){
      const best=ids.find(id=>(k==='bitmap'?/^gpt-image-2\.[56]-(flare|sunburst)$/:/^gpt-6(-luna|\.1-terra|\.3-astra)$/).test(id))
      $(k+'Model').value=current[k]=best||''
    }
  }
  catalog()
  return 'GET /models · '+$('connection').textContent
})
function currentCheck(){if(!current)throw Error('Invalid Base URL')}
function dataURL(file){
  if(file.size>45*1024**2)throw Error('File > 45 MiB')
  return new Promise((ok,fail)=>{
    const reader=new FileReader()
    reader.onload=()=>ok(reader.result);reader.onerror=()=>fail(Error('File read error'))
    reader.readAsDataURL(file)
  })
}
function tile(src,title,action){
  const btn=document.createElement('button'),img=new Image()
  img.src=src;img.alt=title;btn.title=title;btn.append(img)
  btn.onclick=async()=>{try{await action()}catch(e){say(e.message)}}
  return btn
}
function display(){
  $('refs').replaceChildren(...refs.map((src,i)=>tile(src,'× '+(i+1),()=>{refs.splice(i,1);display()})))
}
$('files').onchange=async()=>{
  try{for(const file of $('files').files)refs.push(await dataURL(file));display()}catch(e){say(e.message)}
  $('files').value=''
}
$('clear').onclick=()=>{refs=[];display();$('notes').value='';$('notes').hidden=true}
run('search',async()=>{
  if(!val('query'))throw Error('Enter a query')
  const found=await find(val('query'))
  $('results').replaceChildren(...found.map(f=>{
    const src='/'+f.image
    return tile(src,f.title,async()=>{
      const data=await dataURL(await (await fetch(src)).blob())
      if(!refs.includes(data))refs.push(data)
      display()
    })
  }))
  return t('CLIP 本地检索 · 点击添加参考图','Local CLIP · click to add')
})
run('parse',async()=>{
  const file=$('pdf').files[0]
  if(!file&&!val('prompt'))throw Error('PDF / text required')
  if(file&&file.type!=='application/pdf')throw Error('PDF required')
  set('summary',await invoke('paper','Extract the research question, methods, evidence, quantitative results and uncertainties for a figure. Do not invent results. Use the language of the instructions. '+val('prompt'),[],file?await dataURL(file):''))
})
const brief=()=>[val('prompt'),val('summary'),val('notes')].filter(Boolean).join('\n')
function requireRefs(){if(!refs.length)throw Error(t('请添加参考图','Add references'))}
run('analyse',async()=>{
  requireRefs()
  set('notes',await invoke('vision','Describe each reference separately: layout, visual hierarchy, arrows, typography and color. Use the user language. '+val('prompt'),refs))
})
run('synth',async()=>{
  requireRefs()
  if(!val('notes'))throw Error('Run stage 1 first')
  set('notes',await invoke('vision','Synthesize an original figure plan from the layout analysis and paper. Separate evidence from design choices. '+brief(),refs))
})
const vectorSpec=' Return only valid SVG xmlns="http://www.w3.org/2000/svg" with viewBox. Use editable text, g, rect, ellipse, circle, line, path, polygon, polyline. Use direct presentation attributes. No style, external resources, scripts, images, markers or foreignObject.'
function clean(raw){
  const s=raw.match(/<svg\b[\s\S]*?<\/svg>/i)?.[0]
  if(!s)throw Error('Missing SVG')
  const doc=new DOMParser().parseFromString(s,'image/svg+xml')
  for(const el of doc.querySelectorAll('*')){
    if(el.namespaceURI!=='http://www.w3.org/2000/svg'||!/^(svg|g|text|tspan|rect|ellipse|circle|line|path|polygon|polyline|title|desc)$/.test(el.localName))throw Error('Unsupported SVG element')
    for(const a of [...el.attributes]){
      if(!/^(xmlns|viewBox|width|height|transform|d|points|x[12]?|y[12]?|cx|cy|r[xy]?|fill|stroke|opacity|fill-opacity|stroke-opacity|stroke-width|stroke-dasharray|stroke-linecap|stroke-linejoin|font-size|font-weight|font-style|font-family|text-anchor|dominant-baseline|dx|dy)$/.test(a.name)||/url\s*\(|\\|[<>]/i.test(a.value))el.removeAttribute(a.name)
    }
  }
  return new XMLSerializer().serializeToString(doc.documentElement)
}
function link(blob,ext){
  const a=document.createElement('a')
  a.download='figure.'+ext;a.href=URL.createObjectURL(blob);urls.push(a.href)
  a.textContent='↓ '+ext.toUpperCase();$('downloads').append(a)
  return a.href
}
async function show(){
  urls.forEach(x=>URL.revokeObjectURL(x));urls=[]
  $('downloads').replaceChildren();$('preview').hidden=false
  if(bitmap){
    $('render').src=bitmap
    link(new Blob([Uint8Array.from(atob(bitmap.split(',')[1]),c=>c.charCodeAt(0))],{type:'image/png'}),'png')
  }
  if(vector){
    $('render').src=link(new Blob([vector],{type:'image/svg+xml'}),'svg')
    const scene=parseSvgScene(vector)
    if(!scene.nodes.length)throw Error('No editable nodes')
    scene.svgSource=true
    link(new Blob([sceneToDrawio(scene)],{type:'application/xml'}),'drawio')
    link(zipStore(sceneToVsdxFiles(scene,null)),'vsdx')
    link(await buildNativePptx(scene,zipStore),'pptx')
  }
  $('preview').scrollIntoView({block:'nearest'})
}
$('discard').onclick=()=>{
  bitmap='';vector=''
  urls.forEach(x=>URL.revokeObjectURL(x));urls=[]
  $('preview').hidden=true;$('render').removeAttribute('src');$('downloads').replaceChildren();say('')
}
run('svg',async()=>{
  vector=clean(await invoke('svg','Create a scientific diagram. '+brief()+vectorSpec,refs))
  await show()
})
run('bitmap',async()=>{
  if(!brief())throw Error('Enter instructions')
  bitmap=await invoke('bitmap',brief(),refs);vector=''
  await show()
})
function source(){if(!bitmap)requireRefs();return [bitmap||refs[0]]}
run('edit',async()=>{
  if(!val('revision'))throw Error('Enter changes')
  bitmap=await invoke('bitmap',val('revision'),source());vector=''
  await show()
})
run('rebuild',async()=>{
  vector=clean(await invoke('rebuild','Reconstruct the attached figure as editable shapes. Preserve every label, proportion and connection. '+val('revision')+vectorSpec,source()))
  await show()
  return t('重建草稿 · 请核对文字、数值与连线','Draft · verify labels, values and links')
})
