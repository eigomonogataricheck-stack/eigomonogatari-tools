/* 練習場のデッキ作りの中心(画面なし。dojo-ui.js と確かめの docs/対戦の練習場/sonoba_check.cjs で共用)。
 *   事前に計算した物も、実際の対戦の記録も使わない。図鑑の性能だけから、その縛り・上限のデッキをその場でたくさん組み、
 *   仮想対戦の結果から「性能の数字 → 強さ」「キャラごとの差」「デッキごとの差」をまとめて学び、強い物を残して作り替える。
 *   性能の数字から見積もるので、図鑑に足したばかりの新キャラもすぐ候補に入る。
 *   K = Kumu.start({ BY, si, cap, rnd, first(前に作ったデッキ), know(ほかの条件で学んだ「性能の数字 → 強さ」) }) → K.P(比べているデッキ) / K.feed([[10デッキ, A側の点]…]) → 学んで K.P を作り替える / K.best(強い順 [[ids, 良さ]…]) */
(function (root) {
  "use strict";
  const SH = [null, ["火"], ["水"], ["風"], ["火", "水"], ["水", "風"], ["火", "風"]];
  const KIND = ["atk_up", "multi_attack", "all_attack", "shield", "def_up", "heal", "revive", "color_change", "shorten", "delay", "cover", "regen"], PER = 7, HD = 6;
  const uni = (L) => [...new Map(L.filter(Boolean).map((d) => [d.join(), d])).values()];
  /* 性能の数字の並び: HP・攻撃・属性の数・火・水・風 + スキルの種類ごとに [ある, その縛りで効く分の効果量, 長さ, ターン, 自分だけ, 効かない相手の割合, 効かない味方の割合] */
  function feats(BY, POOL) {
    const share = (v) => { if (!v) return 1; const L = [].concat(v).join(""); return POOL.filter((c) => c.attrs.some((a) => L.includes(a))).length / (POOL.length || 1); }, works = (e) => share(e.vs_attr) * (e.scope === "self" ? 1 : share(e.attr));   // works = その縛りの試合で、効く相手・味方の割合
    const amt = (e) => e.bonus ?? e.cut ?? e.rate ?? e.hp_rate ?? e.hits ?? e.amount ?? 0, st = new Map(), F = new Map();
    for (const c of POOL) { const e = c.sk && c.sk.effects[0]; if (e) { const a = st.get(e.type) || []; a.push(Math.log(0.05 + Math.max(0, amt(e)) * works(e))); st.set(e.type, a); } }
    for (const [k, a] of st) { const m = a.reduce((x, y) => x + y, 0) / a.length; st.set(k, [m, Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length) || 1]); }
    for (const c of POOL) {
      const x = [[0, Math.log((c.lhp || c.hp * 1.6 || 1) / 4000)], [1, Math.log((c.lpw || c.pw * 1.6 || 1) / 3000)], [2, c.attrs.length - 1], [3, c.attrs.includes("火") ? 1 : 0], [4, c.attrs.includes("水") ? 1 : 0], [5, c.attrs.includes("風") ? 1 : 0]], e = c.sk && c.sk.effects[0], k = e ? KIND.indexOf(e.type) : -1;
      if (k >= 0) { const o = HD + k * PER, [m, s] = st.get(e.type), a = Math.max(-3, Math.min(3, (Math.log(0.05 + Math.max(0, amt(e)) * works(e)) - m) / s)), l = Math.log(e.turns || 1); x.push([o, 1], [o + 1, a], [o + 2, l], [o + 3, (c.sk.turn - 3) / 3], [o + 4, e.scope === "self" ? 1 : 0], [o + 5, 1 - share(e.vs_attr)], [o + 6, 1 - share(e.attr)]); }
      F.set(c.id, x.filter((q) => q[1]));
    }
    return F;
  }
  function start(o) {
    const { BY, si, cap, rnd } = o, allow = SH[si], NF = HD + KIND.length * PER, pk = (A) => A[Math.floor(rnd() * A.length)];
    const POOL = [...BY.values()].filter((c) => c.cost > 0 && c.cost <= cap && (!allow || c.attrs.some((a) => allow.includes(a)))), F = feats(BY, POOL), least = POOL.reduce((a, c) => Math.min(a, c.cost), cap);
    const cost = (d) => d.reduce((s, i) => s + (i == null ? 0 : BY.get(i).cost), 0), most = POOL.map((c) => c.cost).sort((a, b) => b - a).slice(0, 5).reduce((a, b) => a + b, 0), floor = Math.min(cap, most) * 0.85;
    const lg = (c) => Math.log((c.lhp || c.hp * 1.6 || 1) * (c.lpw || c.pw * 1.6 || 1));
    let val = new Map(POOL.map((c) => [c.id, lg(c)])), G = [], T = 0.5, was = new Map();   // was = 前に学んだ答え(続きから解くと速い)
    /* 5体を組む。o があれば、その1〜2体だけ替える(2割は並べ替え)。使えるコストをなるべく使う */
    function make(o) {
      for (let t = 0; t < 40; t++) {
        const d = o ? o.slice() : [null, null, null, null, null]; let ks = [0, 1, 2, 3, 4], ok = true;
        if (o) { const a = Math.floor(rnd() * 5), b = (a + 1 + Math.floor(rnd() * 4)) % 5; if (rnd() < 0.2) { [d[a], d[b]] = [d[b], d[a]]; return d; } ks = rnd() < 0.5 ? [a] : [a, b]; for (const k of ks) d[k] = null; } else for (let i = 4; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ks[i], ks[j]] = [ks[j], ks[i]]; }
        let left = cap - cost(d);
        ks.forEach((k, n) => {
          if (!ok) return; const rest = ks.length - n - 1, per = Math.max(1, left / (rest + 1)), leg = d.some((i) => i != null && BY.get(i).r === "伝"), L = [], W = []; let s = 0;
          for (const c of POOL) { if (c.cost > left - rest * least || d.includes(c.id) || (leg && c.r === "伝")) continue; s += Math.exp(val.get(c.id) / T) * (rest ? Math.exp(-(((c.cost - per) / (0.35 * per)) ** 2) / 2) : Math.exp((c.cost - left) / (0.04 * cap))); L.push(c.id); W.push(s); }
          if (!(s > 0)) { ok = false; return; } const x = rnd() * s; let i = W.findIndex((w) => w > x); if (i < 0) i = L.length - 1; d[k] = L[i]; left -= BY.get(L[i]).cost;
        });
        if (ok && cost(d) <= cap && (cost(d) >= floor || t > 25)) return d;
      }
      return null;
    }
    /* 学ぶ: 性能の数字・キャラ・デッキの3段のリッジ回帰(共役勾配) */
    function fit(P) {
      const ix = new Map(), at = (k) => { if (!ix.has(k)) ix.set(k, NF + ix.size); return ix.get(k); }, key = new Map(P.map((d) => [d.join(), at("d" + d.join())]));
      const rows = G.map(([ds]) => { const m = new Map(), up = (i, v) => m.set(i, (m.get(i) || 0) + v); ds.forEach((d, p) => { const s = p < 5 ? 1 : -1, q = key.get(d.join()); if (q != null) up(q, s); for (const id of d) { up(at(id), s); for (const [f, v] of F.get(id) || []) up(f, s * v); } }); return [...m].filter((e) => e[1]); }), at0 = new Int32Array(rows.length + 1); rows.forEach((w, g) => { at0[g + 1] = at0[g] + w.length; });
      const I = new Int32Array(at0[rows.length]), A = new Float64Array(I.length); { let k = 0; for (const w of rows) for (const [i, a] of w) { I[k] = i; A[k++] = a; } }   // 平らな並びにして速くする
      const n = NF + ix.size, lam = new Float64Array(n).fill(4); for (const [k, i] of ix) lam[i] = typeof k === "number" ? 40 : 50;
      const x = new Float64Array(n), r = new Float64Array(n), q = new Float64Array(n); for (let i = 0; i < NF; i++) x[i] = was.get("f" + i) || 0; for (const [k, i] of ix) x[i] = was.get(k) || 0;
      for (let g = 0; g < rows.length; g++) { const u = at0[g], w = at0[g + 1]; let e = G[g][1]; for (let k = u; k < w; k++) e -= A[k] * x[I[k]]; for (let k = u; k < w; k++) r[I[k]] += A[k] * e; } for (let i = 0; i < n; i++) r[i] -= lam[i] * x[i];
      const p = r.slice(), dot = (a, b) => { let s = 0; for (let i = 0; i < n; i++) s += a[i] * b[i]; return s; }; let rr = dot(r, r);
      for (let t = 0; t < 25 && rr > 1e-2; t++) {
        for (let i = 0; i < n; i++) q[i] = lam[i] * p[i]; for (let g = 0; g < rows.length; g++) { const u = at0[g], w = at0[g + 1]; let s = 0; for (let k = u; k < w; k++) s += A[k] * p[I[k]]; for (let k = u; k < w; k++) q[I[k]] += A[k] * s; }
        const al = rr / dot(p, q); for (let i = 0; i < n; i++) { x[i] += al * p[i]; r[i] -= al * q[i]; } const r2 = dot(r, r); for (let i = 0; i < n; i++) p[i] = r[i] + (r2 / rr) * p[i]; rr = r2;
      }
      was = new Map(); for (let i = 0; i < NF; i++) was.set("f" + i, x[i]); for (const [k, i] of ix) was.set(k, x[i]);
      val = new Map(POOL.map((c) => [c.id, F.get(c.id).reduce((a, [f, v]) => a + v * x[f], 0) + (ix.has(c.id) ? x[ix.get(c.id)] : 0)]));
      return (d) => { const k = ix.get("d" + d.join()); return (k == null ? 0 : x[k]) + d.reduce((a, id) => a + (val.get(id) || 0), 0); };
    }
    if (o.know && o.know.length === NF) { o.know.forEach((v, i) => was.set("f" + i, v)); val = new Map(POOL.map((c) => [c.id, F.get(c.id).reduce((a, [f, v]) => a + v * o.know[f], 0)])); T = 0.15; }
    const K = { P: [], best: [], round: 0, cost, know: () => (K.round ? Array.from({ length: NF }, (_, i) => +(was.get("f" + i) || 0).toFixed(4)) : null),
      /* games = [[10デッキ, A側の点]…]。学んで、強い20個を残し、1〜2体替えた物と新しい物を足す */
      feed(games) {
        G.push(...games); if (G.length > 6000) G.splice(0, G.length - 6000); const of = fit(K.P), L = K.P.map((d) => [d, +of(d).toFixed(3)]).sort((a, b) => b[1] - a[1]), n = new Map(), keep = []; let q = 0;
        for (const e of L) if (keep.length < 20 && e[0].every((id) => (n.get(id) || 0) < 12) && (!quick(e[0], BY) || (e[0].filter((i) => quick([i], BY)).length < 2 && q++ < 5))) { keep.push(e); for (const id of e[0]) n.set(id, (n.get(id) || 0) + 1); }   // 同じキャラ・短縮入りばかりにしない。短縮は1デッキ1体まで
        K.round++; T = K.round < 2 ? 0.08 : 0.04; K.best = keep.slice(); const top = keep.map((e) => e[0]);
        K.P = uni([...top, ...Array.from({ length: 50 }, () => make(pk(top.slice(0, 10)))), ...Array.from({ length: 10 }, () => make())]);
      } };
    K.P = o.first && o.first.length ? uni([...o.first, ...Array.from({ length: 60 }, () => make(pk(o.first))), ...Array.from({ length: 60 }, () => make())]) : uni(Array.from({ length: 300 }, () => make()));
    return K;
  }
  /* 学ぶ1試合の10席。3割の席は near(この練習の新しい試合の10デッキ)の同じ席から、残りは P(比べているデッキ)から引く。
     どの組も、1人を除いて短縮の無いデッキだけにする。味方の短縮をあてにした遅いスキルのデッキと短縮が、互いを強く見せ合って増えるのを止める */
  const quick = (d, BY) => d.some((i) => i != null && BY.get(i).sk && BY.get(i).sk.effects.some((e) => e.type === "shorten"));   // 短縮が入っているデッキか
  /* 強い物ほど選ばれやすく1つ引く。同じ組の人と4体以上同じデッキと、ほかの人と全く同じデッキは避ける。短縮入りは1組に1人まで(学んだときと同じ組み方にする) */
  function pick(L, rnd, BY, mates = [], all = []) {
    const one = mates.some((m) => quick(m, BY)), far = L.filter(([d]) => !all.some((m) => m && m.join() === d.join()) && !mates.some((m) => m.filter((id) => d.includes(id)).length >= 4) && !(one && quick(d, BY))), A = far.length ? far : L, w = A.map(([, v]) => Math.exp((v - A[0][1]) / 0.15));
    let t = rnd() * w.reduce((a, x) => a + x, 0); for (let i = 0; i < A.length; i++) { t -= w[i]; if (t < 0) return A[i][0].slice(); } return A[0][0].slice();
  }
  function seats(P, near, rnd, BY) {
    const any = (L) => L[Math.floor(rnd() * L.length)], plain = (d) => !quick(d, BY), Q = P.filter(plain), out = [];
    for (let t = 0; t < 2; t++) { const lone = Q.length > 9 ? Math.floor(rnd() * 5) : -1; for (let k = 0; k < 5; k++) { let d = near.length && rnd() < 0.3 ? any(near)[t * 5 + k] : any(P); if (lone >= 0 && k !== lone && !plain(d)) d = any(Q); out.push(d); } }
    return out;
  }
  root.Kumu = { start, seats, pick };
})(typeof window !== "undefined" ? window : self);
