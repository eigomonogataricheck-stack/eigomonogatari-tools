/* 英語物語 対戦ツール: cooperative damage calculator build 20261103-rebuild */
const COOP_LAYER_MULTIPLIERS=[2.5,2.5,8,10,50],COOP_DAMAGE_BASE=0.81,COOP_SLOTS=5,COOP_MAX_ROWS=5,COOP_STORAGE_KEY='eigoCoopCalculatorV1',COOP_HISTORY_KEY='eigoCoopProposalHistoryV1';
let coopProposalScaleHistory=[];
let coopProposalClockStartPerf=null,coopProposalEquivalentNonContinuous=Array.from({length:3},()=>({representativeId:'',characters:[]})),coopProposalRenderToken=0,coopProposalUsageLimits=Array(COOP_SLOTS).fill(10),coopProposalShowAllDecks=false,coopProposalCancelRequested=false,coopProposalMillionWarningAccepted=false;
let coopEnemies=Array.from({length:15},()=>({character:null,hp:0,attribute:'火'})),coopDecks=Array.from({length:COOP_MAX_ROWS},()=>Array(COOP_SLOTS).fill(null)),coopDeckPowers=Array.from({length:COOP_MAX_ROWS},()=>Array(COOP_SLOTS).fill(0)),coopVisibleRows=1,coopClipboard=null,coopPickerTarget=null,coopDetailMode=false,coopStoredState=null,coopProposalAll=[],coopProposalDisplayed=[],coopProposalDisplayLimit=10,coopProposalTargetDecks=4,coopProposalEnemySecondFixed=false,coopProposalUsageSource=[];
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initCoop,{once:true});else initCoop();
let coopProposalPaused=false,coopProposalRunToken=0,coopProposalPendingIntroResolve=null,coopProposalPendingWarningResolve=null,coopProposalPendingExhaustiveChoiceResolve=null,coopProposalPendingFullChoiceResolve=null,coopProposalPendingDropsResolve=null,coopProposalUsageSummary=null,coopFullSearchSelectedPool=[],coopFullSearchPoolLoaded=false;
const COOP_FULL_POOL_KEY='eigoCoopFullSearchPoolV1';
function coopLoadFullSearchPool(){
 if(coopFullSearchPoolLoaded||!Array.isArray(chars)||!chars.length)return coopFullSearchSelectedPool;
 coopFullSearchPoolLoaded=true;
 try{
  let raw=JSON.parse(localStorage.getItem(COOP_FULL_POOL_KEY)||'[]');
  if(Array.isArray(raw))coopFullSearchSelectedPool=raw.map(coopFindCharacter).filter(Boolean);
 }catch{coopFullSearchSelectedPool=[]}
 return coopFullSearchSelectedPool;
}
function coopSaveFullSearchPool(list){
 coopFullSearchSelectedPool=Array.isArray(list)?list.filter(Boolean):[];
 coopFullSearchPoolLoaded=true;
 try{localStorage.setItem(COOP_FULL_POOL_KEY,JSON.stringify(coopFullSearchSelectedPool.map(coopCharacterKey)))}catch{}
}
function coopCanUseFullSearch(){return matchMedia('(min-width:1000px)').matches}
function coopSelfMultiplier(){return $('coopSelfMode')?.checked?1.2:1}
function coopQuestionMultiplier(){let value=Number($('coopQuestionLevel')?.value);return Number.isFinite(value)&&value>0?value:1.99}
function coopFixedDamageMultiplier(){return COOP_DAMAGE_BASE*coopSelfMultiplier()*coopQuestionMultiplier()}
function coopSyncFixedMultiplierControls(){let self=$('coopSelfMode'),level=$('coopQuestionLevel'),output=$('coopFixedMultiplier'),multiplierText=coopFixedDamageMultiplier().toFixed(6).replace(/0+$/,'').replace(/\.$/,'');if(self){let text=self.parentElement?.querySelector('span');if(text)text.textContent=self.checked?'自力 ON':'自力 OFF';if(self.uiSwitch&&typeof uiSyncSwitch==='function')uiSyncSwitch(self)}if(level)coopSyncStyledSelect(level);if(output)output.textContent=`現在倍率 ${multiplierText}`;let status=document.querySelector('#coopProposalCalculationDialog:not([hidden]) .coop-calculation-status');if(status)status.textContent=status.textContent.replace(/^現在倍率[^・]*・/,`現在倍率${multiplierText}・`)}

function coopShowProposalStartNative(){let button=$('coopPropose'),section=coopProposalResultSection();if(button){button.disabled=true;button.textContent='デッキ提案';button.classList.remove('danger');button.setAttribute('aria-busy','true')}if(section)section.hidden=true;coopProposalShowCalculationDialog('running',{text:'候補を準備しています'})}
function coopProposalStartClock(){coopProposalClockStartPerf=performance.now()}
function coopProposalElapsedText(){if(!Number.isFinite(coopProposalClockStartPerf))return'';let seconds=Math.max(0,Math.floor((performance.now()-coopProposalClockStartPerf)/1000)),hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60),rest=seconds%60,value=hours?`${hours}時間${minutes}分${rest}秒`:minutes?`${minutes}分${rest}秒`:`${rest}秒`;return`経過時間 ${value}`}
function coopProposalEnsureScaleHistory(){let historySection=document.getElementById('coopProposalHistory')?.closest('.coop-proposal-history');if(!historySection)return null;let host=document.getElementById('coopHistoryColumns');if(!host){host=document.createElement('div');host.id='coopHistoryColumns';host.className='coop-history-columns';historySection.parentNode.insertBefore(host,historySection);host.append(historySection)}historySection.classList.add('coop-fold-card');let panel=document.getElementById('coopScaleHistoryPanel');if(panel){if(panel.parentNode!==host)host.append(panel);return panel}panel=document.createElement('section');panel.id='coopScaleHistoryPanel';panel.className='coop-scale-history-panel coop-fold-card';panel.innerHTML='<button id="coopScaleHistoryToggle" class="coop-proposal-toggle" type="button" aria-expanded="false"><span>計算処理履歴</span><small>候補数・Worker終了時間</small><span class="coop-scale-history-arrow">▶</span></button><div id="coopScaleHistoryBody" hidden><div id="coopScaleHistoryList"><p>まだ計算履歴はありません</p></div></div>';host.append(panel);let toggle=panel.querySelector('#coopScaleHistoryToggle'),body=panel.querySelector('#coopScaleHistoryBody');toggle.onclick=()=>{let open=body.hidden;body.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.querySelector('.coop-scale-history-arrow').textContent=open?'▼':'▶'};body.addEventListener('wheel',event=>{let atTop=body.scrollTop<=0&&event.deltaY<0,atBottom=Math.ceil(body.scrollTop+body.clientHeight)>=body.scrollHeight&&event.deltaY>0;if(atTop||atBottom){event.preventDefault();window.scrollBy({top:event.deltaY,left:0,behavior:'auto'})}},{passive:false});return panel}
function coopProposalRenderScaleHistory(){coopProposalEnsureScaleHistory();let box=document.getElementById('coopScaleHistoryList');if(!box)return;box.className='coop-scale-history-list';if(!coopProposalScaleHistory.length){box.innerHTML='<p>まだ計算履歴はありません</p>';return}box.innerHTML='';for(let entry of coopProposalScaleHistory){let row=document.createElement('div');row.className='coop-scale-history-row';if(entry.type==='worker'){let times=(entry.times||[]).map((ms,i)=>`W${i+1} ${(Number(ms||0)/1000).toFixed(2)}秒`).join(' / ');row.innerHTML=`<b>${entry.slot}枠目・計算処理履歴</b><span>組み合わせ ${Number(entry.total||0).toLocaleString()}件 / 確定撃破 ${Number(entry.passed||0).toLocaleString()}件</span><span>${esc(times||'Worker終了時間なし')}</span>`}else{let counts=entry.coverage.map((count,slot)=>`${slot+1}枠 ${count}体`).join(' / ');row.innerHTML=`<b>${esc(entry.phase)}</b><span>${esc(counts)}</span><span>確定撃破デッキ ${entry.total.toLocaleString()}件 / 新規 ${entry.newCount.toLocaleString()}件</span>`}box.append(row)}}
function coopProposalRecordHistory(coverage,phase,total,newCount){let entry={coverage:Array.from({length:COOP_SLOTS},(_,slot)=>Number(coverage?.[slot])||0),phase:String(phase||'候補探索'),total:Number(total)||0,newCount:Number(newCount)||0};coopProposalScaleHistory.push(entry);coopProposalRenderScaleHistory()}
function coopProposalRecordWorkerHistory(slot,total,passed,times){coopProposalScaleHistory.push({type:'worker',slot:Number(slot)+1,total:Number(total)||0,passed:Number(passed)||0,times:(times||[]).map(Number)});coopProposalRenderScaleHistory()}
function coopProposalResultSection(){return $('coopProposalResults')}
function coopProposalEnsureCalculationDialog(){let dialog=document.getElementById('coopProposalCalculationDialog');if(dialog)return dialog;dialog=document.createElement('div');dialog.id='coopProposalCalculationDialog';dialog.className='coop-stage-dialog';dialog.hidden=true;dialog.innerHTML='<div class="coop-stage-dialog-panel coop-calculation-dialog-panel" role="dialog" aria-modal="true" aria-labelledby="coopCalculationDialogTitle"><h2 id="coopCalculationDialogTitle">計算中</h2><div id="coopCalculationDialogBody" class="coop-calculation-dialog-body"></div><div class="coop-calculation-dialog-actions"><button id="coopCalculationStop" class="danger" type="button">計算停止</button><button id="coopCalculationResume" type="button" hidden>再開</button><button id="coopCalculationReset" type="button" hidden>リセット</button><button id="coopCalculationClose" type="button" hidden>閉じる</button></div></div>';document.body.append(dialog);let stop=dialog.querySelector('#coopCalculationStop'),resume=dialog.querySelector('#coopCalculationResume'),reset=dialog.querySelector('#coopCalculationReset'),close=dialog.querySelector('#coopCalculationClose');stop.onclick=()=>{if(stop.disabled||coopProposalPaused)return;coopProposalPaused=true;stop.disabled=true;coopProposalShowCalculationDialog('stopped');coopPauseProposalWorkers()};resume.onclick=()=>{if(!coopProposalPaused)return;coopProposalPaused=false;coopResumeProposalWorkers();coopProposalShowCalculationDialog('running',{text:'停止位置から計算を再開しています'})};reset.onclick=()=>{coopProposalRunToken++;coopProposalCancelPendingDialogs();coopProposalCancelRequested=true;coopProposalPaused=false;coopCancelProposalWorkers();coopProposalUsageSummary=null;renderCoopProposalDecks([]);coopProposalAll=[];coopProposalDisplayed=[];coopProposalUsageSource=[];coopProposalLastProgressData={};coopOverallReset(false);coopProposalClockStartPerf=null;coopProposalScaleHistory=[];coopProposalRenderScaleHistory();let usage=$('coopProposalUsageResults');if(usage)usage.hidden=true;dialog.hidden=true;let button=$('coopPropose');if(button){button.disabled=false;button.textContent='デッキ提案';button.classList.remove('danger');button.setAttribute('aria-busy','false');delete button.dataset.running}let section=coopProposalResultSection();if(section)section.hidden=true};close.onclick=()=>{dialog.hidden=true;let section=coopProposalResultSection();if(section&&coopProposalAll.length)section.hidden=false};if(typeof bindOverlayBackdropClose==='function')bindOverlayBackdropClose(dialog,()=>{if(!close.hidden)close.click()});return dialog}
let coopProposalLastProgressData={};
let coopOverallProgress={percent:0,detail:false,base:0,span:90,slot:1};
function coopOverallReset(detail=false){coopProposalLastProgressData={};coopOverallProgress={percent:0,detail,base:0,span:detail?20:90,slot:1}}
function coopOverallUpdate(current,total,text=''){const match=String(text).match(/([1-5])枠目/);if(match)coopOverallProgress.slot=Number(match[1]);const fraction=Number.isFinite(current)&&Number.isFinite(total)&&total>0?Math.min(1,Math.max(0,current/total)):0;coopOverallProgress.percent=Math.min(100,fraction*100)}
function coopProposalDialogProgressHtml(text='',current=null,total=null,passed=null,workers=null){
 const valid=Number.isFinite(current)&&Number.isFinite(total)&&total>0,done=valid?Math.max(0,Math.min(total,current)):0;
 const multiplier=coopFixedDamageMultiplier().toFixed(6).replace(/0+$/,'').replace(/\.$/,''),status=String(text||'候補を準備しています').replace(/(?:実)?倍率\s*[0-9]+(?:\.[0-9]+)?/g,'').replace(/・{2,}/g,'・');
 const reported=typeof coopReportedCoreCount==='function'?coopReportedCoreCount():null,target=reported*2,workerText=Number.isFinite(workers)?`稼働 ${workers}Worker（ブラウザー申告${reported}×2=${target}）`:`設定 ${target}Worker（ブラウザー申告${reported}×2）`;const sub=[Number.isFinite(passed)?`確定撃破 ${passed.toLocaleString()}組`:'',workerText,coopProposalElapsedText()].filter(Boolean).join(' / ');
 return `<div class="coop-calculation-status">現在倍率${esc(multiplier)}・${esc(status)}</div><div><b>現在の処理進捗</b><br>${valid?`${done.toLocaleString()} / ${total.toLocaleString()}組（${(done/total*100).toFixed(1)}%）`:'準備中'}<progress max="100" value="${coopOverallProgress.percent}" style="display:block;width:100%"></progress></div>${sub?`<div class="coop-calculation-sub">${esc(sub)}</div>`:''}`
}

