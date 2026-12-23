/* ゆる狩デッキの計算。元の部品からまとめて作る物なので、直接直さない */
(function part() {
  'use strict';
  const PARAMS = {"DECK_SIZE":{"value":5},"SECOND_TRY_RATE":{"value":0.5},"LEGEND_MAX":{"value":1},"SAME_CHAR_BAN":{"value":true},"MAX_TURNS":{"value":10000},"ATTACK_RATE":{"value":0.5},"ATTRIBUTE_RATE":{"value":{"strong":1.5,"same":1,"weak":0.5}},"ATTRIBUTE_BEATS":{"value":{"火":"風","風":"水","水":"火"}},"RANDOM_RATE":{"value":1},"SPEEDY_RATE":{"value":1},"ENGLISH_LEVEL_RATE":{"value":1.62},"SELF_MODE_RATE":{"value":1},"GHOST_ENABLED":{"value":true},"FIELD_SIZE_BY_TURN":{"value":[1,2,3]},"GHOST_RATE":{"value":0.5},"MAX_SKILL_USES":{"value":2},"ENEMY_HP_RATE":{"value":1},"ENEMY_POWER_RATE":{"value":1},"HEAL_OVER_RATE":{"value":0.5},"HEAL_CAP_RATE":{"value":2},"SEARCH_ENEMY_GROWTH":{"value":1},"SEARCH_MAX_ENEMIES":{"value":300},"SEARCH_EFFORT":{"value":{"quick":{"offense":80,"hp":30,"perSkill":25,"evals":3000,"restarts":1},"deep":{"offense":100,"hp":40,"perSkill":40,"evals":30000,"restarts":4}}},"LIKELY_ENEMIES":{"value":{"season":46,"ids":[108,144,149,348,389,411,412,454,476,507,508,529,534,536,562,627,629,630,631,738,887,899,980,1008,1117,1187,1190,1192,1193,1194,1199,1214,1215,1216,1219,1233,1237,1238,1239,1240,1241,1242,1245,1256,1266,1275,1281,1283,1289,1303,1308,1309,1312,1313,1317,1332,1344,1345,1351,1354,1357,1358,1359,1387,1391,1398,1409,1410,1424,1425,1435,1446,1458,1466,1468,1469,1480,1483,1499,1502,1506,1508,1509,1511,1513,1514,1515,1533,1547,1555,1556,1561,1562,1563,1575,1576,1592,1600,1601,1618,1619]}},"SEASON_LIMITS":{"value":{"attr":"風火","cost":"190"}},"BOOSTED_ALLIES":{"value":{"ids":[2327,2326,1779,2317,2320,2323,1487,2309],"rate":1.5}},"ENEMY_STAGES":{"value":[{"until":1,"min":0,"max":99},{"until":3,"min":1,"max":2},{"until":6,"min":2,"max":3},{"until":9,"min":3,"max":4},{"until":12,"min":4,"max":5}]},"LIKELY_LINEUPS":{"value":{"quick":{"search":3,"evals":3000,"restarts":1},"deep":{"search":6,"evals":10000,"restarts":4,"climb":{"lines":120,"screen":5,"screens":2,"keep":200,"kicks":40,"fresh":20}},"long":{"search":6,"evals":10000,"restarts":4,"climb":{"lines":160,"screen":5,"screens":2,"keep":250,"kicks":240,"fresh":20}},"temperature":{"start":3,"endRate":0.05},"check":300,"finalists":60}},"SEARCH_TEMPERATURE":{"value":{"start":5,"endRate":0.03}}};
  globalThis.YK = globalThis.YK || {};
  globalThis.YK.PARAMS = PARAMS;
  (globalThis.YK.parts = globalThis.YK.parts || []).push(part);
})();
(function () {
  'use strict';

  function num(v, fallback) {
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : fallback;
  }
  function str(v) {
    return typeof v === 'string' ? v : v == null ? '' : String(v);
  }

  function normalizeCharacter(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const d = r.details && typeof r.details === 'object' ? r.details : {};
    const hp = num(d.hp, 0);
    const power = num(d.power, 0);
    const id = num(r.id != null ? r.id : d.id, 0);
    return {
      id,
      name: str(r.name != null ? r.name : d.name),
      attribute: typeof d.attribute === 'string' && d.attribute ? d.attribute : null,
      rare: str(d.rare),
      cost: num(d.cost, 0),
      hp,
      power,
      maxHp: Math.max(num(d.limitHp, hp), hp),
      maxPower: Math.max(num(d.limitPower, power), power),
      skillTurn: num(d.skillTurn, 0),
      skill: str(d.skill),
      skillEffects: Array.isArray(d.skillEffects) ? d.skillEffects : [],
      category: {
        large: r.largeCategory != null ? str(r.largeCategory) : null,
        middle: r.middleCategory != null ? str(r.middleCategory) : null,
        small: r.smallCategory != null ? str(r.smallCategory) : null,
        heading: r.heading != null ? str(r.heading) : null,
      },
      skinIds: Array.isArray(r.skinIds) ? r.skinIds.slice() : [],
      aliasOf: typeof r.aliasOf === 'number' && Number.isFinite(r.aliasOf) ? r.aliasOf : null,
      imageUrl: str(r.imageUrl),
    };
  }

  let cache = null;
  function readRaw() {
    if (typeof globalThis !== 'undefined' && Array.isArray(globalThis.YK_CHARS)) return globalThis.YK_CHARS;
    if (typeof require === 'function' && typeof __dirname === 'string') {
      const fs = require('node:fs');
      const path = require('node:path');
      return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'chars.json'), 'utf8'));
    }
    throw new Error('キャラのデータが無い(data/chars.js を先に読み込む)');
  }

  function loadCharacters() {
    if (!cache) cache = readRaw().map(normalizeCharacter);
    return cache.slice();
  }

  function baseIdOf(c) {
    return c && c.aliasOf != null ? c.aliasOf : c ? c.id : null;
  }
  function playableCharacters(chars) {
    return (Array.isArray(chars) ? chars : loadCharacters()).filter((c) => c && c.aliasOf == null);
  }

  const api = { loadCharacters, normalizeCharacter, baseIdOf, playableCharacters };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    globalThis.YK = globalThis.YK || {};
    Object.assign(globalThis.YK, api);
  }
})();
(function part() {
  'use strict';

  const PARAMS =
    typeof module === 'object' && module.exports
      ? require('./params.js').PARAMS
      : (globalThis.YK && globalThis.YK.PARAMS);
  if (!PARAMS) throw new Error('src/params.js を先に読み込む');

  const LEGEND_RARE = '伝';

  function parseCostLimit(text) {
    if (text == null) return null;
    const s = String(text)
      .replace(/[０-９．]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
      .trim()
      .replace(/,/g, '');
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    const n = Number(s);
    return n > 0 ? n : null;
  }

  function parseAttributeLimit(limit) {
    const list = ['火', '水', '風'].filter((a) => String(limit == null ? '' : limit).indexOf(a) >= 0);
    return list.length === 0 || list.length === 3 ? null : list.join('');
  }

  function fitsAttributeLimit(c, limit) {
    const ok = parseAttributeLimit(limit);
    if (!ok) return true;
    const attr = c && c.attribute === '全' ? '火水風' : (c && c.attribute) || '';
    return attr !== '' && [...attr].every((a) => ok.indexOf(a) >= 0);
  }

  function validateDeck(deck, opts) {
    const errors = [];
    const list = Array.isArray(deck) ? deck : [];
    const costLimit = opts && opts.costLimit;
    const size = PARAMS.DECK_SIZE.value;

    if (list.length !== size) errors.push(`人数が${list.length}人(${size}人にする)`);

    if (PARAMS.SAME_CHAR_BAN.value === true && !(opts && opts.allowSame)) {
      const seen = new Set();
      const dup = new Set();
      for (const c of list) {
        const id = c && (c.aliasOf != null ? c.aliasOf : c.id);
        if (id == null) continue;
        if (seen.has(id)) dup.add(id);
        seen.add(id);
      }
      if (dup.size > 0) errors.push(`同じキャラが2体以上いる(id: ${[...dup].join(', ')})`);
    }

    const legendMax = PARAMS.LEGEND_MAX.value;
    if (typeof legendMax === 'number') {
      const legends = list.filter((c) => c && c.rare === LEGEND_RARE).length;
      if (legends > legendMax) errors.push(`伝説が${legends}体(${legendMax}体まで)`);
    }

    if (typeof costLimit === 'number' && Number.isFinite(costLimit)) {
      const total = list.reduce((a, c) => a + ((c && c.cost) || 0), 0);
      if (total > costLimit) errors.push(`コスト合計${total}が上限${costLimit}を超える`);
    }

    const attrLimit = parseAttributeLimit(opts && opts.attributeLimit);
    if (attrLimit) {
      const out = list.filter((c) => !fitsAttributeLimit(c, attrLimit));
      if (out.length > 0) errors.push(`属性縛り(${attrLimit})の外のキャラが${out.length}体`);
    }

    return { ok: errors.length === 0, errors };
  }

  function boostAllies(chars) {
    const { ids, rate } = PARAMS.BOOSTED_ALLIES.value;
    const set = new Set(ids);
    return chars.map((c) =>
      c && set.has(c.aliasOf != null ? c.aliasOf : c.id)
        ? { ...c, maxHp: Math.trunc(c.maxHp * rate), maxPower: Math.trunc(c.maxPower * rate), boosted: true }
        : c,
    );
  }

  const api = { boostAllies, parseCostLimit, parseAttributeLimit, fitsAttributeLimit, validateDeck };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    globalThis.YK = globalThis.YK || {};
    Object.assign(globalThis.YK, api);
    (globalThis.YK.parts = globalThis.YK.parts || []).push(part); // 裏で同時に探すときに中身を渡すため
  }
})();
(function part() {
  'use strict';

  const PARAMS =
    typeof module === 'object' && module.exports
      ? require('./params.js').PARAMS
      : (globalThis.YK && globalThis.YK.PARAMS);
  if (!PARAMS) throw new Error('src/params.js を先に読み込む');

  function num(v, fallback) {
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function makeEnemy(src) {
    const s = src && typeof src === 'object' ? src : {};
    const isChar = s.maxHp != null || s.maxPower != null;
    const hp = num(isChar ? s.maxHp : s.hp, num(s.hp, 0));
    const power = num(isChar ? s.maxPower : s.power, num(s.power, 0));
    return {
      id: s.id != null && Number.isFinite(Number(s.id)) ? Number(s.id) : null,
      name: typeof s.name === 'string' ? s.name : '',
      hp: Math.max(0, hp * PARAMS.ENEMY_HP_RATE.value),
      attribute: typeof s.attribute === 'string' && s.attribute ? s.attribute : null,
      power: Math.max(0, power * PARAMS.ENEMY_POWER_RATE.value),
      skillTurn: num(s.skillTurn, 0),
      skillEffects: Array.isArray(s.skillEffects) ? s.skillEffects : [],
    };
  }

  function listEnemyCandidates(chars) {
    const noAlias = (list) => list.filter((c) => c && c.aliasOf == null);
    if (Array.isArray(chars) && chars.length > 0) return noAlias(chars);
    const data =
      typeof module === 'object' && module.exports ? require('./data.js') : globalThis.YK;
    return data && typeof data.loadCharacters === 'function' ? noAlias(data.loadCharacters()) : [];
  }

  function listLikelyEnemies(chars) {
    const ids = new Set(PARAMS.LIKELY_ENEMIES.value.ids);
    return listEnemyCandidates(chars).filter((c) => ids.has(c.id));
  }

  function makeLineups(list, count, seed) {
    if (!list || list.length === 0) return [];
    const max = PARAMS.SEARCH_MAX_ENEMIES.value;
    const base = list.map(makeEnemy);
    let s = seed >>> 0;
    const rnd = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), s | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const out = [];
    for (let k = 0; k < count; k++) {
      const line = [];
      while (line.length < max) {
        const round = base.slice();
        for (let i = round.length - 1; i > 0; i--) {
          const j = Math.floor(rnd() * (i + 1));
          [round[i], round[j]] = [round[j], round[i]];
        }
        let at = 0;
        for (const g of PARAMS.ENEMY_STAGES.value) {
          for (; at < Math.min(g.until, round.length); at++) {
            const k = round.findIndex((e, i) => i >= at && e.skillTurn >= g.min && e.skillTurn <= g.max);
            if (k > at) round.splice(at, 0, round.splice(k, 1)[0]);
          }
        }
        line.push(...round);
      }
      out.push(line.slice(0, max));
    }
    return out;
  }

  const api = { makeEnemy, listEnemyCandidates, listLikelyEnemies, makeLineups };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    globalThis.YK = globalThis.YK || {};
    Object.assign(globalThis.YK, api);
    (globalThis.YK.parts = globalThis.YK.parts || []).push(part); // 裏で同時に探すときに中身を渡すため
  }
})();
(function part() {
  'use strict';

  const FEATURES = [
    (c) => `${c.category.middle}|${c.rare}`,
    (c) => Math.floor(c.id / 100),
    (c) => c.cost,
    (c) => Math.min(8, Number(c.skillTurn) || 0),
    (c) => c.attribute,
    (c) => ((c.skillEffects || [])[0] || {}).effect || '',
  ];
  const PRIOR = 3;

  const fit = (k, n) => (k === 0 || k === n ? 0 : k * Math.log(k / n) + (n - k) * Math.log(1 - k / n));

  function bestRange(all, seen, value, fixedLo) {
    const vals = [...new Set(all.filter((c) => seen.has(c.id)).map(value))].sort((a, b) => a - b);
    const total = new Map();
    const got = new Map();
    for (const c of all) {
      const v = value(c);
      total.set(v, (total.get(v) || 0) + 1);
      if (seen.has(c.id)) got.set(v, (got.get(v) || 0) + 1);
    }
    const keys = [...total.keys()].sort((a, b) => a - b);
    const sum = (m) => {
      let t = 0;
      return new Map(keys.map((k) => [k, (t += m.get(k) || 0)]));
    };
    const N = sum(total);
    const K = sum(got);
    const n = all.length;
    const k = K.get(keys[keys.length - 1]);
    let best = null;
    for (const lo of fixedLo != null ? [fixedLo] : vals)
      for (const hi of vals) {
        if (hi < lo) continue;
        const before = keys.filter((x) => x < lo).pop();
        const inN = N.get(hi) - (before != null ? N.get(before) : 0);
        const inK = K.get(hi) - (before != null ? K.get(before) : 0);
        const s = fit(inK, inN) + fit(k - inK, n - inN);
        if (!best || s > best.s) best = { s, lo, hi };
      }
    return { lo: best.lo, hi: best.hi };
  }
  const effectOf = (c) => ((c.skillEffects || [])[0] || {}).effect || '';

  function findEnemyRule(seenIds, chars) {
    const all = chars.filter((c) => c && c.aliasOf == null);
    const seen = new Set(seenIds);
    if (!all.some((c) => seen.has(c.id))) return null;
    const cost = bestRange(all, seen, (c) => c.cost);
    let left = all.filter((c) => c.cost >= cost.lo && c.cost <= cost.hi);
    const maxId = bestRange(left, seen, (c) => c.id, Math.min(...left.map((c) => c.id))).hi;
    left = left.filter((c) => c.id <= maxId);
    const rate = left.filter((c) => seen.has(c.id)).length / left.length;
    const noEffects = [...new Set(left.map(effectOf))].filter((e) => {
      const l = left.filter((c) => effectOf(c) === e);
      return !l.some((c) => seen.has(c.id)) && (1 - rate) ** l.length < 0.05;
    });
    const fits = (c) => c.cost >= cost.lo && c.cost <= cost.hi && c.id <= maxId && !noEffects.includes(effectOf(c));
    const inside = all.filter(fits);
    return { costMin: cost.lo, costMax: cost.hi, maxId, noEffects, fits, total: inside.length, seen: inside.filter((c) => seen.has(c.id)).length };
  }

  function guessEnemies(seenIds, chars, features = FEATURES, useRule = true) {
    const all = chars.filter((c) => c && c.aliasOf == null);
    const seen = new Set(seenIds);
    const hit = all.filter((c) => seen.has(c.id));
    if (hit.length === 0) return [];
    const rule = useRule ? findEnemyRule(seenIds, chars) : null;
    const base = hit.length / all.length;
    const score = new Map(all.map((c) => [c.id, 0]));
    for (const f of features) {
      const total = new Map();
      const got = new Map();
      for (const c of all) total.set(f(c), (total.get(f(c)) || 0) + 1);
      for (const c of hit) got.set(f(c), (got.get(f(c)) || 0) + 1);
      for (const c of all) {
        const k = f(c);
        score.set(c.id, score.get(c.id) + Math.log(((got.get(k) || 0) + PRIOR * base) / (total.get(k) + PRIOR) / base));
      }
    }
    return all
      .filter((c) => !seen.has(c.id))
      .map((c) => ({ c, score: score.get(c.id), fits: rule ? rule.fits(c) : false }))
      .sort((a, b) => b.fits - a.fits || b.score - a.score || a.c.id - b.c.id);
  }

  const api = { guessEnemies, findEnemyRule, GUESS_FEATURES: FEATURES };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    globalThis.YK = globalThis.YK || {};
    Object.assign(globalThis.YK, api);
  }
})();
(function part() {
  'use strict';

  const PARAMS =
    typeof module === 'object' && module.exports
      ? require('./params.js').PARAMS
      : (globalThis.YK && globalThis.YK.PARAMS);
  if (!PARAMS) throw new Error('src/params.js を先に読み込む');

  const P = (k) => PARAMS[k].value;
  const SINGLE = ['火', '水', '風'];

  const attrCache = new Map();
  function attrList(a) {
    if (a == null) return [];
    let v = attrCache.get(a);
    if (!v) {
      v = a === '全' ? SINGLE.slice() : SINGLE.filter((c) => a.indexOf(c) >= 0);
      attrCache.set(a, v);
    }
    return v;
  }
  const hasAttr = (a, c) => attrList(a).indexOf(c) >= 0;

  const rateCache = new Map();
  function attributeRate(atk, def) {
    let row = rateCache.get(atk);
    if (!row) rateCache.set(atk, (row = new Map()));
    let r = row.get(def);
    if (r !== undefined) return r;
    const la = attrList(atk);
    const ld = attrList(def);
    const R = P('ATTRIBUTE_RATE');
    const B = P('ATTRIBUTE_BEATS');
    if (la.length === 0 || ld.length === 0) r = R.same;
    else {
      let sum = 0;
      for (const a of la)
        for (const d of ld) sum += B[a] === d ? R.strong : B[d] === a ? R.weak : R.same;
      r = sum / (la.length * ld.length);
    }
    row.set(def, r);
    return r;
  }

  const matchVs = (vs, enemyAttr) => vs == null || vs === '全' || hasAttr(enemyAttr, vs);

  const ORDER = ['短縮', '色変', '遅延', '回復', '攻撃力アップ', '連撃', '全体攻撃', 'かばう', 'かわす', 'シールド'];
  const orderOf = (e) => {
    const i = ORDER.indexOf(e);
    return i < 0 ? ORDER.length : i;
  };

  const REVIVE = '蘇生';

  function makeUnit(src, i, side, hp, power, count) {
    const effect = Array.isArray(src.skillEffects) && src.skillEffects.length > 0 ? src.skillEffects[0] : null;
    const attr = src.attribute == null ? null : src.attribute;
    return {
      side, i, src, baseAttr: attr, attr, colorLeft: 0, maxHp: hp, hp, power, effect,
      order: effect ? orderOf(effect.effect) : 0,
      skillTurn: Math.max(0, Number(src.skillTurn) || 0),
      count, uses: 0, revived: false, delayed: false, taken: 0, hit: false,
      buffs: [], // 自分に付いている効果 { owner, kind, vs, value, left }
    };
  }
  const KEEP = new Set(['攻撃力アップ', '連撃', '全体攻撃', 'シールド']);
  const alive = (u) => u.hp > 0;
  const works = (b, u) => b.need === null || hasAttr(u.attr, b.need); // 位置に残った効果が今の持ち主に働くか
  const isGhost = (u) => u.side === 0 && !(u.hp > 0); // 敵は倒れたターンの攻撃も普通の攻撃

  function simulateHunt(deck, enemies, options) {
    const size = P('DECK_SIZE');
    if (!Array.isArray(deck) || deck.length !== size) {
      throw new Error(`デッキの人数が${Array.isArray(deck) ? deck.length : 0}人(${size}人にする)`);
    }
    const list = Array.isArray(enemies) ? enemies : [];
    if (list.length === 0) return { kills: 0, totalDamage: 0 };

    const opt = options || {};
    const log = Array.isArray(opt.log) ? opt.log : null;
    const hold = typeof opt.hold === 'function' ? opt.hold : null;
    const useMax = opt.useMax !== false;
    const answerRate = opt.answer === 'second' ? P('SECOND_TRY_RATE') : 1;
    const atkRate = P('ATTACK_RATE');
    const allyRate =
      P('RANDOM_RATE') * P('SPEEDY_RATE') * P('ENGLISH_LEVEL_RATE') * P('SELF_MODE_RATE') * answerRate;
    const enemyRate = P('RANDOM_RATE');
    const ghostRate = P('GHOST_ENABLED') ? P('GHOST_RATE') : 0;
    const fieldByTurn = P('FIELD_SIZE_BY_TURN');
    const maxUses = P('MAX_SKILL_USES');
    const healOver = P('HEAL_OVER_RATE');
    const healCap = P('HEAL_CAP_RATE');
    const maxTurns = P('MAX_TURNS');

    const allies = deck.map((c, i) =>
      makeUnit(c, i, 0, Math.max(0, Number(useMax ? c.maxHp : c.hp) || 0),
        Math.max(0, Number(useMax ? c.maxPower : c.power) || 0), Math.max(0, Number(c.skillTurn) || 0)));
    if (!allies.some((a) => a.power > 0 && a.maxHp > 0)) return { kills: 0, totalDamage: 0 };

    const field = []; // 画面の敵。倒れた所には同じ位置に次の敵が入る
    let next = 0;
    let kills = 0;
    let totalDamage = 0;

    function group(eff, u, team, down) {
      const ap = eff.applier;
      if (ap == null || ap === '自身') return alive(u) ? [u] : [];
      if (ap === 'リーダー') return team[0] && alive(team[0]) ? [team[0]] : [];
      const attr = ap === '全員' ? eff.applierAttribute : ap;
      if (KEEP.has(eff.effect)) return team.filter(alive);
      return team.filter((a) => (down || alive(a)) && (attr == null || attr === '全' || hasAttr(a.attr, attr)));
    }

    function heal(a, p) {
      if (!alive(a) || a.maxHp <= 0) return;
      const lack = Math.max(0, (a.maxHp - a.hp) / a.maxHp);
      const eff = lack < p ? lack + (p - lack) * healOver : p;
      a.hp = Math.max(a.hp, Math.min(Math.trunc(a.hp + a.maxHp * eff), a.maxHp * healCap));
    }

    function needOf(eff) {
      const ap = eff.applier;
      if (ap == null || ap === '自身' || ap === 'リーダー') return null;
      const attr = ap === '全員' ? eff.applierAttribute : ap;
      return attr == null || attr === '全' ? null : attr;
    }

    function put(target, owner, kind, value, vs, left) {
      const b = { owner, kind, value, vs, left, need: kind === 'cover' ? null : needOf(owner.effect) };
      target.buffs.push(b);
    }

    function fire(u) {
      const e = u.effect;
      const team = u.side === 0 ? allies : field;
      const foes = u.side === 0 ? field : allies;
      const v = Number(e.value) || 0;
      const dur = Math.max(1, Number(e.duration) || 1);
      switch (e.effect) {
        case '短縮':
          for (const a of group(e, u, team)) if (a.effect && a !== u) a.count = Math.max(0, a.count - v);
          break;
        case '色変':
          for (const a of group(e, u, team)) {
            if (typeof e.value === 'string') a.attr = e.value;
            a.colorLeft = dur;
          }
          break;
        case '遅延':
          for (const f of foes) {
            if (alive(f) && f.effect && !f.delayed && matchVs(e.targetAttribute, f.attr)) {
              f.count += v;
              f.delayed = true; // 遅延は2重にかからない(仕様メモ #31)。スキルを使うと解ける
            }
          }
          break;
        case '回復':
          for (const a of group(e, u, team)) heal(a, v);
          if (dur >= 2) for (const a of group(e, u, team, true)) put(a, u, 'heal', v, null, dur);
          break;
        case '攻撃力アップ':
          for (const a of group(e, u, team)) put(a, u, 'up', v, e.targetAttribute, dur);
          break;
        case '連撃':
          for (const a of group(e, u, team)) put(a, u, 'multi', v || 1, null, dur);
          break;
        case '全体攻撃':
          for (const a of group(e, u, team)) put(a, u, 'all', 1, null, dur);
          break;
        case 'かばう':
        case 'かわす': {
          const holder = e.applier === 'リーダー' || e.effect === 'かわす' ? team[0] : u;
          if (holder && alive(holder)) put(holder, u, 'cover', v, e.targetAttribute, dur);
          break;
        }
        case 'シールド':
          for (const a of group(e, u, team)) put(a, u, 'shield', v, e.targetAttribute, dur);
          break;
        default:
          break;
      }
    }

    function pickTarget(u, foes) {
      const ghost = isGhost(u); // 幽霊はかばうを無視する
      let best = null;
      let bestRate = -1;
      for (const f of foes) {
        if (!alive(f)) continue;
        if (!ghost) for (const b of f.buffs) if (b.kind === 'cover' && matchVs(b.vs, u.attr)) return f;
        let r = attributeRate(u.attr, f.attr);
        for (const b of u.buffs) if (b.kind === 'up' && works(b, u) && matchVs(b.vs, f.attr)) r *= 1 + b.value;
        if (r > bestRate) {
          best = f;
          bestRate = r;
        }
      }
      return best;
    }

    function strike(u, f, rate) {
      let m = Math.floor(u.power * atkRate + 1e-6) * rate * attributeRate(u.attr, f.attr);
      for (const b of u.buffs) if (b.kind === 'up' && works(b, u) && matchVs(b.vs, f.attr)) m *= 1 + b.value;
      if (!isGhost(u)) {
        for (const b of f.buffs) {
          if ((b.kind === 'cover' || b.kind === 'shield') && works(b, f) && matchVs(b.vs, u.attr)) m *= Math.max(0, 1 - b.value);
        }
      }
      const dmg = Math.floor(m + 1e-6);
      f.hp = Math.max(0, f.hp - dmg);
      f.taken += dmg;
      f.hit = true;
    }

    function coverOf(u, foes) {
      if (isGhost(u)) return null;
      for (const f of foes) if (alive(f)) for (const b of f.buffs) if (b.kind === 'cover' && matchVs(b.vs, u.attr)) return f;
      return null;
    }

    function attack(u, foes, rate) {
      let hits = 1;
      let all = false;
      const cover = coverOf(u, foes);
      for (const b of u.buffs) {
        if (!works(b, u)) continue;
        if (b.kind === 'multi') hits += b.value - 1;
        else if (b.kind === 'all') all = true;
      }
      const targets = foes.filter(alive); // 全体攻撃の相手とかばう役は攻撃の始めに決まり、途中で倒れても残りの連撃が当たる
      for (let h = 0; h < hits; h++) {
        if (all) {
          let any = false;
          for (const f of targets) {
            any = true;
            strike(u, cover || f, rate);
          }
          if (!any) break;
        } else {
          const f = pickTarget(u, foes);
          if (!f) break;
          strike(u, f, rate);
        }
      }
    }

    const canFire = (u) => alive(u) && u.effect && u.count <= 0 && u.uses < maxUses && u.effect.effect !== REVIVE;
    const used = (u) => {
      u.uses++;
      u.count = u.skillTurn;
      u.delayed = false;
    };

    for (let turn = 1; turn <= maxTurns; turn++) {
      const want = fieldByTurn[Math.min(turn, fieldByTurn.length) - 1];
      for (let k = 0; k < Math.max(want, field.length); k++) {
        if (field[k] && alive(field[k])) continue;
        if (next >= list.length) continue;
        const e = list[next++];
        const st = Math.max(0, Number(e.skillTurn) || 0);
        const was = field[k]; // 属性の変更も位置に残り、次の敵にかかる
        const left = field[k] ? field[k].buffs : []; // 効果は位置に付く。倒れても次の敵に残る
        field[k] = makeUnit(e, k, 1, Math.max(0, Number(e.hp) || 0), Math.max(0, Number(e.power) || 0), Math.max(0, st - (turn - 1)));
        field[k].buffs = left;
        if (was && was.colorLeft > 0) (field[k].attr = was.attr), (field[k].colorLeft = was.colorLeft);
        if (!(field[k].hp > 0)) field[k].hp = 1; // HP の分からない敵は1発で倒れるとみなす
      }
      for (let k = field.length - 1; k >= 0; k--) if (!field[k] || !alive(field[k])) field.splice(k, 1);
      if (field.length === 0) break;
      for (const u of allies) (u.taken = 0), (u.hit = false);
      const aliveAtStart = allies.map(alive);

      for (const team of [allies, field]) for (const a of team) for (const b of a.buffs) if (b.kind === 'heal' && works(b, a)) heal(a, b.value);
      const firing = [];
      for (const a of allies) if (canFire(a) && !(hold && hold(turn, a.i))) firing.push(a);
      for (const f of field) if (canFire(f)) firing.push(f);
      if (firing.length > 1) firing.sort((x, y) => x.order - y.order || x.side - y.side || x.i - y.i);
      for (const u of firing) {
        used(u);
        fire(u);
      }
      const colors = log ? field.map((f) => f.attr) : null;

      for (const a of allies) {
        if (a.power > 0) attack(a, field, alive(a) ? allyRate : allyRate * ghostRate);
      }
      for (const f of field) if (f.power > 0) attack(f, allies, enemyRate);

      for (let k = 0; k < allies.length; k++) {
        const a = allies[k];
        if (!aliveAtStart[k] || !a.effect || a.effect.effect !== REVIVE || a.count > 0 || a.uses >= maxUses) continue;
        if (hold && hold(turn, k)) continue;
        const attr = a.effect.applier === '全員' ? a.effect.applierAttribute : a.effect.applier;
        const dead = allies.filter(
          (d) => !alive(d) && !d.revived && d.maxHp > 0 &&
            (attr === '自身' ? d === a : attr == null || attr === '全' || hasAttr(d.baseAttr, attr)),
        );
        if (dead.length === 0) continue;
        for (const d of dead) {
          d.hp = Math.ceil(d.maxHp * (Number(a.effect.value) || 0));
          d.revived = true;
          d.back = true;
        }
        used(a);
      }

      if (log) {
        log.push({
          turn,
          enemies: field.map((f, k) => ({ id: f.src.id, attr: colors[k], damage: f.hit ? f.taken : null, dead: !alive(f) })),
          allies: allies.map((a) => ({ damage: a.hit ? a.taken : null, hp: a.hp, count: a.count, uses: a.uses, revived: !!a.back })),
        });
      }
      for (const f of field) {
        if (!alive(f)) {
          kills++;
          totalDamage += f.maxHp;
        }
        f.taken = 0;
        f.hit = false;
      }
      if (!allies.some(alive)) break;

      for (let k = 0; k < allies.length; k++) endTurn(allies[k], aliveAtStart[k]);
      for (const f of field) {
        if (alive(f)) endTurn(f, true);
        else {
          f.buffs = f.buffs.filter((b) => --b.left > 0);
          if (f.colorLeft > 0) f.colorLeft--; // 残っていれば、同じ位置に次に出る敵へ引き継ぐ
        }
      }
    }

    for (const f of field) if (alive(f)) totalDamage += Math.max(0, f.maxHp - f.hp);
    return { kills, totalDamage };
  }

  function endTurn(u, wasAlive) {
    if (!alive(u)) {
      if (u.buffs.length > 0) u.buffs = [];
      u.attr = u.baseAttr;
      u.colorLeft = 0;
    } else {
      if (u.buffs.length > 0) u.buffs = u.buffs.filter((b) => --b.left > 0);
      if (u.colorLeft > 0 && --u.colorLeft === 0) u.attr = u.baseAttr;
    }
    if (u.effect && u.count > 0 && (wasAlive || alive(u))) u.count--;
    u.back = false;
  }

  const api = { simulateHunt, attributeRate };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    globalThis.YK = globalThis.YK || {};
    Object.assign(globalThis.YK, api);
    (globalThis.YK.parts = globalThis.YK.parts || []).push(part); // 裏で同時に探すときに中身を渡すため
  }
})();
(function part() {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const YK = isNode
    ? Object.assign({}, require('./params.js'), require('./rules.js'), require('./battle.js'), require('./enemies.js'))
    : globalThis.YK || {};
  const { PARAMS, validateDeck, parseCostLimit, parseAttributeLimit, fitsAttributeLimit, simulateHunt, attributeRate, makeLineups } = YK;
  if (!PARAMS || !validateDeck || !simulateHunt) {
    throw new Error('src/params.js・rules.js・battle.js を先に読み込む');
  }

  const P = (k) => PARAMS[k].value;
  const LEGEND_RARE = '伝';

  const isLegend = (c) => c.rare === LEGEND_RARE;
  const costOf = (c) => Number(c.cost) || 0;
  const powerOf = (c) => Math.max(0, Number(c.maxPower) || 0);
  const hpOf = (c) => Math.max(0, Number(c.maxHp) || 0);
  const effectOf = (c) =>
    Array.isArray(c.skillEffects) && c.skillEffects.length > 0 && c.skillEffects[0] ? c.skillEffects[0].effect : null;

  function endlessEnemies(enemies) {
    const g = P('SEARCH_ENEMY_GROWTH');
    const max = P('SEARCH_MAX_ENEMIES');
    const out = [];
    for (let i = 0; i < max; i++) {
      const e = enemies[i % enemies.length];
      const m = Math.pow(g, Math.floor(i / enemies.length));
      out.push(Object.assign({}, e, { hp: (Number(e.hp) || 0) * m, power: (Number(e.power) || 0) * m }));
    }
    return out;
  }

  function findDecks(opts) {
    const it = searchDecks(opts);
    for (;;) {
      const r = it.next();
      if (r.done) return r.value;
    }
  }

  function* searchDecks(opts) {
    const o = opts || {};
    const chars = Array.isArray(o.chars) ? o.chars : [];
    const enemies = Array.isArray(o.enemies) ? o.enemies.filter(Boolean) : [];
    const likely = enemies.length === 0 && Array.isArray(o.likely) ? o.likely : [];
    const byLineup = likely.length > 0;
    const foes = byLineup ? makeLineups(likely, 1, 1)[0].slice(0, likely.length) : enemies; // 平均を取る相手
    const allowSame = o.allowSame === true;
    const size = P('DECK_SIZE');
    const topN = Number.isInteger(o.topN) && o.topN > 0 ? o.topN : 5;
    let costLimit = null;
    if (typeof o.costLimit === 'number') {
      if (Number.isFinite(o.costLimit)) costLimit = o.costLimit;
    } else if (typeof o.costLimit === 'string') costLimit = parseCostLimit(o.costLimit);
    if (costLimit != null && costLimit <= 0) return [];
    const attributeLimit = parseAttributeLimit(o.attributeLimit);
    const legendMax = typeof P('LEGEND_MAX') === 'number' ? P('LEGEND_MAX') : Infinity;

    const toBase = new Map();
    for (const c of chars) if (c && c.aliasOf != null) toBase.set(c.id, c.aliasOf);
    const ownedSet =
      o.owned == null
        ? null
        : new Set((Array.isArray(o.owned) ? o.owned : []).map(Number).map((id) => (toBase.has(id) ? toBase.get(id) : id)));
    const seen = new Set();
    const pool = [];
    for (const c of chars) {
      if (!c || c.id == null || c.aliasOf != null || seen.has(c.id)) continue;
      if (ownedSet && !ownedSet.has(c.id)) continue;
      if (costLimit != null && costOf(c) > costLimit) continue;
      if (!fitsAttributeLimit(c, attributeLimit)) continue;
      seen.add(c.id);
      pool.push(c);
    }
    if (pool.length < size) return [];

    const rateOf = new Map();
    function avgRate(c) {
      if (foes.length === 0 || !attributeRate) return 1;
      const key = c.attribute == null ? 'null' : c.attribute;
      let r = rateOf.get(key);
      if (r === undefined) {
        r = 0;
        for (const e of foes) r += attributeRate(c.attribute, e.attribute);
        r /= foes.length;
        rateOf.set(key, r);
      }
      return r;
    }
    const off = new Map(pool.map((c) => [c.id, powerOf(c) * avgRate(c)]));
    const offOf = (c) => off.get(c.id);
    const byOff = (a, b) => offOf(b) - offOf(a) || a.id - b.id;
    const byCost = (a, b) => costOf(a) - costOf(b) || byOff(a, b);

    function cheapestFill(sortedByCost, exclude, slots, legendsLeft) {
      const picks = [];
      let left = legendsLeft;
      for (const c of sortedByCost) {
        if (picks.length >= slots) break;
        if (exclude.has(c.id)) continue;
        if (isLegend(c)) {
          if (left <= 0) continue;
          left--;
        }
        picks.push(c);
      }
      return picks.length === slots ? picks : null;
    }
    const sum = (list, f) => list.reduce((a, c) => a + f(c), 0);

    const poolByCost = pool.slice().sort(byCost);
    const minDeck = cheapestFill(poolByCost, new Set(), size, legendMax);
    if (!minDeck) return [];
    if (costLimit != null && sum(minDeck, costOf) > costLimit) return [];

    const effort = o.effort === 'deep' || o.effort === 'long' ? o.effort : 'quick';
    const S = P('SEARCH_EFFORT')[effort === 'quick' ? 'quick' : 'deep'];
    const sortedOff = pool.slice().sort(byOff);
    const candIds = new Map();
    const add = (list, n) => {
      for (let i = 0; i < list.length && i < n; i++) candIds.set(list[i].id, list[i]);
    };
    add(sortedOff, S.offense);
    add(pool.slice().sort((a, b) => hpOf(b) - hpOf(a) || byOff(a, b)), S.hp);
    const perEffect = new Map();
    for (const c of sortedOff) {
      const e = effectOf(c);
      const n = perEffect.get(e) || 0;
      if (!e || n >= S.perSkill) continue;
      candIds.set(c.id, c);
      perEffect.set(e, n + 1);
    }
    if (costLimit != null) {
      add(pool.slice().sort((a, b) => offOf(b) / Math.max(1, costOf(b)) - offOf(a) / Math.max(1, costOf(a)) || byOff(a, b)), S.offense);
      add(poolByCost, S.hp);
    }
    add(minDeck, size);
    const cand = [...candIds.values()].sort(byOff);
    const candByCost = cand.slice().sort(byCost);

    const L = P('LIKELY_LINEUPS');
    const plan = byLineup ? L[effort] : S;
    const lines = byLineup ? makeLineups(likely, plan.search, 101) : enemies.length > 0 ? [endlessEnemies(enemies)] : [];
    const hpAvg = foes.length > 0 ? Math.max(1, sum(foes, (e) => Math.max(0, Number(e.hp) || 0)) / foes.length) : 1;
    const offMax = Math.max(1, sortedOff.length ? offOf(sortedOff[0]) : 1);
    const memo = new Map();
    let evals = 0;

    const keyOf = (deck) => deck.map((c) => c.id).join(',');
    const membersOf = (deck) => deck.map((c) => c.id).sort((a, b) => a - b).join(',');
    const legal = (deck) =>
      (allowSame || new Set(deck).size === size) &&
      deck.filter(isLegend).length <= legendMax &&
      (costLimit == null || sum(deck, costOf) <= costLimit);

    const early = lines.length >= 6 ? Math.ceil(lines.length / 3) : 0;
    function scoreOf(deck, floor) {
      const key = keyOf(deck);
      const hit = memo.get(key);
      if (hit) return hit.score;
      evals++;
      let kills = 0;
      let damage = 0;
      let done = 0;
      for (const line of lines) {
        const run = simulateHunt(deck, line);
        kills += run.kills;
        damage += run.totalDamage;
        done++;
        if (done === early && damage / done / hpAvg < floor * 0.6) break;
      }
      const score = lines.length > 0 ? damage / done / hpAvg : (sum(deck, offOf) / offMax) * 10;
      memo.set(key, { key, deck: deck.slice(), endless: kills, score });
      return score;
    }

    function greedy(order) {
      const deck = [];
      const ids = new Set();
      for (const c of order) {
        if (deck.length >= size) break;
        if (ids.has(c.id)) continue;
        const legends = deck.filter(isLegend).length + (isLegend(c) ? 1 : 0);
        if (legends > legendMax) continue;
        if (costLimit != null) {
          ids.add(c.id);
          const rest = cheapestFill(candByCost, ids, size - deck.length - 1, legendMax - legends);
          ids.delete(c.id);
          if (!rest || sum(deck, costOf) + costOf(c) + sum(rest, costOf) > costLimit) continue;
        }
        deck.push(c);
        ids.add(c.id);
      }
      return deck.length === size ? deck : null;
    }

    let seed = 12345 + 7919 * (o.seed || 0);
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const pick = (n) => Math.floor(rnd() * n);
    const starts = [
      greedy(cand),
      greedy(cand.slice().sort((a, b) => offOf(b) * hpOf(b) - offOf(a) * hpOf(a) || a.id - b.id)),
      greedy(cand.slice().sort((a, b) => hpOf(b) - hpOf(a) || a.id - b.id)),
      minDeck,
    ].filter((d) => d && legal(d));
    const T = byLineup ? L.temperature : P('SEARCH_TEMPERATURE');
    const share = Math.ceil(plan.evals / plan.restarts);
    for (let r = 0; r < plan.restarts; r++) {
      let deck = starts[r % starts.length];
      let cur = scoreOf(deck);
      let best = cur;
      let bestDeck = deck;
      const from = evals;
      for (let tries = 0; tries < share * 5 && evals - from < share; tries++) {
        if (tries % 200 === 0) yield Math.min(1, (r + Math.max((evals - from) / share, tries / (share * 5))) / plan.restarts);
        const p = Math.max((evals - from) / share, tries / (share * 5));
        const temp = T.start * Math.pow(T.endRate, p);
        if (p > 0.8 && cur < best && tries % 50 === 0) {
          deck = bestDeck;
          cur = best;
        }
        const next = deck.slice();
        const i = pick(size);
        const kind = rnd();
        if (kind < 0.2) {
          const j = pick(size);
          next[i] = deck[j];
          next[j] = deck[i];
        } else {
          next[i] = cand[pick(cand.length)];
          if (kind > 0.85) next[pick(size)] = cand[pick(cand.length)];
        }
        if (!legal(next)) continue;
        const v = scoreOf(next, cur);
        if (v >= cur || rnd() < Math.exp((v - cur) / temp)) {
          deck = next;
          cur = v;
          if (v > best) {
            best = v;
            bestDeck = next;
          }
        }
      }
    }

    if (byLineup && plan.climb) {
      const C = plan.climb;
      const wide = makeLineups(likely, C.lines, 404);
      const play = (deck, line) => {
        const x = simulateHunt(deck, line);
        return (x.kills + x.totalDamage / hpAvg) / 2;
      };
      const full = (deck) => wide.map((l) => play(deck, l));
      const mean = (list) => sum(list, (x) => x) / list.length;
      function beats(deck, ref) {
        const own = [];
        let s1 = 0;
        let s2 = 0;
        for (let n = 1; n <= wide.length; n++) {
          const v = play(deck, wide[n - 1]);
          own.push(v);
          const d = v - ref[n - 1];
          s1 += d;
          s2 += d * d;
          if (n >= 4 && n % 2 === 0 && s1 / n + Math.sqrt(Math.max(0, s2 / n - (s1 / n) ** 2) / n) < 0) return null;
        }
        return s1 > 0 ? own : null;
      }
      let strong = pool;
      const gain = new Map();
      function* screen(deck, ref) {
        const base = sum(ref.slice(0, C.screen), (x) => x);
        for (let q = 0; q < pool.length; q++) {
          if (q % 20 === 0) yield;
          let best = -Infinity;
          for (let i = 0; i < size; i++) {
            const next = deck.slice();
            next[i] = pool[q];
            if (!allowSame && new Set(next).size < size) continue;
            let v = -base;
            for (let k = 0; k < C.screen; k++) v += play(next, wide[k]);
            best = Math.max(best, v);
          }
          gain.set(pool[q], Math.max(gain.has(pool[q]) ? gain.get(pool[q]) : -Infinity, best));
        }
        strong = [...gain].sort((a, b) => b[1] - a[1] || a[0].id - b[0].id).slice(0, C.keep).map((x) => x[0]);
      }
      function* climb(deck, ref) {
        const moves = [];
        for (let i = 0; i < size; i++) {
          for (const c of strong) moves.push([i, c]);
          for (let j = i + 1; j < size; j++) for (let k = 0; k < 6; k++) moves.push([i, j]);
        }
        for (let i = moves.length - 1; i > 0; i--) {
          const j = pick(i + 1);
          [moves[i], moves[j]] = [moves[j], moves[i]];
        }
        for (let k = 0, idle = 0; idle < moves.length; k++, idle++) {
          if (k % 40 === 0) yield;
          const [i, x] = moves[k % moves.length];
          const next = deck.slice();
          if (typeof x === 'number') {
            next[i] = deck[x];
            next[x] = deck[i];
          } else next[i] = x;
          if (!legal(next)) continue;
          const own = beats(next, ref);
          if (!own) continue;
          deck = next;
          ref = own;
          idle = 0;
        }
        return [deck, ref];
      }
      let cur = null;
      const top = [...memo.values()].sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1)).slice(0, 40);
      for (const x of top) {
        const ref = full(x.deck);
        if (!cur || mean(ref) > mean(cur[1])) cur = [x.deck, ref];
      }
      const steps = C.screens + C.kicks;
      const home = Math.floor(steps * 0.6);
      let first = cur;
      function* shown(it, f) {
        for (;;) {
          const r = it.next();
          if (r.done) return r.value;
          yield Math.min(1, f);
        }
      }
      for (let n = 0; n < steps; n++) {
        const f = 0.3 + (0.7 * n) / steps;
        if (n >= home && (n - home) % 10 === 0) cur = first;
        if (n < C.screens || n === home) yield* shown(screen(cur[0], cur[1]), f);
        const again = n > 0 && n < home && n % C.fresh === 0;
        let deck = cur[0];
        if (n > 0) {
          for (let t = 0; t < 1000; t++) {
            const next = cur[0].slice();
            for (let k = 0; k < (again ? size : 2); k++) next[again ? k : pick(size)] = strong[pick(strong.length)];
            if (!legal(next)) continue;
            deck = next;
            break;
          }
        }
        const got = yield* shown(climb(deck, full(deck)), f);
        const key = keyOf(got[0]);
        memo.set(key, { key, deck: got[0], endless: 0, score: 1e6 + mean(got[1]) });
        if (mean(got[1]) > mean(first[1])) first = got;
        if (again || mean(got[1]) >= mean(cur[1]) - 0.3) cur = got;
      }
    }

    const compare = (a, b) =>
      b.kills - a.kills ||
      b.totalDamage - a.totalDamage ||
      b.endless - a.endless ||
      b.score - a.score ||
      (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
    function overLines(deck, list) {
      const runs = list.map((line) => simulateHunt(deck, line));
      const ks = runs.map((x) => x.kills).sort((a, b) => a - b);
      const at = (p) => ks[Math.round((ks.length - 1) * p)];
      return {
        kills: Math.round((sum(runs, (x) => x.kills) / runs.length) * 10) / 10,
        totalDamage: Math.round(sum(runs, (x) => x.totalDamage) / runs.length),
        killsLow: at(0.1),
        killsHigh: at(0.9),
      };
    }
    const pickLines = byLineup ? makeLineups(likely, L.check, 202) : null;
    const maxFinal = byLineup ? L.finalists : 300;
    const finalists = [];
    const finalMembers = new Set();
    for (const r of [...memo.values()].sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1))) {
      const m = membersOf(r.deck);
      if (finalMembers.has(m)) continue;
      finalMembers.add(m);
      const base = byLineup ? overLines(r.deck, pickLines) : simulateHunt(r.deck, enemies);
      finalists.push(Object.assign(r, base, { totalDamage: Math.round(base.totalDamage) }));
      if (finalists.length >= maxFinal) break;
      if (byLineup) yield 1;
    }

    const all = finalists.filter((r) => validateDeck(r.deck, { costLimit, attributeLimit, allowSame }).ok).sort(compare);
    const picked = [];
    const diff = (a, b) => {
      const s = new Set(b.deck.map((c) => c.id));
      return a.deck.filter((c) => !s.has(c.id)).length;
    };
    for (const r of all) {
      if (picked.length >= topN) break;
      if (picked.every((p) => diff(r, p) >= Math.min(2, size))) picked.push(r);
    }
    for (const r of all) {
      if (picked.length >= topN) break;
      if (picked.indexOf(r) < 0) picked.push(r);
    }
    if (byLineup) {
      const showLines = makeLineups(likely, L.check, 303);
      for (const r of picked) Object.assign(r, { pickKills: r.kills }, overLines(r.deck, showLines));
    }
    picked.sort(compare);

    const avgPool = pool.length > 0 ? sum(pool, hpOf) / pool.length : 0;
    return picked.map((r) => ({
      deck: r.deck.map((c) => c.id),
      kills: r.kills,
      totalDamage: r.totalDamage,
      ...(byLineup ? { killsLow: r.killsLow, killsHigh: r.killsHigh, pickKills: r.pickKills } : null),
      endlessKills: enemies.length > 0 ? r.endless : null,
      reasons: reasonsFor(r, { enemies, foes, likely, costLimit, attributeLimit, avgPool, avgRate, offOf }),
    }));
  }

  function reasonsFor(r, ctx) {
    const { enemies, foes, likely, costLimit, attributeLimit, avgPool, avgRate, offOf } = ctx;
    const deck = r.deck;
    const out = [];
    const n = enemies.length;
    if (likely.length > 0) out.push(`今のシーズンに出る敵${likely.length}体を実際と同じ出方で並べた${P('LIKELY_LINEUPS').check}通りで、平均${r.kills}体(8割は${r.killsLow}〜${r.killsHigh}体)`);
    else if (n === 0) out.push('敵が選ばれていないので、攻撃力の強さだけで選んだ');
    else {
      out.push(r.kills === n ? `選んだ敵${n}体を全部倒す見込み` : `選んだ敵${n}体のうち${r.kills}体を倒す見込み`);
      if (r.kills === n) {
        const max = P('SEARCH_MAX_ENEMIES');
        out.push(`選んだ敵が同じ順で出続けるなら${r.endless}体まで倒す見込み` + (r.endless >= max ? '(数えるのはここまで)' : ''));
      }
    }
    const main = deck.slice().sort((a, b) => offOf(b) - offOf(a) || a.id - b.id)[0];
    const mr = avgRate(main);
    out.push(
      `攻撃の中心: ${main.name}(完凸攻撃力${powerOf(main)}` +
        (foes.length > 0 && Math.abs(mr - 1) > 1e-9 ? `、敵への属性倍率×${round2(mr)}` : '') +
        ')',
    );
    if (foes.length > 0) {
      const ar = deck.reduce((a, c) => a + avgRate(c), 0) / deck.length;
      if (ar >= 1.03) out.push(`敵の属性に有利な味方が多い(属性倍率の平均×${round2(ar)})`);
      else if (ar <= 0.97) out.push(`属性は不利寄り(属性倍率の平均×${round2(ar)})だが、攻撃力とスキルで補う`);
      else out.push('敵の属性との有利・不利は、平均するとほぼ五分');
    }
    const skills = new Map();
    for (const c of deck) {
      const e = effectOf(c);
      if (!e) continue;
      if (!skills.has(e)) skills.set(e, []);
      skills.get(e).push(c.name);
    }
    if (skills.size > 0) out.push('スキル: ' + [...skills].map(([e, names]) => `${e}(${names.join('・')})`).join('、'));
    const hp = deck.reduce((a, c) => a + hpOf(c), 0);
    out.push(`HP合計${hp}` + (avgPool > 0 && hp > avgPool * deck.length ? '(使えるキャラの平均より高く、倒れにくい)' : ''));
    if (attributeLimit) out.push(`属性縛り(${attributeLimit})を守る`);
    if (costLimit != null) out.push(`コスト合計${deck.reduce((a, c) => a + costOf(c), 0)} / 上限${costLimit}`);
    return out;
  }

  function mergeDecks(lists, topN) {
    const n = topN || 5;
    const seen = new Set();
    const all = [];
    for (const r of [].concat(...lists).sort((a, b) => b.pickKills - a.pickKills || b.kills - a.kills)) {
      const m = r.deck.slice().sort((a, b) => a - b).join(',');
      if (seen.has(m)) continue;
      seen.add(m);
      all.push(r);
    }
    const far = (a, b) => a.deck.filter((id) => !b.deck.includes(id)).length >= 2;
    const picked = [];
    for (const r of all) if (picked.length < n && picked.every((p) => far(r, p))) picked.push(r);
    for (const r of all) if (picked.length < n && !picked.includes(r)) picked.push(r);
    return picked.sort((a, b) => b.kills - a.kills || b.totalDamage - a.totalDamage);
  }

  function round2(x) {
    return Math.round(x * 100) / 100;
  }

  const api = { findDecks, searchDecks, mergeDecks };
  if (isNode) module.exports = api;
  else {
    globalThis.YK = globalThis.YK || {};
    Object.assign(globalThis.YK, api);
    (globalThis.YK.parts = globalThis.YK.parts || []).push(part); // 裏で同時に探すときに中身を渡すため
  }
})();
(function () {
  'use strict';

  const GW = 16, GH = 24; // 細かい特徴のマス
  const CW = 8, CH = 12; // 粗い特徴(縦の位置と候補の絞り込み用)
  const EDGE = 2; // 上下のこの段数は UI が被るので比べない
  const OPAQUE = 0.9; // マスの不透明さがこれ以上なら比べる
  const MIN_CELLS = 30; // 比べるマスがこれ未満のカードは使わない(絵がほとんど透明な十数種だけ)
  const ASPECT = 680 / 460; // カード絵の縦横比

  const DEFAULTS = {
    baseWidth: 1280, // 下の横位置・大きさを測った画面の幅
    centers: [431, 536, 640, 745, 849], // カードの中心の横位置(1体 = 640、2体 = 536・745、3体 = 431・640・849)
    cardWidth: 206,
    centerY: 494, baseHeight: 2772, // カードの中心の高さ(動画では3体とも 490〜498)と、測った画面の高さ
    slackY: 50, // 中心の高さの前後をこれだけ探す。広げると、敵のいない所の模様を敵と読み違える
    stepY: 12,
    minScore: 0.8, // 1位の点がこれ未満なら採らない(動画では正しい敵が 0.90 以上、別のキャラは 0.76 以下)
    minMargin: 0.08, // 2位の別キャラとの差がこれ未満なら採らない(絵がほぼ同じキャラどうしは除く)
    minDetail: 0.6, // 細かい模様だけで比べた点がこれ未満なら採らない
    smallCells: 110, smallScore: 0.9, smallDetail: 0.75, // 比べるマスが少ない絵は偶然合いやすいので、線を上げる
    sameArt: 0.85, // カード絵どうしの似方がこれ以上なら、絵では見分けにくい同士(進化の前後など)とみなし、両方を候補に出す
    maxEnemies: 3,
    prefer: null, // 出ると分かっている本体 id の配列。絵がほぼ同じ同士で迷ったときだけ使う
  };

  function makeSampler(img, y0, y1) {
    const W = img.width, H = y1 - y0, W1 = (W + 1) * 3;
    const I = new Float64Array(W1 * (H + 1));
    for (let y = 0; y < H; y++) {
      let r = 0, g = 0, b = 0;
      for (let x = 0; x < W; x++) {
        const o = ((y + y0) * W + x) * 4, t = (y + 1) * W1 + (x + 1) * 3;
        r += img.data[o]; g += img.data[o + 1]; b += img.data[o + 2];
        I[t] = I[t - W1] + r; I[t + 1] = I[t - W1 + 1] + g; I[t + 2] = I[t - W1 + 2] + b;
      }
    }
    return function grid(cx, cy, w, gw, gh, out) {
      const h = w * ASPECT, left = cx - w / 2, top = cy - h / 2 - y0;
      if (left < 0 || top < 0 || left + w > W || top + h > H) return false;
      let k = 0;
      for (let j = 0; j < gh; j++) {
        const ya = Math.round(top + (j * h) / gh), yb = Math.min(H, Math.max(ya + 1, Math.round(top + ((j + 1) * h) / gh)));
        for (let i = 0; i < gw; i++) {
          const xa = Math.round(left + (i * w) / gw), xb = Math.min(W, Math.max(xa + 1, Math.round(left + ((i + 1) * w) / gw)));
          const inv = 1 / ((yb - ya) * (xb - xa)), a = xa * 3, b = xb * 3, ra = ya * W1, rb = yb * W1;
          for (let c = 0; c < 3; c++) out[k++] = (I[rb + b + c] - I[ra + b + c] - I[rb + a + c] + I[ra + a + c]) * inv;
        }
      }
      return true;
    };
  }

  function cardFeature(img) {
    const n = GW * GH, s = new Float64Array(n * 3), al = new Float64Array(n), cnt = new Float64Array(n);
    for (let y = 0; y < img.height; y++) {
      const gy = Math.min(GH - 1, Math.floor((y * GH) / img.height));
      for (let x = 0; x < img.width; x++) {
        const k = gy * GW + Math.min(GW - 1, Math.floor((x * GW) / img.width)), o = (y * img.width + x) * 4, a = img.data[o + 3] / 255;
        for (let c = 0; c < 3; c++) s[k * 3 + c] += img.data[o + c] * a;
        al[k] += a; cnt[k]++;
      }
    }
    const f = [], a = [];
    for (let k = 0; k < n; k++) {
      for (let c = 0; c < 3; c++) f.push(al[k] > 0 ? Math.round(s[k * 3 + c] / al[k]) : 0);
      a.push(cnt[k] ? Math.round((al[k] / cnt[k]) * 255) : 0);
    }
    return { f, a };
  }

  function b64ToBytes(s) {
    if (typeof Buffer !== 'undefined') return Uint8Array.from(Buffer.from(s, 'base64'));
    const bin = atob(s), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function pack(count, cells) {
    return { T: new Float32Array(count * cells * 3), M: new Float32Array(count * cells), N: new Float32Array(count), cells };
  }
  function putTemplate(p, i, rgb, mask, minCells) {
    const C = p.cells, o = i * C * 3;
    let n = 0, s = 0, ss = 0;
    for (let k = 0; k < C; k++) if (mask[k]) { n++; s += rgb[k * 3] + rgb[k * 3 + 1] + rgb[k * 3 + 2]; }
    if (n < minCells) return false;
    const mean = s / (n * 3);
    for (let k = 0; k < C; k++) {
      p.M[i * C + k] = mask[k];
      for (let c = 0; c < 3; c++) { const d = mask[k] ? rgb[k * 3 + c] - mean : 0; p.T[o + k * 3 + c] = d; ss += d * d; }
    }
    const inv = ss > 1 ? 1 / Math.sqrt(ss) : 0;
    for (let j = 0; j < C * 3; j++) p.T[o + j] *= inv;
    p.N[i] = n;
    return true;
  }

  const cache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function prepare(index) {
    if (cache && cache.has(index)) return cache.get(index);
    if (!index || !Array.isArray(index.icons)) throw new Error('カードの索引が無い(data/icon_index.json)');
    if (index.kind !== 'card' || index.gw !== GW || index.gh !== GH) {
      throw new Error('カードの索引の形が古い(node tools/build_icon_index.js で作り直す)');
    }
    const n = index.icons.length, F = GW * GH, C = CW * CH;
    const fine = pack(n, F), coarse = pack(n, C), base = [];
    const mask = new Uint8Array(F), cm = new Uint8Array(C), crgb = new Float32Array(C * 3);
    let i = 0;
    for (const ic of index.icons) {
      const f = b64ToBytes(ic.f), a = b64ToBytes(ic.a);
      for (let k = 0; k < F; k++) {
        const row = Math.floor(k / GW);
        mask[k] = row >= EDGE && row < GH - EDGE && a[k] >= OPAQUE * 255 ? 1 : 0;
      }
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
        const q = y * CW + x;
        let m = 0; const s = [0, 0, 0];
        for (const k of [2 * y * GW + 2 * x, 2 * y * GW + 2 * x + 1, (2 * y + 1) * GW + 2 * x, (2 * y + 1) * GW + 2 * x + 1]) {
          if (!mask[k]) continue;
          m++; for (let c = 0; c < 3; c++) s[c] += f[k * 3 + c];
        }
        cm[q] = m >= 3 ? 1 : 0;
        for (let c = 0; c < 3; c++) crgb[q * 3 + c] = m ? s[c] / m : 0;
      }
      if (!putTemplate(fine, i, f, mask, MIN_CELLS) || !putTemplate(coarse, i, crgb, cm, 4)) continue;
      base.push(ic.base != null ? ic.base : ic.id);
      i++;
    }
    const p = { n: i, base, fine, coarse };
    if (cache) cache.set(index, p);
    return p;
  }

  function ncc(p, i, v, vs, vq) {
    const C = p.cells, D = C * 3, to = i * D, mo = i * C;
    let dot = 0, sv = 0, sq = 0;
    for (let j = 0; j < D; j++) dot += v[j] * p.T[to + j];
    for (let k = 0; k < C; k++) { const m = p.M[mo + k]; sv += m * vs[k]; sq += m * vq[k]; }
    const va = sq - (sv * sv) / (3 * p.N[i]);
    return va > 100 ? dot / Math.sqrt(va) : 0;
  }
  function sums(v, vs, vq) {
    for (let k = 0; k < vs.length; k++) {
      const a = v[k * 3], b = v[k * 3 + 1], c = v[k * 3 + 2];
      vs[k] = a + b + c; vq[k] = a * a + b * b + c * c;
    }
  }

  function likeness(p, i, j) {
    const C = p.cells;
    let n = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0;
    for (let k = 0; k < C; k++) {
      if (!p.M[i * C + k] || !p.M[j * C + k]) continue;
      n += 3;
      for (let c = 0; c < 3; c++) {
        const a = p.T[(i * C + k) * 3 + c], b = p.T[(j * C + k) * 3 + c];
        x += a; y += b; xx += a * a; yy += b * b; xy += a * b;
      }
    }
    if (n < 0.6 * 3 * Math.min(p.N[i], p.N[j])) return 0;
    const v = (xx - (x * x) / n) * (yy - (y * y) / n);
    return v > 0 ? (xy - (x * y) / n) / Math.sqrt(v) : 0;
  }

  function detail(p, i, v) {
    const C = p.cells, B = 4;
    let xx = 0, yy = 0, xy = 0;
    for (let by = 0; by < GH; by += B) for (let bx = 0; bx < GW; bx += B) for (let c = 0; c < 3; c++) {
      let n = 0, sx = 0, sy = 0, qx = 0, qy = 0, q = 0;
      for (let y = by; y < by + B; y++) for (let x = bx; x < bx + B; x++) {
        const k = y * GW + x;
        if (!p.M[i * C + k]) continue;
        const a = v[k * 3 + c], b = p.T[(i * C + k) * 3 + c];
        n++; sx += a; sy += b; qx += a * a; qy += b * b; q += a * b;
      }
      if (n) { xx += qx - (sx * sx) / n; yy += qy - (sy * sy) / n; xy += q - (sx * sy) / n; }
    }
    return xx * yy > 0 ? xy / Math.sqrt(xx * yy) : 0;
  }

  function detectEnemies(img, index, opts) {
    const o = Object.assign({}, DEFAULTS, opts || {});
    if (!img || !(img.width > 0) || !(img.height > 0) || !img.data || img.data.length !== img.width * img.height * 4) {
      throw new Error('画像の形が違う({width, height, data: RGBA})');
    }
    const P = prepare(index);
    const u = img.width / o.baseWidth, half = (o.cardWidth * ASPECT * u) / 2;
    const ys = [o.centerY * u, (o.centerY / o.baseHeight) * img.height];
    const from = Math.max(Math.min(...ys) - o.slackY * u, half + 1), to = Math.min(Math.max(...ys) + o.slackY * u, img.height - half - 1);
    if (P.n === 0 || !(to >= from)) return [];
    const grid = makeSampler(img, Math.max(0, Math.floor(from - half * 1.2)), Math.min(img.height, Math.ceil(to + half * 1.2)));
    const cv = new Float32Array(CW * CH * 3), cs = new Float32Array(CW * CH), cq = new Float32Array(CW * CH);
    const fv = new Float32Array(GW * GH * 3), fs = new Float32Array(GW * GH), fq = new Float32Array(GW * GH);

    const found = [];
    for (const cx of o.centers) {
      const bestV = new Float32Array(P.n).fill(-1), bestY = new Float32Array(P.n);
      for (let y = from; y <= to; y += o.stepY * u) {
        if (!grid(cx * u, y, o.cardWidth * u, CW, CH, cv)) continue;
        sums(cv, cs, cq);
        for (let i = 0; i < P.n; i++) {
          const v = ncc(P.coarse, i, cv, cs, cq);
          if (v > bestV[i]) { bestV[i] = v; bestY[i] = y; }
        }
      }
      const near = Array.from(bestV.keys()).sort((a, b) => bestV[b] - bestV[a]).slice(0, 60);
      const at = (i, x, y, w) => {
        if (!grid(x, y, w, GW, GH, fv)) return -1;
        sums(fv, fs, fq);
        return ncc(P.fine, i, fv, fs, fq);
      };
      let top = null;
      for (let r = 0; r < near.length; r++) {
        if (r === 12 && top) break;
        const i = near[r];
        let c = { i, x: cx * u, y: bestY[i], w: o.cardWidth * u };
        c.v = at(i, c.x, c.y, c.w);
        for (let st = 8 * u; st >= 1.5 * u; st /= 2) {
          for (let guard = 0; guard < 5; guard++) {
            let b = c;
            for (const [mx, my, mw] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
              const q = { i, x: c.x + mx * st, y: c.y + my * st, w: c.w + mw * st };
              if (Math.abs(q.x - cx * u) > 20 * u || Math.abs(q.w - o.cardWidth * u) > 16 * u) continue;
              q.v = at(i, q.x, q.y, q.w);
              if (q.v > b.v) b = q;
            }
            if (b === c) break;
            c = b;
          }
        }
        at(i, c.x, c.y, c.w);
        c.detail = detail(P.fine, i, fv);
        const small = P.fine.N[i] < o.smallCells;
        if (c.v < (small ? o.smallScore : o.minScore) || c.detail < (small ? o.smallDetail : o.minDetail)) continue;
        if (!top || c.v > top.v) top = c;
      }
      if (!top) continue;
      at(top.i, top.x, top.y, top.w);
      const all = new Float32Array(P.n);
      const a = top.i;
      let b = -1;
      const weak = new Uint8Array(P.n);
      for (let i = 0; i < P.n; i++) {
        all[i] = ncc(P.fine, i, fv, fs, fq);
        const small = P.fine.N[i] < o.smallCells;
        if (i !== a && (small ? all[i] < o.smallScore || detail(P.fine, i, fv) < o.smallDetail : all[a] - all[i] < o.minMargin && detail(P.fine, i, fv) < o.minDetail)) weak[i] = 1;
      }
      for (let i = 0; i < P.n; i++) if (!weak[i] && P.base[i] !== P.base[a] && (b < 0 || all[i] > all[b])) b = i;
      const alike = new Set();
      let rival = -1; // 絵で見分けられるはずの別のキャラのうち一番近い物
      for (let i = 0; i < P.n; i++) {
        if (P.base[i] === P.base[a] || all[i] < 0.5 * all[a]) continue;
        const close = all[a] - all[i] < o.minMargin;
        if (!close && P.fine.N[i] >= o.smallCells) continue;
        if (likeness(P.fine, a, i) >= o.sameArt) alike.add(P.base[i]);
        else if (!close || weak[i]) continue;
        else rival = i;
      }
      let id = P.base[a];
      if (o.prefer && !o.prefer.includes(id)) {
        const p = [...alike].filter((x) => o.prefer.includes(x));
        if (p.length === 1) { alike.delete(p[0]); alike.add(id); id = p[0]; }
      }
      const h = { id, score: all[a], margin: b < 0 ? 1 : all[a] - all[b], second: b < 0 ? null : P.base[b], alike: [...alike], detail: top.detail, x: top.x, y: top.y };
      if (rival < 0) found.push(h);
    }
    const kept = [];
    for (const h of found.sort((p, q) => q.score - p.score)) {
      if (kept.length < o.maxEnemies && kept.every((k) => Math.abs(k.x - h.x) > o.cardWidth * u * 0.8)) kept.push(h);
    }
    kept.sort((p, q) => p.x - q.x);
    return o.details ? kept : kept.map((h) => h.id);
  }

  const api = { detectEnemies, cardFeature, DETECT_GRID: [GW, GH], DETECT_DEFAULTS: DEFAULTS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    globalThis.YK = globalThis.YK || {};
    Object.assign(globalThis.YK, api);
  }
})();
(function () {
  'use strict';

  const OWNED_KEY = 'yurugari.owned';

  function serializeOwned(ids) {
    return JSON.stringify(cleanIds(ids));
  }

  function parseOwned(text) {
    if (typeof text !== 'string' || text.trim() === '') return [];
    let v;
    try {
      v = JSON.parse(text);
    } catch (e) {
      return [];
    }
    return cleanIds(v);
  }

  function cleanIds(ids) {
    if (!Array.isArray(ids)) return [];
    const set = new Set();
    for (const x of ids) if (Number.isInteger(x)) set.add(x);
    return [...set].sort((a, b) => a - b);
  }

  function loadOwned(storage) {
    try {
      return parseOwned(storage ? storage.getItem(OWNED_KEY) : null);
    } catch (e) {
      return [];
    }
  }
  function saveOwned(storage, ids) {
    try {
      if (!storage) return false;
      storage.setItem(OWNED_KEY, serializeOwned(ids));
      return true;
    } catch (e) {
      return false;
    }
  }

  const api = { OWNED_KEY, serializeOwned, parseOwned, loadOwned, saveOwned };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    globalThis.YK = globalThis.YK || {};
    Object.assign(globalThis.YK, api);
  }
})();
(function () {
  'use strict';
  const ALIAS_ID_BASE = 10000000;
  globalThis.YK.dedupe = function dedupe(characters) {
  const byId = new Map();
  for (const raw of characters) {
    if (!raw || raw.id == null) continue;
    if (!byId.has(raw.id)) byId.set(raw.id, []);
    byId.get(raw.id).push(raw);
  }
  const bases = [];
  const aliases = [];
  for (const [id, rows] of byId) {
    const bi = Math.max(0, rows.findIndex((r) => r.skinId == null));
    const skinIds = rows.filter((r) => r.skinId != null).map((r) => r.skinId);
    const { skinId: _s, ...base } = rows[bi];
    bases.push({ ...base, skinIds });
    let k = 0;
    rows.forEach((r, i) => {
      if (i === bi) return;
      k++;
      const { skinId, ...rest } = r;
      aliases.push({ ...rest, id: skinId != null ? skinId : ALIAS_ID_BASE * k + id, aliasOf: id, skinIds: [] });
    });
  }
  const out = bases.concat(aliases);
  const seen = new Set();
  for (const c of out) {
    if (seen.has(c.id)) throw new Error(`id が重なった: ${c.id}`);
    seen.add(c.id);
  }
  return out;
};
})();
