/* 対戦のデッキ選びの探し方(画面なし。deckpick-ui.js と確かめの docs/デッキ選び/ で共用)
 *   新しい4・8・12・16・全試合のそれぞれで、平均の高い順に5つずつ出す。
 *   どのデッキも全部の試合で戦わせ、試合ごとの点を貯める。狭い範囲の平均は、その中の新しい試合だけを平均し直した物(計算は足さない)。貯めた点は次の計算でも使い、足りない分だけ戦わせる。探すのは操作-10軽(操作-5 の点は合わず、ふるうと良い物を落とす)、最後の測り直しは操作-14。
 *   相性AIの候補を少ない試合で戦わせる → キャラと「キャラ×枠」の効き目を学び、見込みの高い候補を作って試す → 良い物ほど試合を足す(12 → 36 → 120)。games 試合を使い切ったら、範囲ごとの上から last 個を、まだ使っていない乱数で測り直す。画面の点と順番は、この測り直しの平均。
 *   LINE に届いた物だけを、種類(4体以上同じ物は1つ)ごとに出す。1つも無ければ、同じ量を more 回まで足して探し(on の回 = 2から。画面では「延長」)、それでも無ければ [] で終わる。いつまでも続けない
 *   枠とスキルターンの流れ(FLOW)から外れた枠があるデッキは、同じ5体の並べ替えと、外れた枠だけの入れ替えも試し、点が下がらなければ、そちらを出す
 *   DeckpickSearch.run({ games:[{d:[10デッキ],seat}](古い順), seeds:[デッキ](強い順), change(デッキ)→1〜2体替えたデッキ, ok(デッキ), turn(キャラ)→スキルターン(無しは0), fill(デッキ, 枠の一覧)→その枠を流れに合うキャラに替えたデッキ, rnd, play([[10デッキ,乱数]…], 操作AI(1 = 操作-10軽、2 = 操作-14))→A側の点の一覧, mine(デッキ)→自分の席に入れる形(凸の途中のキャラ), on(回, 進み具合0〜1), plan,
 *     memo: { d:{ デッキ:{L:{試合:[合計,回数]},F:{…},C:{…}} } }(貯めた点。中身を書き足す), key(デッキ)→強さまで含めた名前, env(試合の強さに関わる条件の文字), save() })
 *   → [{ k: 新しい方から数えた試合の数, rows: [{ ids, mean }](高い順) }]。1つも無ければ [] */
