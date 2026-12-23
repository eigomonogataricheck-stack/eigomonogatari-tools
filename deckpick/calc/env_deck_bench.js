"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process"), readline = require("readline"), { once } = require("events");
const G = require("./vgen.js"), V0 = require("./vchar.js"), DeckOpt = require("./deck_opt.js");

const [srcArg, dayS = "0,0", outJson = ""] = process.argv.slice(2);
if (!srcArg) { console.error("使い方: node tools/env_deck_bench.js <track.jsonl|env名> <ev,day> [out.json]"); process.exit(1); }
const CMP = path.join(__dirname, "out", "compat");
const CMP_CHAR = process.env.DF_COMPAT_DIR || CMP;
const K17 = process.env.K17 || path.join(__dirname, "..", "本番", "相性AI", "model.pt");
const num = (k, d) => Number(process.env[k] || d);
const PROBES = num("PROBES", 200), SEL5 = num("SEL5_SEEDS", 1), SEL10 = num("SEL10_SEEDS", 12), EVS = num("EVAL_SEEDS", 4), CHUNK = num("CHUNK", 10), SETM = num("SET_MATCHES", 1024);
const UB = process.env.UB !== "0", PAST = 10, FUT = 10, TOP2 = 24, TOP3 = 5, NL = 4;
const POOL_MAX = num("BENCH_POOL", 6000), RND_DECKS = num("BENCH_RND", 3000);
const W = [0.8, 0.2];
const TAG = process.env.VEC_TAG || "k16";

const META = JSON.parse(fs.readFileSync(path.join(CMP_CHAR, `vec_${TAG}.chars.json`), "utf8"));
const K = META.k, D = 1 + 5 * K, NC = META.n;
const buf = fs.readFileSync(path.join(CMP_CHAR, `vec_${TAG}.chars.bin`));
const VV = new Float32Array(buf.buffer, buf.byteOffset, NC * 5 * 2 * D);
const OFF = { u: 0, d: 1, a: 1 + K, b: 1 + 2 * K, e: 1 + 3 * K, f: 1 + 4 * K };
const base = (c, s, l) => ((c * 5 + s) * 2 + l) * D;
const IDX = new Map(META.chars.map((x, i) => [x.id, i]));
const COST = Int32Array.from(META.chars, (x) => x.cost), LEG = Uint8Array.from(META.chars, (x) => (x.leg ? 1 : 0));
const ROS_ROWS = JSON.parse(fs.readFileSync(path.join(CMP_CHAR, "roster_feat.json"), "utf8"));
const FEAT = new Map(ROS_ROWS.map((r) => [r.id, r.feat]));

const st = JSON.parse(fs.readFileSync(path.join(__dirname, "out", "deck_finder", "store.json"), "utf8"));
const [evIdx, dyIdx] = dayS.split(",").map(Number);
const THEME = new Set(st.events[evIdx].theme);
const dayInfo = st.events[evIdx].days[dyIdx];
const SHIBARI = V0.SHIBARI;
const si = SHIBARI.findIndex((x) => x[0] === dayInfo.sh);
const cap = dayInfo.cap;
const allow = SHIBARI[si][1];
const ok = Uint8Array.from(META.chars, (x) => (!allow || x.attrs.some((a) => allow.includes(a)) ? 1 : 0));
const CTX = [cap / 500, 0, 0, 0, 0, 0, 0, 0]; CTX[1 + si] = 1;

const FEAT_CACHE = Array.from({ length: NC }, (_, c) => {
  const id = META.chars[c].id, f = FEAT.get(id).slice();
  if (THEME.has(id)) { f[2] = Math.min(32767, Math.round(f[2] * 1.5)); f[3] = Math.round(f[3] * 1.5); }
  return Int16Array.from(f, (v) => Math.max(-32768, Math.min(32767, Math.round(v))));
});
const featOfC = (c) => FEAT_CACHE[c];

const totalCost = (d) => d.reduce((a, c) => a + COST[c], 0);
const keyOf = (d) => d.join(",");
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);

