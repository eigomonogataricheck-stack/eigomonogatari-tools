/* 対戦の練習場の計算の係(dojo-ui.js と deckpick-ui.js が何本か動かす)。渡された10席のデッキを自動操作で戦わせ、A側のランク点(mix なら、残った人数の差を混ぜた学ぶための点)を返す */
"use strict";
const V = new URL(location.href).search;
importScripts("dojo-engine.js" + V, "wasm/op14-policy.js" + V);
let ready = null, X = null, BY = null;
/* 操作AIは3つ(full で選ぶ): なし = 操作-5(op_v5。大量に戦わせる)、true か 1 = 操作-10軽(op_w31。候補を探す)、2 = 操作-14(op_w31 に op14-policy.js の設定を足す。最後の確かめ・採点)。操作-14 だけ部品が別(wasm/op14)。強い2つは初めて使うときに読む */
async function init(roster) {
  const get = async (f) => { const r = await fetch("wasm/" + f + V); if (!r.ok) throw new Error("計算の部品を読めません(" + r.status + ")"); return r; };
  const [m, r, light] = await Promise.all([import(new URL("wasm/op_fast.js" + V, location.href).href), get("op_fast_bg.wasm"), get("op_v5.json").then((x) => x.text())]);
  await m.default({ module_or_path: r }); const ops = [new m.Op(light), null, null]; let op = ops[0];
  const strong = async () => { const [n, w, p] = await Promise.all([import(new URL("wasm/op14.js" + V, location.href).href), get("op14_bg.wasm"), get("op_w31.json").then((x) => x.text())]); await n.default({ module_or_path: w }); return new n.Op(op14Policy(p)); };
  X = { play: (s) => op.play_batch(s), use: async (full) => { const k = Number(full || 0); if (!ops[k]) ops[k] = await (k === 2 ? strong() : (async () => new m.Op(await (await get("op_w31.json")).text()))()); op = ops[k]; } };
  BY = new Map(roster.map((c) => [c.id, c]));
}
onmessage = async ({ data: q }) => {
  try {
    if (q.roster) { ready = init(q.roster); await ready; return postMessage({ ready: true }); }
    await ready; await X.use(q.full);
    postMessage({ v: q.games.map(([d, seed]) => Dojo.sim(X, d, seed, BY, q.mix)) });
  } catch (e) { postMessage({ err: String((e && e.message) || e) }); }
};