function coopProposalShowCalculationDialog(phase,data={}){let dialog=coopProposalEnsureCalculationDialog(),title=dialog.querySelector('#coopCalculationDialogTitle'),body=dialog.querySelector('#coopCalculationDialogBody'),stop=dialog.querySelector('#coopCalculationStop'),resume=dialog.querySelector('#coopCalculationResume'),reset=dialog.querySelector('#coopCalculationReset'),close=dialog.querySelector('#coopCalculationClose');dialog.hidden=false;stop.hidden=phase!=='running';resume.hidden=phase!=='stopped';reset.hidden=phase!=='stopped';close.hidden=phase!=='complete';stop.disabled=false;if(phase==='running'){coopProposalLastProgressData={...coopProposalLastProgressData,...data};data=coopProposalLastProgressData;title.textContent='計算中';body.innerHTML=coopProposalDialogProgressHtml(data.text,data.current,data.total,data.passed,data.workers)}else if(phase==='stopped'){title.textContent='計算を停止しました';body.innerHTML=coopProposalDialogProgressHtml(coopProposalLastProgressData.text,coopProposalLastProgressData.current,coopProposalLastProgressData.total,coopProposalLastProgressData.passed,coopProposalLastProgressData.workers)+'<p>停止位置を保持しています。再開すると同じ位置から続行します。リセットすると計算を破棄します。</p>'}else{title.textContent='計算完了';coopOverallProgress.percent=100;body.innerHTML=`<div><b>全体進捗</b><br>100.0%</div><div><b>確定撃破数</b><br>${Number(data.confirmed||0).toLocaleString()}件</div><div><b>提案デッキ数</b><br>${Number(data.proposals||0).toLocaleString()}件</div><div><b>${esc(coopProposalElapsedText())}</b></div>`}return dialog}
function coopPauseProposalWorkers(){for(let worker of coopProposalWorkerPool)worker.postMessage({type:'pause'})}
function coopResumeProposalWorkers(){for(let worker of coopProposalWorkerPool)worker.postMessage({type:'resume'})}
function coopCancelProposalWorkers(){for(let worker of coopProposalWorkerPool)worker.postMessage({type:'cancel'});coopTerminateProposalWorkerPool()}
async function coopWaitIfProposalPaused(){const token=coopProposalRunToken;while(coopProposalPaused&&!coopProposalCancelRequested&&token===coopProposalRunToken)await new Promise(resolve=>setTimeout(resolve,40));if(token!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('Calculation stopped')}
async function coopHandleProposalClick(event){event?.preventDefault();let button=$('coopPropose');if(!button||button.dataset.running==='1')return;const runToken=++coopProposalRunToken;coopProposalCancelPendingDialogs();coopCancelProposalWorkers();button.dataset.running='1';coopProposalCancelRequested=false;coopProposalPaused=false;coopProposalMillionWarningAccepted=false;coopOverallReset();coopProposalLastProgressData={};coopProposalClockStartPerf=null;coopShowProposalStartNative();let completed=false;try{await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));if(runToken!==coopProposalRunToken)return;let proposalMode=await coopShowProposalIntro();if(!proposalMode||runToken!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('計算を停止しました');let requiredDrops=null,selectedPool=null,normalYuruOnly=false;if(proposalMode==='exhaustive'){let exhaustiveChoice=await coopShowExhaustiveModeChoice();if(!exhaustiveChoice||runToken!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('計算を停止しました');normalYuruOnly=exhaustiveChoice==='normalYuru'}else if(proposalMode==='full'){if(!coopCanUseFullSearch())throw new Error('全探索モードはPC画面でのみ利用できます');let fullChoice=await coopShowFullModeChoice();if(!fullChoice||runToken!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('計算を停止しました');if(fullChoice==='drops'){requiredDrops=await coopShowRequiredDropsPicker();if(!requiredDrops||runToken!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('計算を停止しました')}selectedPool=await coopSelectFullSearchPool(requiredDrops);if(!selectedPool||runToken!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('計算を停止しました')}let count=await proposeCoopDecks(proposalMode,requiredDrops,selectedPool,{normalYuruOnly});if(runToken!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('計算を停止しました');completed=true;coopProposalShowCalculationDialog('complete',{confirmed:coopProposalAll.length,proposals:count})}catch(error){if(runToken!==coopProposalRunToken)return;console.error(error);let stopped=coopProposalCancelRequested||String(error?.message||error).includes('停止');if(stopped){if(!document.getElementById('coopProposalCalculationDialog')?.hidden){}else coopProposalShowCalculationDialog('stopped')}else{let dialog=coopProposalEnsureCalculationDialog();dialog.hidden=false;dialog.querySelector('#coopCalculationDialogTitle').textContent='提案エラー';dialog.querySelector('#coopCalculationDialogBody').textContent=String(error?.message||error);dialog.querySelector('#coopCalculationStop').hidden=true;dialog.querySelector('#coopCalculationResume').hidden=true;dialog.querySelector('#coopCalculationReset').hidden=false}}finally{if(runToken!==coopProposalRunToken)return;button.disabled=false;button.textContent='デッキ提案';button.classList.remove('danger');button.setAttribute('aria-busy','false');delete button.dataset.running;if(completed)coopProposalCancelRequested=false}}
function coopProposalWorkloadFactor(targetDecks=coopProposalTargetDecks){let count=Math.max(3,Math.min(5,Number(targetDecks)||4));return count===3?1/3:count===5?100/33:1}
function coopProposalWarningThreshold(targetDecks=coopProposalTargetDecks){let count=Math.max(3,Math.min(5,Number(targetDecks)||4));return count===3?3000000:count===5?330000:1000000}
function coopProposalCancelPendingDialogs(){let intro=document.getElementById('coopProposalIntro'),warning=document.getElementById('coopMillionWarning'),exhaustiveChoice=document.getElementById('coopExhaustiveModeChoice'),fullChoice=document.getElementById('coopFullModeChoice'),drops=document.getElementById('coopRequiredDropsDialog');if(intro)intro.hidden=true;if(warning)warning.hidden=true;if(exhaustiveChoice)exhaustiveChoice.hidden=true;if(fullChoice)fullChoice.hidden=true;if(drops)drops.hidden=true;let introResolve=coopProposalPendingIntroResolve,warningResolve=coopProposalPendingWarningResolve,exhaustiveResolve=coopProposalPendingExhaustiveChoiceResolve,fullResolve=coopProposalPendingFullChoiceResolve,dropsResolve=coopProposalPendingDropsResolve;coopProposalPendingIntroResolve=null;coopProposalPendingWarningResolve=null;coopProposalPendingExhaustiveChoiceResolve=null;coopProposalPendingFullChoiceResolve=null;coopProposalPendingDropsResolve=null;if(introResolve)introResolve(null);if(warningResolve)warningResolve(false);if(exhaustiveResolve)exhaustiveResolve(null);if(fullResolve)fullResolve(null);if(dropsResolve)dropsResolve(null)}
function coopProposalConfirmMillion(total,slot){let targetDecks=Math.max(3,Math.min(5,Number(coopProposalTargetDecks)||4)),threshold=coopProposalWarningThreshold(targetDecks),factor=coopProposalWorkloadFactor(targetDecks),estimatedWork=Math.round(Number(total)*factor);if(Number(total)<=threshold||coopProposalMillionWarningAccepted)return Promise.resolve(true);let dialog=$('coopMillionWarning');if(!dialog){dialog=document.createElement('div');dialog.id='coopMillionWarning';dialog.className='coop-stage-dialog';dialog.hidden=true;dialog.innerHTML='<div class="coop-stage-dialog-panel" role="dialog" aria-modal="true"><h2 id="coopMillionWarningTitle">計算量が警告基準を超えました</h2><p id="coopMillionWarningText"></p><p>空いている枠を固定するか、攻略デッキ数を減らすと計算量を減らせます。</p><div class="coop-proposal-intro-actions"><button id="coopMillionContinue">計算を続行</button><button id="coopMillionStop" class="danger">計算を停止</button></div></div>';document.body.append(dialog)}let title=$('coopMillionWarningTitle'),text=$('coopMillionWarningText');if(title)title.textContent=`${targetDecks}デッキ時の計算量が警告基準を超えました`;if(text)text.textContent=`${slot+1}枠目: ${Number(total).toLocaleString()}組 / 4デッキ基準の推定計算量: ${estimatedWork.toLocaleString()}相当 / 警告基準: ${threshold.toLocaleString()}組`;dialog.hidden=false;return new Promise(resolve=>{coopProposalPendingWarningResolve=resolve;$('coopMillionContinue').onclick=()=>{if(coopProposalPendingWarningResolve!==resolve)return;coopProposalPendingWarningResolve=null;dialog.hidden=true;coopProposalMillionWarningAccepted=true;resolve(true)};$('coopMillionStop').onclick=()=>{if(coopProposalPendingWarningResolve!==resolve)return;coopProposalPendingWarningResolve=null;dialog.hidden=true;coopProposalCancelRequested=true;resolve(false)}})}

function coopShowExhaustiveModeChoice(){
 let dialog=document.getElementById('coopExhaustiveModeChoice');
 if(!dialog){
  dialog=document.createElement('div');dialog.id='coopExhaustiveModeChoice';dialog.className='coop-stage-dialog';dialog.hidden=true;
  dialog.innerHTML='<div class="coop-stage-dialog-panel coop-proposal-intro-panel" role="dialog" aria-modal="true" aria-labelledby="coopExhaustiveModeChoiceTitle"><h2 id="coopExhaustiveModeChoiceTitle">計算モードを選択</h2><p>すべてのキャラを候補にする「通常計算」か、分類が「通常ゆる」のキャラだけを候補にする「通常ゆる限定モード」かを選びます。（入力済みの枠はそのまま固定されます）</p><div class="coop-proposal-intro-actions"><button id="coopExhaustiveChoiceNormal" type="button">通常計算</button><button id="coopExhaustiveChoiceNormalYuru" type="button">通常ゆる限定モード</button></div></div>';
  document.body.append(dialog);
  if(typeof bindOverlayBackdropClose==='function')bindOverlayBackdropClose(dialog,()=>{let r=coopProposalPendingExhaustiveChoiceResolve;if(!r)return;coopProposalPendingExhaustiveChoiceResolve=null;dialog.hidden=true;let calc=document.getElementById('coopProposalCalculationDialog');if(calc)calc.hidden=true;r(null)});
 }
 dialog.hidden=false;
 let normalBtn=dialog.querySelector('#coopExhaustiveChoiceNormal'),normalYuruBtn=dialog.querySelector('#coopExhaustiveChoiceNormalYuru');
 normalBtn.focus();
 return new Promise(resolve=>{
  coopProposalPendingExhaustiveChoiceResolve=resolve;
  normalBtn.onclick=()=>{if(coopProposalPendingExhaustiveChoiceResolve!==resolve)return;coopProposalPendingExhaustiveChoiceResolve=null;dialog.hidden=true;resolve('normal')};
  normalYuruBtn.onclick=()=>{if(coopProposalPendingExhaustiveChoiceResolve!==resolve)return;coopProposalPendingExhaustiveChoiceResolve=null;dialog.hidden=true;resolve('normalYuru')};
 });
}
function coopShowFullModeChoice(){
 let dialog=document.getElementById('coopFullModeChoice');
 if(!dialog){
  dialog=document.createElement('div');dialog.id='coopFullModeChoice';dialog.className='coop-stage-dialog';dialog.hidden=true;
  dialog.innerHTML='<div class="coop-stage-dialog-panel coop-proposal-intro-panel" role="dialog" aria-modal="true" aria-labelledby="coopFullModeChoiceTitle"><h2 id="coopFullModeChoiceTitle">全探索モード（3デッキ固定）</h2><p>入力済みの枠をそのまま固定して探索するか、必ず入れたいドロップキャラを選んで自由配置（枠は固定・デッキ位置自由）で探索するかを選びます。</p><div class="coop-proposal-intro-actions"><button id="coopFullChoiceFixed" type="button">入力済み固定で開始</button><button id="coopFullChoiceDrops" type="button">ドロップキャラを指定して開始</button></div></div>';
  document.body.append(dialog);
  if(typeof bindOverlayBackdropClose==='function')bindOverlayBackdropClose(dialog,()=>{let r=coopProposalPendingFullChoiceResolve;if(!r)return;coopProposalPendingFullChoiceResolve=null;dialog.hidden=true;let calc=document.getElementById('coopProposalCalculationDialog');if(calc)calc.hidden=true;r(null)});
 }
 dialog.hidden=false;
 let fixedBtn=dialog.querySelector('#coopFullChoiceFixed'),dropsBtn=dialog.querySelector('#coopFullChoiceDrops');
 fixedBtn.focus();
 return new Promise(resolve=>{
  coopProposalPendingFullChoiceResolve=resolve;
  fixedBtn.onclick=()=>{if(coopProposalPendingFullChoiceResolve!==resolve)return;coopProposalPendingFullChoiceResolve=null;dialog.hidden=true;resolve('fixed')};
  dropsBtn.onclick=()=>{if(coopProposalPendingFullChoiceResolve!==resolve)return;coopProposalPendingFullChoiceResolve=null;dialog.hidden=true;resolve('drops')};
 });
}
function coopShowRequiredDropsPicker(){
 let dialog=document.getElementById('coopRequiredDropsDialog');
 if(!dialog){
  dialog=document.createElement('div');dialog.id='coopRequiredDropsDialog';dialog.className='coop-stage-dialog';dialog.hidden=true;
  dialog.innerHTML='<div class="coop-stage-dialog-panel coop-drops-picker-panel" role="dialog" aria-modal="true" aria-labelledby="coopRequiredDropsTitle"><h2 id="coopRequiredDropsTitle">必ず入れたいドロップキャラを選択</h2><p>各層（枠）ごとに入れたいドロップキャラを選びます。選んだキャラは同じ枠番号の空いているデッキ（デッキ1〜3）へ自由に配置されます。</p><div id="coopRequiredDropsBody" class="coop-drops-picker-body"></div><div class="coop-proposal-intro-actions"><button id="coopRequiredDropsCancel" type="button" class="danger">中止</button><button id="coopRequiredDropsStart" type="button">この条件で計算開始</button></div></div>';
  document.body.append(dialog);
  if(typeof bindOverlayBackdropClose==='function')bindOverlayBackdropClose(dialog,()=>{let r=coopProposalPendingDropsResolve;if(!r)return;coopProposalPendingDropsResolve=null;dialog.hidden=true;let calc=document.getElementById('coopProposalCalculationDialog');if(calc)calc.hidden=true;r(null)});
 }
 let body=dialog.querySelector('#coopRequiredDropsBody');
 let selected=Array.from({length:COOP_SLOTS},()=>[]);
 function renderBody(){
  body.innerHTML='';
  let anyEnemy=false;
  for(let slot=0;slot<COOP_SLOTS;slot++){
   let emptyCount=[0,1,2].filter(r=>!coopDecks[r]?.[slot]).length;
   let layerEnemies=[];
   for(let pos=0;pos<3;pos++){let c=coopEnemies[slot*3+pos]?.character;if(c)layerEnemies.push({pos,c})}
   if(!layerEnemies.length)continue;
   anyEnemy=true;
   let sec=document.createElement('section');sec.className='coop-drops-layer';
   let head=document.createElement('div');head.className='coop-drops-layer-head';
   head.innerHTML=`<b>${slot+1}枠目（${slot+1}層）</b><span>選択 ${selected[slot].length} / 空き ${emptyCount}枠</span>`;
   let list=document.createElement('div');list.className='coop-drops-layer-list';
   layerEnemies.forEach(({pos,c})=>{
    let idx=selected[slot].indexOf(pos),on=idx>=0;
    let btn=document.createElement('button');btn.type='button';btn.className='coop-drops-char-btn'+(on?' is-selected':'');
    btn.setAttribute('aria-pressed',String(on));
    btn.disabled=!on&&selected[slot].length>=emptyCount;
    btn.innerHTML=`${c.imageUrl?charIconHTML(c,{lazy:false,decorative:true,className:'coop-drops-icon'}):''}<span>${esc(c.name)}</span><small>${['左','真ん中','右'][pos]}</small>`;
    btn.onclick=()=>{
     if(on)selected[slot]=selected[slot].filter(x=>x!==pos);
     else if(selected[slot].length<emptyCount)selected[slot].push(pos);
     renderBody();
    };
    list.append(btn);
   });
   sec.append(head,list);body.append(sec);
  }
  if(!anyEnemy)body.innerHTML='<p class="coop-drops-empty">敵キャラが入力されていません。そのまま開始すると空き枠すべてを探索します。</p>';
 }
 renderBody();
 dialog.hidden=false;
 let startBtn=dialog.querySelector('#coopRequiredDropsStart'),cancelBtn=dialog.querySelector('#coopRequiredDropsCancel');
 startBtn.focus();
 return new Promise(resolve=>{
  coopProposalPendingDropsResolve=resolve;
  cancelBtn.onclick=()=>{if(coopProposalPendingDropsResolve!==resolve)return;coopProposalPendingDropsResolve=null;dialog.hidden=true;let calc=document.getElementById('coopProposalCalculationDialog');if(calc)calc.hidden=true;resolve(null)};
  startBtn.onclick=()=>{
   if(coopProposalPendingDropsResolve!==resolve)return;
   coopProposalPendingDropsResolve=null;dialog.hidden=true;
   let out=selected.map((posList,slot)=>posList.map(pos=>coopEnemies[slot*3+pos]?.character).filter(Boolean));
   resolve(out);
  };
 });
}
function coopSelectFullSearchPool(requiredDrops=null){
 return new Promise(resolve=>{
  const calc=document.getElementById('coopProposalCalculationDialog');
  if(calc)calc.hidden=true;
  openMultiPicker({
   title:'全探索モード：計算するキャラを選択',
   confirmLabel:'このキャラで計算開始',
   initialChars:coopLoadFullSearchPool(),
   onConfirm:list=>{coopSaveFullSearchPool(list);resolve(coopFullSearchSelectedPool.slice())},
   onCancel:()=>resolve(null)
  });
 });
}
function coopShowProposalIntro(){let dialog=document.getElementById('coopProposalIntro');if(!dialog){dialog=document.createElement('div');dialog.id='coopProposalIntro';dialog.className='coop-stage-dialog';dialog.hidden=true;dialog.innerHTML='<div class="coop-stage-dialog-panel coop-proposal-intro-panel" role="dialog" aria-modal="true" aria-labelledby="coopProposalIntroTitle"><h2 id="coopProposalIntroTitle">デッキ提案</h2><p id="coopProposalIntroDesc"></p><div class="coop-proposal-intro-actions"><button id="coopProposalIntroExhaustive" type="button">計算開始</button><button id="coopProposalIntroFull" type="button">全探索モード</button></div></div>';document.body.append(dialog);if(typeof bindOverlayBackdropClose==='function')bindOverlayBackdropClose(dialog,()=>{let r=coopProposalPendingIntroResolve;if(!r)return;coopProposalPendingIntroResolve=null;dialog.hidden=true;let calc=document.getElementById('coopProposalCalculationDialog');if(calc)calc.hidden=true;r(null)})}let canFull=coopCanUseFullSearch(),desc=dialog.querySelector('#coopProposalIntroDesc'),fullBtn=dialog.querySelector('#coopProposalIntroFull');if(fullBtn)fullBtn.hidden=!canFull;if(desc)desc.textContent=canFull?'現在入力されているキャラは固定したまま、入力されていない空白の枠を探索します。「全探索モード」は3デッキ固定で、選択したキャラのみを使って各デッキ独立に探索します。':'現在入力されているキャラは固定したまま、入力されていない空白の枠を探索します。';dialog.hidden=false;let exhaustive=dialog.querySelector('#coopProposalIntroExhaustive');exhaustive.focus();return new Promise(resolve=>{coopProposalPendingIntroResolve=resolve;exhaustive.onclick=()=>{if(coopProposalPendingIntroResolve!==resolve)return;coopProposalPendingIntroResolve=null;dialog.hidden=true;exhaustive.onclick=null;resolve('exhaustive')};fullBtn.onclick=()=>{if(coopProposalPendingIntroResolve!==resolve||!coopCanUseFullSearch())return;coopProposalPendingIntroResolve=null;dialog.hidden=true;resolve('full')}})}
function coopBindProposalButton(){let button=document.getElementById('coopPropose');if(!button||button.dataset.proposalBound==='1')return false;button.dataset.proposalBound='1';button.addEventListener('click',coopHandleProposalClick);return true}
function initCoop(){if(!$('coopEnemies'))return;coopObserveSelects();let proposalSection=$('coopProposalResults'),usageSection=$('coopProposalUsageResults'),historySection=$('coopProposalHistory')?.closest('.coop-proposal-history');if(proposalSection&&usageSection)usageSection.parentNode.insertBefore(proposalSection,usageSection);proposalSection?.classList.add('coop-fold-card');usageSection?.classList.add('coop-fold-card');historySection?.classList.add('coop-fold-card');coopProposalEnsureScaleHistory();coopProposalRenderScaleHistory();loadCoopState();coopBindDeckPickerClicks();renderCoopEnemies();renderCoopDecks();renderCoopProposalHistory();$('coopReset').onclick=resetCoop;$('coopDeckReset').onclick=resetCoopDecks;$('coopKeepDropCharacters').onclick=coopKeepDropCharacters;coopBindProposalButton();let coopSelf=$('coopSelfMode'),coopLevel=$('coopQuestionLevel');try{if(coopSelf){let saved=localStorage.getItem('eigoCoopSelfMode');if(saved!==null)coopSelf.checked=saved!=='0'}if(coopLevel){let saved=localStorage.getItem('eigoCoopQuestionLevel');if(saved&&[...coopLevel.options].some(x=>x.value===saved))coopLevel.value=saved}}catch{}let syncCoopFixed=()=>{coopSyncFixedMultiplierControls();try{if(coopSelf)localStorage.setItem('eigoCoopSelfMode',coopSelf.checked?'1':'0');if(coopLevel)localStorage.setItem('eigoCoopQuestionLevel',coopLevel.value)}catch{}coopProposalOrderCache.clear();calculateCoop()};if(coopSelf)coopSelf.onchange=syncCoopFixed;if(coopLevel)coopLevel.onchange=syncCoopFixed;coopSyncFixedMultiplierControls();$('coopRecord').onclick=coopRecordDecks;$('coopHistoryToggle').onclick=toggleCoopHistory;let proposalToggle=$('coopProposalToggle');if(proposalToggle)proposalToggle.onclick=toggleCoopProposals;let usageToggle=$('coopProposalUsageToggle');if(usageToggle)usageToggle.onclick=toggleCoopProposalUsage;$('coopProposalDeckCount').onchange=e=>{coopProposalTargetDecks=Math.max(3,Math.min(5,Number(e.target.value)||4));coopSyncStyledSelect(e.target)};$('coopDetailMode').onclick=()=>{coopDetailMode=!coopDetailMode;syncCoopDetailMode();renderCoopEnemies();renderCoopDecks();saveCoopState()};syncCoopDetailMode();calculateCoop();coopInitTabs();coopBindJudgeDetail();coopViewAddCloseButtons();coopViewRestore()}
function coopCharacterKey(c){return String(c?.id??c?.details?.id??c?.name??'')}
function coopNormalizeDeckRow(row){let seen=new Set();return Array.from({length:COOP_SLOTS},(_,slot)=>{let ch=row?.[slot]||null,key=coopCharacterKey(ch);if(!ch||!key||seen.has(key))return null;seen.add(key);return ch})}
let coopCharacterById=new Map(),coopCharacterMapSource=null,coopCharacterMapLength=-1;function coopEnsureCharacterMap(){if(coopCharacterMapSource===chars&&coopCharacterMapLength===chars.length)return;coopCharacterById=new Map(chars.map(c=>[coopCharacterKey(c),c]));coopCharacterMapSource=chars;coopCharacterMapLength=chars.length}function coopFindCharacter(key){coopEnsureCharacterMap();return coopCharacterById.get(String(key))||null}
function loadCoopState(){try{coopStoredState=JSON.parse(localStorage.getItem(COOP_STORAGE_KEY)||'null');if(!coopStoredState)return;coopDetailMode=!!coopStoredState.detailMode;coopVisibleRows=Math.max(1,Math.min(COOP_MAX_ROWS,Number(coopStoredState.visibleRows)||1));(coopStoredState.enemies||[]).slice(0,15).forEach((e,i)=>{coopEnemies[i].hp=Math.max(0,Number(e.hp)||0);coopEnemies[i].attribute=ATTRS.includes(e.attribute)?e.attribute:'火'})}catch{coopStoredState=null}}
let coopWasmBridge=null,coopWasmInitPromise=null,coopWasmCharsRef=null,coopWasmCharsLen=-1;
async function initCoopWasm(){
 if(typeof chars==='undefined'||!Array.isArray(chars)||!chars.length)return false;
 if(coopWasmBridge&&coopWasmCharsRef===chars&&coopWasmCharsLen===chars.length)return true;
 if(!coopWasmInitPromise){
  coopWasmInitPromise=(async()=>{
   if(typeof WebAssembly!=='object')throw new Error('WebAssembly未対応');
   if(typeof loadScriptOnce==='function'){
    await loadScriptOnce('wasm/bridge_coop.js?v=20261127-wasm2');
    if(typeof wasm_bindgen!=='function')await loadScriptOnce('wasm/rcoop_wasm.js?v=20261127-wasm2');
   }
   if(!window.CoopWasmBridge||typeof wasm_bindgen!=='function')throw new Error('rcoop WASMローダー未読込');
   const res=await fetch(new URL('wasm/rcoop_wasm_bg.wasm?v=20261127-wasm2',location.href));
   if(!res.ok)throw new Error('WASM取得失敗 HTTP '+res.status);
   await wasm_bindgen(res);
   const bridge=window.CoopWasmBridge.createBridge(wasm_bindgen);
   bridge.init(coopWorkerCharacters());
   coopWasmBridge=bridge;
   coopWasmCharsRef=chars;coopWasmCharsLen=chars.length;
   if($('coopClearResult'))calculateCoop();
   return true;
  })().catch(e=>{
   console.warn('rcoop WASM読込失敗、JS版へフォールバックします:',e);
   coopWasmBridge=null;
   return false;
  });
 }
 const ok=await coopWasmInitPromise;
 if(ok&&coopWasmBridge&&(coopWasmCharsRef!==chars||coopWasmCharsLen!==chars.length)){
  coopWasmBridge.init(coopWorkerCharacters());
  coopWasmCharsRef=chars;coopWasmCharsLen=chars.length;
 }
 return ok;
}
function hydrateCoopState(){if(!chars.length)return;coopEnsureCharacterMap();if(coopStoredState){(coopStoredState.enemies||[]).slice(0,15).forEach((e,i)=>coopEnemies[i].character=coopFindCharacter(e.key));(coopStoredState.decks||[]).slice(0,5).forEach((row,r)=>(row||[]).slice(0,5).forEach((key,s)=>coopDecks[r][s]=coopFindCharacter(key)));(coopStoredState.deckPowers||[]).slice(0,5).forEach((row,r)=>(row||[]).slice(0,5).forEach((power,s)=>coopDeckPowers[r][s]=Math.max(0,Number(power)||0)));for(let r=0;r<COOP_MAX_ROWS;r++)for(let slot=0;slot<COOP_SLOTS;slot++)if(coopDecks[r][slot]&&!(Number(coopDeckPowers[r][slot])>0))coopDeckPowers[r][slot]=Math.max(0,Number(coopDecks[r][slot]?.details?.limitPower??coopDecks[r][slot]?.details?.power??0)||0)}syncCoopVisibleRows();renderCoopEnemies();renderCoopDecks();renderCoopProposalHistory();initCoopWasm();coopPickInitialTab()}
function syncCoopVisibleRows(){let last=-1;for(let r=0;r<COOP_MAX_ROWS;r++)if(coopDecks[r].some(Boolean))last=r;coopVisibleRows=Math.min(COOP_MAX_ROWS,Math.max(1,last+2))}
function saveCoopState(){let state={detailMode:coopDetailMode,visibleRows:coopVisibleRows,enemies:coopEnemies.map(e=>({key:coopCharacterKey(e.character),hp:e.hp,attribute:e.attribute})),decks:coopDecks.map(row=>row.map(coopCharacterKey)),deckPowers:coopDeckPowers.map(row=>row.slice())};try{localStorage.setItem(COOP_STORAGE_KEY,JSON.stringify(state));coopStoredState=state}catch{}}
function syncCoopDetailMode(){let b=$('coopDetailMode');b.textContent=coopDetailMode?'詳細モード ON':'詳細モード OFF';b.setAttribute('aria-pressed',String(coopDetailMode));$('page-coop')?.classList.toggle('coop-detail-on',coopDetailMode)}
function coopAttrOptions(value){return ATTRS.map(a=>`<option value="${a}"${a===value?' selected':''}>${a}</option>`).join('')}
function coopImage(c){if(!c?.imageUrl)return '<span class="coop-portrait"></span>';return charIconHTML(c,{lazy:true,decorative:true,className:'coop-portrait'})}
function coopEnemyExtraHpMultiplier(c){return c?.name==='ゆる神の像＆ピヨか？'?5:1}
function coopScaledHp(i){let e=coopEnemies[i];return Math.floor((e.hp||0)*COOP_LAYER_MULTIPLIERS[Math.floor(i/3)]*coopEnemyExtraHpMultiplier(e.character))}
function renderCoopEnemies(){let box=$('coopEnemies');box.innerHTML='<div id="coopEnemiesBody" class="coop-enemies-body"></div>';let allBody=$('coopEnemiesBody');for(let layer=0;layer<5;layer++){let group=document.createElement('section');group.className='coop-layer';group.innerHTML=`<h3 class="coop-layer-title">${layer+1}層</h3><div class="coop-layer-body"></div>`;let body=group.querySelector('.coop-layer-body');for(let pos=0;pos<3;pos++){let i=layer*3+pos,e=coopEnemies[i],row=document.createElement('article'),label=`${layer+1}層${['左','真ん中','右'][pos]}:${e.character?.name||'敵キャラを選択'}`;row.className='coop-enemy-card';row.innerHTML=`<button type="button" class="coop-character coop-character-image-only" data-char-drag="coop-enemy:${i}" aria-label="${esc(label)}" title="${esc(e.character?.name||'敵キャラを選択')}">${coopImage(e.character)}</button><div class="coop-enemy-manual"${coopDetailMode?'':' hidden'}><label><span>無凸HP</span><input type="number" min="0" step="any" value="${e.hp||0}"></label><label><span>属性</span><select>${coopAttrOptions(e.attribute)}</select></label></div>`;row.querySelector('.coop-character').onclick=()=>openCoopPicker('enemy',i);let input=row.querySelector('input'),select=row.querySelector('select');input.oninput=ev=>{e.hp=Math.max(0,+ev.target.value||0);calculateCoop();saveCoopState()};select.oninput=ev=>{e.attribute=ev.target.value;calculateCoop();saveCoopState()};body.append(row)}allBody.append(group)}}
function renderCoopDecks(){let box=$('coopDeckRows');box.innerHTML='';for(let r=0;r<coopVisibleRows;r++){let row=document.createElement('section');row.className='coop-deck-row';row.innerHTML=`<div class="coop-deck-head" role="button" tabindex="0" aria-expanded="true"><h3>デッキ${r+1}</h3><span class="coop-deck-arrow">▼</span><div class="coop-deck-actions">${r===0?'<button class="mini-reset coop-autofill" type="button">デッキ1のみ自動入力</button>':''}<button class="mini-reset coop-copy" type="button">${coopClipboard===r?'コピー中':'コピー'}</button>${coopClipboard!==null&&coopClipboard!==r?'<button class="mini-reset coop-paste" type="button">ペースト</button>':''}<button class="mini-reset danger coop-delete" type="button">デッキ削除</button></div></div><div class="coop-deck-body"><div class="coop-deck-slots"></div><div class="coop-row-result" id="coopRowResult${r}"></div></div>`;let slots=row.querySelector('.coop-deck-slots');for(let s=0;s<5;s++){let c=coopDecks[r][s],power=Math.max(0,Number(coopDeckPowers[r][s])||0),lbMax=limitBreakMax(c),lbManual=lbMax>0&&(coopManualPowerSlots.get(r*5+s)===c||limitBreakFind(c,'power',power)<0),card=document.createElement('article');card.className='coop-deck-slot';card.innerHTML=`<div class="coop-slot-main"><button type="button" class="coop-character coop-character-image-only" data-coop-deck-picker="${r*5+s}" data-char-drag="coop-deck:${r*5+s}" aria-label="${esc(c?.name||'味方キャラを選択')}" title="${esc(c?.name||'味方キャラを選択')}">${coopImage(c)}</button><div class="coop-ally-power"${coopDetailMode?'':' hidden'}><span>Power</span>${lbMax?`<select class="coop-ally-limit" aria-label="凸数">${limitBreakOptions(c,'power',power,{withValue:false,manual:lbManual})}</select><b class="coop-ally-power-value"${lbManual?' hidden':''}>${power.toLocaleString()}</b>`:''}<input type="number" min="0" step="1" aria-label="Power" value="${power}"${c?'':' disabled'}${lbMax&&!lbManual?' hidden':''}></div><div class="coop-slot-actions"><button type="button" class="mini-reset danger coop-character-delete"${c?'':' hidden'}>削除</button><button type="button" class="mini-reset coop-skill-check">スキル確認</button></div></div>`;let powerInput=card.querySelector('.coop-ally-power input');if(powerInput)powerInput.oninput=ev=>{coopDeckPowers[r][s]=Math.max(0,Number(ev.target.value)||0);calculateCoop();saveCoopState()};let limitSelect=card.querySelector('.coop-ally-limit');if(limitSelect)limitSelect.onchange=()=>{let manual=limitSelect.value==='manual';if(manual)coopManualPowerSlots.set(r*5+s,c);else coopManualPowerSlots.delete(r*5+s);if(!manual)coopDeckPowers[r][s]=limitBreakValue(c,'power',Number(limitSelect.value));renderCoopDecks();calculateCoop();saveCoopState();if(manual)$('coopDeckRows').querySelectorAll('.coop-ally-power input')[r*5+s]?.focus()};card.querySelector('.coop-skill-check').onclick=()=>toggleCoopSkillDetail(r,s,row.querySelector('.coop-deck-skill-detail'));card.querySelector('.coop-character-delete').onclick=()=>{coopDecks[r][s]=null;coopDeckPowers[r][s]=0;syncCoopVisibleRows();renderCoopDecks();saveCoopState()};slots.append(card)}let sharedSkill=document.createElement('div');sharedSkill.className='coop-skill-detail coop-deck-skill-detail';sharedSkill.hidden=true;row.querySelector('.coop-deck-body').insertBefore(sharedSkill,row.querySelector('.coop-row-result'));row.querySelector('.coop-autofill')?.addEventListener('click',recommendCoopDecks);row.querySelector('.coop-delete')?.addEventListener('click',()=>deleteCoopDeck(r));row.querySelector('.coop-copy').onclick=()=>{coopClipboard=r;renderCoopDecks()};row.querySelector('.coop-paste')?.addEventListener('click',()=>{coopDecks[r]=coopNormalizeDeckRow(coopDecks[coopClipboard]);coopDeckPowers[r]=coopDeckPowers[coopClipboard].slice();syncCoopVisibleRows();renderCoopDecks();saveCoopState()});let head=row.querySelector('.coop-deck-head'),deckArrow=row.querySelector('.coop-deck-arrow'),toggleDeck=()=>{if(!matchMedia('(max-width:999px)').matches)return;let closed=row.classList.toggle('mobile-closed');head.setAttribute('aria-expanded',String(!closed));deckArrow.textContent=closed?'▶':'▼'};head.addEventListener('click',event=>{if(!event.target.closest('button'))toggleDeck()});head.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&!event.target.closest('button')){event.preventDefault();toggleDeck()}});box.append(row)}calculateCoop()}

function coopBindDeckPickerClicks(){let page=$('page-coop');if(!page||page.dataset.deckPickerBound==='1')return;page.dataset.deckPickerBound='1';page.addEventListener('click',event=>{let button=event.target.closest?.('[data-coop-deck-picker]');if(!button||!page.contains(button))return;event.preventDefault();event.stopPropagation();let index=Number(button.dataset.coopDeckPicker);if(Number.isInteger(index)&&index>=0&&index<COOP_MAX_ROWS*COOP_SLOTS)openCoopPicker('deck',index)})}
function openCoopPicker(type,index){if(typeof pickerMultiMode!=='undefined')pickerMultiMode=null;battlePickHook=null;battlePickKeep=false;$('pickerDeck').hidden=true;$('picker').classList.remove('picker-side','picker-multi');coopPickerTarget={type,index};pickerPurpose=type==='deck'&&index%5>0?'coopDeckRestricted':'character';$('pickerTitle').textContent=type==='enemy'?'敵キャラを選択':'味方キャラを選択';$('pickerSearch').value='';if(typeof pickerNav!=='undefined'){pickerNav.mode='filter';pickerFilter.view='results'}ensurePickerTools();renderPicker();$('picker').hidden=false}
function chooseCoopCharacter(c){let t=coopPickerTarget;if(!t)return false;if(t.type==='report-random'){coopRandomEntries[t.index].character=c;coopPickerTarget=null;$('picker').hidden=true;coopRandomSave();renderCoopRandomReport();return true;}if(t.type==='enemy'){let e=coopEnemies[t.index],d=c.details||{};e.character=c;e.hp=Number(d.hp||0);e.attribute=norm(d.attribute)}else{let r=Math.floor(t.index/5),s=t.index%5,key=coopCharacterKey(c);for(let slot=0;slot<COOP_SLOTS;slot++){if(slot!==s&&coopCharacterKey(coopDecks[r][slot])===key){coopDecks[r][slot]=null;coopDeckPowers[r][slot]=0}}coopDecks[r][s]=c;coopDeckPowers[r][s]=Math.max(0,Number(c?.details?.limitPower??c?.details?.power??0)||0);syncCoopVisibleRows()}coopPickerTarget=null;$('picker').hidden=true;renderCoopEnemies();renderCoopDecks();saveCoopState();return true}
// キャラ画像のドラッグ&ドロップ(部品は app.js の registerCharDrag)。同じ種類の枠どうしは入れ替え、別の種類の枠からは選択と同じ扱いで置く
function coopDropPlace(type,id,c){coopPickerTarget={type,index:Number(id)};chooseCoopCharacter(c)}
function coopIsEnemyDrop(c){let key=coopCharacterKey(c);return !!key&&coopEnemies.some(e=>coopCharacterKey(e.character)===key)}
function coopDeckSlotAccepts(id,c,from){let index=Number(id),r=Math.floor(index/COOP_SLOTS),s=index%COOP_SLOTS,key=coopCharacterKey(c);if(s>0&&!pickerSkillAllowed(c,'coopDeckRestricted')&&!coopIsEnemyDrop(c)&&!(from?.kind==='coop-deck'&&Number(from.id)%COOP_SLOTS>0))return false;return coopDecks[r].every((x,slot)=>slot===s||coopCharacterKey(x)!==key||(from?.kind==='coop-deck'&&Number(from.id)===r*COOP_SLOTS+slot))}
registerCharDrag('coop-enemy',{get:id=>coopEnemies[id]?.character||null,place:(id,c)=>coopDropPlace('enemy',id,c),swap:(a,b)=>{let x=coopEnemies[a],y=coopEnemies[b];[x.character,y.character]=[y.character,x.character];[x.hp,y.hp]=[y.hp,x.hp];[x.attribute,y.attribute]=[y.attribute,x.attribute];renderCoopEnemies();calculateCoop();saveCoopState()}});
registerCharDrag('coop-deck',{get:id=>coopDecks[Math.floor(id/COOP_SLOTS)]?.[id%COOP_SLOTS]||null,accepts:coopDeckSlotAccepts,place:(id,c)=>coopDropPlace('deck',id,c),swap:(a,b)=>{a=Number(a);b=Number(b);let ra=Math.floor(a/COOP_SLOTS),sa=a%COOP_SLOTS,rb=Math.floor(b/COOP_SLOTS),sb=b%COOP_SLOTS;[coopDecks[ra][sa],coopDecks[rb][sb]]=[coopDecks[rb][sb],coopDecks[ra][sa]];[coopDeckPowers[ra][sa],coopDeckPowers[rb][sb]]=[coopDeckPowers[rb][sb],coopDeckPowers[ra][sa]];const ma=coopManualPowerSlots.get(a),mb=coopManualPowerSlots.get(b);if(mb)coopManualPowerSlots.set(a,mb);else coopManualPowerSlots.delete(a);if(ma)coopManualPowerSlots.set(b,ma);else coopManualPowerSlots.delete(b);syncCoopVisibleRows();renderCoopDecks();saveCoopState()}});
registerCharDrag('coop-report',{get:id=>coopRandomEntries[id]?.character||null,place:(id,c)=>coopDropPlace('report-random',id,c),swap:(a,b)=>{[coopRandomEntries[a],coopRandomEntries[b]]=[coopRandomEntries[b],coopRandomEntries[a]];coopRandomSave();renderCoopRandomReport()}});
function effectDuration(e){let n=Number(e?.duration);return Number.isFinite(n)&&n>0?Math.floor(n):1}
function shortenValue(e){let v=raw(e?.value??e?.amount??e?.['効果量']);return Number.isFinite(v)?Math.max(0,Math.floor(v)):0}
function coopStructuredEffectValid(e){return !!e&&e.needsReview!==true&&typeof e.effect==='string'&&e.effect.length>0}
function coopScopeIsSelf(e){return /自身|自分/.test(String(e?.applier??''))}
function coopScopeIsLeader(e){return /リーダー/.test(String(e?.applier??''))}
function coopAllyMatchesEffect(e,owner,recipient,source,ownerRow=null,recipientRow=null,recipientSlot=null){if(!recipient)return false;if(coopScopeIsSelf(e)){if(ownerRow!=null&&recipientRow!=null&&ownerRow!==recipientRow)return false;if(recipientSlot!=null&&recipientSlot<source)return false}if(coopScopeIsLeader(e)&&recipientRow!==0)return false;return matches(norm(recipient.details?.attribute),e?.applierAttribute??e?.applier??'全')}
function coopEffectApplies(x,attacker,enemy){return coopAllyMatchesEffect(x.effect,x.owner,attacker,x.source,x.deckRow,x.recipientRow,x.recipientSlot)&&targetMatches(x.effect,enemy.attribute)}
function coopTimelineKey(row,source){return `${row}:${source}`}
function coopShortenFor(events,recipient,recipientRow,recipientSlot){let total=0;for(let x of events)if(x.source===recipientSlot&&coopAllyMatchesEffect(x.effect,x.owner,recipient,x.source,x.deckRow,recipientRow,recipientSlot))total+=shortenValue(x.effect);return total}
function coopBuildSkillTimeline(decks,lastSlot){let shortens=[],available=new Map(),counts=new Map();for(let row=0;row<decks.length;row++)for(let slot=0;slot<COOP_SLOTS;slot++){let c=decks[row]?.[slot];if(!c)continue;let turn=Number(c.details?.skillTurn??0);counts.set(coopTimelineKey(row,slot),Number.isFinite(turn)?turn:0)}for(let source=0;source<=lastSlot;source++){if(source>0)for(let [key,value] of counts)counts.set(key,value-1);let changed=true;while(changed){changed=false;for(let row=0;row<decks.length;row++){let owner=decks[row]?.[source],key=coopTimelineKey(row,source);if(!owner||available.has(key)||(counts.get(key)??Infinity)>0)continue;let effects=skillEffectsOf(owner).filter(coopStructuredEffectValid),turn=Number(owner.details?.skillTurn??0);available.set(key,{owner,row,source,turn:Number.isFinite(turn)?turn:0,availableTurn:source,effects});for(let effect of effects){if(en(effect)!=='短縮')continue;let amount=shortenValue(effect);if(amount<=0)continue;shortens.push({effect,owner,source,deckRow:row});for(let recipientRow=0;recipientRow<decks.length;recipientRow++){let recipientSlot=source,recipient=decks[recipientRow]?.[recipientSlot],recipientKey=coopTimelineKey(recipientRow,recipientSlot);if(!recipient||available.has(recipientKey))continue;if(coopAllyMatchesEffect(effect,owner,recipient,source,row,recipientRow,recipientSlot))counts.set(recipientKey,(counts.get(recipientKey)??0)-amount)}changed=true}}}}return{shortens,available,counts}}
function coopAllDeckSkills(slot,recipient,enemyAttr='',recipientRow=null,preparedTimeline=null,preparedDecks=null){let decks=preparedDecks||coopDecks.slice(0,coopVisibleRows),timeline=preparedTimeline||coopBuildSkillTimeline(decks,slot),active=[],sources=[];for(let row=0;row<decks.length;row++){let states=[];for(let source=0;source<=slot;source++){let state=timeline.available.get(coopTimelineKey(row,source));if(!state)continue;states.push(state);for(let effect of state.effects){if(en(effect)==='短縮')continue;let duration=effectDuration(effect);if(source+duration>slot)active.push({effect,owner:state.owner,source,duration,remaining:source+duration-slot,deckRow:row,recipientRow,recipientSlot:slot})}}sources.push({row,state:{activated:states}})}let shorten=coopShortenFor(timeline.shortens,recipient,recipientRow,slot);return{active,shorten,sources}}
function coopConditionText(value,fallback='指定なし'){let v=String(value??'').trim();return v||fallback}
function coopAllyCondition(e){let scope=coopConditionText(e?.applier,'味方'),attr=coopConditionText(e?.applierAttribute,'全');return `${scope} / 味方属性:${attr}`}
function coopEnemyCondition(e){return `敵属性:${coopConditionText(e?.targetAttribute,'全')}`}
function coopRecipientMatches(x,recipient){return coopAllyMatchesEffect(x.effect,x.owner,recipient,x.source,x.deckRow,x.recipientRow,x.recipientSlot)}
function coopAppliedSkillLabel(x,recipient,slot){if(!coopRecipientMatches(x,recipient))return null;let e=x.effect,n=en(e),v=amt(e),remaining=Math.max(1,x.remaining??(x.source+effectDuration(e)-slot)),effect='';if(n==='攻撃力アップ'&&Number.isFinite(v))effect=`攻撃力${fmt(v)}%増加`;else if(n==='連撃')effect=`${Math.max(1,Math.floor(raw(e.value??e.amount)))}回連撃`;else if(n==='全体攻撃')effect='全体攻撃';else return null;return {owner:x.owner?.name||'不明',duration:`${remaining}ターン`,effect,ally:coopAllyCondition(e),enemy:coopEnemyCondition(e)}}
function coopSkillMergeKey(x){return [x.duration,x.effect,x.ally,x.enemy].join('|')}
function toggleCoopSkillDetail(row,slot,box){let shouldOpen=box.hidden;document.querySelectorAll('.coop-skill-detail').forEach(x=>x.hidden=true);if(!shouldOpen)return;let recipient=coopDecks[row][slot];if(!recipient){box.innerHTML='<section><p>キャラを選択してください</p></section>';box.hidden=false;return}let skill=coopAllDeckSkills(slot,recipient,'',row),rawItems=skill.active.map(x=>{let item=coopAppliedSkillLabel(x,recipient,slot);return item?{...item,deckRow:x.deckRow}:null}).filter(Boolean),merged=new Map();for(let item of rawItems){let key=coopSkillMergeKey(item),entry=merged.get(key);if(!entry){entry={...item,count:0,sources:[]};merged.set(key,entry)}entry.count++;entry.sources.push(`デッキ${item.deckRow+1}/${item.owner}`)}let items=[...merged.values()],sameCount=rawItems.filter(x=>x.deckRow===row).length,otherCount=rawItems.length-sameCount,html=items.map(x=>`<article class="coop-applied-skill"><b>${esc(x.duration)}の間、${esc(x.effect)}${x.count>1?` ×${x.count}件`:''}</b><small>発動元: ${esc(x.sources.join('、'))}</small><small>適用条件: ${esc(x.ally)} / ${esc(x.enemy)}</small></article>`).join('');box.innerHTML=`<section><b>${esc(recipient.name||`${slot+1}枠目のキャラ`)}</b><small>累積短縮: ${skill.shorten} / 同じデッキ由来: ${sameCount}件 / 他デッキ由来: ${otherCount}件</small><div>${html||'<p>適用中のスキルなし</p>'}</div></section>`;box.hidden=false}
function coopChangedAttribute(e,current){let values=[e?.changedAttribute,e?.changeAttribute,e?.toAttribute,e?.destinationAttribute,e?.attribute,e?.value,e?.amount,e?.['変更先属性'],e?.['変化先属性']];for(let value of values){let attr=norm(value);if(value!=null&&ATTRS.includes(attr))return attr}return current}
function coopAttackProfile(c,enemy,skill,powerOverride=null){if(!c||!enemy?.hp)return{perHit:0,hits:0};let d=c.details||{},hasPowerOverride=coopDetailMode&&powerOverride!==null&&powerOverride!==undefined&&powerOverride!==''&&Number.isFinite(Number(powerOverride)),power=hasPowerOverride?Math.max(0,Number(powerOverride)):Math.max(0,Number(d.limitPower??d.power??0)||0),attr=norm(d.attribute),atk=1,hits=1,all=false;for(let x of skill.active){let e=x.effect;if(!coopEffectApplies(x,c,enemy))continue;let n=en(e),v=amt(e);if(n==='色変')attr=coopChangedAttribute(e,attr);else if(n==='攻撃力アップ'&&Number.isFinite(v))atk*=1+v/100;else if(n==='連撃')hits+=Math.max(1,Math.floor(raw(e.value??e.amount)))-1;else if(n==='全体攻撃')all=true}let fixedBase=typeof coopFixedDamageMultiplier==='function'?coopFixedDamageMultiplier():COOP_DAMAGE_BASE;return{perHit:Math.floor(power*fixedBase*(MATCH[attr]?.[enemy.attribute]??1)*atk),hits,all}}
function coopDamage(c,enemy,skill){let attack=coopAttackProfile(c,enemy,skill);return attack.perHit*(attack.all?1:attack.hits)}
function coopAttackOutcomes(hps,hitDamages,hits,initialTarget,all=false){if(all){let next=hps.slice();for(let pos=0;pos<3;pos++)if(next[pos]>0)next[pos]=Math.max(0,next[pos]-hitDamages[pos]);return[next]}let out=[],seen=new Set();function walk(left,current,fixed){if(left<=0||!current.some(h=>h>0)){let key=current.join(',');if(!seen.has(key)){seen.add(key);out.push(current)}return}let living=[];for(let pos=0;pos<3;pos++)if(current[pos]>0)living.push(pos);let targets=fixed!=null&&current[fixed]>0?[fixed]:living;for(let target of targets){let next=current.slice();next[target]=Math.max(0,next[target]-hitDamages[target]);walk(left-1,next,fixed!=null&&next[fixed]>0?fixed:null)}}walk(hits,hps.slice(),initialTarget);return out}
function permutations(a){if(a.length<2)return[a.slice()];let out=[];a.forEach((v,i)=>permutations(a.slice(0,i).concat(a.slice(i+1))).forEach(p=>out.push([v,...p])));return out}
function layerOutcome(order,layer,stopOnFailure=false){let initial=[0,1,2].map(pos=>coopScaledHp(layer*3+pos)),configured=initial.some(Boolean);if(!configured)return{configured:false,all:false,some:false,fail:null,success:null};let all=true,some=false,fail=null,success=null,aborted=false,decks=coopDecks.slice(0,coopVisibleRows),timeline=coopBuildSkillTimeline(decks,layer),profiles=new Map();for(let r of order){let c=coopDecks[r]?.[layer];if(!c){profiles.set(r,null);continue}let hitDamages=[0,1,2].map(pos=>{let i=layer*3+pos,e={...coopEnemies[i],hp:Math.max(1,initial[pos])},skill=coopAllDeckSkills(layer,c,e.attribute,r,timeline,decks);return coopAttackProfile(c,e,skill,coopDeckPowers[r]?.[layer]).perHit}),samplePos=initial.findIndex(hp=>hp>0),hits=0;if(samplePos>=0){let i=layer*3+samplePos,e={...coopEnemies[i],hp:Math.max(1,initial[samplePos])},skill=coopAllDeckSkills(layer,c,e.attribute,r,timeline,decks);let attack=coopAttackProfile(c,e,skill,coopDeckPowers[r]?.[layer]);hits=attack.hits;var allAttack=attack.all}profiles.set(r,{hitDamages,hits,all:!!allAttack})}function finish(hps,path){let ok=hps.every(h=>h<=0),record={order:order.slice(),targets:path.slice(),remaining:hps.slice()};all=all&&ok;some=some||ok;if(ok&&!success)success=record;if(!ok&&!fail){fail=record;if(stopOnFailure)aborted=true}}function walk(step,hps,path){if(aborted)return;let living=hps.map((hp,pos)=>hp>0?pos:-1).filter(pos=>pos>=0);if(!living.length||step===order.length){finish(hps,path);return}let r=order[step],profile=profiles.get(r);if(!profile){walk(step+1,hps,path.concat(null));return}for(let pos of living){for(let next of coopAttackOutcomes(hps,profile.hitDamages,profile.hits,pos,profile.all)){walk(step+1,next,path.concat(pos));if(aborted)return}}}walk(0,initial,[]);return{configured:true,all,some,fail,success}}
function coopFailureText(layer,x){if(!x?.fail)return'';let order=x.fail.order.map(r=>`D${r+1}`).join('→'),targets=x.fail.targets.map(p=>p==null?'攻撃なし':['左','真ん中','右'][p]).join('→'),remaining=x.fail.remaining.map((hp,i)=>`${['左','真ん中','右'][i]}:${Math.ceil(hp).toLocaleString()}`).join('、');return `${layer+1}層: デッキ順 ${order} / 攻撃先 ${targets} / 最終残HP ${remaining}`}
let coopLastManualResult=null;
function coopDisplayPower(c,powerOverride=null){let d=c?.details||{},hasPowerOverride=coopDetailMode&&powerOverride!==null&&powerOverride!==undefined&&powerOverride!==''&&Number.isFinite(Number(powerOverride));return hasPowerOverride?Math.max(0,Number(powerOverride)):Math.max(0,Number(d.limitPower??d.power??0)||0)}
function coopLayerAppliedSummaries(c,skill,slot){
 let out=[];
 if(skill.shorten>0)out.push(`短縮 ${skill.shorten}`);
 let merged=new Map(),baseAttr=norm(c?.details?.attribute),changedAttr=baseAttr;
 for(let x of skill.active){
  if(!coopRecipientMatches(x,c))continue;
  if(en(x.effect)==='色変'){changedAttr=coopChangedAttribute(x.effect,changedAttr);continue}
  let item=coopAppliedSkillLabel(x,c,slot);if(!item)continue;
  let key=`${item.effect}|${item.enemy}`;
  let entry=merged.get(key)||{effect:item.effect,enemy:item.enemy,count:0};
  entry.count++;merged.set(key,entry);
 }
 if(changedAttr!==baseAttr)out.push(`色変(${baseAttr}→${changedAttr})`);
 for(let entry of merged.values()){
  let cond=entry.enemy==='敵属性:全'?'':` (${entry.enemy})`;
  out.push(`${entry.effect}${entry.count>1?`×${entry.count}`:''}${cond}`);
 }
 return{items:out,attr:changedAttr,baseAttr};
}
function coopJudgeFailureHtml(layer,fail){
 if(!fail)return'';
 let order=(fail.order||[]).map(r=>`デッキ${r+1}`).join(' → ');
 let targets=(fail.targets||[]).map(p=>p==null?'攻撃なし':['左','真ん中','右'][p]).join(' → ');
 let remaining=(fail.remaining||[]).map((hp,i)=>{
  let v=Math.ceil(Number(hp)||0);
  return `<span class="coop-judge-rem-item${v>0?' is-alive':''}">${['左','真ん中','右'][i]}: ${v.toLocaleString()}</span>`;
 }).join('');
 return `<section class="coop-judge-failure-box"><h3>失敗例（${layer+1}層目）</h3><dl class="coop-judge-failure-list"><dt>デッキ順</dt><dd>${esc(order)}</dd><dt>攻撃先</dt><dd>${esc(targets)}</dd><dt>最終残HP</dt><dd class="coop-judge-rem-list">${remaining}</dd></dl></section>`;
}
function renderCoopJudgeDetailBody(){
 let res=coopLastManualResult;
 if(!res||res.status==='empty'||!res.activeRows?.length){return'<p class="coop-judge-detail-empty">敵と味方デッキを入力すると、各層の詳細が表示されます。</p>'}
 let selfText=$('coopSelfMode')?.checked?'自力 ON':'自力 OFF';
 let levelEl=$('coopQuestionLevel');
 let levelText=levelEl?.selectedOptions?.[0]?.textContent||'高3以上';
 let multText=Number(res.damageBase||0).toFixed(4).replace(/0+$/,'').replace(/\.$/,'');
 let summary=`<section class="coop-judge-summary" data-status="${esc(res.status)}"><div class="coop-judge-summary-main"><span class="coop-judge-badge">${esc(res.label)}</span><span class="coop-judge-cond">${esc(selfText)} / 問題:${esc(levelText)} / 倍率 ×${esc(multText)} / ${res.activeRows.length}デッキ</span></div></section>`;
 let failureHtml=res.problem?.witness?.fail?coopJudgeFailureHtml(res.problem.layer,res.problem.witness.fail):'';
 let decks=coopDecks.slice(0,coopVisibleRows);
 let layersHtml='';
 for(let layer=0;layer<5;layer++){
  let initial=[0,1,2].map(pos=>coopScaledHp(layer*3+pos)),configured=initial.some(Boolean);
  let layerStatus='empty',layerBadge='敵未入力';
  if(configured){
   if(res.status==='certain'){layerStatus='certain';layerBadge='確定撃破'}
   else if(res.problem){
    if(layer<res.problem.layer){layerStatus='certain';layerBadge='確定撃破'}
    else if(layer===res.problem.layer){layerStatus=res.problem.some?'random':'failed';layerBadge=res.problem.some?'ランダム撃破':'撃破不可'}
    else{layerStatus='pending';layerBadge='未到達（参考）'}
   }
  }
  let enemiesHtml=[0,1,2].map(pos=>{
   let i=layer*3+pos,e=coopEnemies[i],hp=initial[pos],posName=['左','真ん中','右'][pos];
   if(!hp)return`<div class="coop-judge-enemy is-empty"><span class="coop-judge-pos">${posName}</span><span class="coop-judge-enemy-empty">未入力</span></div>`;
   return`<div class="coop-judge-enemy"><span class="coop-judge-pos">${posName}</span>${e.character?.imageUrl?charIconHTML(e.character,{lazy:false,decorative:true,className:'coop-judge-icon'}):''}<div class="coop-judge-enemy-info"><b>${esc(e.character?.name||'手入力')}</b><span>${esc(e.attribute)} / HP ${hp.toLocaleString()}</span></div></div>`;
  }).join('');
  let timeline=coopBuildSkillTimeline(decks,layer);
  let attacksHtml=res.activeRows.map(r=>{
   let c=coopDecks[r]?.[layer];
   if(!c)return`<div class="coop-judge-attack is-empty"><span class="coop-judge-deck-tag">デッキ${r+1}</span><span class="coop-judge-attack-empty">キャラなし（攻撃なし）</span></div>`;
   let power=coopDisplayPower(c,coopDeckPowers[r]?.[layer]);
   let baseSkill=coopAllDeckSkills(layer,c,'',r,timeline,decks);
   let skillInfo=coopLayerAppliedSummaries(c,baseSkill,layer);
   let dmgCells=[0,1,2].map(pos=>{
    let posName=['左','真ん中','右'][pos];
    if(!initial[pos])return`<span class="coop-judge-dmg is-none">${posName}: -</span>`;
    let i=layer*3+pos,enemy={...coopEnemies[i],hp:Math.max(1,initial[pos])};
    let skill=coopAllDeckSkills(layer,c,enemy.attribute,r,timeline,decks);
    let atk=coopAttackProfile(c,enemy,skill,coopDeckPowers[r]?.[layer]);
    let total=atk.perHit*(atk.all?1:atk.hits);
    let detail=atk.all?`${atk.perHit.toLocaleString()}(全体)`:atk.hits>1?`${atk.perHit.toLocaleString()}×${atk.hits}=${total.toLocaleString()}`:atk.perHit.toLocaleString();
    let kill=total>=initial[pos]?' is-kill':'';
    return`<span class="coop-judge-dmg${kill}">${posName}: ${detail}</span>`;
   }).join('');
   let attrLabel=skillInfo.attr!==skillInfo.baseAttr?`${skillInfo.baseAttr}→${skillInfo.attr}`:skillInfo.baseAttr;
   let skillLine=skillInfo.items.length?`<div class="coop-judge-skills">${skillInfo.items.map(s=>`<span>${esc(s)}</span>`).join('')}</div>`:'';
   return`<div class="coop-judge-attack"><div class="coop-judge-attack-head"><span class="coop-judge-deck-tag">デッキ${r+1}</span>${c.imageUrl?charIconHTML(c,{lazy:false,decorative:true,className:'coop-judge-icon'}):''}<div class="coop-judge-attack-meta"><b>${esc(c.name)}</b><span>${esc(attrLabel)} / Power ${power.toLocaleString()}</span></div></div><div class="coop-judge-dmg-row">${dmgCells}</div>${skillLine}</div>`;
  }).join('');
  layersHtml+=`<section class="coop-judge-layer" data-status="${layerStatus}"><header class="coop-judge-layer-head"><h3>${layer+1}層</h3><span class="coop-judge-layer-badge">${esc(layerBadge)}</span></header><div class="coop-judge-enemies">${enemiesHtml}</div><div class="coop-judge-attacks">${attacksHtml}</div></section>`;
 }
 return `${summary}${failureHtml}<div class="coop-judge-layers">${layersHtml}</div>`;
}
function openCoopJudgeDetail(){
 let overlay=$('coopJudgeDetail'),body=$('coopJudgeDetailBody');
 if(!overlay||!body)return;
 body.innerHTML=renderCoopJudgeDetailBody();
 overlay.hidden=false;
 $('coopJudgeDetailClose')?.focus();
}
function closeCoopJudgeDetail(){let overlay=$('coopJudgeDetail');if(overlay)overlay.hidden=true}
function coopBindJudgeDetail(){
 let btn=$('coopJudgeDetailBtn'),overlay=$('coopJudgeDetail'),close=$('coopJudgeDetailClose');
 if(btn&&!btn.dataset.bound){btn.dataset.bound='1';btn.onclick=openCoopJudgeDetail}
 if(close&&!close.dataset.bound){close.dataset.bound='1';close.onclick=closeCoopJudgeDetail}
 if(overlay&&typeof bindOverlayBackdropClose==='function')bindOverlayBackdropClose(overlay,closeCoopJudgeDetail);
 if(!document.body.dataset.coopJudgeEscBound){
  document.body.dataset.coopJudgeEscBound='1';
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('coopJudgeDetail')&&!$('coopJudgeDetail').hidden)closeCoopJudgeDetail()});
 }
}
function calculateCoop(){if(!$('coopClearResult'))return;if(!coopWasmInitPromise&&typeof chars!=='undefined'&&Array.isArray(chars)&&chars.length)initCoopWasm();let activeRows=Array.from({length:coopVisibleRows},(_,r)=>r).filter(r=>coopDecks[r].some(Boolean));document.querySelectorAll('.coop-row-result').forEach(q=>q.textContent='');let resultBox=$('coopManualJudge');if(!activeRows.length){$('coopClearResult').textContent='味方デッキを入力してください';$('coopDamageResult').textContent='';$('coopResultDetails').textContent='';if(resultBox)resultBox.dataset.status='empty';coopLastManualResult={status:'empty',label:'味方デッキを入力してください',activeRows:[],configuredAny:false,problem:null,damageBase:coopFixedDamageMultiplier()};coopSyncTabs();return}let configuredAny=false,problem=null,usedWasm=false;if(coopWasmBridge){try{let r=coopWasmBridge.evaluateManual({enemies:coopEnemies,decks:coopDecks,deckPowers:coopDeckPowers,visibleRows:coopVisibleRows,detailMode:coopDetailMode,damageBase:coopFixedDamageMultiplier()});configuredAny=r.status!=='no_enemy'&&r.status!=='empty';if(r.status==='random'||r.status==='failed')problem={layer:r.failLayer,some:r.some,witness:r.witness?{fail:r.witness}:null};usedWasm=true}catch(e){console.warn('rcoop WASM manual fallback to JS:',e)}}if(!usedWasm){let orders=permutations(activeRows);for(let layer=0;layer<5;layer++){let configured=false,layerAll=true,layerSome=false,witness=null;for(let order of orders){let x=layerOutcome(order,layer);if(!x.configured)continue;configured=true;configuredAny=true;layerAll=layerAll&&x.all;layerSome=layerSome||x.some;if(x.fail&&!witness)witness=x}if(!configured)continue;if(!layerAll){problem={layer,some:layerSome,witness};break}}}let statusKey=problem?(problem.some?'random':'failed'):configuredAny?'certain':'empty';let status=!configuredAny?'敵を入力してください':problem?`${problem.some?'ランダム撃破':'撃破不可'}(${problem.layer+1}層目)`:'確定撃破';$('coopClearResult').textContent=status;$('coopDamageResult').textContent='';$('coopResultDetails').textContent='';if(resultBox)resultBox.dataset.status=statusKey;coopLastManualResult={status:statusKey,label:status,activeRows,configuredAny,problem,damageBase:coopFixedDamageMultiplier()};coopSyncTabs()}
function recommendCoopDecks(){for(let slot=0;slot<5;slot++){coopDecks[0][slot]=coopEnemies[slot*3+1].character;coopDeckPowers[0][slot]=Math.max(0,Number(coopDecks[0][slot]?.details?.limitPower??coopDecks[0][slot]?.details?.power??0)||0)}syncCoopVisibleRows();renderCoopDecks();saveCoopState()}
function deleteCoopDeck(row){if(row<0||row>=COOP_MAX_ROWS)return;coopDecks[row]=Array(COOP_SLOTS).fill(null);coopDeckPowers[row]=Array(COOP_SLOTS).fill(0);if(coopClipboard===row)coopClipboard=null;syncCoopVisibleRows();renderCoopDecks();saveCoopState()}
function coopPower(c){return Number(c?.details?.limitPower??c?.details?.power??0)||0}
function coopTurnZeroSkill(c){let turn=Number(c?.details?.skillTurn??0);if(turn!==0)return{active:[],shorten:0};let active=skillEffectsOf(c).filter(e=>coopStructuredEffectValid(e)&&['攻撃力アップ','連撃','色変','全体攻撃'].includes(en(e))).map(e=>({effect:e,owner:c,source:0,duration:effectDuration(e),remaining:effectDuration(e),deckRow:0,recipientRow:0,recipientSlot:0}));return{active,shorten:0}}
function coopOpeningDamage(c,e){return coopDamage(c,{...e,hp:coopScaledHp(coopEnemies.indexOf(e))},coopTurnZeroSkill(c))}
function coopProposalActiveShortens(slot){if(slot<=0)return[];let decks=coopDecks.slice(0,Math.max(1,coopVisibleRows)),timeline=coopBuildSkillTimeline(decks,slot);return timeline.shortens.filter(x=>x.source===slot&&shortenValue(x.effect)>0)}
function coopProposalCandidateReceivesShorten(slot,c,event){let amount=shortenValue(event.effect);if(amount<=0)return false;let turn=Number(c?.details?.skillTurn);if(!Number.isFinite(turn)||turn<slot||turn>slot+amount)return false;let rows=Math.max(1,coopProposalTargetDecks,coopVisibleRows);for(let row=0;row<rows;row++)if(coopAllyMatchesEffect(event.effect,event.owner,c,event.source,event.deckRow,row,slot))return true;return false}
function coopProposalInitialTurnAllowed(slot,c){let turn=Number(c?.details?.skillTurn);if(!Number.isFinite(turn))return false;if(slot<=0)return turn===0;if(turn===slot)return true;return coopProposalActiveShortens(slot).some(event=>coopProposalCandidateReceivesShorten(slot,c,event))}
function coopIsNormalYuru(c){return String(c?.largeCategory??'').trim()==='通常ゆる'}
function coopProposalPoolAll(slot,source=chars){return source.filter(c=>{if(coopIsExcluded(c))return false;let combat=skillEffectsOf(c).filter(e=>coopStructuredEffectValid(e)&&['攻撃力アップ','連撃','全体攻撃'].includes(en(e)));return c?.details?.rare!=='N'&&combat.length>0&&coopProposalInitialTurnAllowed(slot,c)&&(slot!==3||combat.some(e=>effectDuration(e)>=2))})}
function coopProposalIsLegendary(c){return [c?.details?.rare,c?.rare,c?.details?.middleCategory,c?.middleCategory].some(value=>String(value??'').trim()==='伝')}
function coopProposalHasDuplicateInCompletedDeck(candidate,totalDecks=coopProposalTargetDecks){
  for(let row=0;row<totalDecks;row++){
    let completed=coopProposalDeck(candidate,row),ids=completed.map(coopCharacterKey).filter(Boolean);
    if(new Set(ids).size!==ids.length||completed.filter(coopProposalIsLegendary).length>1)return true;
  }
  return false
}
function coopProposalDeck(candidate,row,sourceDecks=coopDecks,detailMode=coopDetailMode){let entered=sourceDecks[row]||Array(COOP_SLOTS).fill(null),deck=entered.map((c,slot)=>c||candidate[slot]||null);if(!detailMode){if(coopProposalEnemySecondFixed&&!deck[1])deck[1]=coopEnemies[3].character;if(row===1&&!deck[4])deck[4]=coopEnemies[12].character;if(row===2&&!deck[4])deck[4]=coopEnemies[14].character}return deck}
const coopProposalOrderCache=new Map();
function coopProposalLayerPlan(count,layer,preparedTimeline=null,preparedDecks=null){let initial=[0,1,2].map(pos=>coopScaledHp(layer*3+pos)),decks=preparedDecks||coopDecks.slice(0,count+1),timeline=preparedTimeline||coopBuildSkillTimeline(decks,layer),hitDamages=Array.from({length:count+1},()=>[0,0,0]),hits=Array(count+1).fill(0),all=Array(count+1).fill(false),signatures=[];for(let row=0;row<=count;row++){let attacker=decks[row]?.[layer];if(attacker){let entered=coopDecks[row]?.[layer],useEnteredPower=coopDetailMode&&!!entered&&coopCharacterKey(entered)===coopCharacterKey(attacker),powerOverride=useEnteredPower?coopDeckPowers[row]?.[layer]:null,skill=coopAllDeckSkills(layer,attacker,'',row,timeline,decks),samplePos=initial.findIndex(hp=>hp>0);for(let pos=0;pos<3;pos++){let i=layer*3+pos,enemy={...coopEnemies[i],hp:Math.max(1,initial[pos])},attack=coopAttackProfile(attacker,enemy,skill,powerOverride);hitDamages[row][pos]=attack.perHit;if(pos===samplePos){hits[row]=attack.hits;all[row]=attack.all}}}signatures[row]=`${all[row]?'A':'S'}:${hits[row]}:${hitDamages[row].join(',')}`}let pattern=signatures.map(signature=>signatures.indexOf(signature)).join(','),cacheKey=`${count}|${pattern}`,orders=coopProposalOrderCache.get(cacheKey);if(!orders){let seen=new Set();orders=[];for(let order of permutations(Array.from({length:count+1},(_,i)=>i))){let signature=order.map(row=>signatures[row]).join('>');if(seen.has(signature))continue;seen.add(signature);orders.push(order)}coopProposalOrderCache.set(cacheKey,orders)}return{initial,hitDamages,hits,all,orders}}
function coopProposalDeckIds(deck){return deck.map(coopCharacterKey)}
function coopProposalLayerCertain(order,plan){let memo=new Map();function solve(step,a,b,c){let key=`${step}|${a}|${b}|${c}`,cached=memo.get(key);if(cached!==undefined)return cached;if(a<=0&&b<=0&&c<=0){memo.set(key,true);return true}if(step===order.length){memo.set(key,false);return false}let row=order[step],d=plan.hitDamages[row];if(plan.all[row]){let result=solve(step+1,a>0?Math.max(0,a-d[0]):a,b>0?Math.max(0,b-d[1]):b,c>0?Math.max(0,c-d[2]):c);memo.set(key,result);return result}let hits=plan.hits[row];function attack(left,x,y,z,fixed){if(left<=0||x<=0&&y<=0&&z<=0)return solve(step+1,x,y,z);if(fixed===0&&x>0){let next=Math.max(0,x-d[0]);return attack(left-1,next,y,z,next>0?0:null)}if(fixed===1&&y>0){let next=Math.max(0,y-d[1]);return attack(left-1,x,next,z,next>0?1:null)}if(fixed===2&&z>0){let next=Math.max(0,z-d[2]);return attack(left-1,x,y,next,next>0?2:null)}if(x>0&&!attack(left-1,Math.max(0,x-d[0]),y,z,null))return false;if(y>0&&!attack(left-1,x,Math.max(0,y-d[1]),z,null))return false;if(z>0&&!attack(left-1,x,y,Math.max(0,z-d[2]),null))return false;return true}let result=true;if(a>0&&!attack(hits,a,b,c,0))result=false;if(result&&b>0&&!attack(hits,a,b,c,1))result=false;if(result&&c>0&&!attack(hits,a,b,c,2))result=false;memo.set(key,result);return result}return solve(0,plan.initial[0],plan.initial[1],plan.initial[2])}
function coopProposalItemDeck(item){if(Array.isArray(item?.deck)&&item.deck.length)return item.deck.map(c=>typeof c==='object'?c:coopFindCharacter(c));if(Array.isArray(item?.ids)&&item.ids.length)return item.ids.map(coopFindCharacter);if(Array.isArray(item)&&item.length)return item.map(c=>typeof c==='object'?c:coopFindCharacter(c));return[]}
function coopProposalCard(item,index,showFixedSlots=false){
 let isFull=Array.isArray(item?.fullDecks)&&item.fullDecks.length===3;
 if(isFull){
  let card=document.createElement('article'),rowsWrap=document.createElement('div');
  card.className='coop-proposal-card coop-proposal-card-full';rowsWrap.className='coop-proposal-full-rows';
  card.innerHTML=`<b>${index+1}</b>`;
  let copy=document.createElement('button');copy.type='button';copy.className='mini-reset coop-proposal-copy';copy.textContent='手動デッキへ追加';
  copy.onclick=()=>coopAddFullProposalToManual(item.fullDecks);
  card.append(copy);
  item.fullDecks.forEach((ids,rowIdx)=>{
   let deck=ids.map(id=>typeof id==='object'?id:coopFindCharacter(id)),rowEl=document.createElement('div'),images=document.createElement('div'),tag=document.createElement('span');
   rowEl.className='coop-proposal-full-row';tag.className='coop-proposal-full-tag';tag.textContent=`D${rowIdx+1}`;
   images.className='coop-proposal-images';
   for(let slot=0;slot<5;slot++){
    let c=deck[slot],cell=document.createElement('div');
    cell.className='coop-proposal-image-cell';
    if(c)cell.dataset.excludeKey=coopCharacterKey(c);
    if(c?.imageUrl){
     let img=createCharIcon(c,{lazy:true,title:c.name||''});
     img.tabIndex=0;img.setAttribute('role','button');
     img.onclick=()=>coopOpenProposalDetail(deck,slot);
     img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();coopOpenProposalDetail(deck,slot)}};
     cell.append(img);
    }else{let empty=document.createElement('span');empty.title=c?.name||`${slot+1}枠目`;cell.append(empty)}
    images.append(cell);
   }
   rowEl.append(tag,images);rowsWrap.append(rowEl);
  });
  card.append(rowsWrap);
  return card;
 }
 let deck=coopProposalItemDeck(item),card=document.createElement('article'),images=document.createElement('div'),provisional=item?.provisionalSlots||[];card.className='coop-proposal-card';images.className='coop-proposal-images';card.innerHTML=`<b>${index+1}</b>`;let copy=document.createElement('button');copy.type='button';copy.className='mini-reset coop-proposal-copy';copy.textContent='手動デッキへ追加';copy.onclick=()=>coopAddProposalToManual(deck);card.append(copy);for(let slot=0;slot<5;slot++){let fixed=!showFixedSlots&&!coopViewNeed(slot),c=deck[slot],isProvisional=!!provisional[slot],cell=document.createElement('div');cell.className='coop-proposal-image-cell';if(c&&!fixed)cell.dataset.excludeKey=coopCharacterKey(c);if(fixed){let blank=document.createElement('span');blank.style.visibility='hidden';blank.setAttribute('aria-hidden','true');cell.append(blank);images.append(cell);continue}if(isProvisional)cell.classList.add('is-provisional');if(c?.imageUrl){let img=createCharIcon(c,{lazy:true,title:isProvisional?`仮候補: ${c.name||''}`:c.name||''});img.tabIndex=0;img.setAttribute('role','button');img.onclick=()=>coopOpenProposalDetail(deck,slot);img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();coopOpenProposalDetail(deck,slot)}};cell.append(img)}else{let empty=document.createElement('span');empty.title=c?.name||`${slot+1}枠目のキャラを取得できません`;cell.append(empty)}if(isProvisional){let mark=document.createElement('small');mark.textContent='仮';cell.append(mark)}images.append(cell)}card.append(images);return card
}
function coopAddFullProposalToManual(fullDecks){
 let filledSlots=0;
 for(let row=0;row<3;row++){
  let deck=(fullDecks[row]||[]).map(id=>typeof id==='object'?id:coopFindCharacter(id));
  let current=coopDecks[row]||Array(COOP_SLOTS).fill(null),used=new Set(current.map(coopCharacterKey).filter(Boolean));
  for(let slot=0;slot<COOP_SLOTS;slot++){
   if(current[slot]||!deck[slot])continue;
   let key=coopCharacterKey(deck[slot]);if(!key||used.has(key))continue;
   current[slot]=deck[slot];
   coopDeckPowers[row][slot]=Math.max(0,Number(deck[slot]?.details?.limitPower??deck[slot]?.details?.power??0)||0);
   used.add(key);filledSlots++;
  }
  coopDecks[row]=current;
 }
 let result=$('coopDamageResult');
 if(!filledSlots){if(result)result.textContent='デッキ1〜3に空き枠がありません';return}
 coopVisibleRows=Math.max(coopVisibleRows,3);syncCoopVisibleRows();renderCoopDecks();saveCoopState();calculateCoop();
}
function coopAddProposalToManual(deck){let normalized=coopNormalizeDeckRow(deck);if(!normalized.some(Boolean))return;let targetRows=Math.max(3,Math.min(COOP_MAX_ROWS,Number($('coopProposalDeckCount')?.value)||coopProposalTargetDecks||4)),filledRows=[],filledSlots=0;for(let row=0;row<targetRows;row++){let current=coopDecks[row]||Array(COOP_SLOTS).fill(null),used=new Set(current.map(coopCharacterKey).filter(Boolean)),changed=false;for(let slot=0;slot<COOP_SLOTS;slot++){if(current[slot]||!normalized[slot])continue;let key=coopCharacterKey(normalized[slot]);if(!key||used.has(key))continue;current[slot]=normalized[slot];coopDeckPowers[row][slot]=Math.max(0,Number(normalized[slot]?.details?.limitPower??normalized[slot]?.details?.power??0)||0);used.add(key);changed=true;filledSlots++}coopDecks[row]=current;if(changed)filledRows.push(row+1)}let result=$('coopDamageResult');if(!filledSlots){if(result)result.textContent=`攻略デッキ数${targetRows}件の範囲に空き枠がありません`;return}coopVisibleRows=Math.max(coopVisibleRows,targetRows);syncCoopVisibleRows();renderCoopDecks();saveCoopState();calculateCoop()}
function coopOpenProposalDetail(deck,slot){let order=(deck||[]).map(c=>c?chars.findIndex(x=>coopCharacterKey(x)===coopCharacterKey(c)):-1).filter(i=>i>=0),c=deck?.[slot],index=c?chars.findIndex(x=>coopCharacterKey(x)===coopCharacterKey(c)):-1;if(index>=0&&order.length)openDetail(index,false,order)}
function toggleCoopProposals(){let body=$('coopProposalBody'),button=$('coopProposalToggle');if(!body||!button)return;let open=body.hidden;body.hidden=!open;button.setAttribute('aria-expanded',String(open));let arrow=button.querySelector('.coop-proposal-arrow');if(arrow)arrow.textContent=open?'▼':'▶'}
function toggleCoopProposalUsage(){let body=$('coopProposalUsageBody'),button=$('coopProposalUsageToggle');if(!body||!button)return;let open=body.hidden;body.hidden=!open;button.setAttribute('aria-expanded',String(open));let arrow=button.querySelector('.coop-proposal-usage-arrow');if(arrow)arrow.textContent=open?'▼':'▶'}
function coopRenderProposalUsage(items,preserveSource=false){let section=$('coopProposalUsageResults'),body=$('coopProposalUsageBody'),container=$('coopProposalUsage'),countLabel=$('coopProposalUsageCount'),toggle=$('coopProposalUsageToggle');if(!section||!container)return;if(!preserveSource)coopProposalUsageSource=(items||[]).slice();let source=preserveSource?coopProposalUsageSource:(items||[]),d=coopProposalUsageSummary||coopProposalUsageData(source),finalItems=d.finalItems,counts=d.counts;if(!finalItems.length){section.hidden=true;container.innerHTML='';return}section.hidden=coopViewHidden.usage;if(body)body.hidden=true;if(toggle){toggle.setAttribute('aria-expanded','false');let arrow=toggle.querySelector('.coop-proposal-usage-arrow');if(arrow)arrow.textContent='▶'}if(countLabel)countLabel.textContent=`確定撃破${finalItems.length.toLocaleString()}デッキ集計`;container.innerHTML='';for(let slot=0;slot<COOP_SLOTS;slot++){if(!coopViewNeed(slot))continue;let details=document.createElement('details');details.className='coop-usage-slot';details.open=false;let all=[...counts[slot].values()].sort((a,b)=>b.count-a.count||coopCharacterCost(b.character)-coopCharacterCost(a.character)||Number(a.character?.details?.id??a.character?.id)-Number(b.character?.details?.id??b.character?.id));coopProposalUsageLimits[slot]=Math.min(coopProposalUsageLimits[slot],Math.max(10,all.length));let summary=document.createElement('summary');summary.className='coop-usage-slot-summary';summary.innerHTML=`<strong>${slot+1}枠目・使用率上位${Math.min(coopProposalUsageLimits[slot],all.length)} / 全${all.length}キャラ</strong><span class="coop-usage-slot-arrow">${details.open?'▼':'▶'}</span>`;details.ontoggle=()=>{let arrow=details.querySelector('.coop-usage-slot-arrow');if(arrow)arrow.textContent=details.open?'▼':'▶'};details.append(summary);let content=document.createElement('div');content.className='coop-usage-slot-content';let toolbar=document.createElement('div');toolbar.className='coop-usage-slot-toolbar';let label=document.createElement('label');label.className='coop-count-control coop-usage-limit';label.innerHTML='<span>表示件数</span><select></select>';let sel=label.querySelector('select');if(all.length)coopProposalUsageLimits[slot]=coopFillDisplayLimitSelect(sel,10,all.length,coopProposalUsageLimits[slot]);sel.onchange=e=>{let usageWasOpen=body?!body.hidden:false,openSlots=[...container.querySelectorAll('.coop-usage-slot')].map(x=>x.open);coopProposalUsageLimits[slot]=Number(e.target.value)||10;coopRenderProposalUsage(coopProposalUsageSource,true);if(body&&usageWasOpen){body.hidden=false;if(toggle){toggle.setAttribute('aria-expanded','true');let arrow=toggle.querySelector('.coop-proposal-usage-arrow');if(arrow)arrow.textContent='▼'}}container.querySelectorAll('.coop-usage-slot').forEach((x,i)=>{x.open=!!openSlots[i];let arrow=x.querySelector('.coop-usage-slot-arrow');if(arrow)arrow.textContent=x.open?'▼':'▶'})};toolbar.append(label);content.append(toolbar);let rows=all.slice(0,coopProposalUsageLimits[slot]),grid=document.createElement('div');grid.className='coop-usage-grid';rows.forEach((row,index)=>{let cell=document.createElement('article');cell.className='coop-usage-character';cell.innerHTML=`<span class="coop-usage-rank">${index+1}</span>${row.character?.imageUrl?charIconHTML(row.character,{lazy:true,decorative:true}):''}<div><b>${esc(row.character?.name||'不明')}</b><span>${row.count.toLocaleString()}回 / ${(row.count/finalItems.length*100).toFixed(2)}%</span></div>`;grid.append(cell)});content.append(grid);details.append(content);container.append(details)}}
function coopProposalUsageData(items){let finalItems=(items||[]).filter(item=>!item?.provisionalSlots?.some(Boolean)),counts=Array.from({length:COOP_SLOTS},()=>new Map());for(let item of finalItems){let decks=Array.isArray(item?.fullDecks)&&item.fullDecks.length?item.fullDecks.map(ids=>ids.map(id=>typeof id==='object'?id:coopFindCharacter(id))):[coopProposalItemDeck(item)];for(let deck of decks)for(let slot=0;slot<COOP_SLOTS;slot++){let c=deck[slot],id=coopCharacterKey(c);if(!c||!id)continue;let e=counts[slot].get(id)||{character:c,count:0};e.count++;counts[slot].set(id,e)}}return{finalItems,counts}}
function coopCharacterCost(c){return Number(c?.details?.cost??c?.cost??0)||0}
function coopProposalDeckCost(item){if(Array.isArray(item?.fullDecks)&&item.fullDecks.length)return item.fullDecks.reduce((sum,ids)=>sum+ids.reduce((s,id)=>s+coopCharacterCost(typeof id==='object'?id:coopFindCharacter(id)),0),0);return coopProposalItemDeck(item).reduce((sum,c)=>sum+coopCharacterCost(c),0)}
function coopProposalItemAllKey(item){if(Array.isArray(item?.fullDecks)&&item.fullDecks.length)return item.fullDecks.map(ids=>coopProposalDeckKey(ids)).join('/');return coopProposalDeckKey(item?.ids||coopProposalDeckIds(coopProposalItemDeck(item)))}
function coopProposalSortByUsage(items){let a=(items||[]).slice(),d=coopProposalUsageData(a),n=Math.max(1,d.finalItems.length*(a[0]?.fullDecks?3:1));for(let item of a){let decks=Array.isArray(item?.fullDecks)&&item.fullDecks.length?item.fullDecks.map(ids=>ids.map(id=>typeof id==='object'?id:coopFindCharacter(id))):[coopProposalItemDeck(item)];item.usageScore=decks.reduce((acc,deck)=>acc+deck.reduce((sum,c,slot)=>sum+(d.counts[slot].get(coopCharacterKey(c))?.count||0)/n,0),0);item.costScore=coopProposalDeckCost(item)}return a.sort((x,y)=>Number(y.usageScore||0)-Number(x.usageScore||0)||Number(y.costScore||0)-Number(x.costScore||0)||coopProposalItemAllKey(x).localeCompare(coopProposalItemAllKey(y),'ja',{numeric:true}))}
function coopDisplayLimitValues(start,maximum){let max=Math.max(0,Math.floor(Number(maximum)||0)),values=[];if(!max)return values;for(let value=start;value<max;value*=10)values.push(value);if(!values.includes(max))values.push(max);return values}
function coopSyncStyledSelect(select){if(!select)return;let host=select.closest('.coop-styled-select');if(!host){host=document.createElement('span');host.className='coop-styled-select';select.parentNode.insertBefore(host,select);host.append(select);let button=document.createElement('button');button.type='button';button.className='coop-styled-select-button';button.setAttribute('aria-haspopup','listbox');button.setAttribute('aria-expanded','false');let menu=document.createElement('span');menu.className='coop-styled-select-menu';menu.hidden=true;menu._home=host;menu._button=button;host._menu=menu;host.append(button,menu);button.onclick=event=>{event.preventDefault();event.stopPropagation();let open=menu.hidden;closeAllSelectMenus(open?menu:null);menu.hidden=!open;button.setAttribute('aria-expanded',String(open));if(open)positionFloatingSelectMenu(button,menu,120);else closeAllSelectMenus()}}let button=host.querySelector('.coop-styled-select-button'),menu=host._menu||host.querySelector('.coop-styled-select-menu'),selected=select.selectedOptions[0];button.textContent=selected?.textContent||'';menu.innerHTML='';[...select.options].forEach(option=>{let item=document.createElement('button');item.type='button';item.className='coop-styled-select-option';item.textContent=option.textContent;item.setAttribute('aria-selected',String(option.value===select.value));item.onclick=event=>{event.preventDefault();event.stopPropagation();select.value=option.value;closeAllSelectMenus();select.dispatchEvent(new Event('change',{bubbles:true}))};menu.append(item)})}function coopEnhanceSelects(root=document){if(root.matches?.('select'))coopSyncStyledSelect(root);root.querySelectorAll?.('select').forEach(coopSyncStyledSelect)}function coopObserveSelects(){let page=$('page-coop');if(!page||page.dataset.selectObserver==='1')return;page.dataset.selectObserver='1';coopEnhanceSelects(page);new MutationObserver(list=>list.forEach(m=>m.addedNodes.forEach(node=>{if(node.nodeType===1)coopEnhanceSelects(node)}))).observe(page,{subtree:true,childList:true})}function coopFillDisplayLimitSelect(select,start,maximum,current){let values=coopDisplayLimitValues(start,maximum);select.innerHTML=values.map(value=>`<option value="${value}">${value.toLocaleString()}${value===maximum&&!Number.isInteger(Math.log10(Math.max(1,value)))?'（上限）':''}</option>`).join('');let selected=values.includes(Number(current))?Number(current):values.find(value=>value>=Number(current))??values[values.length-1];select.value=String(selected);coopSyncStyledSelect(select);return selected}
function coopProposalNonOverlappingDecks(items){
  let source=items||[],usage=coopProposalUsageData(source).counts,topIds=usage.map(map=>new Set([...map.entries()].sort((a,b)=>b[1].count-a[1].count||coopCharacterCost(b[1].character)-coopCharacterCost(a[1].character)||Number(a[0])-Number(b[0])).slice(0,10).map(([id])=>String(id)))),candidates=[];
  for(let [index,item] of source.entries()){
    let ids=(item?.ids||coopProposalDeckIds(coopProposalItemDeck(item))).map(String);
    if(ids.length!==COOP_SLOTS||ids.some((id,slot)=>coopViewNeed(slot)&&(!id||!topIds[slot].has(id))))continue;
    let visibleIds=ids.filter((id,slot)=>coopViewNeed(slot)&&id);candidates.push({item,index,ids:visibleIds,score:Number(item?.usageScore)||0,key:coopProposalDeckKey(ids)})
  }
  if(!candidates.length)return[];
  let selected=[],usedIds=new Set(),selectedKeys=new Set(),limit=Math.min(6,candidates.length);
  while(selected.length<limit){
    let best=null;
    for(let candidate of candidates){
      if(selectedKeys.has(candidate.key))continue;
      let gain=0;for(let id of candidate.ids)if(!usedIds.has(id))gain++;
      if(!best||gain>best.gain||gain===best.gain&&candidate.score>best.candidate.score||gain===best.gain&&candidate.score===best.candidate.score&&candidate.index<best.candidate.index)best={candidate,gain}
    }
    if(!best)break;
    selected.push(best.candidate.item);selectedKeys.add(best.candidate.key);best.candidate.ids.forEach(id=>usedIds.add(id))
  }
  let improved=true;
  while(improved){improved=false;let currentUnique=new Set(selected.flatMap(item=>(item.ids||coopProposalDeckIds(coopProposalItemDeck(item))).map(String))).size,currentScore=selected.reduce((sum,item)=>sum+(Number(item.usageScore)||0),0);for(let position=0;position<selected.length&&!improved;position++){let base=selected.slice();base.splice(position,1);let baseKeys=new Set(base.map(item=>coopProposalDeckKey(item.ids||coopProposalDeckIds(coopProposalItemDeck(item)))));for(let candidate of candidates){if(baseKeys.has(candidate.key))continue;let trial=base.concat(candidate.item),unique=new Set(trial.flatMap(item=>(item.ids||coopProposalDeckIds(coopProposalItemDeck(item))).map(String))).size,score=trial.reduce((sum,item)=>sum+(Number(item.usageScore)||0),0);if(unique>currentUnique||unique===currentUnique&&score>currentScore){selected=trial;improved=true;break}}}}
  return selected.sort((a,b)=>Number(b.usageScore||0)-Number(a.usageScore||0)||coopProposalDeckKey(a.ids||coopProposalDeckIds(coopProposalItemDeck(a))).localeCompare(coopProposalDeckKey(b.ids||coopProposalDeckIds(coopProposalItemDeck(b))),'ja',{numeric:true}))
}
// 提案デッキと枠別使用数は、次に「デッキ提案」を押すまで端末に残す。除外キャラはずっと残り、次の計算でも使わない
const coopExcluded=new Map(),COOP_EXCLUDED_KEY='eigoCoopExcluded';
let coopViewSnapshot=null,coopViewHidden={decks:false,usage:false},coopViewWrite=Promise.resolve(),coopViewToken=0;
const coopViewNeed=slot=>coopViewSnapshot?coopViewSnapshot[slot]:coopProposalSlotNeedsCandidate(slot);
function coopIsExcluded(c){return coopExcluded.has(coopCharacterKey(c))}
function coopSaveExcluded(){try{localStorage.setItem(COOP_EXCLUDED_KEY,JSON.stringify([...coopExcluded.keys()]))}catch{}}
function coopViewStore(mode,action){return new Promise((resolve,reject)=>{let open=indexedDB.open('eigoCoopProposalView',1);open.onupgradeneeded=()=>open.result.createObjectStore('view');open.onerror=()=>reject(open.error);open.onsuccess=()=>{let db=open.result,tx=db.transaction('view',mode),request=action(tx.objectStore('view'));tx.oncomplete=()=>{db.close();resolve(request.result)};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error)}}})}
function coopViewQueue(action){coopViewWrite=coopViewWrite.then(()=>coopViewStore('readwrite',action)).catch(e=>console.error(e));return coopViewWrite}
// 計算を始めるとき・全リセットで、前の結果を捨てる
function coopViewDiscard(){coopViewToken++;coopViewSnapshot=null;coopViewHidden={decks:false,usage:false};coopViewQueue(store=>store.delete('current'))}
function coopViewSave(items,needs){coopViewToken++;coopViewSnapshot=needs.slice();let record={targetDecks:coopProposalTargetDecks,needs:needs.slice(),items:coopHistorySerializeProposals(items),usage:coopHistorySerializeUsage(),hidden:{...coopViewHidden}};return coopViewQueue(store=>store.put(record,'current'))}
function coopViewItems(saved){return saved.map(item=>({...item,ids:item.ids.map(String),deck:item.ids.map(id=>coopFindCharacter(id)||null)}))}
function coopViewUsage(summary){return summary?.total>0?{finalItems:{length:summary.total},counts:Array.from({length:COOP_SLOTS},(_,slot)=>new Map((summary.slots[slot]||[]).map(v=>[String(v.id),{character:coopFindCharacter(v.id),count:v.count}]).filter(([,v])=>v.character)))}:null}
async function coopViewRestore(){for(let i=0;i<300&&!chars.length;i++)await new Promise(r=>setTimeout(r,100));if(!chars.length)return;try{for(let key of JSON.parse(localStorage.getItem(COOP_EXCLUDED_KEY)||'[]')){let c=coopFindCharacter(key);if(c)coopExcluded.set(String(key),c)}}catch{}coopRenderExcluded();let token=coopViewToken,record=await coopViewStore('readonly',store=>store.get('current')).catch(()=>null);if(!record||token!==coopViewToken||coopProposalAll.length)return;coopViewSnapshot=record.needs;coopViewHidden={...record.hidden};coopProposalTargetDecks=record.targetDecks;coopProposalUsageSummary=coopViewUsage(record.usage);renderCoopProposalDecks(coopViewItems(record.items))}
function coopViewApplyHidden(){if(coopViewHidden.decks&&$('coopProposalResults'))$('coopProposalResults').hidden=true;if(coopViewHidden.usage&&$('coopProposalUsageResults'))$('coopProposalUsageResults').hidden=true}
function coopViewClose(part){coopViewHidden[part]=true;coopViewApplyHidden();let hidden={...coopViewHidden};coopViewQueue(store=>{let get=store.get('current');get.onsuccess=()=>{if(!get.result)return;if(hidden.decks&&hidden.usage)store.delete('current');else store.put({...get.result,hidden},'current')};return get})}
function coopViewAddCloseButtons(){for(let[id,part]of[['coopProposalToggle','decks'],['coopProposalUsageToggle','usage']]){let toggle=$(id);if(!toggle)continue;let head=document.createElement('div'),button=document.createElement('button');head.className='coop-result-head';button.type='button';button.className='mini-reset coop-result-close';button.textContent='表示を消す';button.onclick=()=>coopViewClose(part);toggle.before(head);head.append(toggle,button)}}
function coopNotExcluded(item){if(!coopExcluded.size)return true;if(Array.isArray(item?.fullDecks)&&item.fullDecks.length)return !item.fullDecks.some(ids=>ids.some(id=>coopExcluded.has(String(id))));return!(item?.ids||coopProposalDeckIds(coopProposalItemDeck(item))).some((id,slot)=>coopViewNeed(slot)&&coopExcluded.has(String(id)))}
function coopRefreshProposals(){coopSaveExcluded();coopRenderExcluded();if(coopProposalAll.length)renderCoopProposalDecks(coopProposalAll)}
function coopRenderExcluded(){let section=$('coopProposalResults'),bar=$('coopExcluded');if(!section)return;if(!bar){bar=document.createElement('div');bar.id='coopExcluded';bar.className='coop-excluded coop-proposal-group';section.before(bar)}bar.replaceChildren();bar.hidden=!coopExcluded.size;if(bar.hidden)return;let label=document.createElement('span');label.textContent='除外中(次の提案でも使いません)';bar.append(label);for(let[key,c]of coopExcluded){let b=document.createElement('button');b.type='button';b.className='mini-reset coop-excluded-chip';b.setAttribute('aria-label',`${c.name||''}の除外を取り消す`);let x=document.createElement('b');x.textContent='×';b.append(createCharIcon(c,{decorative:true}),x);b.title=c.name||'';b.onclick=()=>{coopExcluded.delete(key);coopRefreshProposals()};bar.append(b)}let all=document.createElement('button');all.type='button';all.className='mini-reset';all.textContent='すべて戻す';all.onclick=()=>{coopExcluded.clear();coopRefreshProposals()};bar.append(all)}
// 確認せずに除外する。取り消しは「除外中」から
function coopExclude(key){let c=coopFindCharacter(key);if(!c||coopExcluded.has(String(key)))return;coopExcluded.set(String(key),c);coopRefreshProposals();if(typeof showToast==='function')showToast(`${c.name||'キャラ'}を除外しました(「除外中」から戻せます)`)}
// 提案デッキのキャラは、長押し(マウスは押したまま)か右クリックで除外。スクロール中やその直後に指を置いたときは反応しない
(()=>{let armed=null,timer=0,x=0,y=0,fired=false,touch=false,scrolledAt=-1e9;const cellOf=e=>e.target.closest?.('#coopProposalGrid [data-exclude-key]'),stop=()=>{clearTimeout(timer);armed=null},fire=key=>{stop();fired=true;coopExclude(key)};document.addEventListener('pointerdown',e=>{fired=false;stop();touch=e.pointerType==='touch';let cell=cellOf(e);if(!cell||e.button||!e.isPrimary&&touch||touch&&performance.now()-scrolledAt<350)return;x=e.clientX;y=e.clientY;armed=cell.dataset.excludeKey;timer=setTimeout(()=>{if(armed)fire(armed)},600)},true);document.addEventListener('pointermove',e=>{if(armed&&Math.hypot(e.clientX-x,e.clientY-y)>8)stop()},true);for(const type of['pointerup','pointercancel'])document.addEventListener(type,stop,true);document.addEventListener('scroll',()=>{scrolledAt=performance.now();stop()},true);document.addEventListener('click',e=>{if(fired){fired=false;e.preventDefault();e.stopPropagation()}},true);document.addEventListener('contextmenu',e=>{let cell=cellOf(e);if(!cell)return;e.preventDefault();if(!touch)fire(cell.dataset.excludeKey);else if(armed)fire(armed)})})();
function renderCoopProposalDecks(items){coopProposalAll=coopProposalSortByUsage((items||[]).filter(item=>{if(Array.isArray(item?.fullDecks)&&item.fullDecks.length===3)return true;let deck=coopProposalItemDeck(item);return deck.length===COOP_SLOTS&&(!!coopViewSnapshot||!coopProposalHasDuplicateInCompletedDeck(deck))}));coopProposalDisplayed=[];let pool=coopProposalAll.filter(coopNotExcluded),displayItems=coopProposalShowAllDecks||pool[0]?.fullDecks?pool:coopProposalNonOverlappingDecks(pool),section=$('coopProposalResults'),grid=$('coopProposalGrid'),body=$('coopProposalBody'),toggle=$('coopProposalToggle'),token=++coopProposalRenderToken;if(!section||!grid)return;grid.innerHTML='';section.hidden=!coopProposalAll.length||coopViewHidden.decks;if(body)body.hidden=!coopProposalAll.length;if(toggle){toggle.setAttribute('aria-expanded',String(!!coopProposalAll.length));let arrow=toggle.querySelector('.coop-proposal-arrow');if(arrow)arrow.textContent=coopProposalAll.length?'▼':'▶'}let controls=body?.querySelector('.coop-proposal-controls');if(controls){let btn=$('coopProposalShowAll'),wrap=$('coopProposalDisplayControl'),select=$('coopProposalDisplayLimit');if(!btn){btn=document.createElement('button');btn.id='coopProposalShowAll';btn.type='button';btn.className='coop-all-decks-toggle';controls.prepend(btn);btn.onclick=()=>{coopProposalShowAllDecks=!coopProposalShowAllDecks;renderCoopProposalDecks(coopProposalAll)}}btn.setAttribute('aria-pressed',String(coopProposalShowAllDecks));btn.innerHTML=`<span>全デッキ表示</span><b>${coopProposalShowAllDecks?'ON':'OFF'}</b>`;if(!wrap){wrap=document.createElement('label');wrap.id='coopProposalDisplayControl';wrap.className='coop-count-control';wrap.innerHTML='<span>表示件数</span><select id="coopProposalDisplayLimit"></select>';controls.insertBefore(wrap,$('coopRecordProposal')||null);select=wrap.querySelector('select');select.onchange=e=>{coopProposalDisplayLimit=Number(e.target.value)||10;renderCoopProposalDecks(coopProposalAll)}}if(displayItems.length)coopProposalDisplayLimit=coopFillDisplayLimitSelect(select,10,displayItems.length,coopProposalDisplayLimit)}if($('coopRecordProposal'))$('coopRecordProposal').hidden=!coopProposalAll.length;let shown=displayItems.slice(0,coopProposalDisplayLimit),count=$('coopProposalCount');coopProposalDisplayed=shown.slice();coopRenderProposalUsage(coopProposalAll);let i=0;function draw(){if(token!==coopProposalRenderToken)return;let f=document.createDocumentFragment(),end=Math.min(shown.length,i+200);for(;i<end;i++)f.append(coopProposalCard(shown[i],i));grid.append(f);if(count)count.textContent=coopProposalShowAllDecks||pool[0]?.fullDecks?`${i.toLocaleString()} / ${shown.length.toLocaleString()}件表示・全${pool.length.toLocaleString()}件`:`多キャラ優先 ${i.toLocaleString()} / ${shown.length.toLocaleString()}件表示・全${pool.length.toLocaleString()}件`;if(i<shown.length)requestAnimationFrame(draw);else if(!i&&coopExcluded.size){let empty=document.createElement('p');empty.className='coop-detail-empty';empty.textContent='除外すると表示できるデッキがありません';grid.append(empty)}}requestAnimationFrame(draw)}