function linOf(ALLY, ENEMY) {
  const L = new Float64Array(NC * 5);
  for (let c = 0; c < NC; c++) for (let s = 0; s < 5; s++) {
    let v = 0;
    for (let l = 0; l < 2; l++) {
      const o = base(c, s, l); let x = VV[o];
      for (let j = 0; j < K; j++) x += VV[o + OFF.a + j] * ALLY[l][j] + VV[o + OFF.e + j] * ENEMY[j];
      v += W[l] * x;
    }
    L[c * 5 + s] = v;
  }
  return L;
}
function score(deck, L) {
  let s = 0; for (let k = 0; k < 5; k++) s += L[deck[k] * 5 + k];
  for (let l = 0; l < 2; l++) {
    let t = 0;
    for (let i = 0; i < 5; i++) { const oi = base(deck[i], i, l) + OFF.d; for (let j2 = i + 1; j2 < 5; j2++) { const oj = base(deck[j2], j2, l) + OFF.d; for (let j = 0; j < K; j++) t += VV[oi + j] * VV[oj + j]; } }
    s += W[l] * t;
  }
  return s;
}
let OPTP = null;
const OPT = () => {
  if (OPTP) return OPTP;
  const K2 = 2 * K, E = new Float64Array(NC * 5 * K2);
  for (let c = 0; c < NC; c++) for (let s = 0; s < 5; s++) for (let l = 0; l < 2; l++) for (let q = 0; q < K; q++) E[(c * 5 + s) * K2 + l * K + q] = Math.sqrt(W[l]) * VV[base(c, s, l) + OFF.d + q];
  return (OPTP = DeckOpt.prepare(NC, K2, E));
};
const PAIRS = []; for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) PAIRS.push([i, j]);
const PIX = [0, 1, 2, 3, 4].map((i) => [0, 1, 2, 3, 4].map((j) => PAIRS.findIndex(([a, b]) => a === Math.min(i, j) && b === Math.max(i, j))));
const pdot = (a, i, b, j) => { const T = OPT().T; return i < j ? T[PIX[i][j]][a * NC + b] : T[PIX[i][j]][b * NC + a]; };
const pairOf = (d) => {
  let s = 0;
  for (let l = 0; l < 2; l++) {
    let t = 0;
    for (let i = 0; i < 5; i++) { const oi = base(d[i], i, l) + OFF.d; for (let j = i + 1; j < 5; j++) { const oj = base(d[j], j, l) + OFF.d; for (let q = 0; q < K; q++) t += VV[oi + q] * VV[oj + q]; } }
    s += W[l] * t;
  }
  return s;
};

function envRaw(items) {
  const cnt = new Map(); let tot = 0;
  for (const x of items) { tot += x.n; for (let s = 0; s < 5; s++) { const cs = x.deck[s] * 5 + s; cnt.set(cs, (cnt.get(cs) || 0) + x.n); } }
  const Bn = new Float64Array(K), Bl = new Float64Array(K), Fn = new Float64Array(K), Fl = new Float64Array(K);
  for (const [cs, n] of cnt) {
    const c = Math.floor(cs / 5), s = cs % 5, w = n / Math.max(1e-12, tot), o0 = base(c, s, 0), o1 = base(c, s, 1);
    for (let j = 0; j < K; j++) { Bn[j] += w * VV[o0 + OFF.b + j]; Bl[j] += w * VV[o1 + OFF.b + j]; Fn[j] += w * VV[o0 + OFF.f + j]; Fl[j] += w * VV[o1 + OFF.f + j]; }
  }
  return { Bn, Bl, Fn, Fl };
}
const envVecs = (r) => ({ ALLY: [r.Bl.map((x, j) => x + 3 * r.Bn[j]), r.Bn.map((x) => 4 * x)], ENEMY: r.Fl.map((x, j) => x + 4 * r.Fn[j]) });
function charHist(ms) {
  const m = new Map(); let tot = 0;
  for (const g of ms) for (let s = 1; s < 10; s++) for (const c of g[s]) { m.set(c, (m.get(c) || 0) + 1); tot++; }
  for (const [k, v] of m) m.set(k, v / Math.max(1, tot));
  return m;
}
const tvMap = (p, q) => { let s = 0; for (const k of new Set([...p.keys(), ...q.keys()])) s += Math.abs((p.get(k) || 0) - (q.get(k) || 0)); return s / 2; };

