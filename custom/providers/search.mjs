import {buildIndex,prepareQuery,rank} from '../../forge/retrieval.mjs'
import {createSemanticWorker} from '../../forge/retrieval-boot.mjs'
let loaded
async function load(){
  const worker=createSemanticWorker(new URL('/forge/retrieval-worker.mjs',location.href),new AbortController().signal)
  const [figs,ids,bm,ie,te]=await Promise.all(['figures.json','ids.json','bm25.json','image_emb.bin','text_emb.bin'].map(async name=>{
    const r=await fetch('/forge/data/'+name)
    return name.endsWith('.bin')?new Float32Array(await r.arrayBuffer()):r.json()
  }).concat(worker.ready))
  if(ie.length!==512*ids.length||te.length!==ie.length)throw Error('CLIP catalog mismatch')
  return {worker,figs,ie,te,index:buildIndex({figs,ids,bm})}
}
export function resources(){
  return loaded??=load().catch(e=>{loaded=null;throw e})
}
export async function find(text){
  const {worker,figs,ie,te,index}=await resources()
  const q=prepareQuery(text,index.idf),v=await worker.embed(q.clipText)
  const candidates=figs.map((_,i)=>i)
  const scores=matrix=>candidates.map(i=>{
    let sum=0
    for(let j=0;j<512;j++)sum+=matrix[i*512+j]*v[j]
    return sum
  })
  return rank(index,q,candidates,scores(ie),scores(te)).slice(0,12).map(r=>figs[r.i])
}
