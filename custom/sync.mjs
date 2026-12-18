import {execFileSync,spawnSync} from 'node:child_process'
import {appendFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
export function repository(cwd=process.cwd()){
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
  const sha=r=>git('rev-parse','--verify',r+'^{commit}')
  const contains=(old,next)=>spawnSync('git',['merge-base','--is-ancestor',old,next],{cwd}).status===0
  function fastForward(ref,next){
    const old=sha(ref)
    if(!contains(old,next))throw Error('Not a fast-forward: '+ref)
    git('update-ref','refs/heads/'+ref,sha(next),old)
  }
  function candidate(base,head){
    const from=sha(base),to=sha(head)
    if(contains(to,from))return null
    const ancestor=git('merge-base',from,to)
    let tree
    try{tree=git('merge-tree','--write-tree',from,to)}
    catch{throw Error('Merge conflict. Keep stable branch and resolve manually.')}
    const files=git('diff','--name-only',ancestor,to).split('\n')
    const lines=git('diff','--shortstat',ancestor,to).match(/\d+/g)?.map(Number)||[]
    if(files.length>80||lines.slice(1).reduce((a,b)=>a+b,0)>3000||
      files.some(path=>/^(custom\/|\.github\/|AGENTS|\.gitmodules|scripts\/|services\/|forge\/(index\.html|.*\.(js|mjs|cjs|onnx|wasm)$)|.*\.bat$)/.test(path)))
      throw Error('Architecture / executable files changed. Manual inspection required.')
    return {tree,from,to}
  }
  return {git,sha,contains,fastForward,candidate}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {candidate,git}=repository()
  const [mode,base,head,expected]=process.argv.slice(2)
  const next=candidate(base,head)
  const output=value=>appendFileSync(process.env.GITHUB_OUTPUT,value+'\n')
  output('changed='+!!next)
  if(next){
    const {tree,from,to}=next
    if(mode==='publish'&&tree!==expected)throw Error('Tested tree differs')
    const commit=git('-c','user.name=FigureForge Sync','-c','user.email=41898282+github-actions[bot]@users.noreply.github.com','commit-tree',tree,'-p',from,'-p',to,'-m','Merge upstream '+to+' for review')
    if(mode==='test')git('switch','--detach',commit)
    output('tree='+tree)
    output('commit='+commit)
  }
}