function randomDeck(rnd) {
  for (let t = 0; t < 200; t++) {
    const d = []; let cost = 0, leg = 0;
    for (let k = 0; k < 5; k++) {
      const cs = []; for (let c = 0; c < NC; c++) if (ok[c] && COST[c] <= cap - cost - (4 - k) && !d.includes(c) && !(leg && LEG[c])) cs.push(c);
      if (!cs.length) break;
      const c = cs[Math.floor(rnd() * cs.length)]; d.push(c); cost += COST[c]; leg += LEG[c];
    }
    if (d.length === 5) return d;
  }
  return null;
}

function improve(deck0, L) {
  let deck = deck0.slice(), best = score(deck, L);
  const Dr = [new Float64Array(K), new Float64Array(K)];
  for (let it = 0; it < 20; it++) {
    let moved = false;
    for (let k = 0; k < 5; k++) {
      let room = cap, legRest = 0; Dr[0].fill(0); Dr[1].fill(0);
      for (let j = 0; j < 5; j++) if (j !== k) { room -= COST[deck[j]]; legRest += LEG[deck[j]]; for (let l = 0; l < 2; l++) { const o = base(deck[j], j, l) + OFF.d; for (let q = 0; q < K; q++) Dr[l][q] += VV[o + q]; } }
      let bc = deck[k], bg = -Infinity;
      for (let c = 0; c < NC; c++) {
        if (!ok[c] || COST[c] > room || (legRest && LEG[c])) continue;
        let dup = false; for (let j = 0; j < 5; j++) if (j !== k && deck[j] === c) { dup = true; break; }
        if (dup) continue;
        let g = L[c * 5 + k];
        for (let l = 0; l < 2; l++) { const o = base(c, k, l) + OFF.d; let t = 0; for (let q = 0; q < K; q++) t += VV[o + q] * Dr[l][q]; g += W[l] * t; }
        if (g > bg) { bg = g; bc = c; }
      }
      if (bc !== deck[k]) { const nd = deck.slice(); nd[k] = bc; const s = score(nd, L); if (s > best + 1e-9) { deck = nd; best = s; moved = true; } }
    }
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) { const nd = deck.slice(); [nd[i], nd[j]] = [nd[j], nd[i]]; const s = score(nd, L); if (s > best + 1e-9) { deck = nd; best = s; moved = true; } }
    if (!moved) break;
  }
  return [deck, best];
}

let SRV = null, srvWait = null, srvLast = null;
function spawnSrv() {
  const py = process.env.PYTHON || require("./machine.js").python || "python";
  SRV = cp.spawn(py, [path.join(__dirname, "set_serve.py"), K17], {
    stdio: ["pipe", "pipe", "inherit"],
    env: Object.assign({}, process.env, { OMP_NUM_THREADS: "1", MKL_NUM_THREADS: "1", OPENBLAS_NUM_THREADS: "1" }),
  });
  readline.createInterface({ input: SRV.stdout }).on("line", (l) => { const w = srvWait; srvWait = null; w(JSON.parse(l)); });
}
function ensureSrv() {
  if (SRV) return;

  const port = Number(process.env.SET_SERVE_PORT || 0);
  if (!port) return spawnSrv();
  const sock = require("net").connect({ host: "127.0.0.1", port });
  let got = false;
  SRV = { stdin: sock };
  readline.createInterface({ input: sock }).on("line", (l) => { got = true; const w = srvWait; srvWait = null; w(JSON.parse(l)); }).on("error", () => {});
  sock.on("error", (e) => {
    if (got) throw e;
    process.stderr.write(`常駐の相性AIにつながらないので自分で起動します: ${e.message}\n`);
    spawnSrv(); if (srvWait && srvLast) SRV.stdin.write(srvLast);
  });
}
function setScores(scenes) {
  ensureSrv();
  const a = new Int16Array(scenes.length * 650); let o = 0;
  for (const s of scenes) s.decks.forEach((d, p) => { for (const c of d) { a.set((s.mine && p === s.me && s.mine(c)) || featOfC(c), o); o += 13; } });
  return new Promise((res) => { srvWait = res; srvLast = JSON.stringify({ n: scenes.length, x: Buffer.from(a.buffer).toString("base64"), me: scenes.map((s) => s.me), ctx: CTX }) + "\n"; SRV.stdin.write(srvLast); });
}

