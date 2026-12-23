/* キャラの絵を掴んで動かす共通部品 */
// キャラ画像のドラッグ&ドロップ(計算機・協力ダメージ計算・協力報告書・お気に入りで共通の部品)
// 掴める/落とせる要素に data-char-drag="種類:番号" を付け、種類ごとの動きを registerCharDrag で登録する。
//   get(id): その枠のキャラ(空なら null) / accepts(id,c,相手の枠): 置けるか / swap(fromId,toId): 同じ種類どうしの入れ替え / place(id,c): 別の種類から置く
// マウスは押したまま少し動かすと、タッチは長押し(約0.35秒)してから動かすと掴める。普通のタップ・クリックは今までどおりキャラ選択を開く。
const charDragKinds={};
function registerCharDrag(kind,handler){charDragKinds[kind]=handler}
(()=>{
  let pending=null,drag=null,suppressClick=false;
  const parse=el=>{const v=el?.dataset.charDrag||'',i=v.indexOf(':');return i<0?null:{el,kind:v.slice(0,i),id:v.slice(i+1)}};
  const allowed=(src,dst)=>{if(!dst||(dst.kind===src.kind&&dst.id===src.id))return null;const h=charDragKinds[dst.kind];if(!h)return null;if(dst.kind===src.kind)return h.swap?(h.accepts?.(dst.id,src.c,src)??true)&&(!src.h.accepts||!h.get(dst.id)||src.h.accepts(src.id,h.get(dst.id),dst)):false;return h.place?(h.accepts?.(dst.id,src.c,src)??true):false};
  const targetAt=(x,y)=>parse(document.elementFromPoint(x,y)?.closest('[data-char-drag]'));
  function clearTarget(){if(!drag?.target)return;drag.target.el.classList.remove('char-drop-target','char-drop-invalid');drag.target=null}
  function begin(p){
    const h=charDragKinds[p.src.kind],c=h?.get(p.src.id);if(!c)return pending=null;
    p.src.c=c;p.src.h=h;drag={src:p.src,target:null,x:p.x,y:p.y,ghost:document.createElement('div')};pending=null;
    drag.ghost.className='char-drag-ghost';applyCharIcon(drag.ghost,c,{decorative:true});
    document.body.append(drag.ghost);document.body.classList.add('char-dragging');p.src.el.classList.add('char-drag-source');
    if(p.src.kind==='temp'){document.body.classList.add('char-dragging-temp');if(innerWidth<=800)$('tempDrawer')?.classList.remove('open')}
    navigator.vibrate?.(15);moveTo(p.x,p.y);autoScroll();
  }
  function moveTo(x,y){
    drag.x=x;drag.y=y;drag.ghost.style.left=x+'px';drag.ghost.style.top=y+'px';
    const t=targetAt(x,y);if(t?.el===drag.target?.el)return;clearTarget();if(!t||t.el===drag.src.el)return;
    const ok=allowed(drag.src,t);if(ok===null)return;drag.target={...t,ok};t.el.classList.add(ok?'char-drop-target':'char-drop-invalid');
  }
  // 端に近づけたら、その位置のスクロールできる欄(なければページ)を少しずつスクロールする
  function autoScroll(){
    if(!drag)return;const edge=48,{x,y}=drag;let el=document.elementFromPoint(x,y),box=null;
    while(el&&el!==document.body){const s=getComputedStyle(el);if(/(auto|scroll)/.test(s.overflowY)&&el.scrollHeight>el.clientHeight){box=el;break}el=el.parentElement}
    const r=box?box.getBoundingClientRect():{top:0,bottom:innerHeight},dy=y<r.top+edge?-12:y>r.bottom-edge?12:0;
    if(dy){if(box)box.scrollTop+=dy;else scrollBy(0,dy);moveTo(x,y)}
    requestAnimationFrame(autoScroll);
  }
  function finish(cancel){
    if(pending){clearTimeout(pending.timer);pending=null}
    if(!drag)return;const {src,target}=drag;clearTarget();drag.ghost.remove();src.el.classList.remove('char-drag-source');document.body.classList.remove('char-dragging','char-dragging-temp');drag=null;
    suppressClick=true;setTimeout(()=>suppressClick=false,0);
    if(cancel||!target?.ok)return;const h=charDragKinds[target.kind];
    if(target.kind===src.kind)h.swap(src.id,target.id);else h.place(target.id,src.c);
  }
  document.addEventListener('pointerdown',e=>{
    if(drag||(e.pointerType==='mouse'&&e.button!==0))return;const src=parse(e.target.closest('[data-char-drag]'));if(!src||!charDragKinds[src.kind]?.get(src.id))return;
    pending={src,x:e.clientX,y:e.clientY,touch:e.pointerType!=='mouse',timer:0};
    if(pending.touch)pending.timer=setTimeout(()=>pending&&begin(pending),350);
  });
  document.addEventListener('pointermove',e=>{
    if(drag){e.preventDefault();moveTo(e.clientX,e.clientY);return}
    if(!pending)return;const far=Math.hypot(e.clientX-pending.x,e.clientY-pending.y)>6;
    if(far&&pending.touch){clearTimeout(pending.timer);pending=null}else if(far){pending.x=e.clientX;pending.y=e.clientY;begin(pending)}
  });
  document.addEventListener('pointerup',()=>finish(false));
  document.addEventListener('pointercancel',()=>finish(true));
  // 掴んでいる間はタッチでページがスクロールしないようにする
  document.addEventListener('touchmove',e=>{if(drag)e.preventDefault()},{passive:false});
  document.addEventListener('contextmenu',e=>{if(pending||drag)e.preventDefault()});
  document.addEventListener('dragstart',e=>{if(e.target.closest?.('[data-char-drag]'))e.preventDefault()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&drag)finish(true)});
  addEventListener('click',e=>{if(suppressClick){e.preventDefault();e.stopPropagation();suppressClick=false}},true);
})();
