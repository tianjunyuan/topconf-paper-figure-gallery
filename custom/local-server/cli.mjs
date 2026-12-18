import {app,root,exporters} from './server.mjs'
import {resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {readFileSync,writeFileSync,mkdirSync,existsSync,unlinkSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
const run=resolve(root,'.local')
const file=resolve(run,'instance.json')
const action=process.argv[2]
function check(){
  if(Number(process.versions.node.split('.')[0])<22)throw Error('Node.js 22+ required')
  for(const p of ['forge/data/figures.json','assets/figures.js','custom/index.html','forge/vendor/transformers.min.js']){
    if(!existsSync(resolve(root,p)))throw Error('Missing '+p)
  }
  exporters()
}
async function control(path){
  try{
    const {port,secret}=JSON.parse(readFileSync(file))
    if(!Number.isInteger(port)||port<8000||port>8099)return
    const url='http://127.0.0.1:'+port
    const r=await fetch(url+'/_'+path,{method:'POST',headers:{'x-local-control':secret},redirect:'error',signal:AbortSignal.timeout(1800)})
    if(r.ok&&await r.text()==='FigureForge')return url
  }catch{}
}
if(action==='serve'){
  mkdirSync(run,{recursive:true})
  const secret=randomUUID()
  const server=app({secret})
  for(let port=8000;port<8100;port++){
    try{
      await new Promise((yes,no)=>{
        server.once('error',no)
        server.listen(port,'127.0.0.1',()=>{server.off('error',no);yes()})
      })
      writeFileSync(file,JSON.stringify({port,secret}),{mode:0o600})
      server.on('close',()=>{if(existsSync(file)&&JSON.parse(readFileSync(file)).secret===secret)unlinkSync(file)})
      break
    }catch(e){if(e.code!=='EADDRINUSE'&&e.code!=='EACCES')throw e}
  }
}else if(action==='stop'){
  console.log(await control('stop')?'FigureForge stopped.':'No verified FigureForge server running.')
}else{
  check()
  if(action==='setup')console.log('FigureForge OK. Node '+process.version+'; no packages required.')
  else if(action==='start'){
    let url=await control('status')
    if(!url){
      const child=spawn(process.execPath,[process.argv[1],'serve'],{cwd:root,detached:true,windowsHide:true,stdio:'ignore'})
      child.unref()
      for(let i=0;i<50&&!url;i++){await delay(150);url=await control('status')}
    }
    if(!url)throw Error('Failed to start. Check ports 8000-8099.')
    console.log('FigureForge '+url+'/custom/')
    if(!process.env.FIGUREFORGE_NO_OPEN)spawn('rundll32.exe',['url.dll,FileProtocolHandler',url+'/custom/'],{windowsHide:true,detached:true,stdio:'ignore'}).unref()
  }
}