const specOf = (c, uid) => ({ ...G.realSpec(G.BY.get(META.chars[c].id)), id: uid, ...(THEME.has(META.chars[c].id) ? { theme: true } : {}) });
function jobOf(seed, decks) {
  let uid = 1; const teams = {};
  ["A", "B"].forEach((side, t) => { teams[side] = { players: decks.slice(t * 5, t * 5 + 5).map((d, i) => ({ id: `${side}${i + 1}`, name: `${side}${i + 1}`, level: "難関大学", self_mode: true, cpu: false, deck: d.map((c) => specOf(c, uid++)) })) }; });
  return { setup: { rules: { seed, max_turns: 40, damage_rand: [0.9, 1.1], damage_rounding: "none" }, teams }, level: 2 };
}

async function runSims(jobs) {
  const BSIZE = Math.min(64, Math.max(8, jobs.length));
  const rs = cp.spawn(...require("./machine.js").op(process.env.RSIM_THREADS || String(require("./machine.js").simThreads), BSIZE), { stdio: ["pipe", "pipe", "inherit"] });
  const got = [];
  let doneRes;
  const doneP = new Promise((res) => { doneRes = res; });
  readline.createInterface({ input: rs.stdout }).on("line", (l) => { got.push(JSON.parse(l)); if (got.length >= jobs.length) doneRes(); });
  for (const j of jobs) if (!rs.stdin.write(JSON.stringify(j) + "\n")) await once(rs.stdin, "drain");
  rs.stdin.end();
  await doneP;
  await once(rs, "close");
  return got;
}


const sortedKey = (d) => [...d].sort((a, b) => a - b).join(",");
const swap = (g, seat, d) => g.d.map((x, s) => (s === seat ? d : x));
const ptOf = (r, seat) => (seat < 5 ? r.pA : -r.pA);
const T0 = Date.now(), el = () => ((Date.now() - T0) / 1000).toFixed(0);
let nSim = 0, simSec = 0;
async function sims(jobs) { if (!jobs.length) return []; const t = Date.now(); const r = await runSims(jobs); nSim += jobs.length; simSec += (Date.now() - t) / 1000; return r; }


