// Local-only extension points for the upstream HTML and modules. Each
// replacement has to match exactly once, including during update checks.
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {precisionHooks,evidenceHooks} from './precision-hooks.mjs'
function adapt(source,changes){
  for(const [needle,next] of changes){
    if(source.split(needle).length!==2)throw Error('Review Forge hook: '+needle.slice(0,72))
    source=source.replace(needle,()=>next)
  }
  return source
}
const controls=[
  '<div id="personalSettings" hidden>',
  '<div class="bfield"><label for="personalBase" class="blab">Base URL</label><input id="personalBase" type="text" placeholder="https://…/v1" autocomplete="off"></div>',
  '<div class="bfield"><label for="personalProtocol" class="blab">API</label><select id="personalProtocol" style="border:1px solid var(--line);border-radius:9px;padding:8px 10px;background:#fff"><option value="responses">Responses</option><option value="chat">Chat Completions</option></select></div>',
  '<label id="personalRelayRow"><input id="personalRelay" type="checkbox"> <span id="proxyLabel"></span></label>',
  '<p id="personalHint" class="bnote"></p></div>'
].join('\n')
function page(html){
  const out=adapt(html,[
    ...precisionHooks,
    ['<script type="module">',"<script type=\"module\">\nimport {personalAPI as personal} from '/custom/providers/personal.mjs';\nimport {LocalSearch} from '/custom/providers/local-search.mjs';"],
    ['<p class="bnote infistar-signup" id="infistarSignup">',controls+'<p class="bnote infistar-signup" id="infistarSignup">'],
    ["const retrievalClient=new RetrievalClient({base:'https://topconf-paper-figure-gallery.cn/api/retrieval/v1'});","const retrievalClient=new LocalSearch();"],
    ["const providerIds=['infistar','nonelinear'];","personal.install(MAN,()=>mode,syncImageRatioSupport);\n  const providerIds=['openai','compatible','infistar','nonelinear'];"],
    ["s.value=saved===null?'infistar':providerIds.includes(saved)?saved:'';","s.value=providerIds.includes(saved)?saved:'openai';"],
    ["function restoreProviderState(p){","function restoreProviderState(p){\n  step3CatalogController?.dispose();parserCatalogController?.dispose();\n  step3CatalogController=parserCatalogController=undefined;\n  if(personal.activate())return;"],
    ['async function populateModels(){','async function populateModels(){\n  if(personal.active())return personal.render();'],
    ['function populateParserModels(){return parserCatalog().refresh();}', 'function populateParserModels(){return personal.active()?personal.render():parserCatalog().refresh();}'],
    ["function docMode(){","function docMode(){\n  if(personal.active())return personal.responses()?'openai_responses':'oai_file';"],
    ["if(e.stopPdfFallback) throw e;","if(personal.active()||e.stopPdfFallback) throw e;"],
    ["if(!error.pdfFormatFailure ||","if(personal.active() || !error.pdfFormatFailure ||"],
    ["async function diagnoseConnection(base, key, modelId, kind='chat'){","async function diagnoseConnection(base, key, modelId, kind='chat'){\n  if(personal.active())return 'Network / CORS · '+personal.base();"],
    ["function apiContext(){","function apiContext(){\n  if(personal.active())return ' · '+personal.base();"],
    ["$('#key').oninput = e=>{", "$('#key').oninput = e=>{ if(personal.active())return;"],
    ["const saved=localStorage.getItem('ff_provider');","const saved=localStorage.getItem('ff_local_provider');"],
    ["localStorage.setItem('ff_provider', e.target.value);","localStorage.setItem('ff_local_provider', e.target.value);"],
    ["let key;\n  try{key=version.revisionTask?", "let key;\n  if(validate&&version.revisionTask&&(personal.active()||['openai','compatible'].includes(route.p))&&(route.p!==p||route.base!==baseURL()))throw Error('该任务的原接口或会话已改变，未重新发送。');\n  try{key=version.revisionTask?"],
    ["if(mode==='image' && !step3Catalog().isImageModel(model))","if(mode==='image' && !(personal.active()?personal.image(model):step3Catalog().isImageModel(model)))"],
    [":!step3Catalog().isImageModel(model))))",":!(personal.active()?personal.image(model):step3Catalog().isImageModel(model)))))"],
    ["$('#key').value = p ? localStorage.getItem('ff_key_'+p)||'' : '';","document.getElementById('key').value = p ? localStorage.getItem('ff_key_'+p)||'' : '';"]
  ])
  // The upstream workflow gets a session handle only. Never pass the real
  // secret to job queues, audit records, revision tasks or provider catalogs.
  if(out.split("$('#key').value").length!==18)throw Error('Review key consumers')
  return out.replaceAll("$('#key').value","personal.key()")
}
const modules={
  'forge/bitmap-evidence.mjs':evidenceHooks,
  'forge/aspect-ratio.mjs':[
    ["if(nativeGemini) return {field:'gemini',aspectRatio:ratio,imageSize:resolution};",
     "if(['openai','compatible'].includes(provider))return imageRequestDimensions('oai','gpt-image-2',ratio,resolution,false);\n  if(nativeGemini) return {field:'gemini',aspectRatio:ratio,imageSize:resolution};"]
  ],
  'forge/image-api.mjs':[
    ["if(jsonReferences || !/^gpt-image-/i.test(body.model)||!references.length)","if(jsonReferences || (provider!=='compatible'&&!/^gpt-image-/i.test(body.model))||!references.length)"]
  ],
  'forge/step3-image-compat.mjs':[
    ["export function requiresOrdinaryStep3Image(url){","export function requiresOrdinaryStep3Image(url){\n  if(new URL(url).pathname.startsWith('/__personal/'))return true;"]
  ],
  'forge/revision-layout.mjs':[
    ["export function revisionPlannerRoute(route){","export function revisionPlannerRoute(route){\n  if(['openai','compatible'].includes(route?.p)&&route.base.startsWith(location.origin+'/__personal/'))return {model:document.getElementById('analyzeModel').value,url:route.base+'/chat/completions'};"]
  ]
}
export function localForge(root){
  const read=file=>readFileSync(resolve(root,file),'utf8').replaceAll('\r\n','\n')
  const result=new Map([['forge/index.html',page(read('forge/index.html'))]])
  for(const [file,changes] of Object.entries(modules))result.set(file,adapt(read(file),changes))
  return result
}
