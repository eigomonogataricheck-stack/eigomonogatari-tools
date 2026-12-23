"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const MIN_MATCHES = 8, CHUNK = 64, T0 = Date.now();
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const sha = (x) => crypto.createHash("sha1").update(JSON.stringify(x)).digest("hex");
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const LV = ["高校1年生", "高校2年生", "高校3年生", "難関大学"], LW = [0.15, 0.25, 0.3, 0.3], SELF_P = 0.7;
function pickLv(r) { let x = r(), c = 0; for (let i = 0; i < LV.length; i++) { c += LW[i]; if (x < c) return LV[i]; } return LV[LV.length - 1]; }
function applyCond(job, cond, seat, seed) {
  if (cond === "U") return job;
  const r = rng(seed * 7 + 13);
  ["A", "B"].forEach((side, t) => job.setup.teams[side].players.forEach((p, i) => {
    const lv = pickLv(r), sm = r() < SELF_P;
    if (cond === "M" && t * 5 + i === seat) { p.level = "難関大学"; p.self_mode = true; } else { p.level = lv; p.self_mode = sm; }
  }));
  return job;
}

const q = JSON.parse(fs.readFileSync(0, "utf8"));
const REPS = Math.max(1, Math.min(32, Number(q.reps) || 16));
const cond = q.cond || "N", limit = (q.limit == null ? 120 : q.limit) * 1000, hp = q.hp || {};
const reply = (o) => process.stdout.write(JSON.stringify({ pick: null, rows: [], ready: 0, total: 0, n_matches: 0, n_sims: 0, done: true, ...o, sec: +((Date.now() - T0) / 1000).toFixed(1) }) + "\n");
const cache = q.cache || (q.id && process.env.DAYAVG_DIR ? path.join(process.env.DAYAVG_DIR, `${sha(q.id).slice(0, 16)}.json`) : null);
if (!["U", "N", "M"].includes(cond)) { process.stderr.write(`条件が違います: ${cond}\n`); process.exit(1); }
process.argv = [process.argv[0], __filename, "-", `${q.ev},${q.day}`];
const B = require("../../tools/env_deck_bench.js");
const { META, IDX } = B;