function coopProposalHistoryLoad(){try{let value=JSON.parse(localStorage.getItem(COOP_HISTORY_KEY)||'[]');return Array.isArray(value)?value:[]}catch{return[]}}
function coopHistorySerializeProposals(items){return (items||[]).map(item=>({ids:(item.ids||coopProposalDeckIds(coopProposalItemDeck(item))).slice(),fullDecks:Array.isArray(item.fullDecks)?item.fullDecks.map(row=>row.map(String)):undefined,repeats:item.repeats,overkillRate:item.overkillRate,provisionalSlots:(item.provisionalSlots||[]).slice()}))}
function coopHistorySerializeUsage(){const data=coopProposalUsageSummary||coopProposalUsageData(coopProposalUsageSource.length?coopProposalUsageSource:coopProposalAll);return{total:Number(data.finalItems.length)||0,slots:data.counts.map(map=>[...map].map(([id,value])=>({id:String(id),count:value.count})))}}
function coopHistoryRestoreProposals(entry){
  coopProposalUsageSummary=null;coopViewDiscard();
  const saved=entry.savedProposalDecks||(entry.source==='manual'?[]:entry.proposals||[]);
  const items=saved.map(item=>({...item,ids:Array.from({length:COOP_SLOTS},(_,slot)=>String(item.ids?.[slot]||'')),deck:Array.from({length:COOP_SLOTS},(_,slot)=>coopFindCharacter(item.ids?.[slot])||null),fullDecks:Array.isArray(item.fullDecks)?item.fullDecks.map(row=>row.map(String)):undefined}));
  const count=Number(entry.targetDecks||items[0]?.repeats);
  if(count>=3&&count<=5)coopProposalTargetDecks=count;
  renderCoopProposalDecks(items);
  const summary=entry.savedUsageSummary;
  if(summary?.total>0&&Array.isArray(summary.slots))coopProposalUsageSummary={finalItems:{length:summary.total},counts:Array.from({length:COOP_SLOTS},(_,slot)=>new Map((summary.slots[slot]||[]).map(value=>{const character=coopFindCharacter(value.id);return[String(value.id),{character,count:Number(value.count)||0}]}).filter(([,value])=>value.character)))};
  coopRenderProposalUsage(items);
  if(items.length)coopViewSave(items,Array.from({length:COOP_SLOTS},(_,slot)=>coopProposalSlotNeedsCandidate(slot)));
  const body=$('coopProposalUsageBody'),toggle=$('coopProposalUsageToggle');
  if(body&&items.length){body.hidden=false;if(toggle){toggle.setAttribute('aria-expanded','true');const arrow=toggle.querySelector('.coop-proposal-usage-arrow');if(arrow)arrow.textContent='▼'}}
}
function coopProposalHistorySave(items,source='proposal',saveLimit=Infinity){if(!items?.length)return false;let entry={savedAt:new Date().toISOString(),powerSchemaVersion:2,targetDecks:coopProposalTargetDecks,savedProposalDecks:coopHistorySerializeProposals(source==='manual'?[]:source==='combined'?coopProposalDisplayed:items.slice(0,saveLimit)),savedUsageSummary:source==='manual'?null:coopHistorySerializeUsage(),manualSnapshot:{decks:coopDecks.map(row=>row.map(coopCharacterKey)),powers:coopDeckPowers.map(row=>row.slice()),visibleRows:coopVisibleRows},source,visibleRows:coopVisibleRows,manualDecks:coopDecks.slice(0,coopVisibleRows).map(row=>row.map(coopCharacterKey)),manualDeckPowers:coopDeckPowers.slice(0,coopVisibleRows).map(row=>row.slice()),enemies:coopEnemies.map(e=>({key:coopCharacterKey(e.character),hp:e.hp,attribute:e.attribute})),proposals:items.slice(0,saveLimit).map(item=>({ids:(item.ids||coopProposalDeckIds(coopProposalItemDeck(item))).slice(),repeats:item.repeats,overkillRate:item.overkillRate,detailCertainCount:item.detailCertainCount,provisionalSlots:(item.provisionalSlots||[]).slice()}))},history=coopProposalHistoryLoad();history.unshift(entry);try{localStorage.setItem(COOP_HISTORY_KEY,JSON.stringify(history))}catch{alert('記録を保存できませんでした。ブラウザーの保存容量がいっぱいです。不要な記録を削除してください。');return false}renderCoopProposalHistory();return true}
function coopRecordDecks(){let manual=coopDecks.slice(0,coopVisibleRows).filter(row=>row.some(Boolean)).map(row=>({ids:coopProposalDeckIds(row),deck:row.slice(),repeats:1,overkillRate:0,provisionalSlots:Array(5).fill(false)})),proposals=coopProposalDisplayed.slice(),items=[],seen=new Set();for(let item of [...manual,...proposals]){let key=coopProposalDeckKey(item.ids||coopProposalDeckIds(item.deck||[]));if(!key||seen.has(key))continue;seen.add(key);items.push(item)}if(!items.length){if(typeof showToast==='function')showToast('記録できるデッキがありません');return}let source=manual.length&&proposals.length?'combined':proposals.length?'proposal':'manual';if(coopProposalHistorySave(items,source,items.length)){if(typeof showToast==='function')showToast('記録しました')}}
function toggleCoopHistory(){let body=$('coopHistoryBody'),button=$('coopHistoryToggle');if(!body||!button)return;let closed=!body.hidden;body.hidden=closed;button.setAttribute('aria-expanded',String(!closed));let arrow=button.querySelector('.coop-history-arrow');if(arrow)arrow.textContent=closed?'▶':'▼'}
function coopApplyHistoryEntry(entry){
  if(!entry)return;
  for(let i=0;i<15;i++){let e=entry.enemies?.[i]||{};coopEnemies[i]={character:coopFindCharacter(e.key),hp:Math.max(0,Number(e.hp)||0),attribute:ATTRS.includes(e.attribute)?e.attribute:ATTRS[0]}}
  const snapshot=entry.manualSnapshot,source=Array.isArray(snapshot?.decks)?snapshot.decks:Array.isArray(entry.manualDecks)?entry.manualDecks:[],savedPowers=snapshot?.powers||entry.manualDeckPowers||[];
  coopDecks=Array.from({length:COOP_MAX_ROWS},(_,row)=>Array.from({length:COOP_SLOTS},(_,slot)=>coopFindCharacter(source[row]?.[slot])||null));
  coopDeckPowers=coopDecks.map((row,r)=>row.map((c,slot)=>{
    if(!c)return 0;
    const value=savedPowers?.[r]?.[slot],n=Number(value);
    const valid=value!==null&&value!==undefined&&value!==''&&Number.isFinite(n)&&n>=0;
    return valid&&(n>0||entry.powerSchemaVersion===2)?n:Math.max(0,Number(c.details?.limitPower??c.details?.power??0)||0);
  }));
  coopVisibleRows=Math.max(1,Math.min(COOP_MAX_ROWS,Number(snapshot?.visibleRows??entry.visibleRows)||source.length||1));
  coopProposalOrderCache.clear();syncCoopVisibleRows();renderCoopEnemies();renderCoopDecks();saveCoopState();calculateCoop();
  coopHistoryRestoreProposals(entry);
  window.scrollTo({top:$('page-coop')?.offsetTop||0,behavior:'smooth'});
}
function renderCoopProposalHistory(){let box=$('coopProposalHistory');if(!box)return;let history=coopProposalHistoryLoad();box.innerHTML='';if($('coopProposalHistoryEmpty'))$('coopProposalHistoryEmpty').hidden=!!history.length;history.forEach((entry,index)=>{let section=document.createElement('section');section.className='coop-history-item';section.innerHTML=`<button type="button" class="coop-history-entry-toggle" aria-expanded="false"><b>記録データ ${index+1}・${entry.source==='manual'?'手入力':entry.source==='combined'?'手入力＋提案':'提案'}</b><span>▶</span></button><div class="coop-history-entry-body" hidden><div class="coop-history-head"><div></div><div class="coop-history-actions"><button type="button" class="mini-reset coop-history-apply">現在に反映</button><button type="button" class="mini-reset danger coop-history-delete">削除</button></div></div><div class="coop-history-enemies"></div><div class="coop-history-proposals"></div></div>`;let enemies=section.querySelector('.coop-history-enemies');for(let layer=0;layer<5;layer++){let row=document.createElement('div');row.className='coop-history-layer';row.innerHTML=`<b class="coop-history-layer-label">${layer+1}層目</b>`;for(let pos=0;pos<3;pos++){let e=(entry.enemies||[])[layer*3+pos]||{},c=coopFindCharacter(e.key),cell=document.createElement('div');cell.className='coop-history-enemy';cell.innerHTML=c?charIconHTML(c,{lazy:true,title:c.name||''}):'<span></span>';row.append(cell)}enemies.append(row)}let grid=section.querySelector('.coop-history-proposals');(entry.proposals||[]).forEach((item,i)=>grid.append(coopProposalCard(item,i,true)));let toggle=section.querySelector('.coop-history-entry-toggle'),body=section.querySelector('.coop-history-entry-body');toggle.onclick=()=>{let open=body.hidden;body.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.querySelector('span').textContent=open?'▼':'▶';if(open)requestAnimationFrame(()=>section.querySelectorAll('img[data-src]').forEach(img=>{if(!img.src)img.src=img.dataset.src||''}))};section.querySelector('.coop-history-apply').onclick=()=>coopApplyHistoryEntry(entry);section.querySelector('.coop-history-delete').onclick=()=>{history.splice(index,1);try{localStorage.setItem(COOP_HISTORY_KEY,JSON.stringify(history))}catch{}renderCoopProposalHistory()};box.append(section)})}
async function coopYield(){await coopWaitIfProposalPaused();return new Promise(resolve=>setTimeout(resolve,0))}
function coopSetProposalProgress(text,busy,current=null,total=null,passed=null,workers=null){let button=$('coopPropose'),section=coopProposalResultSection(),valid=Number.isFinite(current)&&Number.isFinite(total)&&total>0,done=valid?Math.max(0,Math.min(total,current)):0;if(button){button.disabled=!!busy;button.textContent='デッキ提案';button.classList.remove('danger');button.setAttribute('aria-busy',String(busy))}if(busy){coopOverallUpdate(current,total,text);if(section)section.hidden=true;if(coopProposalPaused){coopProposalShowCalculationDialog('stopped');return}coopProposalShowCalculationDialog('running',{text:text||'候補を準備しています',current:done,total,passed,workers})}}
function coopProposalSlotNeedsCandidate(slot){for(let row=0;row<coopProposalTargetDecks;row++)if(!coopDecks[row]?.[slot])return true;return false}
function coopFirstDamageProfile(c){let damages=[0,1,2].map(pos=>{let hp=Math.max(1,coopScaledHp(pos)),damage=coopOpeningDamage(c,coopEnemies[pos]);return{damage,hp,ratio:damage/hp}}),minimum=Math.min(...damages.map(x=>x.damage)),total=damages.reduce((sum,x)=>sum+x.damage,0),maximum=Math.max(...damages.map(x=>x.damage));return{damages,minimum,total,maximum}}
function coopCompareFirstDamage(a,b){let ap=coopFirstDamageProfile(a),bp=coopFirstDamageProfile(b);return bp.minimum-ap.minimum||bp.total-ap.total||bp.maximum-ap.maximum||coopPower(b)-coopPower(a)||Number(a.details?.id??a.id)-Number(b.details?.id??b.id)}
function coopProposalFirstActiveEffects(c){if(Number(c?.details?.skillTurn??Infinity)!==0)return[];return skillEffectsOf(c).filter(e=>coopStructuredEffectValid(e)&&['攻撃力アップ','連撃','色変','全体攻撃'].includes(en(e)))}
function coopProposalFirstCandidatesAll(all){
  let base=all.filter(c=>c?.details?.rare!=='N'&&coopPower(c)>0&&!coopIsExcluded(c));
  return base.sort((a,b)=>{let aActive=coopProposalFirstActiveEffects(a).length>0,bActive=coopProposalFirstActiveEffects(b).length>0;if(!aActive&&!bActive)return coopPower(b)-coopPower(a)||Number(a.details?.id??a.id)-Number(b.details?.id??b.id);return coopCompareFirstDamage(a,b)})
}
function coopProposalLimitFirstPassed(items){
  let passed=items||[],nonContinuous=[],continuous=[],noSkill=[];
  for(let item of passed){let c=coopProposalItemDeck(item)[0];if(!c)continue;let effects=coopProposalFirstActiveEffects(c),isContinuous=effects.some(e=>effectDuration(e)>=2);if(isContinuous)continuous.push(item);else{nonContinuous.push(item);if(!effects.length)noSkill.push(item)}}
  let representative=null;for(let item of noSkill){let c=coopProposalItemDeck(item)[0],current=representative?coopProposalItemDeck(representative)[0]:null;if(!current||coopPower(c)<coopPower(current)||coopPower(c)===coopPower(current)&&Number(c.details?.id??c.id)<Number(current.details?.id??current.id))representative=item}
  if(!representative)for(let item of nonContinuous){let c=coopProposalItemDeck(item)[0],current=representative?coopProposalItemDeck(representative)[0]:null;if(!current||coopPower(c)<coopPower(current)||coopPower(c)===coopPower(current)&&Number(c.details?.id??c.id)<Number(current.details?.id??current.id))representative=item}
  let characters=[],seen=new Set();for(let item of nonContinuous){let c=coopProposalItemDeck(item)[0],id=coopCharacterKey(c);if(c&&id&&!seen.has(id)){seen.add(id);characters.push(c)}}
  coopProposalEquivalentNonContinuous[0]={representativeId:representative?coopCharacterKey(coopProposalItemDeck(representative)[0]):'',characters};
  return representative?continuous.concat(representative):continuous
}
function coopProposalAllOrdersCertain(plan){if(!plan?.orders?.length)return false;for(let order of plan.orders)if(!coopProposalLayerCertain(order,plan))return false;return true}
function coopProposalHasSelfAttackOrAll(c){return skillEffectsOf(c).filter(coopStructuredEffectValid).some(e=>coopScopeIsSelf(e)&&['攻撃力アップ','全体攻撃'].includes(en(e)))}
function coopProposalSingleAttackerCanClear(row,plan){let hits=Math.max(0,Number(plan.hits[row])||0);if(hits<=0)return false;for(let initialTarget=0;initialTarget<3;initialTarget++){if(plan.initial[initialTarget]<=0)continue;for(let outcome of coopAttackOutcomes(plan.initial,plan.hitDamages[row],hits,initialTarget,plan.all[row]))if(outcome.every(h=>h<=0))return true}return false}
function coopProposalSelfCandidateCanSolo(candidate,slot,plan,totalDecks,decks=coopDecks){let target=candidate?.[slot];if(slot<2||!target||!coopProposalHasSelfAttackOrAll(target))return true;let targetId=coopCharacterKey(target);for(let row=0;row<totalDecks;row++){let attacker=decks[row]?.[slot];if(coopCharacterKey(attacker)!==targetId)continue;if(coopProposalSingleAttackerCanClear(row,plan))return true}return false}
function coopProposalHasInheritedThreeHitCombo(candidate,slot,plan,totalDecks){
  if(slot<2||!candidate?.[slot]||!skillEffectsOf(candidate[slot]).some(e=>coopStructuredEffectValid(e)&&en(e)==='連撃'))return false;
  let id=coopCharacterKey(candidate[slot]);
  for(let row=0;row<totalDecks;row++){
    let attacker=plan.decks[row]?.[slot];
    if(coopCharacterKey(attacker)!==id)continue;
    let skills=coopAllDeckSkills(slot,attacker,'',row,plan.timeline,plan.decks);
    for(let pos=0;pos<3;pos++){
      if(plan.initial[pos]<=0)continue;
      let enemy=coopEnemies[slot*3+pos],hits=1;
      for(let x of skills.active){
        if(x.source>=slot||en(x.effect)!=='連撃'||!coopEffectApplies(x,attacker,enemy))continue;
        hits+=Math.max(1,Math.floor(raw(x.effect.value??x.effect.amount)))-1;
        if(hits>=3)return true;
      }
    }
  }
  return false
}
function coopProposalPrefixLayerEvaluation(candidate,lastSlot,totalDecks){let sourceDecks=coopDecks,decks=Array.from({length:totalDecks},(_,row)=>{let deck=coopProposalDeck(candidate,row,sourceDecks,coopDetailMode);for(let slot=lastSlot+1;slot<COOP_SLOTS;slot++)deck[slot]=null;return deck});for(let row=0;row<totalDecks;row++){let keys=decks[row].map(coopCharacterKey).filter(Boolean);if(new Set(keys).size!==keys.length)return null}let timeline=null;if(lastSlot>=2&&candidate[lastSlot]&&skillEffectsOf(candidate[lastSlot]).some(e=>coopStructuredEffectValid(e)&&en(e)==='連撃')){timeline=coopBuildSkillTimeline(decks,lastSlot);let initial=[0,1,2].map(pos=>coopScaledHp(lastSlot*3+pos));if(coopProposalHasInheritedThreeHitCombo(candidate,lastSlot,{decks,timeline,initial},totalDecks))return null}let plan=coopProposalLayerPlan(totalDecks-1,lastSlot,timeline,decks);if(!plan.initial.some(Boolean)||!coopProposalSelfCandidateCanSolo(candidate,lastSlot,plan,totalDecks,decks)||!coopProposalAllOrdersCertain(plan))return null;return{deck:candidate}}

