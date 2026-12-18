import {rank,prepareQuery} from '../../forge/retrieval.mjs'
import {resources} from './search.mjs'
const venueOrder=['iclr','icml','neurips','cvpr','acl','aaai']
function match(f,{venue,year,pattern,tier}){
  if(venue&&venue!=='all'&&venue!==f.venue||year&&year!=='all'&&String(f.year)!==year||pattern&&pattern!=='all'&&pattern!==f.pattern)return false
  if(tier==='best')return ['best','honorable'].includes(f.award)
  if(tier==='oral')return !!f.award||f.tier==='oral'
  if(tier==='spotlight')return !!f.award||['oral','spotlight'].includes(f.tier)
  return true
}
function scores(ids,matrix,v){
  return ids.map((_,i)=>{
    let dot=0
    for(let j=0;j<512;j++)dot+=v[j]*matrix[i*512+j]
    return dot
  })
}
export class LocalSearch{
  async load(){
    const [ids,figs]=await Promise.all(['ids','figures'].map(name=>fetch('/forge/data/'+name+'.json').then(r=>r.json())))
    if(ids.length!==figs.length||!figs.every((f,i)=>ids[i]===f.id))throw Error('Gallery ID mismatch')
    this.catalog={ids,figs,N:ids.length,version:'local'}
    return this.catalog
  }
  async search({query,filters,signal}){
    const {ids,figs,version}=this.catalog
    const candidates=figs.map((_,i)=>i).filter(i=>match(figs[i],filters))
    let rows
    if(query&&candidates.length){
      const {worker,ie,te,index}=await resources()
      signal?.throwIfAborted()
      const q=prepareQuery(query,index.idf)
      const v=await worker.embed(q.clipText)
      signal?.throwIfAborted()
      rows=rank(index,q,candidates,scores(ids,ie,v),scores(ids,te,v))
    }else{
      rows=candidates.map(i=>({i,score:null})).sort((a,b)=>{
        const x=figs[a.i],y=figs[b.i]
        return venueOrder.indexOf(x.venue)-venueOrder.indexOf(y.venue)||x.year-y.year||x.id.localeCompare(y.id)
      })
    }
    return {version,total:rows.length,items:rows.map(r=>({...r,id:ids[r.i]}))}
  }
  async similar({id,allowedIds,limit,signal}){
    const {ids,version}=this.catalog
    const row=ids.indexOf(id),allowed=new Set(allowedIds||ids)
    const {ie}=await resources()
    signal?.throwIfAborted()
    const items=scores(ids,ie,ie.subarray(row*512,(row+1)*512)).map((score,i)=>({id:ids[i],i,score}))
      .filter(x=>x.i!==row&&allowed.has(x.id)).sort((a,b)=>b.score-a.score||a.i-b.i).slice(0,limit)
    return {version,items}
  }
}
