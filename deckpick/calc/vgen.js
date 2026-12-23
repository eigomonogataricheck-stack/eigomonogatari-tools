"use strict";
const fs = require("fs"), path = require("path");
const V = require("./vchar.js");
const R = path.join(__dirname, "..");
const SP2 = path.join(__dirname, "spec", "char_space_spec2.json");
if (!fs.existsSync(SP2)) throw new Error("tools/spec/char_space_spec2.json が無い(spec・spec2 の範囲を固定したファイル。git から戻す。char_space.json で代わりにしない)");
const sp = V.load(SP2);
const pyRound = (x) => { const f = Math.floor(x), d = x - f; return d < 0.5 ? f : d > 0.5 ? f + 1 : f % 2 === 0 ? f : f + 1; };
const ROSTER_PATH = process.env.DF_ROSTER_JSON || path.join(R, "web/roster.json");
const ROSTER = JSON.parse(fs.readFileSync(ROSTER_PATH, "utf8")).filter((c) => c.cost > 0);
const BY = new Map(ROSTER.map((c) => [c.id, c]));
const DK = require(path.join(R, "web/decks.json"));
const BANDS = V.BANDS;
const bandOf = (cap) => (cap <= 150 ? 0 : cap <= 220 ? 1 : cap <= 350 ? 2 : 3);

function realSpec(c, uid) {
  const hp = c.lhp != null && c.lpw != null ? c.lhp : pyRound(c.hp * 1.6), pw = c.lhp != null && c.lpw != null ? c.lpw : pyRound(c.pw * 1.6);
  return { id: uid, name: `R${c.id}`, attrs: c.attrs.slice(), cost: c.cost, hp, power: pw, limit_hp: null, limit_power: null, skill: c.sk ? JSON.parse(JSON.stringify(c.sk)) : null, limit_break: false, theme: false };
}
const POOL = { train: new Map(), test: new Map() };
const POOLX = { train: new Map(), test: new Map() };
const POOLEV = { train: new Map(), test: new Map() };
DK.d.forEach((d, i) => {
  if (d[1].length !== 5 || !d[1].every((id) => BY.has(id))) return;
  const [shIdx, capVal] = DK.m[d[0]];
  const key = bandOf(capVal), side = i % 5 === 0 ? "test" : "train";
  if (!POOL[side].has(key)) { POOL[side].set(key, []); POOLX[side].set(key, []); }
  POOL[side].get(key).push(d[1]); POOLX[side].get(key).push({ ids: d[1], th: d[2] || [] });
  const evKey = `${shIdx},${capVal}`;
  if (!POOLEV[side].has(evKey)) POOLEV[side].set(evKey, []);
  POOLEV[side].get(evKey).push({ ids: d[1], th: d[2] || [], si: shIdx, cap: capVal });
});
const TH_RATE = 0.124;

const realDeckTh = (x) => x.ids.map((id, k) => ({ ...realSpec(BY.get(id)), theme: x.th.includes(k) }));
function realDecksX(rnd, side) {
  const keys = [...POOLX[side].keys()].filter((k) => POOLX[side].get(k).length >= 10);
  const key = keys[Math.floor(rnd() * keys.length)];
  return [key, POOLX[side].get(key).map((d) => [rnd(), d]).sort((a, b) => a[0] - b[0]).slice(0, 10).map((v) => v[1])];
}

const FOCUS = new Map();
function focusList(name) {
  if (!FOCUS.has(name)) FOCUS.set(name, JSON.parse(fs.readFileSync(path.join(__dirname, "out", "compat", "focus", `${name}.json`), "utf8")));
  return FOCUS.get(name);
}
function players(decks) {
  const teams = {}; let uid = 1;
  ["A", "B"].forEach((side, t) => { teams[side] = { players: decks.slice(t * 5, t * 5 + 5).map((d, i) => ({ id: `${side}${i + 1}`, name: `${side}${i + 1}`, level: "難関大学", self_mode: true, cpu: false, deck: d.map((c) => ({ ...c, id: uid++ })) })) }; });
  return teams;
}
const setupOf = (seed, decks) => ({ rules: { seed, max_turns: 40, damage_rand: [0.9, 1.1], damage_rounding: "none" }, teams: players(decks) });

