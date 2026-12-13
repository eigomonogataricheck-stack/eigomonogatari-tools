const $=id=>document.getElementById(id),ATTRS=['火','水','風','火水','水風','風火','全'];
const MATCH={'火':{'火':2/3,'水':1/3,'風':1,'火水':1/2,'水風':2/3,'風火':5/6,'全':2/3},'水':{'火':1,'水':2/3,'風':1/3,'火水':5/6,'水風':1/2,'風火':2/3,'全':2/3},'風':{'火':1/3,'水':1,'風':2/3,'火水':2/3,'水風':5/6,'風火':1/2,'全':2/3},'火水':{'火':5/6,'水':1/2,'風':2/3,'火水':2/3,'水風':7/12,'風火':3/4,'全':2/3},'水風':{'火':2/3,'水':5/6,'風':1/2,'火水':3/4,'水風':2/3,'風火':7/12,'全':2/3},'風火':{'火':1/2,'水':2/3,'風':5/6,'火水':7/12,'水風':3/4,'風火':2/3,'全':2/3},'全':{'火':2/3,'水':2/3,'風':2/3,'火水':2/3,'水風':2/3,'風火':2/3,'全':2/3}};
let chars=[],current=-1,detailOrder=[],pickerRole=null,fromPicker=false,lastDirection=1,selected={attacker:null,defender:null},skillEnabled={attacker:false,defender:false},detailMode=false,lastResult=null,ghostData=null,tempCharacters=[],borrowedSkills={attacker:[],defender:[]},borrowedEnabled={attacker:[],defender:[]},pickerPurpose='character';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let siteToastTimer=0;
function showToast(msg){const el=$('siteToast');if(!el)return;el.textContent=msg;el.hidden=false;clearTimeout(siteToastTimer);siteToastTimer=setTimeout(()=>{el.hidden=true},2200)}
const canon=s=>String(s??'').replace(/火風/g,'風火').replace(/属性/g,'').trim();
const fmt=n=>{n=Math.round((Number(n)||0)*1e6)/1e6;return Number.isInteger(n)?String(n):String(n).replace(/0+$/,'').replace(/\.$/,'')};
/* 凸数ごとの HP / Power(計算機・協力・図鑑の共通部品)。
   ゲームの式(APK の SQL): 凸 k の最大Lv = trunc(基本の最大Lv × (1 + 0.2 × k))、
   Lv の値 = Lv1 の値 + trunc((基本の最大Lv時の値 − Lv1 の値) × (Lv − 1) ÷ (基本の最大Lv − 1))。図鑑の無凸値 = 基本の最大Lv時の値。
   Lv1 の値と基本の最大Lv はデータにないため、図鑑データへの当てはめで「Lv1 = 無凸値の半分(切り捨て)」「基本の最大Lv = 30/40/50/60/99 のどれか」と推定し、
   無凸・完凸の HP と Power が4つとも図鑑と一致する最大Lv を使う(完凸が7凸なら99、6凸は60、5凸は50、4凸は40 を先に試す)。
   どれも一致しないキャラ(約5%)は、無凸と完凸を凸数で等分した目安にする */
