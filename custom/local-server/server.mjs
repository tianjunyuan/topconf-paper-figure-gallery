import http from 'node:http'
import {readFileSync,realpathSync,createReadStream,statSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve,extname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'
export const root=fileURLToPath(new URL('../../',import.meta.url))
const tracked=new Set(execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8',maxBuffer:8000000}).split('\0'))
const mime={html:'text/html',js:'text/javascript',mjs:'text/javascript',json:'application/json',css:'text/css',svg:'image/svg+xml',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',png:'image/png',gif:'image/gif',ico:'image/x-icon',wasm:'application/wasm',woff2:'font/woff2',woff:'font/woff',mp4:'video/mp4',onnx:'application/octet-stream',bin:'application/octet-stream',pdf:'application/pdf'}
export function exporters(){
  // Same extraction convention as forge/test-editable-export.mjs. Never edit the source.
  const html=readFileSync(resolve(root,'forge/index.html'),'utf8')
  function section(begin,end){
    const a=html.indexOf(begin),b=html.indexOf(end,a+begin.length)
    if(a<0||b<0||html.lastIndexOf(begin)!==a)throw Error('Review upstream exporter: '+begin)
    return html.slice(a,b)
  }
  return [
    "import {buildNativePptx,geometrySegments,editableShapeFrame,expandEditableTextPaths,parseEditablePath,transformEditablePath} from '/forge/editable-native.mjs'",
    "import {layoutEditableText} from '/forge/editable-text-layout.mjs'",
    section('const EXPORT_CANVAS =','const parseBitmapSvgScene ='),
    section('function parseSvgScene(svg)','function rasterToExportSvg(src)'),
    section('function exportColor(value, fallback)','/* ---------- text-free base'),
    'export {buildNativePptx,parseSvgScene,sceneToDrawio,sceneToVsdxFiles,zipStore}'
  ].join('\n')
}
const paths=new Map([['models','GET'],['images/generations','POST'],['images/edits','POST'],['responses','POST'],['chat/completions','POST']])
export function app({secret,transport=fetch,timeout=300000}={}){
  const source=exporters()
  const server=http.createServer(async(req,res)=>{
    const host='127.0.0.1:'+req.socket.localPort
    const h=req.headers
    function reply(status,msg='',type='text/plain'){
      res.writeHead(status,{'Content-Type':type+'; charset=utf-8'});res.end(msg)
    }
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Frame-Options','DENY')
    if(h.host!==host || (h.origin&&h.origin!=='http://'+host) || h['sec-fetch-site']==='cross-site' && h['sec-fetch-mode']!=='navigate')return reply(403)
    try{
      if(req.url==='/_status'||req.url==='/_stop'){
        if(!secret||req.method!=='POST'||h['x-local-control']!==secret)return reply(403)
        reply(200,'FigureForge')
        if(req.url==='/_stop'){server.close();server.closeIdleConnections()}
        return
      }
      if(req.url.startsWith('/official/')){
        const endpoint=req.url.slice(10)
        if(paths.get(endpoint)!==req.method||h['x-figureforge']!=='1'||!/^Bearer \S+$/.test(h.authorization||''))return reply(403)
        const headers={Authorization:h.authorization}
        const options={method:req.method,headers,redirect:'error',signal:AbortSignal.timeout(timeout)}
        if(req.method==='POST'){
          const type=h['content-type']||''
          if(!(endpoint==='images/edits'?/^multipart\/form-data; boundary=/.test(type):/^application\/json(?:;|$)/.test(type)))return reply(415)
          if(!h['content-length']||Number(h['content-length'])>80*1024**2)return reply(413)
          headers['content-type']=type
          headers['content-length']=h['content-length']
          options.body=req;options.duplex='half'
        }
        const up=await transport('https://api.openai.com/v1/'+endpoint,options)
        const type=up.headers.get('content-type')||''
        if(!up.ok){await up.body?.cancel();return reply(up.status,'API HTTP '+up.status)}
        res.writeHead(200,{'Content-Type':type.startsWith('text/event-stream')?'text/event-stream':'application/json'})
        await pipeline(Readable.fromWeb(up.body),res)
        return
      }
      if(!['GET','HEAD'].includes(req.method))return reply(405)
      let file=decodeURIComponent(req.url.split('?')[0]).slice(1)
      if(file==='custom/exporters.mjs')return reply(200,source,'text/javascript')
      if(file==='custom/pptx-template.json')file='forge/pptx-template.json'
      if(['custom','forge'].includes(file)){res.writeHead(302,{Location:'/'+file+'/'});return res.end()}
      if(!file||file.endsWith('/'))file+='index.html'
      const type=mime[extname(file).slice(1).toLowerCase()]
      if(!type||!tracked.has(file)||!/^((assets|images|forge|custom\/providers|docs)\/|custom\/(index\.html|ui\.mjs|style\.css)$|index\.html$|support\.html$)/.test(file))return reply(404)
      const path=resolve(root,file)
      if(realpathSync.native(path).toLowerCase()!==path.toLowerCase())return reply(403)
      if(file==='custom/index.html')res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' https: http://127.0.0.1:* http://localhost:*; worker-src 'self' blob:")
      if(file==='index.html'||file==='forge/index.html'){
        const nav='<a href="/custom/" style="position:fixed;bottom:14px;left:14px;background:#173d41;color:white;border-radius:24px;padding:10px 17px;font:600 14px system-ui;z-index:999;text-decoration:none">↗ OpenAI · 本地绘图</a>'
        const html=readFileSync(path,'utf8')
        const end=html.lastIndexOf('</body>')
        if(end<0)throw Error('Missing body')
        const select='<select id="provider"></select>'
        const note='<p style="margin:6px 0;font-size:13px"><a href="/custom/" target="_blank" rel="noopener">OpenAI 官方 ↗</a> · <a href="/custom/?provider=compatible" target="_blank" rel="noopener">OpenAI-compatible ↗</a><br>原版使用第三方服务，请勿在此输入官方密钥。<br>Use the links above for personal API keys.</p>'
        const page=html.slice(0,end)+nav+html.slice(end)
        return reply(200,file==='forge/index.html'?page.replace(select,select+note):page,'text/html')
      }
      res.writeHead(200,{'Content-Type':type,'Content-Length':statSync(path).size})
      await pipeline(createReadStream(path),res)
    }catch(err){
      if(!res.headersSent)reply(err.name==='TimeoutError'?504:502,'Connection failed')
      else res.destroy()
    }
  })
  return server
}
