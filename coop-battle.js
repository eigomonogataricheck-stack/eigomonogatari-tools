/* 協力ダメージ計算: 戦いを1ターンずつ試す(狙う敵・敵からのダメージ・倒れる味方)と、予想結果の表示 */
const COOP_BATTLE_KEY='eigoCoopEnemyAttack';
const COOP_BATTLE_RUNS=300,COOP_BATTLE_TURNS=99,COOP_POSITIONS=['左','真ん中','右'];
// 敵の攻撃の種類。数 = 1ターンに攻撃する回数、all = 出ている味方全員に当たる
const COOP_ENEMY_ATTACKS={'1':{text:'1回',hits:1},'2':{text:'2連続',hits:2},'3':{text:'3連続',hits:3},all:{text:'全体',hits:1,all:true}};
// 敵の攻撃力は図鑑に無い。無凸Powerの何倍かで見積もる(12 = 協力の録画から逆算した目安)
const COOP_ENEMY_POWER_SCALE=12;
// 倍率を変えられるのは詳細モードだけ。OFF では、保存してある値を残したまま標準の倍率で計算する
function coopEnemyPowerScale(){return coopDetailMode?coopEnemyAttack.scale:COOP_ENEMY_POWER_SCALE}
// {same: 同時攻撃, scale: 無凸Powerの何倍か, enemies: {敵: {count,type,power}}}。標準と違う項目だけを持つ
let coopEnemyAttack={same:true,scale:COOP_ENEMY_POWER_SCALE,enemies:{}};
try{let saved=JSON.parse(localStorage.getItem(COOP_BATTLE_KEY)||'null');if(saved&&typeof saved==='object')coopEnemyAttack={same:saved.same!==false,scale:Number(saved.scale)>=0?Number(saved.scale):COOP_ENEMY_POWER_SCALE,enemies:saved.enemies&&typeof saved.enemies==='object'?saved.enemies:{}}}catch{}
function coopSaveEnemyAttack(){try{localStorage.setItem(COOP_BATTLE_KEY,JSON.stringify(coopEnemyAttack))}catch{}}
function coopEnemyAttackKey(i){return coopCharacterKey(coopEnemies[i].character)||`#${i}`}
function coopEnemyAttackOf(i){
 let e=coopEnemies[i],set=coopEnemyAttack.enemies[coopEnemyAttackKey(i)]||{};
 // 初期値は協力の録画で見た並び(1層は3体とも連続、2層から真ん中が全体)
 let type=COOP_ENEMY_ATTACKS[set.type]?set.type:i>2&&i%3===1?'all':'2';
 let estimate=Math.round((Number(e.character?.details?.power)||0)*coopEnemyPowerScale());
 return{count:Math.max(1,Math.floor(Number(set.count))||1),type,power:Number.isFinite(set.power)?Math.max(0,set.power):estimate,estimate};
}
function coopSetEnemyAttack(i,name,value){
 let key=coopEnemyAttackKey(i),set={...coopEnemyAttack.enemies[key]};
 if(value===null)delete set[name];else set[name]=value;
 if(Object.keys(set).length)coopEnemyAttack.enemies[key]=set;else delete coopEnemyAttack.enemies[key];
 coopSaveEnemyAttack();coopCalculateSoon();
}
// 敵の枠の下に、攻撃カウント・攻撃の種類・攻撃力の欄を足す(詳細モード)
function coopEnemyAttackFields(i){
 let a=coopEnemyAttackOf(i),box=document.createElement('div');
 box.className='coop-enemy-attack';
 box.innerHTML=`<label><span>カウント</span><input type="number" min="1" step="1" inputmode="numeric" value="${a.count}"></label><label><span>攻撃</span><select aria-label="攻撃の種類">${Object.entries(COOP_ENEMY_ATTACKS).map(([k,v])=>`<option value="${k}"${k===a.type?' selected':''}>${v.text}</option>`).join('')}</select></label><label><span>攻撃力</span><input type="number" min="0" step="1" inputmode="numeric" value="${a.power===a.estimate?'':a.power}" placeholder="${a.estimate}"></label>`;
 let [count,power]=box.querySelectorAll('input');
 count.oninput=()=>coopSetEnemyAttack(i,'count',Number(count.value)>1?Math.floor(Number(count.value)):null);
 box.querySelector('select').oninput=ev=>coopSetEnemyAttack(i,'type',ev.target.value);
 power.oninput=()=>coopSetEnemyAttack(i,'power',power.value===''?null:Math.max(0,Number(power.value)||0));
 return box;
}
function coopBindEnemyAttack(){
 let same=$('coopSameTime'),scale=$('coopEnemyScale');if(!same||!scale)return;
 same.checked=coopEnemyAttack.same;scale.value=coopEnemyAttack.scale;if(same.uiSwitch)uiSyncSwitch(same);
 same.onchange=()=>{coopEnemyAttack.same=same.checked;coopSaveEnemyAttack();calculateCoop()};
 scale.oninput=()=>{coopEnemyAttack.scale=scale.value===''?COOP_ENEMY_POWER_SCALE:Math.max(0,Number(scale.value)||0);coopSaveEnemyAttack();if(coopDetailMode)renderCoopEnemies();coopCalculateSoon()};
}
function coopResetEnemyAttack(){coopEnemyAttack={same:true,scale:COOP_ENEMY_POWER_SCALE,enemies:{}};coopSaveEnemyAttack();coopBindEnemyAttack()}

