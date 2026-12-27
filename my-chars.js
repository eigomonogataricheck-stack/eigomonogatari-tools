/* 図鑑の「新キャラ」(開発者モードだけ)。自分で入れたキャラを、この端末の eigoMyChars に保存する。
   図鑑データを読んだ直後(app.js の loadData)に MyChars.list() を chars の後ろへ足すので、図鑑・キャラ選択・計算機・協力・仮想対戦・デッキ選びのどれでも、ほかのキャラと同じに計算される。
   足す・直す・消すとページを開き直す(読み込み済みの計算の部品に、前のキャラを残さないため)。
   入れる項目とスキル文の読み方は 01_キャラデータ/4_図鑑データ/図鑑エディタ.html と同じ */
const MyChars=(()=>{
const KEY='eigoMyChars',BACK='eigoMyCharsBack',PCT=['かばう','かわす','蘇生','回復','シールド','攻撃力アップ'];
const KINDS=[...PCT,'連撃','全体攻撃','色変','短縮','遅延'],APPLIERS=['自身','全員','リーダー','火','水','風'],TARGETS=['敵全員','火','水','風'],ATTR=['火','水','風','火水','水風','風火','全'],RARE=['N','R','CR','ZR','MZR','伝'];
const read=()=>{try{const v=JSON.parse(localStorage.getItem(KEY));if(v&&Array.isArray(v.list))return{next:Math.max(MY_CHAR_FROM,Number(v.next)||0),list:v.list.filter(c=>c&&isMyChar(c.id)&&c.name&&c.details)}}catch{}return{next:MY_CHAR_FROM,list:[]}};
const list=()=>devMode()?read().list.map(c=>({id:c.id,name:c.name,imageUrl:MY_CHAR_ICON,largeCategory:'新キャラ',middleCategory:'その他',smallCategory:'その他',details:{...c.details,id:c.id,name:c.name}})):[];
// 計算の貯めを、キャラの中身が変わったら使わないための印(無ければ空)
const mark=()=>{const l=list();if(!l.length)return'';let a=0x811c9dc5;for(const x of JSON.stringify(l))a=Math.imul(a^x.codePointAt(0),0x01000193);return(a>>>0).toString(36)};

/* ---------- スキル文 → 効果(図鑑エディタの parseYuru と同じ) ---------- */
const norm=t=>String(t||'').trim().normalize('NFKC').replace(/％/g,'%').replace(/自信の/g,'自身の');
function kindOf(t){
 if(/攻撃をリーダーに集中/.test(t))return'かわす';
 if(/攻撃を(?:自身|自分)に集中/.test(t))return'かばう';
 if(/攻撃カウントを\d+増加/.test(t))return'遅延';
 if(/スキルカウントを\d+減少/.test(t))return'短縮';
 if(/属性を(?:(?:火|水|風)属性|全属性(?:\(\s*3色混合\s*\))?)に変更/.test(t))return'色変';
 if(/蘇らせる|蘇生|復活/.test(t))return'蘇生';
 if(/HPを\d+(?:\.\d+)?%回復/.test(t))return'回復';
 if(/シールドを与える/.test(t))return'シールド';
 if(/全体攻撃になる/.test(t))return'全体攻撃';
 if(/\d+回連続攻撃になる/.test(t))return'連撃';
 if(/攻撃力を\d+(?:\.\d+)?%増加/.test(t))return'攻撃力アップ';
 return'';
}
const AMOUNT={かばう:/(\d+(?:\.\d+)?%)カット/,かわす:/(\d+(?:\.\d+)?%)カット/,遅延:/攻撃カウントを(\d+)増加/,短縮:/スキルカウントを(\d+)減少/,蘇生:/(\d+(?:\.\d+)?%)のHPで蘇らせる/,回復:/HPを(\d+(?:\.\d+)?%)回復/,シールド:/ダメージを(\d+(?:\.\d+)?%)軽減/,連撃:/(\d+)回連続攻撃/,攻撃力アップ:/攻撃力を(\d+(?:\.\d+)?%)増加/};
function parse(text){
 const t=norm(text),effect=kindOf(t),cover=effect==='かばう'||effect==='かわす',hit=re=>t.match(re)?.[1]||'';
 const applier=effect==='かわす'?'リーダー':effect==='かばう'?'自身':/死亡しているリーダー|リーダーの/.test(t)?'リーダー':/自身の|自身に/.test(t)?'自身':hit(/(火|水|風)属性の味方全員/)||(/味方全員/.test(t)?'全員':'');
 const target=cover?hit(/(火|水|風)属性の攻撃/)||'敵全員':hit(/(火|水|風)属性の敵(?:から)?/)||(/敵全員/.test(t)?'敵全員':'');
 const value=effect==='色変'?(/属性を全属性/.test(t)?'全':hit(/属性を(火|水|風)属性に変更/)):AMOUNT[effect]?hit(AMOUNT[effect]):'';
 return{effect,value,applier,target,duration:hit(/(\d+)ターン(?:の間|間)/),turn:hit(/(?:必要|スキル)ターン数?[^\d]{0,3}(\d+)/)};
}
const show=(effect,v)=>typeof v==='number'&&PCT.includes(effect)?Number((v*100).toFixed(6))+'%':v??'';
const num=v=>{const m=String(v??'').normalize('NFKC').replace(/,/g,'').trim().match(/^\d+(?:\.\d+)?/);return m?Number(m[0]):null};
const tidy=o=>Object.fromEntries(Object.entries(o).filter(([,v])=>v!==null&&v!==undefined&&v!==''));

/* ---------- 一覧と設定画面(絞り込みと同じ形) ---------- */
let edit=null;const last=(()=>{try{return Number(sessionStorage.getItem(BACK))||0}catch{return 0}})();const box=()=>$('myChars'),el=id=>$('mc-'+id);
const chips=(name,values,pic,cls)=>`<div class="check-options${name==='Attr'?' attribute-options':''}">${values.map((v,i)=>`<label><input type="radio" name="mc${name}" value="${v}"><span class="icon-chip${cls}"><img src="${pic(v,i)}" alt="${v==='全'?'全属性':v}" ${cls?'height="22"':'width="34" height="34"'}></span></label>`).join('')}</div>`;
const field=(id,label,o='')=>`<label>${label}<input type="text" id="mc-${id}" autocomplete="off" ${o}></label>`,number=(id,label)=>field(id,label,'inputmode="numeric"');
const select=(id,label,values,names={})=>`<label>${label}<select id="mc-${id}"><option value="">なし</option>${values.map(v=>`<option value="${v}">${esc(names[v]||v)}</option>`).join('')}</select></label>`;
const attrName=t=>Object.fromEntries(['火','水','風'].map(a=>[a,`${a}属性の${t}`]));
function markup(){return`<section class="char-filter-results"><div class="zk-grid" id="mc-grid"></div></section><section class="zukan-filter char-filter" id="mc-form" hidden><div class="filter-top"><nav class="char-mode-tabs filter-tabs" aria-label="入力の種類"><button type="button" data-mtab="basic">基本情報</button><button type="button" data-mtab="skill">スキル</button></nav><button type="button" class="reset-btn danger" id="mc-del">削除</button></div><div class="zukan-filter-grid"><section class="filter-card" data-mpane="basic"><div class="my-fields">${field('Name','キャラ名','maxlength="40"')}</div><fieldset class="multi-filter"><legend>属性</legend>${chips('Attr',ATTR,(v,i)=>`chara/ui/attr${i+1}.png`,'')}</fieldset><fieldset class="multi-filter"><legend>レア</legend>${chips('Rare',RARE,v=>`chara/ui/rare${v==='伝'?'LG':v}.png`,' rare-chip')}</fieldset><div class="my-fields">${number('Cost','Cost')}${number('Hp','HP')}${number('Pow','Power')}${number('Lb','限界突破数')}${number('Lhp','限界HP')}${number('Lpow','限界Power')}</div></section><section class="filter-card" data-mpane="skill"><div class="my-fields"><div class="my-wide my-skill"><label>ゆるスキル<textarea id="mc-Skill" rows="3"></textarea></label><button type="button" class="reset-btn" id="mc-auto">自動入力</button></div>${number('Turn','必要ターン数')}${select('Eff','スキル効果',KINDS,{色変:'変化'})}${field('Val','効果量','placeholder="例: 95% / 3 / 風"')}${select('App','効果適用者',APPLIERS,attrName('味方'))}${select('Tgt','対象者',TARGETS,attrName('敵'))}${number('Dur','継続ターン数')}</div></section></div><div class="zukan-filter-footer"><button type="button" class="reset-btn" id="mc-close">閉じる</button><button type="button" class="primary" id="mc-ok">確定</button></div></section>`}
function tab(k){box().querySelectorAll('[data-mtab]').forEach(b=>b.classList.toggle('active',b.dataset.mtab===k));box().querySelectorAll('[data-mpane]').forEach(p=>p.hidden=p.dataset.mpane!==k)}
function cell(c){
 const wrap=document.createElement('div'),b=document.createElement('button'),name=document.createElement('small');wrap.className='zk-card-wrap';b.type='button';b.className='zk-card';
 if(c)b.append(createCharIcon(c,{decorative:true}));else{const p=document.createElement('span');p.className='char-icon-frame my-add';p.textContent='＋';b.append(p);b.setAttribute('aria-label','新キャラを追加')}
 b.classList.toggle('is-open',!$('mc-form').hidden&&edit===(c?.id??null));name.textContent=c?.name||'';b.append(name);b.onclick=()=>open(c||null);wrap.append(b);return wrap;
}
function draw(){el('grid').replaceChildren(...list().map(cell),cell(null))}
function open(c){
 edit=c?.id??null;const d=c?.details||{},e=d.skillEffects?.[0]||{},put={Name:c?.name,Cost:d.cost,Hp:d.hp,Pow:d.power,Lb:d.limitBreak,Lhp:d.limitHp,Lpow:d.limitPower,Skill:d.skill,Turn:d.skillTurn};
 for(const[k,v]of Object.entries(put))el(k).value=v??'';box().querySelectorAll('[name=mcAttr]').forEach(x=>x.checked=x.value===d.attribute);box().querySelectorAll('[name=mcRare]').forEach(x=>x.checked=x.value===d.rare);
 AUTO.forEach(k=>left(k,false));putEffect({effect:e.effect,value:show(e.effect,e.value),applier:e.applier,target:e.target,duration:e.duration});
 el('del').hidden=!c;el('form').hidden=false;tab('basic');draw();if(!c)el('Name').focus({preventScroll:true});api.onOpen?.(c);
}
/* 「自動入力」: 読み取れた欄だけ埋める。読み取れなかった欄は今の値のまま、枠の色で知らせる(さわると消える) */
const AUTO=['Turn','Eff','Val','App','Tgt','Dur'];
function left(k,on){(el(k).closest('.coop-styled-select')||el(k)).classList.toggle('my-left',on);el(k).toggleAttribute('aria-invalid',on)}
function auto(){
 const e=parse(el('Skill').value),got={Turn:e.turn,Eff:e.effect,Val:e.value,App:e.applier,Tgt:e.target,Dur:e.duration};
 if(!el('Skill').value.trim()){el('Skill').focus();return showToast('ゆるスキルを入れてください')}
 for(const k of AUTO){if(got[k]){el(k).value=got[k];if(el(k).tagName==='SELECT')uiStyledSelect(el(k),'zk-custom-select')}left(k,!got[k])}
}
function putEffect(e){for(const[id,k]of[['Eff','effect'],['Val','value'],['App','applier'],['Tgt','target'],['Dur','duration']]){el(id).value=e[k]??'';if(el(id).tagName==='SELECT')uiStyledSelect(el(id),'zk-custom-select')}}
/* 入力 → キャラの中身。足りない・おかしいときは [タブ, 入力, 知らせる文] */
function take(){
 const v=id=>el(id).value.trim(),on=n=>box().querySelector(`[name=mc${n}]:checked`)?.value||'',d={attribute:on('Attr'),cost:num(v('Cost')),hp:num(v('Hp')),power:num(v('Pow')),limitBreak:num(v('Lb')),limitHp:num(v('Lhp')),limitPower:num(v('Lpow')),skillTurn:num(v('Turn')),skill:v('Skill'),rare:on('Rare')};
 if(!v('Name'))return['basic','Name','キャラ名を入れてください'];if(!d.attribute)return['basic','','属性を選んでください'];if(!d.rare)return['basic','','レアを選んでください'];
 for(const[k,id,t]of[['cost','Cost','Cost'],['hp','Hp','HP'],['power','Pow','Power']])if(!(d[k]>0))return['basic',id,`${t}を入れてください`];
 if((d.limitHp==null)!==(d.limitPower==null))return['basic',d.limitHp==null?'Lhp':'Lpow','限界HPと限界Powerは両方入れてください'];
 const effect=v('Eff');if(!effect){if(d.skill||d.skillTurn!=null)return['skill','Eff','スキル効果を選んでください'];return{name:v('Name'),details:tidy(d)}}
 const raw=v('Val').normalize('NFKC'),n=num(raw),value=effect==='全体攻撃'?null:effect==='色変'?(ATTR.includes(raw.replace('火風','風火'))?raw.replace('火風','風火'):null):n==null?null:PCT.includes(effect)?Math.round(n*1e4)/1e6:n;
 if(effect!=='全体攻撃'&&(value==null||value===0))return['skill','Val','効果量を入れてください'];if(d.skillTurn==null)return['skill','Turn','必要ターン数を入れてください'];
 const applier=effect==='かばう'?'自身':effect==='かわす'?'リーダー':v('App'),target=v('Tgt');if(!applier&&effect!=='遅延')return['skill','App','効果適用者を選んでください'];
 const attr=x=>['火','水','風'].includes(x)?x:null;
 return{name:v('Name'),details:{...tidy(d),skillEffects:[tidy({effect,value,duration:num(v('Dur')),applier,target,applierAttribute:attr(applier),targetAttribute:attr(target),sourceText:d.skill,needsReview:false})]}};
}
function save(s,id=1){try{localStorage.setItem(KEY,JSON.stringify(s))}catch{return showToast('保存できませんでした')}try{sessionStorage.setItem(BACK,String(id))}catch{}location.reload()}
function ok(){const r=take();if(Array.isArray(r)){tab(r[0]);if(r[1])el(r[1]).focus();return showToast(r[2])}const s=read(),i=s.list.findIndex(c=>c.id===edit);if(i>=0)s.list[i]={id:edit,...r};else s.list.push({id:s.next++,...r});save(s,i>=0?edit:s.next-1)}
function remove(){const s=read(),c=s.list.find(x=>x.id===edit);if(!c||!confirm(`「${c.name}」を削除しますか？`))return;s.list=s.list.filter(x=>x!==c);save(s)}
/* 開発者モードの「新キャラの評価」でも同じ箱を使う。開いたページへ箱ごと移す(app.js の showPage から) */
function place(n){
 const b=box(),host=$('nc-chars');if(n==='newchar'&&host){host.append(b);render(true,true)}else if(n==='zukan'&&b.parentNode===host){$('zkBox').after(b);render(zukanNav.mode==='mine')}
}
function render(on,here){
 const b=box();if(!here&&b.parentNode===$('nc-chars'))return;b.hidden=!on;if(!on)return;
 if(!b.firstChild){b.innerHTML=markup();b.querySelectorAll('[data-mtab]').forEach(x=>x.onclick=()=>tab(x.dataset.mtab));el('ok').onclick=ok;el('del').onclick=remove;el('close').onclick=()=>{el('form').hidden=true;draw();api.onClose?.()};el('auto').onclick=auto;for(const k of AUTO)for(const t of['input','change'])el(k).addEventListener(t,()=>left(k,false));b.querySelectorAll('select').forEach(x=>uiStyledSelect(x,'zk-custom-select'))}
 draw();
}
// 足した・消した直後の開き直しなら true(1回だけ)
const back=()=>{try{const v=sessionStorage.getItem(BACK);sessionStorage.removeItem(BACK);return!!v}catch{return false}};
const api={list,mark,render,place,last,back,parse,any:()=>read().list.length>0};   // onOpen(キャラか null)・onClose は「新キャラの評価」のページが付ける
return api;
})();
