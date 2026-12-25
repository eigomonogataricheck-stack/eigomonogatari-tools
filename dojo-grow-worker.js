/* 練習場のデッキ作りの学ぶ係(dojo-ui.js が1本動かす)。計算の中身は dojo-kumu.js。画面を止めないように裏で学ぶ */
"use strict";
const V = new URL(location.href).search;
importScripts("dojo-engine.js" + V, "dojo-kumu.js" + V);
let K = null;
onmessage = ({ data: q }) => {
  try {
    if (q.start) K = Kumu.start({ ...q.start, BY: new Map(q.start.roster.map((c) => [c.id, c])), rnd: Dojo.random(q.start.seed) }); else K.feed(q.feed);
    postMessage({ id: q.id, P: K.P, best: K.best, know: K.know() });
  } catch (e) { postMessage({ id: q.id, err: String((e && e.message) || e) }); }
};
