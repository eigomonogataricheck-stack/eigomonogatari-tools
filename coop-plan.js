/* 協力のデッキ提案の判定: 1層ずつ「敵を確定で倒せるか」「味方が倒されるか残るか」を調べる(画面と計算用の Worker の両方で使う) */
// p = {layers, rows, match, cards, effects, fixed, pools, drops, same, full}。中身は coop-proposal.js の coopPlanProblem が作る
// 戦いの決まりは coop-battle.js の coopRunBattle と同じ。確定で倒せる層だけを通すので、1つの層は必ず1ターンで終わる
function coopPlanEngine(p){
 const SLOTS=5,{layers,rows,match,cards,effects,fixed,pools,drops,same,full}=p;
 const root=()=>JSON.stringify([0,Array.from({length:rows},()=>[0,-1,0,0,0,0]),Array(SLOTS).fill(-1),[]]);
 const covers=(x,row,card)=>{let e=effects[x.id];return(!e.self||x.row===row)&&(!e.leader||row===0)&&!!e.ally[card.attribute]};
 const assigned=(row,slot,chosen)=>fixed[row][slot]>=0?fixed[row][slot]:chosen[slot]<0?-1:full?drops[slot][chosen[slot]][row]:chosen[slot];

 // 次の層に出るキャラのうち、まだ決まっていない所の選び方。[{assign:[[枠,割り当て]], dims:[{row,slot,options}], size}]
 function branches(text){
  let[,teams,chosen]=JSON.parse(text),alts=[{assign:[],dims:[]}],open=[...new Set(teams.map((t,row)=>t[1]<0&&fixed[row][t[0]]<0&&chosen[t[0]]<0?t[0]:-1).filter(s=>s>=0))].sort();
  for(let slot of open)alts=full?alts.flatMap(a=>drops[slot].map((_,i)=>({assign:[...a.assign,[slot,i]],dims:[]}))):alts.map(a=>({assign:[],dims:[...a.dims,{row:-1,slot,options:pools[slot]}]}));
  for(let a of alts){
   if(full){let now=chosen.slice();for(let[slot,i]of a.assign)now[slot]=i;teams.forEach((t,row)=>{if(t[1]<0&&assigned(row,t[0],now)<0)a.dims.push({row,slot:t[0],options:pools[t[0]]})})}
   a.size=a.dims.reduce((n,d)=>n*d.options.length,1);
  }
  return alts;
 }
 function pick(alt,index){let out=alt.assign.map(([slot,i])=>[-2,slot,i]);for(let d of alt.dims){let n=d.options.length;out.push([d.row,d.slot,d.options[index%n]]);index=Math.floor(index/n)}return out}

 // 味方の攻撃: 順番・乱数がどうなっても全員倒せるか。敵の残りHPは [最小,最大,ダメージを受けたか] の幅で持つ
 function killsAll(attackers,foes){
  let types=[],counts=[];
  for(let a of attackers){let key=JSON.stringify(a),i=types.findIndex(t=>t.key===key);if(i<0){types.push({...a,key});counts.push(1)}else counts[i]++}
  let memo=new Map();
  const after=(s,i,t)=>{let[lo,hi]=s[i],nh=hi-t.min[i],nl=lo-t.max[i];if(nh<=0)return[[0,0,1]];let live=[Math.max(0,nl),nh,s[i][2]||t.max[i]>0?1:0];return nl<=0?[live,[0,0,1]]:[live]};
  const set=(s,i,v)=>{let n=s.slice();n[i]=v;return n};
  function targets(s,t){
   let living=[];for(let i=0;i<s.length;i++)if(s[i][1]>0)living.push(i);
   let hurt=living.filter(i=>s[i][2]);
   if(hurt.length){let top=Math.min(...hurt.map(i=>s[i][1]/foes[i].max));return hurt.filter(i=>s[i][0]/foes[i].max<=top+1e-9)}
   let best=Math.max(...living.map(i=>t.fit[i]));return living.filter(i=>t.fit[i]>=best-1e-9);
  }
  function hit(s,type,left,rest){
   if(s.every(x=>x[1]<=0))return true;
   if(!left)return next(s,rest);
   let key=type+'|'+left+'|'+rest+'|'+s,known=memo.get(key);if(known!==undefined)return known;
   let t=types[type],ok=targets(s,t).every(i=>after(s,i,t).every(v=>hit(set(s,i,v),type,left-1,rest)));
   memo.set(key,ok);return ok;
  }
  function next(s,rest){
   if(s.every(x=>x[1]<=0))return true;
   let key=rest+'|'+s,known=memo.get(key);if(known!==undefined)return known;
   let ok=rest.some(n=>n>0);
   for(let i=0;ok&&i<types.length;i++){
    if(!rest[i])continue;let less=rest.slice(),t=types[i];less[i]--;
    if(t.all){let list=[s];for(let f=0;f<s.length;f++)if(s[f][1]>0)list=list.flatMap(x=>after(x,f,t).map(v=>set(x,f,v)));ok=list.every(x=>next(x,less))}
    else ok=hit(s,i,t.hits,less);
   }
   memo.set(key,ok);return ok;
  }
  return next(foes.map(f=>[f.max,f.max,0]),counts);
 }

 // 敵の攻撃を受けたあとの row の残りHP。worst=いちばん悪い場合、それ以外はいちばん良い場合
 function remaining(row,events,start,worst,classes){
  let rest=Array(events.length+1).fill(0);for(let i=events.length-1;i>=0;i--)rest[i]=rest[i+1]+(events[i].all?(worst?events[i].max:events[i].min)[row]:0);
  let memo=new Map();
  function go(i,hp){
   if(hp[row]<=0)return 0;
   if(i===events.length)return hp[row];
   let ev=events[i],harm=worst?ev.max:ev.min;
   if(ev.all)return go(i+1,hp.map((h,r)=>h>0?Math.max(0,h-harm[r]):0));
   let key=i+'|'+hp,known=memo.get(key);if(known!==undefined)return known;
   let living=[];for(let r=0;r<hp.length;r++)if(hp[r]>0)living.push(r);
   let guard=living.filter(r=>ev.guard[r]),from=guard.length?guard:living,limit=Math.max(0,hp[row]-rest[i]),seen=new Set(),best=worst?Infinity:-1;
   from=from.slice().sort((a,b)=>worst?(b===row)-(a===row):(a===row)-(b===row));
   for(let r of from){
    if(r!==row){let same=classes[r]+'|'+hp[r];if(seen.has(same))continue;seen.add(same)}
    let now=hp.slice();now[r]=Math.max(0,now[r]-harm[r]);let v=go(i+1,now);
    best=worst?Math.min(best,v):Math.max(best,v);if(worst?best<=limit:best>=limit)break;
   }
   memo.set(key,best);return best;
  }
  return go(0,start.slice());
 }

 // 1層進める。{state, marks} か、だめな理由 {cut:'kill'|'random'|'filter'} を返す。marks = 味方ごとの「出ていた枠+倒された(d)か残った(s)か」
 function step(text,picks){
  let[turn,teams,chosen,saved]=JSON.parse(text),layer=layers[turn],rowPick=Array(rows).fill(-1),fresh=[];
  for(let[row,slot,value]of picks)if(row<0)chosen[slot]=value;else rowPick[row]=value;
  let active=saved.map(([id,left,row,born])=>({id,left,row,born}));
  let out=teams.map(([slot,at,count,uses,lo,hi],row)=>{
   let isNew=at<0;if(isNew){at=assigned(row,slot,chosen);if(at<0)at=rowPick[row];let c=cards[at];count=c.turn-turn;uses=0;lo=hi=c.max}
   return{row,slot,at,card:cards[at],count,uses,lo,hi,isNew,fired:false,mayFall:false};
  });
  const heal=(x,a)=>{if(!covers(x,a.row,a.card))return;let e=effects[x.id];for(let k of['lo','hi'])if(a[k]>0)a[k]=Math.min(Math.max(a[k],a.card.max),a[k]+a.card.max*e.value)};
  for(let x of active)if(effects[x.id].kind==='回復')for(let a of out)heal(x,a);
  let delay=layer.enemies.map(()=>0),earlier=active.slice();
  const fire=a=>{
   a.fired=true;a.uses++;
   for(let id of a.card.effects){
    let e=effects[id],x={id,left:Math.max(1,e.time),row:e.self?a.row:0,born:e.kind==='色変'?turn:0};
    if(e.kind==='短縮'){for(let b of out)if(!b.fired&&covers(x,b.row,b.card))b.count-=Math.max(0,e.number)||0}
    else if(e.kind==='回復'){for(let b of out)heal(x,b);if(e.time>1)active.push(x)}
    else if(e.kind==='遅延')layer.enemies.forEach((f,i)=>{if(e.foe[f.attribute])delay[i]+=Math.max(0,e.number)||0});
    else if(e.kind!=='蘇生'&&e.use)active.push(x);
   }
  };
  const raises=a=>a.card.effects.some(id=>effects[id].kind==='蘇生'),ready=a=>!a.fired&&a.uses<2&&a.card.effects.length>0&&a.count<=0;
  for(let again=true;again;){again=false;for(let a of out)if(ready(a)&&!raises(a)){fire(a);again=true}}
  // 2枠目からの候補は、出てきたターンにスキルを使えるキャラだけ(今までの絞り込み)
  for(let[row,slot,at]of picks)if(row>-2&&slot>0){
   let users=out.filter(a=>a.isNew&&a.slot===slot&&a.at===at&&(row<0?fixed[a.row][slot]<0:a.row===row));
   if(!users.some(a=>a.count<=0)||!full&&slot===3&&turn===3&&!cards[at].lasting)return{cut:'filter'};
   if(row<0&&slot>=2)fresh.push(users);
  }
  // 属性が変わる効果が同じターンに食い違うと、どちらになるかは乱数
  for(let a of out){
   a.attribute=a.card.attribute;let born=-1;
   for(let x of active){let e=effects[x.id];if(e.kind!=='色変'||!e.to||!covers(x,a.row,a.card))continue;if(x.born===born&&e.to!==a.attribute)return{cut:'random',turn};if(x.born>=born){a.attribute=e.to;born=x.born}}
  }
  let foes=layer.enemies,attackers=out.map(a=>{
   let hits=1,all=false,rises=[];
   for(let x of active){let e=effects[x.id];if(!covers(x,a.row,a.card))continue;if(e.kind==='連撃')hits+=Math.max(1,e.number)-1;else if(e.kind==='全体攻撃')all=true;else if(e.kind==='攻撃力アップ')rises.push(e)}
   let fit=foes.map(f=>match[a.attribute]?.[f.attribute]??1),power=foes.map((f,i)=>rises.reduce((v,e)=>e.foe[f.attribute]?v*(1+e.value):v,a.card.power*p.base*fit[i]));
   return{hits,all,fit,min:power.map(v=>Math.floor(v*.9+1e-9)),max:power.map(v=>Math.ceil(v*1.1))};
  });
  // 3枠目からの候補の絞り込み(今までと同じ): 前からの連撃と重なって3回以上になる連撃役と、1人で層を倒しきれない「自分だけ強くなる」役は使わない
  for(let users of fresh){
   let has=(a,kinds,self)=>a.card.effects.some(id=>kinds.includes(effects[id].kind)&&(!self||effects[id].self));
   if(has(users[0],['連撃'])&&users.some(a=>earlier.reduce((n,x)=>effects[x.id].kind==='連撃'&&covers(x,a.row,a.card)&&foes.some(f=>effects[x.id].foe[f.attribute])?n+Math.max(1,effects[x.id].number)-1:n,1)>=3))return{cut:'filter'};
   if(has(users[0],['攻撃力アップ','全体攻撃'],true)&&!users.some(a=>{let t=attackers[a.row];return t.all?foes.every((f,i)=>t.min[i]>=f.max):foes.reduce((n,f,i)=>n+Math.ceil(f.max/t.min[i]),0)<=t.hits}))return{cut:'filter'};
  }
  if(!killsAll(attackers,foes))return{cut:'kill',turn};
  // 最終層は倒しきればクリアのため、敵の攻撃は考慮しない
  if(turn+1===layers.length)return{state:'END',marks:out.map(a=>a.slot+'s').join('')};

  // 敵の攻撃。同時攻撃でなければ、先に倒しきっているので受けない
  let events=[];
  if(same)foes.forEach((f,i)=>{
   if(f.count-1+delay[i]>0)return;
   let harm=out.map(a=>{let v=f.power*.5*1.5*(match[f.attribute]?.[a.attribute]??2/3);for(let x of active){let e=effects[x.id];if(e.foe[f.attribute]&&((e.kind==='シールド'||e.kind==='集中')&&covers(x,a.row,a.card)||e.kind==='かわす'&&a.row===0))v*=1-e.value}return Math.max(0,v)});
   let guard=out.map(a=>active.some(x=>{let e=effects[x.id];return e.foe[f.attribute]&&(e.kind==='集中'&&covers(x,a.row,a.card)||e.kind==='かわす'&&a.row===0)}));
   let ev={all:f.type==='all',guard,min:harm.map(v=>Math.floor(v*.9)),max:harm.map(v=>Math.floor(v*1.1))};
   for(let n=ev.all?1:Number(f.type);n>0;n--)events.push(ev);
  });
  if(events.length){
   let classes=out.map(a=>JSON.stringify(events.map(e=>[e.min[a.row],e.max[a.row],e.guard[a.row]]))),lows=out.map(a=>a.lo),highs=out.map(a=>a.hi),rescue=out.some(a=>ready(a)&&raises(a)),done=new Map();
   for(let a of out){
    let key=classes[a.row]+lows[a.row]+'|'+highs[a.row],known=done.get(key);
    if(!known)done.set(key,known=[remaining(a.row,events,lows,true,classes),remaining(a.row,events,highs,false,classes)]);
    [a.lo,a.hi]=known;a.mayFall=a.lo<=0&&a.hi>0;if(a.mayFall)a.lo=.001;
    if(a.mayFall&&!rescue)return{cut:'random',turn};
   }
  }
  // 蘇生: 倒れた味方がいるときだけ、攻撃のあとに使う。使う順番で結果が変わるなら乱数
  let raisers=out.filter(a=>ready(a)&&raises(a)).map(a=>a.row);
  if(raisers.length&&out.some(a=>a.hi<=0||a.mayFall)){
   let base=JSON.stringify(out.map(a=>[a.count,a.uses,a.fired,a.lo,a.hi,a.mayFall])),kept=active.slice(),results=new Set(),orders=[[]];
   for(let n=0;n<raisers.length;n++)orders=orders.flatMap(o=>raisers.filter(r=>!o.includes(r)).map(r=>[...o,r]));
   for(let order of orders){
    JSON.parse(base).forEach((v,i)=>[out[i].count,out[i].uses,out[i].fired,out[i].lo,out[i].hi,out[i].mayFall]=v);active=kept.slice();
    for(let r of order){
     let a=out[r],list=a.card.effects.filter(id=>effects[id].kind==='蘇生').map(id=>({id,row:r})),helped=out.filter(b=>list.some(x=>covers(x,b.row,b.card)));
     if(!ready(a)||!helped.some(b=>b.hi<=0||b.mayFall))continue;
     if(!helped.some(b=>b.hi<=0))return{cut:'random',turn};
     fire(a);
     for(let x of list)for(let b of helped)if(covers(x,b.row,b.card)&&(b.hi<=0||b.mayFall)){let v=Math.max(1,Math.floor(b.card.max*effects[x.id].value));if(b.mayFall){b.lo=Math.min(b.lo,v);b.hi=Math.max(b.hi,v);b.mayFall=false}else b.lo=b.hi=v}
    }
    if(out.some(a=>a.mayFall))return{cut:'random',turn};
    results.add(JSON.stringify([out.map(a=>[a.count,a.uses,a.fired,a.lo,a.hi]),active.map(x=>[x.id,x.left,x.row,x.born]).sort()]));
    if(results.size>1)return{cut:'random',turn};
   }
  }
  let marks=out.map(a=>a.slot+(a.hi<=0?'d':'s')).join('');
  let nextTeams=out.map(a=>a.hi<=0?[a.slot+1,-1,0,0,0,0]:[a.slot,a.at,(a.fired?a.card.turn:a.count)-1,a.uses,a.lo,a.hi]);
  let left=active.map(x=>[x.id,x.left-1,x.row,x.born]).filter(x=>x[1]>0).sort((a,b)=>a[3]-b[3]||a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
  // もう誰も使わない枠の選び方は忘れる(同じ状態をまとめるため)
  chosen=chosen.map((v,slot)=>nextTeams.some((t,row)=>fixed[row][slot]<0&&(slot>t[0]||slot===t[0]&&t[1]<0))?v:-1);
  return{state:JSON.stringify([turn+1,nextTeams,chosen,left]),marks};
 }
 return{root,branches,pick,step};
}
// jobs = [{node, state, alt, from, to}] をまとめて調べる。通った物は、同じ状態を1つにして返す
function coopPlanRun(engine,jobs){
 let states=[],index=new Map(),edges=[],cuts=[];
 for(let job of jobs){
  let alt=engine.branches(job.state)[job.alt],kill=0,random=0,filter=0;
  for(let i=job.from;i<job.to;i++){
   let picks=engine.pick(alt,i),r=engine.step(job.state,picks);
   if(r.cut){if(r.cut==='kill')kill++;else if(r.cut==='random')random++;else filter++;continue}
   let at=index.get(r.state);if(at===undefined){at=states.length;index.set(r.state,at);states.push(r.state)}
   edges.push([job.node,at,picks,r.marks]);
  }
  cuts.push([job.node,kill,random,filter]);
 }
 return{states,edges,cuts};
}