async function prepare(calGames) {
  const rnd = V0.mulberry(20261128);
  const allItems = [];
  for (let i = 0; i < calGames.length; i += Math.max(1, Math.floor(calGames.length / 200))) for (const d of calGames[i].d) allItems.push({ deck: d, n: 1 });
  const v0 = envVecs(envRaw(allItems)), L0 = linOf(v0.ALLY, v0.ENEMY);
  const calN = 600, calL = 4;
  const calLays = Array.from({ length: calL }, () => calGames[Math.floor(rnd() * calGames.length)]);
  const th = []; for (let c = 0; c < NC; c++) if (THEME.has(META.chars[c].id) && ok[c] && COST[c] <= cap) th.push(c);
  const calDs = [], seen = new Set(), addC = (d) => { if (!d) return; const k = keyOf(d); if (!seen.has(k)) { seen.add(k); calDs.push(d); } };
  for (let t = 0; t < calN * 0.2; t++) { const d0 = randomDeck(rnd); if (d0) addC(improve(d0, L0)[0]); }
  for (let t = 0; calDs.length < calN * 0.65 && t < calN * 3; t++) addC(randomDeck(rnd));
  for (let t = 0; calDs.length < calN && t < calN * 5; t++) {
    const d = randomDeck(rnd); if (!d) continue;
    if (th.length) for (let s = 0; s < 5; s++) if (rnd() < 0.4) { const c = th[Math.floor(rnd() * th.length)]; if (!d.includes(c) && totalCost(d) - COST[d[s]] + COST[c] <= cap && !(LEG[c] && d.some((x, i) => i !== s && LEG[x]))) d[s] = c; }
    addC(d);
  }
  const calS = await setScores(calDs.flatMap((d) => calLays.map((g) => ({ decks: swap(g, 0, d), me: 0 }))));
  const cy = calDs.map((_, i) => { let s = 0; for (let l = 0; l < calL; l++) s += calS[i * calL + l]; return s / calL; });
  const cx = calDs.map((d) => score(d, L0));
  const ch = [...new Set(calDs.flat())], ci = new Map(ch.map((c, i) => [c, i])), rn = ch.length + 2;
  const A = Array.from({ length: rn }, () => new Float64Array(rn + 1));
  calDs.forEach((d, i) => { const f2 = [[0, cx[i]], [1, 1], ...d.map((c) => [2 + ci.get(c), 1])]; for (const [p, vp] of f2) { for (const [q, vq] of f2) A[p][q] += vp * vq; A[p][rn] += vp * cy[i]; } });
  for (let p = 2; p < rn; p++) A[p][p] += 3;
  for (let p = 0; p < rn; p++) { let mx = p; for (let r = p + 1; r < rn; r++) if (Math.abs(A[r][p]) > Math.abs(A[mx][p])) mx = r; [A[p], A[mx]] = [A[mx], A[p]]; const pv = A[p][p] || 1e-12; for (let r = 0; r < rn; r++) { if (r === p) continue; const f = A[r][p] / pv; if (f) for (let q = p; q <= rn; q++) A[r][q] -= f * A[p][q]; } }
  const sol = A.map((r, p) => r[rn] / (r[p] || 1e-12)), aSlope = Math.max(0.05, sol[0]), ub = new Float64Array(NC);
  ch.forEach((c, i) => { ub[c] = sol[2 + i] / aSlope; });
  for (let c = 0; c < NC; c++) for (let s = 0; s < 5; s++) L0[c * 5 + s] += ub[c];

  const poolMap = new Map();
  const addP = (d) => { const k = sortedKey(d); if (!poolMap.has(k)) poolMap.set(k, { d: d.slice(), s: score(d, L0) }); };
  for (let t = 0; t < 30; t++) { const d0 = randomDeck(rnd); if (d0) addP(improve(d0, L0)[0]); }
  for (let i = 0; i < calGames.length; i += Math.max(1, Math.floor(calGames.length / 80))) for (const d of calGames[i].d) if (totalCost(d) <= cap) addP(d);
  const allC = []; for (let c = 0; c < NC; c++) if (ok[c] && COST[c] <= cap) allC.push(c);
  const done = new Set(), Dr = [new Float64Array(K), new Float64Array(K)];
  for (let grow = true; grow && poolMap.size < POOL_MAX;) {
    grow = false;
    for (const [k, x] of [...poolMap].sort((a, b) => b[1].s - a[1].s)) {
      if (done.has(k) || x.s < 0) continue; done.add(k); grow = true;
      const d = x.d, cs = totalCost(d), lg = d.reduce((a, c) => a + LEG[c], 0), nb = [];
      for (let q = 0; q < 5; q++) {
        Dr[0].fill(0); Dr[1].fill(0);
        for (let j = 0; j < 5; j++) if (j !== q) for (let l = 0; l < 2; l++) { const o = base(d[j], j, l) + OFF.d; for (let u = 0; u < K; u++) Dr[l][u] += VV[o + u]; }
        const dq = d[q], room = cap - cs + COST[dq], legOk = lg - LEG[dq];
        let oldDot = 0;
        for (let l = 0; l < 2; l++) { const o = base(dq, q, l) + OFF.d; let t = 0; for (let u = 0; u < K; u++) t += VV[o + u] * Dr[l][u]; oldDot += W[l] * t; }
        const baseS = x.s - L0[dq * 5 + q] - oldDot;
        for (const c of allC) {
          if (COST[c] > room || legOk + LEG[c] > 1) continue;
          if (d[0] === c || d[1] === c || d[2] === c || d[3] === c || d[4] === c) continue;
          let dot = 0;
          for (let l = 0; l < 2; l++) { const o = base(c, q, l) + OFF.d; let t = 0; for (let u = 0; u < K; u++) t += VV[o + u] * Dr[l][u]; dot += W[l] * t; }
          const s = baseS + L0[c * 5 + q] + dot;
          if (s >= 0) nb.push([q, c, s]);
        }
      }
      for (const [q, c] of nb.sort((a, b) => b[2] - a[2]).slice(0, 120)) { const nd = d.slice(); nd[q] = c; addP(nd); }
      if (poolMap.size >= POOL_MAX) break;
    }
  }
  for (let t = 0; t < RND_DECKS; t++) { const d = randomDeck(rnd); if (d) addP(d); }
  return { ub, pool: [...poolMap.values()].map((x) => ({ d: x.d, pair: pairOf(x.d) })) };
}


