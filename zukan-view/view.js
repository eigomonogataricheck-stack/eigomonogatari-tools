// 図鑑風画像の表示(作る元: 03_仮想対戦/図鑑画像メーカー/make_view.py。直接直さない)
(()=>{
'use strict';
const ASSETS={"back": "assets/a00.png", "ball1": "assets/a01.png", "ball2": "assets/a02.png", "ball3": "assets/a03.png", "ball4": "assets/a04.png", "ball5": "assets/a05.png", "ball6": "assets/a06.png", "ball7": "assets/a07.png", "bg1_1": "assets/a08.jpg", "bg1_2": "assets/a09.jpg", "bg1_3": "assets/a10.jpg", "bg1_4": "assets/a11.jpg", "bg1_5": "assets/a12.jpg", "bg2_1": "assets/a13.jpg", "bg2_2": "assets/a14.jpg", "bg2_3": "assets/a15.jpg", "bg2_4": "assets/a16.jpg", "bg2_5": "assets/a17.jpg", "bg3_1": "assets/a18.jpg", "bg3_2": "assets/a19.jpg", "bg3_3": "assets/a20.jpg", "bg3_4": "assets/a21.jpg", "bg3_5": "assets/a22.jpg", "bg4_1": "assets/a23.jpg", "bg4_2": "assets/a24.jpg", "bg4_3": "assets/a25.jpg", "bg4_4": "assets/a26.jpg", "bg4_5": "assets/a27.jpg", "bg5_1": "assets/a28.jpg", "bg5_2": "assets/a29.jpg", "bg5_3": "assets/a30.jpg", "bg5_4": "assets/a31.jpg", "bg5_5": "assets/a32.jpg", "bg6_1": "assets/a33.jpg", "bg6_2": "assets/a34.jpg", "bg6_3": "assets/a35.jpg", "bg6_4": "assets/a36.jpg", "bg6_5": "assets/a37.jpg", "bg7_1": "assets/a38.jpg", "bg7_2": "assets/a39.jpg", "bg7_3": "assets/a40.jpg", "bg7_4": "assets/a41.jpg", "bg7_5": "assets/a42.jpg", "cam": "assets/a43.png", "face": "assets/a44.png", "flame1_1": "assets/a45.png", "flame1_2": "assets/a46.png", "flame1_3": "assets/a47.png", "flame1_4": "assets/a48.png", "flame2_1": "assets/a49.png", "flame2_2": "assets/a50.png", "flame2_3": "assets/a51.png", "flame2_4": "assets/a52.png", "flame3_1": "assets/a53.png", "flame3_2": "assets/a54.png", "flame3_3": "assets/a55.png", "flame3_4": "assets/a56.png", "font": "assets/a57.otf", "foot": "assets/a58.png", "frame": "assets/a59.png", "frame4": "assets/a60.png", "frame5": "assets/a61.png", "frame6": "assets/a62.png", "gachaback": "assets/a63.png", "max": "assets/a64.png", "miniback1": "assets/a65.png", "miniback2": "assets/a66.png", "miniback3": "assets/a67.png", "miniback4": "assets/a68.png", "miniback5": "assets/a69.png", "miniback6": "assets/a70.png", "miniback7": "assets/a71.png", "miniwaku1": "assets/a72.png", "miniwaku2": "assets/a73.png", "miniwaku3": "assets/a74.png", "miniwaku4": "assets/a75.png", "miniwaku5": "assets/a76.png", "miniwaku6": "assets/a77.png", "miniwaku7": "assets/a78.png", "msgbase": "assets/a79.png", "msgface": "assets/a80.png", "msgwin": "assets/a81.png", "panel_1": "assets/a82.png", "panel_2": "assets/a83.png", "panel_2m": "assets/a84.png", "panel_3": "assets/a85.png", "r_CR": "assets/a86.png", "r_MZR": "assets/a87.png", "r_N": "assets/a88.png", "r_R": "assets/a89.png", "r_ZR": "assets/a90.png", "r_\u4f1d": "assets/a91.png", "share": "assets/a92.png", "story": "assets/a93.png", "syozi": "assets/a94.png", "titleback": "assets/a95.png", "trans": "assets/a96.png", "voice": "assets/a97.png", "zukan": "assets/a98.png"},im={};
const load=(src,cors)=>new Promise((ok,ng)=>{const i=new Image();if(cors)i.crossOrigin='anonymous';i.onload=()=>ok(i);i.onerror=ng;i.src=src});
const script=src=>new Promise((ok,ng)=>{const s=document.createElement('script');s.charset='utf-8';s.src=src;s.onload=ok;s.onerror=ng;document.head.append(s)});
let ready=null,dataReady=null;
const loadData=()=>dataReady||(dataReady=script(ZukanView.base+'data.js?v=20261210-fix22').catch(e=>{dataReady=null;throw e}));
const pending={};
const asset=k=>pending[k]||(pending[k]=load(ZukanView.base+ASSETS[k]+'?v=a37ae19d').then(i=>im[k]=i).catch(e=>{delete pending[k];throw e}));
const prepare=()=>ready||(ready=(async()=>{
  await loadData();
  await Promise.all(Object.keys(ASSETS).filter(k=>k!=='font').map(asset));
  const f=new FontFace('zfont',`url(${ZukanView.base+ASSETS.font})`);await f.load();document.fonts.add(f);
})().catch(e=>{ready=null;throw e}));
// キャラの絵はサイト内の画像フォルダから読む(作る元: 01_サイト設定/4_図鑑データ/chara_images.py)
function urlOf(id,kind){
  const num=String(id??'').trim();
  return /^\d+$/.test(num)?`${ZukanView.chara}${kind==='art'?'card':'icon'}/${num}.webp`:'';
}
function fetchImg(url){return url?load(url):Promise.resolve(null)}
// 先読みした画像の Promise を id ごとに覚える(使い終わったら消す・失敗時は残さない)
const cache=new Map();
function preload(id){
  const key=String(id);
  if(cache.has(key))return cache.get(key);
  const p=Promise.all(['art','icon'].map(k=>fetchImg(urlOf(id,k)).catch(()=>null)))
    .then(([art,icon])=>{if((!art||!icon)&&cache.get(key)===p)cache.delete(key);return {art,icon}});
  cache.set(key,p);
  return p;
}
function drop(){cache.clear()}
const turn=new WeakMap();
const dataOf=id=>Object.assign({},window.ZUKAN_VIEW_DATA[id]||{id,name:''},{art:String(id),icon:'',frame:'auto',lvm:'1',hpm:'1',pwm:'1'});
// 描く関数一式(template.html から)。canvas ごとに作る
function painter(g,data){
  const v=k=>String(data[k]??'');
  const user={art:null,icon:null,face:null},remote={art:null,icon:null};
const R=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
const img=(i,x,y,w,h)=>{if(i)g.drawImage(i,x,y,w,h)};
function nine(i,x,y,w,h,s,d){ // 四隅を保って伸ばす
  const sx=[0,s,i.width-s,i.width],sy=[0,s,i.height-s,i.height],dx=[x,x+d,x+w-d,x+w],dy=[y,y+d,y+h-d,y+h];
  for(let a=0;a<3;a++)for(let b=0;b<3;b++)g.drawImage(i,sx[a],sy[b],sx[a+1]-sx[a],sy[b+1]-sy[b],dx[a],dy[b],dx[a+1]-dx[a],dy[b+1]-dy[b]);
}
// 実機の折り返し(撮影641枚で確認): 32px の整数の送り幅で数え、禁則なし。折るのはゆるスキル文だけ
function wrap(t,w,size){
  g.font='32px zfont, sans-serif';const out=[];
  for(const p of t.split('\n')){let l='',n=0;for(const c of p){const a=Math.round(g.measureText(c).width)*size/32;if(l&&n+a>w){out.push(l);l='';n=0}l+=c;n+=a}out.push(l)}
  return out;
}
// 座標と文字の大きさは APK の PopUpCharactorDetail・PartCard の定義(720x1280、y は下から上。07_apkファイル/取り出し/配置_*.json)
// anchor は Unity の TextMesh と同じ 0〜8(左上・中上・右上・左中・中央・右中・左下・中下・右下)
function T(t,x,y,anchor,size,color,{max=720,edge='#180900',ew=3,line=0}={}){
  if(!t)return;
  g.font=`${size}px zfont, sans-serif`;g.textAlign=['left','center','right'][anchor%3];g.textBaseline='alphabetic';g.lineJoin='round';
  const m=g.measureText('あ'),a=m.fontBoundingBoxAscent,d=m.fontBoundingBoxDescent,ls=String(t).split('\n'),lh=(a+d)*(line||1),h=(ls.length-1)*lh;
  const row=Math.floor(anchor/3),first=1280-y+(row===0?a:row===1?(a-d)/2-h/2:-d-h);
  ls.forEach((q,i)=>{if(edge){g.strokeStyle=edge;g.lineWidth=ew;g.strokeText(q,x,first+i*lh,max)}g.fillStyle=color;g.fillText(q,x,first+i*lh,max)});
}
// 画像: 中心で置く物と、左下で置く物
const mid=(i,x,y,w,h,flip)=>{if(!i)return;g.save();g.translate(x,1280-y);if(flip)g.scale(-1,1);g.drawImage(i,-w/2,-h/2,w,h);g.restore()};
const low=(i,x,y,w,h)=>img(i,x,1280-y-h,w,h);
function btn(i,x,y,w,h,label,size=23){mid(i,x,y,w,h);T(label,x+2,y-2,4,size,'#180900',{edge:null,max:w-8});T(label,x,y,4,size,'#ececec',{edge:null,max:w-8})}
// カード(背景・絵・枠・属性の丸)。図鑑の表示部品 ZukanView.card もこれだけを描く
function drawCard(){
  const at=v('attr');
  const cx=204,cy=1280-648-476,cw=322,ch=476;
  const level={N:1,R:2,CR:3,ZR:4}[v('rare')]||(v('rare')?5:1);
  if(at)img(im[`bg${at}_${level<4?1:5}`],cx,cy,cw,ch);else R(cx,cy,cw,ch,'#d8d2cc');
  const art=user.art||remote.art;
  if(art){const r=user.art?Math.min(cw/art.width,ch/art.height):.7,w=art.width*r,h=art.height*r;img(art,cx+(user.art?(cw-w)/2:0),cy+ch-h,w,h)}
  const stage=Math.min(4,Math.max(1,parseInt(v('form'))||1)),fr={ZR:'frame4',MZR:'frame5','伝':'frame6'}[v('rare')]||(level<4&&v('rare')?`flame${level}_${stage}`:'');
  if(v('frame')&&fr)img(im[fr],cx,cy,cw,ch);
  low(im['ball'+at],cx+6*.7,648+617*.7,58*.7,58*.7);
}
function draw(){
  g.setTransform(1.25,0,0,1.25,0,0);g.imageSmoothingQuality='high';
  // 背景と台座: 黒幕のあと、配信素材 GachaBack(576x1024 を 1.25 倍)を左下 (0,118.7) に置く
  R(0,0,720,1280,'#000');low(im.gachaback,0,118.7,720,1280);
  // 名前の帯
  mid(im.titleback,360,1217,721,98);
  T(v('name'),368,1191,7,44.8,'#75133a',{max:560,edge:'#75133a',ew:1});
  low(im.back,-4.5,1161,108,108);
  mid(im.syozi,676,1218.6,73,73);
  // 左の列
  mid(im.panel_1,81,1040,214,41,true);mid(im.panel_2m,81,964.3,214,56);mid(im.panel_2m,81,911.2,214,56);mid(im.panel_2,81,765,214,56,true);mid(im.panel_2m,81,674,214,56);
  const at=v('attr'),icon=user.icon||remote.icon;
  low(im['miniback'+at],45,1033,120,120);
  if(icon){g.save();g.beginPath();g.rect(48,1280-1150,114,114);g.clip();low(icon,48,1036,114,114);g.restore()}
  low(im['miniwaku'+at],45,1033,120,120);
  const rare=im['r_'+v('rare')];
  if(rare){const w=Math.min(77,rare.width*41/rare.height),h=rare.height*w/rare.width;low(rare,164-w,1034,w,h)}
  T('出身地',16,981.6,6,29,'#fff');
  T(v('from1'),115,946.4,7,25.6,'#ffffb7',{max:156});T(v('from2'),115,900.3,7,25.6,'#ffffb7',{max:156});
  T('所持数',19,782,6,29,'#fff');T(v('own'),130,748,7,32,'#ffffb7',{max:108});
  T('最大突破数',19,697,6,29,'#fff');T(v('lb'),167,656,8,32,'#ffffb7',{max:130});
  // カード。絵は原寸の 0.7 倍で左下を合わせる(ゲームと同じ。引き伸ばさない)
  drawCard();
  btn(im.story,74,601,126,45,'ranking');
  btn(im.story,364,610,126,45,'ストーリー');
  // 右の列
  mid(im.panel_1,646,1088,214,41);mid(im.panel_1,646,1033,214,41);
  for(const y of [872,757,639])mid(im.panel_3,646,y,214,78);
  T('Cost',544,1089,6,32,'#fff');T(v('cost'),674,1077,7,28.8,'#ffffb7',{max:80});
  T('Form',545,1034,6,32,'#fff');T(v('form'),672,1019,7,28.8,'#ffffb7',{max:80});
  const [now,last]=v('form').split('/').map(Number);
  if(now){mid(im.story,635.8,980.2,139,45);T(now<last?'進化先を確認':'進化元を確認',581.7,988.1,0,18,'#fff',{edge:null,max:130})}
  for(const [name,key,x,y,tx,ty,py,my] of [['Level','lv',549.2,898,657,860,831,910],['HP','hp',550,786,673,748,718,796],['Power','pw',548,670,673,630,600,681]]){
    T(name,x,y,6,32,'#fff');
    if(v(key+'m')&&v(key))mid(im.max,687,my,55,21);
    T(v(key),tx,ty,7,32,'#ffffb7',{max:160});
    const p=v(key+'p').trim().replace(/^\+/,'');
    if(p)T('+'+p,712,py,8,25.6,'#0fd042',{max:160});
  }
  // スキル
  for(const [y,h] of [[445.3,120],[298,156],[445.3,120],[298,156]])nine(im.frame,0,1280-y-h,720,h,54,54); // 定義では SkillGroupEmpty と SkillGroup の2枚が重なる
  T('リーダスキル',28.8,513.6,6,28.8,'#ff5353',{max:190});
  T(v('ln'),447,504,7,32,'#fff',{max:520});
  T(v('ld'),19,473.4,6,25.6,'#fff',{max:700,edge:null});
  T('ゆるスキル',28.8,402,6,32,'#ff9b53',{max:190});
  T(v('yn'),446,381,7,35.2,'#fff',{max:525});
  T('必要ターン数:',30,380,6,18,'#ff9b53',{max:110});T(v('yt'),142,375,6,28.8,'#ff9b53',{max:50});
  para(v('yd'),23,341);
  // セリフ
  low(im.msgbase,0,71.5,721,221);low(im.msgwin,6,96,573,181);
  T(v('say'),25,242,0,25.6,'#1a0e0b',{edge:null,max:560,line:1.3}); // 改行はデータのとおり(自動で折らない・縮めない)
  R(587.5,1280-242.3,120,120,'#fff');
  const face=user.face||im.face;
  {const r=Math.min(120/face.width,120/face.height),w=face.width*r,h=face.height*r;low(face,587.5+(120-w)/2,122.3,w,h)}
  low(im.msgface,583,118,129,129);
  mid(im.trans,650,266,84,32);mid(im.voice,650,97,84,32);
  // 下の帯
  low(im.foot,0,-4,721,76);
  btn(im.cam,183,33,105,44,'カメラ');btn(im.share,529,33,105,44,'シェア');
  low(im.zukan,300,-24,120,120);
}
// ゆるスキル文: 672px で折る。字は縮めない(自作の長文で3行を超える時だけ縮める)
function para(t,x,y){
  let s=25.6,l=wrap(t,672.6,s);
  while(l.length>3&&s>14){s--;l=wrap(t,672.6,s)}
  T(l.join('\n'),x,y,3,s,'#fff',{max:696,edge:null,line:1.22});
}


  return {draw,drawCard,remote};
}
// カード部分だけ(背景+絵+枠+属性の丸、周りは透明)。render の画素 (255,195) から 403x595 と同じ。素材はカードの分だけ読む
async function card(canvas,id,skin){/* skin があれば絵だけその番号(キャッシュは使わない) */
  const n=(turn.get(canvas)||0)+1;turn.set(canvas,n);
  await loadData();
  await Promise.all(Object.keys(ASSETS).filter(k=>/^(bg|frame[0-9]|flame|ball)/.test(k)).map(asset));
  if(turn.get(canvas)!==n)return;
  canvas.width=403;canvas.height=595;
  const g=canvas.getContext('2d'),p=painter(g,dataOf(id));
  const paint=()=>{g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,403,595);g.setTransform(1.25,0,0,1.25,-255,-195);g.imageSmoothingQuality='high';p.drawCard()};
  paint();
  const got=await ((!skin&&cache.get(String(id)))||{then:ok=>ok(null)});
  p.remote.art=got?got.art:await fetchImg(urlOf(skin||id,'art')).catch(()=>null);
  if(turn.get(canvas)!==n)return;
  paint();
  return {art:!!p.remote.art};
}
async function render(canvas,id,skin){
  const n=(turn.get(canvas)||0)+1;turn.set(canvas,n);
  await prepare();
  canvas.width=900;canvas.height=1600;
  const {draw,remote}=painter(canvas.getContext('2d'),dataOf(id));
  if(turn.get(canvas)!==n)return;
  draw();
  const imgId=skin||id,key=String(imgId),p=cache.get(key)||preload(imgId);
  const got=await p;
  if(cache.get(key)===p)cache.delete(key);
  remote.art=got.art;remote.icon=got.icon;
  if(turn.get(canvas)===n)draw();
  return {art:!!remote.art,icon:!!remote.icon};
}
// 保存用: キャラid → {blob(PNG 900x1600), art, icon}。art が false なら絵を取れていないので保存しない・やり直す
async function blob(id,skin){
  const c=document.createElement('canvas'),r=await render(c,id,skin);
  const b=await new Promise((ok,ng)=>c.toBlob(x=>x?ok(x):ng(new Error('toBlob')),'image/png'));
  return {blob:b,...r};
}
window.ZukanView={base:'zukan-view/',chara:'chara/',render,card,blob,preload,drop,has:async id=>{await loadData();return id in window.ZUKAN_VIEW_DATA}};
})();
