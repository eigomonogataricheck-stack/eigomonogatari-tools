/* ゆる狩デッキ: 録画のコマから敵を読む裏方(yurugari-ui.js が動画を選んだときだけ作る)。判定は yurugari-engine.js の detectEnemies */
'use strict';
const q = new URL(self.location.href).searchParams;
let ready = false;
// 敵の並ぶ高さ(幅に対する割合)が分かるまでは広く探す。味方の列には届かない範囲
const at = (img, y) => ({ details: true, baseHeight: (img.height * 1280) / img.width, centerY: y ? y * 1280 : 385, slackY: y ? 20 : 255 });
// 絵の中で、透明でなく比べられる所の数。背景が透明な絵は、背景の違いに気づけない
const cells = new Map();
const full = (id) => {
  if (!cells.size) for (const ic of YK_ICON_INDEX.icons) { const a = atob(ic.a); let n = 0; for (let k = 0; k < a.length; k++) if (a.charCodeAt(k) > 200) n++; cells.set(ic.id, n); }
  return cells.get(id) || 0;
};
onmessage = (m) => {
  const { id, img, y } = m.data;
  try {
    if (!ready) { importScripts('yurugari-engine.js?v=' + q.get('e'), 'yurugari-icons.js?v=' + q.get('i')); ready = true; }
    postMessage({ id, list: img ? YK.detectEnemies(img, YK_ICON_INDEX, at(img, y)).map((e) => ({ id: e.id, x: e.x / img.width, y: e.y / img.width, score: e.score, alike: e.alike, full: full(e.id) })) : [] });
  } catch (e) {
    postMessage({ id, error: ready ? String(e && e.message) : '敵の絵のデータを読み込めませんでした。通信を確かめて、もう一度お試しください' });
  }
};