const LIMIT_BREAK_LV={4:40,5:50,6:60,7:99},limitBreakFitCache=new WeakMap();
function limitBreakMax(c){let d=c?.details||{},n=Number(d.limitBreak);return Number.isInteger(n)&&n>0&&['hp','limitHp','power','limitPower'].every(k=>d[k]!=null&&Number.isFinite(Number(d[k])))?n:0}
function limitBreakCap(lv,k){return Math.trunc(lv*(1+0.2*k))}
function limitBreakStat(max,lv,cap){let base=Math.floor(max/2);return base+Math.floor((max-base)*(cap-1)/(lv-1))}
// 図鑑の無凸・完凸の値に合う基本の最大Lv(合わなければ 0)
function limitBreakFit(c){if(limitBreakFitCache.has(c))return limitBreakFitCache.get(c);let d=c.details,n=limitBreakMax(c),fit=0;for(let lv of [LIMIT_BREAK_LV[n],99,60,50,40,30,20]){if(!lv)continue;let cap=limitBreakCap(lv,n);if(limitBreakStat(Number(d.hp),lv,cap)===Number(d.limitHp)&&limitBreakStat(Number(d.power),lv,cap)===Number(d.limitPower)){fit=lv;break}}limitBreakFitCache.set(c,fit);return fit}
function limitBreakValue(c,key,k){let d=c.details,n=limitBreakMax(c),max=Number(d[key]),top=Number(d[key==='hp'?'limitHp':'limitPower']),lv=limitBreakFit(c);return lv?limitBreakStat(max,lv,limitBreakCap(lv,k)):Math.round(max+(top-max)*k/n)}
function limitBreakName(k,max){return k===max?`完凸(${k}凸)`:k===0?'無凸':`${k}凸`}
function limitBreakFind(c,key,value){let max=limitBreakMax(c);for(let k=max;k>=0;k--)if(limitBreakValue(c,key,k)===Number(value))return k;return -1}
// 凸を選ぶ <option> 一覧。今の値に合う凸がなければ「手入力」を選んだ状態にする
function limitBreakOptions(c,key,value,{withValue=true,manual=false}={}){let max=limitBreakMax(c),hit=manual?-1:limitBreakFind(c,key,value),out='';for(let k=max;k>=0;k--)out+=`<option value="${k}"${k===hit?' selected':''}>${withValue?`${limitBreakName(k,max)} ${limitBreakValue(c,key,k).toLocaleString()}`:k===max?'完凸':limitBreakName(k,max)}</option>`;return out+`<option value="manual"${hit<0?' selected':''}>手入力</option>`}
let numericFocusScroll=null;
function keepNumericViewport(input){input.addEventListener('focus',()=>{numericFocusScroll={x:scrollX,y:scrollY}});input.addEventListener('blur',()=>{if(!numericFocusScroll)return;let pos=numericFocusScroll;numericFocusScroll=null;requestAnimationFrame(()=>scrollTo(pos.x,pos.y))})}
let activeFloatingSelect=null;
function closeAllSelectMenus(exceptMenu=null){document.querySelectorAll('.coop-styled-select-menu').forEach(menu=>{if(menu===exceptMenu)return;menu.hidden=true;if(menu._home&&menu.parentNode!==menu._home&&menu._home.isConnected)menu._home.append(menu);menu._button?.setAttribute('aria-expanded','false')});document.querySelectorAll('.zk-custom-select-menu').forEach(menu=>{if(menu===exceptMenu)return;menu.classList.remove('open');menu._home?.classList.remove('open');if(menu._home&&menu.parentNode!==menu._home&&menu._home.isConnected)menu._home.append(menu);menu._button?.setAttribute('aria-expanded','false')});document.querySelectorAll('.char-filter .zk-custom-select.open').forEach(host=>{if(exceptMenu&&host===exceptMenu._home)return;host.classList.remove('open');host.querySelector('.zk-custom-select-button')?.setAttribute('aria-expanded','false')});if(!exceptMenu||activeFloatingSelect?.menu!==exceptMenu)activeFloatingSelect=null}
function positionFloatingSelectMenu(button,menu,minWidth=150){if(!button||!menu)return;menu._home=menu._home||menu.parentNode;menu._button=button;if(menu.parentNode!==document.body)document.body.append(menu);activeFloatingSelect={button,menu,minWidth};const place=()=>{if(!button.isConnected||(menu.hidden&&!menu.classList.contains('open'))){closeAllSelectMenus();return}const rect=button.getBoundingClientRect(),vp=window.visualViewport,viewLeft=vp?.offsetLeft||0,viewTop=vp?.offsetTop||0,viewWidth=vp?.width||innerWidth,viewHeight=vp?.height||innerHeight;if(rect.width===0&&rect.height===0||rect.bottom<viewTop||rect.top>viewTop+viewHeight){closeAllSelectMenus();return}const margin=8,gap=5,maxWidth=Math.max(120,viewWidth-margin*2);menu.style.width='max-content';menu.style.maxWidth=`${maxWidth}px`;menu.style.maxHeight='320px';const naturalWidth=Math.ceil(menu.scrollWidth+12),menuWidth=Math.min(maxWidth,Math.max(rect.width,naturalWidth,minWidth));menu.style.width=`${menuWidth}px`;const spaceBelow=Math.max(0,viewTop+viewHeight-rect.bottom-margin-gap),spaceAbove=Math.max(0,rect.top-viewTop-margin-gap),desiredHeight=Math.min(menu.scrollHeight+2,320),openBelow=spaceBelow>=desiredHeight||spaceBelow>=spaceAbove,avail=openBelow?spaceBelow:spaceAbove,maxHeight=Math.max(Math.min(desiredHeight,avail),Math.min(desiredHeight,120));menu.style.maxHeight=`${Math.floor(maxHeight)}px`;const finalHeight=Math.min(menu.scrollHeight+2,maxHeight);let top=openBelow?rect.bottom+gap:rect.top-finalHeight-gap;top=Math.min(Math.max(viewTop+margin,top),Math.max(viewTop+margin,viewTop+viewHeight-finalHeight-margin));const left=Math.min(Math.max(viewLeft+margin,rect.left),viewLeft+viewWidth-menuWidth-margin);menu.style.left=`${Math.round(left)}px`;menu.style.top=`${Math.round(top)}px`};requestAnimationFrame(place)}
function bindOverlayBackdropClose(overlay,onClose){if(!overlay||overlay.dataset.backdropCloseBound)return;overlay.dataset.backdropCloseBound='1';let downOnBackdrop=false;overlay.addEventListener('pointerdown',e=>{downOnBackdrop=e.target===overlay});overlay.addEventListener('click',e=>{if(downOnBackdrop&&e.target===overlay){downOnBackdrop=false;onClose(e)}else downOnBackdrop=false})}
document.addEventListener('click',e=>{if(!e.target.closest?.('.coop-styled-select,.coop-styled-select-menu,.zk-custom-select,.zk-custom-select-menu'))closeAllSelectMenus()});
window.addEventListener('resize',()=>{if(activeFloatingSelect)positionFloatingSelectMenu(activeFloatingSelect.button,activeFloatingSelect.menu,activeFloatingSelect.minWidth)});
window.addEventListener('scroll',e=>{if(activeFloatingSelect&&!activeFloatingSelect.menu.contains(e.target))positionFloatingSelectMenu(activeFloatingSelect.button,activeFloatingSelect.menu,activeFloatingSelect.minWidth)},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&activeFloatingSelect)closeAllSelectMenus()});
function calculatorSyncStyledSelect(select){if(!select)return;let host=select.closest('.calculator-styled-select');if(!host){host=document.createElement('span');host.className='calculator-styled-select coop-styled-select';select.parentNode.insertBefore(host,select);host.append(select);let button=document.createElement('button');button.type='button';button.className='calculator-styled-select-button coop-styled-select-button';button.setAttribute('aria-haspopup','listbox');button.setAttribute('aria-expanded','false');let menu=document.createElement('span');menu.className='calculator-styled-select-menu coop-styled-select-menu';menu.hidden=true;menu._home=host;menu._button=button;host._menu=menu;host.append(button,menu);button.onclick=event=>{event.preventDefault();event.stopPropagation();let open=menu.hidden;closeAllSelectMenus(open?menu:null);menu.hidden=!open;button.setAttribute('aria-expanded',String(open));if(open)positionFloatingSelectMenu(button,menu,150);else closeAllSelectMenus()}}let button=host.querySelector('.calculator-styled-select-button'),menu=host._menu||host.querySelector('.calculator-styled-select-menu'),selected=select.selectedOptions[0];button.textContent=selected?.textContent||'';menu.innerHTML='';[...select.options].forEach(option=>{let item=document.createElement('button');item.type='button';item.className='coop-styled-select-option';item.textContent=option.textContent;item.setAttribute('aria-selected',String(option.value===select.value));item.onclick=event=>{event.preventDefault();event.stopPropagation();select.value=option.value;closeAllSelectMenus();calculatorSyncStyledSelect(select);select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}))};menu.append(item)})}
function calculatorEnhanceSelects(){let page=$('page-calculator');if(!page)return;page.querySelectorAll('select').forEach(select=>'switch' in select.dataset?uiBuildSwitch(select):calculatorSyncStyledSelect(select));page.querySelectorAll('input[type=checkbox][data-switch]').forEach(uiBuildSwitch)}
/* 2択の切替スイッチ(図鑑の「含む/一致」と同じ形)。元の select / checkbox は隠して残し、値と計算処理はそのまま使う */
/* 計算機の見出し(攻撃キャラ/攻撃対象キャラ)は省略せず全文を出す。どちらかの見出しがボタンと1行に収まらないときは、両方のカードでボタンを下の行へ回し、画像の位置をそろえる */
function syncFighterTitles(){const titles=[...document.querySelectorAll('#page-calculator .fighter-title')];if(!titles.length||!titles[0].clientWidth)return;titles.forEach(t=>t.classList.remove('is-stacked'));const stack=titles.some(t=>t.scrollWidth>t.clientWidth+1);titles.forEach(t=>t.classList.toggle('is-stacked',stack))}
function watchFighterTitles(){const battle=document.querySelector('#page-calculator .battle');if(battle&&'ResizeObserver' in window)new ResizeObserver(syncFighterTitles).observe(battle);syncFighterTitles()}
function uiSwitchChoices(control){if(control.type==='checkbox')return control.dataset.switch.split('/').map((text,i)=>({value:i===0,text}));return [...control.options].map(o=>({value:o.value,text:o.textContent}))}
function uiBuildSwitch(control){if(control.uiSwitch)return;const box=document.createElement('span');box.className='ui-switch';box.setAttribute('role','radiogroup');for(const choice of uiSwitchChoices(control)){const b=document.createElement('button'),m=String(choice.text).match(/^(.*?)[（(](.*)[）)]$/);b.type='button';b.setAttribute('role','radio');b.dataset.value=String(choice.value);b.innerHTML=m?`${esc(m[1])}<small>${esc(m[2])}</small>`:esc(choice.text);b.onclick=e=>{e.preventDefault();if(control.type==='checkbox')control.checked=choice.value;else control.value=choice.value;control.dispatchEvent(new Event('input',{bubbles:true}));control.dispatchEvent(new Event('change',{bubbles:true}));uiSyncSwitch(control)};box.append(b)}const hide=control.closest('[data-switch-hide]')||control.closest('.calculator-self-checkbox-control')||control;hide.classList.add('ui-switch-native');hide.after(box);control.uiSwitch=box;uiSyncSwitch(control)}
function uiSyncSwitch(control){const current=String(control.type==='checkbox'?control.checked:control.value);control.uiSwitch?.querySelectorAll('button').forEach(b=>{const on=b.dataset.value===current;b.classList.toggle('active',on);b.setAttribute('aria-checked',String(on))})}
function calculatorRefreshStyledSelects(){document.querySelectorAll('#page-calculator select,#page-calculator input[data-switch]').forEach(select=>{if(select.uiSwitch){uiSyncSwitch(select);return}let button=select.closest('.calculator-styled-select')?.querySelector('.calculator-styled-select-button');if(button)button.textContent=select.selectedOptions[0]?.textContent||''})}
addEventListener('DOMContentLoaded',init);
function init(){setupCharacterFilters();loadTemporaryCharacters();ATTRS.forEach(a=>{$('attackerAttribute').add(new Option(a,a));$('defenderAttribute').add(new Option(a,a))});for(let n=0;n<=10;n++)$('survivalTurns').add(new Option(`${n}ターン（×1.3^${n}）`,n));calculatorEnhanceSelects();keepNumericViewport($('attackerPower'));keepNumericViewport($('defenderHp'));makeFields('attackBuffFields','attackBuffRate','追加攻撃力増加',4);makeFields('extraHitFields','extraHit','追加連撃効果',3,'回');makeFields('cutRateFields','cutRate','追加軽減率',6);makeFields('extraHealFields','extraHeal','追加回復効果',3);bind();bindPageHelp();watchFighterTitles();document.querySelectorAll('#page-coop input[type=checkbox][data-switch]').forEach(uiBuildSwitch);loadCalculatorPrefs();syncPageFromUrl();window.addEventListener('hashchange',syncPageFromUrl);window.addEventListener('popstate',syncPageFromUrl);loadData();calculate()}
function makeFields(box,prefix,label,count,unit='%'){for(let i=1;i<=count;i++){let l=document.createElement('label');l.hidden=i>1;l.textContent=`${label}${i}（${unit}）`;let q=document.createElement('input');q.type='number';q.step='any';q.inputMode='decimal';keepNumericViewport(q);q.id=prefix+i;q.placeholder=i===1?(prefix==='extraHit'?'例: 5':'例: 80'):'';q.oninput=()=>{progress(prefix,count);calculate()};l.append(q);$(box).append(l)}}
function fieldCount(prefix){return prefix==='attackBuffRate'?4:prefix==='extraHit'||prefix==='extraHeal'?3:6}
function progress(prefix,count=fieldCount(prefix)){for(let i=2;i<=count;i++){let q=$(prefix+i),prev=$(prefix+(i-1)),show=prev.value!==''&&Number(prev.value)!==0;q.parentElement.hidden=!show;if(!show)q.value=''}}
function bind(){setSidebarOpen(false);$('moreToggle').onclick=e=>{e.stopPropagation();let s=$('moreSheet');s.hidden=!s.hidden;$('moreToggle').setAttribute('aria-expanded',String(!s.hidden))};document.addEventListener('click',e=>{if(!e.target.closest('#moreSheet'))closeMoreSheet()});$('menuToggle').onclick=toggleMenu;PC_MENU.addEventListener?.('change',syncMenuToggle);syncMenuToggle();document.addEventListener('click',e=>{if($('sidebar').classList.contains('open')&&!e.target.closest('#sidebar,#menuToggle'))setSidebarOpen(false)});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('sidebar').classList.contains('open')){setSidebarOpen(false);$('menuToggle').focus()}});['answerSpeed','selfMode','questionLevel'].forEach(id=>$(id).addEventListener('change',saveCalculatorPrefs));document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>showPage(b.dataset.page));$('attackerPicker').onclick=()=>openPicker('attacker','character');$('defenderPicker').onclick=()=>openPicker('defender','character');$('zkSearch').oninput=renderZukan;$('pickerSearch').oninput=renderPicker;document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{closeAllSelectMenus();$(b.dataset.close).hidden=true});bindOverlayBackdropClose($('picker'),()=>{closeAllSelectMenus();$('picker').hidden=true});bindOverlayBackdropClose($('detail'),()=>{closeAllSelectMenus();$('detail').hidden=true});document.querySelectorAll('#detailActions button').forEach(b=>b.onclick=()=>choose(b.dataset.role));$('detailPrev').onclick=()=>move(-1);$('detailNext').onclick=()=>move(1);$('tempToggle').onclick=()=>$('tempDrawer').classList.toggle('open');$('tempClearSelected').onclick=removeSelectedTemporary;$('tempClearAll').onclick=clearAllTemporary;if($('detailTemp'))$('detailTemp').onclick=toggleCurrentTemporary;$('attackerBorrowSkill').onclick=()=>openPicker('attacker','skill');$('defenderBorrowSkill').onclick=()=>openPicker('defender','skill');$('swap').onclick=swap;$('attackerSkillBtn').onclick=()=>toggleSkill('attacker');$('defenderSkillBtn').onclick=()=>toggleSkill('defender');['attackerPower','defenderHp','attackerAttribute','defenderAttribute','answerSpeed','selfMode','attackerEvent','defenderEvent','questionLevel','survivalTurns','allAttack'].forEach(id=>$(id).oninput=calculate);$('downloadResult').onclick=downloadResult;$('resetAll').onclick=resetAll;$('calcLevel').onclick=e=>{const b=e.target.closest('[data-level]');if(b)setCalcLevel(b.dataset.level)};for(let r of ['attacker','defender'])$(r+'LimitBreak').onchange=()=>chooseLimitBreak(r);syncDetailMode();for(let r of ['attacker','defender']){$(r+'ResetExceptCharacter').onclick=()=>resetExceptCharacter(r);$(r+'RemoveCharacter').onclick=()=>removeCharacter(r)}let confirmKeyDown=false;window.addEventListener('keydown',e=>{if(!$('zimgView').hidden){if(e.key==='Escape')$('zimgView').hidden=true;return}if($('detail').hidden||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||document.activeElement?.isContentEditable||e.repeat)return;let k=e.key.toLowerCase(),dir=0;if(k==='a'||k==='j'||e.key==='ArrowLeft')dir=-1;else if(k==='d'||k==='k'||e.key==='ArrowRight')dir=1;else if(e.key==='Enter'||e.key===' '){if(confirmKeyDown)return;confirmKeyDown=true;dir=lastDirection}else if(e.key==='Escape'){$('detail').hidden=true;return}if(dir){e.preventDefault();e.stopPropagation();move(dir)}},true);window.addEventListener('keyup',e=>{if(e.key==='Enter'||e.key===' ')confirmKeyDown=false},true)}
// 左のメニュー: スマホ・タブレットでは≡で引き出しを開閉、PCでは≡で「文字あり」と「アイコンだけ」を切り替えて覚えておく
const PC_MENU=matchMedia('(min-width:1000px)');
function closeMoreSheet(){let s=$('moreSheet');if(!s)return;s.hidden=true;$('moreToggle')?.setAttribute('aria-expanded','false')}
function setSidebarOpen(open){$('sidebar').classList.toggle('open',open);syncMenuToggle()}
function toggleMenu(){if(!PC_MENU.matches){setSidebarOpen(!$('sidebar').classList.contains('open'));return}let collapsed=document.documentElement.classList.toggle('sidebar-collapsed');try{localStorage.setItem('eigoSidebarCollapsed',collapsed?'1':'0')}catch{}syncMenuToggle()}
function syncMenuToggle(){let collapsed=document.documentElement.classList.contains('sidebar-collapsed'),open=PC_MENU.matches?!collapsed:$('sidebar').classList.contains('open');$('menuToggle').setAttribute('aria-expanded',String(open));$('menuToggle').setAttribute('aria-label',open?'メニューを閉じる':'メニューを開く');document.querySelectorAll('#sidebar [data-page]').forEach(b=>{if(PC_MENU.matches&&collapsed)b.title=b.textContent.trim();else b.removeAttribute('title')})}
const SITE_TITLE='英語物語ツール(非公式)';
const PAGE_TITLES={calculator:'ダメージ計算機',zukan:'キャラ図鑑',battle:'仮想対戦',guide:'対戦の遊び方',coop:'協力ダメージ計算','coop-report':'協力報告書作成',help:'仕様詳細',migration:'データ移行',feedback:'意見箱'};
function resolvePageFromUrl(){const q=new URLSearchParams(location.search).get('page');if(q&&PAGE_TITLES[q])return{page:q,anchor:''};const h=location.hash.replace(/^#/,'');if(PAGE_TITLES[h])return{page:h,anchor:''};if(h.startsWith('guide-'))return{page:'guide',anchor:h};return{page:'calculator',anchor:''}}
function syncPageFromUrl(){const{page,anchor}=resolvePageFromUrl();showPage(page,{skipUrl:true});if(anchor)requestAnimationFrame(()=>{const el=document.getElementById(anchor);if(el){el.closest('details')?.setAttribute('open','');el.scrollIntoView()}})}
function showPage(n,opts){if(!PAGE_TITLES[n])return;closeMoreSheet();$('moreToggle')?.classList.toggle('active',['battle','guide','help','migration','feedback'].includes(n));if(n==='battle')openBattle();if(n==='guide')window.openBattleTutorial?.();document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id==='page-'+n));document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===n));setSidebarOpen(false);document.title=n==='calculator'?`${SITE_TITLE}｜ダメージ計算機・キャラ図鑑・協力計算・仮想対戦`:`${PAGE_TITLES[n]}｜${SITE_TITLE}`;if(!opts?.skipUrl){const target=location.pathname+(n==='calculator'?'':'#'+n);if(location.pathname+location.search+location.hash!==target)try{history.pushState(null,'',target)}catch{if(n!=='calculator')location.hash=n}}}
async function loadData(){try{let r=await fetch('zukan_beta.json',{cache:'no-cache'}).then(x=>{if(!x.ok)throw Error(x.status);return x.json()});chars=Array.isArray(r)?r:(r.characters||[]);if(!chars.length)throw Error('charactersが空です');chars.forEach(c=>{if(c.imageUrl)c.imageUrl=charaUrl(c.imageUrl)});$('zkStatus').textContent='';initZukanAdvancedFilters();renderZukan();renderTemporaryCharacters();renderPickerTemporary();if(typeof hydrateCoopState==='function')hydrateCoopState()}catch(error){chars=[];$('zkStatus').textContent='図鑑データを読み込めません';console.error(error)}}
function results(q=''){q=String(q).normalize('NFKC').replace(/[\s　]+/g,'').toLowerCase();return chars.map((c,i)=>({c,i})).filter(x=>!q||String(x.c.name||'').normalize('NFKC').replace(/[\s　]+/g,'').toLowerCase().includes(q))}
/* 各ページの「使い方」ボタンで開く短い説明。詳しい仕様は「仕様詳細」ページ(catalog.js の renderComprehensiveHelp) */