function ownedCands(P, L, own, rnd, nTop = TOP2) {
  const m = new Map();
  const add = (d) => { const k = sortedKey(d); if (!m.has(k)) m.set(k, [score(d, L), d.slice()]); };
  for (const x of P.pool) if (x.d.every((c) => own[c])) add(x.d);
  const keep = ok.slice();
  for (let c = 0; c < NC; c++) ok[c] = keep[c] && own[c] ? 1 : 0;
  for (let t = 0; t < 60; t++) { const d0 = randomDeck(rnd); if (d0) add(improve(d0, L)[0]); }
  const chars = []; for (let c = 0; c < NC; c++) if (ok[c] && COST[c] <= cap) chars.push(c);
  for (const [, d] of [...m.values()].sort((a, b) => b[0] - a[0]).slice(0, 8)) {
    const cs = totalCost(d), lg = d.reduce((a, c) => a + LEG[c], 0);
    for (let q = 0; q < 5; q++) for (const c of chars) {
      if (d.includes(c) || cs - COST[d[q]] + COST[c] > cap || lg - LEG[d[q]] + LEG[c] > 1) continue;
      const nd = d.slice(); nd[q] = c; add(nd);
    }
  }
  ok.set(keep);
  return [...m.values()].sort((a, b) => b[0] - a[0]).slice(0, nTop).map((x) => x[1]);
}


async function propose(tasks, P, seedBase, o = {}) {
  const hN = o.h || 5, nl = o.nl || NL, wOf = (t) => (o.half ? Math.pow(2, t / o.half) : t + 1);
  const scenes = [];
  for (const q of tasks) {
    const items = [];
    q.ms.slice(-hN).forEach((m, t) => { m.g.d.forEach((deck, s) => { if (s !== m.seat) items.push({ deck, n: wOf(t) }); }); });
    const v = envVecs(envRaw(items)), L = linOf(v.ALLY, v.ENEMY);
    for (let c = 0; c < NC; c++) for (let s = 0; s < 5; s++) L[c * 5 + s] += P.ub[c];
    q.cands = ownedCands(P, L, q.own, V0.mulberry(seedBase + q.id));
    if (!q.cands.length) throw new Error(`持ちキャラで組めるデッキがない(時点 ${q.id})`);
    q.lays = q.ms.slice(-nl);
    for (const d of q.cands) for (const m of q.lays) scenes.push({ decks: swap(m.g, m.seat, d), me: m.seat, mine: o.myFeat });
  }
  const S = await setScores(scenes);
  let oi = 0;
  for (const q of tasks) {
    q.ranked = q.cands.map((d) => { let s = 0, w = 0; const per = []; for (let l = 0; l < q.lays.length; l++) { per.push(S[oi]); s += wOf(l) * S[oi++]; w += wOf(l); } return { d, ai: s / w, per }; }).sort((a, b) => b.ai - a.ai);
    q.m2 = q.ranked[0].d;
  }
  if (o.m2only) return;
  const duel = async (field, n, reps, base0, key) => {
    const jobs = [];
    for (const q of tasks) {
      const ms = q.ms.slice(-n);
      for (const c of q[field]) ms.forEach((m, h) => { for (let r = 0; r < reps; r++) jobs.push(jobOf(base0 + q.id * 1000 + h * 50 + r, swap(m.g, m.seat, c.d))); });
    }
    const res = await sims(jobs); let k = 0;
    for (const q of tasks) {
      const ms = q.ms.slice(-n);
      for (const c of q[field]) { let s = 0; for (const m of ms) for (let r = 0; r < reps; r++) s += ptOf(res[k++], m.seat); c[key] = s / (ms.length * reps); }
    }
  };
  await duel("ranked", 5, SEL5, seedBase, "p5");
  for (const q of tasks) { q.top = q.ranked.slice().sort((a, b) => b.p5 - a.p5 || b.ai - a.ai).slice(0, TOP3); q.m3 = q.top[0].d; }
  await duel("top", PAST, SEL10, seedBase + 100000000, "p10");
  for (const q of tasks) q.m4 = q.top.slice().sort((a, b) => b.p10 - a.p10 || b.p5 - a.p5 || b.ai - a.ai)[0].d;
}


