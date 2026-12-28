/* 試合の操作AIの係(battle-ui.js が1本だけ動かす)。画面とは別に、試合を同じ手順でたどり、両チームの手を決めて返す。
 * {id, key: 試合の番号, setup, inputs: これまでの手} → {id, A, B}(操作-14 の1ターン分の手。EigoBrain.turn の答え)か {id, err} */
"use strict";
const V = self.location.search;
importScripts("wasm/bridge.js" + V, "wasm/op14-policy.js" + V);
let now = null, op = null;
const ready = (async () => {
  const m = await import(new URL("wasm/op14.js" + V, self.location.href).href), [r, p] = await Promise.all(["op14_bg.wasm", "op_w31.json"].map((f) => fetch("wasm/" + f + V))); for (const x of [r, p]) if (!x.ok) throw new Error("操作AIを読めません(" + x.status + ")");
  await m.default({ module_or_path: r }); op = new m.Op(op14Policy(await p.text()));
  return self.EigoWasmBridge.createBridge(m);
})();
ready.catch(() => {});
onmessage = async ({ data: q }) => {
  try {
    const { EigoBattle, EigoBrain } = await ready;
    if (!now || now.key !== q.key || now.n > q.inputs.length) { if (now) now.b.free(); now = { key: q.key, n: 0, b: new EigoBattle.Battle(q.setup) }; }
    while (now.n < q.inputs.length) now.b.step(q.inputs[now.n++]);
    const [A, B] = EigoBrain.turn(now.b, op, q.opt && q.opt.level); postMessage({ id: q.id, A, B });
  } catch (e) { now = null; postMessage({ id: q.id, err: String((e && e.message) || e) }); }
};