// 仮想対戦は重いモデルデータを使うため、ページを最初に開いたときに読み込む(共通の battle-roster / models / compat は1回だけ共有読込)
let battleLoading=null,diagLoading=null,compatWasmPromise=null;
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
  await loadScriptOnce('battle-ui.js?v=20261208-ch1');
  window.initBattle();
 })().catch(e=>{console.error(e);battleLoading=null;app.textContent=phase==='wasm'?'仮想対戦の WebAssembly エンジンを読み込めませんでした（'+(e&&e.message?e.message:String(e))+'）。通信環境や対応ブラウザを確認し、ページを再読み込みしてください。':'仮想対戦を読み込めませんでした。ページを再読み込みしてください'});
}
const PAGE_HELP={
 battle:{title:'仮想対戦の使い方',steps:[
  '「キャラ選択」で、A・Bそれぞれのチームのデッキ(最大5体)を組みます。「人数」でチームの人数(1〜5人)を変えられます。リーダーは各チームの先頭(A1 / B1)です。',
  'キャラの枠(＋や画像)を押すと、図鑑と同じキャラ選択画面が開きます。分類などのタブの右に、そのプレイヤーのデッキが出たままなので、続けて選べます。デッキの枠を押してから新しいキャラを押すと、その枠のキャラと入れ替わります。×で外しても、後ろのキャラは詰めません。選び終わったら、右上の×で閉じます。',
  'ドラッグ&ドロップで、枠どうしの入れ替え(同じデッキ内・別のデッキとの行き来)ができます。キャラ選択画面でも、デッキの枠どうしの入れ替えや、一覧(またはお気に入り)のキャラを枠へ置くことができます。同じキャラ・伝2体は、同じデッキに入れられません。',
  '「キャラ生成」は、縛り(全・火・水・風・火水・水風・火風)と縛りコストを選んで、全員のデッキを実際の対戦データをもとに自動で作ります。押すたびに別のデッキになります。「環境再現」では、周りのデッキの使用率(強いデッキ・25:75など。「実データ」は対戦データ)を選べます。各プレイヤーの「自動生成」は、周りのデッキが5体そろっている人がいれば、それに対して相性AIが全キャラから一番点数の高いデッキを探します(周りの9人がそろっていれば、最大30秒かけて探し直します)。いなければ、その人だけ作り直します。',
  '各プレイヤーの「レベル」(問題レベル)と「自力×1.2」、各キャラの「補正」(イベント補正のON / OFF)を、実際の対戦に合わせます。',
  '「この編成で対戦を始める」を押すと「戦闘」に移ります。',
  'スキル: キャラの画像を押すと、そのターンにスキルを使う / 使わないが切り替わります。画像の右上の数字は、スキルが使えるようになるまでのターンです(0なら使えます)。',
  '狙う相手: キャラの画像を押したまま、相手のキャラまでドラッグして離します。相手以外で離すと解除されます。',
  '順番: 画像の下の「スキル順」「攻撃順」を押すたびに、1番目 → 2番目 → … → 未設定(―)と切り替わります。同じチームの中で番号は重なりません。未設定のキャラは、番号を付けたキャラのあとに左から順に動きます。何も設定しなければ、全員が左から順に動きます。',
  '回答: いちばん下のボタンで、回答の結果(Excellent回答 / Correct回答 / 半誤答 / 完全誤答)を切り替えます。',
  '決めたら「ターン実行」です。「自動で決める」はスキル・狙い・順番を自動で決め、「決着まで自動操作」は決着がつくまで自動で進めます。「1ターン戻す」「やり直す」で戻れます。',
  '「計算履歴」で、ターンごとのダメージ計算の内訳を確認できます。「テキストでコピー」で、文章として持ち出せます。'],
  tips:['対戦のルールから知りたいときは、見出しの右の「はじめての方へ」(対戦の遊び方)を見てください。','「演出」は攻撃やスキルの演出、「着弾エフェクト」は着弾時のダメージエフェクト、「高速対戦」は実機の特別ルール「高速」と同じくスキル演出を省く設定で、それぞれ ON / OFF を切り替えます。「視点切替」で手前に出すチームを入れ替えられ、「スキル確認」「効果」で各キャラのスキルや、かかっている効果を確認できます。','ゲームの実際の対戦と同じ結果になるとは限りません(独自の調査にもとづく再現です)。編成と対戦の途中経過はこの端末に保存され、次に開いたときに続きから再開できます。']},
 calculator:{title:'ダメージ計算機の使い方',steps:[
  '「攻撃キャラ」と「攻撃対象キャラ」の枠を押してキャラを選びます。Power(攻撃キャラ)・HP(攻撃対象キャラ)と属性が自動で入ります(Power・HPは完凸の値)。',
  '凸数・イベント補正・解答結果(Excellent / Correct / 2回目で正解)・自力モード・問題レベルを、実際の対戦に合わせて切り替えます。キャラを選び直すと、イベント補正は「なし」に戻ります。',
  'ゆるスキルを使うときは「スキル使用」を押します(押さないとスキルは計算に入りません)。ほかのキャラのスキルも重ねたいときは「他キャラのスキルを追加」で選び、その行の「スキル使用」を押します。',
  '予想ダメージ欄で結果を見ます。確定撃破は必ず倒せる(いちばん低いダメージでも倒せる)、乱数撃破は運しだい、撃破不可は倒せない、という意味です。下のバーは相手のHPで、緑は必ず残る分、黄は運しだいの分、暗い所は必ず減る分です。'],
  tips:['上の「まとめて計算」では、攻撃キャラと攻撃対象をそれぞれ何体でも選び(「キャラをまとめて選ぶ」を押し、押す・なぞる・スマホは長押ししてからなぞる・PCはShiftで範囲、最後に「完了」)、攻撃キャラ1体の1回の攻撃で各攻撃対象を倒せるかを ○(確定撃破)△(乱数撃破)×(撃破不可)の表で見られます。表の縦が攻撃キャラ、横が攻撃対象です。自力モード・解答結果・問題レベル・追加攻撃力増加・追加軽減率は「一括設定」で全員に掛かり、結果は「この結果を保存」で残せます(件数の上限なし)。凸数・補正・スキルはキャラごとに選びます。スキルはそのキャラにだけ効きます。「ターン0スキル発動」は必要ターン0のスキルをその側の全員まとめて発動します(もう一度押すと解除)。表の○△×を押すと予想ダメージが出ます。一括設定は「閉じる」でたためます。','スキル以外で受けている攻撃力アップや軽減は、「追加攻撃力増加」「追加軽減率」に%で入れます。','キャラを選ぶと「凸数」で無凸〜完凸を選べます(初めは完凸)。Power / HP と属性は「詳細」にすると表示され、数値を直接打ち直せます。','上の切替で「簡易」を選ぶとキャラ画像と予想ダメージだけになります(画像を押すとキャラを変更。凸・スキルなどの入力はそのまま効きます)。「詳細」を選ぶと、Power / HP・属性の欄と、生存補正・全体攻撃・追加連撃・追加回復と、幽霊攻撃への耐久が使えます。','「キャラ以外リセット」はキャラとPower/HP・属性・イベント補正を残して他を戻し、「キャラ削除」はキャラごと消します。','「計算結果を保存」すると計算履歴に残り、「計算機に反映」で入力を戻せます。','キャラ画像はドラッグで動かせます(スマホは長押ししてから動かす)。攻撃キャラと攻撃対象キャラの間で動かすと入れ替わり、「他キャラのスキル」の欄に置くとそのキャラのスキルを追加します。']},
 zukan:{title:'キャラ図鑑の使い方',steps:[
  '最初は「絞り込み」でキャラが一覧に出ます。右下の「絞り込み設定」で「基本条件」「分類」「スキル条件」の条件を選び、下で並び順(降順・昇順)を決めて「この条件でキャラを表示」を押します。',
  '「分類」では、上の段で大分類と中分類、下の段で小分類を選ぶとキャラが並びます。「一覧」を押すと、全分類を見渡して選べます。',
  '「キャラ名で検索」では、名前の一部を入れると該当するキャラが分類ごとに出ます。',
  'キャラを押すと詳細(HP・Power・ゆるスキルなど)が開きます。キャラ画像の右上の♡を押すと、お気に入りに入ります。'],
  tips:['詳細画面は ← →(A・D、J・K でも可)で前後のキャラへ移り、Esc で閉じます。','詳細画面の「図鑑風の画像を見る」で、ゲームの図鑑に似せた画像が小窓に出ます。分類の道筋の横の「この分類の図鑑風画像を保存」で、まとめて保存できます。','詳細画面の「凸数」で、無凸〜完凸のHP・Powerを切り替えて見られます(途中の凸は、ゲームの式に図鑑の値を当てはめた推定値)。','絞り込みは、同じ項目の中で複数選ぶと「どれか」、別の項目どうしは「すべて」に当てはまるキャラが出ます。','キャラ画像の右上の♡を押すとお気に入りに登録(♥)、もう一度押すと解除できます。','お気に入りのキャラは右上の「お気に入り」と、各ページのキャラ選択から呼び出せます。「お気に入り」のキャラ画像は、各ページのキャラの枠へドラッグしても置けます。']},
 coop:{title:'協力ダメージ計算の使い方',steps:[
  'ページは「敵キャラ」「味方デッキ」「記録」のタブに分かれています。上のタブでいつでも行き来できます。',
  '「敵キャラ」で敵を入れます。1〜5層の左・真ん中・右(全部で15枠)を押して敵キャラを選ぶと、属性とHP(無凸HP×層の倍率)が自動で決まります。入れ終わったら「次へ：味方デッキ」を押します。',
  '「味方デッキ」の上の操作欄で、「自力」(自力/他力)と「問題レベル」を実際のプレイに合わせます。全員の火力に掛かります。',
  '味方デッキを入れます。デッキは協力に参加する人ごとの5体で、1枠目が1層、2枠目が2層…と同じ番号の層を攻撃します。1つ入れると次のデッキ欄が出ます(最大5デッキ)。',
  '画面の下の「予想結果」に結果が出ます。確定撃破ならどの出撃順・狙い方でも全滅、ランダム撃破なら出撃順や狙う敵しだい、撃破不可なら全滅できません。「詳しく見る」で各層のダメージ・スキルや失敗例を確認できます。'],
  tips:['ランダム撃破・撃破不可のときは、失敗する層が「撃破不可(何層目)」の形で表示されます。','味方の2〜5枠目に選べるのは、攻撃力アップ・連撃・全体攻撃・短縮のスキルを持つキャラだけです。キャラ選択の「ドロップキャラ」から、敵として入れたキャラも選べます。','各キャラの右上の×で、その枠のキャラを外せます。','キャラ画像はドラッグで動かせます(スマホは長押ししてから動かす)。敵どうし・味方どうしは入れ替わります。置けない枠は赤い点線になります。','各キャラの「スキル確認」で、その枠に掛かっているスキル(他の枠・他のデッキから受けているものを含む)を確認できます。','「デッキ1のみ自動入力」は、各層の真ん中の敵キャラをデッキ1の1〜5枠に入れます。','「詳細モード」をONにすると、敵の無凸HP・属性を手入力でき、味方のPowerを凸数で選べ(「手入力」で数値も入れられます)、「デッキ提案」(空いている枠を自動で探す機能)が使えます。「計算開始」を押すと「通常計算」か「通常ゆる限定モード」を選べます。提案デッキは計算が終わると「味方デッキ」の下に出ます。提案デッキのキャラを長押し(PCは右クリックでも)するとすぐ除外し、そのキャラを使わないデッキだけになります。「除外中」から戻せます。除外したキャラは次の提案でも使いません。提案デッキと枠別キャラ使用数は、次に「デッキ提案」を押すまで残ります(不要なら「表示を消す」)。','「記録」タブの「今の敵とデッキを記録」で、敵と入力中のデッキを記録データに残せます。各記録の「現在に反映」で呼び出すと、「味方デッキ」に戻ります。']},
 'coop-report':{title:'協力報告書作成の使い方',steps:[
  '「列」「行」の − ＋ で、マスの数を決めます(最初は3列5行、最大12列20行)。「数字の位置」ボタンで数値欄を画像の下側・右側で切り替え、「サイズ」バーで全体の大きさを5%ずつ(50%〜150%)調整できます。',
  '各マスの画像の部分を押してキャラを選び、数値欄に数値を入れます。',
  '消したいときは右上の「削除」を押します。各マスの削除ボタンと「全削除」が出ます。「削除終了」で元に戻ります。'],
  tips:['入力した内容と列・行・数字の位置・サイズは、このブラウザーに自動で保存されます。','列・行を減らしても、キャラの位置(何行目・何列目)は変わりません。表の外に出たマスは、増やし直すと元の位置に戻ります。','でき上がった表は、端末のスクリーンショットで共有してください。','キャラ画像はドラッグで別のマスへ動かせます(スマホは長押ししてから動かす)。数値も一緒に入れ替わります。']},
 migration:{title:'データ移行の使い方',steps:[
  '今まで使っていたブラウザーでこのページを開き、「移行コードを発行」→「コードをコピー」を押します。',
  'コピーしたコードを、メモやメッセージなどで新しい端末・ブラウザーへ送ります。コードが長くてメッセージで切れるときは、「ファイルに保存」でできたファイルを送ります。',
  '新しいブラウザーでこのページを開き、コードを貼り付けるか「ファイルから読み込む」でファイルを選び、「データを取り込む」を押します。確認のあと、ページが読み込み直されます。'],
  tips:['以前に発行した EIGO1- から始まるコードも、そのまま取り込めます。','取り込むと、移行先にある同じ種類のデータは上書きされます。','移行コードには保存データがそのまま入っているので、他の人には渡さないでください。']}
};
function openPageHelp(page){const d=PAGE_HELP[page];if(!d)return;$('pageHelpTitle').textContent=d.title;$('pageHelpSteps').replaceChildren(...d.steps.map(t=>{const li=document.createElement('li');li.textContent=t;return li}));const tips=$('pageHelpTips');tips.replaceChildren(...(d.tips||[]).map(t=>{const p=document.createElement('p');p.textContent=t;return p}));tips.hidden=!d.tips?.length;const sheet=$('pageHelp');sheet.hidden=false;showHelpSlides(page);sheet.querySelector('.close-button').focus()}
function closePageHelp(){$('pageHelp').hidden=true}
/* 画面の画像を左右にめくる(画像と一言は help/slides.js。撮り直しは docs/help撮影) */
function showHelpSlides(page){const list=(typeof HELP_SLIDES==='object'&&HELP_SLIDES[page])||[],box=$('helpSlides'),track=$('helpTrack'),dots=$('helpDots');box.hidden=!list.length;$('pageHelpText').open=!list.length;
 track.replaceChildren(...list.map((s,i)=>{const f=document.createElement('figure'),img=document.createElement('img'),cap=document.createElement('figcaption');img.src=`help/${s.img}?v=${HELP_SLIDES_VERSION}`;img.alt=s.text;img.loading=i?'lazy':'eager';img.width=s.w||750;img.height=s.h||840;const num=document.createElement('span'),txt=document.createElement('span'),note=document.createElement('span');num.className='help-slide-num';num.textContent=`${i+1} / ${list.length}`;txt.className='help-cap';txt.textContent=s.text;note.className='help-cap-note';note.textContent=s.note||'';cap.append(num,txt,note);f.append(img,cap);return f}));
 dots.replaceChildren(...list.map((s,i)=>{const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',`${i+1}枚目`);b.onclick=()=>track.scrollTo({left:i*track.clientWidth,behavior:'smooth'});return b}));
 const at=()=>Math.round(track.scrollLeft/(track.clientWidth||1)),mark=()=>{const n=at();[...dots.children].forEach((b,i)=>b.setAttribute('aria-current',String(i===n)));box.querySelector('[data-slide="-1"]').disabled=n<=0;box.querySelector('[data-slide="1"]').disabled=n>=list.length-1};
 track.onscroll=mark;box.querySelectorAll('[data-slide]').forEach(b=>b.onclick=()=>track.scrollTo({left:(at()+Number(b.dataset.slide))*track.clientWidth,behavior:'smooth'}));track.scrollLeft=0;mark()}
function bindPageHelp(){document.addEventListener('click',e=>{const go=e.target.closest('[data-go]');if(go){showPage(go.dataset.go);scrollTo(0,0);return}const open=e.target.closest('[data-help]');if(open){openPageHelp(open.dataset.help);return}if(e.target.closest('[data-help-close]'))closePageHelp();const sheetClose=e.target.closest('.cat-sheet-close');if(sheetClose)sheetClose.closest('.picker-category-sheet').hidden=true});document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(!$('pageHelp').hidden){closePageHelp();return}const sheet=[...document.querySelectorAll('.picker-category-sheet')].find(x=>!x.hidden);if(sheet)sheet.hidden=true});$('pageHelpMore').onclick=()=>{closePageHelp();showPage('help');scrollTo(0,0)}}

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
function charIconInfo(c,opts={}){
  let d=c?.details||{},src=opts.src??c?.imageUrl??(c?.id!=null?`chara/icon/${c.id}.webp`:'');
  let attr=opts.attr??d.attribute??c?.attrs??c?.attribute;
  let rare=opts.rare??d.rare??c?.rare??c?.r;
  let ix=charAttrIndex(attr),badge=CHAR_ICON_BADGE[String(rare??'').trim()]||'';
  let name=opts.alt??c?.name??c?.n??'';
  return {src:charaUrl(src),ix,badge,name:String(name||'')};
}
function charIconInnerHTML(c,opts={}){
  if(!c&&!opts.src)return '';
  const {src,ix,badge,name}=charIconInfo(c,opts);
  const escA=s=>String(s??'').replace(/[&"<>]/g,m=>({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;'}[m]));
  const load=opts.lazy?' loading="lazy" decoding="async"':' decoding="async"';
  const ref=opts.noReferrer?' referrerpolicy="no-referrer"':'';
  const alt=opts.decorative?'':escA(name);
  let html='';
  if(ix)html+=`<img class="ci-bg" src="tg/miniback${ix}.webp" alt=""${load} draggable="false">`;
  if(src)html+=`<img class="ci-img" src="${escA(src)}" alt="${alt}"${load}${ref} draggable="false">`;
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
registerCharDrag('calc',{get:r=>selected[r]||null,swap:()=>swap(),place:(r,c)=>setCharacter(r,c)});
registerCharDrag('calc-borrow',{get:()=>null,accepts:(r,c)=>pickerSkillAllowed(c,'skill',r),place:(r,c)=>addBorrowedSkill(r,c)});
registerCharDrag('temp',{get:key=>chars.find(c=>characterKey(c)===key)||null});
/* 対戦AIのしくみ: 目次から開く・すべて開く/閉じる */
document.addEventListener('click',e=>{let l=e.target.closest('[data-ai-open]');if(l){e.preventDefault();let d=document.getElementById(l.dataset.aiOpen);if(d){d.open=true;d.scrollIntoView({behavior:'smooth',block:'start'})}return}let b=e.target.closest('[data-ai-all]');if(b)document.querySelectorAll('#page-ai .ai-sec').forEach(d=>d.open=b.dataset.aiAll==='open')});
/* 意見箱: Googleフォームへ送信(no-cors POST) */
const FEEDBACK_CONFIG={type:'google-form',actionUrl:'https://docs.google.com/forms/d/e/1FAIpQLSe8S7JlE8p2nuYQtJi4upbEmENA6Ijav8Fa_irXoNUtkW-PxA/formResponse',nameEntry:'entry.415239513',bodyEntry:'entry.506777982'};
(()=>{
  function initFeedback(){
    const form=$('feedbackForm'),nameEl=$('feedbackName'),bodyEl=$('feedbackBody'),statusEl=$('feedbackStatus'),submitBtn=$('feedbackSubmit');
    if(!form||!bodyEl||!submitBtn||form.dataset.bound==='1')return;
    form.dataset.bound='1';
    const setStatus=(msg,kind='')=>{if(!statusEl)return;statusEl.textContent=msg;statusEl.dataset.kind=kind};
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      const name=(nameEl?.value||'').trim(),body=bodyEl.value.trim();
      if(!body){setStatus('内容を入力してください。','error');bodyEl.focus();return}
      if(!FEEDBACK_CONFIG.actionUrl){setStatus('現在、意見箱の送信先が未設定です。','error');return}
      submitBtn.disabled=true;submitBtn.textContent='送信中...';setStatus('');
      try{
        if(FEEDBACK_CONFIG.type==='google-form'){
          const data=new URLSearchParams();
          if(FEEDBACK_CONFIG.nameEntry)data.append(FEEDBACK_CONFIG.nameEntry,name);
          if(FEEDBACK_CONFIG.bodyEntry)data.append(FEEDBACK_CONFIG.bodyEntry,body);
          await fetch(FEEDBACK_CONFIG.actionUrl,{method:'POST',mode:'no-cors',body:data});
        }else{
          const payload=FEEDBACK_CONFIG.type==='formsubmit'
            ?{name:name||'（未入力）',message:body,_subject:FEEDBACK_CONFIG.subject,_template:'table'}
            :{name,body};
          const res=await fetch(FEEDBACK_CONFIG.actionUrl,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(payload)});
          const json=await res.json().catch(()=>null);
          if(!res.ok||(json&&(json.success===false||json.success==='false')))throw new Error(json?.message||'HTTP '+res.status);
        }
        form.reset();
        setStatus('送信しました。ご意見ありがとうございます。','ok');
      }catch(err){
        console.error(err);
        setStatus('送信に失敗しました。時間をおいてもう一度お試しください。','error');
      }finally{
        submitBtn.disabled=false;submitBtn.textContent='送信する';
      }
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initFeedback,{once:true});else initFeedback();
})();
