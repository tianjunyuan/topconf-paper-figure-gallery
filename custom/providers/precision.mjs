// Optional Step 4 orchestration. The default path continues to run upstream's
// direct-whole-image-v1 implementation, including its existing provider policy.
const el=id=>document.getElementById(id)
const text=(zh,en)=>window.GAL_I18N?.lang==='en'?en:zh
const stages={
  prepare:['准备原图','Preparing image'],inventory:['盘点原图元素','Building inventory'],
  recognition:['整图与分区识别','Recognizing layout and regions'],
  quality:['对照原图复核','Checking against source'],regions:['定点修复','Repairing regions'],
  final:['检查导出图元','Checking export geometry']
}

export function precisionControl(api){
  const mode=el('ffRecognitionMode'),rounds=el('ffRounds'),limit=el('ffLimit')
  const selected=()=>mode.value==='precision'
  mode.value='direct'
  function update(){
    el('ffModeLabel').textContent=text('位图重建方式','Bitmap reconstruction')
    mode.options[0].textContent=text('单次整图识别（默认）','Single pass (default)')
    mode.options[1].textContent=text('高精度 · 多轮修复','High precision · multi-pass repair')
    el('ffPrecisionOptions').hidden=!selected()
    el('ffRoundsLabel').textContent=text('最多修复轮数','Repair rounds')
    el('ffLimitLabel').textContent=text('视觉请求上限','Vision request limit')
    el('ffPrecisionHint').textContent=text(
      '仅对下一次位图重建生效，含生成后自动重建。原图和分区将多次发送给所选视觉模型，最多 '+limit.value+' 次请求，可能额外计费。通过检查或无改善时提前结束。停止后已发出的请求仍可能计费。',
      'Next bitmap rebuild only, including automatic reconstruction. Up to '+limit.value+' vision requests may be billed for the source and crops. Stops on acceptance or no improvement. Sent requests may still be billed after cancellation.')
  }
  mode.onchange=limit.onchange=update
  document.addEventListener('langchange',update)
  update()
  let busy=false
  async function run(){
    if(busy)return false
    busy=true
    const st=api.ensureExportState(),status=el('reconStatus')
    const controller=new AbortController(),signal=controller.signal
    api.setController(controller)
    const max=[12,24,48,80].includes(+limit.value)?+limit.value:12
    const roundLimit=[1,2,3].includes(+rounds.value)?+rounds.value:1
    const pinnedModel=api.editableReconstructionModel(),base=api.baseURL(),credential=api.credential()
    const audit={state:'pending',phase:'prepare',pipeline:'local-evidence-v1',pinnedModel,
      reasoningEffort:api.reasoningEffort('recon'),startedAt:Date.now(),requestCount:0,requestLimit:max,
      roundLimit,tiles:[],revisions:[],repairCalls:0,repairRounds:0,completedTiles:0,totalTiles:1,fallbackTiles:0}
    const locked=['provider','key','refreshModels','personalProtocol','personalBase','personalRelay','baseOverride','useRelay','relayPreset','paper','exportFont','exportMode']
      .map(el).filter(Boolean).map(e=>[e,e.disabled])
    for(const [e] of locked)e.disabled=true
    const blockGeneration=e=>{e.preventDefault();e.stopImmediatePropagation()}
    el('genBtn').addEventListener('click',blockGeneration,true)
    const previous=!!(st.source==='bitmap'&&st.scene&&st.svg)
    const pending=new Set()
    let checkpoint,firstPass,reason='',published=false
    const stop=message=>{
      if(!signal.aborted){reason=message;controller.abort()}
      signal.throwIfAborted()
    }
    function progress(){
      const phase=text(...(stages[audit.phase]||stages.prepare))
      const info=audit.currentRound?' · '+text('修复轮次 ','Round ')+audit.currentRound+'/'+roundLimit:''
      status.textContent=phase+info+' · '+text('视觉请求 ','Vision requests ')+audit.requestCount+'/'+max
    }
    function usable(scene){
      return scene&&api.visibleEditableContent(scene).length>0&&!api.auditReconScene(scene).dominantBitmap
    }
    function remember(scene){
      if(usable(scene))checkpoint=structuredClone(scene)
    }
    function publish(scene){
      const svg=api.sceneToSvgString(scene)
      Object.assign(st,{scene,vectorScene:scene,svg,baseSvg:svg,vectorSvg:svg,source:'bitmap',
        exportMode:'vector',fidelityScene:null,fidelitySvg:'',partialScene:null,wholeImageResult:firstPass,
        recon:{mode:'vector',nodes:scene.nodes.length,fidelityTiles:0,audit,qualityState:'needs-review'},
        reconFailed:false,reconError:''})
      api.applyExportFont(st.font||'original')
      published=true
    }
    const request=async(src,w,h,task)=>{
      signal.throwIfAborted()
      if(audit.requestCount>=max){
        // Let already allocated slots finish. Aborting them here could discard
        // an accepted response without saving any further requests.
        await Promise.allSettled([...pending])
        stop(text('达到视觉请求上限','Vision request limit reached'))
      }
      if(api.baseURL()!==base||api.credential()!==credential||api.editableReconstructionModel()!==pinnedModel)
        stop(text('接口配置已变化','Provider configuration changed'))
      audit.requestCount++
      progress()
      Object.assign(task,{pinnedModel,maxAttempts:1,maxTotalMs:300000})
      // AbortSignal is runtime-only, never serialize it into history.
      Object.defineProperty(task,'signal',{configurable:true,value:signal})
      const call=api.requestEditableScene(src,w,h,task)
      pending.add(call)
      try{
        const result=await call
        signal.throwIfAborted()
        return result
      }catch(e){
        // Latch failures across concurrent inspections. Never replay a POST
        // that could have been accepted before a timeout or disconnect.
        stop(api.safeExportError(e))
      }finally{
        pending.delete(call)
        delete task.signal
      }
    }
    const timer=setInterval(progress,800)
    try{
      if(!pinnedModel||!credential||!base)throw Error(text('请先配置接口和识别模型','Configure the provider and recognition model'))
      progress()
      const src=await api.ensureBitmapDataUrl(api.syncStep3Bitmap(),signal)
      const image=await api.loadImage(src)
      signal.throwIfAborted()
      const canvas=document.createElement('canvas')
      canvas.width=image.naturalWidth;canvas.height=image.naturalHeight
      canvas.getContext('2d').drawImage(image,0,0)
      Object.assign(audit,{sourceWidth:canvas.width,sourceHeight:canvas.height})
      ;(window.__ffApiAudit||={}).reconstruction=audit
      window.__ffDirectTiming=null
      window.__ffReconResponses=[]
      window.__ffReconArchive=null
      await api.persistReconArchive({status:'running',pipeline:audit.pipeline,model:pinnedModel,source:{width:canvas.width,height:canvas.height}})
      const scene=await api.reconstructCatalogWithFallback(canvas,src,request,audit,null,false,api.compareEditableRender,
        async()=>{signal.throwIfAborted();progress()},
        {signal,roundLimit,onWholeImage:async first=>{
          firstPass=first
          remember(first.scene)
          await api.persistReconArchive({wholeImageResult:first})
        },onCheckpoint:remember})
      signal.throwIfAborted()
      if(!usable(scene))throw Error(text('未识别到有效可编辑图元','No usable editable objects'))
      audit.phase='final';progress()
      // Never replace a usable result with a weaker, unverified redraw.
      // Compare against the same input bitmap, not a previous image version.
      if(previous&&audit.finalValidation?.state!=='passed'){
        const prior=await api.compareEditableRender(canvas,st.vectorScene||st.scene)
        const next=await api.compareEditableRender(canvas,scene)
        audit.priorDeficit=api.reconstructionQualityDeficit(prior)
        audit.newDeficit=api.reconstructionQualityDeficit(next)
        if(audit.newDeficit>=audit.priorDeficit-0.0005)
          stop(text('复核未通过且未优于原稿','Unverified redraw did not improve the previous draft'))
      }
      // This tests the serialized drawing, not an actual PowerPoint rendering.
      audit.actualPptxRenderVerified=false
      try{
        const pptx=await api.buildNativePptx(scene,api.zipStore)
        const roundtrip=await api.readNativePptxScene(pptx,canvas.width,canvas.height)
        audit.pptxLayout=api.auditExportLayout(scene,roundtrip)
        audit.pptxRenderer='drawingml-roundtrip'
      }catch(e){audit.pptxQaError=api.safeExportError(e)}
      signal.throwIfAborted()
      audit.state='needs-review'
      publish(scene)
      const passed=audit.finalValidation?.state==='passed'
      const note=audit.roundRolledBack?text('复验退化，已回退','Regression rolled back'):
        passed?text('图元复核通过','Scene checks passed'):text('仍有待核对项','Some checks remain open')
      status.textContent=text('高精度重建完成','High precision complete')+' · '+audit.repairRounds+text(' 轮修复',' repair rounds')+
        ' · '+audit.requestCount+text(' 次视觉请求',' vision requests')+' · '+note+text('，请人工核对导出稿','; verify the exported draft')
      return true
    }catch(e){
      const message=reason||(signal.aborted?text('已停止','Stopped'):api.safeExportError(e))
      audit.state=reason?'interrupted':signal.aborted?'cancelled':'failed'
      audit.error=message
      controller.abort()
      await Promise.allSettled([...pending])
      if(!previous&&checkpoint)publish(checkpoint)
      const kept=previous||published
      const suffix=previous?text('已保留上一次结果','Previous result retained'):
        published?text('已保留最近完整草稿','Last complete draft retained'):text('未生成完整草稿','No complete draft')
      status.textContent=message+' · '+audit.requestCount+text(' 次视觉请求 · ',' vision requests · ')+suffix
      if(!kept){st.reconFailed=true;st.reconError=status.textContent}
      return !!kept
    }finally{
      clearInterval(timer)
      audit.finishedAt=Date.now()
      audit.durationMs=audit.finishedAt-audit.startedAt
      api.setController(null)
      el('genBtn').removeEventListener('click',blockGeneration,true)
      for(const [e,disabled] of locked)e.disabled=disabled
      mode.value='direct';update();busy=false
      if(window.__ffApiAudit?.reconstruction===audit)
        await api.persistReconArchive({scene:published?st.scene:null,svg:published?st.svg:'',audit,status:audit.state})
    }
  }
  return {selected,run}
}
