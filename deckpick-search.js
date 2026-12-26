/* 対戦のデッキ選びの探し方(画面なし。deckpick-ui.js と確かめの docs/デッキ選び/ で共用)
 *   新しい4・8・12・16・全試合のそれぞれで、平均の高い順に5つずつ出す。
 *   どのデッキも全部の試合で戦わせ、試合ごとの点を貯める。狭い範囲の平均は、その中の新しい試合だけを平均し直した物(計算は足さない)。貯めた点は次の計算でも使い、足りない分だけ戦わせる。
 *   1回 = 候補を軽い操作AIでふるう → 良い物を1〜2体替えて、またふるう → 範囲ごとの上から last 個を合わせて、最新の操作AIで比べる → LINE 以上の上から5個ずつを、まだ使っていない乱数で測り直す。画面の点と順番は、この測り直しの平均(比べの点は、たまたま良く出た物が残るので高めになる)。
 *   LINE に届いた物だけを、種類(4体以上同じ物は1つ)ごとに出す。どの範囲にも1つは出るまで続け、tries 回を過ぎたら、出た範囲だけで終わる。1つも無ければ続ける
 *   枠とスキルターンの流れ(FLOW)から外れた枠があるデッキは、同じ5体の並べ替えと、外れた枠だけの入れ替えも試し、点が下がらなければ、そちらを出す
 *   DeckpickSearch.run({ games:[{d:[10デッキ],seat}](古い順), seeds:[デッキ](強い順), change(デッキ)→1〜2体替えたデッキ, ok(デッキ), turn(キャラ)→スキルターン(無しは0), fill(デッキ, 枠の一覧)→その枠を流れに合うキャラに替えたデッキ, rnd, play([[10デッキ,乱数]…], 最新か)→A側の点の一覧, mine(デッキ)→自分の席に入れる形(凸の途中のキャラ), on(回, 進み具合0〜1), plan,
 *     memo: { d:{ デッキ:{L:{試合:[合計,回数]},F:{…},C:{…}} } }(貯めた点。中身を書き足す), key(デッキ)→強さまで含めた名前, env(試合の強さに関わる条件の文字), save() })
 *   → [{ k: 新しい方から数えた試合の数, rows: [{ ids, mean }](高い順) }]。候補が尽きて1つも無ければ [] */
