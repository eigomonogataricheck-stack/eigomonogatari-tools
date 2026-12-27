/* デッキ選びの候補を出す窓口。計算はすべてこの端末のブラウザの中で行い、外へは何も送らない。
 *   DeckpickCalc.propose(q, on(進み具合0〜1)) → [{ ids, score }](良い順)。直接組むAI(deckpick-gen.js)が組み、相性AI(deckpick-score-worker.js)で選ぶ
 *     q = { sh(縛り), cap, chars:[{id, cost, leg, x: 完凸の数値13個}], mine:{番号: 今の凸の数値13個}(凸の途中の自分のキャラ), allow:[[番号]×5](枠ごとに使えるキャラ), games:[{d:[10デッキ], seat}], scenes, sec, n }
 *   DeckpickCalc.cancel() … 今の計算をやめる / DeckpickCalc.warm() … 先に読み込む */
(function () {
  "use strict";
  const VER = "20261227-gen1", HC = Math.max(1, Math.min(8, navigator.hardwareConcurrency || 4)), at = (f) => new URL(`${f}?v=${VER}`, document.baseURI).href;
  const SH = ["全", "火", "水", "風", "火水", "水風", "火風"];   // 縛りの番号は、相性AIの学習と同じ順
  const get = async (f) => { const r = await fetch(at(f)); if (!r.ok) throw new Error(`計算の部品を読めません(${r.status})`); return r.arrayBuffer(); };
  const once = (make) => { let p = null; return () => p || (p = make().catch((e) => { p = null; throw e; })); };
  const weights = once(() => get("deckpick/gen.bin"));
  const pool = once(async () => {
    const model = await get("deckpick-model.bin"), wasm = ["wasm/deckpick-fast.wasm", "wasm/deckpick.wasm"].map(at), ws = Array.from({ length: HC }, () => new Worker(`deckpick-score-worker.js?v=${VER}`));
    await Promise.all(ws.map((w) => new Promise((yes, no) => { w.onmessage = (e) => (e.data.err ? no(new Error(e.data.err)) : yes()); w.onerror = (e) => no(new Error(e.message || "係を起動できません")); w.postMessage({ cmd: "init", model, wasm }); })));
    return ws;
  });
  let job = 0, now = null;
  function cancel() { job++; if (now) { now.w.terminate(); now.no(new DOMException("中止しました", "AbortError")); now = null; } }
  /* 頼みを、直接組むAIの形(番号と数値の表)にする */
  function table(q) {
    const C = new Map(q.chars.map((c) => [c.id, c])), at = new Map(), ids = [], E = { feats: [], cost: [], leg: [], cap: q.cap, si: Math.max(0, SH.indexOf(q.sh)), scenes: q.scenes, sec: q.sec, n: q.n };
    const put = (id, mine) => { const weak = mine && q.mine[id], k = id + (weak ? "*" : ""); if (!at.has(k)) { const c = C.get(id); at.set(k, ids.length); ids.push(id); E.feats.push(weak || c.x); E.cost.push(c.cost); E.leg.push(c.leg ? 1 : 0); } return at.get(k); };
    const full = (d) => d.length === 5 && d.every((id) => C.has(id));
    E.env = q.games.flatMap((g) => g.d.filter((d, s) => s !== g.seat && full(d)).map((d) => d.map((id) => put(id, false))));
    if (!E.env.length) throw new Error("読み取れたキャラが少なく、計算できません");
    E.real = q.games.filter((g) => g.d.every((d, s) => s === g.seat || full(d))).map((g) => [g.d.map((d, s) => (s === g.seat ? E.env[0] : d.map((id) => put(id, false)))), g.seat]);
    E.pools = q.allow.map((l) => [...new Set(l)].filter((id) => C.has(id)).map((id) => put(id, true)));
    const none = E.pools.findIndex((p) => !p.length); if (none >= 0) throw new Error(`枠${none + 1}に合うキャラがいません`);
    return { E, ids };
  }
  async function propose(q, on) {
    cancel(); const me = job, { E, ids } = table(q), [g, ws] = await Promise.all([weights(), pool()]); if (me !== job) throw new DOMException("中止しました", "AbortError");
    const ports = ws.map((x) => { const ch = new MessageChannel(); x.postMessage({ cmd: "port" }, [ch.port2]); return ch.port1; }), w = new Worker(`deckpick-gen-worker.js?v=${VER}`);
    try {
      return await new Promise((yes, no) => {
        now = { w, no }; w.onerror = (e) => no(new Error(e.message || "係を起動できません"));
        w.onmessage = ({ data: r }) => { if (r.err) no(new Error(r.err)); else if (r.res) yes(r.res.map((x) => ({ ids: x.d.map((c) => ids[c]), score: x.score }))); else if (on) on(r.p); };
        w.postMessage({ cmd: "init", weights: g }, ports); w.postMessage({ cmd: "run", id: me, q: E });
      });
    } finally { w.terminate(); if (now && now.w === w) now = null; }
  }
  window.DeckpickCalc = { propose, cancel, warm: () => Promise.all([weights(), pool()]), extra: [], hc: HC, _table: table };
})();
