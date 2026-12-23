"use strict";
const fs = require("fs");
function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ATTRS = ["火", "水", "風"];
const SHIBARI = [["全", null], ["火", ["火"]], ["水", ["水"]], ["風", ["風"]], ["火水", ["火", "水"]], ["水風", ["水", "風"]], ["火風", ["火", "風"]]];
const BANDS = [["低", 150], ["中", 220], ["高", 350], ["超高", 500]];
const TYPES = ["none", "atk_up", "multi_attack", "all_attack", "shield", "heal", "revive", "color_change", "shorten", "delay", "cover", "cover_leader"];
const SCOPES = ["self", "team", "team_attr", "leader"];
const NAME_JA = { "攻撃": "atk_up", "連続": "multi_attack", "全体": "all_attack", "防御": "shield", "回復": "heal", "蘇生": "revive", "変化": "color_change",
  "短縮": "shorten", "遅延": "delay", "かばう": "cover", "かわす": "cover_leader", "なし": "none" };
const vals = (g) => { const a = []; for (let i = 0; i < g.n; i++) a.push(g.min + i * g.step); return a; };
const gridIn = (g, lo, hi) => vals(g).filter((v) => v >= lo - 1e-9 && v <= hi + 1e-9);
const pickArr = (rnd, a) => a[Math.floor(rnd() * a.length)];
function pickW(rnd, items, w) {
  let tot = 0; for (const x of w) tot += x;
  let r = rnd() * tot;
  for (let i = 0; i < items.length; i++) { r -= w[i]; if (r < 0) return items[i]; }
  return items[items.length - 1];
}
const snap = (v, g, hi) => { const top = Math.min(hi, g.min + (g.n - 1) * g.step); let x = g.min + Math.round((v - g.min) / g.step) * g.step; if (x > top) x = g.min + Math.floor((top - g.min) / g.step + 1e-9) * g.step; return Math.max(g.min, x); };
function gridPick(rnd, g, lo, hi) {
  const ok = (i) => { const v = g.min + i * g.step; return v >= lo - 1e-9 && v <= hi + 1e-9; };
  let a = Math.max(0, Math.min(g.n - 1, Math.ceil((lo - g.min) / g.step - 1e-6))), b = Math.max(0, Math.min(g.n - 1, Math.floor((hi - g.min) / g.step + 1e-6)));
  while (a > 0 && ok(a - 1)) a--; while (a < g.n && !ok(a)) a++;
  while (b < g.n - 1 && ok(b + 1)) b++; while (b >= 0 && !ok(b)) b--;
  const k = Math.floor(rnd() * Math.max(0, b - a + 1));
  return b < a ? undefined : g.min + (a + k) * g.step;
}
function pickCum(rnd, items, cum) {
  const r = rnd() * cum[cum.length - 1]; let lo = 0, hi = cum.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] > r) hi = m; else lo = m + 1; }
  return items[lo];
}
function load(file) { return fromRaw(JSON.parse(fs.readFileSync(file, "utf8"))); }
function fromRaw(sp) {
  const out = { raw: sp, base: sp.base, caps: sp.caps || {}, slots: sp.slots || [] };
  out.attrs = Object.entries(sp.attrs).map(([k, w]) => ({ key: k, attrs: [...k].filter((ch) => ATTRS.includes(ch)), w }));
  out.types = [];
  for (const [ja, t] of Object.entries(sp.skills)) {
    const key = NAME_JA[ja];
    const o = { ja, key, w: t.weight, scopes: t.scopes || [], vs: t.vs_attr || "なし", cont: !!t.continuous, count: t.count || null, bands: t.bands || [] };
    const ps = t.params || [];
    o.amt = ps.find((g) => !g.item.includes("ターン")) || null;
    o.turns = ps.find((g) => g.item.includes("ターン") && !g.item.includes("継続化")) || null;
    o.contTurns = ps.find((g) => g.item.includes("継続化")) || null;
    if (o.amt) {
      o.amtVals = vals(o.amt);
      o.amtW = o.amtVals.map((v) => { const b = o.bands.find((b) => v >= b.from - 1e-9 && v <= b.to + 1e-9); return b && b.weight_mult != null ? b.weight_mult : 1; });
      let acc = 0; o.amtCum = Float64Array.from(o.amtW, (w) => (acc += w));
    }
    out.types.push(o);
  }
  out.rules = sp.rules || [];
  const only = (r, items) => r.conds.every((q) => items.includes(q.item)), bandOnly = (r) => only(r, ["コスト帯"]);
  const mx = (rs) => rs.reduce((a, r) => a * (r.act === "倍率" ? Math.max(1, r.mult) : 1), 1);
  out.bandW = BANDS.map(([b]) => ruleW(out.rules.filter(bandOnly), () => b));
  const cr = out.rules.filter((r) => r.target === "キャラ" && !bandOnly(r));
  out.costRules = cr.filter((r) => only(r, ["コスト", "枠", "コスト帯"])); out.charRules = cr.filter((r) => !out.costRules.includes(r));
  out.deckRules = out.rules.filter((r) => r.target === "デッキ" && !bandOnly(r));
  out.maxCost = Math.pow(mx(out.costRules), 5); out.maxChar = mx(out.charRules); out.maxDeck = mx(out.deckRules);
  return out;
}
function capOf(sp, cost) {
  const f = (k) => (sp.caps[k] ? sp.caps[k].base + sp.caps[k].per_cost * cost : Infinity);
  return { hp: Math.min(f("hp"), sp.base.hp.max), pw: Math.min(f("pw"), sp.base.pw.max), sum: f("sum") };
}
const EFFM = [0.5, 1, 1.5].flatMap((a) => [1, 1.3].map((s) => 0.5 * 1.8 * 1.2 * 1.2 * a * s));
function statPick(rnd, sp, key, hi, other) {
  const g = sp.base[key];
  const hiS = Math.max(g.min, hi);
  if (g.mode !== "境目重視" || rnd() < 0.5) return sp.fast ? gridPick(rnd, g, g.min, hiS) : pickArr(rnd, gridIn(g, g.min, hiS));
  const og = sp.base[other], ref = og.min + rnd() * (og.max - og.min);
  const k = 1 + Math.floor(rnd() * 4), m = pickArr(rnd, EFFM), jit = 1 + (rnd() - 0.5) * 0.06;
  const v = key === "hp" ? ref * m * k * jit : ref / (m * k) * jit;
  return snap(Math.min(Math.max(v, g.min), hiS), g, hiS);
}
function makeSkill(rnd, sp, t) {
  if (t.key === "none") return null;
  let v = null, band = {};
  if (t.amt) { v = sp.fast ? pickCum(rnd, t.amtVals, t.amtCum) : pickW(rnd, t.amtVals, t.amtW); band = t.bands.find((b) => v >= b.from - 1e-9 && v <= b.to + 1e-9) || {}; }
  const scopes = band.scopes || t.scopes;
  const sc = pickArr(rnd, scopes.length ? scopes : ["team"]);
  const eff = { type: t.key === "cover_leader" ? "cover" : t.key };
  eff.scope = sc === "team_attr" ? "team" : sc;
  if (sc === "team_attr") eff.attr = pickArr(rnd, ATTRS);
  const vs = band.vs_attr || t.vs;
  if (vs === "あり" || (vs === "両方" && rnd() < 0.5)) eff.vs_attr = pickArr(rnd, ATTRS);
  const tOver = band.turns || null;
  let turns = 1;
  if (t.cont) {
    const g = t.contTurns, lo = Math.max(2, tOver ? tOver.min : (g ? g.min : 2)), hi = tOver ? tOver.max : (g ? g.max : 1);
    if (hi >= lo && rnd() < 0.5) turns = lo + Math.floor(rnd() * (hi - lo + 1));
  } else if (t.turns) {
    const c = gridIn(t.turns, tOver ? tOver.min : -Infinity, tOver ? tOver.max : Infinity);
    turns = c.length ? pickArr(rnd, c) : 1;
  }
  const cnt = band.count || t.count || { min: sp.base.count.min, max: sp.base.count.max };
  const count = Math.round(cnt.min) + Math.floor(rnd() * (Math.round(cnt.max) - Math.round(cnt.min) + 1));
  switch (t.key) {
    case "atk_up": eff.bonus = v / 100; break;
    case "multi_attack": eff.hits = v; break;
    case "shield": case "cover": eff.cut = v / 100; break;
    case "cover_leader": eff.cut = v / 100; eff.to_leader = true; eff.scope = "leader"; break;
    case "heal": eff.rate = v / 100; break;
    case "revive": eff.hp_rate = v / 100; break;
    case "shorten": case "delay": eff.amount = v; break;
    case "color_change": { const a = pickW(rnd, sp.attrs, sp.attrs.map((x) => x.w)); eff.to = a.attrs.slice(); break; }
    default: break;
  }
  if (turns >= 2 || !["revive", "shorten", "delay"].includes(t.key)) eff.turns = turns;
  return { name: `架空:${t.ja}`, turn: count, effects: [eff] };
}
function makeChar(rnd, sp, cost, allow, slot, uid) {
  const as = sp.attrs.filter((a) => !allow || a.attrs.some((x) => allow.includes(x)));
  const attr = pickW(rnd, as, as.map((a) => a.w));
  const cap = capOf(sp, cost);
  let hp = statPick(rnd, sp, "hp", cap.hp, "pw"), pw = statPick(rnd, sp, "pw", cap.pw, "hp");
  if (hp + pw > cap.sum) { const r = cap.sum / (hp + pw); hp = snap(hp * r, sp.base.hp, cap.hp); pw = snap(pw * r, sp.base.pw, cap.pw); }
  const sl = sp.slots[slot] || {};
  const ts = sp.types.filter((t) => (!sl.only || !sl.only.length || sl.only.includes(t.ja)) && !(sl.except || []).includes(t.ja));
  const t = pickW(rnd, ts, ts.map((x) => x.w));
  return { id: uid, name: `V${uid}`, attrs: attr.attrs.slice(), cost, hp, power: pw, limit_hp: null, limit_power: null, skill: makeSkill(rnd, sp, t), limit_break: false, theme: false };
}
function deckCosts(rnd, sp, cap) {
  const g = sp.base.cost;
  const lo = [], hi = [];
  for (let k = 0; k < 5; k++) {
    const s = sp.slots[k] || {};
    lo.push(Math.max(g.min, s.cost_min ?? g.min)); hi.push(Math.min(g.min + (g.n - 1) * g.step, s.cost_max ?? Infinity));
  }
  const sumHi = hi.reduce((a, b) => a + b, 0), sumLo = lo.reduce((a, b) => a + b, 0);
  const T = Math.max(sumLo, Math.min(sumHi, cap * (0.6 + 0.4 * rnd())));
  const w = [0, 1, 2, 3, 4].map(() => 0.3 + rnd());
  const ws = w.reduce((a, b) => a + b, 0);
  const c = w.map((x, k) => snap(Math.min(hi[k], Math.max(lo[k], (T * x) / ws)), g, hi[k]));
  for (let guard = 0; c.reduce((a, b) => a + b, 0) > cap && guard < 10000; guard++) {
    let j = -1; for (let k = 0; k < 5; k++) if (c[k] - g.step >= lo[k] && (j < 0 || c[k] > c[j])) j = k;
    if (j < 0) break; c[j] -= g.step;
  }
  return c;
}
function makeMatch(seed, sp, opts = {}) {
  const rnd = mulberry(opts.exact ? (Math.imul(seed, 2654435761) + 97) | 0 : seed * 2654435761 + 97);
  const si = opts.shibari != null ? opts.shibari : 0;
  const bi = opts.band != null ? opts.band : Math.floor(rnd() * BANDS.length);
  const [sh, allow] = SHIBARI[si], [band, cap] = BANDS[bi];
  const teams = {}; let uid = 1;
  for (const side of ["A", "B"]) {
    teams[side] = { players: [] };
    for (let i = 0; i < 5; i++) {
      const costs = deckCosts(rnd, sp, cap);
      const deck = costs.map((c, k) => makeChar(rnd, sp, c, allow, k, uid++));
      teams[side].players.push({ id: `${side}${i + 1}`, name: `${side}${i + 1}`, level: "難関大学", self_mode: true, cpu: false, deck });
    }
  }
  return { setup: { rules: { seed, max_turns: 40, damage_rand: [0.9, 1.1], damage_rounding: "none" }, teams }, band, shibari: sh, cap, ans: null };
}
const JA_OF = Object.fromEntries(Object.entries(NAME_JA).map(([ja, k]) => [k, ja]));
const SCOPE_JA = { self: "自身", team: "味方全員", leader: "リーダー" };
const attrKey = (a) => ATTRS.filter((x) => (a || []).includes(x)).join("");
function typeJa(c) { const e = c.skill && c.skill.effects[0]; return !e ? "なし" : e.type === "cover" && e.to_leader ? "かわす" : JA_OF[e.type] || e.type; }
function amountOf(e) {
  const v = !e ? null : e.bonus != null ? e.bonus * 100 : e.cut != null ? e.cut * 100 : e.rate != null ? e.rate * 100 : e.hp_rate != null ? e.hp_rate * 100 : e.hits ?? e.amount ?? null;
  return v == null ? null : Math.round(v * 100) / 100;
}
function charVal(c, item, bi, slot) {
  const e = c.skill ? c.skill.effects[0] : null;
  switch (item) {
    case "コスト帯": return BANDS[bi][0];
    case "枠": return slot + 1;
    case "コスト": return c.cost;
    case "HP": return c.hp;
    case "攻撃": return c.power;
    case "HP+攻撃": return c.hp + c.power;
    case "HP/攻撃": return c.power > 0 ? c.hp / c.power : Infinity;
    case "属性": return attrKey(c.attrs);
    case "属性に含む": return c.attrs;
    case "種類": return typeJa(c);
    case "カウント": return c.skill ? c.skill.turn : null;
    case "対象": return !e ? null : e.scope === "team" && e.attr ? "同じ属性の味方" : SCOPE_JA[e.scope] || e.scope;
    case "対属性": return !e ? null : e.vs_attr || "なし";
    case "効果量": return amountOf(e);
    case "継続ターン": return !e ? null : e.turns ?? 1;
    default: return null;
  }
}
function deckVal(d, item, bi, cap) {
  const sum = (f) => d.reduce((a, c) => a + f(c), 0);
  switch (item) {
    case "コスト帯": return BANDS[bi][0];
    case "合計コスト": return sum((c) => c.cost);
    case "合計コストの割合": return sum((c) => c.cost) / cap;
    case "HPの合計": return sum((c) => c.hp);
    case "攻撃の合計": return sum((c) => c.power);
    case "同じ種類の最大数": { const n = {}; for (const c of d) n[typeJa(c)] = (n[typeJa(c)] || 0) + 1; return Math.max(...Object.values(n)); }
    default: {
      const m = item.match(/^(.+)の数$/); if (!m) return null;
      return ATTRS.includes(m[1]) ? d.filter((c) => c.attrs.includes(m[1])).length : d.filter((c) => typeJa(c) === m[1]).length;
    }
  }
}
function condOk(v, q) {
  if (v == null) return false;
  if (q.vals) {
    if (Array.isArray(v)) return v.some((x) => q.vals.includes(x));
    return q.vals.includes(v) || (q.item === "対属性" && v !== "なし" && q.vals.includes("あり"));
  }
  return (q.lo == null || v >= q.lo - 1e-9) && (q.hi == null || v <= q.hi + 1e-9);
}
function ruleW(rules, val) {
  let w = 1;
  for (const r of rules) {
    const ok = r.conds.map((q) => condOk(val(q.item), q));
    if (r.act === "作らない") { if (ok.every(Boolean)) return 0; }
    else if (r.act === "だけ作る") { if (ok.length === 1 ? !ok[0] : ok[0] && !ok.slice(1).every(Boolean)) return 0; }
    else if (ok.every(Boolean)) w *= r.mult;
  }
  return w;
}
const take = (rnd, w, max) => w > 0 && (w >= max || rnd() * max < w);
function makeDeck3(rnd, sp, bi, cap, allow = null) {
  const lim = Math.min(1000, 30 * Math.ceil(sp.maxChar));
  for (let t = 0; t < 500; t++) {
    let costs = null;
    for (let u = 0; u < 200 && !costs; u++) { const cs = deckCosts(rnd, sp, cap); if (take(rnd, cs.reduce((a, c, k) => a * ruleW(sp.costRules, (it) => charVal({ cost: c }, it, bi, k)), 1), sp.maxCost)) costs = cs; }
    if (!costs) continue;
    const deck = [];
    for (let k = 0; k < 5; k++) {
      let c = null;
      for (let u = 0; u < lim && !c; u++) { const x = makeChar(rnd, sp, costs[k], allow, k, 0); if (take(rnd, ruleW(sp.charRules, (it) => charVal(x, it, bi, k)), sp.maxChar)) c = x; }
      if (!c) break;
      deck.push(c);
    }
    if (deck.length === 5 && take(rnd, ruleW(sp.deckRules, (it) => deckVal(deck, it, bi, cap)), sp.maxDeck)) return deck;
  }
  throw new Error(`細かい条件が厳しすぎて、コスト帯 ${BANDS[bi][0]} のデッキが作れない(相性AI_条件指定.xlsx の 細かい条件 を見直す)`);
}
function makeMatch3(seed, sp, o = {}) {
  const rnd = mulberry((Math.imul(seed, 2654435761) + 131) | 0);
  if (!sp.bandW.some((x) => x > 0)) throw new Error("細かい条件で、どのコスト帯も作れない");
  const bi0 = pickW(rnd, [0, 1, 2, 3], sp.bandW);
  const bi = o.cap != null ? BANDS.findIndex((b) => o.cap <= b[1]) : bi0, band = BANDS[bi][0], cap = o.cap != null ? o.cap : BANDS[bi][1], allow = o.si != null ? SHIBARI[o.si][1] : null;
  const K = o.score ? Math.max(1, o.K || 1) : 1, built = { A: [], B: [] };
  for (const side of rnd() < 0.5 ? ["A", "B"] : ["B", "A"]) {
    const other = side === "A" ? "B" : "A";
    for (let i = 0; i < 5; i++) {
      const cs = []; for (let k = 0; k < K; k++) cs.push(makeDeck3(rnd, sp, bi, cap, allow));
      let best = cs[0];
      if (o.score) { let bs = -Infinity; for (const d of cs) { const s = o.score(d, built[other], bi); if (s > bs) { bs = s; best = d; } } }
      built[side].push(best);
    }
  }
  const teams = {}; let uid = 1;
  for (const side of ["A", "B"]) teams[side] = { players: built[side].map((deck, i) => {
    for (const c of deck) { c.id = uid; c.name = `V${uid}`; uid++; }
    return { id: `${side}${i + 1}`, name: `${side}${i + 1}`, level: "難関大学", self_mode: true, cpu: false, deck };
  }) };
  return { setup: { rules: { seed, max_turns: 40, damage_rand: [0.9, 1.1], damage_rounding: "none" }, teams }, band, bi, shibari: o.si != null ? SHIBARI[o.si][0] : "全", cap, ans: null };
}
function encode(c) {
  const mask = (a) => (a || []).reduce((m, x) => m | (1 << ATTRS.indexOf(x)), 0);
  const e = c.skill ? c.skill.effects[0] : null;
  const key = !e ? "none" : e.type === "cover" && e.to_leader ? "cover_leader" : e.type;
  const amt = !e ? 0 : e.bonus != null ? e.bonus * 100 : e.cut != null ? e.cut * 100 : e.rate != null ? e.rate * 100 : e.hp_rate != null ? e.hp_rate * 100 : e.hits ?? e.amount ?? 0;
  const sc = !e ? 0 : e.scope === "self" ? 0 : e.scope === "leader" ? 3 : e.attr ? 2 : 1;
  return [c.cost, mask(c.attrs), c.hp, c.power, c.skill ? c.skill.turn : 0, TYPES.indexOf(key), sc, e && e.attr ? ATTRS.indexOf(e.attr) + 1 : 0,
    e && e.vs_attr ? ATTRS.indexOf(e.vs_attr) + 1 : 0, Math.round(amt * 100) / 100, e ? e.turns ?? 1 : 0, e && e.to ? mask(e.to) : 0, e && e.to_leader ? 1 : 0];
}
module.exports = { load, fromRaw, makeMatch, makeMatch3, makeChar, deckCosts, encode, capOf, mulberry, charVal, deckVal, ruleW, typeJa, SHIBARI, BANDS, TYPES, ATTRS, NAME_JA };
