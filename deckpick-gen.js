/* 直接組むAI: 相手の環境を見て、5体を1体ずつ選ぶ小さいAI。出したデッキを相性AIで比べ、少し登って候補にする。
 *   係(deckpick-gen-worker.js)の中で動く。画面なし。
 *   頼み E = { feats:[[13個]…](キャラの数値), cost, leg, cap(コスト上限), si(縛りの番号), pools:[[番号]×5](枠ごとに使えるキャラ), env:[[番号×5]…](相手のデッキ), real:[[[番号×5]×10, 自分の席]…](実際の試合), scenes(相性AIに聞く場面の数), sec(それより長くは探さない秒), n(返す数), seed }
 *   番号 = feats の並び順。凸の途中の自分のキャラは、完凸のそのキャラとは別の番号にする */
(function (root) {
  "use strict";
  const D = 160, NF = 70, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  /* 重みは f32 の並び。形と順番は下の SHAPE のとおり */
  const lin = (n, i, o) => [[n + ".w", o * i], [n + ".b", o]], SHAPE = [["sl", 5 * D], ...lin("ch0", NF, D), ...lin("ch2", D, D), ...lin("ch4", D, D), ["dk0.w", 5 * D], ["dk0.b", 5 * D], ...lin("dk1", 5 * D, D), ...lin("dk3", D, D),
    ...lin("g0", 2 * D + 9, D), ...lin("g2", D, D), ["q0.w", 6 * D + 7], ["q0.b", 6 * D + 7], ...lin("q1", 6 * D + 7, 2 * D), ...lin("q3", 2 * D, 2 * D), ...lin("q5", 2 * D, D), ...lin("k", D, D), ...lin("b", D, 5)];
  function weights(buf) {
    const a = new Float32Array(buf), W = {}; let at = 0; for (const [k, n] of SHAPE) { W[k] = a.subarray(at, at + n); at += n; }
    if (at !== a.length) throw new Error("直接組むAIのデータが合いません"); return W;
  }
  /* y = x × 重み + b(n 行) */
  function linear(W, k, x, n) {
    const w = W[k + ".w"], b = W[k + ".b"], o = b.length, m = w.length / o, y = new Float32Array(n * o);
    for (let r = 0; r < n; r++) for (let j = 0, p = 0; j < o; j++) { let s0 = 0, s1 = 0, s2 = 0, s3 = 0, i = 0, q = r * m; for (; i + 3 < m; i += 4, p += 4, q += 4) { s0 += w[p] * x[q]; s1 += w[p + 1] * x[q + 1]; s2 += w[p + 2] * x[q + 2]; s3 += w[p + 3] * x[q + 3]; } for (; i < m; i++) s0 += w[p++] * x[q++]; y[r * o + j] = s0 + s1 + s2 + s3 + b[j]; }
    return y;
  }
  const silu = (x) => { for (let i = 0; i < x.length; i++) x[i] /= 1 + Math.exp(-x[i]); return x; };
  function norm(W, k, x, n) {
    const w = W[k + ".w"], b = W[k + ".b"], m = w.length, y = new Float32Array(n * m);
    for (let r = 0; r < n; r++) { let mu = 0, v = 0; for (let i = 0; i < m; i++) mu += x[r * m + i]; mu /= m; for (let i = 0; i < m; i++) v += (x[r * m + i] - mu) ** 2; const s = 1 / Math.sqrt(v / m + 1e-5); for (let i = 0; i < m; i++) y[r * m + i] = (x[r * m + i] - mu) * s * w[i] + b[i]; }
    return y;
  }
  /* キャラ1体を70個の数にする */
  function inputs(E) {
    const x = new Float32Array(E.feats.length * NF), cap = Math.max(1, Math.min(E.cap, 500));
    E.feats.forEach((f, c) => {
      let p = c * NF; const put = (v) => { x[p++] = v; }, hot = (v, n) => { x[p + clamp(v, 0, n - 1)] = 1; p += n; };
      put(f[0] / 100); put(f[0] / cap); put(f[2] / 3000); put(f[3] / 1500); put(f[4] / 8); put(Math.sign(f[9]) * Math.log1p(Math.abs(f[9])) / 5); put(f[10] / 5); put(f[12]);
      for (const m of [f[1], f[11]]) for (let k = 0; k < 3; k++) put((m >> k) & 1);
      hot(f[5], 32); hot(f[6], 4); hot(f[7], 4); hot(f[8], 4); hot(f[4], 12);
    });
    return x;
  }
  /* 相手の環境を1つの並びにまとめ、キャラの特徴と、選ぶための鍵を作る(1つの頼みに1回) */
  function look(W, E) {
    const N = E.feats.length, c = linear(W, "ch4", silu(linear(W, "ch2", silu(linear(W, "ch0", inputs(E), N)), N)), N), n = E.env.length, e = new Float32Array(n * 5 * D);
    E.env.forEach((d, r) => d.forEach((id, k) => { for (let i = 0; i < D; i++) e[(r * 5 + k) * D + i] = c[id * D + i] + W.sl[k * D + i]; }));
    const x = linear(W, "dk3", silu(linear(W, "dk1", norm(W, "dk0", e, n), n)), n), g = new Float32Array(2 * D + 9), dn = Math.min(E.cap, 500);
    for (let i = 0; i < D; i++) { let s = 0, m = -Infinity; for (let r = 0; r < n; r++) { const v = x[r * D + i]; s += v; if (v > m) m = v; } g[i] = s / n; g[D + i] = m; }
    g[2 * D + E.si] = 1; g[2 * D + 7] = dn / 500; g[2 * D + 8] = E.cap > 500 ? 1 : 0;
    return { c, dn, g: linear(W, "g2", silu(linear(W, "g0", g, 1)), 1), K: linear(W, "k", c, N), B: linear(W, "b", c, N) };
  }
  /* n 個のデッキを組む。最後の枠から(強い1体のコストを先に決める)。pick(点の並び) → 選ぶ位置 */
  function draw(W, E, V, n, pick) {
    const X = Array.from({ length: n }, () => [-1, -1, -1, -1, -1]), used = new Float64Array(n), leg = new Float64Array(n), M = 6 * D + 7, z = 1 / Math.sqrt(D), dead = new Uint8Array(n);
    for (const t of [4, 3, 2, 1, 0]) {
      const x = new Float32Array(n * M), P = E.pools[t]; let rest = 0; for (let k = 0; k < t; k++) rest += E.mn[k];
      for (let r = 0; r < n; r++) { x.set(V.g, r * M); X[r].forEach((c, k) => { if (c >= 0) x.set(V.c.subarray(c * D, c * D + D), r * M + (k + 1) * D); }); const p = r * M + 6 * D; x[p + t] = 1; x[p + 5] = Math.min(2, (E.cap - used[r]) / V.dn); x[p + 6] = leg[r]; }
      const q = linear(W, "q5", silu(linear(W, "q3", silu(linear(W, "q1", norm(W, "q0", x, n), n)), n)), n), lo = new Float64Array(P.length);
      for (let r = 0; r < n; r++) {
        if (dead[r]) continue; const room = E.cap - used[r] - rest; let any = false;
        P.forEach((c, i) => { if (E.cost[c] > room || (E.leg[c] && leg[r]) || X[r].includes(c)) { lo[i] = -Infinity; return; } let s = 0; for (let j = 0, a = r * D, b = c * D; j < D; j++) s += q[a + j] * V.K[b + j]; lo[i] = s * z + V.B[c * 5 + t]; any = true; });
        if (!any) { dead[r] = 1; continue; } const c = P[pick(lo)]; X[r][t] = c; used[r] += E.cost[c]; leg[r] += E.leg[c];
      }
    }
    return X.filter((d, r) => !dead[r] && ok(E, d));
  }
  const ok = (E, d) => new Set(d).size === 5 && d.reduce((a, c) => a + E.cost[c], 0) <= E.cap && d.reduce((a, c) => a + E.leg[c], 0) <= 1;
  function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /* ask(場面の一覧 [[10デッキ, 自分の席]…]) → 相性AIの点の一覧(自分の席の側) */
  async function run(W, E, ask, tell) {
    const rnd = random(E.seed ?? 44), any = (a) => a[Math.floor(rnd() * a.length)], int = (n) => Math.floor(rnd() * n), t0 = Date.now(), SP = E.pools.map((p) => new Set(p)), N = E.n || 200; let count = 0;
    E.mn = E.pools.map((p) => p.reduce((a, c) => Math.min(a, E.cost[c]), Infinity));
    const left = () => 1 - Math.max(count / E.scenes, (Date.now() - t0) / 1000 / E.sec), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    /* 相手の並び。半分は実際の試合(自分の席だけ替える)、残りは環境のデッキを混ぜた物 */
    const lays = (n) => { const out = []; let real = 0; for (let k = 0; k < n; k++) out.push(E.real.length && k % 2 ? E.real[real++ % E.real.length] : [Array.from({ length: 10 }, () => any(E.env)), k % 10]); return out; };
    const score = async (L, lay) => { if (!L.length || !lay.length) return L.map(() => []); const J = L.flatMap((d) => lay.map(([x, s]) => [x.map((v, i) => (i === s ? d : v)), s])), v = await ask(J); count += J.length; if (tell) tell(clamp(1 - left(), 0, 0.99)); return L.map((_, i) => v.slice(i * lay.length, (i + 1) * lay.length)); };
    const mut = (d) => { for (let t = 0; t < 60; t++) { const e = d.slice(); let good = true; if (rnd() < 0.2) { const i = int(5), j = (i + 1 + int(4)) % 5; [e[i], e[j]] = [e[j], e[i]]; good = SP[i].has(e[i]) && SP[j].has(e[j]); } else { const s = int(5); e[s] = any(E.pools[s]); } if (good && e.join() !== d.join() && ok(E, e)) return e; } return null; };
    const cross = (a, b) => { for (let t = 0; t < 20; t++) { const e = a.map((v, k) => (rnd() < 0.5 ? v : b[k])), k = e.join(); if (k !== a.join() && k !== b.join() && ok(E, e)) return e; } return null; };
    const uniq = (L) => [...new Map(L.filter(Boolean).map((d) => [d.join(), d])).values()], best = (m) => [...m.values()].sort((a, b) => b.v - a.v);
    const pick = (lo) => { let m = -Infinity, s = 0; for (const v of lo) if (v > m) m = v; for (const v of lo) s += Math.exp(v - m); let u = rnd() * s, at = 0; for (let i = 0; i < lo.length; i++) { if (lo[i] === -Infinity) continue; at = i; u -= Math.exp(lo[i] - m); if (u < 0) break; } return at; };
    const V = look(W, E), want = Math.max(64, Math.floor(Math.min(1500, E.scenes / 26))), lay = lays(64), keep = Math.max(12, Math.floor(96 * Math.sqrt(Math.min(1, E.scenes / 80e3)))), seen = new Set(), hall = new Map(); let D0 = [], top = new Map(), mixed = false;
    for (let t = 0; t < 8 && D0.length < want; t++) D0 = uniq(D0.concat(draw(W, E, V, Math.min(256, Math.max(16, want - D0.length)), pick)));
    const add = async (C) => { C = uniq(C).filter((d) => !seen.has(d.join())); if (!C.length) return; const a = await score(C, lay.slice(0, 8)); C.forEach((d) => seen.add(d.join())); const I = C.map((_, i) => i).sort((i, j) => mean(a[j]) - mean(a[i])).slice(0, keep), b = await score(I.map((i) => C[i]), lay.slice(8)); I.forEach((i, j) => { const x = { d: C[i], v: mean([...a[i], ...b[j]]) }; top.set(C[i].join(), x); hall.set(C[i].join(), x); }); };
    await add(D0.slice(0, want));
    while (top.size && left() > 0.12) {
      if (!mixed && left() < 0.35) { mixed = true; top = new Map(best(hall).slice(0, 96).map((x) => [x.d.join(), x])); }
      const n0 = seen.size, B = best(top).slice(0, Math.floor((keep * 2) / 3)).map((x) => x.d), C = [];
      for (const d of B) { for (let k = 0; k < 9; k++) C.push(mut(d)); for (let k = 0; k < 3; k++) C.push(cross(d, any(B))); }
      for (const d of B.slice(0, B.length >> 1)) for (let k = 0; k < 4; k++) { const x = mut(d); if (x) C.push(mut(x)); }
      await add(C); if (seen.size === n0) break;
    }
    if (!hall.size) throw new Error("条件に合うデッキを組めませんでした");
    /* 選びに使っていない相手の並びで見直す。違う種類(同じキャラが3体以下)を先に半分まで取り、残りは良い順 */
    const last = best(hall).slice(0, Math.max(32, N * 2)), w = await score(last.map((x) => x.d), lays(16)), R = last.map((x, i) => ({ d: x.d, v: (mean(w[i]) + x.v) / 2 })).sort((a, b) => b.v - a.v), kind = [];
    for (const x of R) if (kind.length < N >> 1 && kind.every((k) => k.d.filter((c) => x.d.includes(c)).length < 4)) kind.push(x);
    return kind.concat(R.filter((x) => !kind.includes(x)).slice(0, N - kind.length)).sort((a, b) => b.v - a.v).map((x) => ({ d: x.d, score: x.v }));
  }
  root.DeckpickGen = { run, weights, look, draw, inputs, ok };
})(typeof self !== "undefined" ? self : globalThis);
