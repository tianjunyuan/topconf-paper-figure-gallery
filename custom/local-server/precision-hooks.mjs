// Only the local launcher serves this adaptation. The checked-in Forge source
// and its protection manifest remain byte-for-byte upstream.
const controls = `<div class="bfield" style="margin-bottom:9px">
  <label class="blab" for="ffRecognitionMode" id="ffModeLabel">位图重建方式</label>
  <select id="ffRecognitionMode" autocomplete="off" style="padding:8px;border:1px solid var(--line);border-radius:9px;background:white">
    <option value="direct" selected>单次整图识别（默认）</option>
    <option value="precision">高精度 · 多轮修复</option>
  </select>
</div>
<div id="ffPrecisionOptions" hidden style="border:1px solid #e9d6a2;background:#fffbeb;border-radius:10px;padding:10px;margin-bottom:12px">
  <div class="bfield" style="flex-wrap:wrap">
    <label for="ffRounds" id="ffRoundsLabel">最多修复轮数</label>
    <select id="ffRounds"><option>1</option><option selected>2</option><option>3</option></select>
    <label for="ffLimit" id="ffLimitLabel">视觉请求上限</label>
    <select id="ffLimit"><option>12</option><option>24</option><option selected>48</option><option>80</option></select>
  </div>
  <p class="bnote" id="ffPrecisionHint" style="color:#854d0e"></p>
</div>`

export const precisionHooks=[
  ['<div class="export-recon" id="exportRecon" hidden>',controls+'\n<div class="export-recon" id="exportRecon" hidden>'],
  ["let reconstructionController=null;",`import {precisionControl} from '/custom/providers/precision.mjs';
let reconstructionController=null;
const precision=precisionControl({
  ensureExportState,syncStep3Bitmap,ensureBitmapDataUrl,loadImage,editableReconstructionModel,
  reasoningEffort,baseURL,credential:()=>personal.key(),requestEditableScene,reconstructCatalogWithFallback,
  compareEditableRender,reconstructionQualityDeficit,visibleEditableContent,auditReconScene,sceneToSvgString,applyExportFont,
  buildNativePptx,readNativePptxScene,zipStore,auditExportLayout,persistReconArchive,safeExportError,
  setController:value=>{reconstructionController=value}
});`],
  ['async function runReconstruction(options={}){',`async function runReconstruction(options={}){
  if(!options.refine && precision.selected())return precision.run();`],
  ["for(const id of ['reconModel','reconReasoningEffort'])", "for(const id of ['reconModel','reconReasoningEffort','ffRecognitionMode','ffRounds','ffLimit'])"]
]

// Reuse the author's evidence and ownership checks. Loop only over the
// diagnosed repair block, never over inventory, recognition or generation.
// The next pass consumes the previous recheck, without another analysis call.
export const evidenceHooks=[
  ['  audit.defectDiagnosis={complete:before.result.complete,defects:before.result.defects};',`
  const roundLimit=Math.min(3,Math.max(1,options.roundLimit||1));
  audit.rounds=[];
  for(let round=1;round<=roundLimit;round++){
  stop();
  audit.currentRound=round;
  audit.roundRolledBack=false;
  audit.defectDiagnosis={complete:before.result.complete,defects:before.result.defects};`],
  ["if(regions.length){audit.repairRounds=1;audit.phase='regions';}","if(regions.length){audit.repairRounds=round;audit.phase='regions';}"],
  ['  if(audit.repairRounds&&Object.values(audit.regionStates).some(state=>state.accepted)){','  if(regions.length&&Object.values(audit.regionStates).some(state=>state.accepted)){'],
  ['  return {...scene,regionStates:audit.regionStates};',`
  stop();
  const accepted=Object.values(audit.regionStates).filter(s=>s.accepted).length;
  const outcome={round,regions:regions.length,accepted,rolledBack:audit.roundRolledBack,
    validation:final.validation.state,requests:audit.requestCount};
  if(regions.length)audit.rounds.push(outcome);
  const finished={...scene,regionStates:audit.regionStates};
  if(!audit.roundRolledBack)options.onCheckpoint?.(finished);
  if(final.validation.state==='passed'||!accepted||audit.roundRolledBack||
      !final.result||final.inspectionErrors?.length||round===roundLimit)return finished;
  before=final;
  }
  throw Error('Invalid repair round limit');`]
]
