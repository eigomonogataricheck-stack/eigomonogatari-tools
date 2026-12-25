/* 対戦の練習場の計算の係(dojo-ui.js と deckpick-ui.js が何本か動かす)。渡された10席のデッキを自動操作で戦わせ、A側のランク点(mix なら、残った人数の差を混ぜた学ぶための点)を返す */
"use strict";
const V = new URL(location.href).search;
importScripts("dojo-engine.js" + V);
let ready = null, X = null, BY = null;
/* 操作AIは2つ: 大量に戦わせるときの軽い物(op_v5 = v5+fix18)と、full のときの強い物(op_w31 = 最新の w31 の高速版)。部品(wasm/op_fast)は同じで、方策のファイルだけが違う。強い方は初めて使うときに読む */
async function init(roster) {
  const get = async (f) => { const r = await fetch("wasm/" + f + V); if (!r.ok) throw new Error("計算の部品を読めません(" + r.status + ")"); return r; };
  const [m, r, light] = await Promise.all([import(new URL("wasm/op_fast.js" + V, location.href).href), get("op_fast_bg.wasm"), get("op_v5.json").then((x) => x.text())]);
  await m.default({ module_or_path: r }); const ops = [new m.Op(light), null]; let op = ops[0];
  X = { play: (s) => op.play_batch(s), use: async (full) => { if (full && !ops[1]) ops[1] = new m.Op(await (await get("op_w31.json")).text()); op = ops[full ? 1 : 0]; } };
  BY = new Map(roster.map((c) => [c.id, c]));
}
onmessage = async ({ data: q }) => {
  try {
    if (q.roster) { ready = init(q.roster); await ready; return postMessage({ ready: true }); }
    await ready; await X.use(q.full);
    postMessage({ v: q.games.map(([d, seed]) => Dojo.sim(X, d, seed, BY, q.mix)) });
  } catch (e) { postMessage({ err: String((e && e.message) || e) }); }
};
