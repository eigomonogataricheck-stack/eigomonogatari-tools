/* 対戦のデッキ選び(#page-deckpick)の画面。動画 → 10デッキを読んで、足した時刻つきで1試合ずつ記録 → 「デッキ」を開くと計算して5デッキ。読み違いは後から直せる。条件はイベント設定の日程ごと、持っているキャラは assets.js。
 * 読み取り = deckpick-media.js(係 deckpick-read-worker.js)、計算 = deckpick-calc.js(相性AIが候補を出す)・deckpick-search.js(ふるって決める)・dojo-worker.js(仮想対戦)。どちらもこの端末の中だけで動き、外へは何も送らない。
 * 推測・計算の頼み方は 03_仮想対戦/本体/web/deck_finder_pub(df_core.js・df_calc.js)と同じ。id・クラスは dp-、保存キーは eigoDeckpick… */
(function () {
  'use strict';
  const VER = '20261223-dp15', KEY = 'eigoDeckpickState';
  const SLOTS = ['top_1', 'top_2', 'top_3', 'top_4', 'top_5', 'bottom_1', 'bottom_2', 'bottom_3', 'bottom_4', 'bottom_5'], seatName = s => (s[0] === 't' ? '上' : '下') + s.slice(-1);
  const SHIBARI = [['全', null], ['火', ['火']], ['水', ['水']], ['風', ['風']], ['火水', ['火', '水']], ['水風', ['水', '風']], ['火風', ['火', '風']]], BANDS = [150, 220, 350, 500];   // BANDS = 使用率のデータを分けているコストの境
  const TYPES = ['none', 'atk_up', 'multi_attack', 'all_attack', 'shield', 'heal', 'revive', 'color_change', 'shorten', 'delay', 'cover', 'cover_leader'], ATTRS = ['火', '水', '風'];
  /* scenes・cap = 相性AIが候補を出すときの探す量と秒数。top = 仮想対戦に回す候補の数(相性AIの点の上から。広げると、少ない試合での偶然の勝ちを拾って弱くなる)、per = 候補1つを軽い操作AIで戦わせる数、last・full = 試合の範囲(新しい4・8・16・全部)ごとに、最新の操作AIで比べるデッキの数と試合数 */
  const LEVELS = { low: { name: '低', scenes: 1, plan: { top: 16, add: 16, last: 5, tries: 1 } }, mid: { name: '中', scenes: 4000, cap: 45, plan: {} }, high: { name: '高', scenes: 16000, plan: { light: 4, full: 1, check: 2, last: 7 } }, ultra: { name: '超高', scenes: 64000, plan: { light: 8, full: 2, check: 4, last: 8 } } };
  const ORDER = ['low', 'mid', 'high', 'ultra'], DAY_MIN = 8, MAX_MATCH = 300, CALC_MATCH = 60;   // 記録は300試合まで、計算は新しい60試合まで
  const el = id => document.getElementById('dp-' + id), LV_NL = 16, pyRound = x => { const f = Math.floor(x), d = x - f; return d < .5 ? f : d > .5 ? f + 1 : f % 2 === 0 ? f : f + 1 };
  function h(tag, attrs, kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v) } for (const c of [].concat(kids == null ? [] : kids)) if (c != null) e.append(c); return e }
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === 'object' ? v : d } catch { return d } };
  const TP = window.ToolParts, NO_RESULT = '', tile = (id, o) => TP.tile(CH.get(id), o);   // ゆる狩デッキと共通の部品
  const MINE = 1e6; let team = null, go = null, CH = null, ROSTER = [], BYID = new Map(), LBMAX = {}, ENV = null, S = null, OWN = {}, cur = 0, edit = null, busy = null, file = null, fileMatch = null, crop = null, last = null, ranKey = '';

  /* ---------- 記録 ---------- */
  const blank = self => ({ t: Date.now(), self: self || S.self, decks: Object.fromEntries(SLOTS.map(s => [s, []])), q: {} });
  const int = (x, d) => Number.isFinite(+x) && +x > 0 ? Math.trunc(+x) : d, okSh = v => SHIBARI.some(x => x[0] === v) ? v : '全', date = v => /^\d{4}-\d\d-\d\d$/.test(v) ? v : '';
  const str = (x, n) => String(x || '').slice(0, n);
  const RARES = ['N', 'R', 'CR', 'ZR', 'MZR', '伝'], readSlotf = l => [0, 1, 2, 3, 4].map(i => { const f = Array.isArray(l) && l[i] || {}, t = v => /^\d+$/.test(v) ? String(v) : '', r = v => RARES.includes(v) ? v : ''; return { tmin: t(f.tmin), tmax: t(f.tmax), rmin: r(f.rmin), rmax: r(f.rmax) } });
  const newDay = (o = {}) => ({ id: o.id ?? Date.now(), cap: Math.min(999, int(o.cap, 220)), sh: okSh(o.sh), matches: o.matches || [], ...(o.date ? { date: date(o.date), land: str(o.land, 20), rule: str(o.rule, 120) } : {}), ...(Array.isArray(o.theme) ? { theme: o.theme } : {}) });   // date・land・rule・theme(日替わりの補正キャラ)は公式の告知から入れた日程だけ
  const newEvent = (o = {}) => ({ name: String(o.name || '').slice(0, 40) || 'イベント', start: date(o.start), end: date(o.end), theme: o.theme || [], ok: date(o.ok), days: o.days || [newDay()], day: o.day || 0, ...(o.src ? { src: str(o.src, 200), link: /^https:\/\/eigomonogatari\.com\//.test(o.link) ? o.link : '', mod: str(o.mod, 30), miss: (o.miss || []).map(x => str(x, 60)), auto: !!o.auto, mine: !!o.mine } : {}) });   // src = 公式の告知の名前、auto = 自動で入れた、mine = 人が直した
  function readMatches(list, self) {   // self = 前の形(席が全体で1つ)の値。試合に席が無ければ引き継ぐ
    const out = []; for (const m of Array.isArray(list) ? list.slice(-MAX_MATCH) : []) { const b = blank(m && SLOTS.includes(m.self) ? m.self : self); b.t = int(m && m.t, 0); if (m && m.ok === true) b.ok = true; for (const s of SLOTS) { const d = m && m.decks && m.decks[s]; if (Array.isArray(d)) b.decks[s] = d.slice(0, 5).map(id => CH.has(id) ? id : null); const q = m && m.q && m.q[s]; if (Array.isArray(q)) b.q[s] = q.slice(0, 5).map(a => Array.isArray(a) ? a.filter(id => CH.has(id)) : 0) } out.push(b) } return out;
  }
  function loadState() {
    const v = read(KEY, {}), self = SLOTS.includes(v.self) ? v.self : 'bottom_1', ids = l => (Array.isArray(l) ? l : []).filter(id => CH.has(id)), at = (i, l) => Math.min(l.length - 1, Math.max(0, Math.trunc(+i) || 0));
    // 前の形(条件と試合が1組だけ)は、最初のイベントの日程1にする
    const evs = Array.isArray(v.events) && v.events.length ? v.events : [{ name: 'イベント1', theme: v.theme, days: [{ id: 0, cap: v.cap, sh: v.sh, matches: v.matches }] }];
    S = { v: 2, news: int(v.news, 0), gone: (Array.isArray(v.gone) ? v.gone : []).slice(-50), self, slotf: readSlotf(v.slotf), pool: v.pool === 'own' ? 'own' : 'all', level: LEVELS[v.level] ? v.level : 'mid', ev: at(v.ev, evs), events: evs.map(e => { e = e || {}; const days = (Array.isArray(e.days) && e.days.length ? e.days : [{}]).map(d => newDay({ ...d, matches: readMatches(d && d.matches, self), theme: d && d.theme ? ids(d.theme) : null })); return newEvent({ ...e, theme: ids(e.theme), days, day: at(e.day, days) }) }) };
    // 計算と画面は、いつも「今の日程」の条件・試合を S.cap などで読む(保存には入らない)
    for (const k of ['cap', 'sh', 'matches']) Object.defineProperty(S, k, { get: () => day()[k], set: x => { day()[k] = x } }); Object.defineProperty(S, 'theme', { get: () => day().theme || event().theme, set: x => { (day().theme ? day() : event()).theme = x } });
    syncOwn(); cur = Math.max(0, S.matches.length - 1);
  }
  const event = () => S.events[S.ev], day = () => event().days[event().day], syncOwn = () => { OWN = CharaAssets.all() };
  const recent = () => S.matches.slice(-CALC_MATCH);
  const when = t => { if (!t) return '時刻なし'; const d = new Date(t), p = x => String(x).padStart(2, '0'); return `${d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '/'}${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}` };   // 動画を足した時刻
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { say('save', '保存できませんでした'); return false } };
  const save = () => put(KEY, S), say = (id, t) => { el(id).textContent = t };
  const count = d => d.filter(x => x != null).length, full = d => d.length === 5 && d.every(x => x != null), match = () => S.matches[cur] || null;
  const doubts = m => SLOTS.reduce((a, s) => a + (m.q[s] || []).filter(Boolean).length, 0);

  /* ---------- 計算用のデータ(凸ごとの HP・攻撃) ---------- */
  const LB_LV = { 4: 40, 5: 50, 6: 60, 7: 99 }, fits = new Map(), lbMax = c => (LBMAX[c.id] && c.lhp != null && c.lpw != null ? LBMAX[c.id] : 0), lbCap = (lv, k) => Math.trunc(lv * (1 + .2 * k)), lbStat = (max, lv, cap) => { const b = Math.floor(max / 2); return b + Math.floor((max - b) * (cap - 1) / (lv - 1)) };
  function lbFit(c) { if (fits.has(c.id)) return fits.get(c.id); const n = lbMax(c); let fit = 0; for (const lv of [LB_LV[n], 99, 60, 50, 40, 30, 20]) { if (!lv) continue; const cap = lbCap(lv, n); if (lbStat(c.hp, lv, cap) === c.lhp && lbStat(c.pw, lv, cap) === c.lpw) { fit = lv; break } } fits.set(c.id, fit); return fit }
  function lbValue(c, key, k) { const n = lbMax(c), base = key === 'hp' ? c.hp : c.pw, top = key === 'hp' ? c.lhp : c.lpw, lv = lbFit(c); return lv ? lbStat(base, lv, lbCap(lv, k)) : Math.round(base + (top - base) * k / n) }
  let dataP = null;
  function encode(c) {
    const mask = a => (a || []).reduce((m, x) => m | (1 << ATTRS.indexOf(x)), 0), e = c.skill ? c.skill.effects[0] : null, key = !e ? 'none' : e.type === 'cover' && e.to_leader ? 'cover_leader' : e.type;
    const amt = !e ? 0 : e.bonus != null ? e.bonus * 100 : e.cut != null ? e.cut * 100 : e.rate != null ? e.rate * 100 : e.hp_rate != null ? e.hp_rate * 100 : e.hits ?? e.amount ?? 0, sc = !e ? 0 : e.scope === 'self' ? 0 : e.scope === 'leader' ? 3 : e.attr ? 2 : 1;
    return [c.cost, mask(c.attrs), c.hp, c.power, c.skill ? c.skill.turn : 0, TYPES.indexOf(key), sc, e && e.attr ? ATTRS.indexOf(e.attr) + 1 : 0, e && e.vs_attr ? ATTRS.indexOf(e.vs_attr) + 1 : 0, Math.round(amt * 100) / 100, e ? e.turns ?? 1 : 0, e && e.to ? mask(e.to) : 0, e && e.to_leader ? 1 : 0].map(x => Math.max(-32768, Math.min(32767, Math.round(x))));
  }
  function featOf(r, k, theme) {
    const n = lbMax(r); let hp, pw;
    if (n && k != null && k < n) { hp = lbValue(r, 'hp', k); pw = lbValue(r, 'pw', k) } else if (r.lhp != null && r.lpw != null) { hp = r.lhp; pw = r.lpw } else { hp = pyRound(r.hp * 1.6); pw = pyRound(r.pw * 1.6) }
    if (theme) { hp = pyRound(hp * 1.5); pw = pyRound(pw * 1.5) } return encode({ cost: r.cost, attrs: r.attrs, hp, power: pw, skill: r.sk || null });
  }
  const loadCalc = () => dataP || (dataP = (async () => {
    const get = async f => { const r = await fetch('deckpick/calc/' + f + '?v=' + VER); if (!r.ok) throw new Error('計算の部品を読めません(' + r.status + ')'); return r.json() };
    const [c, e] = await Promise.all([get('chars.json'), get('env_decks.json'), ...['battle-roster.js?v=20261121-ai8', 'dojo-engine.js?v=20261225-kz3', 'deckpick-calc.js?v=20261226-my1', 'deckpick-search.js?v=20261226-ks2'].map(f => loadScriptOnce(f))]);
    DeckpickCalc.getStore = () => ({ ver: 1, events: [{ name: 'サイト', theme: S.theme, days: [{ cap: S.cap, sh: S.sh, matches: [] }] }], cur: { ev: 0, day: 0 }, own: OWN, opts: { self: S.self, pool: S.pool } });
    const mine = chars.filter(x => isMyChar(x.id));   // 図鑑の「新キャラ」で足したキャラも、同じ表に入れて計算する
    if (mine.length) { for (const f of ['battle-models.js?v=20261121-ai8', 'battle-compat.js?v=20261121-ai8']) await loadScriptOnce(f); DeckpickCalc.extra = window.zukanToRoster({ characters: mine }); }
    ROSTER = c.concat(DeckpickCalc.extra); BYID = new Map(ROSTER.map(r => [r.id, r])); ENV = e;
  })().catch(e => { dataP = null; throw e }));

  /* ---------- 見えていないキャラの推測(df_core.js と同じ) ---------- */
  const allowOf = sh => (SHIBARI.find(x => x[0] === sh) || SHIBARI[0])[1], okAttr = (r, a) => !a || r.attrs.some(x => a.includes(x)), bandOf = cap => { const i = BANDS.findIndex(x => x >= cap); return i < 0 ? 3 : i };
  function pools(ms, skip) {
    const f = [], env = [], part = [], allow = allowOf(S.sh), v = ENV.variants && ENV.variants[0];
    for (const m of ms) { if (m !== skip) for (const s of SLOTS) if (full(m.decks[s])) f.push({ ids: m.decks[s], w: 1 }); for (const s of SLOTS) if (count(m.decks[s])) part.push({ ids: m.decks[s], w: 1 }) }
    // 使用率のデッキ。上限が半端な数字で1つも残らないときは、下のコスト帯 → 全部の帯 → 上限を超える物も入れて安い順に40、と広げる
    const E = (v && v.envs) || {}, costOf = ids => ids.reduce((a, id) => a + BYID.get(id).cost, 0), take = (keys, cap) => { for (const k of keys) for (const [ids, w] of E[k] || []) { if (ids.length !== 5 || !ids.every(id => BYID.has(id))) continue; const rs = ids.map(id => BYID.get(id)); if (costOf(ids) > cap || rs.filter(r => r.r === '伝').length > 1 || !rs.every(r => okAttr(r, allow))) continue; env.push({ ids, w }) } return env.length };
    let b = bandOf(S.cap); while (b >= 0 && !take(['0,' + b], S.cap)) b--; if (!env.length && !take(Object.keys(E), S.cap) && take(Object.keys(E), Infinity)) { env.sort((x, y) => costOf(x.ids) - costOf(y.ids)); env.length = Math.min(40, env.length) }
    return { full: f, env, part };
  }
  function infer(known, s, P) {
    const dist = list => { const m = new Map(); let t = 0; for (const d of list) { const id = d.ids[s]; if (id == null || known.includes(id)) continue; m.set(id, (m.get(id) || 0) + d.w); t += d.w } return t > 0 ? [...m].map(([id, w]) => [id, w / t]).sort((a, b) => b[1] - a[1]) : null };
    for (const pool of [P.full, P.env]) {
      if (!pool.length) continue; if (!count(known)) { const r = dist(pool); if (r) return r; continue }
      let best = 0; const sc = pool.map(d => { let x = 0; known.forEach((id, i) => { if (id == null) return; x += d.ids[i] === id ? 2 : d.ids.includes(id) ? 1 : 0 }); if (x > best) best = x; return x });
      if (best > 0) { const r = dist(pool.filter((d, i) => sc[i] === best)); if (r) return r }
    }
    return dist(P.part.filter(d => d.ids[s] != null)) || dist(P.env) || [];
  }
  const fill = (dk, P) => { const ids = []; for (let i = 0; i < 5; i++) { if (dk[i] != null && BYID.has(dk[i])) { ids.push(dk[i]); continue } const g = infer(dk, i, P).find(([id]) => BYID.has(id) && !ids.includes(id) && !dk.includes(id)); if (!g) return null; ids.push(g[0]) } return ids };
  const seen = m => SLOTS.some(s => s !== m.self && count(m.decks[s])), seat = m => SLOTS.indexOf(m.self);
  const gamesOf = () => recent().filter(seen).map(m => { const P = pools(recent(), m), d = SLOTS.map(s => fill(m.decks[s], P)); return d.every(Boolean) ? { d, seat: seat(m) } : null }).filter(Boolean);
  function dayGames() {   // 入れた試合はどれも終わった試合。推測はその試合までの記録だけ(8試合目までは最初の8試合)
    const out = [], ms = recent(), few = ms.filter(seen).length < DAY_MIN; ms.forEach((m, k) => { if (!seen(m)) return; const P = pools(ms.slice(0, Math.max(k + 1, DAY_MIN)), m); if (!few) P.env = []; const d = SLOTS.map(s => s === m.self ? [] : fill(m.decks[s], P)); if (d.every(Boolean)) out.push({ d, seat: seat(m) }) }); return out;
  }

  /* ---------- 計算 ---------- */
  const ended = () => { const E = event(); return !!E.src && E.end < DeckpickNews.today() }, lvKey = () => ended() || S.level === 'low' ? S.level : 'mid',   // 「高」「超高」は、公式の日程が終わったイベントだけ
    calcing = () => !!busy && busy.kind === 'calc';
  const keyOf = () => JSON.stringify([S.ev, event().day, S.cap, S.sh, S.theme, S.slotf, S.pool, S.level, S.pool === 'own' ? OWN : 0, S.matches.map(m => [m.self, m.decks])]);
  const quit = () => { if (calcing()) { busy.stop = busy.quiet = true; DeckpickCalcCancel() } };   // 条件や動画が変わったので、今の計算を捨てる
  const idle = async () => { quit(); while (calcing()) await sleep(50) };
  function stale() { if (keyOf() === ranKey) return; if (calcing()) quit(); else if (last) resetRes() }   // 「デッキ」を開いたとき、試合か条件が前の計算と違えば、前の結果を消す。計算は「デッキを探す」を押したときだけ始める
  const sleep = ms => new Promise(r => setTimeout(r, ms)), post = async (p, b) => { const r = await DeckpickCalc.fetch(p, { method: 'POST', body: JSON.stringify(b) }); if (!r.ok) throw new Error(await r.text()); return r.json() };
  /* 仮想対戦の係(dojo-worker.js)。play(試合の一覧, 最新の操作AIか, 1つ終わるごとに呼ぶ関数) → A側の点の一覧 */
  function crew(roster) {
    const n = Math.max(1, Math.min(8, navigator.hardwareConcurrency || 4)), ws = []; let job = null, bad = null;
    const give = w => { if (!job || !w.ok || w.at != null || job.next >= job.J.length) return; w.at = job.next; const k = job.full ? 1 : 4; w.k = Math.min(k, job.J.length - job.next); job.next += w.k; w.postMessage({ games: job.J.slice(w.at, w.at + w.k), full: job.full }) };
    const die = m => { bad = new Error(m); if (job) job.ng(bad) };
    for (let i = 0; i < n; i++) { const w = new Worker('dojo-worker.js?v=20261226-hy2'); ws.push(w); w.onerror = () => die('計算の係を起動できません'); w.onmessage = ({ data: r }) => { if (r.err) return die(r.err); if (r.ready) { w.ok = true; return give(w) } const at = w.at, k = w.k; w.at = null; r.v.forEach((v, q) => { job.out[at + q] = v }); job.left -= k; job.tick(k); if (!job.left) { const j = job; job = null; j.yes(j.out) } else give(w) }; w.postMessage({ roster }) }
    return { play: (J, full, tick) => new Promise((yes, ng) => { if (bad) return ng(bad); job = { J, full, tick, yes, ng, out: [], next: 0, left: J.length }; ws.forEach(give) }), end: () => { ws.forEach(w => w.terminate()); if (job) job.ng(new DOMException('中止しました', 'AbortError')); job = null } };
  }
  /* 戦わせた試合ごとの点(次の計算で使い回す。今の日程の分だけ、新しい150デッキ)。作り直せる物なので、データ移行には入れない名前にする */
  const MEMO = 'dpGameMemo', AIVER = 'w31fast/v5fix18';
  function memoOf() {
    const id = JSON.stringify([S.ev, event().name || '', S.events.length, event().day, AIVER]); let m = null; try { m = JSON.parse(localStorage.getItem(MEMO)) } catch {} if (!m || m.id !== id || !m.d) m = { id, d: {} };
    const save = () => { const L = Object.entries(m.d).sort((a, b) => b[1].t - a[1].t).slice(0, 150); try { localStorage.setItem(MEMO, JSON.stringify({ id, d: Object.fromEntries(L) })) } catch { try { localStorage.removeItem(MEMO) } catch {} } }; return { memo: m, save };
  }
  const SPEED = { 4: '超速い', 8: '速い', 12: 'ふつう', 16: '遅い' };   // 環境の変わる速さ = 新しい何試合を見るか
  async function run() {
    if (busy) return; const me = busy = { kind: 'calc', stop: false }; ranKey = keyOf(); last = null; foldCond(false); lockUI(); el('results').replaceChildren(TP.empty('計算中')); drawBoard();
    const alive = () => { if (me.stop) throw new DOMException('中止しました', 'AbortError') };
    try {
      say('run-status', ''); if (window.DeckpickMedia) DeckpickMedia.cancel(); await loadCalc(); alive();
      const games = gamesOf(), dg = dayGames(), all = S.pool === 'all', own = ROSTER.filter(r => all || OWN[r.id] >= 0), th = new Set(S.theme), L = LEVELS[lvKey()];
      if (!games.length) throw new Error('読み取れたキャラが少なく、計算できません');
      const usable = usableOf(), allow = sfAny() ? S.slotf.map(f => usable.filter(r => sfPass(r, f)).map(r => r.id)) : undefined, none = allow ? allow.findIndex(l => !l.length) : -1;
      if (none >= 0) throw new Error(`枠${none + 1}に合うキャラがいません`); if (usable.length < 5) throw new Error('条件に合うキャラが5体に足りません');
      // 使うキャラ。補正は HP・攻撃 1.5倍、完凸でない自分のキャラは別の番号(MINE を足す)で今の凸の強さにする
      const base = window.zukanToRoster({ characters: chars }), up = c => th.has(c.id) ? { ...c, hp: c.hp * 1.5, pw: c.pw * 1.5, lhp: c.lhp && c.lhp * 1.5, lpw: c.lpw && c.lpw * 1.5 } : c, BY = new Map(base.map(c => [c.id, up(c)])), weak = new Set();
      if (!all) for (const r of own) if (BY.has(r.id) && lbMax(r) && OWN[r.id] < lbMax(r)) { const hp = lbValue(r, 'hp', OWN[r.id]), pw = lbValue(r, 'pw', OWN[r.id]); weak.add(r.id); BY.set(r.id + MINE, { ...up({ ...BY.get(r.id), id: r.id, hp, pw, lhp: hp, lpw: pw }), id: r.id + MINE }) }
      const can = allow ? allow.map(l => new Set(l)) : null, use = new Set(usable.map(r => r.id)), ok = d => d.length === 5 && new Set(d).size === 5 && d.every((id, k) => use.has(id) && BY.has(id) && (!can || can[k].has(id))) && Dojo.cost(d, BY) <= S.cap && d.filter(id => BY.get(id).r === '伝').length <= 1;
      const bar = el('run-bar'), on = (p, n = 1) => { const v = Math.max(n > nth ? 0 : bar.value, Math.min(.99, p)); nth = n; bar.value = v; say('run-pct', `${n > 1 ? n + '回目 ' : ''}${Math.floor(v * 100)}%`) }, AI = .3; let nth = 1; bar.value = 0; say('run-pct', '0%'); el('run-prog').hidden = false;
      // 候補は相性AIが出す(凸の途中のキャラは今の凸の強さで見る)
      const x = {}, ids = own.map(r => r.id); for (const r of own) if (weak.has(r.id)) x[r.id] = featOf(r, OWN[r.id], th.has(r.id));
      /* 枠の指定が無いときは、枠ごとにスキルのターンの幅を決めて候補を出す(1枠目は自由、後ろの枠ほど遅いスキル)。同じ秒数で平均の点 +0.22(7条件×4回、12-26) */
      const BD = [[0, 99], [1, 2], [1, 3], [3, 5], [3, 8]], tl = allow || BD.map(([p, q]) => { const l = usable.filter(r => { const t = BY.get(r.id)?.sk?.turn ?? 0; return t >= p && t <= q }).map(r => r.id); return l.length ? l : usable.map(r => r.id) });
      const { job } = await post('/propose', { ev: 0, day: 0, matches: games, own: ids, x, rule: [S.sh, S.cap, S.theme], allow: tl, limit: 600, games: LV_NL, scenes: Math.max(allow ? 1500 : 4000, L.scenes), wave: false, snap: [], level: lvKey(), cap: L.cap || 0 }), t0 = Date.now(); let d = null, st;
      for (;;) { await sleep(300); alive(); st = await (await DeckpickCalc.fetch('/h10state')).json(); if (st.data) d = st.data; if (st.job !== job) throw new Error('計算が途中で入れ替わりました'); if (!st.running) break; const s = (Date.now() - t0) / 1000; on(AI * Math.max(L.scenes > 1 && d ? Math.min(.95, (d.n_scene || 0) / L.scenes) : 0, 1 - Math.exp(-s / (L.cap ? 20 : 8)))) }
      if (!d || !d.res.length) throw new Error(st.err || 'デッキが見つかりませんでした'); alive(); on(AI);
      const seeds = d.res.map(r => r.ids).filter(ok); if (!seeds.length) throw new Error('条件に合うデッキを組めませんでした');
      const dm = dg.length ? dg : games, dgOk = dm.map(g => ({ seat: g.seat, d: g.d.map((d, k) => k === g.seat ? [] : d) })).filter(g => g.d.every((d, k) => k === g.seat || d.every(id => BY.has(id)))); if (!dgOk.length) throw new Error('読み取れたキャラが少なく、計算できません');
      team = crew([...BY.values()]);
      /* 候補を替える: 1〜2体を、ほかの候補のキャラ(7割)か使えるキャラ全体から、コストが収まってなるべく使い切る物に */
      const rnd = Dojo.random(Date.now() % 1e9), any = a => a[Math.floor(rnd() * a.length)], good = [...new Set(seeds.flat())], everyone = [...use].filter(id => BY.has(id));
      const turn = id => BY.get(id).sk?.turn ?? 0, some = (a, b) => a.length ? a : b, slotOf = L => [0, 1, 2, 3, 4].map(k => { const c = L.filter(id => !can || can[k].has(id)); return some(c.filter(id => DeckpickSearch.fit(k, turn(id))), c) }), goodAt = slotOf(good), allAt = slotOf(everyone);   // fill = 流れから外れた枠を、その枠に合うスキルターンのキャラに替える(整えるときだけ使う。ふだんの change にも使うと点が下がり気味だった)
      const fill = (o, ks) => { const d = o.slice(); ks.forEach(k => { d[k] = null }); for (const k of ks) { const left = S.cap - Dojo.cost(d, BY) - (d.filter(x => x == null).length - 1) * 20; let b = null; for (let t = 0; t < 12; t++) { const L = rnd() < .7 ? some(goodAt[k], allAt[k]) : allAt[k], id = any(L), c = BY.get(id); if (!c || d.includes(id) || c.cost > left) continue; if (b == null || c.cost > BY.get(b).cost) b = id } if (b == null) return null; d[k] = b } return d };
      const change = o => { const d = o.slice(), a = Math.floor(rnd() * 5), ks = rnd() < .5 ? [a] : [a, (a + 1 + Math.floor(rnd() * 4)) % 5]; ks.forEach(k => { d[k] = null }); for (const k of ks) { const left = S.cap - Dojo.cost(d, BY) - (d.filter(x => x == null).length - 1) * 20; let b = null; for (let t = 0; t < 12; t++) { const id = any(rnd() < .7 ? good : everyone), c = BY.get(id); if (d.includes(id) || c.cost > left || (can && !can[k].has(id))) continue; if (b == null || c.cost > BY.get(b).cost) b = id } if (b == null) return null; d[k] = b } return d };
      const tabs = await DeckpickSearch.run({ games: dgOk, ...memoOf(), env: JSON.stringify(S.theme.slice().sort()) + MyChars.mark(), key: d => d.map(id => weak.has(id) ? id + '*' + OWN[id] : isMyChar(id) ? id + '#' + MyChars.mark() : id).join(), seeds, ok, change, turn, fill, rnd, plan: L.plan, play: (J, full, tick) => { alive(); return team.play(J, full, tick) }, mine: d => d.map(id => weak.has(id) ? id + MINE : id), on: (n, p) => on(n > 1 ? p : AI + (1 - AI) * p, n) });
      if (!tabs.length) throw new Error('+0.1に届くデッキがありませんでした'); const out = { tabs: tabs.map(t => ({ name: t.k < dgOk.length ? SPEED[t.k] : '変わらない', rows: t.rows })) };
      alive(); show(out); say('run-status', '');
    } catch (e) { if (e.name !== 'AbortError') console.error(e); say('run-status', me.quiet ? '' : e.name === 'AbortError' ? '中止しました' : e.message || String(e)); } finally { if (busy === me) { DeckpickCalcCancel(); busy = null } if (me.quiet) ranKey = ''; lockUI(); if (!el('results').querySelector('.tp-deck')) el('results').replaceChildren(TP.empty(NO_RESULT)) }
  }
  /* 答えが出たら条件の欄をたたみ、題の横に1行で出す。押すと開く */
  function foldCond(on) {
    const b = el('cond-line'); b.hidden = !last; el('cond-card').classList.toggle('dp-fold', on); b.setAttribute('aria-expanded', String(!on));
    if (last) b.textContent = `${dayText(day())}・${LEVELS[lvKey()].name}${S.pool === 'own' ? '・キャラ資産だけ' : ''}${sfAny() ? '・範囲あり' : ''}`;
  }
  el('cond-line').addEventListener('click', () => foldCond(!el('cond-card').classList.contains('dp-fold')));
  const DeckpickCalcCancel = () => { if (window.DeckpickCalc) DeckpickCalc.fetch('/cancel', { method: 'POST', body: '{}' }).catch(() => {}); if (team) team.end(); team = null; el('run-prog').hidden = true };
  function show(o) {
last = o; last.tabs = o.tabs.map(t => ({ name: t.name, decks: t.rows.map(d => ({ ids: d.ids, pt: sgn(d.mean) })) })); drawBoard(); foldCond(true);
  }
  /* 手順4の答え(deckpick-board.js)に渡す物 */
  function boardOf() {
    const own = S.pool === 'own', lv = id => own && OWN[id] >= 0 && lbOf(CH.get(id)) ? lbName(OWN[id], lbOf(CH.get(id))) + '・' : '';
    return { tabs: last && last.tabs || [], sub: id => `${S.theme.includes(id) ? '補正 ' : ''}${lv(id)}C${CH.get(id).details.cost}` };
  }
  function drawBoard() { if (!S.matches.some(seen)) return; DeckpickBoard.draw(boardOf()); if (!ROSTER.length && go && go.now === 'deck') loadCalc().then(drawBoard).catch(() => {}) }
  const sgn = v => (v >= 0 ? '+' : '') + Number(v).toFixed(2), name = id => (CH.get(id) || {}).name || String(id), icon = id => h('span', { class: 'dp-icon', html: charIconHTML(CH.get(id), { lazy: true, decorative: true }) });

  /* ---------- 読み取り ---------- */
  function addMatch(slots, t, old) {   // old = 同じ動画の読み直し。その試合を置きかえ、時刻はそのまま
    const m = blank(); m.t = t; let over = 0;
    slots.forEach((all, i) => { const s = SLOTS[i], d = m.decks[s], q = [], list = all.slice(); while (list.length > 5) { const weak = list.filter(e => !e.sure).sort((x, y) => x.score - y.score)[0]; if (!weak) break; list.splice(list.indexOf(weak), 1) } for (const e of list) { if (!CH.has(e.id) || d.includes(e.id)) continue; if (d.length >= 5) { over++; continue } d.push(e.id); q.push(e.sure ? 0 : [...new Set([...e.same, ...e.others])].filter(id => id !== e.id && CH.has(id))) } if (q.some(Boolean)) m.q[s] = q });
    const n = SLOTS.reduce((a, s) => a + count(m.decks[s]), 0), i = old ? S.matches.indexOf(old) : -1; if (!n) throw new Error('キャラを読み取れませんでした');
    if (i >= 0) { m.t = old.t; S.matches[i] = m; cur = i } else { S.matches.push(m); if (S.matches.length > MAX_MATCH) S.matches.shift(); cur = S.matches.length - 1 } fileMatch = m; edit = null; save(); drawMatches();
    return over ? '1つの枠に6体以上見えました' : '';
  }
  async function readFile(f, old) {
    if (!f) return; await idle(); if (busy) return; const t0 = Date.now(); let ok = false; if (!old) fileMatch = null; say('added', ''); const ac = new AbortController(), me = busy = { kind: 'read', stop: () => { ac.abort(); DeckpickMedia.cancel() } }; lockUI(); file = f; el('fine-draw').disabled = false; let lock = null, t = 0;
    try {
      await loadScriptOnce('deckpick-media.js?v=' + VER); try { lock = await navigator.wakeLock.request('screen') } catch {}
      const bar = el('bar'), cv = el('view'), onStep = s => say('read-status', s); let r; bar.hidden = false; bar.value = 0;
        const sec = id => { const v = el(id).value.normalize('NFKC').trim(), m = v.match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); return m ? (+m[1] || 0) * 60 + +m[2] : 0 };
        r = await DeckpickMedia.readVideo(file, { crop, from: sec('from'), to: sec('to'), signal: ac.signal, onStep, onFrame(v, at, p, a) {
          const now = performance.now(); if (now - t > 250) { t = now; const f = Math.min(1, 320 / Math.max(v.videoWidth, v.videoHeight)); cv.width = v.videoWidth * f; cv.height = v.videoHeight * f; cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height); cv.hidden = false }
          bar.value = p; if (a) onStep(`読み取り中 ${Math.round(p * 100)}%`);
        } });
      say('added', addMatch(r.slots, t0, old)); say('read-status', ''); ok = true;
    } catch (e) { if (!ac.signal.aborted) console.error(e); say('read-status', ac.signal.aborted ? '中止しました' : e.message || String(e)) } finally { busy = null; el('bar').hidden = true; el('view').hidden = true; if (lock) lock.release().catch(() => {}); lockUI() }
    if (ok) { go('check'); el('views').scrollIntoView({ block: 'nearest' }) }   // 読めたら、その試合のデッキを開いて見せる
  }
  function lockUI() { const r = busy && busy.kind === 'read', c = busy && busy.kind === 'calc'; for (const id of ['video', 'add', 'go-deck', 'del']) el(id).disabled = !!r; el('run').disabled = !!busy; el('event-body').inert = !!r; el('event-lock').hidden = !r; el('again').disabled = !!r || !file; if (go) go.mark(); el('read-stop').hidden = !r; el('stop').hidden = !c }
  /* 範囲を囲む */
  function bindCrop() {
    const cv = el('crop'), box = el('crop-box'); let a = null; const pos = e => { const r = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))] };
    const paint = () => { box.hidden = !crop; if (crop) Object.assign(box.style, { left: crop.x * 100 + '%', top: crop.y * 100 + '%', width: crop.w * 100 + '%', height: crop.h * 100 + '%' }); say('crop-note', '') };
    cv.addEventListener('pointerdown', e => { a = pos(e); cv.setPointerCapture(e.pointerId); e.preventDefault() });
    cv.addEventListener('pointermove', e => { if (!a) return; const b = pos(e); crop = { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) }; paint() });
    const end = () => { if (a && crop && (crop.w < .1 || crop.h < .1)) crop = null; a = null; paint() }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    const draw = async () => { try { await loadScriptOnce('deckpick-media.js?v=' + VER); await DeckpickMedia.preview(file, el('crop-at').value / 100, cv); el('crop-wrap').hidden = false; paint() } catch (e) { say('crop-note', e.message || String(e)) } };
    el('fine-draw').addEventListener('click', draw); el('crop-at').addEventListener('change', () => { if (file && !el('crop-wrap').hidden) draw() }); el('crop-clear').addEventListener('click', () => { crop = null; paint() });
    el('again').addEventListener('click', () => { readFile(file, fileMatch) }); paint();
  }

  /* ---------- 10デッキの確認 ---------- */
  function drawMatches() {
    const m = match(), has = S.matches.some(seen), any = S.matches.length > 0, body = el('match-body'); el('match-card').hidden = !any; el('check-none').hidden = any; for (const id of ['cond-card', 'res-card']) el(id).hidden = !has; el('deck-none').hidden = has; drawBoard(); el('match-card').append(body); body.hidden = !m; el('video-next').hidden = !has; TP.main(el('video'), !has); if (go) go.mark();
    el('log').replaceChildren(...S.matches.map((x, i) => { const on = i === cur, k = doubts(x); return h('li', { class: 'dp-game' + (on ? ' dp-on' : '') }, [h('button', { type: 'button', class: 'dp-game-h', 'data-i': i, 'aria-expanded': String(on), onclick() { cur = on ? -1 : i; edit = null; drawMatches(); el('log').querySelector(`[data-i="${i}"]`).focus() } }, [h('span', { class: 'dp-name' }, when(x.t)), h('span', { class: 'dp-label' }, `自分は${seatName(x.self)}${k ? `・「?」${k}体` : ''}`)])]) }).reverse());
    say('log-count', any ? `${S.matches.length}試合` : ''); if (!m) return; el('self').value = m.self; el('log').querySelector('.dp-on').append(body);
    el('rows').replaceChildren(...['上のチーム', '下のチーム'].map((t, g) => h('div', { class: 'dp-side', role: 'group', 'aria-label': t }, [h('h3', {}, t), h('div', { class: 'dp-team' }, SLOTS.slice(g * 5, g * 5 + 5).flatMap(s => [rowOf(s), edit && edit.s === s ? editOf(s, edit.i) : null].filter(Boolean)))])));
  }
  function rowOf(s) {
    const m = match(), d = m.decks[s], q = m.q[s] || [], kids = [];
    for (let i = 0; i < 5; i++) { const id = d[i], on = edit && edit.s === s && edit.i === i, un = id != null && !!q[i]; kids.push(h('button', { type: 'button', class: 'dp-cell' + (un ? ' dp-unsure' : '') + (id == null ? ' dp-empty' : ''), 'data-cell': s + ':' + i, 'aria-expanded': String(!!on), 'aria-label': `${seatName(s)}の${i + 1}体目 ${id == null ? '空き' : name(id)}${un ? '(自信なし)' : ''}`, onclick() { if (id == null) return pick(s, i); edit = on ? null : { s, i }; drawMatches(); const b = document.querySelector(`[data-cell="${s}:${i}"]`); if (b) b.focus() } }, id == null ? '+' : [icon(id), un ? h('span', { class: 'dp-mark', 'aria-hidden': 'true' }, '?') : null])) }
    return h('div', { class: 'dp-pcard' + (s === m.self ? ' dp-me' : '') }, [h('div', { class: 'dp-seat' }, [h('span', {}, seatName(s)), s === m.self ? h('span', { class: 'dp-pill' }, '自分') : null]), h('div', { class: 'dp-row5' }, kids)]);
  }
  function editOf(s, i) {
    const m = match(), id = m.decks[s][i], q = m.q[s] || [], alt = q[i] || []; if (id == null) return null;
    return h('div', { class: 'dp-edit' }, [h('p', { class: 'dp-label' }, `${seatName(s)}の${i + 1}体目`), h('p', { class: 'dp-name' }, name(id)), alt.length ? h('div', { class: 'dp-alts', role: 'group', 'aria-label': '候補' }, alt.map(a => h('button', { type: 'button', class: 'dp-alt', onclick() { set(s, i, a) } }, [icon(a), h('span', {}, name(a))]))) : null,
      h('div', { class: 'dp-row' }, [q[i] ? h('button', { type: 'button', class: 'mini-reset', onclick() { set(s, i, id) } }, 'これで合っている') : null, h('button', { type: 'button', class: 'mini-reset', onclick() { pick(s, i) } }, 'ほかのキャラを選ぶ'), i ? h('button', { type: 'button', class: 'mini-reset', onclick() { swap(s, i) } }, '1つ前へ') : null, h('button', { type: 'button', class: 'mini-reset danger', onclick() { set(s, i, null) } }, '外す')])]);
  }
  function tidy(m, s) { const d = m.decks[s], q = m.q[s] || []; while (d.length && d[d.length - 1] == null) d.pop(); q.length = d.length; for (let i = 0; i < q.length; i++) q[i] = q[i] || 0; if (q.some(Boolean)) m.q[s] = q; else delete m.q[s]; save(); drawMatches() }
  function set(s, i, id) { const m = match(), d = m.decks[s], q = m.q[s] || (m.q[s] = []); while (d.length < i) d.push(null); const k = id == null ? -1 : d.indexOf(id); if (k >= 0 && k !== i) { d[k] = null; q[k] = 0 } d[i] = id; q[i] = 0; edit = null; tidy(m, s) }
  function swap(s, i) { const m = match(), d = m.decks[s], q = m.q[s] || (m.q[s] = []); [d[i - 1], d[i]] = [d[i], d[i - 1] ?? null]; [q[i - 1], q[i]] = [q[i] || 0, q[i - 1] || 0]; edit = d[i - 1] == null ? null : { s, i: i - 1 }; tidy(m, s) }
  const pick = (s, i) => openBattlePicker(c => { if (CH.has(c.id)) set(s, i, c.id) }, `${seatName(s)}の${i + 1}体目を選ぶ`);

  /* ---------- キャラの範囲(枠ごとのスキルターンとレア度。元のデッキ選びの設定と同じ決まり: 空 = 制限なし、ターンの範囲を使うとスキルの無いキャラは外す) ---------- */
  const sfOn = f => Object.values(f).some(x => x !== ''), sfAny = () => S.slotf.some(sfOn);
  function sfPass(r, f) {
    const n = v => v === '' ? NaN : +v, a = n(f.tmin), b = n(f.tmax), ri = RARES.indexOf(r.r), lo = RARES.indexOf(f.rmin), hi = RARES.indexOf(f.rmax);
    if (a === a || b === b) { if (!r.sk || r.sk.turn < a || r.sk.turn > b) return false }
    return !(lo >= 0 && ri < lo) && !(hi >= 0 && ri > hi);
  }
  const usableOf = () => { const all = S.pool === 'all'; return ROSTER.filter(r => (all || OWN[r.id] >= 0) && r.cost > 0 && r.cost <= S.cap && okAttr(r, allowOf(S.sh))) };
  const TURNS = Array.from({ length: 13 }, (_, i) => String(i));
  function drawSf() {
    const on = S.slotf.map((f, k) => sfOn(f) ? k + 1 : 0).filter(Boolean), L = ROSTER.length ? usableOf() : null;
    say('sf-sum', on.length === 5 ? '全部の枠' : on.length ? `枠${on.join('・')}` : 'なし');
    const sel = (k, key, label, list) => h('select', { 'aria-label': `枠${k + 1}の${label}`, 'data-sf': k + key, onchange(e) { S.slotf[k][key] = e.target.value; sfDone(); el('sf-rows').querySelector(`[data-sf="${k}${key}"]`).focus() } }, [['', label.slice(-2)], ...list.map(v => [v, v])].map(([v, t]) => h('option', { value: v, selected: S.slotf[k][key] === v }, t)));
    el('sf-rows').replaceChildren(...S.slotf.map((f, k) => {
      const bad = f.tmin !== '' && f.tmax !== '' && +f.tmin > +f.tmax || f.rmin && f.rmax && RARES.indexOf(f.rmin) > RARES.indexOf(f.rmax), n = L && L.filter(r => sfPass(r, f)).length;
      return h('li', { class: 'dp-sf' }, [h('b', {}, `枠${k + 1}`), h('div', { class: 'dp-sf-in' }, [h('span', { class: 'dp-label' }, 'スキルターン'), sel(k, 'tmin', 'スキルターンの下限', TURNS), '〜', sel(k, 'tmax', 'スキルターンの上限', TURNS)]), h('div', { class: 'dp-sf-in' }, [h('span', { class: 'dp-label' }, 'レア度'), sel(k, 'rmin', 'レア度の下限', RARES), '〜', sel(k, 'rmax', 'レア度の上限', RARES)]),
        h('span', { class: 'dp-label dp-sf-n' }, bad ? '下限が上限より大きい' : n == null ? '' : `${n}体`), h('button', { type: 'button', class: 'mini-reset', 'aria-label': `枠${k + 1}の設定を全部の枠に写す`, onclick() { S.slotf = S.slotf.map(() => ({ ...f })); sfDone() } }, '全部の枠に写す')]);
    }));
  }
  const sfDone = () => { save(); resetRes(); drawSf() };

  /* ---------- 条件 ---------- */
  const sw = (id, list, get, setv) => { const box = el(id); box.replaceChildren(...list.map(([v, label, sub]) => h('button', { type: 'button', role: 'radio', 'data-v': v, onclick() { setv(v); save(); drawOpts() } }, [label, sub ? h('small', {}, sub) : null]))); box.dp = get };
  function drawOpts() {
    for (const id of ['level']) { const b = el(id), v = b.dp(); for (const x of b.children) { const on = x.dataset.v === v; x.classList.toggle('active', on); x.setAttribute('aria-checked', String(on)); if (id === 'level') x.hidden = ORDER.indexOf(x.dataset.v) > 1 && !ended() } }
    drawMatches(); drawSf();
  }
  const shText = sh => sh === '全' ? '縛りなし' : sh + '縛り', dayText = d => `${shText(d.sh)}・コスト ${d.cap}`;
  const lbName = (k, n) => k >= n ? '完凸' : k ? k + '凸' : '無凸';
  const lbOf = c => { const n = +(c.details && c.details.limitBreak) || 0; return n > 0 ? n : 0 };

  /* ---------- 手順(1 イベント設定 → 2 動画を選ぶ → 3 読み取りの確認 → 4 デッキ) ---------- */
  const settle = () => { event().ok = event().ok || '2026-01-01'; save(); go('video'); el('views').scrollIntoView({ block: 'nearest' }) };   // ok = 「次へ」を押したことがある印(前の形に合わせて日付の文字)
  function stepOf(k) {
    const E = event(), n = S.matches.filter(seen).length, q = S.matches.reduce((a, m) => a + (m.ok ? 0 : doubts(m)), 0);
    return k === 'event' ? { done: !!E.ok, sub: E.name + (E.days.length > 1 ? `・${dayName(E, E.day)}` : '') } : k === 'video' ? { done: n > 0, sub: busy && busy.kind === 'read' ? '読み取り中' : n ? `${n}試合` : '' } : k === 'check' ? { done: n > 0 && !q, sub: q ? `「?」${q}体` : '' } : { done: false, sub: calcing() ? '計算中' : '' };
  }

  /* ---------- イベント設定 ---------- */
  const resetRes = () => { quit(); ranKey = ''; last = null; foldCond(false); el('results').replaceChildren(TP.empty(NO_RESULT)); drawBoard(); say('run-status', '') };
  const changed = () => { cur = Math.max(0, S.matches.length - 1); edit = null; save(); fileMatch = null; resetRes(); say('read-status', ''); say('added', ''); drawEvent(); drawOpts() };   // イベント・日程・条件が変わったら、前の結果は残さない
  const ATTR_PIC = { 火: 1, 水: 2, 風: 3, 火水: 4, 水風: 5, 火風: 6 }; 
  const attrPic = sh => h('img', { src: `chara/ui/attr${ATTR_PIC[sh]}.png`, alt: '', width: 28, height: 28 });
  const WD = '日月火水木金土', md = iso => `${+iso.slice(5, 7)}/${+iso.slice(8)}(${WD[new Date(iso + 'T00:00Z').getUTCDay()]})`, dayName = (E, i) => E.days[i].date ? md(E.days[i].date) : `日程${i + 1}`;
  let newsField;   // 日程の欄(news-field.js)。bindEvent で作る
  function drawEvent() {
    const E = event(); if (go) go.mark();
    const short = d => d ? md(d).replace(/\(.\)/, '') : '', phase = e => !e.start || !e.end ? '' : e.end < DeckpickNews.today() ? '（終了）' : e.start > DeckpickNews.today() ? '（これから）' : '（開催中）';
    newsField.set(S.events.map((e, i) => ({ value: String(i), text: (e.start ? `${short(e.start)}〜${short(e.end)} ` : '') + e.name + phase(e), link: e.link })), String(S.ev));
    el('ev-del').hidden = S.events.length < 2;
    const th = S.theme, D = day(); say('theme-count', `${th.length}体${D.theme ? `(${dayName(E, E.day)}の分)` : ''}`); el('theme-list').replaceChildren(...(th.length ? th.map(id => tile(id, { kids: TP.cross(CH.get(id), () => { S.theme = th.filter(x => x !== id); edited() }) })) : ['']));
    say('ev-miss', E.src && E.miss.length ? `補正に無いキャラ: ${E.miss.join('、')}` : ''); say('ev-rule', D.rule ? `ルール: ${D.rule}` : '');
    el('days').hidden = E.days.length < 2; el('days').replaceChildren(...E.days.map((d, i) => { const on = i === E.day; return h('li', { class: 'dp-day' + (on ? ' dp-on' : '') }, [h('span', { class: 'dp-name' }, dayName(E, i) + (d.land ? ' ' + d.land : '')), d.sh === '全' ? null : attrPic(d.sh), h('span', { class: 'dp-grow' }, `${dayText(d)}・試合 ${d.matches.length}`), on ? h('span', { class: 'dp-pill' }, '使用中') : h('button', { type: 'button', class: 'mini-reset', onclick() { E.day = i; changed() } }, 'この日程にする'),
      E.days.length > 1 ? h('button', { type: 'button', class: 'mini-reset danger', 'aria-label': `${dayName(E, i)}を削除`, onclick() { if (!confirm(`${dayName(E, i)}を、試合${d.matches.length}つといっしょに削除しますか?`)) return; E.days.splice(i, 1); if (E.day > i || E.day >= E.days.length) E.day--; edited() } }, '削除') : null]) }));
    el('sh').replaceChildren(...SHIBARI.map(([v]) => h('button', { type: 'button', class: 'reset-btn tp-attr', 'data-v': v, 'aria-label': v === '全' ? 'なし' : [...v].join('と'), 'aria-pressed': String(v === S.sh), onclick() { S.sh = v; edited(); el('sh').querySelector(`[data-v="${v}"]`).focus() } }, v === '全' ? 'なし' : attrPic(v))));
    if (document.activeElement !== el('cap')) el('cap').value = S.cap;
    el('day-new').textContent = `日程${E.days.length + 1}を作る`;
  }
  function bindEvent() {
    newsField = EigoNewsField(el('news'), { label: 'イベント', onPick(v) { say('news-status', ''); if (+v === S.ev) return; S.ev = +v; changed() }, onUrl: byUrl });
    el('cap').addEventListener('change', e => { const v = parseInt(e.target.value.normalize('NFKC'), 10); if (v > 0) S.cap = Math.min(999, v); e.target.value = S.cap; edited() });
    const make = () => { let n = S.events.length + 1; while (S.events.some(e => e.name === 'イベント' + n)) n++; S.events.push(newEvent({ name: 'イベント' + n })); S.ev = S.events.length - 1; changed() };
    el('ev-new').addEventListener('click', make); el('ev-next').addEventListener('click', settle);
    el('ev-del').addEventListener('click', () => { if (!confirm(`「${event().name}」を、日程と試合もいっしょに削除しますか?`)) return; if (event().src) S.gone.push(event().src); S.events.splice(S.ev, 1); S.ev = Math.max(0, S.ev - 1); changed() });
    el('day-new').addEventListener('click', () => { const E = event(); E.days.push(newDay({ sh: S.sh, cap: S.cap, theme: day().theme && [...day().theme] })); E.day = E.days.length - 1; edited() });
    el('theme-pick').addEventListener('click', () => openMultiPicker({ title: '補正キャラを選ぶ', confirmLabel: 'このキャラで決定', initialChars: S.theme.map(id => CH.get(id)), onConfirm(l) { S.theme = [...new Set(l.map(c => c.id))].filter(id => CH.has(id)); edited() } }));
  }

  const edited = () => { if (event().src) event().mine = true; changed() };   // 人が直したイベントは、告知が後で変わっても上書きしない

  /* ---------- 公式の告知(deckpick-news.js) ---------- */
  const todayOf = E => { const t = DeckpickNews.today(), i = E.days.findIndex(d => d.date && d.date >= t); return i < 0 ? E.days.length - 1 : i };   // 今日か、次の日程。全部終わっていれば最後
  const blankEv = e => !e.src && !e.ok && !e.theme.length && !e.start && e.days.every(d => !d.matches.length && d.cap === 220 && d.sh === '全');
  function take(n, auto) {   // 告知1件を記録に入れる。もうある物は、人が直していなくて告知が変わったときだけ入れ直す(試合は残す)
    let e = S.events.find(x => x.src === n.src); if (e && (e.mine || e.mod === n.mod)) return e;
    const old = e ? e.days : [], days = n.days.map((d, i) => newDay({ ...d, id: Date.now() + i, matches: (old.find(o => o.date === d.date) || {}).matches }));
    if (e) { const was = e.days[e.day].date; Object.assign(e, newEvent({ ...n, ok: e.ok, auto: e.auto, days: [...days, ...old.filter(o => o.matches.length && !n.days.some(d => d.date === o.date))] })); e.day = Math.max(0, e.days.findIndex(d => d.date === was)); return e }
    e = newEvent({ ...n, days, auto }); e.day = todayOf(e); S.events.push(e); return e;
  }
  const use = e => { S.ev = S.events.indexOf(e); changed(); go('event') };
  let touched = false;
  async function latest() {   // 開いたとき: 開催中と、これからのイベントを入れる。無ければ一番新しい終わったイベント。読みに行くのは1時間に1回まで
    const E = event(); if (E.src && E.end >= DeckpickNews.today() && E.day !== todayOf(E)) { E.day = todayOf(E); changed() }
    if (Date.now() - S.news < 36e5) return;
    try {
      const all = (await DeckpickNews.recent(chars)).filter(n => !S.gone.includes(n.src)), t = DeckpickNews.today(), live = all.filter(n => n.end >= t), main = live.filter(n => !n.test).sort((a, b) => a.start < b.start ? -1 : 1)[0] || all.filter(n => !n.test).sort((a, b) => a.end < b.end ? 1 : -1)[0];
      const cur0 = event(), known = new Set(S.events.map(e => e.src)), mods = cur0.mod, want = [...new Set([main, ...live])].filter(Boolean), evs = want.map(n => take(n, true)); S.news = Date.now();
      if (!busy) { const keep = S.events.filter(e => e === cur0 && !blankEv(e) || evs.includes(e) || !blankEv(e) && !(e.auto && !e.mine && e.days.every(d => !d.matches.length))); if (keep.length) { const c = keep.includes(cur0) ? cur0 : evs[0] || keep[0]; S.events = keep; S.ev = keep.indexOf(c) } }   // 空の「イベント1」と、使わずに終わった自動のイベントは片付ける
      say('news-status', ''); save();
      if (main && !busy && !touched && !event().days.some(d => d.matches.length) && event() !== evs[0] && (event().auto || !known.has(main.src) && main.end >= t) || event() !== cur0) use(evs.includes(event()) && touched ? event() : evs[0] || event()); else if (cur0.mod !== mods) changed(); else drawEvent();
    } catch (e) { console.warn(e); say('news-status', e.message) }
  }
  async function byUrl(url) {   // 日程の欄に入れたURLの告知を読む。入れたら true
    say('news-status', '');
    try { const n = await DeckpickNews.byUrl(url, chars); S.gone = S.gone.filter(x => x !== n.src); const e = take(n, false); e.auto = false; use(e); return true }
    catch (e) { say('news-status', e.message); return false }
  }

  /* ---------- 始まり ---------- */
  window.initDeckpick = function () {
    CH = new Map(); for (const c of chars) if (!CH.has(c.id)) CH.set(c.id, c); loadState();
    el('self').append(...SLOTS.map((s, i) => h('option', { value: s }, `${i < 5 ? '上' : '下'}の${i % 5 + 1}番目`)));
    CharaAssets.only(el('pool'), () => S.pool === 'own', on => { S.pool = on ? 'own' : 'all'; quit(); last = null; ranKey = ''; say('run-status', ''); el('results').replaceChildren(TP.empty(NO_RESULT)); save(); drawOpts() }); sw('level', ORDER.map(k => [k, LEVELS[k].name]), lvKey, v => { S.level = v });
    bindEvent(); el('sf').addEventListener('toggle', () => { if (el('sf').open) loadCalc().then(drawSf).catch(() => {}) }); el('sf-clear').addEventListener('click', () => { S.slotf = readSlotf(); sfDone() }); el('self').addEventListener('change', e => { const m = match(); if (!m) return; m.self = S.self = e.target.value; save(); drawOpts() });   // S.self = 次に足す試合の最初の値(前に選んだ席)
    CharaAssets.onChange(() => { syncOwn() });
    for (const id of ['video', 'add']) el(id).addEventListener('click', () => { go('video'); el('video-file').click() }); for (const b of document.querySelectorAll('#dp-app [data-go-video]')) b.addEventListener('click', () => go('video')); el('video-file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; readFile(f) });
    el('read-stop').addEventListener('click', () => { if (busy && busy.kind === 'read') busy.stop() }); el('run').addEventListener('click', run); el('stop').addEventListener('click', () => { if (busy) { busy.stop = true; DeckpickCalcCancel() } });
    el('battle').addEventListener('click', async () => {
      const m = match(); if (!m) return; const b = el('battle'); b.disabled = true;
      try { showPage('battle'); await battleLoading; if (window.battlePlay) battlePlay.load(SLOTS.map(s => Array.from({ length: 5 }, (_, i) => m.decks[s][i] ?? null)), { mine: SLOTS.indexOf(m.self), theme: S.theme }) } finally { b.disabled = false }
    });
    el('del').addEventListener('click', () => { if (!match() || !confirm(`${when(match().t)} の試合を削除しますか?`)) return; if (match() === fileMatch) fileMatch = null; S.matches.splice(cur, 1); say('added', ''); cur = Math.max(0, Math.min(cur, S.matches.length - 1)); edit = null; save(); drawMatches(); });
    el('results').replaceChildren(TP.empty(NO_RESULT)); el('video-next').addEventListener('click', () => go('check')); el('go-deck').addEventListener('click', () => { S.matches.forEach(m => { m.ok = true }); save(); go('deck'); el('views').scrollIntoView({ block: 'nearest' }); });
    go = TP.steps(el('views'), 'dp-tab-', stepOf, k => { if (k === 'deck') { drawOpts(); stale() } if (k === 'event') drawEvent() });
    bindCrop(); drawEvent(); drawOpts(); lockUI(); go(!event().ok ? 'event' : S.matches.length ? 'check' : 'video');
    for (const t of ['pointerdown', 'keydown']) el('app').addEventListener(t, () => { touched = true }, { once: true }); latest();   // もう触り始めていたら、開いているイベントは切り替えない
  };
})();