function loadProbes(n) {
  const f = fs.existsSync(srcArg) ? srcArg : path.join(CMP, "env", srcArg, "track.jsonl");
  const OWNED = new Map(fs.readFileSync(path.join(path.dirname(f), "own.jsonl"), "utf8").trim().split("\n").map((l) => { const j = JSON.parse(l), u = new Uint8Array(NC); for (const id of j.own) u[IDX.get(id)] = 1; return [j.s, u]; }));
  const games = fs.readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => { const j = JSON.parse(l); return { p: j.p, s: j.s, d:j.d.map((d) => d.map((id) => IDX.get(id))) }; });
  if (games.some((g) => g.d.some((d) => d.some((c) => c == null)))) throw new Error("相性AIの形にないキャラがいる");
  const calEnd = games.length >= 2 * SETM ? SETM : Math.floor(games.length / 4);
  const seq = new Map();
  for (let i = calEnd; i < games.length; i++) games[i].p.forEach((p, seat) => { const k = games[i].s[seat]; if (!seq.has(k)) seq.set(k, []); seq.get(k).push({ i, g: games[i], seat }); });
  const all = [];
  for (const s of seq.values()) for (let t = PAST; t + FUT <= s.length; t++) all.push([s, t]);
  const rnd = V0.mulberry(777);
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  const taken = new Map(), picked = [];
  for (const [s, t] of all) { if (picked.length >= n) break; const u = taken.get(s) || []; if (u.some((x) => Math.abs(x - t) < FUT)) continue; u.push(t); taken.set(s, u); picked.push([s, t]); }
  const probes = picked.map(([s, t], id) => ({ id, past: s.slice(t - PAST, t), fut: s.slice(t, t + FUT), own: OWNED.get(s[t].g.s[s[t].seat]) }));
  if (!probes.length) throw new Error("試せる時点がない(試合数不足)");
  return { games, calEnd, seq, probes };
}
module.exports = { loadProbes, prepare, propose, ownedCands, sims, jobOf, swap, ptOf, sortedKey, randomDeck, improve, setScores, warmup: ensureSrv, linOf, envVecs, envRaw, score, totalCost, el, ok, cap, COST, LEG, NC, META, IDX, V0, close: () => { if (SRV) SRV.stdin.end(); }, count: () => nSim };