function coopProposalRetainStageItems(target,items){if(items?.length)target.push(...items);return target}
function coopProposalPostProcessProgress(text,total=0,passed=null){coopSetProposalProgress(text,true,Number(total)||0,Number(total)||0,Number.isFinite(passed)?passed:null,null);return new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))}
async function coopProposalParallelStage(prefixes,pool,slot,totalDecks,label,{countOnly=false,onProgress=null}={}){
  const token=coopProposalRunToken,assertCurrent=()=>{if(token!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('Calculation stopped')},reportProgress=(...args)=>{if(token===coopProposalRunToken&&!coopProposalCancelRequested)(onProgress||coopSetProposalProgress)(...args)};
  assertCurrent();
  let total=prefixes.length*pool.length;
  if(!total)return[];
  if(typeof Worker==='undefined'){
    if(coopWasmBridge){
      try{
        coopWasmBridge.setState({enemies:coopEnemies,decks:coopDecks,deckPowers:coopDeckPowers,visibleRows:coopVisibleRows,detailMode:coopDetailMode,targetDecks:totalDecks,enemySecondFixed:coopProposalEnemySecondFixed,damageBase:coopFixedDamageMultiplier(),detailCalcActive:false});
        const pairs=[];
        for(let prefix of prefixes){const pIds=coopProposalDeckIds(prefix);for(let candidate of pool)pairs.push({prefixIds:pIds,candidateId:coopCharacterKey(candidate)})}
        let passed=[],passedCount=0,checked=0,lastPaint=performance.now();
        const BATCH=512;
        for(let i=0;i<pairs.length;i+=BATCH){
          if(coopProposalCancelRequested)throw new Error('計算を停止しました');
          const chunk=pairs.slice(i,i+BATCH),passedRel=coopWasmBridge.evalStageBatch(chunk,slot,totalDecks);
          for(let p=0;p<passedRel.length;p++){passedCount++;if(!countOnly){const pair=chunk[passedRel[p]],ids=pair.prefixIds.slice();while(ids.length<COOP_SLOTS)ids.push('');ids[slot]=pair.candidateId;passed.push({ids,deck:ids.map(coopFindCharacter)})}}
          checked+=chunk.length;
          if(checked===total||checked%2048===0||performance.now()-lastPaint>=120){reportProgress(label,true,checked,total,passedCount,1);await coopYield();assertCurrent();lastPaint=performance.now()}
        }
        if(!countOnly)passed.sort((a,b)=>coopProposalDeckKey(a.ids).localeCompare(coopProposalDeckKey(b.ids),'ja',{numeric:true}));
        return countOnly?{count:passedCount}:passed;
      }catch(e){console.warn('rcoop WASM stage fallback to JS:',e)}
    }
    let passed=[],checked=0,lastPaint=performance.now();for(let prefix of prefixes)for(let candidate of pool){if(coopProposalCancelRequested)throw new Error('計算を停止しました');let deck=prefix.slice();deck[slot]=candidate;let item=coopProposalPrefixLayerEvaluation(deck,slot,totalDecks);checked++;if(item){if(countOnly)passed.push(null);else passed.push(item)}if(checked===total||checked%2000===0||performance.now()-lastPaint>=120){reportProgress(label,true,checked,total,passed.length,1);await coopYield();assertCurrent();lastPaint=performance.now()}}return countOnly?{count:passed.length}:passed
  }
  let prefixIds=prefixes.map(coopProposalDeckIds),candidateIds=pool.map(coopCharacterKey),count=coopWorkerCount(total),workers=await coopEnsureProposalWorkerPool(count),checkedBy=Array(count).fill(0),passedBy=Array(count).fill(0),itemsByWorker=Array.from({length:count},()=>[]),pairChunks=Array.from({length:count},()=>[]),jobId=++coopProposalWorkerJobSequence;assertCurrent();for(let prefixIndex=0,linear=0;prefixIndex<prefixIds.length;prefixIndex++)for(let candidateIndex=0;candidateIndex<candidateIds.length;candidateIndex++,linear++)pairChunks[linear%count].push({prefixIds:prefixIds[prefixIndex],candidateId:candidateIds[candidateIndex]});coopProposalWorkerTimes=Array(count).fill(0);
  let compactEnemies=coopWorkerEnemies(),compactDecks=coopWorkerDecks(),jobs=workers.map((worker,i)=>new Promise((resolve,reject)=>{let started=performance.now();const cleanup=()=>{worker.removeEventListener('message',onMessage);worker.removeEventListener('error',onError)},onMessage=e=>{let m=e.data||{};if(m.jobId!==jobId)return;if(m.type==='stageItems'){if(!countOnly)coopProposalRetainStageItems(itemsByWorker[i],m.items);passedBy[i]=m.passed}else if(m.type==='progress'){checkedBy[i]=m.checked;passedBy[i]=m.passed;let checked=checkedBy.reduce((a,b)=>a+b,0);reportProgress(`${label} / ${coopProposalWorkerTimingText()}`,true,checked,total,passedBy.reduce((a,b)=>a+b,0),count)}else if(m.type==='stageDone'){checkedBy[i]=m.checked;passedBy[i]=m.passed;if(!countOnly&&m.items?.length)coopProposalRetainStageItems(itemsByWorker[i],m.items);coopProposalWorkerTimes[i]=performance.now()-started;cleanup();reportProgress(`${label} / ${coopProposalWorkerTimingText()}`,true,checkedBy.reduce((a,b)=>a+b,0),total,passedBy.reduce((a,b)=>a+b,0),count);resolve()}else if(m.type==='error'){cleanup();reject(new Error(m.message))}},onError=e=>{cleanup();reject(new Error(e.message||'Worker error'))};worker.addEventListener('message',onMessage);worker.addEventListener('error',onError);worker.postMessage({type:'stage',jobId,pairs:pairChunks[i],enemies:compactEnemies,decks:compactDecks,deckPowers:coopDeckPowers,visibleRows:coopVisibleRows,detailMode:coopDetailMode,targetDecks:totalDecks,enemySecondFixed:coopProposalEnemySecondFixed,slot,countOnly,constants:{damageBase:coopFixedDamageMultiplier()}})}));
  await Promise.all(jobs);assertCurrent();if(countOnly){const passed=passedBy.reduce((a,b)=>a+b,0);coopProposalRecordWorkerHistory(slot,total,passed,coopProposalWorkerTimes);reportProgress(`${label} / ${coopProposalWorkerTimingText()}`,true,total,total,passed,count);return{count:passed}}let passed=[];for(let items of itemsByWorker)for(let item of items)passed.push({...item,deck:item.ids.map(coopFindCharacter)});await coopProposalPostProcessProgress(`${label}・提案デッキをソート中`,passed.length,passed.length);assertCurrent();passed.sort((a,b)=>coopProposalDeckKey(a.ids).localeCompare(coopProposalDeckKey(b.ids),'ja',{numeric:true}));coopProposalRecordWorkerHistory(slot,total,passed.length,coopProposalWorkerTimes);reportProgress(`${label} / ${coopProposalWorkerTimingText()}`,true,total,total,passed.length,count);return passed
}

// Worker で使う関数だけを送る(Worker では coopFixedDamageMultiplier が無いので、coopAttackProfile は送られた COOP_DAMAGE_BASE を使う)
const COOP_WORKER_FUNCTIONS=['canon','norm','skillEffectsOf','en','amt','raw','conditionAttribute','matches','targetMatches','coopCharacterKey','coopFindCharacter','coopEnemyExtraHpMultiplier','coopScaledHp','effectDuration','shortenValue','coopStructuredEffectValid','coopScopeIsSelf','coopScopeIsLeader','coopAllyMatchesEffect','coopEffectApplies','coopTimelineKey','coopShortenFor','coopBuildSkillTimeline','coopAllDeckSkills','coopChangedAttribute','coopAttackProfile','coopAttackOutcomes','permutations','coopProposalDeck','coopProposalLayerPlan','coopProposalAllOrdersCertain','coopProposalLayerCertain','coopProposalHasSelfAttackOrAll','coopProposalSingleAttackerCanClear','coopProposalSelfCandidateCanSolo','coopProposalHasInheritedThreeHitCombo','coopProposalPrefixLayerEvaluation','coopProposalDeckIds'];
function coopWorkerEngineSource(){let entries=[['canon',canon],['norm',norm],['skillEffectsOf',skillEffectsOf],['en',en],['amt',amt],['raw',raw],['conditionAttribute',conditionAttribute],['matches',matches],['targetMatches',targetMatches],['coopCharacterKey',coopCharacterKey],['coopFindCharacter',coopFindCharacter],['coopEnemyExtraHpMultiplier',coopEnemyExtraHpMultiplier],['coopScaledHp',coopScaledHp],['effectDuration',effectDuration],['shortenValue',shortenValue],['coopStructuredEffectValid',coopStructuredEffectValid],['coopScopeIsSelf',coopScopeIsSelf],['coopScopeIsLeader',coopScopeIsLeader],['coopAllyMatchesEffect',coopAllyMatchesEffect],['coopEffectApplies',coopEffectApplies],['coopTimelineKey',coopTimelineKey],['coopShortenFor',coopShortenFor],['coopBuildSkillTimeline',coopBuildSkillTimeline],['coopAllDeckSkills',coopAllDeckSkills],['coopChangedAttribute',coopChangedAttribute],['coopAttackProfile',coopAttackProfile],['coopAttackOutcomes',coopAttackOutcomes],['permutations',permutations],['coopProposalDeck',coopProposalDeck],['coopProposalLayerPlan',coopProposalLayerPlan],['coopProposalAllOrdersCertain',coopProposalAllOrdersCertain],['coopProposalLayerCertain',coopProposalLayerCertain],['coopProposalHasSelfAttackOrAll',coopProposalHasSelfAttackOrAll],['coopProposalSingleAttackerCanClear',coopProposalSingleAttackerCanClear],['coopProposalSelfCandidateCanSolo',coopProposalSelfCandidateCanSolo],['coopProposalHasInheritedThreeHitCombo',coopProposalHasInheritedThreeHitCombo],['coopProposalPrefixLayerEvaluation',coopProposalPrefixLayerEvaluation],['coopProposalDeckIds',coopProposalDeckIds]];return entries.map(([name,fn])=>`self[${JSON.stringify(name)}]=${fn.toString()};`).join('\n')}
let coopProposalWorkerPool=[],coopProposalWorkerPoolSize=0,coopProposalWorkerJobSequence=0,coopProposalWorkerTimes=[];
function coopWorkerCharacter(c){if(!c)return null;let d=c.details||{};return{id:c.id??d.id,name:c.name||'',details:{id:d.id??c.id,rare:d.rare,cost:d.cost,attribute:d.attribute,power:d.power,limitPower:d.limitPower,hp:d.hp,limitHp:d.limitHp,skillTurn:d.skillTurn,skillEffects:Array.isArray(d.skillEffects)?d.skillEffects:[]}}}
function coopWorkerCharacters(){return chars.map(coopWorkerCharacter)}
function coopWorkerEnemies(){return coopEnemies.map(e=>({character:coopWorkerCharacter(e.character),hp:e.hp,attribute:e.attribute}))}
function coopWorkerDecks(){return coopDecks.map(row=>row.map(coopWorkerCharacter))}
function coopProposalWorkerTimingText(){let shown=coopProposalWorkerTimes.map((ms,i)=>ms>0?`W${i+1}:${(ms/1000).toFixed(2)}秒`:null).filter(Boolean);return shown.length?'Worker終了 '+shown.join(' / '):'Worker終了待ち'}
async function coopEnsureProposalWorkerPool(count){
 const token=coopProposalRunToken;count=Math.max(1,count);
 if(coopProposalWorkerPoolSize===count&&coopProposalWorkerPool.length===count)return coopProposalWorkerPool;
 coopTerminateProposalWorkerPool();
 const engineSource=coopWorkerEngineSource(),compactChars=coopWorkerCharacters(),workers=[],readyJobs=[];
 coopProposalWorkerPoolSize=count;coopProposalWorkerTimes=Array(count).fill(0);
 for(let i=0;i<count;i++){
  const worker=new Worker('coop-worker.js?v=20261209-fullworker1');workers.push(worker);coopProposalWorkerPool.push(worker);
  readyJobs.push(new Promise((resolve,reject)=>{
   const cleanup=()=>{worker.removeEventListener('message',onMessage);worker.removeEventListener('error',onError);worker._coopReject=null};
   const fail=error=>{cleanup();reject(error)};
   const onMessage=e=>{if(e.data?.type==='error'){fail(new Error(e.data.message||'Worker initialization error'));return}if(e.data?.type!=='initialized')return;cleanup();resolve()};
   const onError=e=>fail(new Error(e.message||'Worker initialization error'));
   worker._coopReject=fail;worker.addEventListener('message',onMessage);worker.addEventListener('error',onError);
   worker.postMessage({type:'init',engineSource,required:COOP_WORKER_FUNCTIONS,chars:compactChars,workerIndex:i,constants:{ATTRS,MATCH,layerMultipliers:COOP_LAYER_MULTIPLIERS,damageBase:COOP_DAMAGE_BASE}});
  }));
 }
 await Promise.all(readyJobs);
 if(token!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('Calculation stopped');
 return workers;
}
function coopTerminateProposalWorkerPool(){for(let worker of coopProposalWorkerPool){if(worker._coopReject)worker._coopReject(new Error('計算を停止しました'));worker._coopReject=null;worker.terminate()};coopProposalWorkerPool=[];coopProposalWorkerPoolSize=0;coopProposalWorkerTimes=[]}

function coopReportedCoreCount(){return Math.max(1,Math.floor(Number(navigator.hardwareConcurrency)||2))}
function coopWorkerCount(total){return Math.max(1,coopReportedCoreCount()*2)}
function coopProposalDeckKey(deckOrIds){return (Array.isArray(deckOrIds)?deckOrIds:[]).map(value=>typeof value==='object'?coopCharacterKey(value):String(value??'')).join('|')}
function coopProposalConfirmedIdsBySlot(items){let sets=Array.from({length:COOP_SLOTS},()=>new Set());for(let item of items||[]){let ids=item.ids||coopProposalDeckIds(coopProposalItemDeck(item));for(let slot=0;slot<COOP_SLOTS;slot++)if(ids?.[slot])sets[slot].add(String(ids[slot]))}return sets}
function coopProposalEquivalentPrefixKey(deck,slot){
  return coopProposalDeckKey(deck.slice(0,slot).map(coopCharacterKey));
}
function coopProposalLimitPassedForNextSlot(items,slot){
  if(slot!==1&&slot!==2)return items||[];
  // Do not combine characters which passed with different earlier-slot prefixes.
  let groups=new Map(),continuous=[];
  for(let item of items||[]){
    let deck=coopProposalItemDeck(item),c=deck[slot];if(!c)continue;
    let effects=skillEffectsOf(c).filter(e=>coopStructuredEffectValid(e)&&['攻撃力アップ','連撃','全体攻撃'].includes(en(e)));
    if(effects.some(e=>effectDuration(e)>=2)){continuous.push(item);continue}
    let key=coopProposalEquivalentPrefixKey(deck,slot),group=groups.get(key);
    if(!group){group={representative:null,characters:[],ids:new Set(),items:[]};groups.set(key,group)}
    group.items.push(item);
    let id=coopCharacterKey(c);
    if(id&&!group.ids.has(id)){group.ids.add(id);group.characters.push(c)}
    let current=group.representative?coopProposalItemDeck(group.representative)[slot]:null;
    if(!current||coopCharacterCost(c)>coopCharacterCost(current)||coopCharacterCost(c)===coopCharacterCost(current)&&Number(c.details?.id??c.id)<Number(current.details?.id??current.id))group.representative=item;
  }
  let byPrefix=new Map(),kept=continuous.slice();
  for(let [key,group] of groups){
    let representativeId=coopCharacterKey(coopProposalItemDeck(group.representative)[slot]);
    byPrefix.set(key,{representativeId,characters:group.characters});
    // Keep the representative only for this exact earlier-slot combination.
    kept.push(...group.items.filter(item=>coopCharacterKey(coopProposalItemDeck(item)[slot])===representativeId));
  }
  coopProposalEquivalentNonContinuous[slot]={byPrefix};
  return kept;
}
async function coopProposalExpandEquivalentNonContinuous(items){
  const source=items||[],out=[],seen=new Set(),tasks=[];
  function add(sourceIndex,ids){
    const item=source[sourceIndex],deck=ids.map(coopFindCharacter),key=coopProposalDeckKey(ids);
    const requiredMissing=ids.some((id,slot)=>coopProposalSlotNeedsCandidate(slot)&&!id);
    if(!item||!key||seen.has(key)||requiredMissing||coopProposalHasDuplicateInCompletedDeck(deck))return;
    seen.add(key);out.push({...item,ids:ids.slice(),deck,provisionalSlots:Array(COOP_SLOTS).fill(false),equivalentNonContinuous:true});
  }
  let totalCombinations=0;
  for(let sourceIndex=0;sourceIndex<source.length;sourceIndex++){
    const base=coopProposalItemDeck(source[sourceIndex]);if(base.length!==COOP_SLOTS)continue;
    const choices=[];
    for(let slot=0;slot<3;slot++){
      const stored=coopProposalEquivalentNonContinuous[slot]||{},eq=slot===0?stored:stored.byPrefix?.get(coopProposalEquivalentPrefixKey(base,slot));
      const baseId=coopCharacterKey(base[slot]),members=[],memberIds=new Set();
      for(const c of eq?.characters||[]){const id=coopCharacterKey(c);if(c&&id&&!memberIds.has(id)){memberIds.add(id);members.push(id)}}
      const equivalent=!!baseId&&(baseId===String(eq?.representativeId||'')||memberIds.has(baseId));choices[slot]=equivalent&&members.length?members:[baseId];
    }
    const combinations=choices[0].length*choices[1].length*choices[2].length;
    tasks.push({sourceIndex,baseIds:coopProposalDeckIds(base),choices,combinations});totalCombinations+=combinations;
  }
  if(typeof Worker==='undefined'||totalCombinations<32){
    let generated=0;
    for(const task of tasks)for(let index=0;index<task.combinations;index++){let rest=index,n2=task.choices[2].length,n1=task.choices[1].length,i2=rest%n2;rest=Math.floor(rest/n2);let i1=rest%n1,i0=Math.floor(rest/n1),ids=task.baseIds.slice();ids[0]=task.choices[0][i0];ids[1]=task.choices[1][i1];ids[2]=task.choices[2][i2];generated++;add(task.sourceIndex,ids);if(generated%1000===0)await coopYield()}
    coopSetProposalProgress(`1～3枠目の非継続キャラを全通り展開中・展開${generated.toLocaleString()} / ${totalCombinations.toLocaleString()}通り・提案${out.length.toLocaleString()}件`,true,generated,totalCombinations,out.length,1);return out;
  }
  const count=coopWorkerCount(totalCombinations),workers=await coopEnsureProposalWorkerPool(count),chunks=Array.from({length:count},()=>[]),loads=Array(count).fill(0),done=Array(count).fill(0),generated=Array(count).fill(0),jobId=++coopProposalWorkerJobSequence;
  for(const task of tasks){
    const unitSize=Math.max(1,Math.ceil(task.combinations/count));
    for(let start=0;start<task.combinations;start+=unitSize){let target=0;for(let i=1;i<count;i++)if(loads[i]<loads[target])target=i;let end=Math.min(task.combinations,start+unitSize);chunks[target].push({sourceIndex:task.sourceIndex,baseIds:task.baseIds,choices:task.choices,start,end});loads[target]+=end-start}
  }
  const jobs=workers.slice(0,count).map((worker,index)=>new Promise((resolve,reject)=>{
    const cleanup=()=>{worker.removeEventListener('message',onMessage);worker.removeEventListener('error',onError)};
    const update=()=>{let complete=done.reduce((a,b)=>a+b,0),made=generated.reduce((a,b)=>a+b,0);coopSetProposalProgress(`1～3枠目の非継続キャラを全通り展開中・展開${complete.toLocaleString()} / ${totalCombinations.toLocaleString()}通り・提案${out.length.toLocaleString()}件`,true,complete,totalCombinations,out.length,count)};
    const onMessage=event=>{const m=event.data||{};if(m.jobId!==jobId)return;if(m.type==='expandItems'){for(const row of m.items||[])add(row.sourceIndex,row.ids);done[index]=m.checked;generated[index]=m.generated;update()}else if(m.type==='expandProgress'){done[index]=m.checked;generated[index]=m.generated;update()}else if(m.type==='expandDone'){done[index]=m.checked;generated[index]=m.generated;cleanup();update();resolve()}else if(m.type==='error'){cleanup();reject(new Error(m.message||'Worker error'))}};
    const onError=event=>{cleanup();reject(new Error(event.message||'Worker error'))};worker.addEventListener('message',onMessage);worker.addEventListener('error',onError);worker.postMessage({type:'expand',jobId,tasks:chunks[index],constants:{damageBase:coopFixedDamageMultiplier()}});
  }));
  await Promise.all(jobs);return out;
}
async function coopProposalBruteforceAtMaximumScale(totalDecks,normalYuruOnly=false){
  let sourceChars=normalYuruOnly?chars.filter(coopIsNormalYuru):chars;
  let prefixes=[Array(COOP_SLOTS).fill(null)],sourcePools=Array.from({length:COOP_SLOTS},(_,slot)=>coopProposalSlotNeedsCandidate(slot)?(slot===0?coopProposalFirstCandidatesAll(sourceChars):coopProposalPoolAll(slot,sourceChars)):[null]);coopProposalProgressCoverage=sourcePools.map((pool,slot)=>coopProposalSlotNeedsCandidate(slot)?pool.length:0);
  const modeLabel=normalYuruOnly?'通常ゆる限定・総当たり':'総当たり';
  for(let slot=0;slot<COOP_SLOTS;slot++){
    let pool=(sourcePools[slot]||[]).slice(),totalCombinations=prefixes.length*pool.length,label=`${modeLabel}・${slot+1}枠目・初回計算対象${pool.length.toLocaleString()}体・${prefixes.length.toLocaleString()}構成`;if(coopProposalCancelRequested)throw new Error('計算を停止しました');if(!await coopProposalConfirmMillion(totalCombinations,slot))throw new Error('計算を停止しました');
    let passed=await coopProposalParallelStage(prefixes,pool,slot,totalDecks,label);if(coopProposalSlotNeedsCandidate(slot)){if(slot===0)passed=coopProposalLimitFirstPassed(passed);else if(slot===1||slot===2)passed=coopProposalLimitPassedForNextSlot(passed,slot)}prefixes=passed.map(item=>item.deck);passed.length=0;
    if(!prefixes.length)break;await coopYield()
  }
  let confirmed=prefixes.map(deck=>({ids:coopProposalDeckIds(deck),deck:deck.slice(),repeats:totalDecks,overkillRate:0}));
  confirmed.sort((a,b)=>coopProposalDeckKey(a.ids).localeCompare(coopProposalDeckKey(b.ids),'ja',{numeric:true}));return confirmed
}
function coopProposalFullPool(slot,selectedPool){
 const source=Array.isArray(selectedPool)?selectedPool:[];
 return source.filter(c=>!coopIsExcluded(c)&&(slot===0||(pickerSkillAllowed(c,'coopDeckRestricted')&&coopProposalInitialTurnAllowed(slot,c))));
}
function coopFullSlotRowAssignments(emptyRows,reqChars){
 let results=[],used=Array(emptyRows.length).fill(false),current=new Map();
 function walk(idx){
  if(idx===reqChars.length){results.push(new Map(current));return}
  let seenKeys=new Set();
  for(let i=0;i<emptyRows.length;i++){
   if(used[i])continue;
   let r=emptyRows[i],c=reqChars[idx],k=coopCharacterKey(c);
   // Avoid redundant identical assignments if two empty slots receive the same drop char in same order
   used[i]=true;current.set(r,c);
   walk(idx+1);
   current.delete(r);used[i]=false;
  }
 }
 walk(0);
 // Deduplicate identical row->char mappings
 let uniq=[],seen=new Set();
 for(let m of results){
  let key=emptyRows.map(r=>coopCharacterKey(m.get(r))).join('|');
  if(!seen.has(key)){seen.add(key);uniq.push(m)}
 }
 return uniq;
}
async function coopProposeFullSearch(requiredDrops=null,selectedPool=[]){
 coopProposalUsageSummary=null;
 await coopProposalStartClock();
 coopProposalScaleHistory=[];coopProposalRenderScaleHistory();
 const totalDecks=3;
 coopProposalTargetDecks=totalDecks;
 coopProposalLastWasExhaustive=true;
 coopViewDiscard();renderCoopProposalDecks([]);
 const needs=Array.from({length:COOP_SLOTS},(_,slot)=>[0,1,2].some(r=>!coopDecks[r]?.[slot]));
 try{
  $('coopClearResult').textContent='全探索中';
  $('coopDamageResult').textContent='全探索モード（3デッキ固定・各デッキ独立）を開始';
  let prefixes=[[Array(0),Array(0),Array(0)]];
  for(let slot=0;slot<COOP_SLOTS;slot++){
   if(coopProposalCancelRequested)throw new Error('計算を停止しました');
   let emptyRows=[0,1,2].filter(r=>!coopDecks[r]?.[slot]);
   let req=(requiredDrops?.[slot]||[]).filter(Boolean);
   if(req.length>emptyRows.length)throw new Error(`${slot+1}枠目の空き枠が不足しています（必須${req.length}体 / 空き${emptyRows.length}枠）`);
   let assignments=req.length?coopFullSlotRowAssignments(emptyRows,req):[new Map()];
   let basePool=null;
   const getPool=()=>{if(!basePool)basePool=coopProposalFullPool(slot,selectedPool);return basePool};
   let rowPoolChoices=assignments.map(assign=>{
    let pools=[0,1,2].map(r=>{
     if(coopDecks[r]?.[slot])return[coopDecks[r][slot]];
     if(assign.has(r))return[assign.get(r)];
     return getPool();
    });
    return pools;
   });
   let perPrefix=rowPoolChoices.reduce((sum,p)=>sum+p[0].length*p[1].length*p[2].length,0);
   let total=prefixes.length*perPrefix;
   if(!Number.isSafeInteger(total))throw new Error('組み合わせ数が大きすぎます。固定する枠を増やすかドロップ指定を行ってください。');
   if(!await coopProposalConfirmMillion(total,slot))throw new Error('計算を停止しました');
   let initial=[0,1,2].map(pos=>coopScaledHp(slot*3+pos)),hasEnemy=initial.some(Boolean);
   let nextPrefixes=[],label=`全探索・${slot+1}枠目`;
   if(!total){prefixes=[];break}
   if(typeof Worker!=='undefined'){
    const count=coopWorkerCount(total),workers=await coopEnsureProposalWorkerPool(count);
    const token=coopProposalRunToken,assertCurrent=()=>{if(token!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('計算を停止しました')};
    assertCurrent();
    const rawTasks=[];
    for(let pi=0;pi<prefixes.length;pi++){
     const prefIds=prefixes[pi].map(d=>coopProposalDeckIds(d));
     for(let pools of rowPoolChoices){
      rawTasks.push({prefIds,p0Ids:pools[0].map(coopCharacterKey),p1Ids:pools[1].map(coopCharacterKey),p2Ids:pools[2].map(coopCharacterKey)});
     }
    }
    let tasks=rawTasks;
    if(rawTasks.length<count){
     tasks=[];
     for(const t of rawTasks){
      const lens=[t.p0Ids.length,t.p1Ids.length,t.p2Ids.length];
      const maxLen=Math.max(...lens);
      const splits=Math.min(count,maxLen);
      if(splits<=1){tasks.push(t);continue}
      const maxIdx=lens.indexOf(maxLen),arr=[t.p0Ids,t.p1Ids,t.p2Ids][maxIdx],chunkSize=Math.ceil(arr.length/splits);
      for(let s=0;s<arr.length;s+=chunkSize){
       const copy={prefIds:t.prefIds,p0Ids:t.p0Ids,p1Ids:t.p1Ids,p2Ids:t.p2Ids};
       if(maxIdx===0)copy.p0Ids=arr.slice(s,s+chunkSize);
       else if(maxIdx===1)copy.p1Ids=arr.slice(s,s+chunkSize);
       else copy.p2Ids=arr.slice(s,s+chunkSize);
       tasks.push(copy);
      }
     }
    }
    const chunks=Array.from({length:count},()=>[]);
    tasks.forEach((t,idx)=>chunks[idx%count].push(t));
    const checkedBy=Array(count).fill(0),passedBy=Array(count).fill(0),itemsByWorker=Array.from({length:count},()=>[]),jobId=++coopProposalWorkerJobSequence;
    coopProposalWorkerTimes=Array(count).fill(0);
    const compactEnemies=coopWorkerEnemies(),compactDecks=coopWorkerDecks();
    coopSetProposalProgress(`${label} / ${coopProposalWorkerTimingText()}`,true,0,total,0,count);
    const jobs=workers.map((worker,i)=>new Promise((resolve,reject)=>{
     if(!chunks[i].length){resolve();return}
     const started=performance.now();
     const cleanup=()=>{worker.removeEventListener('message',onMessage);worker.removeEventListener('error',onError)};
     const report=()=>{
      if(token!==coopProposalRunToken||coopProposalCancelRequested)return;
      const cSum=checkedBy.reduce((a,b)=>a+b,0),pSum=passedBy.reduce((a,b)=>a+b,0);
      coopSetProposalProgress(`${label} / ${coopProposalWorkerTimingText()}`,true,cSum,total,pSum,count);
     };
     const onMessage=e=>{
      const m=e.data||{};if(m.jobId!==jobId)return;
      if(m.type==='fullStageItems'){if(m.items?.length)itemsByWorker[i].push(...m.items);checkedBy[i]=m.checked;passedBy[i]=m.passed;report()}
      else if(m.type==='fullStageProgress'){checkedBy[i]=m.checked;passedBy[i]=m.passed;report()}
      else if(m.type==='fullStageDone'){checkedBy[i]=m.checked;passedBy[i]=m.passed;if(m.items?.length)itemsByWorker[i].push(...m.items);coopProposalWorkerTimes[i]=performance.now()-started;cleanup();report();resolve()}
      else if(m.type==='error'){cleanup();reject(new Error(m.message))}
     };
     const onError=e=>{cleanup();reject(new Error(e.message||'Worker error'))};
     worker.addEventListener('message',onMessage);worker.addEventListener('error',onError);
     worker.postMessage({type:'fullStage',jobId,slot,hasEnemy,tasks:chunks[i],enemies:compactEnemies,decks:compactDecks,deckPowers:coopDeckPowers,visibleRows:coopVisibleRows,detailMode:coopDetailMode,targetDecks:3,constants:{damageBase:coopFixedDamageMultiplier()}});
    }));
    await Promise.all(jobs);
    assertCurrent();
    for(const list of itemsByWorker)for(const deckIds of list)nextPrefixes.push(deckIds.map(ids=>ids.map(coopFindCharacter)));
    coopSetProposalProgress(`${label} / ${coopProposalWorkerTimingText()}`,true,total,total,nextPrefixes.length,count);
   }else{
    let checked=0,lastPaint=performance.now();
    for(let pi=0;pi<prefixes.length;pi++){
     let pref=prefixes[pi];
     let usedKeys=pref.map(arr=>new Set(arr.map(coopCharacterKey)));
     for(let pools of rowPoolChoices){
      let p0=pools[0],p1=pools[1],p2=pools[2];
      for(let i0=0;i0<p0.length;i0++){
       let c0=p0[i0],k0=coopCharacterKey(c0);
       if(usedKeys[0].has(k0)){checked+=p1.length*p2.length;continue}
       for(let i1=0;i1<p1.length;i1++){
        let c1=p1[i1],k1=coopCharacterKey(c1);
        if(usedKeys[1].has(k1)){checked+=p2.length;continue}
        for(let i2=0;i2<p2.length;i2++){
         if(coopProposalCancelRequested)throw new Error('計算を停止しました');
         let c2=p2[i2],k2=coopCharacterKey(c2);
         checked++;
         if(!usedKeys[2].has(k2)){
          let decks=[pref[0].concat(c0),pref[1].concat(c1),pref[2].concat(c2)];
          let ok=true;
          if(hasEnemy){
           let timeline=coopBuildSkillTimeline(decks,slot);
           let plan=coopProposalLayerPlan(2,slot,timeline,decks);
           ok=coopProposalAllOrdersCertain(plan);
          }
          if(ok)nextPrefixes.push(decks);
         }
         if((checked&127)===0||checked===total||performance.now()-lastPaint>=120){
          coopSetProposalProgress(label,true,checked,total,nextPrefixes.length,1);
          await coopYield();
          lastPaint=performance.now();
         }
        }
       }
      }
     }
    }
    coopSetProposalProgress(label,true,total,total,nextPrefixes.length,1);
   }
   coopProposalRecordHistory([rowPoolChoices[0]?.[0]?.length||0,0,0,0,0],`全探索・${slot+1}枠目`,nextPrefixes.length,nextPrefixes.length);
   prefixes=nextPrefixes;
   if(!prefixes.length)break;
  }
  if(coopProposalCancelRequested)throw new Error('計算を停止しました');
  let selected=prefixes.map(decks=>({
   fullDecks:decks.map(d=>coopProposalDeckIds(d)),
   ids:coopProposalDeckIds(decks[0]),
   deck:decks[0].slice(),
   repeats:3,
   provisionalSlots:Array(COOP_SLOTS).fill(false)
  }));
  await coopProposalPostProcessProgress('結果を表示中',selected.length,selected.length);
  coopViewSnapshot=needs;
  renderCoopProposalDecks(selected);
  coopProposalAll=selected;
  coopViewSave(selected,needs);
  let proposalSection=coopProposalResultSection();
  if(proposalSection&&selected.length)proposalSection.hidden=false;
  $('coopClearResult').textContent=selected.length?'全探索完了':'提案不可';
  $('coopDamageResult').textContent=`全探索完了 / 確定撃破${selected.length}件（3デッキ固定）`;
  return selected.length;
 }finally{coopProposalOrderCache.clear();coopTerminateProposalWorkerPool();coopSetProposalProgress('',false);calculateCoop()}
}
async function proposeCoopDecks(mode='exhaustive',requiredDrops=null,selectedPool=null,options={}){
  if(mode==='full')return coopProposeFullSearch(requiredDrops,selectedPool);
  const normalYuruOnly=!!options?.normalYuruOnly,modeText=normalYuruOnly?'通常ゆる限定・総当たり':'総当たり';
  coopProposalUsageSummary=null;
  await coopProposalStartClock();
  coopProposalEquivalentNonContinuous=Array.from({length:3},()=>({representativeId:'',characters:[]}));
  coopProposalLastBeam=[];coopProposalScaleHistory=[];coopProposalFrozenSlotIds=Array.from({length:COOP_SLOTS},()=>null);coopProposalAdjustingSlotIds=Array.from({length:COOP_SLOTS},()=>null);coopProposalExcludedSlotIds=Array.from({length:COOP_SLOTS},()=>new Set());coopProposalRenderScaleHistory();
  const desired=12,minRequired=3;coopProposalResultTarget=desired;let targetDecks=Math.max(3,Math.min(5,Number($('coopProposalDeckCount')?.value)||4)),ranked=[],seen=new Set();
  try{coopProposalTargetDecks=targetDecks;coopProposalLastWasExhaustive=false;coopViewDiscard();renderCoopProposalDecks([]);const needs=Array.from({length:COOP_SLOTS},(_,slot)=>coopProposalSlotNeedsCandidate(slot));let batch=[],selected=[],usedFallback=true;
    if(usedFallback||selected.length<minRequired){usedFallback=true;coopProposalLastWasExhaustive=true;coopProposalStageLabel=modeText;$('coopClearResult').textContent=`${modeText}中`;$('coopDamageResult').textContent=mode==='exhaustive'?`指定により${normalYuruOnly?'通常ゆる限定で':''}枠順総当たりを開始`:`通常探索の提案${selected.length}件のため、枠順総当たりを開始`;let exhaustive=await coopProposalBruteforceAtMaximumScale(targetDecks,normalYuruOnly),expanded=await coopProposalExpandEquivalentNonContinuous(exhaustive),allSeen=new Set(),allConfirmed=[];for(let item of expanded){let ids=(item.ids||coopProposalDeckIds(item.deck)).map(String),key=coopProposalDeckKey(ids);if(!key||allSeen.has(key))continue;allSeen.add(key);allConfirmed.push({...item,ids,deck:item.deck||ids.map(coopFindCharacter),provisionalSlots:Array(COOP_SLOTS).fill(false)})}selected=allConfirmed;batch=allConfirmed}
    if(coopProposalCancelRequested)throw new Error('計算を停止しました');await coopProposalPostProcessProgress('提案デッキを整理中',batch.length,batch.length);batch=batch.filter(item=>!coopProposalHasDuplicateInCompletedDeck(coopProposalItemDeck(item),targetDecks));selected=selected.filter(item=>!coopProposalHasDuplicateInCompletedDeck(coopProposalItemDeck(item),targetDecks));await coopProposalPostProcessProgress('枠別キャラ使用数を集計中',selected.length,selected.length);let coverage=coopProposalConfirmedIdsBySlot(batch).map(set=>set.size);coopProposalRecordHistory(coverage,`枠別探索${usedFallback?`・${modeText}・全確定撃破表示`:''}・固定倍率確認済み`,usedFallback?selected.length:ranked.length,batch.length);await coopProposalPostProcessProgress('結果を表示中',selected.length,selected.length);coopViewSnapshot=needs;renderCoopProposalDecks(selected);coopProposalAll=selected;coopViewSave(selected,needs);let proposalSection=coopProposalResultSection();if(proposalSection&&selected.length)proposalSection.hidden=false;$('coopClearResult').textContent=selected.length?'提案完了':'提案不可';$('coopDamageResult').textContent=usedFallback?`${modeText}完了 / 確定撃破デッキ${batch.length}件をすべて表示`:`固定倍率確定撃破${ranked.length}件 / 提案${selected.length}デッキ`;return selected.length
  }finally{coopProposalOrderCache.clear();coopTerminateProposalWorkerPool();coopSetProposalProgress('',false);calculateCoop()}
}
function coopKeepDropCharacters(){let dropIds=new Set(coopEnemies.map(e=>coopCharacterKey(e.character)).filter(Boolean));coopDecks=coopDecks.map((row,r)=>row.map((c,s)=>{let keep=c&&dropIds.has(coopCharacterKey(c));if(!keep)coopDeckPowers[r][s]=0;return keep?c:null}));syncCoopVisibleRows();renderCoopDecks();saveCoopState()}
function resetCoopDecks(){coopDecks=Array.from({length:COOP_MAX_ROWS},()=>Array(5).fill(null));coopDeckPowers=Array.from({length:COOP_MAX_ROWS},()=>Array(5).fill(0));coopVisibleRows=1;coopClipboard=null;renderCoopDecks();saveCoopState()}
function resetCoop(){coopProposalUsageSummary=null;coopProposalLastWasExhaustive=false;coopViewDiscard();renderCoopProposalDecks([]);coopEnemies=Array.from({length:15},()=>({character:null,hp:0,attribute:'火'}));coopDecks=Array.from({length:COOP_MAX_ROWS},()=>Array(5).fill(null));coopDeckPowers=Array.from({length:COOP_MAX_ROWS},()=>Array(5).fill(0));coopVisibleRows=1;coopClipboard=null;coopDetailMode=false;coopStoredState=null;try{localStorage.removeItem(COOP_STORAGE_KEY)}catch{}syncCoopDetailMode();renderCoopEnemies();renderCoopDecks()}

/* ===== 手順タブ(①敵キャラ ②味方デッキ ③結果 ・記録) =====
   仮想対戦と同じ .char-mode-tabs で、表示する欄だけを切り替える(計算・保存には関わらない)。
   タブの小さな文字(入力数・判定)と、味方デッキ下の判定の一行は、ページ内の変化を見て自動で合わせる */
let coopTab='enemy',coopTabWantResult=false,coopTabSyncQueued=false,coopTabInitialPicked=false;
const COOP_TAB_STATUS={empty:'―',certain:'確定撃破',random:'ランダム撃破',failed:'撃破不可'};
function coopSetTab(tab,{scroll=true}={}){if(!document.querySelector(`#page-coop [data-coop-panel="${tab}"]`))return;let changed=coopTab!==tab;coopTab=tab;document.querySelectorAll('#coopTabs [data-coop-tab]').forEach(b=>{let on=b.dataset.coopTab===tab;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1});document.querySelectorAll('#page-coop [data-coop-panel]').forEach(p=>p.hidden=p.dataset.coopPanel!==tab);if(tab==='history'&&$('coopHistoryBody')?.hidden)toggleCoopHistory();if(scroll&&changed&&scrollY>0)scrollTo({top:0});coopSyncTabs()}
function coopSyncTabs(){let set=(id,text)=>{let el=$(id);if(el&&el.textContent!==text)el.textContent=text},enemies=coopEnemies.filter(e=>e.character).length,decks=coopDecks.filter(row=>row.some(Boolean)).length,status=$('coopManualJudge')?.dataset.status||'empty';set('coopTabEnemyNote',`${enemies}/15体`);set('coopEnemyFootNote',enemies<15?`${enemies}/15体 入力済み`:'15体すべて入力済み');set('coopTabDeckNote',decks?`${decks}デッキ`:'未入力');set('coopTabResultNote',COOP_TAB_STATUS[status]||'―');set('coopTabHistoryNote',`${document.querySelectorAll('#coopProposalHistory .coop-history-item').length}件`);let resultTab=document.querySelector('#coopTabs [data-coop-tab="result"]'),judge=$('coopDeckJudge'),detailBtn=$('coopJudgeDetailBtn');if(resultTab&&resultTab.dataset.status!==status)resultTab.dataset.status=status;if(judge&&judge.dataset.status!==status)judge.dataset.status=status;set('coopDeckJudgeText',$('coopClearResult')?.textContent||'');if(detailBtn)detailBtn.hidden=status==='empty';
 // 「デッキ提案」を押したあと、提案デッキが出たら味方デッキへ移る
 if(coopTabWantResult&&$('coopProposalResults')&&!$('coopProposalResults').hidden){coopTabWantResult=false;coopSetTab('deck')}}
function coopQueueTabSync(){if(coopTabSyncQueued)return;coopTabSyncQueued=true;requestAnimationFrame(()=>{coopTabSyncQueued=false;coopSyncTabs()})}
function coopInitTabs(){let tabs=$('coopTabs');if(!tabs||tabs.dataset.bound==='1')return;tabs.dataset.bound='1';tabs.addEventListener('click',e=>{let b=e.target.closest('[data-coop-tab]');if(b)coopSetTab(b.dataset.coopTab)});tabs.addEventListener('keydown',e=>{let list=[...tabs.querySelectorAll('[data-coop-tab]')],i=list.indexOf(document.activeElement),step={ArrowRight:1,ArrowLeft:-1}[e.key];if(i<0||!step)return;e.preventDefault();let next=list[(i+step+list.length)%list.length];coopSetTab(next.dataset.coopTab,{scroll:false});next.focus()});document.querySelectorAll('#page-coop [data-coop-go]').forEach(b=>b.addEventListener('click',()=>coopSetTab(b.dataset.coopGo)));$('coopPropose')?.addEventListener('click',()=>{coopTabWantResult=true});$('coopReset')?.addEventListener('click',()=>coopSetTab('enemy'));$('coopProposalHistory')?.addEventListener('click',e=>{if(e.target.closest('.coop-history-apply'))setTimeout(()=>coopSetTab('deck'),0)});new MutationObserver(coopQueueTabSync).observe($('page-coop'),{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-status','hidden']});coopSetTab(coopTab,{scroll:false})}
// 保存されていた入力を戻したあとに1回だけ: 敵が入っていれば②味方デッキ、なければ①敵キャラから始める
function coopPickInitialTab(){if(coopTabInitialPicked)return;coopTabInitialPicked=true;coopSetTab(coopEnemies.some(e=>e.character)?'deck':'enemy',{scroll:false})}
coopBindProposalButton();

/* Preserve cooperative fold state across picker interactions. */
(()=>{let saved=null;const toggles='.coop-layer-toggle,.coop-deck-head';function read(){const e=document.getElementById('coopEnemiesBody'),d=document.getElementById('coopDecksBody');return{enemyClosed:!!e?.classList.contains('closed'),deckClosed:!!d?.hidden,layers:[...document.querySelectorAll('#page-coop .coop-layer')].map(x=>x.classList.contains('closed')),decks:[...document.querySelectorAll('#page-coop .coop-deck-row')].map(x=>x.classList.contains('mobile-closed'))}}function apply(v){if(!v)return;const e=document.getElementById('coopEnemiesBody'),et=document.getElementById('coopEnemiesToggle'),d=document.getElementById('coopDecksBody'),dt=document.getElementById('coopDecksToggle');if(e){e.classList.toggle('closed',v.enemyClosed);et?.setAttribute('aria-expanded',String(!v.enemyClosed));const a=et?.querySelector('.coop-enemies-arrow');if(a)a.textContent=v.enemyClosed?'▶':'▼'}if(d){d.hidden=v.deckClosed;dt?.setAttribute('aria-expanded',String(!v.deckClosed));const a=dt?.querySelector('.coop-decks-arrow');if(a)a.textContent=v.deckClosed?'▶':'▼'}document.querySelectorAll('#page-coop .coop-layer').forEach((x,i)=>{if(i<v.layers.length)x.classList.toggle('closed',v.layers[i])});document.querySelectorAll('#page-coop .coop-deck-row').forEach((x,i)=>{if(i<v.decks.length)x.classList.toggle('mobile-closed',v.decks[i])})}function restore(){const v=saved||read();setTimeout(()=>apply(v),0)}document.addEventListener('pointerdown',e=>{if(!e.target.closest(toggles)&&e.target.closest('#page-coop,#picker'))saved=read()},true);document.addEventListener('click',e=>{if(e.target.closest(toggles)){setTimeout(()=>{saved=read()},0);return}if(e.target.closest('#page-coop,#picker'))restore()},true);document.addEventListener('input',e=>{if(e.target.closest('#page-coop')){saved=read();restore()}},true);document.addEventListener('change',e=>{if(e.target.closest('#page-coop')){saved=read();restore()}},true)})();

const COOP_RANDOM_STORAGE_KEY='eigoRandomCoopReportV3';
let coopRandomColumns=3,coopRandomRows=5,coopRandomLayout='bottom',coopRandomScale=100,coopRandomDeleteMode=false,coopRandomEntries=Array.from({length:15},()=>({character:null,count:''}));
// 列・行を減らして表の外に出たマス("行,列"→中身)。増やし直すと同じ位置に戻る
// 詳細モードで Power を「手入力」にした味方の枠(枠番号 → その時のキャラ)。保存はしない。値が凸の値と一致しても手入力のまま表示するために使う
let coopManualPowerSlots=new Map();
let coopRandomOffGrid=new Map();
function coopRandomNormalizeScale(v){const n=Number(v);if(!Number.isFinite(n))return 100;return Math.max(50,Math.min(150,Math.round(n/5)*5))}
function coopRandomSave(){try{localStorage.setItem(COOP_RANDOM_STORAGE_KEY,JSON.stringify({columns:coopRandomColumns,rows:coopRandomRows,layout:coopRandomLayout,scale:coopRandomScale,entries:coopRandomEntries.map(x=>({character:x.character,count:x.count})),offGrid:[...coopRandomOffGrid].map(([cell,x])=>({cell,character:x.character,count:x.count}))}))}catch(error){console.warn('協力報告書を保存できませんでした',error)}}
function coopRandomLoad(){try{const saved=JSON.parse(localStorage.getItem(COOP_RANDOM_STORAGE_KEY)||'null');if(!saved)return;coopRandomColumns=Math.max(1,Math.min(12,Math.floor(Number(saved.columns)||3)));coopRandomRows=Math.max(1,Math.min(20,Math.floor(Number(saved.rows)||5)));coopRandomLayout=saved.layout==='right'?'right':'bottom';coopRandomScale=coopRandomNormalizeScale(saved.scale);coopRandomEntries=Array.from({length:coopRandomColumns*coopRandomRows},(_,i)=>({character:saved.entries?.[i]?.character||null,count:String(saved.entries?.[i]?.count??'').replace(/\D/g,'').slice(0,4)}));coopRandomOffGrid=new Map((Array.isArray(saved.offGrid)?saved.offGrid:[]).filter(x=>/^\d+,\d+$/.test(x?.cell)).map(x=>[x.cell,{character:x.character||null,count:String(x.count??'').replace(/\D/g,'').slice(0,4)}]))}catch(error){console.warn('協力報告書を復元できませんでした',error)}}
function coopRandomResize(){const size=coopRandomColumns*coopRandomRows;if(coopRandomEntries.length<size)coopRandomEntries.push(...Array.from({length:size-coopRandomEntries.length},()=>({character:null,count:''})));else if(coopRandomEntries.length>size)coopRandomEntries.length=size}
function coopSyncRandomScale(){const grid=$('coopRandomGrid');if(grid)grid.style.setProperty('--coop-random-scale',String(coopRandomScale/100));const input=$('coopRandomScale');if(input&&Number(input.value)!==coopRandomScale)input.value=String(coopRandomScale);const out=$('coopRandomScaleValue');if(out)out.textContent=coopRandomScale+'%'}
function coopSyncRandomLayoutButton(){const btn=$('coopRandomLayoutToggle');if(!btn)return;const isRight=coopRandomLayout==='right';btn.setAttribute('aria-pressed',String(isRight));btn.textContent=isRight?'数字の位置：右':'数字の位置：下'}
function renderCoopRandomReport(){const grid=$('coopRandomGrid');if(!grid)return;coopRandomResize();grid.style.setProperty('--coop-random-columns',String(coopRandomColumns));grid.dataset.layout=coopRandomLayout;coopSyncRandomScale();coopSyncRandomLayoutButton();grid.replaceChildren();for(let i=0;i<coopRandomEntries.length;i++){const entry=coopRandomEntries[i],cell=document.createElement('article');cell.className='coop-report-row coop-report-random-cell';const pick=document.createElement('button');pick.type='button';pick.className='coop-report-pick';pick.dataset.charDrag='coop-report:'+i;pick.innerHTML=coopImage(entry.character);pick.setAttribute('aria-label',`${Math.floor(i/coopRandomColumns)+1}行${i%coopRandomColumns+1}列のキャラを選択`);pick.onclick=()=>{openCoopPicker('report-random',i);$('pickerTitle').textContent='敵キャラを選択'};cell.append(pick);if(coopRandomDeleteMode){const del=document.createElement('button');del.type='button';del.className='coop-random-cell-delete';del.textContent='削除';del.onclick=()=>{coopRandomEntries[i]={character:null,count:''};coopRandomSave();renderCoopRandomReport()};cell.append(del)}else{const input=document.createElement('input');input.type='number';input.min='0';input.max='9999';input.step='1';input.inputMode='numeric';input.placeholder='0';input.value=entry.count;input.setAttribute('aria-label',`${Math.floor(i/coopRandomColumns)+1}行${i%coopRandomColumns+1}列の獲得数`);input.oninput=()=>{const digits=String(input.value).replace(/\D/g,'').slice(0,4);input.value=digits;entry.count=digits;coopRandomSave()};keepNumericViewport(input);cell.append(input)}grid.append(cell)}$('coopColumnValue').textContent=String(coopRandomColumns);$('coopRowValue').textContent=String(coopRandomRows);coopRandomSave()}
function coopRandomChangeSize(columnDelta,rowDelta){const oldColumns=coopRandomColumns,columns=Math.max(1,Math.min(12,oldColumns+columnDelta)),rows=Math.max(1,Math.min(20,coopRandomRows+rowDelta));const cells=new Map(coopRandomOffGrid);coopRandomEntries.forEach((x,i)=>{if(x.character||x.count)cells.set(Math.floor(i/oldColumns)+','+i%oldColumns,x)});coopRandomColumns=columns;coopRandomRows=rows;coopRandomEntries=Array.from({length:columns*rows},()=>({character:null,count:''}));coopRandomOffGrid=new Map();cells.forEach((x,cell)=>{const [row,column]=cell.split(',').map(Number);if(row<rows&&column<columns)coopRandomEntries[row*columns+column]=x;else coopRandomOffGrid.set(cell,x)});renderCoopRandomReport()}
function initCoopReport(){coopRandomLoad();$('coopColumnMinus').onclick=()=>coopRandomChangeSize(-1,0);$('coopColumnPlus').onclick=()=>coopRandomChangeSize(1,0);$('coopRowMinus').onclick=()=>coopRandomChangeSize(0,-1);$('coopRowPlus').onclick=()=>coopRandomChangeSize(0,1);const layoutBtn=$('coopRandomLayoutToggle');if(layoutBtn)layoutBtn.onclick=()=>{coopRandomLayout=coopRandomLayout==='right'?'bottom':'right';renderCoopRandomReport()};const scaleInput=$('coopRandomScale');if(scaleInput)scaleInput.oninput=()=>{coopRandomScale=coopRandomNormalizeScale(scaleInput.value);coopSyncRandomScale();coopRandomSave()};const mode=$('coopRandomDeleteMode'),all=$('coopRandomDeleteAll');mode.onclick=()=>{coopRandomDeleteMode=!coopRandomDeleteMode;mode.setAttribute('aria-pressed',String(coopRandomDeleteMode));mode.textContent=coopRandomDeleteMode?'削除終了':'削除';all.hidden=!coopRandomDeleteMode;renderCoopRandomReport()};all.onclick=()=>{coopRandomEntries=Array.from({length:coopRandomColumns*coopRandomRows},()=>({character:null,count:''}));coopRandomOffGrid=new Map();coopRandomSave();renderCoopRandomReport()};renderCoopRandomReport()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initCoopReport,{once:true});else initCoopReport();
