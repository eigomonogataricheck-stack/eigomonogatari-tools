/* 重いページ(仮想対戦・ゆる狩デッキ・対戦のデッキ選び)を、最初に開いたときに読み込む */
// 仮想対戦は重いモデルデータを使うため、ページを最初に開いたときに読み込む(共通の battle-roster / models / compat は1回だけ共有読込)
let battleLoading=null,compatWasmPromise=null;
const scriptPromises=new Map();
function loadScriptOnce(src){if(!scriptPromises.has(src))scriptPromises.set(src,new Promise((ok,ng)=>{let s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{scriptPromises.delete(src);ng(new Error(src))};document.head.append(s)}));return scriptPromises.get(src)}
async function loadBattleWasm(ver){
 if(typeof WebAssembly!=='object')throw new Error('このブラウザは WebAssembly に対応していません');
 await loadScriptOnce('wasm/bridge.js?v='+ver);
 if(!window.EigoBattle||!window.EigoBrain){
  const wm=await import('./wasm/rsim_wasm.js?v='+ver);
  const res=await fetch(new URL('wasm/rsim_wasm_bg.wasm?v='+ver,location.href));
  if(!res.ok)throw new Error('WASM取得失敗 HTTP '+res.status);
  await wm.default({module_or_path:res});
  wm.warm_policy();
  const br=window.EigoWasmBridge.createBridge(wm);
  window.EigoBattle=br.EigoBattle;
  window.EigoBrain=br.EigoBrain;window.EigoBrain.teire=wm.use_teire;
 }
}
async function loadCompatWasm(ver){
 if(window.DeckOpt&&window.CompatAI&&window.CompatSet&&window.CompatAI._isWasm)return true;
 if(!compatWasmPromise){
  compatWasmPromise=(async()=>{
   if(typeof WebAssembly!=='object')throw new Error('WebAssembly未対応');
   await loadScriptOnce('wasm/bridge_compat.js?v='+ver);
   const wm=await import('./wasm/rcompat_wasm.js?v='+ver);
   const res=await fetch(new URL('wasm/rcompat_wasm_bg.wasm?v='+ver,location.href));
   if(!res.ok)throw new Error('WASM取得失敗 HTTP '+res.status);
   await wm.default({module_or_path:res});
   const br=window.createCompatBridge(wm,{vecModel:window.VEC_MODEL,setModel:window.SET_MODEL});
   if(br.CompatAI)br.CompatAI._isWasm=true;
   if(br.CompatSet)br.CompatSet._isWasm=true;
   window.DeckOpt=br.DeckOpt;
   window.CompatAI=br.CompatAI;
   window.CompatSet=br.CompatSet;
   return true;
  })().catch(e=>{console.warn('rcompat WASM読込失敗、JS版へフォールバックします:',e);return false});
 }
 return compatWasmPromise;
}
// ゆる狩デッキも、ページを最初に開いたときに読み込む(計算 yurugari-engine.js → 画面 yurugari-ui.js。スクショ用の yurugari-icons.js は使うときだけ)
let yurugariLoading=null;
function openYurugari(){
 if(yurugariLoading)return;
 const note=$('yg-loading');
 note.textContent='読み込んでいます…';
 yurugariLoading=(async()=>{
  for(let i=0;i<100&&!(typeof chars!=='undefined'&&chars.length);i++)await new Promise(r=>setTimeout(r,100));
  if(!chars.length)throw new Error('図鑑データがありません');
  await loadScriptOnce('yurugari-engine.js?v=20261223-yg4');
  await loadScriptOnce('tool-parts.js?v=20261223-tp5');
  await loadScriptOnce('yurugari-news.js?v=20261223-nw1');
  await loadScriptOnce('yurugari-ui.js?v=20261226-ic2');
  window.initYurugari();
  note.hidden=true;$('yg-app').hidden=false;
 })().catch(e=>{console.error(e);yurugariLoading=null;note.textContent='ゆる狩デッキを読み込めませんでした。通信を確かめて、ページを再読み込みしてください'});
}
// 対戦のデッキ選びも同じ(画面 deckpick-ui.js。動画の読み取り deckpick-media.js と計算 deckpick-calc.js は使うときに読み込む)
let deckpickLoading=null;
function openDeckpick(){
 if(deckpickLoading)return;
 const note=$('dp-loading');
 note.textContent='読み込んでいます…';
 deckpickLoading=(async()=>{
  for(let i=0;i<100&&!(typeof chars!=='undefined'&&chars.length);i++)await new Promise(r=>setTimeout(r,100));
  if(!chars.length)throw new Error('図鑑データがありません');
  await loadScriptOnce('tool-parts.js?v=20261223-tp5');
  await loadScriptOnce('deckpick-news.js?v=20261223-nw1');
  await loadScriptOnce('deckpick-board.js?v=20261227-hs2');
  await loadScriptOnce('deckpick-ui.js?v=20261227-hs2');
  window.initDeckpick();
  note.hidden=true;$('dp-app').hidden=false;
 })().catch(e=>{console.error(e);deckpickLoading=null;note.textContent='対戦のデッキ選びを読み込めませんでした。通信を確かめて、ページを再読み込みしてください'});
}
// 新キャラの評価も同じ(画面 newchar-ui.js。計算は newchar-fight.js)
let newcharLoading=null;
function openNewchar(){
 if(newcharLoading)return;
 const note=$('nc-loading');
 note.textContent='読み込んでいます…';
 newcharLoading=(async()=>{
  const css=document.createElement('link');css.rel='stylesheet';css.href='newchar.css?v=20261227-at1';document.head.append(css);   // 開発者モードのときだけのページなので、開いたときに読む
  for(let i=0;i<100&&!(typeof chars!=='undefined'&&chars.length);i++)await new Promise(r=>setTimeout(r,100));
  if(!chars.length)throw new Error('図鑑データがありません');
  await loadScriptOnce('tool-parts.js?v=20261223-tp5');
  await loadScriptOnce('battle-roster.js?v=20261121-ai8');
  await loadScriptOnce('dojo-engine.js?v=20261225-kz3');
  await loadScriptOnce('deckpick-calc.js?v=20261227-wk1');
  await loadScriptOnce('deckpick-search.js?v=20261227-dj1');
  await loadScriptOnce('dojo-kumu.js?v=20261226-tn1');
  await loadScriptOnce('newchar-fight.js?v=20261227-rs4');
  await loadScriptOnce('newchar-ui.js?v=20261227-rs4');
  window.initNewchar();
  note.hidden=true;$('nc-app').hidden=false;
 })().catch(e=>{console.error(e);newcharLoading=null;note.textContent='新キャラの評価を読み込めませんでした。通信を確かめて、ページを再読み込みしてください'});
}
// 対戦の練習場(画面 dojo-ui.js。試合の画面は仮想対戦と同じ物なので、先に仮想対戦を読む。採点は dojo-worker.js)
let dojoLoading=null;
function openDojo(){
 if(dojoLoading)return;
 const note=$('dj-loading');
 note.textContent='読み込んでいます…';
 dojoLoading=(async()=>{
  openBattle();await battleLoading;
  if(!window.battlePlay)throw new Error('仮想対戦を読み込めませんでした');
  await loadScriptOnce('tool-parts.js?v=20261223-tp5');
  for(const f of ['deckpick-calc.js?v=20261227-wk1','deckpick-search.js?v=20261227-dj1','dojo-kumu.js?v=20261226-tn1','dojo-gen.js?v=20261227-wk1'])await loadScriptOnce(f);
  await loadScriptOnce('dojo-engine.js?v=20261225-kz3');
  await loadScriptOnce('dojo-ui.js?v=20261227-wk1');
  note.hidden=true;$('dj-app').hidden=false;
  window.initDojo();
 })().catch(e=>{console.error(e);dojoLoading=null;note.hidden=false;$('dj-app').hidden=true;note.textContent='練習を読み込めませんでした。通信を確かめて、ページを再読み込みしてください'});
}
// 使う部品を先にまとめて取りに行く(実行の順番は openBattle のまま。1つずつ待たない分だけ早く開く)
const BATTLE_FILES=[['script','battle-roster.js?v=20261121-ai8'],['script','wasm/bridge.js?v=20261225-w31t'],['module','wasm/rsim_wasm.js?v=20261225-w31t'],['fetch','wasm/rsim_wasm_bg.wasm?v=20261225-w31t'],['script','battle-ui.js?v=20261227-aw1'],['script','battle-fx.js?v=20261224-tg7'],['script','battle-fxdata.js?v=20261121-ai8']];
function fetchAhead(files){for(const [kind,url] of files){const l=document.createElement('link');if(kind==='module')l.rel='modulepreload';else{l.rel='preload';l.as=kind;if(kind==='fetch')l.crossOrigin='anonymous'}l.href=url;document.head.append(l)}}
function openBattle(){
 if(battleLoading)return;
 fetchAhead(BATTLE_FILES);
 let app=$('battleApp');
 let phase='init';
 battleLoading=(async()=>{
  for(let i=0;i<100&&!(typeof chars!=='undefined'&&chars.length);i++)await new Promise(r=>setTimeout(r,100));
  if(!chars.length)throw new Error('図鑑データがありません');
  phase='wasm';
  await loadBattleWasm('20261225-w31t');
  phase='scripts';
  await loadScriptOnce('battle-roster.js?v=20261121-ai8');
  await loadScriptOnce('battle-fxdata.js?v=20261121-ai8');
   await loadScriptOnce('battle-fx.js?v=20261224-tg7');// 対戦の遊び方と同じ版にする(2回読み込まないため)
  await loadScriptOnce('battle-ui.js?v=20261227-aw1');
  window.initBattle();
 })().catch(e=>{console.error(e);battleLoading=null;app.textContent=phase==='wasm'?'仮想対戦の WebAssembly エンジンを読み込めませんでした（'+(e&&e.message?e.message:String(e))+'）。通信環境や対応ブラウザを確認し、ページを再読み込みしてください。':'仮想対戦を読み込めませんでした。ページを再読み込みしてください'});
}
// 開発者向けの2ページ(対戦AIのしくみ ai・素材ダウンロード sozai)
const devPageDone={};
async function openDevPage(n){
 if(devPageDone[n])return;devPageDone[n]=true;
 try{
  if(!document.getElementById('devCss')){const css=document.createElement('link');css.id='devCss';css.rel='stylesheet';css.href='dev-pages.css?v=20261226-ta1';document.head.append(css)}
  if(n==='sozai')await loadScriptOnce('dev-sozai.js?v=20261226-hs1');
  await loadScriptOnce('dev-pages.js?v=20261227-gen1');
  DevPages[n]();
 }catch(e){console.error(e);devPageDone[n]=false;$(n+'Mount').textContent='読み込めませんでした。通信を確かめて、ページを再読み込みしてください'}
}
