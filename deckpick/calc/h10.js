"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const T0 = Date.now(), sec = () => (Date.now() - T0) / 1000;
let LIMIT = Number(process.env.H10_LIMIT || 300);
const PAIR_SEC = Number(process.env.H10_PAIR_SEC || 60), PRE = Number(process.env.H10_PRE || 1000), NSHOW = Number(process.env.H10_NSHOW || 24), EQ = process.env.H10_EQ === "1", NOCACHE = process.env.H10_NOCACHE === "1", BATCH = 1024, EMIT_SEC = 3;
let WAVE = process.env.H10_WAVE !== "0" && !NOCACHE;
const WAVE_SEC = Number(process.env.H10_WAVE_SEC || 20), WAVE_TOP = 40;
process.stdout.on("error", () => process.exit(1));
if (!process.env.PYTHON) {
  const portPy = path.join(__dirname, "..", "..", "tools", "out", "python", "python.exe");
  process.env.PYTHON = fs.existsSync(portPy) ? portPy : "python";
}
if (!process.env.SET_WORKERS) process.env.SET_WORKERS = String(Math.max(1, Math.min(Number(process.env.SET_THREADS || 8), require("os").cpus().length - 2)));
process.env.SET_THREADS = "1";
const q = JSON.parse(fs.readFileSync(0, "utf8"));
if (q.wave === false) WAVE = false;
const CAP = Number(q.cap || 0);
let rate = 0;
const capBatch = (end) => (CAP > 0 && rate > 0 ? Math.max(64, Math.min(BATCH, Math.floor((end - sec()) * rate))) : BATCH);
const timedScores = async (jobs) => { const t = sec(), S = await B.setScores(jobs), dt = sec() - t; if (dt > 0.05) rate = jobs.length / dt; return S; };
process.argv = [process.argv[0], __filename, "-", `${q.ev},${q.day}`];
const B = require("../../tools/env_deck_bench.js");
if (B.warmup) B.warmup();
const { META, IDX, COST, LEG, NC, ok, cap } = B;
const allowSet = Array.isArray(q.allow) ? q.allow.map((ids) => new Set(ids.filter((id) => IDX.has(id)).map((id) => IDX.get(id)))) : null;
const slotOk = (d) => !allowSet || d.every((c, k) => allowSet[k].has(c));
const OUT = path.join(__dirname, "..", "..", "tools", "out", "deck_finder"), PREP = path.join(OUT, "h10_prep_pub.json");
const SDIR = path.join(OUT, "h10_scores");
function scoreStore(lays) {
  if (NOCACHE) return { get: () => lays.map(() => null), add: () => {}, save: () => {}, hits: () => 0 };
  const st = JSON.parse(fs.readFileSync(path.join(OUT, "store.json"), "utf8")), ev = st.events[q.ev];
  const files = [process.env.K17 || path.join(__dirname, "..", "..", "本番", "相性AI", "model.pt"), path.join(__dirname, "..", "..", "tools", "env_deck_bench.js"), __filename, ...(process.env.DF_ROSTER_JSON ? [process.env.DF_ROSTER_JSON] : [])]
    .map((f) => { const s = fs.statSync(f); return [s.size, s.mtimeMs]; });
  try { fs.mkdirSync(SDIR, { recursive: true }); const old = Date.now() - 7 * 864e5;
    for (const f of fs.readdirSync(SDIR)) { const fp = path.join(SDIR, f); if (fs.statSync(fp).mtimeMs < old) fs.unlinkSync(fp); } } catch (e) {}
  const keys = lays.map((L) => crypto.createHash("sha1").update(JSON.stringify([L.g.d.map((d) => d.map((c) => META.chars[c].id)), L.seat, q.x || {}, ev.theme, files])).digest("hex"));
  const maps = keys.map((k) => { try { return new Map(Object.entries(JSON.parse(fs.readFileSync(path.join(SDIR, k + ".json"), "utf8")))); } catch (e) { return new Map(); } });
  const dirty = keys.map(() => false), idk = (d) => d.map((c) => META.chars[c].id).join(",");
  let nHit = 0;
  return {
    get: (d) => { const k = idk(d); return maps.map((m) => { const v = m.get(k); if (v !== undefined) nHit++; return v === undefined ? null : v; }); },
    add: (d, l, v) => { maps[l].set(idk(d), v); dirty[l] = true; },
    save: () => { keys.forEach((k, l) => { if (!dirty[l]) return; dirty[l] = false; const fp = path.join(SDIR, k + ".json");
      try { fs.writeFileSync(fp + ".tmp", JSON.stringify(Object.fromEntries(maps[l]))); fs.renameSync(fp + ".tmp", fp); } catch (e) {} }); },
    hits: () => nHit,
  };
}
const prepN = (n) => { if (n < 8) return n; let k = 8; while (k * 2 <= n) k *= 2; return k; };
async function prepared(all) {
  if (NOCACHE) return B.prepare(all);
  const games = all.slice(0, prepN(all.length));
  const st = JSON.parse(fs.readFileSync(path.join(OUT, "store.json"), "utf8")), ev = st.events[q.ev], day = ev.days[q.day];
  const files = [process.env.K17 || path.join(__dirname, "..", "..", "本番", "相性AI", "model.pt"), path.join(__dirname, "..", "..", "tools", "env_deck_bench.js"), ...(process.env.DF_ROSTER_JSON ? [process.env.DF_ROSTER_JSON] : [])]
    .map((f) => { const s = fs.statSync(f); return [s.size, s.mtimeMs]; });
  const key = crypto.createHash("sha1").update(JSON.stringify([games.map((g) => g.d), day.sh, day.cap, ev.theme, files])).digest("hex");
  try { const j = JSON.parse(fs.readFileSync(PREP, "utf8")); if (j.key === key) return { ub: Float64Array.from(j.ub), pool: j.pool, cached: true }; } catch (e) {}
  const P = await B.prepare(games);
  try { fs.writeFileSync(PREP + ".tmp", JSON.stringify({ key, ub: [...P.ub], pool: P.pool })); fs.renameSync(PREP + ".tmp", PREP); } catch (e) {}
  return P;
}
(async () => {
  const valid = (d) => d.length === 5 && d.every((c) => ok[c]) && B.totalCost(d) <= cap && d.reduce((a, c) => a + LEG[c], 0) <= 1 && new Set(d).size === 5 && slotOk(d);
  const games = q.matches.map((m, i) => ({ i, seat: m.seat, d: m.d.map((d) => d.map((id) => IDX.get(id))) })).filter((g) => g.d.every((d) => d.every((c) => c != null)));
  if (!games.length) throw new Error("使える試合がありません");
  const own = new Uint8Array(NC);
  for (const id of q.own) if (IDX.has(id)) own[IDX.get(id)] = 1;
  if (allowSet) for (let k = 0; k < 5; k++) if (![...allowSet[k]].some((c) => ok[c] && own[c] && COST[c] <= cap)) throw new Error(`${k + 1}番目の枠の絞り込みに合うキャラがありません(条件を広げてください)`);
  const ownP = allowSet ? Uint8Array.from(own, (v, c) => (v && allowSet.some((s) => s.has(c)) ? 1 : 0)) : own;
  const P = await prepared(games);
  P.pool = P.pool.filter((x) => valid(x.d));
  const mine = q.x ? (c) => q.x[META.chars[c].id] : undefined;
  const ms = games.map((g) => ({ g, seat: g.seat })), task = { id: 0, ms, own: ownP };
  const NL = Math.min(games.length, Math.max(1, Number(q.games) || 8)), HN = Math.max(10, NL);
  try { await B.propose([task], P, 100000000, { h: HN, nl: NL, m2only: true, myFeat: mine, ...(EQ ? { half: 1e12 } : {}) }); }
  catch (e) { if (!allowSet) throw e; task.lays = ms.slice(-NL); task.cands = []; task.ranked = []; }
  const lays = task.lays, nl = lays.length, ALL = lays.map((_, l) => l), SS = scoreStore(lays);
  const cache = new Map(), full = new Map();
  let nScene = 0, nExp = 0, nStart = 1, lastEmit = 0, wave = null;
  const ALLA = () => ms.map((_, l) => l);
  let limT = 0;
  const liveLimit = () => {
    if (q.limit == null || q.scenes || Date.now() - limT < 2000) return; limT = Date.now();
    try { const o = JSON.parse(fs.readFileSync(path.join(OUT, "store.json"), "utf8")).opts, v = Number(o.h10sec_pub || 10); if (v > 0) LIMIT = Math.min(600, Math.max(5, v)); } catch (e) {}
  };
  const STOPF = process.env.H10_STOP_FILE || "", waveRes = () => {
    if (!WAVE || ms.length < 10) return 0;
    const most = Math.min(WAVE_SEC, (CAP > 0 ? Math.min(CAP, LIMIT) : LIMIT) * 0.4);
    return rate > 0 ? Math.min(most, 0.3 + (WAVE_TOP * Math.max(0, ms.length - nl) * 1.2) / rate) : most;
  };
  let stopAsked = false;
  const stopped = () => stopAsked || (STOPF !== "" && fs.existsSync(STOPF) && (stopAsked = true));
  const SCENES = Number(q.scenes || process.env.H10_SCENES || 0), SNAP = (q.snap || []).map(Number), snaps = {};
  const over = () => { liveLimit(); for (const th of SNAP) if (!snaps[th] && nScene >= th) snaps[th] = top(8).map((x) => x.d.map((c) => META.chars[c].id)); return stopped() || sec() >= LIMIT - waveRes() || (SCENES > 0 && nScene >= SCENES) || (CAP > 0 && sec() >= CAP - waveRes()); };
  const top = (n = NSHOW) => {
    const seen = new Set(), out = [];
    for (const x of [...full.values()].sort((a, b) => b.ai - a.ai)) { const k = B.sortedKey(x.d); if (seen.has(k)) continue; seen.add(k); out.push(x); if (out.length >= n) break; }
    return out;
  };
  const usage = () => {
    const t = top(100), m = new Map();
    for (const x of t) for (const c of x.d) { const id = META.chars[c].id; m.set(id, (m.get(id) || 0) + 1); }
    return { n: t.length, c: [...m.entries()].sort((a, b) => b[1] - a[1]) };
  };
  const perOf = (d) => { const v = cache.get(d.join(",")); return v && v.every((x) => x !== null) ? v : null; };
  const emit = (done) => {
    lastEmit = sec(); SS.save();
    process.stdout.write(JSON.stringify({ res: top().map((x) => ({ ids: x.d.map((c) => META.chars[c].id), score: x.ai, per: perOf(x.d) })), per_i: lays.map((L) => L.g.i), eq: EQ, games: NL, sec: sec(), n_full: full.size, n_scene: nScene + task.cands.length * nl, n_exp: nExp, n_start: nStart, done, limit: LIMIT, two: sec() >= PAIR_SEC, n_pool: P.pool.length, n_games: games.length, cached: !!P.cached, n_reuse: SS.hits(), use: usage(), wave, snaps, scenes: SCENES }) + "\n");
  };
  async function evalOn(decks, ls) {
    const need = [];
    for (const d of decks) { const k = d.join(","); let v = cache.get(k); if (!v) cache.set(k, (v = SS.get(d))); for (const l of ls) if (v[l] === null) need.push([d, v, l]); }
    for (let s = 0; s < need.length; ) {
      if (over()) return false;
      const part = need.slice(s, s + capBatch(CAP - waveRes())); s += part.length;
      const S = await timedScores(part.map(([d, , l]) => ({ decks: B.swap(lays[l].g, lays[l].seat, d), me: lays[l].seat, mine })));
      part.forEach(([d, v, l], i) => { v[l] = S[i]; SS.add(d, l, S[i]); });
      nScene += part.length;
      if (sec() - lastEmit >= EMIT_SEC) emit(false);
    }
    return true;
  }
  const meanOn = (d, ls) => { const v = cache.get(d.join(",")); let s = 0, w = 0; for (const l of ls) { const u = EQ ? 1 : l + 1; s += u * v[l]; w += u; } return s / w; };
  async function evalFull(decks) {
    const rest = decks.filter((d) => !full.has(d.join(",")));
    if (!(await evalOn(rest, ALL))) return false;
    for (const d of rest) full.set(d.join(","), { d, ai: meanOn(d, ALL) });
    return true;
  }
  for (const x of task.ranked) if (valid(x.d)) { full.set(x.d.join(","), { d: x.d, ai: x.ai }); const k = x.d.join(","); if (x.per && !cache.has(k)) { cache.set(k, x.per.slice()); x.per.forEach((v, l) => SS.add(x.d, l, v)); } }
  emit(false);
  if (process.env.H10_CHECK) {
    await evalOn(task.ranked.map((x) => x.d), ALL);
    process.stderr.write(`check: m2 の点との差の最大 ${Math.max(...task.ranked.map((x) => Math.abs(meanOn(x.d, ALL) - x.ai)))}\n`);
  }
  const chars = []; for (let c = 0; c < NC; c++) if (ok[c] && own[c] && COST[c] <= cap) chars.push(c);
  const items = [];
  ms.slice(-HN).forEach((m, t) => { m.g.d.forEach((deck, s) => { if (s !== m.seat) items.push({ deck, n: t + 1 }); }); });
  const v = B.envVecs(B.envRaw(items)), L = B.linOf(v.ALLY, v.ENEMY);
  for (let c = 0; c < NC; c++) for (let s = 0; s < 5; s++) L[c * 5 + s] += P.ub[c];
  let starts = [];
  try { starts = B.ownedCands(P, L, ownP, B.V0.mulberry(20261130), 5000).filter(valid); } catch (e) { if (!allowSet) throw e; }
  if (allowSet) {
    const rnd = B.V0.mulberry(20261201), arr = allowSet.map((s) => [...s].filter((c) => ok[c] && own[c] && COST[c] <= cap)), seen = new Set(), gen = [];
    for (let t = 0; t < 6000 && gen.length < 300; t++) {
      const d = []; for (let k = 0; k < 5; k++) { const cs = arr[k].filter((c) => !d.includes(c)); if (!cs.length) break; d.push(cs[Math.floor(rnd() * cs.length)]); }
      const key = d.join(","); if (d.length === 5 && valid(d) && !seen.has(key)) { seen.add(key); gen.push(d); }
    }
    starts = gen.sort((a, b) => B.score(b, L) - B.score(a, L)).concat(starts);
  }
  const neighbors = (d) => {
    const out = [], cs = B.totalCost(d), lg = d.reduce((a, c) => a + LEG[c], 0);
    for (let k = 0; k < 5; k++) for (const c of chars) {
      if (allowSet && !allowSet[k].has(c)) continue;
      if (d.includes(c) || cs - COST[d[k]] + COST[c] > cap || lg - LEG[d[k]] + LEG[c] > 1) continue;
      const nd = d.slice(); nd[k] = c; out.push(nd);
    }
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) { const nd = d.slice(); [nd[i], nd[j]] = [nd[j], nd[i]]; if (slotOk(nd)) out.push(nd); }
    return out;
  };
  const first = (list, n) => list.map((d) => [B.score(d, L), d]).sort((a, b) => b[0] - a[0]).slice(0, n).map((x) => x[1]);
  const PM = 30, NP = 1000;
  function pairNeighbors(d) {
    const base = B.score(d, L), top = [], cs = B.totalCost(d), lg = d.reduce((a, c) => a + LEG[c], 0);
    for (let k = 0; k < 5; k++) {
      const g = [];
      for (const c of chars) { if (d.includes(c) || (allowSet && !allowSet[k].has(c))) continue; const nd = d.slice(); nd[k] = c; g.push([B.score(nd, L) - base, c]); }
      top.push(g.sort((a, b) => b[0] - a[0]).slice(0, PM).map((x) => x[1]));
    }
    const out = [];
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) for (const a of top[i]) for (const b of top[j]) {
      if (a === b) continue;
      const nd = d.slice(); nd[i] = a; nd[j] = b;
      if (new Set(nd).size === 5 && B.totalCost(nd) <= cap && nd.reduce((x, c) => x + LEG[c], 0) <= 1 && slotOk(nd)) out.push(nd);
    }
    return first(out, NP);
  }
  const perms = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
  const expanded = new Set(), permDone = new Set(), optima = [];
  const isTwo = () => sec() >= PAIR_SEC, ek = (d) => (isTwo() ? "2:" : "1:") + d.join(",");
  const overlap = (a, b) => a.filter((c) => b.includes(c)).length;
  const far = (d, n) => optima.every((o) => overlap(d, o) <= n);
  const bestOf = (decks) => decks.map((d) => full.get(d.join(","))).filter(Boolean).reduce((a, b) => (!a || b.ai > a.ai ? b : a), null);
  let si = 0;
  async function restart() {
    if (nStart % 2) { const x = [...full.values()].sort((a, b) => b.ai - a.ai).find((x) => !expanded.has(ek(x.d)) && far(x.d, 3)); if (x) return x; }
    while (si < starts.length) {
      const d = starts[si++];
      if (expanded.has(ek(d)) || !far(d, 2)) continue;
      if (!(await evalFull([d]))) return null;
      return full.get(d.join(","));
    }
    return [...full.values()].sort((a, b) => b.ai - a.ai).find((x) => !expanded.has(ek(x.d))) || null;
  }
  let cur = [...full.values()].sort((a, b) => b.ai - a.ai)[0] || (await restart());
  let phaseTwo = false;
  while (cur && !over()) {
    if (!phaseTwo && isTwo()) { phaseTwo = true; optima.length = 0; cur = [...full.values()].sort((a, b) => b.ai - a.ai)[0]; }
    expanded.add(ek(cur.d)); nExp++;
    const heavy = ALL.slice().reverse().slice(0, 4), ls = [0, 1, 2].map((i) => heavy[(nExp + i) % heavy.length]).filter((l, i, a) => a.indexOf(l) === i);
    let nb = neighbors(cur.d);
    if (PRE) nb = first(nb, PRE);
    if (phaseTwo) { const m = new Map(nb.map((d) => [d.join(","), d])); for (const d of pairNeighbors(cur.d)) m.set(d.join(","), d); nb = [...m.values()]; }
    if (!(await evalOn(nb, [ls[0]]))) break;
    nb = nb.map((d) => [meanOn(d, [ls[0]]), d]).sort((a, b) => b[0] - a[0]).slice(0, 300).map((x) => x[1]);
    if (!(await evalOn(nb, ls))) break;
    nb = nb.map((d) => [meanOn(d, ls), d]).sort((a, b) => b[0] - a[0]).slice(0, 40).map((x) => x[1]);
    if (!(await evalFull(nb))) break;
    let next = bestOf(nb.filter((d) => !expanded.has(ek(d))));
    if (next && next.ai > cur.ai + 1e-9) { cur = next; continue; }
    const k = B.sortedKey(cur.d);
    if (!permDone.has(k)) {
      permDone.add(k);
      const pm = first(perms(cur.d).filter(slotOk), 30);
      if (!(await evalFull(pm))) break;
      next = bestOf(pm.filter((d) => !expanded.has(ek(d))));
      if (next && next.ai > cur.ai + 1e-9) { cur = next; continue; }
    }
    optima.push(cur.d);
    cur = await restart(); nStart++;
  }
  for (const th of SNAP) if (!snaps[th]) snaps[th] = top(8).map((x) => x.d.map((c) => META.chars[c].id));
  emit(false);
  if (WAVE) { try { wave = await waveSearch(); } catch (e) { wave = { why: String((e && e.message) || e) }; } }
  emit(true);
  async function waveSearch() {
    const n = ms.length;
    if (n < 10) return { why: "試合が10になるまでは波を探さない" };
    const t1 = sec(), SA = scoreStore(ms), ca = new Map(), lim = CAP > 0 ? Math.min(WAVE_SEC, CAP - t1) : WAVE_SEC;
    if (lim <= 0) return { why: `時間の上限 ${CAP} 秒に達したので波は次の計算で` };
    const evalA = async (decks, ls) => {
      const need = [];
      for (const d of decks) { const k = d.join(","); let v = ca.get(k); if (!v) ca.set(k, (v = SA.get(d))); for (const l of ls) if (v[l] === null) need.push([d, v, l]); }
      for (let s = 0; s < need.length; ) {
        if (sec() - t1 > lim) { SA.save(); throw new Error(`波の探しが ${Math.round(lim)} 秒を超えた(済んだ分は貯めた。次の計算で続きから)`); }
        const part = need.slice(s, s + capBatch(t1 + lim)); s += part.length;
        const S = await timedScores(part.map(([d, , l]) => ({ decks: B.swap(ms[l].g, ms[l].seat, d), me: ms[l].seat, mine })));
        part.forEach(([d, v, l], i) => { v[l] = S[i]; SA.add(d, l, S[i]); });
      }
      SA.save();
    };
    const cand = [...full.values()].sort((a, b) => b.ai - a.ai).slice(0, WAVE_TOP).map((x) => x.d);
    await evalA(cand, ALLA());
    let b = null, bv = -1e9; for (const d of cand) { const v = ca.get(d.join(",")).reduce((s, x) => s + x, 0) / n; if (v > bv) { bv = v; b = d; } }
    if (!b) return { why: "候補がない" };
    const best = b.map((c) => META.chars[c].id), score = +bv.toFixed(4);
    return { peak: "全部", rows: [{ w: "全部", best, best_score: score }], picks: [{ ids: best, w: "全部", score }], n_cand: cand.length, sec: +(sec() - t1).toFixed(1) };
  }
  B.close();
})().catch((e) => { B.close(); process.stderr.write(String((e && e.message) || e) + "\n"); process.exit(1); });
