/* 協力のデッキ提案: 候補探し・途中経過・結果の表示・提案の記録 */
function coopShowProposalStartNative(){let button=$('coopPropose'),section=coopProposalResultSection();if(button){button.disabled=true;button.textContent='デッキ提案';button.classList.remove('danger');button.setAttribute('aria-busy','true')}if(section)section.hidden=true;coopProposalShowCalculationDialog('running',{text:'候補を準備しています'})}
function coopProposalStartClock(){coopProposalClockStartPerf=performance.now()}
function coopProposalElapsedText(){if(!Number.isFinite(coopProposalClockStartPerf))return'';let seconds=Math.max(0,Math.floor((performance.now()-coopProposalClockStartPerf)/1000)),hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60),rest=seconds%60,value=hours?`${hours}時間${minutes}分${rest}秒`:minutes?`${minutes}分${rest}秒`:`${rest}秒`;return`経過時間 ${value}`}
function coopProposalEnsureScaleHistory(){let historySection=document.getElementById('coopProposalHistory')?.closest('.coop-proposal-history');if(!historySection)return null;let host=document.getElementById('coopHistoryColumns');if(!host){host=document.createElement('div');host.id='coopHistoryColumns';host.className='coop-history-columns';historySection.parentNode.insertBefore(host,historySection);host.append(historySection)}historySection.classList.add('coop-fold-card');let panel=document.getElementById('coopScaleHistoryPanel');if(panel){if(panel.parentNode!==host)host.append(panel);return panel}panel=document.createElement('section');panel.id='coopScaleHistoryPanel';panel.className='coop-scale-history-panel coop-fold-card';panel.innerHTML='<button id="coopScaleHistoryToggle" class="coop-proposal-toggle" type="button" aria-expanded="false"><span>計算処理履歴</span><small>候補数・Worker終了時間</small><span class="coop-scale-history-arrow">▶</span></button><div id="coopScaleHistoryBody" hidden><div id="coopScaleHistoryList"><p>まだ計算履歴はありません</p></div></div>';host.append(panel);let toggle=panel.querySelector('#coopScaleHistoryToggle'),body=panel.querySelector('#coopScaleHistoryBody');toggle.onclick=()=>{let open=body.hidden;body.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.querySelector('.coop-scale-history-arrow').textContent=open?'▼':'▶'};body.addEventListener('wheel',event=>{let atTop=body.scrollTop<=0&&event.deltaY<0,atBottom=Math.ceil(body.scrollTop+body.clientHeight)>=body.scrollHeight&&event.deltaY>0;if(atTop||atBottom){event.preventDefault();window.scrollBy({top:event.deltaY,left:0,behavior:'auto'})}},{passive:false});return panel}
function coopProposalRenderScaleHistory(){coopProposalEnsureScaleHistory();let box=document.getElementById('coopScaleHistoryList');if(!box)return;box.className='coop-scale-history-list';if(!coopProposalScaleHistory.length){box.innerHTML='<p>まだ計算履歴はありません</p>';return}box.innerHTML='';for(let entry of coopProposalScaleHistory){let row=document.createElement('div');row.className='coop-scale-history-row';if(entry.type==='worker'){let times=(entry.times||[]).map((ms,i)=>`W${i+1} ${(Number(ms||0)/1000).toFixed(2)}秒`).join(' / ');row.innerHTML=`<b>${esc(entry.slot)}・計算処理履歴</b><span>組み合わせ ${Number(entry.total||0).toLocaleString()}件 / 確定撃破 ${Number(entry.passed||0).toLocaleString()}件</span><span>${esc(times||'Worker終了時間なし')}</span>`}else{let counts=entry.coverage.map((count,slot)=>`${slot+1}枠 ${count}体`).join(' / ');row.innerHTML=`<b>${esc(entry.phase)}</b><span>${esc(counts)}</span><span>確定撃破デッキ ${entry.total.toLocaleString()}件 / 新規 ${entry.newCount.toLocaleString()}件</span>`}box.append(row)}}
function coopProposalRecordHistory(coverage,phase,total,newCount){let entry={coverage:Array.from({length:COOP_SLOTS},(_,slot)=>Number(coverage?.[slot])||0),phase:String(phase||'候補探索'),total:Number(total)||0,newCount:Number(newCount)||0};coopProposalScaleHistory.push(entry);coopProposalRenderScaleHistory()}
function coopProposalRecordWorkerHistory(slot,total,passed,times){coopProposalScaleHistory.push({type:'worker',slot,total:Number(total)||0,passed:Number(passed)||0,times:(times||[]).map(Number)});coopProposalRenderScaleHistory()}
function coopProposalResultSection(){return $('coopProposalResults')}
function coopProposalEnsureCalculationDialog(){let dialog=document.getElementById('coopProposalCalculationDialog');if(dialog)return dialog;dialog=document.createElement('div');dialog.id='coopProposalCalculationDialog';dialog.className='coop-stage-dialog';dialog.hidden=true;dialog.innerHTML='<div class="coop-stage-dialog-panel coop-calculation-dialog-panel" role="dialog" aria-modal="true" aria-labelledby="coopCalculationDialogTitle"><h2 id="coopCalculationDialogTitle">計算中</h2><div id="coopCalculationDialogBody" class="coop-calculation-dialog-body"></div><div class="coop-calculation-dialog-actions"><button id="coopCalculationStop" class="danger" type="button">計算停止</button><button id="coopCalculationResume" type="button" hidden>再開</button><button id="coopCalculationReset" type="button" hidden>リセット</button><button id="coopCalculationClose" type="button" hidden>閉じる</button></div></div>';document.body.append(dialog);let stop=dialog.querySelector('#coopCalculationStop'),resume=dialog.querySelector('#coopCalculationResume'),reset=dialog.querySelector('#coopCalculationReset'),close=dialog.querySelector('#coopCalculationClose');stop.onclick=()=>{if(stop.disabled||coopProposalPaused)return;coopProposalPaused=true;stop.disabled=true;coopProposalShowCalculationDialog('stopped')};resume.onclick=()=>{if(!coopProposalPaused)return;coopProposalPaused=false;coopProposalShowCalculationDialog('running',{text:'停止位置から計算を再開しています'})};reset.onclick=()=>{coopProposalRunToken++;coopProposalCancelPendingDialogs();coopProposalCancelRequested=true;coopProposalPaused=false;coopTerminateProposalWorkerPool();coopProposalGraph=null;coopProposalGraphToken++;coopProposalUsageSummary=null;renderCoopProposalDecks([]);coopProposalAll=[];coopProposalDisplayed=[];coopProposalUsageSource=[];coopProposalLastProgressData={};coopOverallReset(false);coopProposalClockStartPerf=null;coopProposalScaleHistory=[];coopProposalRenderScaleHistory();let usage=$('coopProposalUsageResults');if(usage)usage.hidden=true;dialog.hidden=true;let button=$('coopPropose');if(button){button.disabled=false;button.textContent='デッキ提案';button.classList.remove('danger');button.setAttribute('aria-busy','false');delete button.dataset.running}let section=coopProposalResultSection();if(section)section.hidden=true};close.onclick=()=>{dialog.hidden=true;let section=coopProposalResultSection();if(section&&coopProposalAll.length)section.hidden=false};if(typeof bindOverlayBackdropClose==='function')bindOverlayBackdropClose(dialog,()=>{if(!close.hidden)close.click()});return dialog}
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

