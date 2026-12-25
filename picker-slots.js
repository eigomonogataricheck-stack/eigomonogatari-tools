/* キャラ選択の上に出す枠(協力の敵・味方、計算機)と、消した後の「戻す」。1体選ぶと、次の空いた枠へ進む。空いた枠が無くなったら閉じる */
const PickerSlots=(()=>{
 const ROLE={attacker:'攻撃キャラ',defender:'攻撃対象キャラ'};
 const target=()=>typeof coopPickerTarget!=='undefined'&&['enemy','deck'].includes(coopPickerTarget?.type)?coopPickerTarget:null;
 const row=t=>Math.floor(t.index/COOP_SLOTS);
 // 枠の一覧 [{key, c, name}]
 function slots(){
  const t=target();if(t?.type==='enemy')return coopEnemies.map((e,i)=>({key:i,c:e.character,name:`${Math.floor(i/3)+1}層目の${i%3+1}体目`,gap:i%3===0&&i>0}));
  if(t)return coopDecks[row(t)].map((c,s)=>({key:row(t)*COOP_SLOTS+s,c,name:s?`${s+1}枠目`:'リーダー'}));
  return pickerRole&&pickerPurpose==='character'&&!battlePickHook&&!pickerMultiMode?Object.keys(ROLE).map(r=>({key:r,c:selected[r],name:ROLE[r]})):[];
 }
 function draw(){
  const L=slots(),now=target()?.index??pickerRole,box=$('pickerDeck');box.hidden=!L.length;if(!L.length)return;
  const line=document.createElement('div');line.className='pk-slots';line.append(...L.map(x=>{const b=document.createElement('button');b.type='button';b.className='pk-slot'+(x.gap?' gap':'');b.setAttribute('aria-pressed',String(x.key===now));b.setAttribute('aria-label',`${x.name} ${x.c?.name||'空き'}`);if(x.c)b.append(createCharIcon(x.c,{decorative:true}));b.onclick=()=>go(x.key);return b}));
  const old=box.querySelector('.pk-slots')?.scrollLeft||0;box.replaceChildren(line);line.scrollLeft=old;const on=line.querySelector('[aria-pressed="true"]');if(on){const l=on.offsetLeft-line.offsetLeft;if(l<line.scrollLeft||l+on.offsetWidth>line.scrollLeft+line.clientWidth)line.scrollLeft=l-line.clientWidth/2}
 }
 function go(key){
  const t=target();if(t){const old=pickerPurpose;coopPickerTarget={type:t.type,index:key};pickerPurpose=t.type==='deck'&&key%COOP_SLOTS>0?'coopDeckRestricted':'character';if(old!==pickerPurpose)renderPicker();else pickerModes()}
  else{pickerRole=key;$('pickerTitle').textContent=ROLE[key]+'を選択'}
  draw();
 }
 // 今の枠の後ろから順に、空いた枠を探す
 function next(key){const L=slots(),k=L.findIndex(x=>x.key===key),n=[...L.slice(k+1),...L.slice(0,Math.max(0,k))].find(x=>!x.c);if(!n)return false;go(n.key);return true}
 return{draw,nextRole:r=>pickerPurpose==='character'&&next(r),nextCoop:t=>!$('picker').hidden&&next(t.index)};
})();

/* 消した後に出す「戻す」。別の物を消すか、8秒たつと消える */
let undoTimer=0;
function offerUndo(back){
 let bar=$('undoBar');if(!bar){bar=document.createElement('div');bar.id='undoBar';bar.className='site-toast undo-bar';bar.setAttribute('role','status');document.body.append(bar)}
 const b=document.createElement('button');b.type='button';b.textContent='戻す';b.onclick=()=>{bar.hidden=true;back()};bar.replaceChildren('消しました',b);bar.hidden=false;clearTimeout(undoTimer);undoTimer=setTimeout(()=>{bar.hidden=true},8000);
}
(()=>{
 const calc=()=>{const s=calculatorHistorySnapshot();return{key:JSON.stringify([s.fields,selected.attacker?.id,selected.defender?.id,s.skillEnabled,s.borrowedSkills.attacker.length,s.borrowedSkills.defender.length]),back(){calculatorApply(s);syncDetailMode();saveCalculatorPrefs();calculate()}}};
 const coop=()=>{const e=coopEnemies.map(x=>({...x})),d=coopDecks.map(x=>x.slice()),p=coopDeckPowers.map(x=>x.slice()),v=coopVisibleRows,m=coopDetailMode,a=coopEnemyAttack,name=c=>c?.id;return{key:JSON.stringify([e.map(x=>[name(x.character),x.hp]),d.map(x=>x.map(name)),p]),back(){coopEnemies=e;coopDecks=d;coopDeckPowers=p;coopVisibleRows=v;coopDetailMode=m;coopEnemyAttack=a;coopSaveEnemyAttack();coopBindEnemyAttack();syncCoopDetailMode();renderCoopEnemies();renderCoopDecks();saveCoopState()}}};
 const report=()=>{const e=coopRandomEntries,o=coopRandomOffGrid;return{key:JSON.stringify(e.map(x=>[x.character?.id,x.count])),back(){coopRandomEntries=e;coopRandomOffGrid=o;coopRandomSave();renderCoopRandomReport()}}};
 const WATCH={coopRandomDeleteAll:report};for(const id of['resetAll','attackerResetExceptCharacter','defenderResetExceptCharacter','attackerRemoveCharacter','defenderRemoveCharacter','attackerClearBorrowed','defenderClearBorrowed'])WATCH[id]=calc;for(const id of['coopReset','coopDeckReset','coopKeepDropCharacters','pickerClear'])WATCH[id]=coop;
 // 押す直前の中身を控え、本当に何か消えたときだけ「戻す」を出す
 document.addEventListener('click',e=>{const make=WATCH[e.target.closest?.('button')?.id];if(!make)return;const was=make();setTimeout(()=>{if(make().key!==was.key)offerUndo(was.back)})},true);
})();
