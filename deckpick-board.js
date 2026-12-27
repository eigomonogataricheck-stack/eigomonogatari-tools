/* 対戦のデッキ選びの手順4の答え。選んでいるデッキの5体・点・コストを大きく、ほかの候補を下に並べる。駒は wall.js */
window.DeckpickBoard=(()=>{
'use strict';
const el=id=>document.getElementById('dp-'+id),at=id=>Wall.by(id),name=id=>at(id)?.n||'',cost=ids=>ids.reduce((a,id)=>a+(at(id)?.cost||0),0);let T=[],tab=0,want='ふつう',cur=0;
/* o = { tabs:[{name:環境の変わる速さ, decks:[{ids,pt}]}], sub:番号→小さい字 } */
function draw(o){
 if(!Wall.load())return;Wall.art();if(o.tabs!==T){T=o.tabs;cur=0;tab=T.findIndex(t=>t.name===want&&t.decks.length);if(tab<0)tab=T.findLastIndex(t=>t.decks.length)}const L=T[tab]?.decks||[],d=L[cur];
 el('mine').innerHTML=(T.length>1?`<p class="dpb-h" id="dp-speed">環境の変わる速さ</p><div class="char-mode-tabs dpb-tabs" role="group" aria-labelledby="dp-speed">${T.map((t,i)=>`<button type="button" class="${i===tab?'active':''}" data-speed="${i}" aria-pressed="${i===tab}">${t.name}</button>`).join('')}</div>`:'')+(d?`<div class="dpb-sum"><b>${d.pt}</b><span>コスト ${cost(d.ids)}</span></div><div class="dpb-mine">${d.ids.map(id=>`<div>${Wall.tile(at(id),{cap:esc(name(id)),tag:'span'})}<span class="dpb-sub">${esc(o.sub(id))}</span></div>`).join('')}</div>`:'');
 el('mine').onclick=e=>{const s=e.target.closest('[data-speed]');if(s){tab=+s.dataset.speed;want=T[tab].name;cur=0;draw(o);return el('mine').querySelector(`[data-speed="${tab}"]`).focus({preventScroll:true})}};
 el('results').classList.toggle('dpb-decks',L.length>0);
 if(T.length&&!L.length)el('results').innerHTML='<p class="picker-empty">+0.1に届くデッキがありませんでした</p>';
 if(L.length)el('results').innerHTML=L.map((d,i)=>`<button type="button" class="tp-deck dpb-dk" data-deck="${i}" aria-pressed="${i===cur}" aria-label="${i+1}番目のデッキ ${esc(d.ids.map(name).join('、'))} ${d.pt}">${d.ids.map(id=>Wall.tile(at(id),{tag:'span'})).join('')}<span></span><b>${d.pt}</b></button>`).join('');
 el('results').onclick=e=>{const b=e.target.closest('[data-deck]');if(b){cur=+b.dataset.deck;draw(o)}};
}
return{draw};
})();