(async () => {
  const known = (d) => d.length === 5 && d.every((id) => IDX.has(id)), hpOf = (ids) => ids.map((id) => hp[id] || 0);
  const games = q.matches.filter((m) => m.d.length === 10 && m.d.every((d, s) => s === m.seat || known(d))).map((m) => {
    const k = sha([m.d.map((d, s) => (s === m.seat ? 0 : d)), m.seat, cond, m.seed]).slice(0, 16);
    return { k, seat: m.seat, seed: m.seed != null ? m.seed : 1000000000 + (parseInt(k.slice(0, 7), 16) % 50000000) * 16, d: m.d.map((d, s) => (s === m.seat ? [] : d.map((id) => IDX.get(id)))) };
  });
  const minM = Math.max(1, Math.min(MIN_MATCHES, Number(q.min) || MIN_MATCHES));
  if (games.length < minM) return reply({ n_matches: games.length, why: `終わった試合が${minM}つになるまでは相性AIの1位を使う` });
  const seen = new Set(), list = [];
  const add = (ids, now) => { const k = sha([ids, hpOf(ids)]).slice(0, 16); if (!known(ids) || seen.has(k)) return; seen.add(k); list.push({ k, ids, now, c: ids.map((id) => IDX.get(id)) }); };
  let C = {}, P = [];
  const polPath = process.env.RSIM_OP_POLICY || path.join(__dirname, "../../tools/rsim_op/policy.json");
  const ver = sha([REPS, fs.readFileSync(polPath, "utf8"), fs.readFileSync(path.join(__dirname, "../../tools/rsim_op/Cargo.toml"), "utf8")]);
  if (cache && fs.existsSync(cache)) { try { const j = JSON.parse(fs.readFileSync(cache, "utf8")); P = j.pool || []; if (j.ver === ver) C = j.c; } catch (_) {   } }
  const own = q.own ? new Set(q.own) : null, allow = q.allow ? q.allow.map((a) => new Set(a)) : null;
  const usable = (d) => (!own || d.every((id) => own.has(id))) && (!allow || d.every((id, i) => allow[i].has(id)));
  (q.decks || []).forEach((d) => add(d, true)); (q.nopool ? [] : [...(q.pool || []), ...P]).filter(usable).forEach((d) => add(d, false));
  if (!list.length) return reply({ n_matches: games.length, why: "候補がありません" });
  const pool = [...new Map([...P, ...(q.pool || []), ...(q.decks || [])].map((d) => [d.join(), d])).values()];
  const save = () => {
    if (!cache) return;
    try { fs.mkdirSync(path.dirname(cache), { recursive: true }); fs.writeFileSync(cache + ".tmp", JSON.stringify({ ver, pool, c: C })); fs.renameSync(cache + ".tmp", cache); } catch (e) { process.stderr.write(`貯められませんでした: ${e.message}\n`); }
  };
  const key = (g, x) => `${g.k}:${x.k}`, got = (x) => games.map((g) => C[key(g, x)]).filter((v) => v != null);
  const prior = new Map(list.map((x) => { const v = got(x); return [x, v.length ? mean(v) : -9]; }));
  const order = [...list].sort((a, b) => b.now - a.now || (a.now ? 0 : prior.get(b) - prior.get(a)));
  const todo = order.flatMap((x) => games.filter((g) => C[key(g, x)] == null).map((g) => [g, x]));
  const step = CHUNK / REPS; let n = 0;
  const seOf = (v) => (v.length > 1 ? +Math.sqrt(v.reduce((s, y) => s + (y - mean(v)) ** 2, 0) / (v.length - 1) / v.length).toFixed(4) : null);
  const out = (done) => {
    const rows = list.map((x) => [x, got(x)]).filter(([, v]) => v.length === games.length).map(([x, v]) => ({ ids: x.ids, mean: +mean(v).toFixed(4), se: seOf(v), now: x.now, v })).sort((a, b) => b.mean - a.mean);

    const top = rows.length ? rows[0].v : null;
    rows.forEach((r, i) => { if (i > 0) { const d = r.v.map((y, g) => y - top[g]); r.diff = +mean(d).toFixed(4); r.dse = seOf(d); } });
    rows.forEach((r) => delete r.v);
    reply({ pick: rows.length ? rows[0].ids : null, mean: rows.length ? rows[0].mean : null, se: rows.length ? rows[0].se : null, reps: REPS, rows: q.all ? rows : rows.filter((x, i) => i < 10 || x.now), ready: rows.length, total: list.length, n_matches: games.length, n_sims: n, done });
  };
  save(); out(false);
  for (let i = 0; i < todo.length && Date.now() - T0 < limit; i += step) {
    const part = todo.slice(i, i + step), jobs = [];
    for (const [g, x] of part) for (let r = 0; r < REPS; r++) {
      const j = B.jobOf(g.seed + r, B.swap(g, g.seat, x.c));
      j.setup.teams[g.seat < 5 ? "A" : "B"].players[g.seat % 5].deck.forEach((s, p) => { const v = hp[x.ids[p]]; if (v) { s.hp = v[0]; s.power = v[1]; } });
      jobs.push(applyCond(j, cond, g.seat, g.seed + r));
    }
    const res = await B.sims(jobs); n += jobs.length;
    part.forEach(([g, x], a) => { C[key(g, x)] = +mean(res.slice(a * REPS, (a + 1) * REPS).map((r) => B.ptOf(r, g.seat))).toFixed(4); });
    save(); out(false);
  }
  out(true);
})().then(() => B.close()).catch((e) => { B.close(); process.stderr.write(String((e && e.message) || e) + "\n"); process.exit(1); });
