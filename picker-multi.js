/* キャラ選択: 何体もまとめて選ぶ画面 */
function syncMultiPickerCards(){
 if(!pickerMultiMode)return;
 $('pickerContent')?.querySelectorAll('.zk-card[data-char-index]').forEach(b=>{
  const c=chars[Number(b.dataset.charIndex)];
  b.classList.toggle('is-multi-selected',!!c&&pickerMultiMode.selected.has(characterKey(c)));
 });
}
function toggleMultiPickerChar(c){
 if(!pickerMultiMode||!c)return;
 const k=characterKey(c);
 if(pickerMultiMode.selected.has(k))pickerMultiMode.selected.delete(k);
 else pickerMultiMode.selected.set(k,c);
 syncMultiPickerCards();
 renderMultiPickerDeck();
}
function renderMultiPickerDeck(){
 const box=$('pickerDeck');
 if(!box||!pickerMultiMode)return;
 const items=[...pickerMultiMode.selected.values()];
 box.innerHTML=`<div class="pk-multi-head"><span class="pk-multi-count">選択中 <b>${items.length}体</b><small>（クリックで個別選択・マウスドラッグで範囲一括選択）</small></span><div class="pk-multi-actions"><button type="button" class="mini-reset" id="pkMultiSelectVisible">表示中を全選択</button><button type="button" class="mini-reset danger" id="pkMultiClear"${items.length?'':' disabled'}>すべて解除</button><button type="button" class="primary" id="pkMultiConfirm">${esc(pickerMultiMode.confirmLabel||'このキャラで計算開始')}</button></div></div><div class="pk-multi-list" id="pkMultiList"></div>`;
 const list=box.querySelector('#pkMultiList');
 if(!items.length){
  list.innerHTML='<span class="pk-multi-empty">まだキャラが選択されていません</span>';
 }else{
  for(const c of items){
   const chip=document.createElement('button');
   chip.type='button';chip.className='pk-multi-chip';
   chip.title=`${c.name||''}（押すと解除）`;
   chip.innerHTML=`${c.imageUrl?charIconHTML(c,{lazy:true,decorative:true,className:'pk-multi-chip-icon'}):''}<span>${esc(c.name||'')}</span><b>×</b>`;
   chip.onclick=()=>{pickerMultiMode.selected.delete(characterKey(c));syncMultiPickerCards();renderMultiPickerDeck()};
   list.append(chip);
  }
 }
 box.querySelector('#pkMultiSelectVisible').onclick=()=>{
  const filterMode=pickerNav.mode==='filter';
  if(filterMode&&pickerFilter.view==='form')return;
  const list=filterMode?pickerFilter.filtered().map(x=>x.c):[...$('pickerContent').querySelectorAll('.zk-card[data-char-index]')].filter(b=>b.offsetParent).map(b=>chars[Number(b.dataset.charIndex)]);
  for(const c of list)if(c)pickerMultiMode.selected.set(characterKey(c),c);
  syncMultiPickerCards();renderMultiPickerDeck();
 };
 box.querySelector('#pkMultiClear').onclick=()=>{
  pickerMultiMode.selected.clear();syncMultiPickerCards();renderMultiPickerDeck();
 };
 box.querySelector('#pkMultiConfirm').onclick=()=>{
  const m=pickerMultiMode;if(!m)return;
  const result=[...m.selected.values()];
  pickerMultiMode=null;
  $('picker').classList.remove('picker-multi');
  $('picker').hidden=true;
  m.onConfirm?.(result);
 };
}
function bindMultiPickerMarquee(){
 const content=$('pickerContent'),picker=$('picker');
 if(!content||!picker||content.dataset.marqueeBound==='1')return;
 content.dataset.marqueeBound='1';
 new MutationObserver(()=>{
  if(picker.hidden&&pickerMultiMode){
   const m=pickerMultiMode;pickerMultiMode=null;
   picker.classList.remove('picker-multi');
   m.onCancel?.();
  }
 }).observe(picker,{attributes:true,attributeFilter:['hidden']});
 let state=null,suppressClick=false;
 function hitTest(rect){
  const hits=[];
  content.querySelectorAll('.zk-card[data-char-index]').forEach(b=>{
   const r=b.getBoundingClientRect();
   const overlap=r.right>=rect.left&&r.left<=rect.right&&r.bottom>=rect.top&&r.top<=rect.bottom;
   b.classList.toggle('is-marquee-hit',overlap);
   if(overlap)hits.push(b);
  });
  return hits;
 }
 function updateBox(x,y){
  if(!state)return;
  const left=Math.min(state.startX,x),top=Math.min(state.startY,y),right=Math.max(state.startX,x),bottom=Math.max(state.startY,y);
  state.box.style.left=left+'px';state.box.style.top=top+'px';
  state.box.style.width=(right-left)+'px';state.box.style.height=(bottom-top)+'px';
  state.lastX=x;state.lastY=y;
  hitTest({left,top,right,bottom});
 }
 function autoScroll(){
  if(!state?.active)return;
  const cr=content.getBoundingClientRect(),edge=34,y=state.lastY;
  const dy=y<cr.top+edge?-14:y>cr.bottom-edge?14:0;
  if(dy){content.scrollTop+=dy;updateBox(state.lastX,state.lastY)}
  requestAnimationFrame(autoScroll);
 }
 content.addEventListener('pointerdown',e=>{
  if(!pickerMultiMode||e.pointerType!=='mouse'||e.button!==0)return;
  if(e.target.closest('.zk-fav,input,select,textarea,.cf-toolbar,.cf-form'))return;
  state={startX:e.clientX,startY:e.clientY,lastX:e.clientX,lastY:e.clientY,active:false,box:null};
 });
 document.addEventListener('pointermove',e=>{
  if(!state)return;
  if(!state.active){
   if(Math.hypot(e.clientX-state.startX,e.clientY-state.startY)<=6)return;
   state.active=true;
   const box=document.createElement('div');box.className='pk-marquee';
   document.body.append(box);state.box=box;
   document.body.classList.add('pk-marquee-selecting');
   autoScroll();
  }
  e.preventDefault();
  updateBox(e.clientX,e.clientY);
 });
 function endMarquee(e){
  if(!state)return;
  const cur=state;state=null;
  if(!cur.active)return;
  suppressClick=true;setTimeout(()=>suppressClick=false,0);
  const left=Math.min(cur.startX,cur.lastX),top=Math.min(cur.startY,cur.lastY),right=Math.max(cur.startX,cur.lastX),bottom=Math.max(cur.startY,cur.lastY);
  const hits=hitTest({left,top,right,bottom});
  const removeMode=!!e?.altKey;
  for(const b of hits){
   b.classList.remove('is-marquee-hit');
   const c=chars[Number(b.dataset.charIndex)];
   if(!c)continue;
   if(removeMode)pickerMultiMode?.selected.delete(characterKey(c));
   else pickerMultiMode?.selected.set(characterKey(c),c);
  }
  cur.box?.remove();
  document.body.classList.remove('pk-marquee-selecting');
  syncMultiPickerCards();renderMultiPickerDeck();
 }
 document.addEventListener('pointerup',endMarquee);
 document.addEventListener('pointercancel',()=>endMarquee({}));
 content.addEventListener('click',e=>{if(suppressClick){e.preventDefault();e.stopPropagation();suppressClick=false}},true);
}
function openMultiPicker({title='計算するキャラを選択',confirmLabel='このキャラで計算開始',initialChars=[],tabsTop=false,onConfirm,onCancel}={}){
 battlePickHook=null;battlePickKeep=false;
 if(typeof coopPickerTarget!=='undefined')coopPickerTarget=null;
 if($('pickerEnemySection'))$('pickerEnemySection').hidden=true;
 const selected=new Map();
 for(const c of initialChars||[])if(c)selected.set(characterKey(c),c);
 pickerMultiMode={selected,confirmLabel,onConfirm,onCancel};
 pickerRole=null;pickerPurpose='character';
 $('pickerDeck').hidden=false;
 $('picker').classList.toggle('picker-side',!tabsTop);$('picker').classList.add('picker-multi');
 $('pickerTitle').textContent=title;
 $('pickerSearch').value='';
 ensurePickerTools();bindMultiPickerMarquee();
 pickerNav.mode='filter';pickerFilter.view='results';
 renderPicker();renderMultiPickerDeck();
 $('picker').hidden=false;
}