function coopProposalShowCalculationDialog(phase,data={}){let dialog=coopProposalEnsureCalculationDialog(),title=dialog.querySelector('#coopCalculationDialogTitle'),body=dialog.querySelector('#coopCalculationDialogBody'),stop=dialog.querySelector('#coopCalculationStop'),resume=dialog.querySelector('#coopCalculationResume'),reset=dialog.querySelector('#coopCalculationReset'),close=dialog.querySelector('#coopCalculationClose');dialog.hidden=false;stop.hidden=phase!=='running';resume.hidden=phase!=='stopped';reset.hidden=phase!=='stopped';close.hidden=phase!=='complete';stop.disabled=false;if(phase==='running'){coopProposalLastProgressData={...coopProposalLastProgressData,...data};data=coopProposalLastProgressData;title.textContent='計算中';body.innerHTML=coopProposalDialogProgressHtml(data.text,data.current,data.total,data.passed,data.workers)}else if(phase==='stopped'){title.textContent='計算を停止しました';body.innerHTML=coopProposalDialogProgressHtml(coopProposalLastProgressData.text,coopProposalLastProgressData.current,coopProposalLastProgressData.total,coopProposalLastProgressData.passed,coopProposalLastProgressData.workers)+'<p>停止位置を保持しています。再開すると同じ位置から続行します。リセットすると計算を破棄します。</p>'}else{title.textContent='計算完了';coopOverallProgress.percent=100;body.innerHTML=`<div><b>全体進捗</b><br>100.0%</div><div><b>確定撃破数</b><br>${Number(data.confirmed||0).toLocaleString()}件</div><div><b>提案デッキ数</b><br>${Number(data.proposals||0).toLocaleString()}件</div><div><b>${esc(coopProposalElapsedText())}</b></div>${coopProposalNote?`<p>${esc(coopProposalNote)}</p>`:''}`}return dialog}
async function coopWaitIfProposalPaused(){const token=coopProposalRunToken;while(coopProposalPaused&&!coopProposalCancelRequested&&token===coopProposalRunToken)await new Promise(resolve=>setTimeout(resolve,40));if(token!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('Calculation stopped')}
async function coopHandleProposalClick(event){event?.preventDefault();let button=$('coopPropose');if(!button||button.dataset.running==='1')return;const runToken=++coopProposalRunToken;coopProposalCancelPendingDialogs();coopTerminateProposalWorkerPool();button.dataset.running='1';coopProposalCancelRequested=false;coopProposalPaused=false;coopProposalMillionWarningAccepted=false;coopOverallReset();coopProposalLastProgressData={};coopProposalClockStartPerf=null;coopShowProposalStartNative();let completed=false;try{await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));if(runToken!==coopProposalRunToken)return;let proposalMode=await coopShowProposalIntro();if(!proposalMode||runToken!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('計算を停止しました');let requiredDrops=null,selectedPool=null,normalYuruOnly=false;if(proposalMode==='exhaustive'){let exhaustiveChoice=await coopShowExhaustiveModeChoice();if(!exhaustiveChoice||runToken!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('計算を停止しました');normalYuruOnly=exhaustiveChoice==='normalYuru'}else if(proposalMode==='full'){if(!coopCanUseFullSearch())throw new Error('全探索モードはPC画面でのみ利用できます');let fullChoice=await coopShowFullModeChoice();if(!fullChoice||runToken!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('計算を停止しました');if(fullChoice==='drops'){requiredDrops=await coopShowRequiredDropsPicker();if(!requiredDrops||runToken!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('計算を停止しました')}selectedPool=await coopSelectFullSearchPool(requiredDrops);if(!selectedPool||runToken!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('計算を停止しました')}let count=await proposeCoopDecks(proposalMode,requiredDrops,selectedPool,{normalYuruOnly});if(runToken!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('計算を停止しました');completed=true;coopProposalShowCalculationDialog('complete',{confirmed:coopProposalTotal(),proposals:coopProposalTotal()})}catch(error){if(runToken!==coopProposalRunToken)return;console.error(error);let stopped=coopProposalCancelRequested||String(error?.message||error).includes('停止');if(stopped){if(!document.getElementById('coopProposalCalculationDialog')?.hidden){}else coopProposalShowCalculationDialog('stopped')}else{let dialog=coopProposalEnsureCalculationDialog();dialog.hidden=false;dialog.querySelector('#coopCalculationDialogTitle').textContent='提案エラー';dialog.querySelector('#coopCalculationDialogBody').textContent=String(error?.message||error);dialog.querySelector('#coopCalculationStop').hidden=true;dialog.querySelector('#coopCalculationResume').hidden=true;dialog.querySelector('#coopCalculationReset').hidden=false}}finally{if(runToken!==coopProposalRunToken)return;button.disabled=false;button.textContent='デッキ提案';button.classList.remove('danger');button.setAttribute('aria-busy','false');delete button.dataset.running;if(completed)coopProposalCancelRequested=false}}
function coopProposalWorkloadFactor(targetDecks=coopProposalTargetDecks){let count=Math.max(3,Math.min(5,Number(targetDecks)||4));return count===3?1/3:count===5?100/33:1}
function coopProposalWarningThreshold(targetDecks=coopProposalTargetDecks){let count=Math.max(3,Math.min(5,Number(targetDecks)||4));return count===3?3000000:count===5?330000:1000000}
function coopProposalCancelPendingDialogs(){let intro=document.getElementById('coopProposalIntro'),warning=document.getElementById('coopMillionWarning'),exhaustiveChoice=document.getElementById('coopExhaustiveModeChoice'),fullChoice=document.getElementById('coopFullModeChoice'),drops=document.getElementById('coopRequiredDropsDialog');if(intro)intro.hidden=true;if(warning)warning.hidden=true;if(exhaustiveChoice)exhaustiveChoice.hidden=true;if(fullChoice)fullChoice.hidden=true;if(drops)drops.hidden=true;let introResolve=coopProposalPendingIntroResolve,warningResolve=coopProposalPendingWarningResolve,exhaustiveResolve=coopProposalPendingExhaustiveChoiceResolve,fullResolve=coopProposalPendingFullChoiceResolve,dropsResolve=coopProposalPendingDropsResolve;coopProposalPendingIntroResolve=null;coopProposalPendingWarningResolve=null;coopProposalPendingExhaustiveChoiceResolve=null;coopProposalPendingFullChoiceResolve=null;coopProposalPendingDropsResolve=null;if(introResolve)introResolve(null);if(warningResolve)warningResolve(false);if(exhaustiveResolve)exhaustiveResolve(null);if(fullResolve)fullResolve(null);if(dropsResolve)dropsResolve(null)}
function coopProposalConfirmMillion(total,name){let targetDecks=Math.max(3,Math.min(5,Number(coopProposalTargetDecks)||4)),threshold=coopProposalWarningThreshold(targetDecks),factor=coopProposalWorkloadFactor(targetDecks),estimatedWork=Math.round(Number(total)*factor);if(Number(total)<=threshold||coopProposalMillionWarningAccepted)return Promise.resolve(true);let dialog=$('coopMillionWarning');if(!dialog){dialog=document.createElement('div');dialog.id='coopMillionWarning';dialog.className='coop-stage-dialog';dialog.hidden=true;dialog.innerHTML='<div class="coop-stage-dialog-panel" role="dialog" aria-modal="true"><h2 id="coopMillionWarningTitle">計算量が警告基準を超えました</h2><p id="coopMillionWarningText"></p><p>空いている枠を固定するか、攻略デッキ数を減らすと計算量を減らせます。</p><div class="coop-proposal-intro-actions"><button id="coopMillionContinue">計算を続行</button><button id="coopMillionStop" class="danger">計算を停止</button></div></div>';document.body.append(dialog)}let title=$('coopMillionWarningTitle'),text=$('coopMillionWarningText');if(title)title.textContent=`${targetDecks}デッキ時の計算量が警告基準を超えました`;if(text)text.textContent=`${name}: ${Number(total).toLocaleString()}組 / 4デッキ基準の推定計算量: ${estimatedWork.toLocaleString()}相当 / 警告基準: ${threshold.toLocaleString()}組`;dialog.hidden=false;return new Promise(resolve=>{coopProposalPendingWarningResolve=resolve;$('coopMillionContinue').onclick=()=>{if(coopProposalPendingWarningResolve!==resolve)return;coopProposalPendingWarningResolve=null;dialog.hidden=true;coopProposalMillionWarningAccepted=true;resolve(true)};$('coopMillionStop').onclick=()=>{if(coopProposalPendingWarningResolve!==resolve)return;coopProposalPendingWarningResolve=null;dialog.hidden=true;coopProposalCancelRequested=true;resolve(false)}})}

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
function coopSelectedTargetDecks(){return Math.max(3,Math.min(COOP_MAX_ROWS,Number($('coopProposalDeckCount')?.value)||coopProposalTargetDecks||4))}
function coopShowFullModeChoice(){
 let dialog=document.getElementById('coopFullModeChoice'),targetDecks=coopSelectedTargetDecks();
 if(!dialog){
  dialog=document.createElement('div');dialog.id='coopFullModeChoice';dialog.className='coop-stage-dialog';dialog.hidden=true;
  dialog.innerHTML=`<div class="coop-stage-dialog-panel coop-proposal-intro-panel" role="dialog" aria-modal="true" aria-labelledby="coopFullModeChoiceTitle"><h2 id="coopFullModeChoiceTitle">全探索モード（${targetDecks}デッキ）</h2><p>入力済みの枠をそのまま固定して探索するか、必ず入れたいドロップキャラを選んで自由配置（枠は固定・デッキ位置自由）で探索するかを選びます。</p><div class="coop-proposal-intro-actions"><button id="coopFullChoiceFixed" type="button">入力済み固定で開始</button><button id="coopFullChoiceDrops" type="button">ドロップキャラを指定して開始</button></div></div>`;
  document.body.append(dialog);
  if(typeof bindOverlayBackdropClose==='function')bindOverlayBackdropClose(dialog,()=>{let r=coopProposalPendingFullChoiceResolve;if(!r)return;coopProposalPendingFullChoiceResolve=null;dialog.hidden=true;let calc=document.getElementById('coopProposalCalculationDialog');if(calc)calc.hidden=true;r(null)});
 }
 let title=dialog.querySelector('#coopFullModeChoiceTitle');if(title)title.textContent=`全探索モード（${targetDecks}デッキ）`;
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
 let dialog=document.getElementById('coopRequiredDropsDialog'),targetDecks=coopSelectedTargetDecks();
 if(!dialog){
  dialog=document.createElement('div');dialog.id='coopRequiredDropsDialog';dialog.className='coop-stage-dialog';dialog.hidden=true;
  dialog.innerHTML=`<div class="coop-stage-dialog-panel coop-drops-picker-panel" role="dialog" aria-modal="true" aria-labelledby="coopRequiredDropsTitle"><h2 id="coopRequiredDropsTitle">必ず入れたいドロップキャラを選択</h2><p id="coopRequiredDropsDesc">各層（枠）ごとに入れたいドロップキャラを選びます。選んだキャラは同じ枠番号の空いているデッキ（デッキ1〜${targetDecks}）へ自由に配置されます。</p><div id="coopRequiredDropsBody" class="coop-drops-picker-body"></div><div class="coop-proposal-intro-actions"><button id="coopRequiredDropsCancel" type="button" class="danger">中止</button><button id="coopRequiredDropsStart" type="button">この条件で計算開始</button></div></div>`;
  document.body.append(dialog);
  if(typeof bindOverlayBackdropClose==='function')bindOverlayBackdropClose(dialog,()=>{let r=coopProposalPendingDropsResolve;if(!r)return;coopProposalPendingDropsResolve=null;dialog.hidden=true;let calc=document.getElementById('coopProposalCalculationDialog');if(calc)calc.hidden=true;r(null)});
 }
 let desc=dialog.querySelector('#coopRequiredDropsDesc');if(desc)desc.textContent=`各層（枠）ごとに入れたいドロップキャラを選びます。選んだキャラは同じ枠番号の空いているデッキ（デッキ1〜${targetDecks}）へ自由に配置されます。`;
 let body=dialog.querySelector('#coopRequiredDropsBody');
 let selected=Array.from({length:COOP_SLOTS},()=>[]);
 function renderBody(){
  body.innerHTML='';
  let anyEnemy=false;
  for(let slot=0;slot<COOP_SLOTS;slot++){
   let emptyCount=Array.from({length:targetDecks},(_,r)=>r).filter(r=>!coopDecks[r]?.[slot]).length;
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
function coopShowProposalIntro(){let dialog=document.getElementById('coopProposalIntro');if(!dialog){dialog=document.createElement('div');dialog.id='coopProposalIntro';dialog.className='coop-stage-dialog';dialog.hidden=true;dialog.innerHTML='<div class="coop-stage-dialog-panel coop-proposal-intro-panel" role="dialog" aria-modal="true" aria-labelledby="coopProposalIntroTitle"><h2 id="coopProposalIntroTitle">デッキ提案</h2><p id="coopProposalIntroDesc"></p><div class="coop-proposal-intro-actions"><button id="coopProposalIntroExhaustive" type="button">計算開始</button><button id="coopProposalIntroFull" type="button">全探索モード</button></div></div>';document.body.append(dialog);if(typeof bindOverlayBackdropClose==='function')bindOverlayBackdropClose(dialog,()=>{let r=coopProposalPendingIntroResolve;if(!r)return;coopProposalPendingIntroResolve=null;dialog.hidden=true;let calc=document.getElementById('coopProposalCalculationDialog');if(calc)calc.hidden=true;r(null)})}let canFull=coopCanUseFullSearch(),desc=dialog.querySelector('#coopProposalIntroDesc'),fullBtn=dialog.querySelector('#coopProposalIntroFull');if(fullBtn)fullBtn.hidden=!canFull;if(desc)desc.textContent=canFull?'現在入力されているキャラは固定したまま、入力されていない空白の枠を探索します。「全探索モード」は攻略デッキ数に応じて、選択したキャラのみを使って各デッキ独立に探索します。':'現在入力されているキャラは固定したまま、入力されていない空白の枠を探索します。';dialog.hidden=false;let exhaustive=dialog.querySelector('#coopProposalIntroExhaustive');exhaustive.focus();return new Promise(resolve=>{coopProposalPendingIntroResolve=resolve;exhaustive.onclick=()=>{if(coopProposalPendingIntroResolve!==resolve)return;coopProposalPendingIntroResolve=null;dialog.hidden=true;exhaustive.onclick=null;resolve('exhaustive')};fullBtn.onclick=()=>{if(coopProposalPendingIntroResolve!==resolve||!coopCanUseFullSearch())return;coopProposalPendingIntroResolve=null;dialog.hidden=true;resolve('full')}})}
function coopBindProposalButton(){let button=document.getElementById('coopPropose');if(!button||button.dataset.proposalBound==='1')return false;button.dataset.proposalBound='1';button.addEventListener('click',coopHandleProposalClick);CharaAssets.only($('coopAssetsOnly'),()=>coopAssetsOnly,coopSetAssetsOnly);return true}
function coopIsNormalYuru(c){return String(c?.largeCategory??'').trim()==='通常ゆる'}
function coopProposalIsLegendary(c){return [c?.details?.rare,c?.rare,c?.details?.middleCategory,c?.middleCategory].some(value=>String(value??'').trim()==='伝')}
function coopProposalHasDuplicateInCompletedDeck(candidate,totalDecks=coopProposalTargetDecks){
  for(let row=0;row<totalDecks;row++){
    let completed=coopProposalDeck(candidate,row),ids=completed.map(coopCharacterKey).filter(Boolean);
    if(new Set(ids).size!==ids.length||completed.filter(coopProposalIsLegendary).length>1)return true;
  }
  return false
}
function coopProposalDeck(candidate,row,sourceDecks=coopDecks,detailMode=coopDetailMode){let entered=sourceDecks[row]||Array(COOP_SLOTS).fill(null),deck=entered.map((c,slot)=>c||candidate[slot]||null);if(!detailMode){if(coopProposalEnemySecondFixed&&!deck[1])deck[1]=coopEnemies[3].character;if(row===1&&!deck[4])deck[4]=coopEnemies[12].character;if(row===2&&!deck[4])deck[4]=coopEnemies[14].character}return deck}
function coopProposalDeckIds(deck){return deck.map(coopCharacterKey)}
function coopProposalItemDeck(item){if(Array.isArray(item?.deck)&&item.deck.length)return item.deck.map(c=>typeof c==='object'?c:coopFindCharacter(c));if(Array.isArray(item?.ids)&&item.ids.length)return item.ids.map(coopFindCharacter);if(Array.isArray(item)&&item.length)return item.map(c=>typeof c==='object'?c:coopFindCharacter(c));return[]}
function coopProposalCard(item,index,showFixedSlots=false){
 let isFull=Array.isArray(item?.fullDecks)&&item.fullDecks.length>0;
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
    }else{let empty=document.createElement('span');empty.title=c?.name||`${slot+1}枠目は使いません(自由)`;cell.append(empty)}
    images.append(cell);
   }
   rowEl.append(tag,images);rowsWrap.append(rowEl);
  });
  card.append(rowsWrap);
  return card;
 }
 let deck=coopProposalItemDeck(item),card=document.createElement('article'),images=document.createElement('div'),provisional=item?.provisionalSlots||[];card.className='coop-proposal-card';images.className='coop-proposal-images';card.innerHTML=`<b>${index+1}</b>`;let copy=document.createElement('button');copy.type='button';copy.className='mini-reset coop-proposal-copy';copy.textContent='手動デッキへ追加';copy.onclick=()=>coopAddProposalToManual(deck);card.append(copy);for(let slot=0;slot<5;slot++){let fixed=!showFixedSlots&&!coopViewNeed(slot),c=deck[slot],isProvisional=!!provisional[slot],cell=document.createElement('div');cell.className='coop-proposal-image-cell';if(c&&!fixed)cell.dataset.excludeKey=coopCharacterKey(c);if(fixed){let blank=document.createElement('span');blank.style.visibility='hidden';blank.setAttribute('aria-hidden','true');cell.append(blank);images.append(cell);continue}if(isProvisional)cell.classList.add('is-provisional');if(c?.imageUrl){let img=createCharIcon(c,{lazy:true,title:isProvisional?`仮候補: ${c.name||''}`:c.name||''});img.tabIndex=0;img.setAttribute('role','button');img.onclick=()=>coopOpenProposalDetail(deck,slot);img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();coopOpenProposalDetail(deck,slot)}};cell.append(img)}else{let empty=document.createElement('span');empty.title=c?.name||`${slot+1}枠目は使いません(自由)`;cell.append(empty)}if(isProvisional){let mark=document.createElement('small');mark.textContent='仮';cell.append(mark)}images.append(cell)}card.append(images);return card
}
function coopAddFullProposalToManual(fullDecks){
 let filledSlots=0,targetRows=Math.min(COOP_MAX_ROWS,fullDecks.length);
 for(let row=0;row<targetRows;row++){
  let deck=(fullDecks[row]||[]).map(id=>typeof id==='object'?id:coopFindCharacter(id));
  let current=coopDecks[row]||Array(COOP_SLOTS).fill(null),used=new Set(current.map(coopCharacterKey).filter(Boolean));
  for(let slot=0;slot<COOP_SLOTS;slot++){
   if(current[slot]||!deck[slot])continue;
   let key=coopCharacterKey(deck[slot]);if(!key||used.has(key))continue;
   current[slot]=deck[slot];
   coopDeckPowers[row][slot]=coopProposalPower(deck[slot]);
   used.add(key);filledSlots++;
  }
  coopDecks[row]=current;
 }
 let result=$('coopDamageResult');
 if(!filledSlots){if(result)result.textContent=`デッキ1〜${targetRows}に空き枠がありません`;return}
 coopVisibleRows=Math.max(coopVisibleRows,targetRows);syncCoopVisibleRows();renderCoopDecks();saveCoopState();calculateCoop();
}
function coopAddProposalToManual(deck){let normalized=coopNormalizeDeckRow(deck);if(!normalized.some(Boolean))return;let targetRows=Math.max(3,Math.min(COOP_MAX_ROWS,Number($('coopProposalDeckCount')?.value)||coopProposalTargetDecks||4)),filledRows=[],filledSlots=0;for(let row=0;row<targetRows;row++){let current=coopDecks[row]||Array(COOP_SLOTS).fill(null),used=new Set(current.map(coopCharacterKey).filter(Boolean)),changed=false;for(let slot=0;slot<COOP_SLOTS;slot++){if(current[slot]||!normalized[slot])continue;let key=coopCharacterKey(normalized[slot]);if(!key||used.has(key))continue;current[slot]=normalized[slot];coopDeckPowers[row][slot]=coopProposalPower(normalized[slot]);used.add(key);changed=true;filledSlots++}coopDecks[row]=current;if(changed)filledRows.push(row+1)}let result=$('coopDamageResult');if(!filledSlots){if(result)result.textContent=`攻略デッキ数${targetRows}件の範囲に空き枠がありません`;return}coopVisibleRows=Math.max(coopVisibleRows,targetRows);syncCoopVisibleRows();renderCoopDecks();saveCoopState();calculateCoop()}
function coopOpenProposalDetail(deck,slot){let order=(deck||[]).map(c=>c?chars.findIndex(x=>coopCharacterKey(x)===coopCharacterKey(c)):-1).filter(i=>i>=0),c=deck?.[slot],index=c?chars.findIndex(x=>coopCharacterKey(x)===coopCharacterKey(c)):-1;if(index>=0&&order.length)openDetail(index,false,order)}
function toggleCoopProposals(){let body=$('coopProposalBody'),button=$('coopProposalToggle');if(!body||!button)return;let open=body.hidden;body.hidden=!open;button.setAttribute('aria-expanded',String(open));let arrow=button.querySelector('.coop-proposal-arrow');if(arrow)arrow.textContent=open?'▼':'▶'}
function toggleCoopProposalUsage(){let body=$('coopProposalUsageBody'),button=$('coopProposalUsageToggle');if(!body||!button)return;let open=body.hidden;body.hidden=!open;button.setAttribute('aria-expanded',String(open));let arrow=button.querySelector('.coop-proposal-usage-arrow');if(arrow)arrow.textContent=open?'▼':'▶'}
function coopRenderProposalUsage(items,preserveSource=false){let section=$('coopProposalUsageResults'),body=$('coopProposalUsageBody'),container=$('coopProposalUsage'),countLabel=$('coopProposalUsageCount'),toggle=$('coopProposalUsageToggle');if(!section||!container)return;if(!preserveSource)coopProposalUsageSource=(items||[]).slice();let source=preserveSource?coopProposalUsageSource:(items||[]),d=coopProposalUsageSummary||coopProposalUsageData(source),finalItems=d.finalItems,counts=d.counts;if(!finalItems.length){section.hidden=true;container.innerHTML='';return}section.hidden=coopViewHidden.usage;if(body)body.hidden=true;if(toggle){toggle.setAttribute('aria-expanded','false');let arrow=toggle.querySelector('.coop-proposal-usage-arrow');if(arrow)arrow.textContent='▶'}if(countLabel)countLabel.textContent=`確定撃破${finalItems.length.toLocaleString()}デッキ集計`;container.innerHTML='';for(let slot=0;slot<COOP_SLOTS;slot++){if(!coopViewNeed(slot))continue;let details=document.createElement('details');details.className='coop-usage-slot';details.open=false;let all=[...counts[slot].values()].sort((a,b)=>b.count-a.count||coopCharacterCost(b.character)-coopCharacterCost(a.character)||Number(a.character?.details?.id??a.character?.id)-Number(b.character?.details?.id??b.character?.id));coopProposalUsageLimits[slot]=Math.min(coopProposalUsageLimits[slot],Math.max(10,all.length));let summary=document.createElement('summary');summary.className='coop-usage-slot-summary';summary.innerHTML=`<strong>${slot+1}枠目・使用率上位${Math.min(coopProposalUsageLimits[slot],all.length)} / 全${all.length}キャラ</strong><span class="coop-usage-slot-arrow">${details.open?'▼':'▶'}</span>`;details.ontoggle=()=>{let arrow=details.querySelector('.coop-usage-slot-arrow');if(arrow)arrow.textContent=details.open?'▼':'▶'};details.append(summary);let content=document.createElement('div');content.className='coop-usage-slot-content';let toolbar=document.createElement('div');toolbar.className='coop-usage-slot-toolbar';let label=document.createElement('label');label.className='coop-count-control coop-usage-limit';label.innerHTML='<span>表示件数</span><select></select>';let sel=label.querySelector('select');if(all.length)coopProposalUsageLimits[slot]=coopFillDisplayLimitSelect(sel,10,all.length,coopProposalUsageLimits[slot]);sel.onchange=e=>{let usageWasOpen=body?!body.hidden:false,openSlots=[...container.querySelectorAll('.coop-usage-slot')].map(x=>x.open);coopProposalUsageLimits[slot]=Number(e.target.value)||10;coopRenderProposalUsage(coopProposalUsageSource,true);if(body&&usageWasOpen){body.hidden=false;if(toggle){toggle.setAttribute('aria-expanded','true');let arrow=toggle.querySelector('.coop-proposal-usage-arrow');if(arrow)arrow.textContent='▼'}}container.querySelectorAll('.coop-usage-slot').forEach((x,i)=>{x.open=!!openSlots[i];let arrow=x.querySelector('.coop-usage-slot-arrow');if(arrow)arrow.textContent=x.open?'▼':'▶'})};toolbar.append(label);content.append(toolbar);let rows=all.slice(0,coopProposalUsageLimits[slot]),grid=document.createElement('div');grid.className='coop-usage-grid';rows.forEach((row,index)=>{let cell=document.createElement('article');cell.className='coop-usage-character';cell.innerHTML=`<span class="coop-usage-rank">${index+1}</span>${row.character?.imageUrl?charIconHTML(row.character,{lazy:true,decorative:true}):''}<div><b>${esc(row.character?.name||'不明')}</b><span>${row.count.toLocaleString()}回 / ${(row.count/finalItems.length*100).toFixed(2)}%</span></div>`;grid.append(cell)});content.append(grid);details.append(content);container.append(details)}}
function coopProposalUsageData(items){let finalItems=(items||[]).filter(item=>!item?.provisionalSlots?.some(Boolean)),counts=Array.from({length:COOP_SLOTS},()=>new Map());for(let item of finalItems){let decks=Array.isArray(item?.fullDecks)&&item.fullDecks.length?item.fullDecks.map(ids=>ids.map(id=>typeof id==='object'?id:coopFindCharacter(id))):[coopProposalItemDeck(item)];for(let deck of decks)for(let slot=0;slot<COOP_SLOTS;slot++){let c=deck[slot],id=coopCharacterKey(c);if(!c||!id)continue;let e=counts[slot].get(id)||{character:c,count:0};e.count++;counts[slot].set(id,e)}}return{finalItems,counts}}
function coopCharacterCost(c){return Number(c?.details?.cost??c?.cost??0)||0}
function coopProposalDeckCost(item){if(Array.isArray(item?.fullDecks)&&item.fullDecks.length)return item.fullDecks.reduce((sum,ids)=>sum+ids.reduce((s,id)=>s+coopCharacterCost(typeof id==='object'?id:coopFindCharacter(id)),0),0);return coopProposalItemDeck(item).reduce((sum,c)=>sum+coopCharacterCost(c),0)}
function coopProposalItemAllKey(item){if(Array.isArray(item?.fullDecks)&&item.fullDecks.length)return item.fullDecks.map(ids=>coopProposalDeckKey(ids)).join('/');return coopProposalDeckKey(item?.ids||coopProposalDeckIds(coopProposalItemDeck(item)))}
function coopProposalSortByUsage(items){let a=(items||[]).slice(),d=coopProposalUsageSummary||coopProposalUsageData(a),n=Math.max(1,d.finalItems.length*(a[0]?.fullDecks?.length||1));for(let item of a){let decks=Array.isArray(item?.fullDecks)&&item.fullDecks.length?item.fullDecks.map(ids=>ids.map(id=>typeof id==='object'?id:coopFindCharacter(id))):[coopProposalItemDeck(item)];item.usageScore=decks.reduce((acc,deck)=>acc+deck.reduce((sum,c,slot)=>sum+(d.counts[slot].get(coopCharacterKey(c))?.count||0)/n,0),0);item.costScore=coopProposalDeckCost(item)}return a.sort((x,y)=>Number(y.usageScore||0)-Number(x.usageScore||0)||Number(y.costScore||0)-Number(x.costScore||0)||coopProposalItemAllKey(x).localeCompare(coopProposalItemAllKey(y),'ja',{numeric:true}))}
function coopDisplayLimitValues(start,maximum){let max=Math.max(0,Math.floor(Number(maximum)||0)),values=[];if(!max)return values;for(let value=start;value<max;value*=10)values.push(value);if(!values.includes(max))values.push(max);return values}
function coopSyncStyledSelect(select){uiStyledSelect(select)}function coopEnhanceSelects(root=document){if(root.matches?.('select'))coopSyncStyledSelect(root);root.querySelectorAll?.('select').forEach(coopSyncStyledSelect)}function coopObserveSelects(){let page=$('page-coop');if(!page||page.dataset.selectObserver==='1')return;page.dataset.selectObserver='1';coopEnhanceSelects(page);new MutationObserver(list=>list.forEach(m=>m.addedNodes.forEach(node=>{if(node.nodeType===1)coopEnhanceSelects(node)}))).observe(page,{subtree:true,childList:true})}function coopFillDisplayLimitSelect(select,start,maximum,current){let values=coopDisplayLimitValues(start,maximum);select.innerHTML=values.map(value=>`<option value="${value}">${value.toLocaleString()}${value===maximum&&!Number.isInteger(Math.log10(Math.max(1,value)))?'（上限）':''}</option>`).join('');let selected=values.includes(Number(current))?Number(current):values.find(value=>value>=Number(current))??values[values.length-1];select.value=String(selected);coopSyncStyledSelect(select);return selected}
function coopProposalNonOverlappingDecks(items){
  let source=items||[],usage=(coopProposalUsageSummary||coopProposalUsageData(source)).counts,topIds=usage.map(map=>new Set([...map.entries()].sort((a,b)=>b[1].count-a[1].count||coopCharacterCost(b[1].character)-coopCharacterCost(a[1].character)||Number(a[0])-Number(b[0])).slice(0,10).map(([id])=>String(id)))),candidates=[];
  for(let [index,item] of source.entries()){
    let ids=(item?.ids||coopProposalDeckIds(coopProposalItemDeck(item))).map(String);
    if(ids.length!==COOP_SLOTS||!ids.some(Boolean)||ids.some((id,slot)=>coopViewNeed(slot)&&id&&!topIds[slot].has(id)))continue;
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
let coopViewSnapshot=null,coopViewHidden={decks:false,usage:false},coopViewWrite=Promise.resolve(),coopViewToken=0,coopProposalGraph=null,coopProposalGraphToken=0;
const coopViewNeed=slot=>coopViewSnapshot?coopViewSnapshot[slot]:coopProposalSlotNeedsCandidate(slot);
function coopIsExcluded(c){return coopExcluded.has(coopCharacterKey(c))}
function coopSaveExcluded(){try{localStorage.setItem(COOP_EXCLUDED_KEY,JSON.stringify([...coopExcluded.keys()]))}catch{}}
function coopViewStore(mode,action){return new Promise((resolve,reject)=>{let open=indexedDB.open('eigoCoopProposalView',1);open.onupgradeneeded=()=>open.result.createObjectStore('view');open.onerror=()=>reject(open.error);open.onsuccess=()=>{let db=open.result,tx=db.transaction('view',mode),request=action(tx.objectStore('view'));tx.oncomplete=()=>{db.close();resolve(request.result)};tx.onerror=tx.onabort=()=>{db.close();reject(tx.error)}}})}
function coopViewQueue(action){coopViewWrite=coopViewWrite.then(()=>coopViewStore('readwrite',action)).catch(e=>console.error(e));return coopViewWrite}
// 計算を始めるとき・全リセットで、前の結果を捨てる
function coopViewDiscard(){coopViewToken++;coopProposalGraph=null;coopProposalGraphToken++;coopViewSnapshot=null;coopProposalNote='';coopViewHidden={decks:false,usage:false};coopViewQueue(store=>store.delete('current'))}
function coopViewSave(items,needs){coopViewToken++;coopViewSnapshot=needs.slice();let record={targetDecks:coopProposalTargetDecks,needs:needs.slice(),items:coopHistorySerializeProposals(items),usage:coopHistorySerializeUsage(),hidden:{...coopViewHidden},note:coopProposalNote};return coopViewQueue(store=>store.put(record,'current'))}
function coopViewItems(saved){return saved.map(item=>({...item,ids:item.ids.map(String),deck:item.ids.map(id=>coopFindCharacter(id)||null)}))}
function coopViewUsage(summary){return summary?.total>0?{finalItems:{length:summary.total},counts:Array.from({length:COOP_SLOTS},(_,slot)=>new Map((summary.slots[slot]||[]).map(v=>[String(v.id),{character:coopFindCharacter(v.id),count:v.count}]).filter(([,v])=>v.character)))}:null}
async function coopViewRestore(){for(let i=0;i<300&&!chars.length;i++)await new Promise(r=>setTimeout(r,100));if(!chars.length)return;try{for(let key of JSON.parse(localStorage.getItem(COOP_EXCLUDED_KEY)||'[]')){let c=coopFindCharacter(key);if(c)coopExcluded.set(String(key),c)}}catch{}coopRenderExcluded();let token=coopViewToken,record=await coopViewStore('readonly',store=>store.get('current')).catch(()=>null);if(!record||token!==coopViewToken||coopProposalAll.length)return;coopViewSnapshot=record.needs;coopViewHidden={...record.hidden};coopProposalNote=record.items.length?'':record.note||'';coopProposalTargetDecks=record.targetDecks;coopProposalUsageSummary=coopViewUsage(record.usage);renderCoopProposalDecks(coopViewItems(record.items))}
function coopViewApplyHidden(){if(coopViewHidden.decks&&$('coopProposalResults'))$('coopProposalResults').hidden=true;if(coopViewHidden.usage&&$('coopProposalUsageResults'))$('coopProposalUsageResults').hidden=true}
function coopViewClose(part){coopViewHidden[part]=true;coopViewApplyHidden();let hidden={...coopViewHidden};coopViewQueue(store=>{let get=store.get('current');get.onsuccess=()=>{if(!get.result)return;if(hidden.decks&&hidden.usage)store.delete('current');else store.put({...get.result,hidden},'current')};return get})}
function coopViewAddCloseButtons(){for(let[id,part]of[['coopProposalToggle','decks'],['coopProposalUsageToggle','usage']]){let toggle=$(id);if(!toggle)continue;let head=document.createElement('div'),button=document.createElement('button');head.className='coop-result-head';button.type='button';button.className='mini-reset coop-result-close';button.textContent='表示を消す';button.onclick=()=>coopViewClose(part);toggle.before(head);head.append(toggle,button)}}
function coopNotExcluded(item){if(!coopExcluded.size)return true;if(Array.isArray(item?.fullDecks)&&item.fullDecks.length)return !item.fullDecks.some(ids=>ids.some(id=>coopExcluded.has(String(id))));return!(item?.ids||coopProposalDeckIds(coopProposalItemDeck(item))).some((id,slot)=>coopViewNeed(slot)&&coopExcluded.has(String(id)))}
function coopMakeUsageSummary(total,counts,owners){
 return{finalItems:{length:total},counts:counts.map(list=>{let map=new Map();list.forEach((count,card)=>{if(!count)return;let key=coopCharacterKey(owners[card]),entry=map.get(key);if(entry)entry.count+=count;else map.set(key,{character:owners[card],count})});return map})};
}
async function coopLoadFromGraph({showAll=coopProposalShowAllDecks,limit=coopProposalDisplayLimit,recount=false}={}){
 if(!coopProposalGraph)return;
 let graph=coopProposalGraph,token=++coopProposalGraphToken,excluded=coopExcluded.size?new Set(coopExcluded.keys()):null,count=$('coopProposalCount');
 if(count)count.textContent='集計・抽出中…';
 await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
 if(token!==coopProposalGraphToken||coopProposalGraph!==graph)return;
 try{
  if(recount){
   let c=await graph.countAll(excluded,null);
   if(token!==coopProposalGraphToken||coopProposalGraph!==graph)return;
   graph.filteredTotal=c.total;graph.filteredCounts=c.counts;
   coopProposalUsageSummary=coopMakeUsageSummary(c.total,c.counts,graph.owners);
  }
  if(!graph.filteredTotal){renderCoopProposalDecks([]);return}
  let items=showAll||graph.full?await graph.extractTop(Math.min(graph.filteredTotal,limit),excluded,graph.filteredCounts,null):await graph.extractDiverse(excluded,graph.filteredCounts,null);
  if(token!==coopProposalGraphToken||coopProposalGraph!==graph)return;
  renderCoopProposalDecks(items);
 }catch(error){
  if(token!==coopProposalGraphToken||coopProposalGraph!==graph)return;
  console.error(error);
  let msg='表示件数が多すぎてメモリ不足になりました。表示件数を減らしてください。';
  if(count)count.textContent=msg;
  if(typeof showToast==='function')showToast(msg);
 }
}
function coopRefreshProposals(){coopSaveExcluded();coopRenderExcluded();if(coopProposalGraph){coopLoadFromGraph({showAll:coopProposalShowAllDecks,limit:coopProposalDisplayLimit,recount:true});return}if(coopProposalAll.length)renderCoopProposalDecks(coopProposalAll)}
function coopRenderExcluded(){let section=$('coopProposalResults'),bar=$('coopExcluded');if(!section)return;if(!bar){bar=document.createElement('div');bar.id='coopExcluded';bar.className='coop-excluded coop-proposal-group';section.before(bar)}bar.replaceChildren();bar.hidden=!coopExcluded.size;if(bar.hidden)return;let label=document.createElement('span');label.textContent='除外中(次の提案でも使いません)';bar.append(label);for(let[key,c]of coopExcluded){let b=document.createElement('button');b.type='button';b.className='mini-reset coop-excluded-chip';b.setAttribute('aria-label',`${c.name||''}の除外を取り消す`);let x=document.createElement('b');x.textContent='×';b.append(createCharIcon(c,{decorative:true}),x);b.title=c.name||'';b.onclick=()=>{coopExcluded.delete(key);coopRefreshProposals()};bar.append(b)}let all=document.createElement('button');all.type='button';all.className='mini-reset';all.textContent='すべて戻す';all.onclick=()=>{coopExcluded.clear();coopRefreshProposals()};bar.append(all)}
// 確認せずに除外する。取り消しは「除外中」から
function coopExclude(key){let c=coopFindCharacter(key);if(!c||coopExcluded.has(String(key)))return;coopExcluded.set(String(key),c);coopRefreshProposals();if(typeof showToast==='function')showToast(`${c.name||'キャラ'}を除外しました(「除外中」から戻せます)`)}
// 提案デッキのキャラは、長押し(マウスは押したまま)か右クリックで除外。スクロール中やその直後に指を置いたときは反応しない
(()=>{let armed=null,timer=0,x=0,y=0,fired=false,touch=false,scrolledAt=-1e9;const cellOf=e=>e.target.closest?.('#coopProposalGrid [data-exclude-key]'),stop=()=>{clearTimeout(timer);armed=null},fire=key=>{stop();fired=true;coopExclude(key)};document.addEventListener('pointerdown',e=>{fired=false;stop();touch=e.pointerType==='touch';let cell=cellOf(e);if(!cell||e.button||!e.isPrimary&&touch||touch&&performance.now()-scrolledAt<350)return;x=e.clientX;y=e.clientY;armed=cell.dataset.excludeKey;timer=setTimeout(()=>{if(armed)fire(armed)},600)},true);document.addEventListener('pointermove',e=>{if(armed&&Math.hypot(e.clientX-x,e.clientY-y)>8)stop()},true);for(const type of['pointerup','pointercancel'])document.addEventListener(type,stop,true);document.addEventListener('scroll',()=>{scrolledAt=performance.now();stop()},true);document.addEventListener('click',e=>{if(fired){fired=false;e.preventDefault();e.stopPropagation()}},true);document.addEventListener('contextmenu',e=>{let cell=cellOf(e);if(!cell)return;e.preventDefault();if(!touch)fire(cell.dataset.excludeKey);else if(armed)fire(armed)})})();
// 一覧に持ちきれないときも、件数は全体の数を出す
function coopProposalTotal(){return Math.max(coopProposalAll.length,coopProposalUsageSummary?.finalItems.length||0)}
function coopProposalPoolTotal(pool){if(coopProposalGraph)return coopProposalGraph.filteredTotal.toLocaleString();let total=coopProposalTotal();return total>coopProposalAll.length?`${total.toLocaleString()}件のうち使用率の高い${pool.length.toLocaleString()}`:pool.length.toLocaleString()}
function renderCoopProposalDecks(items){coopProposalAll=coopProposalSortByUsage((items||[]).filter(item=>{if(Array.isArray(item?.fullDecks)&&item.fullDecks.length>0)return true;let deck=coopProposalItemDeck(item);return deck.length===COOP_SLOTS&&(!!coopViewSnapshot||!coopProposalHasDuplicateInCompletedDeck(deck))}));coopProposalDisplayed=[];let pool=coopProposalAll.filter(coopNotExcluded),displayItems=coopProposalShowAllDecks||pool[0]?.fullDecks?pool:coopProposalNonOverlappingDecks(pool),section=$('coopProposalResults'),grid=$('coopProposalGrid'),body=$('coopProposalBody'),toggle=$('coopProposalToggle'),token=++coopProposalRenderToken;if(!section||!grid)return;grid.innerHTML='';let hasGraphEmpty=!!(coopProposalGraph&&coopExcluded.size);section.hidden=!(coopProposalAll.length||hasGraphEmpty)||coopViewHidden.decks;if(body)body.hidden=!(coopProposalAll.length||hasGraphEmpty);if(toggle){toggle.setAttribute('aria-expanded',String(!!(coopProposalAll.length||hasGraphEmpty)));let arrow=toggle.querySelector('.coop-proposal-arrow');if(arrow)arrow.textContent=coopProposalAll.length||hasGraphEmpty?'▼':'▶'}let controls=body?.querySelector('.coop-proposal-controls');if(controls){let btn=$('coopProposalShowAll'),wrap=$('coopProposalDisplayControl'),select=$('coopProposalDisplayLimit');if(!btn){btn=document.createElement('button');btn.id='coopProposalShowAll';btn.type='button';btn.className='toggle-btn';controls.prepend(btn);btn.onclick=()=>{coopProposalShowAllDecks=!coopProposalShowAllDecks;if(coopProposalGraph){coopLoadFromGraph({showAll:coopProposalShowAllDecks,limit:coopProposalDisplayLimit,recount:false});return}renderCoopProposalDecks(coopProposalAll)}}btn.setAttribute('aria-pressed',String(coopProposalShowAllDecks));btn.innerHTML=`<span>全デッキ表示</span><b>${coopProposalShowAllDecks?'ON':'OFF'}</b>`;if(!wrap){wrap=document.createElement('label');wrap.id='coopProposalDisplayControl';wrap.className='coop-count-control';wrap.innerHTML='<span>表示件数</span><select id="coopProposalDisplayLimit"></select>';controls.insertBefore(wrap,$('coopRecordProposal')||null);select=wrap.querySelector('select');select.onchange=e=>{let nextLimit=Number(e.target.value)||10;coopProposalDisplayLimit=nextLimit;if(coopProposalGraph&&(coopProposalShowAllDecks||coopProposalGraph.full)&&nextLimit>coopProposalAll.length&&coopProposalAll.length<coopProposalGraph.filteredTotal){coopLoadFromGraph({showAll:true,limit:nextLimit,recount:false});return}renderCoopProposalDecks(coopProposalAll)}}let maxSelect=coopProposalGraph&&(coopProposalShowAllDecks||coopProposalGraph.full)?coopProposalGraph.filteredTotal:displayItems.length;if(maxSelect)coopProposalDisplayLimit=coopFillDisplayLimitSelect(select,10,maxSelect,coopProposalDisplayLimit)}let note=$('coopProposalNote');if(!note&&controls){note=document.createElement('p');note.id='coopProposalNote';note.className='coop-proposal-note';grid.before(note)}if(note){note.textContent=coopProposalNote;note.hidden=!coopProposalNote}if($('coopRecordProposal'))$('coopRecordProposal').hidden=!coopProposalAll.length;let shown=displayItems.slice(0,coopProposalDisplayLimit),count=$('coopProposalCount');coopProposalDisplayed=shown.slice();coopRenderProposalUsage(coopProposalAll);let i=0;function draw(){if(token!==coopProposalRenderToken)return;let f=document.createDocumentFragment(),end=Math.min(shown.length,i+200);for(;i<end;i++)f.append(coopProposalCard(shown[i],i));grid.append(f);if(count)count.textContent=coopProposalShowAllDecks||pool[0]?.fullDecks?`${i.toLocaleString()} / ${shown.length.toLocaleString()}件表示・全${coopProposalPoolTotal(pool)}件`:`多キャラ優先 ${i.toLocaleString()} / ${shown.length.toLocaleString()}件表示・全${coopProposalPoolTotal(pool)}件`;if(i<shown.length)requestAnimationFrame(draw);else if(!i&&coopExcluded.size){let empty=document.createElement('p');empty.className='coop-detail-empty';empty.textContent='除外すると表示できるデッキがありません';grid.append(empty)}}requestAnimationFrame(draw)}

function coopProposalHistoryLoad(){try{let value=JSON.parse(localStorage.getItem(COOP_HISTORY_KEY)||'[]');return Array.isArray(value)?value:[]}catch{return[]}}
function coopHistorySerializeProposals(items){return (items||[]).map(item=>({ids:(item.ids||coopProposalDeckIds(coopProposalItemDeck(item))).slice(),fullDecks:Array.isArray(item.fullDecks)?item.fullDecks.map(row=>row.map(String)):undefined,repeats:item.repeats,overkillRate:item.overkillRate,provisionalSlots:(item.provisionalSlots||[]).slice(),flow:item.flow}))}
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
  syncCoopVisibleRows();renderCoopEnemies();renderCoopDecks();saveCoopState();calculateCoop();
  coopHistoryRestoreProposals(entry);
  window.scrollTo({top:$('page-coop')?.offsetTop||0,behavior:'smooth'});
}
function renderCoopProposalHistory(){let box=$('coopProposalHistory');if(!box)return;let history=coopProposalHistoryLoad();box.innerHTML='';if($('coopProposalHistoryEmpty'))$('coopProposalHistoryEmpty').hidden=!!history.length;if($('coopHistoryCount'))$('coopHistoryCount').textContent=history.length+'件';history.forEach((entry,index)=>{let section=document.createElement('section');section.className='coop-history-item';section.innerHTML=`<button type="button" class="coop-history-entry-toggle" aria-expanded="false"><b>記録 ${index+1}・${entry.source==='manual'?'手入力':entry.source==='combined'?'手入力＋提案':'提案'}</b><span>▶</span></button><div class="coop-history-entry-body" hidden><div class="coop-history-head"><div></div><div class="coop-history-actions"><button type="button" class="mini-reset coop-history-apply">呼び出す</button><button type="button" class="mini-reset danger coop-history-delete">削除</button></div></div><div class="coop-history-enemies"></div><div class="coop-history-proposals"></div></div>`;let enemies=section.querySelector('.coop-history-enemies');for(let layer=0;layer<5;layer++){let row=document.createElement('div');row.className='coop-history-layer';row.innerHTML=`<b class="coop-history-layer-label">${layer+1}層目</b>`;for(let pos=0;pos<3;pos++){let e=(entry.enemies||[])[layer*3+pos]||{},c=coopFindCharacter(e.key),cell=document.createElement('div');cell.className='coop-history-enemy';cell.innerHTML=c?charIconHTML(c,{lazy:true,title:c.name||''}):'<span></span>';row.append(cell)}enemies.append(row)}let grid=section.querySelector('.coop-history-proposals');(entry.proposals||[]).forEach((item,i)=>grid.append(coopProposalCard(item,i,true)));let toggle=section.querySelector('.coop-history-entry-toggle'),body=section.querySelector('.coop-history-entry-body');toggle.onclick=()=>{let open=body.hidden;body.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.querySelector('span').textContent=open?'▼':'▶';if(open)requestAnimationFrame(()=>section.querySelectorAll('img[data-src]').forEach(img=>{if(!img.src)img.src=img.dataset.src||''}))};section.querySelector('.coop-history-apply').onclick=()=>coopApplyHistoryEntry(entry);section.querySelector('.coop-history-delete').onclick=()=>{if(!confirm('この記録を削除しますか?'))return;history.splice(index,1);try{localStorage.setItem(COOP_HISTORY_KEY,JSON.stringify(history))}catch{}renderCoopProposalHistory()};box.append(section)})}
async function coopYield(){await coopWaitIfProposalPaused();return new Promise(resolve=>setTimeout(resolve,0))}
function coopSetProposalProgress(text,busy,current=null,total=null,passed=null,workers=null){let button=$('coopPropose'),section=coopProposalResultSection(),valid=Number.isFinite(current)&&Number.isFinite(total)&&total>0,done=valid?Math.max(0,Math.min(total,current)):0;if(button){button.disabled=!!busy;button.textContent='デッキ提案';button.classList.remove('danger');button.setAttribute('aria-busy',String(busy))}if(busy){coopOverallUpdate(current,total,text);if(section)section.hidden=true;if(coopProposalPaused){coopProposalShowCalculationDialog('stopped');return}coopProposalShowCalculationDialog('running',{text:text||'候補を準備しています',current:done,total,passed,workers})}}
function coopProposalSlotNeedsCandidate(slot){for(let row=0;row<coopProposalTargetDecks;row++)if(!coopDecks[row]?.[slot])return true;return false}
function coopProposalPostProcessProgress(text,total=0,passed=null){coopSetProposalProgress(text,true,Number(total)||0,Number(total)||0,Number.isFinite(passed)?passed:null,null);return new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))}
function coopProposalDeckKey(deckOrIds){return (Array.isArray(deckOrIds)?deckOrIds:[]).map(value=>typeof value==='object'?coopCharacterKey(value):String(value??'')).join('|')}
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
// ---- デッキ提案の計算。1層ずつ進め、同じ状態(出ている味方・残りHP・スキル・続いている効果)は1つにまとめる。判定は coop-plan.js ----
let coopProposalWorkerPool=[],coopProposalNote='';
function coopTerminateProposalWorkerPool(){for(let worker of coopProposalWorkerPool)worker.terminate();coopProposalWorkerPool=[]}
function coopReportedCoreCount(){return Math.max(1,Math.floor(Number(navigator.hardwareConcurrency)||2))}
function coopWorkerCount(){return coopReportedCoreCount()*2}
function coopPlanCombat(c){return skillEffectsOf(c).some(e=>coopStructuredEffectValid(e)&&['攻撃力アップ','連撃','全体攻撃'].includes(en(e)))}
// 枠ごとの候補。2枠目からは、攻撃を強くするスキルを、出てきた層までに使えるキャラだけ
// 「キャラ資産だけ」: 候補を登録したキャラに絞り、登録した凸の強さで計算する。枠に入れてあるキャラはそのまま
let coopAssetsOnly=localStorage.getItem('eigoCoopAssetsOnly')==='1';
function coopSetAssetsOnly(on){
 coopAssetsOnly=on;try{localStorage.setItem('eigoCoopAssetsOnly',on?'1':'0')}catch{}
 coopProposalUsageSummary=null;coopViewDiscard();renderCoopProposalDecks([]);
}
function coopProposalPower(c){
 let k=coopAssetsOnly?CharaAssets.get(c?.id):undefined;
 return k!==undefined&&limitBreakMax(c)?limitBreakValue(c,'power',k):Math.max(0,Number(c?.details?.limitPower??c?.details?.power??0)||0);
}
function coopPlanPool(slot,source,full){
 return source.filter(c=>{
  if(coopIsExcluded(c)||coopAssetsOnly&&!CharaAssets.has(c.id))return false;
  let turn=Number(c?.details?.skillTurn);
  if(full)return slot===0||pickerSkillAllowed(c,'coopDeckRestricted')&&turn>=slot;
  if(c?.details?.rare==='N'||coopDisplayPower(c)<=0||coopProposalHasDuplicateInCompletedDeck(Array.from({length:COOP_SLOTS},(_,s)=>s===slot?c:null)))return false;
  return slot===0||turn>=slot&&coopPlanCombat(c);
 });
}
// 判定に要る物だけを数字と短い文字にする(Worker に渡す)。owners = カード番号 → キャラ
function coopPlanProblem({source=chars,full=false,requiredDrops=null}={}){
 let setup=coopBattleSetup(),rows=coopProposalTargetDecks,cards=[],owners=[],effects=[],effectIds=new Map(),cardIds=new Map(),useful=['攻撃力アップ','連撃','全体攻撃','色変','回復','シールド','集中','かわす'];
 let effectId=x=>{
  let e=x.e,made={kind:x.kind,value:x.value,number:x.number,time:x.time,self:coopScopeIsSelf(e),leader:coopScopeIsLeader(e),ally:{},foe:{},to:x.kind==='色変'?coopChangedAttribute(e,null):null,use:useful.includes(x.kind)&&(x.kind!=='攻撃力アップ'||Number.isFinite(x.value))};
  for(let a of Object.keys(MATCH)){made.ally[a]=!!matches(a,e.applierAttribute??e.applier??'全');made.foe[a]=!!targetMatches(e,a)}
  let key=JSON.stringify(made);if(!effectIds.has(key)){effectIds.set(key,effects.length);effects.push(made)}return effectIds.get(key);
 };
 let cardId=(c,power=null)=>{
  let m=coopBattleMember(c,0,0,power===null?coopProposalPower(c):coopDisplayPower(c,power)),key=coopCharacterKey(c)+'|'+m.power;
  if(!cardIds.has(key)){cardIds.set(key,cards.length);owners.push(c);cards.push({key:coopCharacterKey(c),attribute:m.attribute,power:m.power,max:m.max,turn:m.turn,effects:m.effects.map(effectId),lasting:skillEffectsOf(c).some(e=>coopStructuredEffectValid(e)&&['攻撃力アップ','連撃','全体攻撃'].includes(en(e))&&effectDuration(e)>=2)})}
  return cardIds.get(key);
 };
 let none=Array(COOP_SLOTS).fill(null),fixed=Array.from({length:rows},(_,row)=>(full?coopDecks[row]||none:coopProposalDeck(none,row)).map((c,slot)=>c?cardId(c,coopDecks[row]?.[slot]?coopDeckPowers[row]?.[slot]:null):-1));
 let pools=[],drops=[];
 for(let slot=0;slot<COOP_SLOTS;slot++){
  let open=fixed.map((row,i)=>row[slot]<0?i:-1).filter(i=>i>=0),need=full?(requiredDrops?.[slot]||[]).filter(Boolean):[];
  if(need.length>open.length)throw new Error(`${slot+1}枠目の空き枠が不足しています（必須${need.length}体 / 空き${open.length}枠）`);
  pools.push(open.length?coopPlanPool(slot,source,full).map(c=>cardId(c)):[]);
  drops.push(need.length?coopFullSlotRowAssignments(open,need).map(m=>Array.from({length:rows},(_,row)=>m.has(row)?cardId(m.get(row)):-1)):[Array(rows).fill(-1)]);
 }
 return{problem:{layers:setup.layers,rows,match:MATCH,cards,effects,fixed,pools,drops,same:setup.same,full,base:setup.base},owners};
}
function coopPlanStartWorkers(problem){
 coopTerminateProposalWorkerPool();if(typeof Worker==='undefined')return;
 for(let i=0;i<coopWorkerCount();i++){let worker=new Worker('coop-worker.js?v=20261230-last1');worker.postMessage({type:'init',problem});coopProposalWorkerPool.push(worker)}
}
function coopPlanAsk(worker,jobs){
 return new Promise((resolve,reject)=>{
  worker.onmessage=e=>e.data.type==='error'?reject(new Error(e.data.message)):resolve(e.data);
  worker.onerror=e=>reject(new Error(e.message||'計算用の処理が止まりました'));
  worker.postMessage({jobs});
 });
}
// 1層目から順に進める。返り値 = {nodes: 層ごとの状態, cuts: 層ごとの外した数}
async function coopPlanSearch(problem,modeText){
 let engine=coopPlanEngine(problem),token=coopProposalRunToken,nodes=[[{state:engine.root(),ways:1,from:[]}]],cuts=[];
 coopPlanStartWorkers(problem);
 for(let turn=0;turn<problem.layers.length;turn++){
  let list=nodes[turn],plans=list.map(n=>engine.branches(n.state)),total=plans.reduce((sum,alts)=>sum+alts.reduce((n,a)=>n+a.size,0),0),name=`${problem.layers[turn].layer+1}層目`,label=`${modeText}・${name}・${list.length.toLocaleString()}通りの続き`;
  if(!Number.isSafeInteger(total))throw new Error('組み合わせ数が大きすぎます。固定する枠を増やしてください。');
  if(!await coopProposalConfirmMillion(total,name))throw new Error('計算を停止しました');
  let count=Math.max(1,coopProposalWorkerPool.length),chunk=Math.max(100,Math.min(4000,Math.ceil(total/count/12))),tasks=[],task=[],room=chunk;
  plans.forEach((alts,node)=>alts.forEach((a,alt)=>{for(let from=0;from<a.size;){let to=Math.min(a.size,from+room);task.push({node,state:list[node].state,alt,from,to});room-=to-from;from=to;if(!room){tasks.push([task,chunk]);task=[];room=chunk}}}));
  if(task.length)tasks.push([task,chunk-room]);
  let next=[],index=new Map(),cut={kill:0,random:0,filter:0},done=0,passed=0,times=Array(count).fill(0),at=0;
  let take=result=>{
   let ids=result.states.map(s=>{let i=index.get(s);if(i===undefined){i=next.length;index.set(s,i);next.push({state:s,ways:0,from:[]})}return i});
   for(let[node,state,picks,marks]of result.edges){let n=next[ids[state]];n.ways+=list[node].ways;n.from.push([node,picks,marks]);passed++}
   for(let[node,kill,random,filter]of result.cuts){let w=list[node].ways;cut.kill+=kill*w;cut.random+=random*w;cut.filter+=filter*w}
  };
  let run=async i=>{
   while(at<tasks.length){
    await coopWaitIfProposalPaused();if(at>=tasks.length)return;
    let[jobs,size]=tasks[at++],worker=coopProposalWorkerPool[i],started=performance.now(),result=worker?await coopPlanAsk(worker,jobs):coopPlanRun(engine,jobs);
    if(token!==coopProposalRunToken||coopProposalCancelRequested)throw new Error('計算を停止しました');
    times[i]+=performance.now()-started;done+=size;take(result);
    coopSetProposalProgress(label,true,done,total,passed,count);if(!worker)await coopYield();
   }
  };
  coopSetProposalProgress(label,true,0,total,0,count);
  await Promise.all(Array.from({length:count},(_,i)=>run(i)));
  coopProposalRecordWorkerHistory(name,total,passed,times);
  cuts.push({...cut,name});nodes.push(next);if(!next.length)break;
 }
 coopTerminateProposalWorkerPool();
 return{nodes,cuts};
}
// 通った選び方を上限なしで全件集計し、件数が多いときはメモリ不足を防ぐため DAG グラフを保持して必要な分だけ取り出す
const COOP_INLINE_EXPAND_MAX=10000;
async function coopPlanExpand({nodes},{problem,owners}){
 let depth=problem.layers.length,last=nodes[depth]?.[0];coopProposalUsageSummary=null;coopProposalGraph=null;if(!last)return[];
 let{fixed,full,drops,rows}=problem,width=full?rows*COOP_SLOTS:COOP_SLOTS,names=new Map(),keys=problem.cards.map(c=>{if(!names.has(c.key))names.set(c.key,names.size);return names.get(c.key)}),legend=owners.map(c=>!full&&coopProposalIsLegendary(c));
 let table=new Int32Array(rows*COOP_SLOTS),grid=new Int32Array(width).fill(-1);fixed.forEach((row,r)=>row.forEach((card,slot)=>table[r*COOP_SLOTS+slot]=card));if(full)grid.set(table);
 let clash=(row,slot,card)=>{for(let s=0,at=row*COOP_SLOTS;s<COOP_SLOTS;s++){let other=table[at+s];if(s!==slot&&other>=0&&(keys[other]===keys[card]||legend[other]&&legend[card]))return true}return false};
 if(fixed.some((row,r)=>row.some((card,slot)=>card>=0&&clash(r,slot,card))))return[];
 let empty=drops.map(list=>list.length===1&&list[0].every(card=>card<0)),choices=full&&empty.some(none=>!none),cardExcluded=null,cardFilter=null,undo=[],dropUndo=[],pickedDrop=new Int32Array(COOP_SLOTS).fill(-1);
 let poolHas=choices?problem.pools.map(list=>{let a=new Uint8Array(problem.cards.length);for(let c of list)a[c]=1;return a}):null;
 let put=(row,slot,card)=>{if(cardExcluded&&cardExcluded[card]||cardFilter&&cardFilter[slot]&&!cardFilter[slot][card]||clash(row,slot,card))return false;let at=row*COOP_SLOTS+slot;undo.push(at);table[at]=card;grid[full?at:slot]=card;return true};
 let place=(row,slot,value)=>{
  if(row===-2){let ok=drops[slot][value].every((card,r)=>card<0||put(r,slot,card));if(ok){dropUndo.push(slot,pickedDrop[slot]);pickedDrop[slot]=value}return ok}
  if(row>=0)return put(row,slot,value);
  for(let r=0;r<rows;r++)if(fixed[r][slot]<0&&!put(r,slot,value))return false;return true;
 };
 let placeAll=edge=>{for(let i=1;i<edge.length;i+=3)if(!place(edge[i],edge[i+1],edge[i+2]))return false;return true};
 // 指定したドロップキャラの枠に最後まで出番がないときは、入れられる所に入れておく(戦いの結果は変わらない)
 let finish=()=>drops.every((list,slot)=>{
  if(empty[slot]||list.some(d=>d.every((card,r)=>card<0||table[r*COOP_SLOTS+slot]===card)))return true;
  return list.some((_,i)=>{let mark=undo.length,dmark=dropUndo.length;if(place(-2,slot,i))return true;back(mark,dmark);return false});
 });
 let back=(mark,dmark)=>{while(undo.length>mark){let at=undo.pop();table[at]=-1;grid[full?at:at%COOP_SLOTS]=-1}while(dropUndo.length>dmark){let prev=dropUndo.pop(),slot=dropUndo.pop();pickedDrop[slot]=prev}};
 // 辺を [前の状態, 行, 枠, 値, …] の平らな形にしておく(表示に使わない戦いの流れ文字列は保持しない)
 for(let turn=1;turn<depth;turn++)for(let node of nodes[turn])node.from=node.from.map(([from,picks])=>[nodes[turn-1][from],...picks.filter(([row,slot])=>row!==-2||!empty[slot]).flat()]);
 let lastMarks=choices?last.from.map(x=>x[2]):null;
 last.from=last.from.map(([from,picks])=>[nodes[depth-1][from],...picks.filter(([row,slot])=>row!==-2||!empty[slot]).flat()]);
 // 最後の層を、手前の状態ごとにまとめる。leaves = 最後に1体だけ入る候補、others = それ以外
 let groups=new Map();
 for(let idx=0;idx<last.from.length;idx++){
  let edge=last.from[idx],group=groups.get(edge[0]);if(!group)groups.set(edge[0],group={node:edge[0],leaves:[],byKey:new Map(),others:[],hits:0,legendHits:0,legends:0,row:0,slot:0});
  if(choices||edge.length!==4||edge[1]===-2){group.others.push(choices?{edge,marks:lastMarks[idx]}:edge);continue}
  let leaf={card:edge[3],miss:0,count:0};group.row=edge[1];group.slot=edge[2];group.leaves.push(leaf);group.byKey.set(keys[leaf.card],leaf);if(legend[leaf.card])group.legends++;
 }
 let blocked=[];
 // 手前までの選び方と重なる候補(または除外された候補)を blocked に入れ、伝説をもう入れられないかを返す
 let block=group=>{
  let stop=false;blocked.length=0;
  for(let r=group.row<0?0:group.row,end=group.row<0?rows:group.row+1;r<end;r++){if(fixed[r][group.slot]>=0)continue;for(let s=0;s<COOP_SLOTS;s++){let card=table[r*COOP_SLOTS+s];if(s===group.slot||card<0)continue;if(legend[card])stop=true;let leaf=group.byKey.get(keys[card]);if(leaf&&!blocked.includes(leaf))blocked.push(leaf)}}
  if(cardExcluded)for(let leaf of group.leaves)if(cardExcluded[leaf.card]&&!blocked.includes(leaf))blocked.push(leaf);
  return stop;
 };
 let walked=0,clock=performance.now();
 let walk=(turn,list,visit)=>{
  if(turn===0){visit();return}
  for(let edge of list){
   let mark=undo.length,dmark=dropUndo.length;
   if(placeAll(edge))walk(turn-1,edge[0].from,visit);
   back(mark,dmark);
  }
 };
 let each=async(text,visit,onProgress=null,progressTotal=0)=>{
  walked=0;
  for(let group of groups.values()){
   let size=group.leaves.length+group.others.length,starts=depth>1?group.node.from:[null];
   for(let edge of starts){
    if(edge)walk(depth-1,[edge],()=>visit(group));else visit(group);
    walked+=(edge?edge[0].ways:1)*size;
    if(performance.now()-clock>100){if(onProgress)await onProgress(`${text} ${walked.toLocaleString()} / ${last.ways.toLocaleString()}`,last.ways,progressTotal);else await new Promise(r=>setTimeout(r,0));if(coopProposalCancelRequested&&onProgress)throw new Error('計算を停止しました');clock=performance.now()}
   }
  }
 };
 // ドロップ配置の重複を Set なし(メモリ O(1))で除く: より小さい配置インデックスでも同じ grid が出る経路は飛ばす
 let isCanonical=marks=>{
  if(!choices)return true;
  for(let slot=0;slot<COOP_SLOTS;slot++){
   if(empty[slot])continue;
   let cur=pickedDrop[slot];if(cur<=0)continue;
   let list=drops[slot],pHas=poolHas[slot];
   for(let j=0;j<cur;j++){
    let cand=list[j],ok=true;
    for(let r=0;r<rows;r++){
     if(fixed[r][slot]>=0)continue;
     let c=grid[r*COOP_SLOTS+slot],d=cand[r];
     if(d>=0){if(c!==d){ok=false;break}}
     else if(c>=0){if(slot>Number(marks[r*2])||!pHas[c]){ok=false;break}}
    }
    if(ok)return false;
   }
  }
  return true;
 };
 const noProvisional=Object.freeze(Array(COOP_SLOTS).fill(false));
 const itemFromCards=cards=>{
  let idRows=Array.from({length:width/COOP_SLOTS},(_,r)=>cards.slice(r*COOP_SLOTS,(r+1)*COOP_SLOTS).map(card=>card<0?'':problem.cards[card].key));
  return{ids:idRows[0],deck:cards.slice(0,COOP_SLOTS).map(card=>card<0?null:owners[card]),repeats:rows,overkillRate:0,provisionalSlots:noProvisional,...(full?{fullDecks:idRows}:{})};
 };
 // 1回目: 全件の件数と枠別キャラ使用数だけを O(1) メモリで集計
 let countAll=async(excludedKeys,onProgress)=>{
  cardFilter=null;
  cardExcluded=excludedKeys&&excludedKeys.size?problem.cards.map(c=>excludedKeys.has(c.key)):null;
  for(let group of groups.values()){group.hits=0;group.legendHits=0;for(let leaf of group.leaves)leaf.miss=0}
  let total=0,counts=Array.from({length:COOP_SLOTS},()=>new Float64Array(owners.length)),add=n=>{total+=n;for(let i=0;i<width;i++)if(grid[i]>=0)counts[i%COOP_SLOTS][grid[i]]+=n};
  await each('提案デッキを集計中',group=>{
   if(group.leaves.length){
    let stop=block(group),n=group.leaves.length-(stop?group.legends:0);group.hits++;if(stop)group.legendHits++;
    for(let leaf of blocked)if(!stop||!legend[leaf.card]){leaf.miss++;n--}
    if(n>0)add(n);
   }
   for(let entry of group.others){let edge=choices?entry.edge:entry,mark=undo.length,dmark=dropUndo.length;if(placeAll(edge)&&(!choices||finish())&&isCanonical(choices?entry.marks:null))add(1);back(mark,dmark)}
  },onProgress,0);
  for(let group of groups.values())for(let leaf of group.leaves){let c=group.hits-(legend[leaf.card]?group.legendHits:0)-leaf.miss;if(c>0)counts[group.slot][leaf.card]+=c}
  return{total,counts};
 };
 // 上位 room 件だけを取り出す
 let extractTop=async(limit,excludedKeys,counts,onProgress)=>{
  cardFilter=null;
  cardExcluded=excludedKeys&&excludedKeys.size?problem.cards.map(c=>excludedKeys.has(c.key)):null;
  let room=Math.max(0,Math.floor(Number(limit)||0));if(!room)return[];
  let size=0,score=new Float64Array(room),decks=new Int32Array(room*width),heap=new Int32Array(room);
  let sift=at=>{let item=heap[at];for(;;){let child=at*2+1;if(child>=size)break;if(child+1<size&&score[heap[child+1]]<score[heap[child]])child++;if(score[heap[child]]>=score[item])break;heap[at]=heap[child];at=child}heap[at]=item};
  let offer=(value,at,card)=>{
   let id;if(size<room){id=size;heap[size++]=id}else{if(value<=score[heap[0]])return false;id=heap[0]}
   score[id]=value;for(let i=0;i<width;i++)decks[id*width+i]=grid[i];if(at>=0)decks[id*width+at]=card;
   if(size===room){if(id===size-1&&heap[size-1]===id&&!offer.ready){offer.ready=true;for(let i=size>>1;i>=0;i--)sift(i)}else sift(0)}
   return true;
  };
  let own=()=>{let sum=0;for(let i=0;i<width;i++)if(grid[i]>=0)sum+=counts[i%COOP_SLOTS][grid[i]];return sum};
  for(let group of groups.values()){for(let leaf of group.leaves)leaf.count=counts[group.slot][leaf.card];group.leaves.sort((x,y)=>y.count-x.count||x.card-y.card)}
  await each('一覧に出すデッキを抽出中',group=>{
   if(group.leaves.length){
    let base=own(),stop=block(group),at=full?group.row*COOP_SLOTS+group.slot:group.slot;
    for(let leaf of group.leaves){if(stop&&legend[leaf.card]||blocked.includes(leaf))continue;if(!offer(base+leaf.count,at,leaf.card))break}
   }
   for(let entry of group.others){let edge=choices?entry.edge:entry,mark=undo.length,dmark=dropUndo.length;if(placeAll(edge)&&(!choices||finish())&&isCanonical(choices?entry.marks:null))offer(own(),-1,0);back(mark,dmark)}
  },onProgress,room);
  let found=[];
  for(let i=0;i<size;i++)found.push(itemFromCards([...decks.subarray(i*width,(i+1)*width)]));
  return found;
 };
 // 多キャラ優先: 各枠の上位10キャラだけを通す枝刈り付きで DAG を走査し、偏りなく最大6デッキを直接選ぶ(メモリ O(1))
 let extractDiverse=async(excludedKeys,counts,onProgress)=>{
  let flags=counts.map((list,slot)=>{
   if(!coopViewNeed(slot))return null;
   let byKey=new Map();
   list.forEach((c,card)=>{if(c<=0)return;let k=problem.cards[card].key,e=byKey.get(k);if(e)e.count+=c;else byKey.set(k,{key:k,count:c,cost:coopCharacterCost(owners[card]),id:Number(owners[card]?.details?.id??owners[card]?.id)||0})});
   let topKeys=new Set([...byKey.values()].sort((a,b)=>b.count-a.count||b.cost-a.cost||a.id-b.id).slice(0,10).map(x=>x.key));
   let arr=new Uint8Array(problem.cards.length);
   for(let i=0;i<problem.cards.length;i++)if(topKeys.has(problem.cards[i].key))arr[i]=1;
   return arr;
  });
  let selected=[],usedKeys=new Set(),selectedDeckKeys=new Set();
  let costs=owners.map(coopCharacterCost);
  let deckKeyWith=(at,card)=>{let out='';for(let i=0;i<width;i++){let c=i===at?card:grid[i];out+=(i?'|':'')+(c<0?'':problem.cards[c].key)}return out};
  let evalWith=(at,card)=>{
   let gain=0,score=0,cost=0;
   for(let i=0;i<width;i++){
    let c=i===at?card:grid[i];if(c<0)continue;
    let slot=i%COOP_SLOTS;
    score+=counts[slot][c];cost+=costs[c];
    if(coopViewNeed(slot)&&!usedKeys.has(problem.cards[c].key))gain++;
   }
   return{gain,score,cost};
  };
  let better=(cand,best)=>!best||cand.gain>best.gain||cand.gain===best.gain&&(cand.score>best.score||cand.score===best.score&&(cand.cost>best.cost||cand.cost===best.cost&&cand.key<best.key));
  cardExcluded=excludedKeys&&excludedKeys.size?problem.cards.map(c=>excludedKeys.has(c.key)):null;
  cardFilter=flags;
  try{
   for(let step=0;step<6;step++){
    let best=null;
    let consider=(at,card)=>{
     let key=deckKeyWith(at,card);
     if(selectedDeckKeys.has(key))return;
     let{gain,score,cost}=evalWith(at,card);
     if(better({gain,score,cost,key},best)){
      let cards=Array.from(grid);if(at>=0)cards[at]=card;
      best={gain,score,cost,key,cards};
     }
    };
    await each(`多キャラ優先の候補を選定中 (${step+1}/6)`,group=>{
     if(group.leaves.length){
      let stop=block(group),at=full?group.row*COOP_SLOTS+group.slot:group.slot,slotFlags=flags[group.slot];
      for(let leaf of group.leaves){if(stop&&legend[leaf.card]||blocked.includes(leaf))continue;if(slotFlags&&!slotFlags[leaf.card])continue;consider(at,leaf.card)}
     }
     for(let entry of group.others){let edge=choices?entry.edge:entry,mark=undo.length,dmark=dropUndo.length;if(placeAll(edge)&&(!choices||finish())&&isCanonical(choices?entry.marks:null))consider(-1,0);back(mark,dmark)}
    },onProgress,6);
    if(!best)break;
    selected.push(itemFromCards(best.cards));
    selectedDeckKeys.add(best.key);
    for(let i=0;i<width;i++){let c=best.cards[i];if(c>=0&&coopViewNeed(i%COOP_SLOTS))usedKeys.add(problem.cards[c].key)}
   }
  }finally{cardFilter=null}
  if(!selected.length)selected=await extractTop(100,excludedKeys,counts,onProgress);
  return selected;
 };
 let first=await countAll(null,coopProposalPostProcessProgress);
 if(!first.total)return[];
 if(first.total<=COOP_INLINE_EXPAND_MAX){
  return await extractTop(first.total,null,first.counts,coopProposalPostProcessProgress);
 }
 coopProposalUsageSummary=coopMakeUsageSummary(first.total,first.counts,owners);
 coopProposalGraph={total:first.total,filteredTotal:first.total,counts:first.counts,filteredCounts:first.counts,owners,problem,full,countAll,extractTop,extractDiverse};
 if(full||coopProposalShowAllDecks){
  return await extractTop(Math.min(first.total,coopProposalDisplayLimit),null,first.counts,coopProposalPostProcessProgress);
 }
 return await extractDiverse(null,first.counts,coopProposalPostProcessProgress);
}
function coopPlanNote(cuts,found){
 let random=cuts.reduce((n,c)=>n+c.random,0),text=random?`味方が倒されるか残るかが乱数で変わるため外した組み合わせ ${random.toLocaleString()}件`:'';

 let last=cuts[cuts.length-1],why=[last?.kill?`敵を確定で倒せない ${last.kill.toLocaleString()}件`:'',last?.random?`味方が倒されるか残るかが乱数 ${last.random.toLocaleString()}件`:'',last?.filter?`出てきた層でスキルを使えないなど ${last.filter.toLocaleString()}件`:''].filter(Boolean).join('・');
 return why?`${last.name}で候補がなくなりました(${why})`:'使える候補がありません';
}
async function proposeCoopDecks(mode='exhaustive',requiredDrops=null,selectedPool=null,options={}){
 let full=mode==='full',modeText=full?'全探索':options?.normalYuruOnly?'通常ゆる限定・総当たり':'総当たり';
 coopProposalUsageSummary=null;coopProposalStartClock();coopProposalScaleHistory=[];coopProposalRenderScaleHistory();
 try{
  coopProposalTargetDecks=coopSelectedTargetDecks();
  coopViewDiscard();renderCoopProposalDecks([]);
  $('coopClearResult').textContent=`${modeText}中`;$('coopDamageResult').textContent='';
  let needs=Array.from({length:COOP_SLOTS},(_,slot)=>coopProposalSlotNeedsCandidate(slot)),plan=coopPlanProblem({source:full?selectedPool||[]:options?.normalYuruOnly?chars.filter(coopIsNormalYuru):chars,full,requiredDrops});
  if(!plan.problem.layers.length)throw new Error('敵を入力してください');
  let result=await coopPlanSearch(plan.problem,modeText);
  await coopProposalPostProcessProgress('提案デッキを整理中');
  coopViewSnapshot=needs;
  let selected=await coopPlanExpand(result,plan);
  if(coopProposalCancelRequested)throw new Error('計算を停止しました');
  coopProposalNote=selected.length?'':coopPlanNote(result.cuts,0);renderCoopProposalDecks(selected);await coopProposalPostProcessProgress('結果を表示中',coopProposalTotal(),coopProposalTotal());coopViewSave(selected,needs);
  return selected.length;
 }finally{coopTerminateProposalWorkerPool();coopSetProposalProgress('',false);calculateCoop()}
}
coopBindProposalButton();