// 毎回同じ答えになるように、乱数は決まった種から作る
function coopRandom(seed){return()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function coopAllyHp(c,power){
 let d=c.details||{},full=Number(d.limitHp??d.hp)||0;
 if(!limitBreakMax(c))return full;
 let k=limitBreakFind(c,'power',power);return k<0?full:limitBreakValue(c,'hp',k);
}
// 戦いに出す1体(予想結果とデッキ提案で共通)
function coopBattleMember(c,row,slot,power){
 let turn=Number(c.details?.skillTurn),effects=skillEffectsOf(c).filter(coopStructuredEffectValid).map(e=>({e,kind:en(e),value:amt(e)/100,number:Math.floor(raw(e.value??e.amount)),time:Number(e.duration)||0,ally:{},foe:{}}));
 return{c,row,slot,power,max:coopAllyHp(c,power),attribute:norm(c.details?.attribute),turn:Number.isFinite(turn)?turn:0,effects};
}
function coopBattleSetup(){
 let layers=[];
 for(let layer=0;layer<5;layer++){
  let enemies=[0,1,2].map(pos=>{let i=layer*3+pos,hp=coopScaledHp(i);return hp>0?{pos,index:i,max:hp,attribute:coopEnemies[i].attribute,...coopEnemyAttackOf(i)}:null}).filter(Boolean);
  if(enemies.length)layers.push({layer,enemies});
 }
 let rows=[];
 for(let r=0;r<coopVisibleRows;r++){
  let members=coopDecks[r].map((c,slot)=>c?coopBattleMember(c,r,slot,coopDisplayPower(c,coopDeckPowers[r]?.[slot])):null).filter(Boolean);
  if(members.length)rows.push({row:r,members});
 }
 return{layers,rows,base:coopFixedDamageMultiplier()/.9,same:coopEnemyAttack.same};
}
function coopShuffle(list,random){let a=list.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
// 1回の戦いを最後まで進める。worst=味方の乱数は最低・敵の乱数は最高
function coopRunBattle(setup,random,{worst=false,log=null,stats=null}={}){
 let allyRoll=()=>worst?.9:.9+random()*.2,enemyRoll=()=>worst?1.1:.9+random()*.2;
 let teams=setup.rows.map(({row,members})=>({row,at:0,members:members.map(m=>({m,hp:m.max,count:m.turn,uses:0,fired:false}))}));
 let active=[],total=0,fallen=0;
 let front=()=>teams.map(t=>t.members[t.at]).filter(Boolean);
 // 効果が誰に掛かるか・どの敵に効くかは戦いの間変わらないので、1回調べたら覚えておく
 let covers=(x,a)=>x.ally[a.m.row*5+a.m.slot]??=!!coopAllyMatchesEffect(x.e,x.owner.c,a.m.c,x.owner.slot,x.owner.row,a.m.row,a.m.slot);
 let aims=(x,f)=>x.foe[f.e.attribute]??=!!targetMatches(x.e,f.e.attribute);
 let having=(a,kind)=>active.filter(x=>x.kind===kind&&covers(x,a));
 let attributeOf=a=>{let at=a.m.attribute;for(let x of having(a,'色変'))at=coopChangedAttribute(x.e,at);return at};
 let heal=(x,a)=>{if(a.hp>0&&covers(x,a))a.hp=Math.min(Math.max(a.hp,a.m.max),a.hp+a.m.max*x.value)};
 for(let li=0;li<setup.layers.length;li++){
  // 最終層は倒しきればクリアのため、同時攻撃にせず敵の攻撃は味方の攻撃後だけ
  let {layer,enemies}=setup.layers[li],foes=enemies.map(e=>({e,hp:e.max,left:e.count})),stat=stats?.[li],startTurn=total,same=setup.same&&li<setup.layers.length-1;
  if(stat)stat.reached++;
  while(foes.some(f=>f.hp>0)){
   if(++total>COOP_BATTLE_TURNS||!front().length)return{clear:false,failed:layer,turns:total-1,fallen};
   let out=coopShuffle(front(),random),note=log?{layer,turn:total,attacks:[],hurts:[],down:[]}:null;if(log)log.push(note);
   for(let x of active)if(x.kind==='回復')for(let a of out)heal(x,a);
   // スキル: 短縮で使えるようになった味方も同じターンに使う
   let fired=new Set(),again=true;
   let fire=a=>{fired.add(a);a.fired=true;a.uses++;for(let k of a.m.effects){let x={...k,owner:a.m,left:Math.max(1,k.time)};if(k.kind==='短縮'){for(let b of out)if(!b.fired&&covers(x,b))b.count-=Math.max(0,k.number)||0}else if(k.kind==='回復'){for(let b of out)heal(x,b);if(k.time>1)active.push(x)}else if(k.kind==='遅延'){for(let f of foes)if(f.hp>0&&aims(k,f))f.left+=Math.max(0,k.number)||0}else if(k.kind!=='蘇生')active.push(x)}};
   let ready=a=>!a.fired&&a.uses<2&&a.m.effects.length>0&&a.count<=0,raises=a=>a.m.effects.some(k=>k.kind==='蘇生');
   while(again){again=false;for(let a of out)if(ready(a)&&!raises(a)){fire(a);again=true}}
   let enemyTurn=()=>{
    for(let f of foes){
     if(f.hp<=0||--f.left>0)continue;f.left=f.e.count;
     let kind=COOP_ENEMY_ATTACKS[f.e.type];
     let hit=a=>{
      let at=attributeOf(a),power=f.e.power*.5*1.5*(MATCH[f.e.attribute]?.[at]??2/3)*enemyRoll();
      for(let x of active)if((x.kind==='シールド'||x.kind==='集中')&&covers(x,a)&&aims(x,f))power*=1-x.value;
      for(let x of active)if(x.kind==='かわす'&&a.m.row===0&&aims(x,f))power*=1-x.value;
      let damage=Math.max(0,Math.floor(power)),alive=a.hp>0;a.hp=Math.max(0,a.hp-damage);
      if(stat){let s=stat.allies[a.m.row+':'+a.m.slot];if(s)s.hurt+=damage}
      if(note){note.hurts.push({pos:f.e.pos,a:a.m,damage});if(alive&&a.hp<=0)note.down.push(a.m)}
     };
     if(kind.all){for(let a of out)if(a.hp>0)hit(a);continue}
     for(let n=0;n<kind.hits;n++){
      let living=out.filter(a=>a.hp>0);if(!living.length)break;
      let guard=living.filter(a=>active.some(x=>aims(x,f)&&(x.kind==='集中'&&covers(x,a)||x.kind==='かわす'&&a.m.row===0)));
      let from=guard.length?guard:living;hit(from[Math.floor(random()*from.length)]);
     }
    }
   };
   if(stat)for(let a of out){let key=a.m.row+':'+a.m.slot,s=stat.allies[key]||=({m:a.m,seen:new Set(),turns:0,aim:[0,0,0],damage:0,hurt:0,down:0});s.turns++;s.seen.add(stat.reached)}
   if(same)enemyTurn();
   // 答えた順に攻撃。同時攻撃のターンは、倒された味方も攻撃を終えている
   for(let a of coopShuffle(out,random)){
    if(!same&&a.hp<=0)continue;
    let at=attributeOf(a),hits=1,all=false,rises=[];
    for(let x of active){if(!covers(x,a))continue;if(x.kind==='連撃')hits+=Math.max(1,x.number)-1;else if(x.kind==='全体攻撃')all=true;else if(x.kind==='攻撃力アップ'&&Number.isFinite(x.value))rises.push(x)}
    let fit=f=>MATCH[at]?.[f.e.attribute]??1;
    let strike=f=>{let power=a.m.power*setup.base*fit(f)*allyRoll();for(let x of rises)if(aims(x,f))power*=1+x.value;f.hp=Math.max(0,f.hp-power);if(stat)stat.allies[a.m.row+':'+a.m.slot].damage+=power;if(note)note.attacks.push({a:a.m,pos:f.e.pos,damage:Math.floor(power),kill:f.hp<=0})};
    if(all){for(let f of foes)if(f.hp>0)strike(f);continue}
    for(let n=0;n<hits;n++){
     let living=foes.filter(f=>f.hp>0);if(!living.length)break;
     // 指定なしの狙い: HPの割合が低い → 属性の相性が良い → 残りからランダム
     for(let score of [f=>f.hp/f.e.max,f=>-fit(f)]){let best=Math.min(...living.map(score));living=living.filter(f=>score(f)<=best+1e-9)}
     let f=living[Math.floor(random()*living.length)];
     if(stat&&n===0)stat.allies[a.m.row+':'+a.m.slot].aim[f.e.pos]++;
     strike(f);
    }
   }
   if(!same)enemyTurn();
   for(let a of out)if(ready(a)&&raises(a)&&out.some(b=>b.hp<=0&&a.m.effects.some(k=>k.kind==='蘇生'&&covers({...k,owner:a.m},b)))){
    fire(a);for(let k of a.m.effects)if(k.kind==='蘇生')for(let b of out)if(b.hp<=0&&covers({...k,owner:a.m},b)){b.hp=Math.max(1,Math.floor(b.m.max*k.value));if(note)note.down=note.down.filter(m=>m!==b.m)}
   }
   for(let x of active)x.left--;active=active.filter(x=>x.left>0);
   for(let t of teams){let a=t.members[t.at];if(a&&a.hp<=0){fallen++;if(stat)stat.allies[a.m.row+':'+a.m.slot].down++;t.at++}}
   for(let t of teams)for(let a of t.members.slice(t.at)){if(a.fired){a.fired=false;a.count=a.m.turn}a.count--}
  }
  if(stat){stat.cleared++;stat.turns+=total-startTurn}
 }
 return{clear:true,failed:null,turns:total,fallen};
}
let coopLastBattle=null,coopBattleCacheKey='';
function coopSimulate(setup){
 let certain=true;
 for(let i=0;i<COOP_BATTLE_RUNS&&certain;i++)certain=coopRunBattle(setup,coopRandom(i+1),{worst:true}).clear;
 let stats=setup.layers.map(({layer,enemies})=>({layer,enemies,reached:0,cleared:0,turns:0,allies:{}})),results=[];
 for(let i=0;i<COOP_BATTLE_RUNS;i++)results.push(coopRunBattle(setup,coopRandom(10001+i),{stats}));
 let wins=results.filter(r=>r.clear).length,fails={};
 for(let r of results)if(!r.clear)fails[r.failed]=(fails[r.failed]||0)+1;
 let failed=Object.keys(fails).sort((a,b)=>fails[b]-fails[a])[0],same=results.map((r,i)=>({...r,i})).filter(r=>wins*2>=results.length?r.clear:!r.clear&&String(r.failed)===failed);
 // 流れの例は、多い方の結果のうち、ターン数がちょうど真ん中の回
 let sample=same.sort((a,b)=>a.turns-b.turns||a.i-b.i)[Math.floor(same.length/2)],log=[];
 coopRunBattle(setup,coopRandom(10001+sample.i),{log});
 let mean=f=>results.reduce((s,r)=>s+f(r),0)/results.length;
 return{certain:certain&&wins===results.length,wins,rate:wins/results.length,failed:failed===undefined?null:Number(failed),stats,log,sample,turns:mean(r=>r.turns),fallen:mean(r=>r.fallen)};
}
function coopDisplayPower(c,powerOverride=null){let d=c?.details||{},value=Number(powerOverride);return Math.max(0,coopDetailMode&&powerOverride!==null&&powerOverride!==undefined&&powerOverride!==''&&Number.isFinite(value)?value:Number(d.limitPower??d.power??0)||0)}
function coopRateText(rate){let p=Math.round(rate*100);return`${rate>0&&p===0?1:rate<1&&p===100?99:p}%`}
// 数字を打っている途中は、打ち終わるのを少し待ってから計算する
let coopCalculateTimer=0;
function coopCalculateSoon(){clearTimeout(coopCalculateTimer);coopCalculateTimer=setTimeout(calculateCoop,250)}
function calculateCoop(){
 clearTimeout(coopCalculateTimer);
 let text=$('coopClearResult'),box=$('coopManualJudge');if(!text)return;
 let setup=coopBattleSetup(),status='empty',label;
 if(!setup.rows.length)label='味方デッキを入力してください';
 else if(!setup.layers.length)label='敵を入力してください';
 else{
  let key=JSON.stringify([setup.layers,setup.base,setup.same,setup.rows.map(r=>r.members.map(m=>[coopCharacterKey(m.c),m.row,m.slot,m.power,m.max]))]);
  if(key!==coopBattleCacheKey){coopLastBattle={setup,...coopSimulate(setup)};coopBattleCacheKey=key}
  let b=coopLastBattle,layer=b.failed===null?'':`(${b.failed+1}層目)`;
  status=b.certain?'certain':b.wins?'random':'failed';
  label=b.certain?`確定撃破(約${Math.round(b.turns)}ターン)`:b.wins?`ランダム撃破 ${b.wins===COOP_BATTLE_RUNS?'99%以上':coopRateText(b.rate)}${layer}`:`撃破不可${layer}`;
 }
 if(status==='empty'){coopLastBattle=null;coopBattleCacheKey=''}
 text.textContent=label;if(box)box.dataset.status=status;
 coopSyncTabs();
}

/* ===== 「詳しく見る」の中身 ===== */
function coopJudgeIcon(c){return c?.imageUrl?charIconHTML(c,{lazy:false,decorative:true,className:'coop-judge-icon'}):''}
function coopBattleAllyHtml(s,layerStat){
 let aimed=s.aim.reduce((a,b)=>a+b,0),n=v=>Math.round(v).toLocaleString(),m=s.m;
 let aim=aimed?s.aim.map((v,pos)=>({v,pos})).filter(x=>x.v).sort((a,b)=>b.v-a.v).map(x=>`<span>${COOP_POSITIONS[x.pos]} ${coopRateText(x.v/aimed)}</span>`).join(' '):s.damage?'全体':'攻撃前に終了';
 return`<div class="coop-judge-attack"><div class="coop-judge-attack-head"><span class="coop-judge-deck-tag">デッキ${m.row+1}</span>${coopJudgeIcon(m.c)}<div class="coop-judge-attack-meta"><b>${esc(m.c.name)}</b><span>${esc(m.attribute)} / HP ${n(m.max)} / Power ${n(m.power)}</span></div></div><div class="coop-judge-dmg-row"><span class="coop-judge-dmg"><small>狙う敵</small>${aim}</span><span class="coop-judge-dmg"><small>与えるダメージ</small>${n(s.damage/s.turns)}</span><span class="coop-judge-dmg"><small>受けるダメージ</small>${n(s.hurt/s.turns)}</span><span class="coop-judge-dmg"><small>この層で倒れる</small>${coopRateText(s.down/s.seen.size)}</span></div></div>`;
}
function coopBattleFlowHtml(log){
 let tag=m=>`デッキ${m.row+1} ${esc(m.c.name)}`,join=(list,by,line)=>{let groups=[];for(let x of list){let last=groups.at(-1);if(last&&by(last[0])===by(x))last.push(x);else groups.push([x])}return groups.map(line).join('')};
 return log.map(t=>`<li><b>${t.turn}ターン目</b><ul>${join(t.attacks,x=>x.a.row,g=>`<li>${tag(g[0].a)} → ${g.map(x=>`${COOP_POSITIONS[x.pos]} ${x.damage.toLocaleString()}${x.kill?'(撃破)':''}`).join('、')}</li>`)}${join(t.hurts,x=>x.pos,g=>`<li class="is-enemy">敵の${COOP_POSITIONS[g[0].pos]} → ${g.map(x=>`デッキ${x.a.row+1} ${x.damage.toLocaleString()}`).join('、')}</li>`)}${t.down.length?`<li class="is-down">倒れた味方: ${t.down.map(tag).join('、')}</li>`:''}</ul></li>`).join('');
}
function renderCoopJudgeDetailBody(){
 let b=coopLastBattle;
 if(!b)return'<p class="coop-judge-detail-empty">敵と味方デッキを入力すると、各層の詳細が表示されます。</p>';
 let status=$('coopManualJudge')?.dataset.status||'empty',level=$('coopQuestionLevel')?.selectedOptions?.[0]?.textContent||'';
 let summary=`<section class="coop-judge-summary" data-status="${status}"><div class="coop-judge-summary-main"><span class="coop-judge-badge">${esc($('coopClearResult').textContent)}</span><span class="coop-judge-cond">${$('coopSelfMode')?.checked?'自力':'他力'} / 問題:${esc(level)} / ${b.setup.rows.length}デッキ / 倒れる味方 平均${b.fallen.toFixed(1)}体</span></div><p class="coop-judge-note">敵の攻撃力は、無凸Powerからの見積もりです(実際の値は未確認)。攻撃カウント・攻撃の種類・同時攻撃は、ゲームの敵カードの表示に合わせてください。</p></section>`;
 let layers=b.stats.map(s=>{
  let rate=s.reached?s.cleared/s.reached:0,state=!s.reached?'pending':b.certain||rate===1?'certain':s.cleared?'random':'failed';
  let badge=!s.reached?'ここまで進めない':s.cleared?`撃破 ${coopRateText(rate)}・平均${(s.turns/s.cleared).toFixed(1)}ターン`:'撃破不可';
  let foes=[0,1,2].map(pos=>{let e=s.enemies.find(x=>x.pos===pos);if(!e)return`<div class="coop-judge-enemy is-empty"><span class="coop-judge-pos">${COOP_POSITIONS[pos]}</span><span>未入力</span></div>`;let c=coopEnemies[e.index].character;return`<div class="coop-judge-enemy"><span class="coop-judge-pos">${COOP_POSITIONS[pos]}</span>${coopJudgeIcon(c)}<div class="coop-judge-enemy-info"><b>${esc(c?.name||'手入力')}</b><span>${esc(e.attribute)} / HP ${e.max.toLocaleString()}</span><span>${COOP_ENEMY_ATTACKS[e.type].text} / カウント${e.count} / 攻撃力 ${e.power.toLocaleString()}</span></div></div>`}).join('');
  let allies=Object.values(s.allies).filter(a=>a.seen.size>=s.reached*.05).sort((a,c)=>a.m.row-c.m.row||a.m.slot-c.m.slot).map(a=>coopBattleAllyHtml(a,s)).join('');
  let flow=b.log.filter(t=>t.layer===s.layer);
  return`<section class="coop-judge-layer" data-status="${state}"><header class="coop-judge-layer-head"><h3>${s.layer+1}層</h3><span class="coop-judge-layer-badge">${badge}</span></header><div class="coop-judge-enemies">${foes}</div>${allies?`<div class="coop-judge-attacks">${allies}</div>`:''}${flow.length?`<details class="coop-judge-flow"><summary>戦いの流れの例</summary><ol>${coopBattleFlowHtml(flow)}</ol></details>`:''}</section>`;
 }).join('');
 return`${summary}<div class="coop-judge-layers">${layers}</div>`;
}