function randomRealDeck(rnd, cap) {
  for (let tries = 0; tries < 200; tries++) {
    const ids = [], used = new Set(); let cost = 0, lg = false;
    for (let k = 0; k < 5; k++) {
      const left = 4 - k, room = cap - cost - left * 1;
      const cand = ROSTER.filter((c) => !used.has(c.id) && c.cost <= room && !(lg && c.r === "伝"));
      if (!cand.length) break;
      const c = cand[Math.floor(rnd() * cand.length)];
      ids.push(c.id); used.add(c.id); cost += c.cost; if (c.r === "伝") lg = true;
    }
    if (ids.length === 5) return ids;
  }
  throw new Error("デッキが組めない");
}
function realDecks(rnd, side) {
  const keys = [...POOL[side].keys()].filter((k) => POOL[side].get(k).length >= 10);
  const key = keys[Math.floor(rnd() * keys.length)];
  return [key, POOL[side].get(key).map((d) => [rnd(), d]).sort((a, b) => a[0] - b[0]).slice(0, 10).map((v) => v[1])];
}

function nudge(rnd, c) {
  const g = () => { let s = 0; for (let i = 0; i < 6; i++) s += rnd(); return (s - 3) / Math.sqrt(0.5); };
  const x = realSpec(c, 0), cap = V.capOf(sp, x.cost);
  x.hp = Math.max(10, Math.min(cap.hp, Math.round(x.hp * Math.exp(0.35 * g()) / 10) * 10));
  x.power = Math.max(0, Math.min(cap.pw, Math.round(x.power * Math.exp(0.35 * g()) / 10) * 10));
  if (x.skill) {
    x.skill.turn = Math.max(1, Math.min(12, Math.round(x.skill.turn + g() * 0.8)));
    for (const e of x.skill.effects) {
      const sc = Math.exp(0.4 * g());
      if (e.bonus != null) e.bonus = Math.round(e.bonus * sc * 100) / 100;
      if (e.cut != null) e.cut = Math.min(1, Math.round(e.cut * sc * 100) / 100);
      if (e.rate != null) e.rate = Math.min(3, Math.round(e.rate * sc * 100) / 100);
      if (e.hp_rate != null) e.hp_rate = Math.min(2, Math.round(e.hp_rate * sc * 100) / 100);
      if (e.hits != null) e.hits = Math.max(2, Math.min(60, Math.round(e.hits * sc)));
      if (e.amount != null) e.amount = Math.max(1, Math.min(10, Math.round(e.amount * sc)));
      if (rnd() < 0.3) { const t = Math.max(1, Math.round((e.turns || 1) + g())); if (t >= 2 || e.turns != null) e.turns = t; }
    }
  }
  return x;
}

function randomRealDeckFast(rnd, cap, P = ROSTER) {
  for (let tries = 0; tries < 200; tries++) {
    const ids = [], used = new Set(); let cost = 0, lg = false;
    for (let k = 0; k < 5; k++) {
      const room = cap - cost - (4 - k);
      let c = null;
      for (let t = 0; t < 400 && !c; t++) { const x = P[Math.floor(rnd() * P.length)]; if (!used.has(x.id) && x.cost <= room && !(lg && x.r === "伝")) c = x; }
      if (!c) { const cand = P.filter((x) => !used.has(x.id) && x.cost <= room && !(lg && x.r === "伝")); if (!cand.length) break; c = cand[Math.floor(rnd() * cand.length)]; }
      ids.push(c.id); used.add(c.id); cost += c.cost; if (c.r === "伝") lg = true;
    }
    if (ids.length === 5) return ids;
  }
  throw new Error("デッキが組めない");
}

function randomRealDeckWith(rnd, cap, c) {
  for (let tries = 0; tries < 50; tries++) {
    const ids = [], used = new Set([c.id]); let cost = c.cost, lg = c.r === "伝";
    for (let k = 0; k < 4; k++) {
      const room = cap - cost - (3 - k); let x = null;
      for (let t = 0; t < 400 && !x; t++) { const y = ROSTER[Math.floor(rnd() * ROSTER.length)]; if (!used.has(y.id) && y.cost <= room && !(lg && y.r === "伝")) x = y; }
      if (!x) break;
      ids.push(x.id); used.add(x.id); cost += x.cost; if (x.r === "伝") lg = true;
    }
    if (ids.length === 4) { ids.splice(Math.floor(rnd() * 5), 0, c.id); return ids; }
  }
  return null;
}

