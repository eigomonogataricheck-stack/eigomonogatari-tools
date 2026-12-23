(function (root) {
  "use strict";
  const PAIRS = []; for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) PAIRS.push([i, j]);
  const PI = [0, 1, 2, 3, 4].map((i) => [0, 1, 2, 3, 4].map((j) => PAIRS.findIndex(([a, b]) => (a === Math.min(i, j) && b === Math.max(i, j)))));
  function prepare(N, K2, E) {
    const T = PAIRS.map(([i, j]) => {
      const t = new Float32Array(N * N);
      for (let a = 0; a < N; a++) { const oa = (a * 5 + i) * K2; for (let b = 0; b < N; b++) { const ob = (b * 5 + j) * K2; let s = 0; for (let q = 0; q < K2; q++) s += E[oa + q] * E[ob + q]; t[a * N + b] = s; } }
      return t;
    });
    return { N, T };
  }
  function solve(o) {
    const { P, L, cost, leg, ok, cap } = o, { N, T } = P, top = o.top || 1;
    const dot = (a, i, b, j) => (i < j ? T[PI[i][j]][a * N + b] : T[PI[i][j]][b * N + a]);
    const all = []; for (let c = 0; c < N; c++) if (ok[c] && cost[c] <= cap) all.push(c);
    if (all.length < 5) return [];
    let minC = Infinity; for (const c of all) minC = Math.min(minC, cost[c]);
    const score = (d) => { let s = 0; for (let i = 0; i < 5; i++) { s += L[d[i] * 5 + i]; for (let j = i + 1; j < 5; j++) s += dot(d[i], i, d[j], j); } return s; };
    const res = [];
    const thr = () => (res.length < top ? -Infinity : res[res.length - 1].score);
    const keep = (deck, s) => {
      const key = [...deck].sort((a, b) => a - b).join(",");
      const i = res.findIndex((r) => r.key === key);
      if (i >= 0) { if (res[i].score >= s) return; res.splice(i, 1); }
      res.push({ key, deck: deck.slice(), score: s }); res.sort((a, b) => b.score - a.score); if (res.length > top) res.length = top;
    };
    let seed = 987654321; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    function improve(d0) {
      let d = d0.slice(), bs = score(d);
      for (let it = 0; it < 30; it++) {
        let moved = false;
        for (let k = 0; k < 5; k++) {
          let room = cap, legR = 0; for (let j = 0; j < 5; j++) if (j !== k) { room -= cost[d[j]]; legR += leg[d[j]]; }
          let bc = d[k], bg = -Infinity;
          for (const c of all) {
            if (cost[c] > room || (legR && leg[c]) || (c !== d[k] && d.includes(c))) continue;
            let g = L[c * 5 + k]; for (let j = 0; j < 5; j++) if (j !== k) g += dot(c, k, d[j], j);
            if (g > bg) { bg = g; bc = c; }
          }
          if (bc !== d[k]) { const nd = d.slice(); nd[k] = bc; const s = score(nd); if (s > bs + 1e-12) { d = nd; bs = s; moved = true; } }
        }
        for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) { const nd = d.slice(); [nd[i], nd[j]] = [nd[j], nd[i]]; const s = score(nd); if (s > bs + 1e-12) { d = nd; bs = s; moved = true; } }
        if (!moved) break;
      }
      return [d, bs];
    }
    const valid = (d) => d.length === 5 && new Set(d).size === 5 && d.every((c) => ok[c]) && d.reduce((a, c) => a + cost[c], 0) <= cap && d.reduce((a, c) => a + leg[c], 0) <= 1;
    for (const d of o.seeds || []) if (valid(d)) { const [d2, s2] = improve(d); keep(d2, s2); }
    for (let n = 0; n < (o.starts ?? 24); n++) {
      const d = []; let cs = 0, lg = 0;
      for (let k = 0; k < 5; k++) { const cand = all.filter((c) => !d.includes(c) && cost[c] <= cap - cs - (4 - k) * minC && !(lg && leg[c])); if (!cand.length) break; const c = cand[Math.floor(rnd() * cand.length)]; d.push(c); cs += cost[c]; lg += leg[c]; }
      if (d.length === 5) { const [d2, s2] = improve(d); keep(d2, s2); }
    }
    let cand = [0, 1, 2, 3, 4].map(() => all.slice());
    let MX = null;
    const sufDP = (slots, h) => {
      let D = new Float64Array(cap + 1).fill(0);
      for (const u of slots) {
        const best = new Map(); for (const c of cand[u]) { const v = h(c, u), k = cost[c]; if (!(best.get(k) >= v)) best.set(k, v); }
        const ks = [...best];
        const ND = new Float64Array(cap + 1).fill(-Infinity);
        for (let x = 0; x <= cap; x++) { let m = -Infinity; for (const [k, v] of ks) if (k <= x && D[x - k] > -Infinity) { const t = v + D[x - k]; if (t > m) m = t; } ND[x] = m; }
        D = ND;
      }
      return D;
    };
    const buildMX = () => [0, 1, 2, 3, 4].map((i) => [0, 1, 2, 3, 4].map((j) => {
      if (i === j) return null;
      const m = new Float64Array(N).fill(-Infinity);
      for (const c of cand[i]) { let mx = -Infinity; for (const c2 of cand[j]) if (c2 !== c) { const t = dot(c, i, c2, j); if (t > mx) mx = t; } m[c] = mx; }
      return m;
    }));
    const hOf = (rest) => (c, u) => { let v = L[c * 5 + u]; for (const w of rest) if (w !== u) v += 0.5 * MX[u][w][c]; return v; };
    for (let round = 0; round < 8; round++) {
      MX = buildMX();
      let removed = 0; const z = thr();
      const nc = [0, 1, 2, 3, 4].map((s) => {
        const rest = [0, 1, 2, 3, 4].filter((u) => u !== s), D = sufDP(rest, hOf(rest));
        return cand[s].filter((c) => {
          let b = L[c * 5 + s] + D[cap - cost[c]]; for (const u of rest) b += MX[s][u][c];
          if (b > z) return true; removed++; return false;
        });
      });
      cand = nc;
      if (!removed || cand.some((x) => !x.length)) break;
    }
    if (cand.some((x) => !x.length)) { res.nodes = 0; res.cands = cand.map((x) => x.length); return res; }
    MX = buildMX();
    const SUF = []; for (let s = 0; s <= 5; s++) { const rest = [0, 1, 2, 3, 4].filter((u) => u >= s); SUF.push(sufDP(rest, hOf(rest))); }
    const deck = [], used = new Uint8Array(N); let nodes = 0;
    function dfs(s, partial, cross, costUsed, legUsed) {
      if (s === 5) { keep(deck, partial); return; }
      const room = cap - costUsed - (4 - s) * minC, kids = [], th = thr();
      for (const c of cand[s]) {
        if (used[c] || cost[c] > room || (legUsed && leg[c])) continue;
        let p = partial + L[c * 5 + s]; for (let t = 0; t < s; t++) p += dot(deck[t], t, c, s);
        let b = p + SUF[s + 1][cap - costUsed - cost[c]];
        for (let u = s + 1; u < 5; u++) b += cross[u] + MX[s][u][c];
        if (b > th) kids.push([b, c, p]);
      }
      kids.sort((x, y) => y[0] - x[0]); nodes += kids.length;
      for (const [b, c, p] of kids) {
        if (b <= thr()) break;
        const nc = cross.slice(); for (let u = s + 1; u < 5; u++) nc[u] += MX[s][u][c];
        deck.push(c); used[c] = 1;
        dfs(s + 1, p, nc, costUsed + cost[c], legUsed + leg[c]);
        deck.pop(); used[c] = 0;
      }
    }
    dfs(0, 0, new Float64Array(5), 0, 0);
    res.nodes = nodes; res.cands = cand.map((x) => x.length);
    return res;
  }
  const api = { prepare, solve };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.DeckOpt = api;
})(typeof window !== "undefined" ? window : globalThis);