(async () => {
  if (require.main !== module) return;
  const { games, seq, probes, calEnd } = loadProbes(PROBES);
  const P = await prepare(games.slice(0, calEnd));
  console.log(`[env_deck_bench] ${srcArg} ${dayInfo.sh} cap=${cap} | 試合 ${games.length}・人 ${seq.size}・時点 ${probes.length} | pool ${P.pool.length} | 準備 ${el()}秒`);

  const METHODS = ["orig", "pop", "m2", "m3", "m4", ...(UB ? ["ub"] : [])];
  const raw = [];
  for (let c0 = 0; c0 < probes.length; c0 += CHUNK) {
    const chunk = probes.slice(c0, c0 + CHUNK);
    const A = chunk.map((q) => ({ id: q.id, ms: q.past, own: q.own }));
    await propose(A, P, 100000000);
    let B = null;
    if (UB) { B = chunk.map((q) => ({ id: q.id, ms: q.fut, own: q.own }));await propose(B, P, 400000000); }
    const jobs = [], meta = [];
    chunk.forEach((q, ci) => {
      const cnt = new Map();
      for (let i = Math.max(0, q.fut[0].i - 100); i < q.fut[0].i; i++) for (const d of games[i].d) { const k = sortedKey(d); const x = cnt.get(k) || { d, n: 0 }; x.n++; cnt.set(k, x); }
      const pop = [...cnt.values()].sort((a, b) => b.n - a.n)[0].d;
      const rec = { id: q.id, pick: { pop, m2: A[ci].m2, m3: A[ci].m3, m4: A[ci].m4, ...(UB ? { ub: B[ci].m4 } : {}) }, pts: {} };
      raw.push(rec);
      for (const m of METHODS) {
        rec.pts[m] = q.fut.map(() => []);
        q.fut.forEach((x, h) => {
          const d = m === "orig" ? x.g.d[x.seat] : rec.pick[m];
          for (let r = 0; r < EVS; r++) { jobs.push(jobOf(900000000 + q.id * 1000 + h * 50 + r, swap(x.g, x.seat, d))); meta.push([rec, m, h, x.seat]); }
        });
      }
    });
    const res = await sims(jobs);
    res.forEach((r, i) => { const [rec, m, h, seat] = meta[i]; rec.pts[m][h].push(ptOf(r, seat)); });
    console.log(`  時点 ${raw.length}/${probes.length}・対戦 ${nSim}(${(nSim / Math.max(1, simSec)).toFixed(0)}試合/秒)・${el()}秒`);
  }

  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const paired = (a) => { const m = mean(a), se = Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1) / a.length); return { diff: m, se, z: se ? m / se : 0 }; };
  const summary = [];
  for (const N of [5, 10]) {
    console.log(`\n先の ${N} 試合 | 平均ランク点 | 勝率 | 合計プラス | 元との差 ±SE (z) | 一番多いデッキとの差 (z)`);
    const per = (m) => raw.map((r) => mean(r.pts[m].slice(0, N).flat()));
    for (const m of METHODS) {
      const flat = raw.flatMap((r) => r.pts[m].slice(0, N).flat());
      const plus = raw.flatMap((r) => Array.from({ length: EVS }, (_, k) => (r.pts[m].slice(0, N).reduce((s, h) => s + h[k], 0) > 0 ? 1 : 0)));
      const x = per(m), po = per("orig"), pp = per("pop"), vo = paired(x.map((v, i) => v - po[i])), vp = paired(x.map((v, i) => v - pp[i]));
      const row = { n: N, method: m, mean: mean(flat), win: flat.filter((v) => v > 0).length / flat.length, plus: mean(plus), vsOrig: vo, vsPop: vp };
      summary.push(row);
      console.log(`${m.padEnd(5)} | ${row.mean.toFixed(3)} | ${(row.win * 100).toFixed(1)}% | ${(row.plus * 100).toFixed(1)}% | ${vo.diff.toFixed(3)} ±${vo.se.toFixed(3)} (${vo.z.toFixed(1)}) | ${vp.diff.toFixed(3)} (${vp.z.toFixed(1)})`);
    }
    if (UB && N === FUT) { const u = per("ub"), a = per("m4"), g = paired(u.map((v, i) => v - a[i])); summary.push({ n: N, method: "ub-m4", ...g }); console.log(`伸びしろ(B − A) ${g.diff.toFixed(3)} ±${g.se.toFixed(3)}`); }
  }
  console.log(`\n対戦 ${nSim}・${(nSim / Math.max(1, simSec)).toFixed(0)}試合/秒・全体 ${el()}秒`);
  if (outJson) fs.writeFileSync(outJson, JSON.stringify({ src: srcArg, day: dayS, k17: K17, probes: probes.length, sel: [SEL5, SEL10], evalSeeds: EVS, summary, raw: raw.map((r) => ({ id: r.id, pts: r.pts, pick: Object.fromEntries(Object.entries(r.pick).map(([k, d]) => [k, d.map((c) => META.chars[c].id)])) })) }));
  if (SRV) SRV.stdin.end();
})().catch((e) => { console.error(e); process.exit(1); });