function widen(rnd, c, slot) {
  const g = () => { let s = 0; for (let i = 0; i < 6; i++) s += rnd(); return (s - 3) / Math.sqrt(0.5); };
  const x = realSpec(c, 0), cap = V.capOf(sp, x.cost);
  x.hp = Math.max(10, Math.min(cap.hp, Math.round(x.hp * Math.exp(0.8 * g()) / 10) * 10));
  x.power = Math.max(0, Math.min(cap.pw, Math.round(x.power * Math.exp(0.8 * g()) / 10) * 10));
  const v = rnd() < 0.25 || rnd() < 0.15 ? V.makeChar(rnd, sp, x.cost, null, slot, 0) : null;
  if (v && rnd() < 0.6) x.skill = v.skill;
  else if (x.skill) {
    x.skill.turn = Math.max(1, Math.min(12, Math.round(x.skill.turn + g() * 1.5)));
    for (const e of x.skill.effects) {
      const sc = Math.exp(0.8 * g());
      if (e.bonus != null) e.bonus = Math.round(e.bonus * sc * 100) / 100;
      if (e.cut != null) e.cut = Math.min(1, Math.round(e.cut * sc * 100) / 100);
      if (e.rate != null) e.rate = Math.min(3, Math.round(e.rate * sc * 100) / 100);
      if (e.hp_rate != null) e.hp_rate = Math.min(2, Math.round(e.hp_rate * sc * 100) / 100);
      if (e.hits != null) e.hits = Math.max(2, Math.min(60, Math.round(e.hits * sc)));
      if (e.amount != null) e.amount = Math.max(1, Math.min(10, Math.round(e.amount * sc)));
      if (rnd() < 0.4) { const t = Math.max(1, Math.round((e.turns || 1) + g() * 1.5)); if (t >= 2 || e.turns != null) e.turns = t; }
    }
  }
  if (v && rnd() < 0.4) x.attrs = v.attrs.slice();
  return x;
}
function seedMix(seed, k) {
  const hi = Math.floor(seed / 4294967296) | 0, lo = seed >>> 0;
  let h = Math.imul(lo ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((hi + k * 7919) | 0, 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16; return h | 0;
}
function make(kind0, seed) {
  const FB = /@b[0-3]$/.test(kind0) ? Number(kind0.slice(-1)) : null, CS = kind0.match(/@c(\d+)-(\d+)s([0-6])$/), kind = CS ? kind0.slice(0, CS.index) : FB == null ? kind0 : kind0.slice(0, -3);
  const rnd = V.mulberry(seed >= 5e9 ? seedMix(seed, kind.length) : seed * 2246822519 + 3266489917 + kind.length * 7919);
  const CAP = CS ? Number(CS[1]) + Math.floor(rnd() * (Number(CS[2]) - Number(CS[1]) + 1)) : null, SI = CS ? Number(CS[3]) : null, AL = SI != null ? V.SHIBARI[SI][1] : null;
  const POOLS = AL ? ROSTER.filter((x) => x.attrs.some((t) => AL.includes(t))) : ROSTER;
  if (kind === "spec") { const m = V.makeMatch(seed, sp); return { setup: m.setup, band: BANDS.findIndex((b) => b[0] === m.band), cap: m.cap, si: 0 }; }
  if (kind === "spec2") { const m = V.makeMatch(seed, sp, { exact: true }); return { setup: m.setup, band: BANDS.findIndex((b) => b[0] === m.band), cap: m.cap, si: 0 }; }
  if (kind.startsWith("realspec:")) {
    const g = gen(kind.slice(9)), K = g.score ? Math.max(1, g.K || 1) : 1, b0 = Math.floor(rnd() * 4), bi = CAP != null ? BANDS.findIndex((x) => CAP <= x[1]) : FB == null ? b0 : FB, cap = CAP != null ? CAP : BANDS[bi][1], built = { A: [], B: [] };
    for (const side of rnd() < 0.5 ? ["A", "B"] : ["B", "A"]) {
      const other = side === "A" ? "B" : "A";
      for (let i = 0; i < 5; i++) {
        let best = null, bs = -Infinity;
        for (let k = 0; k < K; k++) {
          const d = randomRealDeckFast(rnd, cap, POOLS).map((id) => ({ ...realSpec(BY.get(id)), theme: rnd() < TH_RATE }));
          const sc = g.score ? g.score(d, built[other], bi) : 0; if (sc > bs) { bs = sc; best = d; }
        }
        built[side].push(best);
      }
    }
    return { setup: setupOf(seed, [...built.A, ...built.B]), band: bi, cap, si: SI || 0 };
  }
  if (kind.startsWith("spec3:")) {
    const g = gen(kind.slice(6)), sp = FB == null ? g.sp : { ...g.sp, bandW: g.sp.bandW.map((w, i) => (i === FB ? 1 : 0)) };
    const m = V.makeMatch3(seed >= 5e9 ? seedMix(seed, 3) >>> 0 : seed, sp, { K: g.K, score: g.score, cap: CAP, si: SI }); return { setup: m.setup, band: m.bi, cap: m.cap, si: SI || 0 };
  }
  if (kind === "realtest") { const [key, ds] = realDecks(rnd, "test"); return { setup: setupOf(seed, ds.map((d) => d.map((id) => realSpec(BY.get(id))))), band: key, cap: BANDS[key][1], si: 0 }; }
  if (kind === "realtest_ev" || kind === "realtest3_ev") {
    const keys = [...POOLEV.test.keys()].filter((k) => POOLEV.test.get(k).length >= 10);
    const ek = keys[Math.floor(rnd() * keys.length)], pool = POOLEV.test.get(ek);
    const ds = pool.map((d) => [rnd(), d]).sort((a, b) => a[0] - b[0]).slice(0, 10).map((v) => v[1]);
    const useTh = kind === "realtest3_ev", cap = ds[0].cap, si = ds[0].si;
    return { setup: setupOf(seed, ds.map((x) => useTh ? realDeckTh(x) : x.ids.map((id) => realSpec(BY.get(id))))), band: bandOf(cap), cap, si };
  }
  if (kind === "real") {
    if (rnd() < 0.5) { const [key, ds] = realDecks(rnd, "train"); return { setup: setupOf(seed, ds.map((d) => d.map((id) => realSpec(BY.get(id))))), band: key, cap: BANDS[key][1], si: 0 }; }
    const bi = Math.floor(rnd() * 4), cap = BANDS[bi][1], ds = [];
    for (let i = 0; i < 10; i++) ds.push(randomRealDeck(rnd, cap).map((id) => realSpec(BY.get(id))));
    return { setup: setupOf(seed, ds), band: bi, cap, si: 0 };
  }
  if (kind === "near") {
    const bi = Math.floor(rnd() * 4), cap = BANDS[bi][1], ds = [];
    for (let i = 0; i < 10; i++) ds.push(randomRealDeck(rnd, cap).map((id) => nudge(rnd, BY.get(id))));
    return { setup: setupOf(seed, ds), band: bi, cap, si: 0 };
  }
  if (kind === "wide") {
    const bi = Math.floor(rnd() * 4), cap = BANDS[bi][1], ds = [];
    for (let i = 0; i < 10; i++) ds.push(randomRealDeckFast(rnd, cap).map((id, k) => widen(rnd, BY.get(id), k)));
    return { setup: setupOf(seed, ds), band: bi, cap, si: 0 };
  }
  if (kind === "real2") {
    if (rnd() < 0.5) { const [key, ds] = realDecks(rnd, "train"); return { setup: setupOf(seed, ds.map((d) => d.map((id) => realSpec(BY.get(id))))), band: key, cap: BANDS[key][1], si: 0 }; }
    const bi = Math.floor(rnd() * 4), cap = BANDS[bi][1], ds = [];
    for (let i = 0; i < 10; i++) ds.push(randomRealDeckFast(rnd, cap).map((id) => realSpec(BY.get(id))));
    return { setup: setupOf(seed, ds), band: bi, cap, si: 0 };
  }
  if (kind === "real3") {
    if (rnd() < 0.5) { const [key, ds] = realDecksX(rnd, "train"); return { setup: setupOf(seed, ds.map(realDeckTh)), band: key, cap: BANDS[key][1], si: 0 }; }
    const bi = Math.floor(rnd() * 4), cap = BANDS[bi][1], ds = [];
    for (let i = 0; i < 10; i++) ds.push(randomRealDeckFast(rnd, cap).map((id) => ({ ...realSpec(BY.get(id)), theme: rnd() < TH_RATE })));
    return { setup: setupOf(seed, ds), band: bi, cap, si: 0 };
  }
  if (kind === "realrand") {
    const bi = Math.floor(rnd() * 4), cap = BANDS[bi][1], ds = [];
    for (let i = 0; i < 10; i++) ds.push(randomRealDeckFast(rnd, cap).map((id) => realSpec(BY.get(id))));
    return { setup: setupOf(seed, ds), band: bi, cap, si: 0 };
  }
  if (kind === "realtest3") { const [key, ds] = realDecksX(rnd, "test"); return { setup: setupOf(seed, ds.map(realDeckTh)), band: key, cap: BANDS[key][1], si: 0 }; }
  if (kind.startsWith("focus:")) {
    const L = focusList(kind.slice(6)), x = L[Math.floor(rnd() * L.length)], seat = Math.floor(rnd() * 10);
    const env = POOL.train.get(x.band), ds = [];
    for (let s = 0; s < 10; s++) ds.push(s === seat ? x.ids.map((id, k) => ({ ...realSpec(BY.get(id)), theme: (x.th || []).includes(k) })) : env[Math.floor(rnd() * env.length)].map((id) => realSpec(BY.get(id))));
    return { setup: setupOf(seed, ds), band: x.band };
  }
  if (kind.startsWith("weak:")) {
    const W = focusList(kind.slice(5)).chars.filter((id) => BY.has(id));
    for (let t = 0; t < 100; t++) {
      const c = BY.get(W[Math.floor(rnd() * W.length)]), bands = [0, 1, 2, 3].filter((b) => c.cost + 4 <= BANDS[b][1] && POOL.train.has(b));
      if (!bands.length) continue;
      const bi = bands[Math.floor(rnd() * bands.length)], d = randomRealDeckWith(rnd, BANDS[bi][1], c);
      if (!d) continue;
      const seat = Math.floor(rnd() * 10), env = POOL.train.get(bi), ds = [];
      for (let s = 0; s < 10; s++) ds.push(s === seat ? d.map((id) => realSpec(BY.get(id))) : env[Math.floor(rnd() * env.length)].map((id) => realSpec(BY.get(id))));
      return { setup: setupOf(seed, ds), band: bi };
    }
    throw new Error("弱いキャラのデッキが組めない");
  }
  throw new Error("種類が不明: " + kind);
}

function encodeSetup(setup) {
  const F = new Int16Array(650); let k = 0;
  for (const t of ["A", "B"]) for (const p of setup.teams[t].players) for (const c of p.deck) {
    const lb = c.limit_break && c.limit_hp != null && c.limit_power != null;
    let hp = lb ? c.limit_hp : c.limit_break ? pyRound(c.hp * 1.6) : c.hp, pw = lb ? c.limit_power : c.limit_break ? pyRound(c.power * 1.6) : c.power;
    if (c.theme) { hp = pyRound(hp * 1.5); pw = pyRound(pw * 1.5); }
    const e = V.encode({ ...c, hp, power: pw });
    for (let j = 0; j < 13; j++) F[k * 13 + j] = Math.max(-32768, Math.min(32767, Math.round(e[j])));
    k++;
  }
  return F;
}

const GEN_DIR = path.join(__dirname, "out", "compat", "auto", "gen"), GENS = new Map();
const TJA = V.TYPES.map((k) => Object.keys(V.NAME_JA).find((ja) => V.NAME_JA[ja] === k));
function gen(name) {
  if (!GENS.has(name)) {
    const g = JSON.parse(fs.readFileSync(path.join(GEN_DIR, `${name}.json`), "utf8"));
    g.sp = V.fromRaw(g.spec); g.sp.fast = true;
    if (g.cells) {
      const L = layout(g.sp), lw = Float64Array.from(g.cells.lw);
      if (L.sig !== g.cells.sig) throw new Error(`${name}.json: 区分の形が今の vgen.js と合わない`);
      g.score = (deck, enemy) => scoreDeck(L, lw, deck, enemy);
    }
    GENS.set(name, g);
  }
  return GENS.get(name);
}

function layout(s) {
  const T = V.TYPES.length, cg = s.base.cost, ng = s.base.count, fam = []; let off = 0;
  const amt = V.TYPES.map((key) => {
    const t = s.types.find((x) => x.key === key); if (!t || !t.amt) return [];
    if (t.bands.length) return t.bands.map((b) => [b.from, b.to]);
    const lo = t.amt.min, q = ((t.amt.n - 1) * t.amt.step) / 4; return [0, 1, 2, 3].map((i) => [lo + i * q, lo + (i + 1) * q]);
  });
  const aOff = []; for (let t = 0; t < T; t++) { aOff.push(off); off += amt[t].length + 1; } fam.push({ name: "種類×効果量の帯", off: 0, n: off });
  const add = (name, n) => { fam.push({ name, off, n }); off += n; return off - n; };
  const F2 = add("種類×コストの段", T * 5), F3 = add("種類×対象×対属性", T * 8), F4 = add("種類×カウントの段", T * 4), F5 = add("種類×継続ターンの段", T * 4),
    F6 = add("属性×コストの段", 8 * 5), F7 = add("HPの段×攻撃の段×コストの段", 4 * 4 * 5), F8 = add("デッキ内の種類の組", T * T), F9 = add("自分×相手の種類の組", T * T);
  const cw = (cg.n - 1) * cg.step + 1e-9, nw = (ng.n - 1) * ng.step + 1e-9, caps = new Map();
  const cb = (c) => Math.max(0, Math.min(4, Math.floor(((c - cg.min) / cw) * 5))), nb = (x) => Math.max(0, Math.min(3, Math.floor(((x - ng.min) / nw) * 4)));
  const ub = (x) => (x <= 1 ? 0 : x <= 3 ? 1 : x <= 6 ? 2 : 3), fr = (v, cap) => (cap > 0 && isFinite(cap) ? Math.max(0, Math.min(3, Math.floor((v / cap) * 4))) : 0);
  function charCells(e, i, out, o) {
    const t = Math.max(0, e[i + 5]), c = cb(e[i]), bs = amt[t], v = e[i + 9];
    let a = bs.length; for (let j = 0; j < bs.length; j++) if (v >= bs[j][0] - 1e-9 && v <= bs[j][1] + 1e-9) { a = j; break; }
    let cp = caps.get(e[i]); if (!cp) { cp = V.capOf(s, e[i]); caps.set(e[i], cp); }
    out[o] = aOff[t] + a; out[o + 1] = F2 + t * 5 + c; out[o + 2] = F3 + t * 8 + Math.max(0, Math.min(3, e[i + 6])) * 2 + (e[i + 8] > 0 ? 1 : 0);
    out[o + 3] = F4 + t * 4 + nb(e[i + 4]); out[o + 4] = F5 + t * 4 + ub(e[i + 10]); out[o + 5] = F6 + (e[i + 1] & 7) * 5 + c;
    out[o + 6] = F7 + (fr(e[i + 2], cp.hp) * 4 + fr(e[i + 3], cp.pw)) * 5 + c;
  }
  const pair = (x, y) => F8 + Math.min(x, y) * T + Math.max(x, y);
  function name(id) {
    const f = fam.filter((x) => id >= x.off).pop(), k = id - f.off;
    if (f.off === 0) { const t = aOff.filter((x) => id >= x).length - 1, j = id - aOff[t], b = amt[t][j]; return `${TJA[t]} 効果量 ${b ? `${+b[0].toFixed(1)}〜${+b[1].toFixed(1)}` : "その他"}`; }
    if (f.off === F2) return `${TJA[Math.floor(k / 5)]} コスト段${(k % 5) + 1}/5`;
    if (f.off === F3) return `${TJA[Math.floor(k / 8)]} 対象 ${["自身", "味方全員", "同じ属性", "リーダー"][Math.floor((k % 8) / 2)]}${k % 2 ? "・対属性あり" : ""}`;
    if (f.off === F4) return `${TJA[Math.floor(k / 4)]} カウント段${(k % 4) + 1}/4`;
    if (f.off === F5) return `${TJA[Math.floor(k / 4)]} 継続ターン ${["1", "2〜3", "4〜6", "7〜"][k % 4]}`;
    if (f.off === F6) return `属性 ${V.ATTRS.filter((x, j) => Math.floor(k / 5) & (1 << j)).join("") || "なし"} コスト段${(k % 5) + 1}/5`;
    if (f.off === F7) return `HP段${Math.floor(k / 20) + 1}/4×攻撃段${(Math.floor(k / 5) % 4) + 1}/4 コスト段${(k % 5) + 1}/5`;
    return f.off === F8 ? `デッキ内 ${TJA[Math.floor(k / T)]}+${TJA[k % T]}` : `自分 ${TJA[Math.floor(k / T)]}×相手 ${TJA[k % T]}`;
  }
  const sig = JSON.stringify({ v: 1, amt, cost: [cg.min, cg.n, cg.step], count: [ng.min, ng.n, ng.step], caps: s.caps, hp: s.base.hp.max, pw: s.base.pw.max });
  return { T, n: off, fam, charCells, pair, F8, F9, name, sig };
}
const tmpOf = (L) => ({ ids: new Int32Array(350), ty: new Int32Array(50), tA: new Float64Array(L.T), tB: new Float64Array(L.T), own: new Float64Array(L.T) });

function accum(L, F, b, R, rb, cnt, se, ne, tmp) {
  const { ids, ty, tA, tB, own } = tmp, T = L.T;
  for (let ch = 0; ch < 50; ch++) { L.charCells(F, b + ch * 13, ids, ch * 7); ty[ch] = Math.max(0, F[b + ch * 13 + 5]); }
  tA.fill(0); tB.fill(0); for (let ch = 0; ch < 25; ch++) { tA[ty[ch]]++; tB[ty[ch + 25]]++; }
  if (!R) {
    for (let i = 0; i < 350; i++) cnt[ids[i]]++;
    for (let p = 0; p < 10; p++) for (let x = 0; x < 5; x++) for (let y = x + 1; y < 5; y++) cnt[L.pair(ty[p * 5 + x], ty[p * 5 + y])]++;
    for (let x = 0; x < T; x++) if (tA[x] || tB[x]) for (let y = 0; y < T; y++) cnt[L.F9 + x * T + y] += tA[x] * tB[y] + tB[x] * tA[y];
    return 0;
  }
  let tot = 0;
  for (let p = 0; p < 10; p++) {
    const r2 = R[rb + p] * R[rb + p], te = p < 5 ? tB : tA; tot += r2;
    for (let i = p * 35; i < p * 35 + 35; i++) { se[ids[i]] += r2; ne[ids[i]]++; }
    for (let x = 0; x < 5; x++) for (let y = x + 1; y < 5; y++) { const id = L.pair(ty[p * 5 + x], ty[p * 5 + y]); se[id] += r2; ne[id]++; }
    own.fill(0); for (let k = 0; k < 5; k++) own[ty[p * 5 + k]]++;
    for (let x = 0; x < T; x++) if (own[x]) for (let y = 0; y < T; y++) if (te[y]) { const m = own[x] * te[y], id = L.F9 + x * T + y; se[id] += r2 * m; ne[id] += m; }
  }
  return tot;
}

const TYC = new WeakMap();
function scoreDeck(L, lw, deck, enemy) {
  const T = L.T, ids = new Int32Array(35), ty = [];
  deck.forEach((c, k) => { const e = V.encode(c).map(Math.round); L.charCells(e, 0, ids, k * 7); ty.push(Math.max(0, e[5])); });
  let s1 = 0; for (const id of ids) s1 += lw[id];
  let s2 = 0; for (let x = 0; x < 5; x++) for (let y = x + 1; y < 5; y++) s2 += lw[L.pair(ty[x], ty[y])];
  let s = s1 / 35 + s2 / 10, g = 2;
  if (enemy.length) {
    let s3 = 0, n3 = 0;
    for (const d of enemy) {
      if (!TYC.has(d)) TYC.set(d, d.map((c) => Math.max(0, V.encode(c)[5])));
      for (const y of TYC.get(d)) for (const x of ty) { s3 += lw[L.F9 + x * T + y]; n3++; }
    }
    s += s3 / n3; g++;
  }
  return s / g;
}

function scan(fp, fn) {
  const fd = fs.openSync(fp, "r"), CH = 4096, ab = new ArrayBuffer(CH * 1300), buf = Buffer.from(ab); let pos = 0, m0 = 0;
  for (;;) {
    const got = fs.readSync(fd, buf, 0, CH * 1300, pos); if (got <= 0) break;
    const n = Math.floor(got / 1300), F = new Int16Array(ab, 0, n * 650);
    for (let i = 0; i < n; i++) fn(F, i * 650, m0 + i);
    pos += n * 1300; m0 += n; if (n < CH) break;
  }
  fs.closeSync(fd);
}
function weightsCli([name, dataS = "", uniS = "", optS = ""]) {
  const C = path.join(__dirname, "out", "compat"), U = gen(`${name}u`), L = layout(U.sp), tmp = tmpOf(L);
  const opt = Object.fromEntries(optS.split(",").filter(Boolean).map((x) => x.split("=")).map(([k, v]) => [k, Number(v)]));
  const K = opt.K || 4, a = opt.a ?? 0.5, b = opt.b ?? 1, lo = opt.lo || 0.25, hi = opt.hi || 4, MIN_N = 300;
  const feats = (d) => fs.readdirSync(path.join(C, d)).filter((x) => /^feat_w\d+\.bin$/.test(x));
  const CF = path.join(GEN_DIR, "cover_cache.json"); let cache = null; try { cache = JSON.parse(fs.readFileSync(CF, "utf8")); } catch (e) {}
  if (!cache || cache.sig !== L.sig) cache = { sig: L.sig, files: {} };
  const cnt = new Float64Array(L.n); let nm = 0;
  for (const d of dataS.split(",").filter(Boolean)) for (const f of feats(d)) {
    const fp = path.join(C, d, f), key = `${d}/${f}`, size = fs.statSync(fp).size; let e = cache.files[key];
    if (!e || e.size !== size) {
      const t0 = Date.now(), c = new Float64Array(L.n); scan(fp, (F, i) => accum(L, F, i, null, 0, c, null, null, tmp));
      e = cache.files[key] = { size, c: Array.from(c) };
      fs.writeFileSync(CF + ".tmp", JSON.stringify(cache)); fs.renameSync(CF + ".tmp", CF);
      console.log(`数えた: ${key} ${(size / 1300).toLocaleString()}試合 ${((Date.now() - t0) / 1000).toFixed(0)}秒`);
    }
    for (let i = 0; i < L.n; i++) cnt[i] += e.c[i];
    nm += size / 1300;
  }
  const se = new Float64Array(L.n), ne = new Float64Array(L.n); let seA = 0, nA = 0;
  for (const u of uniS.split(",").filter(Boolean)) for (const f of feats(u)) {
    const rp = path.join(GEN_DIR, `res_${u}_w${f.match(/\d+/)[0]}.bin`);
    if (!fs.existsSync(rp)) { console.log(`誤差のファイルが無いので飛ばす: ${rp}`); continue; }
    const rb = fs.readFileSync(rp), R = new Float32Array(rb.buffer.slice(rb.byteOffset, rb.byteOffset + rb.length));
    scan(path.join(C, u, f), (F, i, m) => { if (m * 10 + 9 < R.length) { seA += accum(L, F, i, R, m * 10, null, se, ne, tmp); nA += 10; } });
  }
  const mse = nA ? seA / nA : 0, lw = new Float64Array(L.n), wc = new Float64Array(L.n), we = new Float64Array(L.n).fill(1);
  for (const f of L.fam) {
    let s = 0, k = 0; for (let i = f.off; i < f.off + f.n; i++) if (cnt[i] > 0) { s += cnt[i]; k++; }
    const mean = k ? s / k : 1;
    for (let i = f.off; i < f.off + f.n; i++) {
      wc[i] = Math.pow(mean / (cnt[i] + 1), a);
      if (mse > 0 && ne[i] >= MIN_N) we[i] = Math.pow(se[i] / ne[i] / mse, b);
      lw[i] = Math.log(Math.max(lo, Math.min(hi, wc[i] * we[i])));
    }
  }
  const W = path.join(GEN_DIR, `${name}w.json`);
  fs.writeFileSync(W + ".tmp", JSON.stringify({ r: name, made: new Date().toISOString(), K, pick: "max", spec: U.spec,
    cells: { sig: L.sig, lw: Array.from(lw, (x) => Math.round(x * 1e4) / 1e4) }, from: { data: dataS.split(","), uni: uniS.split(",").filter(Boolean), matches: nm, mse, opt: { K, a, b, lo, hi, MIN_N } } }));
  const ord = [...Array(L.n).keys()].filter((i) => cnt[i] > 0 || ne[i] > 0).sort((x, y) => lw[y] - lw[x]);
  const row = (i) => `| ${L.name(i)} | ${Math.round(cnt[i]).toLocaleString()} | ${wc[i].toFixed(2)} | ${ne[i] >= MIN_N ? we[i].toFixed(2) : "–"} | ${Math.exp(lw[i]).toFixed(2)} |`;
  const hd = ["| 区分 | 出た回数 | 網羅の重み | 誤差の重み | 重み |", "|---|---|---|---|---|"];
  fs.writeFileSync(path.join(GEN_DIR, `${name}w.summary.md`), [`# 点の選び方 ${name}w(${new Date().toLocaleString("ja-JP")})`, "",
    `- 回数: 学習の架空の点 ${Math.round(nm).toLocaleString()}試合 / 誤差: 無作為の分 ${uniS || "なし"}(${(nA / 10).toLocaleString()}試合、前の線の二乗誤差 ${mse.toFixed(3)})`,
    `- 重み = (平均回数/回数)^${a} × (区分の誤差/全体)^${b} を ${lo}〜${hi} に。1デッキにつき候補 ${K} 個から重みの平均が一番大きいもの`, "",
    "## 重みの大きい区分(多めに作る)", ...hd, ...ord.slice(0, 20).map(row), "", "## 重みの小さい区分", ...hd, ...ord.slice(-10).map(row)].join("\n") + "\n");
  fs.renameSync(W + ".tmp", W);
  console.log(`完了 重み ${name}w: 区分 ${L.n}・学習の点 ${Math.round(nm).toLocaleString()}試合・誤差 ${(nA / 10).toLocaleString()}試合(二乗誤差 ${mse.toFixed(3)})`);
}
if (require.main === module && process.argv[2] === "weights") weightsCli(process.argv.slice(3));
module.exports = { make, encodeSetup, realSpec, BY, POOL, layout, accum, scan, KINDS: ["spec", "spec2", "spec3:r<回>u", "spec3:r<回>w", "real", "realtest", "near", "wide", "real2", "real3", "realtest3", "realrand", "realspec:r<回>u", "realspec:r<回>w", "focus:<名前>"] };
