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
  window.EigoBrain=br.EigoBrain;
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
  await loadScriptOnce('yurugari-ui.js?v=20261223-ao1');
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
  await loadScriptOnce('deckpick-ui.js?v=20261223-ao2');
  window.initDeckpick();
  note.hidden=true;$('dp-app').hidden=false;
 })().catch(e=>{console.error(e);deckpickLoading=null;note.textContent='対戦のデッキ選びを読み込めませんでした。通信を確かめて、ページを再読み込みしてください'});
}
function openBattle(){
 if(battleLoading)return;
 let app=$('battleApp');
 let phase='init';
 battleLoading=(async()=>{
  for(let i=0;i<100&&!(typeof chars!=='undefined'&&chars.length);i++)await new Promise(r=>setTimeout(r,100));
  if(!chars.length)throw new Error('図鑑データがありません');
  phase='wasm';
  await loadBattleWasm('20261127-wasm1');
  phase='scripts';
  for(const f of ['battle-roster','battle-decks','battle-models'])await loadScriptOnce(f+'.js?v=20261121-ai8');
  if(!await loadCompatWasm('20261127-wasm2'))await loadScriptOnce('battle-compat.js?v=20261121-ai8');
  await loadScriptOnce('battle-fxdata.js?v=20261121-ai8');
   await loadScriptOnce('battle-fx.js?v=20261128-tg6');// 対戦の遊び方と同じ版にする(2回読み込まないため)
  await loadScriptOnce('battle-ui.js?v=20261223-pb1');
  window.initBattle();
 })().catch(e=>{console.error(e);battleLoading=null;app.textContent=phase==='wasm'?'仮想対戦の WebAssembly エンジンを読み込めませんでした（'+(e&&e.message?e.message:String(e))+'）。通信環境や対応ブラウザを確認し、ページを再読み込みしてください。':'仮想対戦を読み込めませんでした。ページを再読み込みしてください'});
}
