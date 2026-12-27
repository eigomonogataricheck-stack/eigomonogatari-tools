/* デッキ選びの候補を出す窓口。計算はすべてこの端末のブラウザの中で行い、外へは何も送らない。
 *   DeckpickCalc.propose(q, on(進み具合0〜1)) → [{ ids, score }](良い順)。直接組むAI(deckpick-gen.js)が組み、相性AI(deckpick-score-worker.js)で選ぶ
 *     q = { sh(縛り), cap, chars:[{id, cost, leg, x: 完凸の数値13個}], mine:{番号: 今の凸の数値13個}(凸の途中の自分のキャラ), allow:[[番号]×5](枠ごとに使えるキャラ), games:[{d:[10デッキ], seat}], scenes, sec, n }
 *     q.signal(AbortSignal)を渡すと裏の仕事になる: ほかの計算をやめさせずに待ち、割り込まれたらやり直す。使う係の数は DeckpickCalc.width(n)
 *   DeckpickCalc.encode({cost, attrs, hp, power, skill}) → 相性AIに渡す数値13個
 *   DeckpickCalc.cancel() … 今の計算をやめる / DeckpickCalc.warm() … 先に読み込む */
(function () {
  "use strict";
  const VER = "20261227-dj1", CORE = navigator.hardwareConcurrency || 4, HC = Math.max(1, Math.min(15, CORE > 8 ? CORE - 1 : CORE)), at = (f) => new URL(`${f}?v=${VER}`, document.baseURI).href;
  const SH = ["全", "火", "水", "風", "火水", "水風", "火風"];   // 縛りの番号は、相性AIの学習と同じ順
  const get = async (f) => { const r = await fetch(at(f)); if (!r.ok) throw new Error(`計算の部品を読めません(${r.status})`); return r.arrayBuffer(); };
  const once = (make) => { let p = null; return () => p || (p = make().catch((e) => { p = null; throw e; })); };
  const weights = once(() => get("deckpick/gen.bin"));
  const pool = once(async () => {
    const model = await get("deckpick-model.bin"), wasm = ["wasm/deckpick-fast.wasm", "wasm/deckpick.wasm"].map(at), ws = Array.from({ length: HC }, () => new Worker(`deckpick-score-worker.js?v=${VER}`));
    await Promise.all(ws.map((w) => new Promise((yes, no) => { w.onmessage = (e) => (e.data.err ? no(new Error(e.data.err)) : yes()); w.onerror = (e) => no(new Error(e.message || "係を起動できません")); w.postMessage({ cmd: "init", model, wasm }); })));
    return ws;
  });
  let now = null, wide = HC; const stop = () => new DOMException("中止しました", "AbortError"), nap = (ms) => new Promise((r) => setTimeout(r, ms));
  function cancel() { const j = now; now = null; if (j) { j.dead = true; if (j.w) j.w.terminate(); if (j.no) j.no(stop()); } }
  function width(n) { wide = n; if (now && now.w && now.back) now.w.postMessage({ cmd: "width", n }); }
  const ATTRS = ["火", "水", "風"], TYPES = ['none', 'atk_up', 'multi_attack', 'all_attack', 'shield', 'heal', 'revive', 'color_change', 'shorten', 'delay', 'cover', 'cover_leader'];
  function encode(c) {
    const mask = a => (a || []).reduce((m, x) => m | (1 << ATTRS.indexOf(x)), 0), e = c.skill ? c.skill.effects[0] : null, key = !e ? 'none' : e.type === 'cover' && e.to_leader ? 'cover_leader' : e.type;
    const amt = !e ? 0 : e.bonus != null ? e.bonus * 100 : e.cut != null ? e.cut * 100 : e.rate != null ? e.rate * 100 : e.hp_rate != null ? e.hp_rate * 100 : e.hits ?? e.amount ?? 0, sc = !e ? 0 : e.scope === 'self' ? 0 : e.scope === 'leader' ? 3 : e.attr ? 2 : 1;
    return [c.cost, mask(c.attrs), c.hp, c.power, c.skill ? c.skill.turn : 0, TYPES.indexOf(key), sc, e && e.attr ? ATTRS.indexOf(e.attr) + 1 : 0, e && e.vs_attr ? ATTRS.indexOf(e.vs_attr) + 1 : 0, Math.round(amt * 100) / 100, e ? e.turns ?? 1 : 0, e && e.to ? mask(e.to) : 0, e && e.to_leader ? 1 : 0].map(x => Math.max(-32768, Math.min(32767, Math.round(x))));
  }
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
  async function go(q, on) {
    const me = now = { w: null, no: null, dead: false, back: !!q.signal };
    try {
      const { E, ids } = table(q), [g, ws] = await Promise.all([weights(), pool()]); if (me.dead) throw stop();
      const ports = ws.map((x) => { const ch = new MessageChannel(); x.postMessage({ cmd: "port" }, [ch.port2]); return ch.port1; }), w = me.w = new Worker(`deckpick-gen-worker.js?v=${VER}`);
      return await new Promise((yes, no) => {
        me.no = no; w.onerror = (e) => no(new Error(e.message || "係を起動できません"));
        w.onmessage = ({ data: r }) => { if (r.err) no(new Error(r.err)); else if (r.res) yes(r.res.map((x) => ({ ids: x.d.map((c) => ids[c]), score: x.score }))); else if (on) on(r.p); };
        w.postMessage({ cmd: "init", weights: g }, ports); if (me.back) w.postMessage({ cmd: "width", n: wide }); w.postMessage({ cmd: "run", id: 1, q: E });
      });
    } finally { if (me.w) me.w.terminate(); if (now === me) now = null; }
  }
  async function propose(q, on) {
    const S = q.signal; if (!S) { cancel(); return go(q, on); }
    for (;;) {
      while (now && !S.aborted) await nap(200); if (S.aborted) throw stop();
      const run = go({ ...q }, on), me = now, end = () => { if (now === me) cancel(); }; S.addEventListener("abort", end);
      try { return await run; } catch (e) { if (e.name !== "AbortError" || S.aborted) throw e; } finally { S.removeEventListener("abort", end); }
    }
  }
  window.DeckpickCalc = { propose, cancel, width, encode, warm: () => Promise.all([weights(), pool()]), extra: [], hc: HC, busy: () => !!now, _table: table };
})();
