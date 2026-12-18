import {repository} from './sync.mjs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
const {git,contains,sha,fastForward}=repository()
if(git('branch','--show-current')!=='custom-api'||git('status','--porcelain'))throw Error('Use a clean custom-api branch')
function fetchRef(remote,ref){
  try{git('fetch','--no-tags',remote,ref)}
  catch{
    // Only this known GitHub endpoint, without changing saved Git settings.
    if(!/^https:\/\/github\.com\/(qwdwqfwq|tianjunyuan)\/topconf-paper-figure-gallery\.git$/.test(git('remote','get-url',remote)))throw Error('Fetch failed')
    git('-c','http.proxy=','fetch','--no-tags',remote,ref)
  }
  return sha('FETCH_HEAD')
}
const upstream=fetchRef('upstream','main')
fastForward('upstream-main',upstream)
const next=fetchRef('origin','custom-api')
const old=sha('HEAD')
if(!contains(old,next))throw Error('Local history differs; stable version unchanged.')
if(old!==next){
  const cwd=resolve('.local','check-'+randomUUID())
  git('worktree','add','--detach',cwd,next)
  try{
    execFileSync(process.execPath,['custom/check.mjs'],{cwd,stdio:'inherit'})
    if(git('status','--porcelain')||sha('HEAD')!==old)throw Error('Workspace changed')
    git('merge','--ff-only',next)
    console.log('Updated. Restart FigureForge. Previous version: '+old)
  }finally{git('worktree','remove',cwd)}
}
console.log('Stable custom-api: '+sha('HEAD'))
console.log('Upstream main: '+upstream)
if(!contains(upstream,'HEAD'))console.log('New upstream changes pending review: https://github.com/tianjunyuan/topconf-paper-figure-gallery/actions/workflows/00-figureforge-sync.yml')
