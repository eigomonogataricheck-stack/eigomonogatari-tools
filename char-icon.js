/* キャラの絵: 背景・縁・レア度を重ねて表示する共通部品 */
/* キャラアイコンの4層重ね(背景 + キャラ画像 + 属性縁 + レアバッジ) */
const CHAR_ICON_BADGE={N:'normal',R:'rare',CR:'cho_rare',ZR:'chozetsu_rare',伝:'densetsu',MZR:'monzetsu_rare'};
function charAttrIndex(attr){
  if(!attr)return 0;
  let s=Array.isArray(attr)?attr.join(''):String(attr);
  if(s.includes('全'))return 7;
  let f=s.includes('火'),w=s.includes('水'),d=s.includes('風'),n=(f?1:0)+(w?1:0)+(d?1:0);
  if(n>=3)return 7;
  if(n===2)return f&&w?4:w&&d?5:6;
  return f?1:w?2:d?3:0;
}
// 公式の画像URL(図鑑データや古い保存データ)は、サイト内のキャラ画像フォルダ chara/ に読み替える
const charaUrl=u=>String(u??'').replace(/^https:\/\/(?:storage\.googleapis\.com\/)?englishstoryserver\.com\/(?:Icon\/Icon\/Icon|(Card\/Card))(\d+)\.png$/,(m,card,id)=>`chara/${card?'card':'icon'}/${id}.webp`);
// 図鑑の「新キャラ」(my-chars.js)で足したキャラ。番号はこの範囲、絵は共通の1枚
const MY_CHAR_FROM=900001,MY_CHAR_ICON='chara/ui/newchar.svg',isMyChar=id=>Number(id)>=MY_CHAR_FROM&&Number(id)<1e6;
function charIconInfo(c,opts={}){
  let d=c?.details||{},src=opts.src??c?.imageUrl??(isMyChar(c?.id)?MY_CHAR_ICON:c?.id!=null?`chara/icon/${c.id}.webp`:'');
  let attr=opts.attr??d.attribute??c?.attrs??c?.attribute;
  let rare=opts.rare??d.rare??c?.rare??c?.r;
  let ix=charAttrIndex(attr),badge=CHAR_ICON_BADGE[String(rare??'').trim()]||'';
  let name=opts.alt??c?.name??c?.n??'';
  return {src:charaUrl(src),ix,badge,name:String(name||'')};
}
function charIconInnerHTML(c,opts={}){
  if(!c&&!opts.src)return '';
  const {src,ix,badge,name}=charIconInfo(c,opts);
  const load=opts.lazy?' loading="lazy" decoding="async"':' decoding="async"';
  const ref=opts.noReferrer?' referrerpolicy="no-referrer"':'';
  const alt=opts.decorative?'':esc(name);
  let html='';
  if(ix)html+=`<img class="ci-bg" src="tg/miniback${ix}.webp" alt=""${load} draggable="false">`;
  if(src)html+=`<img class="ci-img" src="${esc(src)}" alt="${alt}"${load}${ref} draggable="false">`;
  if(ix)html+=`<img class="ci-waku" src="tg/miniwaku${ix}.webp" alt=""${load} draggable="false">`;
  if(badge)html+=`<img class="ci-badge" src="tg/badge_${badge}_small.webp" alt=""${load} draggable="false">`;
  return html;
}
function charIconHTML(c,opts={}){
  const {ix}=charIconInfo(c,opts);
  const cls=['char-icon-frame',ix?'has-frame':'',opts.className||''].filter(Boolean).join(' ');
  const title=opts.title?` title="${String(opts.title).replace(/[&"<>]/g,m=>({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;'}[m]))}"`:'';
  return `<span class="${cls}"${title}>${charIconInnerHTML(c,opts)}</span>`;
}
function createCharIcon(c,opts={}){
  const el=document.createElement(opts.tag||'span');
  applyCharIcon(el,c,opts);
  if(opts.className)opts.className.split(/\s+/).filter(Boolean).forEach(k=>el.classList.add(k));
  if(opts.title)el.title=opts.title;
  return el;
}
function applyCharIcon(el,c,opts={}){
  if(!el)return;
  el.classList.add('char-icon-frame');
  el.style.backgroundImage='';
  if(!c&&!opts.src){el.classList.remove('has-frame');el.innerHTML='';return}
  const {ix}=charIconInfo(c,opts);
  el.classList.toggle('has-frame',!!ix);
  el.innerHTML=charIconInnerHTML(c,opts);
}
