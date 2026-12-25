/* 1体を選んで、そのキャラを倒せるキャラ/そのキャラに倒されるキャラを出す一覧(計算機の「1体対全員」と、対戦のデッキ選びの答えでキャラを押したとき)と、1組を詳しく見る面。式は engine.js、絵は wall/ の一枚板(作り方 docs/図鑑の一枚板/ita.py)、絞り込みは図鑑と同じ zukanFilter。
   図鑑に相手を置く画面は やめた。1組の面の部品(pairHTML)は計算機のページ(calc-pair.js)も使う */
window.Wall=(()=>{
'use strict';
const VER='20261225-wl1',{hit,comp}=Engine,phone=()=>innerWidth<1000,all=(s,r=document)=>[...r.querySelectorAll(s)],one=(s,r=document)=>r.querySelector(s),N=n=>Math.round(n).toLocaleString(),root=document.documentElement,calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
let C=[],by=new Map(),els=null,sheets=null,passSet=null;
const G={on:false,foe:null,me:null,sk:false,fsk:false,ev:0,buff:'',cut:'',own:false,see:'kill',help:[],sheet:''};
const seat=$('wlSeat'),wall=$('wlWall'),rail=$('wlRail'),pane=$('wlPair'),sheetBox=$('wlSheet'),app=$('wlApp');

/* ---- データ ---- */
function load(){
 if(C.length||!chars.length)return C.length>0;const seen=new Set(),at=new Map((window.WALL_IDS||[]).map((id,k)=>[id,k]));
 chars.forEach((c,i)=>{if(seen.has(c.id))return;seen.add(c.id);const d=c.details||{};C.push({id:c.id,c,i,n:c.name||'',a:norm(d.attribute),cost:Number(d.cost)||0,hp:Number(d.limitHp??d.hp??0),pw:Number(d.limitPower??d.power??0),L:limitBreakMax(c),b:[Number(d.hp),Number(d.power)],s:d.skill||'',t:d.skillTurn,e:skillEffectsOf(c).map(x=>comp([x.effect,x.value,x.applier,x.applierAttribute,x.target,x.targetAttribute])),at:at.has(c.id)?at.get(c.id):-1})});
 by=new Map(C.map(c=>[c.id,c]));return true;
}
/* 色の板(--wl-s)と、色が抜けた板(--wl-g)。最初に要るときに読む */
function art(){return sheets||(sheets=Promise.all(Array.from({length:Math.ceil((window.WALL_IDS||[]).length/400)*2},(_,k)=>{const n=(k%2?'g':'s')+(k>>1),u=new URL(`wall/${n}.webp?v=${VER}`,document.baseURI).href,im=new Image();root.style.setProperty('--wl-'+n,`url("${u}")`);im.src=u;return im.decode().catch(()=>{})})))}
/* 属性の枠の絵(キャラの絵の枠と同じ tg/miniwaku*) */
const WK={火:1,水:2,風:3,火水:4,水火:4,水風:5,風水:5,火風:6,風火:6,全:7},waku=a=>`url(tg/miniwaku${WK[a]||7}.webp)`;
const pos=c=>{if(c.at<0)return`--wk:${waku(c.a)}`;const k=Math.floor(c.at/400),j=c.at%400,y=Math.floor(j/20);return`--s:var(--wl-s${k});--gs:var(--wl-g${k});--x:${j%20/19*100}%;--y:${y/19*100}%;--yy:${(y+.1)/19.2*100}%;--wk:${waku(c.a)}`};
const lost=v=>Math.max(0,Math.min(100,Math.round(v||0)));
/* キャラの駒。色が残りHP、上の抜けた所が削られた分 */
const tile=(c,o={})=>`<${o.tag||'button type="button"'} class="wl-t${o.nm?' nm':''}${o.dim?' dim':''}" data-id="${c.id}"${o.attr||''} data-d="${lost(o.d)}" aria-label="${esc(c.n)}"${o.on!=null?` aria-pressed="${!!o.on}"`:''} title="${esc(c.n)}"><span class="wl-p${c.at<0?' single':''}" style="${pos(c)};--d:${lost(o.d)}">${c.at<0?charIconHTML(c.c,{lazy:true,decorative:true}):''}<i></i></span>${o.cap!=null?`<span class="wl-cp">${o.cap}</span>`:''}${o.em?`<em>${o.em}</em>`:''}${o.after||''}</${o.tag||'button'}>`;

/* ---- 計算。解答・自力・問題レベルは計算機と同じ設定を使う ---- */
const cond=()=>({ans:+$('answerSpeed').value||1,self:$('selfMode').checked?1.2:1,lv:+$('questionLevel').value||1}),nums=s=>String(s).normalize('NFKC').split(/[\s,、+]+/).map(parseFloat).filter(Number.isFinite),mul=s=>nums(s).reduce((m,v)=>m*(1+v/100),1);
const lbOf=c=>G.own&&CharaAssets.has(c.id)?CharaAssets.get(c.id):null;   // 「キャラ資産だけ」のときは、持っている凸で計算する
function side(){return{...cond(),sa:G.sk,sb:G.fsk,ea:G.ev&1?1.5:1,eb:G.ev&2?1.5:1}}
/* A→B(与える)と B→A(受ける)。o は A が攻める向きの条件 */
function both(A,B,o){
 const g=hit(A,B,o),b=hit(B,A,{ans:o.ans,self:o.self,lv:o.lv,all5:o.all5,sa:o.sb,sb:o.sa,ea:o.eb,eb:o.ea,ha:o.hb,hb:o.ha,la:o.lb,lb:o.la,cut:o.myCut,aa:o.ab,ab:o.aa,hpv:o.myHp,pw:o.foePw}),pc=(v,h)=>h?v/h*100:0;
 return{g,b,lo:pc(g.mn,g.hp),hi:pc(g.mx,g.hp),lose:pc(b.mx,b.hp),lose0:pc(b.mn,b.hp),keep:b.mx<b.hp,kill:g.hp>0&&g.mn>=g.hp,may:g.hp>0&&g.mx>=g.hp};
}
const vs=(A,B,s,ha)=>both(A,B,{...s,la:lbOf(A),buff:s.buff,myCut:s.myCut,ha});
const now=()=>({...side(),buff:mul(G.buff),myCut:nums(G.cut)});
const filtered=()=>{if(!passSet)passSet=new Set(zukanFilter.filtered().map(x=>x.c.id));return passSet},pass=c=>filtered().has(c.id)&&(!G.own||CharaAssets.has(c.id));

/* ---- ものさし ---- */
const CUTS=[[300,1e9,'300%\n以上'],[200,300,'200%'],[150,200,'150%'],[120,150,'120%'],[100,120,'100%']];
function make(){if(els)return;const d=document.createElement('div');d.innerHTML=C.map(c=>tile(c,{cap:''})).join('');els=new Map([...d.children].map((e,i)=>[C[i].id,{e,p:e.firstChild,c:e.children[1]}]))}
const tw=()=>parseFloat(getComputedStyle(wall).getPropertyValue('--tw'))||66,size=()=>{const w=wall.clientWidth,p=innerWidth<=640,gut=p?36:46,gap=p?3:4,t=p?(w-gut-4*gap)/5:66;wall.style.setProperty('--tw',t);wall.style.setProperty('--t',t+'px');return nm=>Math.max(1,Math.floor((w-(nm?0:gut)+gap)/(t+gap)))};
const band=(cls,label,h)=>{const s=document.createElement('div');s.className='wl-band'+cls;s.innerHTML=`<span class="wl-lb"><b>${esc(label)}</b></span>`;s.style.containIntrinsicSize=`auto ${h}px`;return s};
function paint(){
 const foe=by.get(G.foe);if(!foe)return;make();const cols=size(),s=now(),list=[],kill=G.see==='kill';let nk=0,nd=0;
 for(const c of C){if(c===foe||!pass(c))continue;const x=vs(c,foe,s),dead=x.b.hp>0&&x.b.mn>=x.b.hp;x.c=c;if(x.kill)nk++;if(dead)nd++;if(kill?x.kill:dead){x.v=kill?x.lo:x.lose0;list.push(x)}}
 list.sort((a,b)=>a.c.cost-b.c.cost||b.v-a.v||a.c.i-b.c.i);const bands=CUTS.map(b=>[...b,[]]);for(const x of list)bands[Math.max(0,CUTS.findIndex(b=>x.v>=b[0]))][3].push(x);
 wall.replaceChildren(...bands.reverse().filter(b=>b[3].length).map(b=>{const el=band(' up',b[2],Math.ceil(b[3].length/cols())*(tw()+25)+18);
  el.append(...b[3].map(x=>{const o=els.get(x.c.id);o.p.style.setProperty('--d',0);o.e.dataset.d=0;o.c.textContent=Math.floor(x.v)+'%';o.e.className='wl-t';o.e.setAttribute('aria-pressed',String(x.c.id===G.me));return o.e}));return el}));
 if(!list.length)wall.innerHTML='<p class="picker-empty">該当するキャラがいません</p>';
 $('wlAns').innerHTML=[['kill','このキャラを倒せる',nk],['dead','このキャラに倒される',nd]].map(([k,t,n])=>`<button type="button" class="${G.see===k?'active':''}" data-see="${k}" aria-pressed="${G.see===k}">${t}<b>${N(n)}</b></button>`).join('');
 requestAnimationFrame(drawRail);
}
/* 右端の細い地図。押した所・なぞった所へ動く */
const inWall=e=>e.getBoundingClientRect().top+scrollY;
function drawRail(){if(!G.on)return;const H=root.scrollHeight,h=rail.clientHeight;rail.innerHTML=all('.wl-band',wall).map(b=>`<i class="${b.classList.contains('up')?'up':''}" style="top:${inWall(b)/H*h}px;height:${Math.max(3,b.offsetHeight/H*h-2)}px"></i>`).join('')+`<s style="top:${scrollY/H*h}px;height:${innerHeight/H*h}px"></s>`}
addEventListener('scroll',()=>{const s=one('s',rail);if(G.on&&s)s.style.top=scrollY/root.scrollHeight*rail.clientHeight+'px'},{passive:true});
{let on=false;const to=e=>{const r=rail.getBoundingClientRect();scrollTo(0,(e.clientY-r.top)/r.height*root.scrollHeight-innerHeight/2)};rail.addEventListener('pointerdown',e=>{on=true;rail.setPointerCapture(e.pointerId);to(e);e.preventDefault()});rail.addEventListener('pointermove',e=>{if(on)to(e)});for(const t of['pointerup','pointercancel'])rail.addEventListener(t,()=>{on=false})}

/* ---- 相手の席と条件 ---- */
const EV=['なし','一覧','このキャラ','両方'],text=id=>$(id).selectedOptions[0]?.textContent.replace(/（.*/,'')||'';
function drawSeat(){
 const f=by.get(G.foe),n=filtered().size<C.length||G.own?N(C.filter(pass).length)+'体':'なし',b=(k,small,big,on)=>`<button type="button" ${k} aria-pressed="${on}"><small>${small}</small>${big}</button>`;
 seat.innerHTML=`<div class="wl-seat-1">${tile(f,{tag:'span'})}<div class="wl-seat-n"><strong>${esc(f.n)}</strong><small>HP ${N(f.hp)}　攻撃 ${N(f.pw)}　コスト ${f.cost}</small><small>${esc(f.s)}</small></div>${inCalc?'<button type="button" class="mini-reset" data-pick>変更</button>':'<button type="button" class="close close-button" data-off aria-label="閉じる">×</button>'}<div class="wl-ctl">${b('data-k="fsk"','このキャラ','スキル',G.fsk)}${b('data-k="sk"','一覧','スキル',G.sk)}${b('data-k="ev"','補正',EV[G.ev],G.ev>0)}${b('data-open="cond"',esc(text('answerSpeed')).replace('で正解',''),esc(text('questionLevel')),!!(G.buff||G.cut))}${b('data-open="filter"','絞る',n,n!=='なし')}</div></div><div class="char-mode-tabs wl-ans" id="wlAns"></div>`;
 requestAnimationFrame(()=>root.style.setProperty('--wl-seat',seat.offsetHeight+'px'));
}
const home=document.createComment('絞り込みの元の場所');let auto=0;
function sheet(kind){
 if(home.parentNode){zukanFilter.root.hidden=true;home.replaceWith(zukanFilter.root)}   // 絞り込みは図鑑の物をそのまま借りて、閉じたら元の場所へ戻す
 G.sheet=kind;sheetBox.hidden=!kind;if(!kind){sheetBox.replaceChildren();return}
 const chips=(id,label)=>`<div class="wl-f"><span>${label}</span><div>${[...$(id).options].map(o=>`<button type="button" class="wl-chip" data-sel="${id}" data-v="${o.value}" aria-pressed="${o.selected}">${esc(o.textContent.replace(/（.*/,''))}</button>`).join('')}</div></div>`,self=$('selfMode').checked;
 sheetBox.innerHTML=`<button type="button" class="wl-back" data-shutsheet aria-label="閉じる"></button><div class="wl-sheet${kind==='filter'?' wide':''}" role="dialog" aria-modal="true" aria-label="${kind==='cond'?'条件':'絞る'}">${kind==='cond'?`${chips('answerSpeed','解答')}${chips('questionLevel','問題レベル')}<div class="wl-f"><span>自力モード</span><div><button type="button" class="wl-chip" data-self="1" aria-pressed="${self}">自力</button><button type="button" class="wl-chip" data-self="" aria-pressed="${!self}">他力</button></div></div><label class="wl-f"><span>追加の攻撃増加 %</span><input class="wl-in" data-in="buff" inputmode="decimal" value="${esc(G.buff)}"></label><label class="wl-f"><span>追加の軽減 %</span><input class="wl-in" data-in="cut" inputmode="decimal" value="${esc(G.cut)}"></label>`:'<div class="wl-f"><div><button type="button" class="wl-chip" data-own aria-pressed="'+G.own+'">キャラ資産だけ</button></div></div>'}</div>`;
 if(kind==='filter'){const r=zukanFilter.root;zukanFilter.init();r.replaceWith(home);sheetBox.lastChild.append(r);r.hidden=false}
}
const refilter=()=>{passSet=null;clearTimeout(auto);auto=setTimeout(()=>redo(),120)};

/* ---- 1組を詳しく ---- */
const face=(c,d)=>{const im=`<img src="chara/card/${c.id}.webp" alt="" decoding="async">`;return`<span class="wl-pt" style="--d:${lost(d)}">${im}<i data-z="${lost(d)?1:0}">${im}</i></span>`};
const bar=(v,hp)=>{const w=hp?Math.min(100,v/hp*100):0,n=w?Math.min(6,Math.floor(100/Math.max(w,1))):0;let left=100,s='';for(let i=0;i<Math.max(1,n)&&left>.5&&w;i++){const q=Math.min(left,w);s+=`<i style="--w:calc(${q}% - 2px)"></i>`;left-=q}return`<div class="wl-cut">${s}${left>.5?'<u></u>':''}</div>`};
const hits=x=>{if(!x.mn||!x.hp)return'倒せない';const a=Math.ceil(x.hp/x.mx),b=Math.ceil(x.hp/x.mn);return a===b?`${a}発で倒す`:`${a}〜${b}発で倒す`};
const lend=(X,kinds)=>X.e.filter(e=>!e.self&&kinds.includes(e.k)),usable=X=>lend(X,['atk','hit','col','cut','heal']);
/* 足すと届く味方。自分だけに効く効果と全体攻撃は数えない。calc=(足す効果)=>both の結果 */
function allies(A,mode,calc,o={}){const out=[];for(const X of C){if(X===A||o.skip?.has(X.id)||o.own&&!CharaAssets.has(X.id)||o.whole&&X.e.some(e=>e.self||e.k==='all'||e.k==='cover'))continue;const e=lend(X,mode==='kill'?['atk','hit','col']:['cut','heal','col']);if(!e.length)continue;const x=calc(o.whole?X.e:usable(X));if(mode==='kill'?x.kill:x.keep)out.push([X,x])}return out.sort((a,b)=>CharaAssets.has(b[0].id)-CharaAssets.has(a[0].id)||a[0].cost-b[0].cost)}
/* 2体の絵・与える数字・受ける数字・あと何%・足せる味方。list=足せる味方、on=もう足した味方 */
/* あと何%・足すと届く味方 */
function helpHTML(x,{on=[],list=[],mode=''}={}){
 const need=x.kill?0:Math.max(1,Math.ceil((x.g.hp/Math.max(1,x.g.mn)-1)*100)),show=[...on.map(h=>[h]),...list].slice(0,40),pc=v=>Math.floor(v);
 return`${mode||on.length?`<p class="wl-need">${need?`攻撃 あと<b>+${N(need)}%</b>`:mode==='live'?'足すと耐える味方':'味方のスキル'}<span>${list.length?N(list.length)+'体':''}</span></p>${show.length?`<div class="wl-help">${show.map(([h,r])=>tile(h,{on:on.includes(h),cap:r?pc(mode==='live'?r.lose:r.lo)+'%':'',attr:' data-help'})).join('')}</div>`:''}`:''}`;
}
const keepText=x=>x.keep?`${x.b.mx?Math.ceil(x.b.hp/x.b.mx)-1+'発':''}耐える`:'耐えない';
function pairHTML(A,B,x,{on=[],list=[],mode='',more=true}={}){
 const pc=v=>Math.floor(v);
 return`<div class="wl-duo"><div class="wl-vs"><span class="wl-who">${face(A,x.lose)}<strong>${esc(A.n)}</strong><span class="wl-hp">HP <b>${N(x.b.hp)}</b></span></span><span class="wl-who foe">${face(B,x.lo)}<strong>${esc(B.n)}</strong><span class="wl-hp">HP <b>${N(x.g.hp)}</b></span></span></div><div class="wl-ways"><div class="wl-way"><p><span class="wl-n">${N(x.g.mn)}〜${N(x.g.mx)}</span><span class="wl-pc">${pc(x.lo)}〜${pc(x.hi)}%</span><span class="wl-v${x.may?' hit':''}">${x.kill?'倒せる':x.may?'乱数で倒せる':hits(x.g)}</span></p>${bar(x.g.mn,x.g.hp)}</div><div class="wl-way"><p><span class="wl-n">${N(x.b.mn)}〜${N(x.b.mx)}</span><span class="wl-pc">${pc(x.lose0)}〜${pc(x.lose)}%</span><span class="wl-v">${keepText(x)}</span></p>${bar(x.b.mx,x.b.hp)}</div></div></div>${more?helpHTML(x,{on,list,mode}):''}`;
}
let full=false,hov=null;
function drawPair(){
 const A=by.get(hov??G.me),B=by.get(G.foe),show=!!A&&!!B&&G.on;pane.hidden=!show&&(phone()||!G.on);app.classList.toggle('open',show&&phone());if(!show){pane.replaceChildren();return}
 pane.classList.toggle('full',full);const top=pane.scrollTop,s=now(),on=G.help.map(id=>by.get(id)),ha=on.flatMap(usable),x=vs(A,B,s,ha),mode=!x.kill?'kill':!x.keep?'live':'',more=hov==null,list=mode&&more?allies(A,mode,e=>vs(A,B,s,ha.concat(e)),{own:G.own,skip:new Set(G.help)}):[],sw=(k,c)=>`<button type="button" data-k="${k}" aria-pressed="${G[k]}"${c.s?'':' disabled'}><span class="wl-sw"></span><span>${esc(c.s||'スキルなし')}</span></button>`;
 pane.innerHTML=`<button type="button" class="wl-grab" data-grab aria-label="${full?'たたむ':'広げる'}"></button>${pairHTML(A,B,x,{on,list,mode,more})}<div class="wl-sk">${sw('sk',A)}${sw('fsk',B)}</div><div class="wl-acts"><button type="button" class="main" data-calc>計算機で開く</button><button type="button" data-detail>図鑑</button><button type="button" data-shut>閉じる</button></div>`;pane.scrollTop=top;
}

/* ---- 動かす ---- */
function redo(){if(!G.on)return;drawSeat();paint();drawPair()}
/* 出す場所は2つ: 対戦のデッキ選び(答えのキャラを押したとき。× で答えへ戻る)と、計算機の「1体対全員」 */
let backY=0,inCalc=false;
const here=()=>$(inCalc?'page-calculator':'page-deckpick').classList.contains('active'),shut=()=>{sheet('');G.on=false;G.me=G.foe=null;G.help=[];app.hidden=$('wlFixed').hidden=true;one('#page-deckpick > .panel').hidden=false;$('calcAllNone').hidden=false};
function close(){if(!G.on)return;const back=!inCalc;shut();renderZukan();if(back)scrollTo(0,backY)}
function open(id,calc=false){if(!load()||!by.has(id))return;if(G.on&&calc!==inCalc)shut();const first=!G.on;if(first)backY=scrollY;inCalc=calc;$(calc?'calcAll':'page-deckpick').append(app);G.on=true;G.foe=id;G.me=null;G.help=[];G.see='kill';hov=null;full=false;passSet=null;app.hidden=false;$('wlFixed').hidden=!here();one('#page-deckpick > .panel').hidden=!calc;$('calcAllNone').hidden=calc;redo();art();if(first&&!calc)scrollTo(0,0)}
/* 計算機の「1体対全員」を開いた(id=選んだキャラ)/離れた(null) */
function calc(id){if(id!=null){if(!G.on||!inCalc||G.foe!==id)open(id,true)}else if(G.on&&inCalc)close()}
function press(id){els.get(G.me)?.e.setAttribute('aria-pressed','false');G.me=id;hov=null;G.help=[];if(id==null)full=false;els.get(id)?.e.setAttribute('aria-pressed','true');drawPair();if(id!=null&&phone()){const r=els.get(id).e.getBoundingClientRect(),lim=pane.getBoundingClientRect().top-34;if(r.bottom>lim)scrollBy({top:r.bottom-lim+6,behavior:calm()?'auto':'smooth'})}}
/* 今の1組と条件を計算機に入れて開く */
function toCalc(){const A=by.get(G.me),B=by.get(G.foe),v=side(),on=G.help.map(id=>by.get(id));for(const[r,c,sk,ev]of[['attacker',A,G.sk,v.ea],['defender',B,G.fsk,v.eb]]){setCharacter(r,c.c);skillEnabled[r]=sk&&!!c.s;syncSkill(r);$(r+'Event').value=String(ev);borrowedSkills[r]=r==='attacker'?on.map(h=>h.c):[];borrowedEnabled[r]=borrowedSkills[r].map(()=>true);renderBorrowedSkills(r)}
 const k=lbOf(A);if(k!=null&&A.L)$('attackerPower').value=limitBreakValue(A.c,'power',k);syncLimitBreak('attacker');resetProgressive('attackBuffRate',4);nums(G.buff).slice(0,4).forEach((x,i)=>{$('attackBuffRate'+(i+1)).value=x});progress('attackBuffRate',4);resetProgressive('cutRate',6);calculate();CalcTabs.show('single');showPage('calculator');scrollTo(0,0)}
function click(e){
 const b=e.target.closest('button'),d=b?.dataset;if(!b||b.closest('#zkFilter')){if(b?.id==='zkFilterApply'){e.stopPropagation();e.preventDefault();sheet('')}else if(b)refilter();return}
 if(d.off!=null)return close();if(d.pick!=null)return CalcTabs.pickOne();
 if(d.see){G.see=d.see;paint();return scrollTo(0,0)}
 if(d.k){d.k==='ev'?G.ev=(G.ev+1)%4:G[d.k]=!G[d.k];return redo()}
 if(d.open)return sheet(d.open);if(d.shutsheet!=null)return sheet('');
 if(d.sel||d.self!=null){if(d.sel)$(d.sel).value=d.v;else $('selfMode').checked=!!d.self;saveCalculatorPrefs();calculate();$('selfMode').dispatchEvent(new Event('change',{bubbles:true}));sheet('cond');return redo()}
 if(d.own!=null){G.own=!G.own;b.setAttribute('aria-pressed',String(G.own));return redo()}
 if(d.grab!=null){full=!full;drawPair();pane.scrollTop=0;return}if(d.shut!=null)return press(null);
 if(d.calc!=null){if(G.me==null)G.me=hov;return toCalc()}
 if(d.detail!=null){const A=by.get(hov??G.me);return openDetail(A.i,false,all('.wl-t',wall).map(t=>by.get(+t.dataset.id).i))}
 if(d.help!=null){const id=+d.id;G.help=G.help.includes(id)?G.help.filter(x=>x!==id):[...G.help,id];return drawPair()}
 if(d.id){const id=+d.id;press(id===G.me&&phone()?null:id)}
}
for(const x of[app,$('wlFixed')])x.addEventListener('click',click,true);
sheetBox.addEventListener('input',e=>{const k=e.target.dataset.in;if(k){G[k]=e.target.value;redo()}else if(e.target.closest('#zkFilter'))refilter()});sheetBox.addEventListener('change',e=>{if(e.target.closest('#zkFilter'))refilter()});
if(matchMedia('(hover:hover)').matches)wall.addEventListener('pointerover',e=>{if(e.pointerType!=='mouse'||phone())return;const t=e.target.closest('.wl-t'),id=t?+t.dataset.id:null;if(id!=null&&id!==hov){hov=id===G.me?null:id;drawPair()}});
wall.addEventListener('pointerleave',()=>{if(hov!=null){hov=null;drawPair()}});
addEventListener('keydown',e=>{if(e.key!=='Escape'||!G.on||!here()||!$('detail').hidden||!$('zimgView').hidden)return;if(G.sheet)sheet('');else if(G.me!=null)press(null);else if(!inCalc)close()},true);
let was=innerWidth;addEventListener('resize',()=>{if(innerWidth===was)return;was=innerWidth;if(G.on&&here())redo()});
/* ほかのページから戻ったとき、計算機で変えた設定に合わせる。離れるときは絞り込みを元の場所へ戻す */
let wasHere=false;
const pages=new MutationObserver(()=>{if($('page-calculator').classList.contains('active')&&CalcTabs.one()!=null&&!(G.on&&inCalc))return open(CalcTabs.one(),true);if(!G.on)return;const on=here();$('wlFixed').hidden=!on;if(on===wasHere)return;wasHere=on;if(on){passSet=null;redo()}else if(G.sheet)sheet('')});for(const p of['page-deckpick','page-calculator'])pages.observe($(p),{attributes:true,attributeFilter:['class']});
return{G,load,art,by:id=>by.get(id),list:()=>C,tile,both,allies,pairHTML,helpHTML,keepText,usable,lend,cond,open,calc,press,nums};
})();
