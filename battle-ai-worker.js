/* 試合の操作AIの係(battle-ui.js が1本だけ動かす)。画面とは別に、試合を同じ手順でたどり、両チームの手を決めて返す。
 * {id, key: 試合の番号, setup, inputs: これまでの手} → {id, A, B}(EigoBrain.decide の答え)か {id, err} */
"use strict";
const V = self.location.search;
importScripts("wasm/bridge.js" + V);
let now = null;
const ready = (async () => {
  const m = await import(new URL("wasm/rsim_wasm.js" + V, self.location.href).href), r = await fetch("wasm/rsim_wasm_bg.wasm" + V); if (!r.ok) throw new Error("操作AIを読めません(" + r.status + ")");
  await m.default({ module_or_path: r }); m.warm_policy(); m.use_teire(true);   // 明らかに損な手(押し忘れ・倒せるのに別の相手を狙う)を替える決まりを足す
  return self.EigoWasmBridge.createBridge(m);
})();
ready.catch(() => {});
onmessage = async ({ data: q }) => {
  try {
    const { EigoBattle, EigoBrain } = await ready;
    if (!now || now.key !== q.key || now.n > q.inputs.length) { if (now) now.b.free(); now = { key: q.key, n: 0, b: new EigoBattle.Battle(q.setup) }; }
    while (now.n < q.inputs.length) now.b.step(q.inputs[now.n++]);
    postMessage({ id: q.id, A: EigoBrain.decide(now.b, "A", q.opt), B: EigoBrain.decide(now.b, "B", q.opt) });
  } catch (e) { now = null; postMessage({ id: q.id, err: String((e && e.message) || e) }); }
};