(function (root) {
  "use strict";
  const SLIP = 0.05, LINE = 0.1, FULL = 7, SHOW = 5;   // SLIP = 整えた形の点がこれより下がらなければ、そちらを出す(測りのぶれより小さい)、LINE = 画面に出す下限(平均ランク点)、FULL = 最新の操作AIの1試合は、軽い版の約7試合ぶんの時間(進み具合の計算用)
  const RANGES = [4, 8, 12, 16], REPS = [8, 3, 2, 1, 1];   // REPS = 1試合を何回戦わせるか(新しい4・次の4・次の4・次の4・それより前)。試合が少ない範囲ほど、くり返しでぶれを減らす
  const PLAN = { top: 24, add: 24, light: 2, full: 0.5, check: 1, last: 6, tries: 2, max: Infinity };   // top=1回にふるう候補、add=足す替えた物、light・full・check=ふるい・比べ・測り直しで REPS に掛ける数、last=範囲ごとに最新の操作AIで戦わせる数
  /* 枠ごとの、ふつうのスキルターン [最小, 最大]。1枠目は攻撃を受ける役なので決めない。実際の対戦のデッキ 約3,000個の95%前後がこの中 */
  const FLOW = [[0, 99], [1, 1], [2, 3], [3, 4], [4, 99]], fit = (k, t) => t >= FLOW[k][0] && t <= FLOW[k][1];
  const like = (a, b) => a.filter((i) => b.includes(i)).length >= 4;   // 4体以上同じ = 同じ種類
  const hash = (s) => { let a = 0x811c9dc5; for (let i = 0; i < s.length; i++) a = Math.imul(a ^ s.charCodeAt(i), 0x01000193); return a >>> 0; };
  async function run(o) {
    const P = { ...PLAN, ...o.plan }, G = o.games.slice().reverse().map((g) => { const k = hash(JSON.stringify([g.d.map((d, i) => (i === g.seat ? 0 : d)), g.seat, o.env || ""])); return { ...g, k: k.toString(36), seed: 1 + (k % 5e8) }; });
    const N = G.length, all = new Map(), rest = o.seeds.slice(), memo = o.memo || { d: {} }, key = o.key || ((d) => d.join()); let done = 0, total = 1, round = 1;
    const RANGE = [...RANGES.filter((k) => k < N), N], reps = (i, m) => Math.max(1, Math.round(REPS[Math.min(4, i >> 2)] * m));
    const add = (d) => { if (!d || !o.ok(d) || all.has(d.join())) return null; const k = key(d), x = { ids: d, m: memo.d[k] || (memo.d[k] = { L: {}, F: {}, C: {} }), r: null, f: null, c: null }; memo.d[k].t = Date.now(); all.set(d.join(), x); return x; };
    const lack = (x, S, m) => G.reduce((a, g, i) => a + Math.max(0, reps(i, m) - (x.m[S][g.k]?.[1] || 0)), 0);
    /* L のデッキを全部の試合で、足りない回数だけ戦わせる。同じ試合の同じ回は、どのデッキも同じ乱数。S = "L"(軽い操作AI)・"F"(最新で比べる)・"C"(最新で測り直す)。乱数は3つで重ならない */
    async function fight(L, S, m) {
      const J = [], who = [], full = S !== "L";
      for (const x of L) G.forEach((g, i) => { for (let t = x.m[S][g.k]?.[1] || 0; t < reps(i, m); t++) { const d = g.d.slice(); d[g.seat] = o.mine ? o.mine(x.ids) : x.ids; J.push([d, g.seed + { L: 0, F: 1e9, C: 2e9 }[S] + t * 7919]); who.push([x, g]); } });
      for (let i = 0, step = full ? 256 : 4096; i < J.length; i += step) {   // 途中で止めても、そこまでの点は残す
        (await o.play(J.slice(i, i + step), full, (c) => { done += c * (full ? FULL : 1); if (o.on) o.on(round, Math.min(0.99, done / total)); })).forEach((p, j) => { const [x, g] = who[i + j], a = x.m[S][g.k] || (x.m[S][g.k] = [0, 0]); a[0] += g.seat < 5 ? p : -p; a[1]++; });
        if (o.save) o.save();
      }
      for (const x of L) x[{ L: "r", F: "f", C: "c" }[S]] = RANGE.map((k) => { let s = 0; for (let i = 0; i < k; i++) { const a = x.m[S][G[i].k]; s += a[0] / a[1]; } return s / k; });   // 新しい k 試合の平均(どの試合も同じ重さ)
    }
    /* 範囲 q での良さ = デッキの平均を、入っているキャラの平均的な良さで補った物(試合が少ないほどキャラの方を信じる) */
    function rate(q) {
      let n = 0; for (let i = 0; i < RANGE[q]; i++) n += reps(i, P.light);
      const L = [...all.values()].filter((x) => x.r), mu = L.reduce((a, x) => a + x.r[q], 0) / L.length, c = new Map();
      for (let t = 0; t < 12; t++) for (const id of new Set(L.flatMap((x) => x.ids))) { let a = 0, w = 0; for (const x of L) if (x.ids.includes(id)) { a += n * (x.r[q] - mu - x.ids.reduce((v, i) => v + (i === id ? 0 : c.get(i) || 0), 0)); w += n; } c.set(id, a / (w + 60)); }
      return new Map(L.map((x) => { const e = mu + x.ids.reduce((v, i) => v + (c.get(i) || 0), 0); return [x, e + (n * (x.r[q] - e)) / (n + 24)]; }));
    }
    const kinds = (L, n) => { const out = []; for (const x of L) if (out.length < n && !out.some((p) => like(p.ids, x.ids))) out.push(x); return out; };
    const old = Object.values(memo.d).filter((m) => m.ids && Object.keys(m.C).length).sort((a, b) => b.t - a.t).slice(0, 24).map((m) => m.ids);   // 前の計算で最後まで残った物は、また候補に入れる
    let tabs = [];
    const offs = (d) => (o.turn ? [0, 1, 2, 3, 4].filter((k) => !fit(k, o.turn(d[k]))) : []);
    /* 流れから外れた枠がある x の、整えた形。軽い操作AIで比べて、良い2つを残す */
    async function tidy(X) {
      const T = [];
      for (const x of X) {
        const n = offs(x.ids).length; if (!n) continue; const ps = [], C = new Map(), walk = (p, r) => { if (!r.length) { if (offs(p).length < n) ps.push(p); } r.forEach((v, i) => walk([...p, v], r.filter((_, j) => j !== i))); }; walk([], x.ids);
        ps.sort((a, b) => offs(a).length - offs(b).length); const put = (d) => { if (!d || !o.ok(d) || offs(d).length >= n) return; const y = all.get(d.join()) || add(d); if (y) C.set(d.join(), y); };
        ps.slice(0, 6).forEach(put); for (let t = 0; t < 60 && C.size < 18; t++) { const b = t % 2 && ps.length ? ps[0] : x.ids, ks = offs(b); if (ks.length) put(o.fill(b, ks)); }
        T.push([x, [...C.values()]]);
      }
      if (!T.length) return [];
      await fight([...new Set(T.flatMap((t) => t[1]))].filter((y) => !y.r), "L", P.light);
      const V = RANGE.map((_, q) => rate(q)), S = (y) => V.reduce((a, m) => a + m.get(y), 0);
      return T.flatMap(([x, L]) => (x.neat = L.sort((a, b) => S(b) - S(a)).slice(0, 2)));
    }
    for (; round <= P.max; round++) {
      const neu = []; if (round === 1) for (const d of old) { const x = add(d); if (x) neu.push(x); }
      for (let k = 0; k < P.top && rest.length; ) { const x = add(rest.shift()); if (x) { neu.push(x); k++; } }
      const sum = (L, m) => L.reduce((a, x) => a + lack(x, "L", m), 0), per = G.reduce((a, _, i) => a + reps(i, P.light), 0), fper = G.reduce((a, _, i) => a + reps(i, P.full), 0);
      done = 0; total = sum(neu, P.light) + P.add * per + Math.min(12, P.last * RANGE.length) * fper * FULL; if (o.on) o.on(round, 0);
      await fight(neu, "L", P.light);
      const V = RANGE.map((_, q) => rate(q)), S = (x) => V.reduce((a, m) => a + m.get(x), 0), best = [...V[0].keys()].sort((a, b) => S(b) - S(a)).slice(0, 12), alt = [];
      for (let t = 0; t < P.add * 20 && alt.length < P.add; t++) { const x = add(o.change(best[Math.floor(o.rnd() * o.rnd() * best.length)].ids)); if (x) alt.push(x); }
      if (!neu.length && !alt.length) return tabs;
      await fight(alt, "L", P.light);
      const F = [...new Set(RANGE.flatMap((_, q) => { const W = rate(q); return kinds([...W.keys()].filter((x) => !x.f).sort((a, b) => W.get(b) - W.get(a)), P.last); }))];
      total = done + F.reduce((a, x) => a + lack(x, "F", P.full), 0) * FULL; for (const x of F) x.m.ids = x.ids;
      total += P.last * 2 * G.reduce((a, _, i) => a + reps(i, P.check), 0) * FULL; await fight(F, "F", P.full);
      const Q = [...new Set(RANGE.flatMap((_, q) => kinds([...all.values()].filter((x) => x.f && !x.c && x.f[q] >= LINE).sort((a, b) => b.f[q] - a.f[q]), SHOW)))];
      for (const y of await tidy(Q)) if (!Q.includes(y)) { y.m.ids = y.ids; Q.push(y); }
      total = done + Q.reduce((a, x) => a + lack(x, "C", P.check), 0) * FULL; await fight(Q, "C", P.check);
      tabs = RANGE.map((k, q) => ({ k, rows: kinds([...all.values()].filter((x) => x.c && x.c[q] >= LINE && !(x.neat || []).some((y) => y.c && y.c[q] >= Math.max(LINE, x.c[q] - SLIP))).sort((a, b) => b.c[q] - a.c[q]), SHOW).map((x) => ({ ids: x.ids, mean: x.c[q] })) })).filter((t) => t.rows.length);
      if (tabs.length === RANGE.length || (tabs.length && round >= P.tries)) return tabs;
    }
    return tabs;
  }
  root.DeckpickSearch = { run, PLAN, LINE, fit };
})(typeof window !== "undefined" ? window : self);