(function (root) {
  "use strict";
  const SLIP = 0.05, LINE = 0.1, SHOW = 5;   // SLIP = 整えた形の点がこれより下がらなければ、そちらを出す(測りのぶれより小さい)、LINE = 画面に出す下限(平均ランク点)
  const RANGES = [4, 8, 12, 16], REPS = [8, 3, 2, 1, 1];   // REPS = 1試合を何回戦わせるか(新しい4・次の4・次の4・次の4・それより前)。試合が少ない範囲ほど、くり返しでぶれを減らす
  /* 探す量(レベルごとに変える)。games = 探すのに戦わせる試合の数、first = 最初に試す候補、show = 相性AIから受け取る候補の数、gen = 1回に試す候補、ranges = 分けて見る範囲([] なら全試合だけを、どの試合も同じ回数で見る)、line = 答えに入れる下限、last = 範囲ごとに最新の操作AIへ回す数、check = 測り直しの試合の数(1デッキ。どのレベルも同じ = 画面の点のぶれをそろえる)、more = 届く物が無い時に足す回数 */
  const PLAN = { games: 900, show: 200, first: 30, gen: 16, last: 5, check: 120, more: 2, ranges: RANGES, line: LINE };
  /* 枠ごとの、ふつうのスキルターン [最小, 最大]。1枠目は攻撃を受ける役なので決めない。実際の対戦のデッキ 約3,000個の95%前後がこの中 */
  const FLOW = [[0, 99], [1, 1], [2, 3], [3, 4], [4, 99]], fit = (k, t) => t >= FLOW[k][0] && t <= FLOW[k][1];
  const like = (a, b) => a.filter((i) => b.includes(i)).length >= 4;   // 4体以上同じ = 同じ種類
  const hash = (s) => { let a = 0x811c9dc5; for (let i = 0; i < s.length; i++) a = Math.imul(a ^ s.charCodeAt(i), 0x01000193); return a >>> 0; };
  async function run(o) {
    const P = { ...PLAN, ...o.plan }, G = o.games.slice().reverse().map((g) => { const k = hash(JSON.stringify([g.d.map((d, i) => (i === g.seat ? 0 : d)), g.seat, o.env || ""])); return { ...g, k: k.toString(36), seed: 1 + (k % 5e8) }; });
    const N = G.length, all = new Map(), rest = o.seeds.slice(), memo = o.memo || { d: {} }, key = o.key || ((d) => d.join()); let done = 0, base = 0, total = 1, round = 1;
    const RANGE = [...P.ranges.filter((k) => k < N), N], reps = (i, m) => Math.max(1, Math.round((P.ranges.length ? REPS[Math.min(4, i >> 2)] : 1) * m));
    const ai = o.ai || new Map(), av = [...ai.values()], am = av.reduce((a, b) => a + b, 0) / (av.length || 1), low = av.length ? Math.min(...av) - am : 0, pri = (d) => 0.7 * (ai.has(d.join()) ? ai.get(d.join()) - am : low);   // 相性AIの点(見込みの土台)
    const add = (d) => { if (!d || !o.ok(d) || all.has(d.join())) return null; const k = key(d), x = { ids: d, m: memo.d[k] || (memo.d[k] = { L: {}, F: {}, C: {} }), r: null, f: null, c: null }; memo.d[k].t = Date.now(); all.set(d.join(), x); return x; };
    const lack = (x, S, m) => G.reduce((a, g, i) => a + Math.max(0, reps(i, m) - (x.m[S][g.k]?.[1] || 0)), 0);
    /* L のデッキを全部の試合で、足りない回数だけ戦わせる。同じ試合の同じ回は、どのデッキも同じ乱数。S = "L"(探す)・"C"(測り直す)。乱数は3つで重ならない */
    async function fight(L, S, m) {
      const J = [], who = [], full = S === "L" ? 1 : 2;   // 探すのは操作-10軽、出すデッキの測り直しは操作-14
      for (const x of L) G.forEach((g, i) => { for (let t = x.m[S][g.k]?.[1] || 0; t < reps(i, m); t++) { const d = g.d.slice(); d[g.seat] = o.mine ? o.mine(x.ids) : x.ids; J.push([d, g.seed + { L: 0, F: 1e9, C: 2e9 }[S] + t * 7919]); who.push([x, g]); } });
      for (let i = 0, step = 256; i < J.length; i += step) {   // 途中で止めても、そこまでの点は残す
        (await o.play(J.slice(i, i + step), full, (c) => { done += c; if (o.on) o.on(lap, Math.min(0.99, (done - base) / (total - base))); })).forEach((p, j) => { const [x, g] = who[i + j], a = x.m[S][g.k] || (x.m[S][g.k] = [0, 0]); a[0] += g.seat < 5 ? p : -p; a[1]++; });
        if (o.save) o.save();
      }
      for (const x of L) x[{ L: "r", F: "f", C: "c" }[S]] = RANGE.map((k) => { let s = 0; for (let i = 0; i < k; i++) { const a = x.m[S][G[i].k]; s += a[0] / a[1]; } return s / k; });   // 新しい k 試合の平均(どの試合も同じ重さ)
    }
    /* 範囲 q での良さ。キャラと「キャラ×枠」の効き目を、試したデッキ全部から学び、試合の少ないデッキの点をそれで補う。of(デッキ) = まだ戦わせていないデッキの見込み */
    function rate(q) {
      const L = [...all.values()].filter((x) => x.r), n = L.map((x) => cnt(x, q)), W = n.reduce((a, b) => a + b, 0), mu = L.reduce((a, x, i) => a + n[i] * (x.r[q] - pri(x.ids)), 0) / W, R = L.map((x) => x.r[q] - mu - pri(x.ids)), eff = new Map(), has = new Map();
      L.forEach((x, i) => x.ids.forEach((id, k) => { for (const f of [id, id + ":" + k]) { if (!has.has(f)) has.set(f, []); has.get(f).push(i); } }));
      for (let t = 0; t < 10; t++) for (const [f, I] of has) { const old = eff.get(f) || 0, lam = typeof f === "number" ? 60 : 120; let a = 0, w = 0; for (const i of I) { a += n[i] * (R[i] + old); w += n[i]; } const v = a / (w + lam); eff.set(f, v); for (const i of I) R[i] += old - v; }
      const M = new Map(L.map((x, i) => { const e = x.r[q] - R[i]; return [x, e + (n[i] * R[i]) / (n[i] + 40)]; }));
      M.of = (d) => d.reduce((v, id, k) => v + (eff.has(id) ? eff.get(id) : -0.03) + (eff.get(id + ":" + k) || 0), mu + pri(d)); return M;
    }
    const cnt = (x, q) => { let n = 0; for (let i = 0; i < RANGE[q]; i++) n += x.m.L[G[i].k]?.[1] || 0; return n; };
    const kinds = (L, n) => { const out = []; for (const x of L) if (out.length < n && !out.some((p) => like(p.ids, x.ids))) out.push(x); return out; };
    const old = Object.values(memo.d).filter((m) => m.ids && Object.keys(m.C).length).sort((a, b) => b.t - a.t).slice(0, 24).map((m) => m.ids);   // 前の計算で最後まで残った物は、また候補に入れる
    let tabs = []; const STEP = [];
    const offs = (d) => (o.turn ? [0, 1, 2, 3, 4].filter((k) => !fit(k, o.turn(d[k]))) : []);
    /* 流れから外れた枠がある x の、整えた形。比べて、良い2つを残す */
    async function tidy(X) {
      const T = [];
      for (const x of X) {
        const n = offs(x.ids).length; if (!n) continue; const ps = [], C = new Map(), walk = (p, r) => { if (!r.length) { if (offs(p).length < n) ps.push(p); } r.forEach((v, i) => walk([...p, v], r.filter((_, j) => j !== i))); }; walk([], x.ids);
        ps.sort((a, b) => offs(a).length - offs(b).length); const put = (d) => { if (!d || !o.ok(d) || offs(d).length >= n) return; const y = all.get(d.join()) || add(d); if (y) C.set(d.join(), y); };
        ps.slice(0, 4).forEach(put); for (let t = 0; t < 60 && C.size < 8; t++) { const b = t % 2 && ps.length ? ps[0] : x.ids, ks = offs(b); if (ks.length) put(o.fill(b, ks)); }
        T.push([x, [...C.values()]]);
      }
      if (!T.length) return [];
      await fight([...new Set(T.flatMap((t) => t[1]))].filter((y) => !y.r), "L", STEP[1]);
      const V = RANGE.map((_, q) => rate(q)), S = (y) => V.reduce((a, m) => a + m.get(y), 0);
      return T.flatMap(([x, L]) => (x.neat = L.sort((a, b) => S(b) - S(a)).slice(0, 2)));
    }
    const size = (m) => G.reduce((a, _, i) => a + reps(i, m), 0), per = (n) => { let lo = 0.05, hi = 40; for (let t = 0; t < 20; t++) { const m = (lo + hi) / 2; if (size(m) < n) lo = m; else hi = m; } return hi; };   // per(n) = 1デッキ n 試合になる倍率
    STEP.push(per(12), per(36), per(120)); let total1 = P.games, lap = 1; const fin = Math.min(3, RANGE.length) * P.last * P.check; total = total1 + fin; if (o.on) o.on(1, 0);
    let used = 0; const go = async (L, m) => { used += L.reduce((a, x) => a + lack(x, "L", m), 0); await fight(L, "L", m); };
    const views = () => { const V = RANGE.map((_, q) => rate(q)); return { V, S: (x) => V.reduce((a, m) => a + m.get(x), 0) / V.length, of: (d) => V.reduce((a, m) => a + m.of(d), 0) / V.length }; };
    for (const d of old) add(d);
    for (; ; lap++) {
    for (; used < total1; round++) {
      const neu = round === 1 ? [...all.values()] : [], want = round === 1 ? P.first : 0; for (let k = 0; k < want && rest.length; ) { const x = add(rest.shift()); if (x) { neu.push(x); k++; } }
      if (round > 1) {   // 良い候補を元に、入れ替え・混ぜ合わせ・並べ替えをたくさん作り、見込みの高い物だけを試す
        const { S, of } = views(), top = [...all.values()].filter((x) => x.r).sort((a, b) => S(b) - S(a)).slice(0, 24), C = new Map();
        for (let t = 0; t < P.gen * 30 && C.size < P.gen * 12; t++) {
          const a = top[Math.floor(o.rnd() * o.rnd() * top.length)].ids, z = o.rnd(); let d;
          if (z < 0.6) d = o.change(a); else if (z < 0.85) { const b = top[Math.floor(o.rnd() * top.length)].ids; d = a.map((v, k) => (o.rnd() < 0.5 ? v : b[k])); } else { d = a.slice(); const i = Math.floor(o.rnd() * 5), j = Math.floor(o.rnd() * 5); [d[i], d[j]] = [d[j], d[i]]; }
          if (d && o.ok(d) && !all.has(d.join())) C.set(d.join(), [d, of(d) + 0.12 * (o.rnd() + o.rnd() + o.rnd() - 1.5)]);
        }
        for (const d of rest) if (o.ok(d) && !all.has(d.join())) C.set(d.join(), [d, of(d) + 0.12 * (o.rnd() + o.rnd() + o.rnd() - 1.5)]);
        for (const [d] of [...C.values()].sort((a, b) => b[1] - a[1]).slice(0, P.gen)) { const x = add(d); if (x) neu.push(x); }
      }
      if (!neu.length) break; await go(neu, STEP[0]);
      for (const [m, k] of [[STEP[1], P.gen / 3], [STEP[2], P.gen / 8]]) { const { S } = views(); await go([...all.values()].filter((x) => x.r).sort((a, b) => S(b) - S(a)).slice(0, Math.ceil(k)), m); }
    }
    /* 最新の操作AIで比べて測り直す */
    const { V } = views(), Q = [...new Set(RANGE.flatMap((_, q) => kinds([...V[q].keys()].filter((x) => lap === 1 || !x.c).sort((a, b) => V[q].get(b) - V[q].get(a)), P.last)))]; for (const x of Q) x.m.ids = x.ids;
    for (const y of await tidy(Q)) if (!Q.includes(y)) { y.m.ids = y.ids; Q.push(y); }
    total = done + Q.reduce((a, x) => a + lack(x, "C", per(P.check)), 0); await fight(Q, "C", per(P.check));
    tabs = RANGE.map((k, q) => ({ k, rows: kinds([...all.values()].filter((x) => x.c && x.c[q] >= P.line && !(x.neat || []).some((y) => y.c && y.c[q] >= Math.max(P.line, x.c[q] - SLIP))).sort((a, b) => b.c[q] - a.c[q]), SHOW).map((x) => ({ ids: x.ids, mean: x.c[q] })) })).filter((t) => t.rows.length);
    if (tabs.length || lap > P.more) return tabs;   // +0.1に届く物が無ければ、同じ量を more 回まで足して探す(続きから。前の点は使い回す)
    total1 = used + P.games; base = done; total = done + P.games + fin;
    }
  }
  /* デッキの替え方。good = 候補に出たキャラ、everyone = 使えるキャラ全体、can = 枠ごとに使えるキャラ(無ければ null) */
  function moves({ BY, cap, good, everyone, can, rnd }) {
    const any = a => a[Math.floor(rnd() * a.length)];
    const turn = id => BY.get(id).sk?.turn ?? 0, some = (a, b) => a.length ? a : b, slotOf = L => [0, 1, 2, 3, 4].map(k => { const c = L.filter(id => !can || can[k].has(id)); return some(c.filter(id => fit(k, turn(id))), c) }), goodAt = slotOf(good), allAt = slotOf(everyone);   // fill = 流れから外れた枠を、その枠に合うスキルターンのキャラに替える(整えるときだけ使う。ふだんの change にも使うと点が下がり気味だった)
    const fill = (o, ks) => { const d = o.slice(); ks.forEach(k => { d[k] = null }); for (const k of ks) { const left = cap - Dojo.cost(d, BY) - (d.filter(x => x == null).length - 1) * 20; let b = null; for (let t = 0; t < 12; t++) { const L = rnd() < .7 ? some(goodAt[k], allAt[k]) : allAt[k], id = any(L), c = BY.get(id); if (!c || d.includes(id) || c.cost > left) continue; if (b == null || c.cost > BY.get(b).cost) b = id } if (b == null) return null; d[k] = b } return d };
    const change = o => { const d = o.slice(), a = Math.floor(rnd() * 5), ks = rnd() < .5 ? [a] : [a, (a + 1 + Math.floor(rnd() * 4)) % 5]; ks.forEach(k => { d[k] = null }); for (const k of ks) { const left = cap - Dojo.cost(d, BY) - (d.filter(x => x == null).length - 1) * 20; let b = null; for (let t = 0; t < 12; t++) { const id = any(rnd() < .7 ? good : everyone), c = BY.get(id); if (d.includes(id) || c.cost > left || (can && !can[k].has(id))) continue; if (b == null || c.cost > BY.get(b).cost) b = id } if (b == null) return null; d[k] = b } return d };
    return { turn, fill, change };
  }
  root.DeckpickSearch = { run, moves, PLAN, LINE, fit };
})(typeof window !== "undefined" ? window : self);
