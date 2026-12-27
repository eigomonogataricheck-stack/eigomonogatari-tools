/* デッキ選び: 直接組むAIの係。{cmd: "init", weights: ArrayBuffer} と、相性AIの係(deckpick-score-worker.js)への MessagePort の一覧を受け取り、
 * {cmd: "run", id, q} に {id, p: 進み具合} と {id, res: [{d, score}]} か {id, err} を返す。止めるときは、この係を終わらせる */
"use strict";
importScripts("deckpick-gen.js" + self.location.search);
let W = null, P = [], seq = 0, width = Infinity; const wait = new Map();
const call = (p, m, t) => new Promise((yes, no) => { m.id = ++seq; wait.set(m.id, [yes, no]); p.postMessage(m, t); });
onmessage = async ({ data: m, ports }) => {
  if (m.cmd === "init") {
    W = DeckpickGen.weights(m.weights); P = [...ports];
    for (const p of P) p.onmessage = ({ data: r }) => { const [yes, no] = wait.get(r.id); wait.delete(r.id); if (r.err) no(new Error(r.err)); else yes(r.s); };
    return;
  }
  if (m.cmd === "width") { width = m.n; return; }   // 相性AIの係を何本まで使うか(計算の途中でも変わる)
  const E = m.q, ctx = [E.cap / 500, 0, 0, 0, 0, 0, 0, 0]; ctx[1 + E.si] = 1;
  const F = new Int16Array(E.feats.length * 13); E.feats.forEach((f, i) => F.set(f, i * 13));
  /* 場面を小分けにして、空いた係へ順に渡す */
  const ask = async (J) => {
    const out = new Array(J.length), size = Math.max(8, Math.min(32, Math.ceil(J.length / P.length / 4))); let next = 0;
    await Promise.all(P.map(async (p, k) => {
      while (next < J.length && (k < width || !k)) {
        const a = next, b = next = Math.min(J.length, a + size), n = b - a, x = new Int16Array(n * 650), c = new Float32Array(n * 8), me = [];
        for (let i = 0; i < n; i++) { const [d, s] = J[a + i]; me.push(s); c.set(ctx, i * 8); let o = i * 650; for (const k of d) for (const id of k) { x.set(F.subarray(id * 13, id * 13 + 13), o); o += 13; } }
        (await call(p, { n, x, ctx: c, me }, [x.buffer, c.buffer])).forEach((v, i) => { out[a + i] = v; });
      }
    }));
    return out;
  };
  try { postMessage({ id: m.id, res: await DeckpickGen.run(W, E, ask, (p) => postMessage({ id: m.id, p })) }); } catch (e) { postMessage({ id: m.id, err: String((e && e.message) || e) }); }
};
