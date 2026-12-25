/* 対戦の練習場の計算の係(dojo-ui.js と deckpick-ui.js が何本か動かす)。渡された10席のデッキを自動操作で戦わせ、A側のランク点(mix なら、残った人数の差を混ぜた学ぶための点)を返す */
"use strict";
const V = new URL(location.href).search;
importScripts("dojo-engine.js" + V);
let ready = null, X = null, BY = null;
async function init(roster) {
  const m = await import(new URL("wasm/rsim_wasm.js" + V, location.href).href), r = await fetch("wasm/rsim_wasm_bg.wasm" + V);
  if (!r.ok) throw new Error("計算の部品を読めません(" + r.status + ")");
  await m.default({ module_or_path: r }); X = { play: m.play_batch, light: (on) => { m.use_light(on); if (m.use_teire) m.use_teire(!on); } };   // 大量に戦わせるときは軽い操作AI(v5+fix18)、full なら最新(w31)に「明らかに損な手だけを替える決まり」を足した物(試合の画面と同じ)
  BY = new Map(roster.map((c) => [c.id, c]));
}
onmessage = async ({ data: q }) => {
  try {
    if (q.roster) { ready = init(q.roster); await ready; return postMessage({ ready: true }); }
    await ready; X.light(!q.full);
    postMessage({ v: q.games.map(([d, seed]) => Dojo.sim(X, d, seed, BY, q.mix)) });
  } catch (e) { postMessage({ err: String((e && e.message) || e) }); }
};
