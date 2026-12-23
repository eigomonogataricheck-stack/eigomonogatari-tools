/* デッキ選び: 相性AIの係。重みと計算部品(wasm)を持ち続け、指揮役から port で頼みを受ける。
 * init: {cmd: "init", model: ArrayBuffer, wasm: [速い版の URL, どのブラウザでも動く版の URL]} → {ready}
 * port: {cmd: "port"} + MessagePort。頼み {id, n, x: Int16Array(n×650), ctx: Float32Array(n×8), me} → {id, s: 自分の席の点 n 個} */
"use strict";
let ex = null, ready = null, room = 0, px = 0, pc = 0, po = 0;
async function load(urls) {
  for (let i = 0; i < urls.length; i++) {
    try {
      const r = await fetch(urls[i]); if (!r.ok) throw new Error(`計算の部品を読めません(${r.status})`);
      return (await WebAssembly.instantiate(await r.arrayBuffer(), {})).instance.exports;
    } catch (e) { if (i === urls.length - 1) throw e; }   // 速い版が動かないブラウザは次の版へ
  }
}
onmessage = async (e) => {
  const m = e.data;
  if (m.cmd === "init") {
    ready = (async () => {
      ex = await load(m.wasm);
      const w = new Float32Array(m.model), p = ex.alloc(w.length * 4);
      new Float32Array(ex.memory.buffer, p, w.length).set(w);
      if (ex.nn_init(p, w.length) !== 1) throw new Error("相性AIのデータが合いません");
    })();
    try { await ready; postMessage({ ready: true }); } catch (err) { postMessage({ err: String((err && err.message) || err) }); }
    return;
  }
  if (m.cmd !== "port") return;
  const port = e.ports[0];
  port.onmessage = async (ev) => {
    const q = ev.data;
    try {
      await ready;
      if (q.n > room) { if (room) { ex.release(px, room * 1300); ex.release(pc, room * 32); ex.release(po, room * 4); } room = q.n; px = ex.alloc(room * 1300); pc = ex.alloc(room * 32); po = ex.alloc(room * 4); }
      new Int16Array(ex.memory.buffer, px, q.n * 650).set(q.x);
      new Float32Array(ex.memory.buffer, pc, q.n * 8).set(q.ctx);
      ex.nn_run(px, pc, q.n, po);
      const o = new Float32Array(ex.memory.buffer, po, q.n), s = new Array(q.n);
      for (let i = 0; i < q.n; i++) s[i] = q.me[i] < 5 ? o[i] : -o[i];
      port.postMessage({ id: q.id, s });
    } catch (err) { port.postMessage({ id: q.id, err: String((err && err.message) || err) }); }
  };
};
