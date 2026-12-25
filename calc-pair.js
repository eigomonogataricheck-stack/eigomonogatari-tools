/* 計算機の帯の中に「受ける」(攻撃した側が受ける量)を出す。計算機の欄をそのまま読むだけで、欄と計算(calculator.js)は変えない。下に並べていた「足すと届く味方」の絵は 外した(控え docs/計算機_足すと届く味方_控え.js) */
(()=>{
'use strict';
const back=$('calcBack');
const by=r=>Wall.load()?Wall.by(selected[r]?.id):null,comp=c=>Wall.by(c?.id)?.e||[],used=r=>borrowedSkills[r].filter((c,i)=>borrowedEnabled[r][i]),lb=r=>{const v=$(r+'LimitBreak').value;return v===''||v==='manual'?null:+v};
function state(){return{...Wall.cond(),all5:true,sa:skillEnabled.attacker,sb:skillEnabled.defender,ea:+$('attackerEvent').value||1,eb:+$('defenderEvent').value||1,
 buff:amul()*(detailMode?1.3**(+$('survivalTurns').value||0):1),cut:vals('cutRate'),hits:detailMode?manualHits():0,heal:detailMode?vals('extraHeal'):[],all:$('allAttack').value==='1',
 pw:Math.max(0,+$('attackerPower').value||0),hpv:Math.max(0,+$('defenderHp').value||0),aa:$('attackerAttribute').value,ab:$('defenderAttribute').value,la:lb('attacker'),lb:lb('defender'),hb:used('defender').flatMap(comp)}}
let timer=0,shown=null;
function draw(){
 const on=$('page-calculator').classList.contains('active'),A=on?by('attacker'):null,B=on?by('defender'):null;shown=null;if(!A||!B){back.textContent='';return}
 const x=Wall.both(A,B,{...state(),ha:used('attacker').flatMap(comp)});
 shown=x;back.innerHTML=`受ける <b>${Math.round(x.b.mn).toLocaleString()}〜${Math.round(x.b.mx).toLocaleString()}</b> <span>${Wall.keepText(x)}</span>`;
}
// 計算のたびに描き直す(続けて呼ばれたときは最後の1回だけ)
const base=window.calculate;window.calculate=function(...a){const r=base.apply(this,a),d=$('damageRange'),t=d.textContent,i=t.indexOf('（');if(i>0)d.replaceChildren(...[t.slice(0,i),t.slice(i)].map(s=>Object.assign(document.createElement('span'),{textContent:s})));clearTimeout(timer);timer=setTimeout(draw,30);return r};
// 「…」の中: 押したら閉じる。外を押しても閉じる
document.addEventListener('click',e=>{const p=e.target.closest('[data-calc-pick]');document.querySelectorAll('.calc-more[open]').forEach(d=>{if(!d.contains(e.target)||e.target.closest('.calc-more button'))d.open=false});if(p)openPicker(p.dataset.calcPick,'character')});
new MutationObserver(()=>{if($('page-calculator').classList.contains('active'))draw()}).observe($('page-calculator'),{attributes:true,attributeFilter:['class']});
window.CalcPair={draw,get last(){return shown}};
})();
