/* 対戦のデッキ選び(#page-deckpick)の画面。動画 → 10デッキを読んで、足した時刻つきで1試合ずつ記録 → 「デッキ」を開くと計算して5デッキ。読み違いは後から直せる。条件はイベント設定の日程ごと、持っているキャラは assets.js。
 * 読み取り = deckpick-media.js(係 deckpick-read-worker.js)、計算 = deckpick-calc.js。どちらもこの端末の中だけで動き、外へは何も送らない。
 * 推測・計算の頼み方は 03_仮想対戦/本体/web/deck_finder_pub(df_core.js・df_calc.js)と同じ。id・クラスは dp-、保存キーは eigoDeckpick… */
(function () {
  'use strict';
  const VER = '20261223-dp15', KEY = 'eigoDeckpickState';
  const SLOTS = ['top_1', 'top_2', 'top_3', 'top_4', 'top_5', 'bottom_1', 'bottom_2', 'bottom_3', 'bottom_4', 'bottom_5'], seatName = s => (s[0] === 't' ? '上' : '下') + s.slice(-1);
  const SHIBARI = [['全', null], ['火', ['火']], ['水', ['水']], ['風', ['風']], ['火水', ['火', '水']], ['水風', ['水', '風']], ['火風', ['火', '風']]], BANDS = [150, 220, 350, 500];   // BANDS = 使用率のデータを分けているコストの境
  const TYPES = ['none', 'atk_up', 'multi_attack', 'all_attack', 'shield', 'heal', 'revive', 'color_change', 'shorten', 'delay', 'cover', 'cover_leader'], ATTRS = ['火', '水', '風'];
  const LEVELS = { low: { name: '低', scenes: 1, K: 0 }, mid: { name: '中', scenes: 4000, K: 4, D: 8, reps: 8, sec: 60, cap: 45 }, high: { name: '高', scenes: 16000, K: 8, D: 16, reps: 32, sec: 180 }, ultra: { name: '超高', scenes: 64000, K: 8, D: 0, reps: 32, sec: 600 } };
  const ORDER = ['low', 'mid', 'high', 'ultra'], LV_NL = 16, DAY_MIN = 8, MAX_MATCH = 300, CALC_MATCH = 60;   // 記録は300試合まで、計算は新しい60試合まで
  const el = id => document.getElementById('dp-' + id), pyRound = x => { const f = Math.floor(x), d = x - f; return d < .5 ? f : d > .5 ? f + 1 : f % 2 === 0 ? f : f + 1 };
  function h(tag, attrs, kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v) } for (const c of [].concat(kids == null ? [] : kids)) if (c != null) e.append(c); return e }
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === 'object' ? v : d } catch { return d } };
  const TP = window.ToolParts, NO_RESULT = '「デッキを探す」を押すと、良い順に最大5つ出ます', tile = (id, o) => TP.tile(CH.get(id), o);   // ゆる狩デッキと共通の部品
  let go = null, CH = null, ROSTER = [], BYID = new Map(), LBMAX = {}, ENV = null, S = null, OWN = {}, cur = 0, edit = null, busy = null, file = null, fileMatch = null, crop = null, last = null, ranKey = '';

  /* ---------- 記録 ---------- */
  const blank = () => ({ t: Date.now(), decks: Object.fromEntries(SLOTS.map(s => [s, []])), q: {} });
  const int = (x, d) => Number.isFinite(+x) && +x > 0 ? Math.trunc(+x) : d, okSh = v => SHIBARI.some(x => x[0] === v) ? v : '全', date = v => /^\d{4}-\d\d-\d\d$/.test(v) ? v : '';
  const str = (x, n) => String(x || '').slice(0, n);
  const newDay = (o = {}) => ({ id: o.id ?? Date.now(), cap: Math.min(999, int(o.cap, 220)), sh: okSh(o.sh), matches: o.matches || [], ...(o.date ? { date: date(o.date), land: str(o.land, 20), rule: str(o.rule, 120) } : {}), ...(Array.isArray(o.theme) ? { theme: o.theme } : {}) });   // date・land・rule・theme(日替わりの補正キャラ)は公式の告知から入れた日程だけ
  const newEvent = (o = {}) => ({ name: String(o.name || '').slice(0, 40) || 'イベント', start: date(o.start), end: date(o.end), theme: o.theme || [], ok: date(o.ok), days: o.days || [newDay()], day: o.day || 0, ...(o.src ? { src: str(o.src, 200), link: /^https:\/\/eigomonogatari\.com\//.test(o.link) ? o.link : '', mod: str(o.mod, 30), miss: (o.miss || []).map(x => str(x, 60)), auto: !!o.auto, mine: !!o.mine } : {}) });   // src = 公式の告知の名前、auto = 自動で入れた、mine = 人が直した
  function readMatches(list) {
    const out = []; for (const m of Array.isArray(list) ? list.slice(-MAX_MATCH) : []) { const b = blank(); b.t = int(m && m.t, 0); if (m && m.ok === true) b.ok = true; for (const s of SLOTS) { const d = m && m.decks && m.decks[s]; if (Array.isArray(d)) b.decks[s] = d.slice(0, 5).map(id => CH.has(id) ? id : null); const q = m && m.q && m.q[s]; if (Array.isArray(q)) b.q[s] = q.slice(0, 5).map(a => Array.isArray(a) ? a.filter(id => CH.has(id)) : 0) } out.push(b) } return out;
  }
  function loadState() {
    const v = read(KEY, {}), ids = l => (Array.isArray(l) ? l : []).filter(id => CH.has(id)), at = (i, l) => Math.min(l.length - 1, Math.max(0, Math.trunc(+i) || 0));
    // 前の形(条件と試合が1組だけ)は、最初のイベントの日程1にする
    const evs = Array.isArray(v.events) && v.events.length ? v.events : [{ name: 'イベント1', theme: v.theme, days: [{ id: 0, cap: v.cap, sh: v.sh, matches: v.matches }] }];
    S = { v: 2, news: int(v.news, 0), gone: (Array.isArray(v.gone) ? v.gone : []).slice(-50), self: SLOTS.includes(v.self) ? v.self : 'bottom_1', pool: v.pool === 'own' ? 'own' : 'all', level: LEVELS[v.level] ? v.level : 'mid', ev: at(v.ev, evs), events: evs.map(e => { e = e || {}; const days = (Array.isArray(e.days) && e.days.length ? e.days : [{}]).map(d => newDay({ ...d, matches: readMatches(d && d.matches), theme: d && d.theme ? ids(d.theme) : null })); return newEvent({ ...e, theme: ids(e.theme), days, day: at(e.day, days) }) }) };
    // 計算と画面は、いつも「今の日程」の条件・試合を S.cap などで読む(保存には入らない)
    for (const k of ['cap', 'sh', 'matches']) Object.defineProperty(S, k, { get: () => day()[k], set: x => { day()[k] = x } }); Object.defineProperty(S, 'theme', { get: () => day().theme || event().theme, set: x => { (day().theme ? day() : event()).theme = x } });
    syncOwn(); cur = Math.max(0, S.matches.length - 1);
  }
  const event = () => S.events[S.ev], day = () => event().days[event().day], syncOwn = () => { OWN = CharaAssets.all() };
  const recent = () => S.matches.slice(-CALC_MATCH);
  const when = t => { if (!t) return '時刻なし'; const d = new Date(t), p = x => String(x).padStart(2, '0'); return `${d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '/'}${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}` };   // 動画を足した時刻
  const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { say('save', '保存できませんでした(ブラウザの保存の空きを確かめてください)'); return false } };
  const save = () => put(KEY, S), say = (id, t) => { el(id).textContent = t };
  const count = d => d.filter(x => x != null).length, full = d => d.length === 5 && d.every(x => x != null), match = () => S.matches[cur] || null;
  const doubts = m => SLOTS.reduce((a, s) => a + (m.q[s] || []).filter(Boolean).length, 0);

  /* ---------- 計算用のデータ(凸ごとの HP・攻撃、13個の数) ---------- */
  const LB_LV = { 4: 40, 5: 50, 6: 60, 7: 99 }, fits = new Map(), lbMax = c => (LBMAX[c.id] && c.lhp != null && c.lpw != null ? LBMAX[c.id] : 0), lbCap = (lv, k) => Math.trunc(lv * (1 + .2 * k)), lbStat = (max, lv, cap) => { const b = Math.floor(max / 2); return b + Math.floor((max - b) * (cap - 1) / (lv - 1)) };
  function lbFit(c) { if (fits.has(c.id)) return fits.get(c.id); const n = lbMax(c); let fit = 0; for (const lv of [LB_LV[n], 99, 60, 50, 40, 30, 20]) { if (!lv) continue; const cap = lbCap(lv, n); if (lbStat(c.hp, lv, cap) === c.lhp && lbStat(c.pw, lv, cap) === c.lpw) { fit = lv; break } } fits.set(c.id, fit); return fit }
  function lbValue(c, key, k) { const n = lbMax(c), base = key === 'hp' ? c.hp : c.pw, top = key === 'hp' ? c.lhp : c.lpw, lv = lbFit(c); return lv ? lbStat(base, lv, lbCap(lv, k)) : Math.round(base + (top - base) * k / n) }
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
  let dataP = null;
  const loadCalc = () => dataP || (dataP = (async () => {
    const get = async f => { const r = await fetch('deckpick/calc/' + f + '?v=' + VER); if (!r.ok) throw new Error('計算の部品を読めません(' + r.status + ')'); return r.json() };
    const [c, e] = await Promise.all([get('chars.json'), get('env_decks.json'), loadScriptOnce('deckpick-calc.js?v=' + VER)]);
    ROSTER = c; BYID = new Map(c.map(r => [r.id, r])); ENV = e;
    DeckpickCalc.getStore = () => ({ ver: 1, events: [{ name: 'サイト', theme: S.theme, days: [{ cap: S.cap, sh: S.sh, matches: [] }] }], cur: { ev: 0, day: 0 }, own: OWN, opts: { self: S.self, pool: S.pool } });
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
  const seen = m => SLOTS.some(s => s !== S.self && count(m.decks[s])), seat = () => SLOTS.indexOf(S.self);
  const gamesOf = () => recent().filter(seen).map(m => { const P = pools(recent(), m), d = SLOTS.map(s => fill(m.decks[s], P)); return d.every(Boolean) ? { d, seat: seat() } : null }).filter(Boolean);
  function dayGames() {   // 入れた試合はどれも終わった試合。推測はその試合までの記録だけ(8試合目までは最初の8試合)
    const out = [], ms = recent(); ms.forEach((m, k) => { if (!seen(m)) return; const P = pools(ms.slice(0, Math.max(k + 1, DAY_MIN)), m); P.env = []; const d = SLOTS.map(s => s === S.self ? [] : fill(m.decks[s], P)); if (d.every(Boolean)) out.push({ d, seat: seat() }) }); return out;
  }

  /* ---------- 計算 ---------- */
  const ended = () => { const E = event(); return !!E.src && E.end < DeckpickNews.today() }, lvKey = () => ended() || S.level === 'low' ? S.level : 'mid',   // 「高」「超高」は、公式の日程が終わったイベントだけ
    calcing = () => !!busy && busy.kind === 'calc';
  const keyOf = () => JSON.stringify([S.ev, event().day, S.cap, S.sh, S.theme, S.self, S.pool, S.level, S.pool === 'own' ? OWN : 0, S.matches.map(m => m.decks)]);
  const quit = () => { if (calcing()) { busy.stop = busy.quiet = true; DeckpickCalcCancel() } };   // 条件や動画が変わったので、今の計算を捨てる
  const idle = async () => { quit(); while (calcing()) await sleep(50) };
  async function auto() { if (!S.matches.some(seen) || busy && !calcing() || keyOf() === ranKey) return; await idle(); if (!busy && go.now === 'deck') run() }   // 「デッキ」を開いたとき、試合か条件が前の計算と違えば計算する
  const sleep = ms => new Promise(r => setTimeout(r, ms)), post = async (p, b) => { const r = await DeckpickCalc.fetch(p, { method: 'POST', body: JSON.stringify(b) }); if (!r.ok) throw new Error(await r.text()); return r.json() };
  async function run() {
    if (busy) return; const me = busy = { kind: 'calc', stop: false }; ranKey = keyOf(); last = null; lockUI(); el('results').replaceChildren(TP.empty('計算しています'));
    const alive = () => { if (me.stop) throw new DOMException('中止しました', 'AbortError') };
    try {
      say('run-status', '計算の準備をしています(初回は約28MBを読み込みます)'); if (window.DeckpickMedia) DeckpickMedia.cancel(); await loadCalc(); alive();
      const games = gamesOf(), dg = dayGames(), all = S.pool === 'all', own = ROSTER.filter(r => all || OWN[r.id] >= 0), th = new Set(S.theme), x = {}, hp = {}, L = LEVELS[lvKey()], lower = ORDER.slice(0, ORDER.indexOf(lvKey()));
      if (!games.length) throw new Error('入れた試合だけでは、見えていないキャラを推測できません。「読み取りの確認」で空いた枠を埋めるか、試合を増やしてください');
      const usable = own.filter(r => r.cost > 0 && r.cost <= S.cap && okAttr(r, allowOf(S.sh))); if (usable.length < 5) throw new Error('条件に合うキャラが5体に足りません(今 ' + usable.length + '体)。キャラ資産と、「イベント設定」の縛り・コスト上限を確かめてください');
      if (!all) for (const r of own) if (lbMax(r) && OWN[r.id] < lbMax(r)) { x[r.id] = featOf(r, OWN[r.id], th.has(r.id)); hp[r.id] = [lbValue(r, 'hp', OWN[r.id]), lbValue(r, 'pw', OWN[r.id])] }
      const rule = [S.sh, S.cap, S.theme], ids = own.map(r => r.id);
      const { job } = await post('/propose', { ev: 0, day: 0, matches: games, own: ids, x, rule, limit: 600, games: LV_NL, scenes: L.scenes, wave: L.K > 0, snap: lower.map(k => LEVELS[k].scenes), level: lvKey(), cap: L.cap || 0 }); let d = null, st;
      for (;;) { await sleep(400); alive(); st = await (await DeckpickCalc.fetch('/h10state')).json(); if (st.data) d = st.data; say('run-status', d ? `相性AIで探しています ${Math.round(st.sec)}秒(${d.n_scene}/${d.scenes || '-'}場面)` : `相性AIで採点しています ${Math.round(st.sec || 0)}秒`); if (st.job !== job) throw new Error('計算が途中で入れ替わりました'); if (!st.running) break }
      if (!d || !d.res.length) throw new Error(st.err || 'デッキが見つかりませんでした。条件をゆるめてください');
      const out = { ai: d.res, day: null, why: '', games: games.length, level: L.name }; alive(); show(out);
      const ms = L.D ? dg.slice(-L.D) : dg;
      if (!L.K) out.why = 'ていねいさが「低」のときは、仮想対戦の確かめをしません'; else if (dg.length < DAY_MIN) out.why = `仮想対戦の確かめは、試合が${DAY_MIN}つ以上あるときに行います(今 ${dg.length}つ)`;
      else {
        const sn = d.snaps || {}, decks = [...((d.wave && d.wave.picks) || []).map(p => p.ids), ...d.res.slice(0, L.K).map(r => r.ids)]; for (const k of lower) decks.push(...(sn[LEVELS[k].scenes] || []).slice(0, LEVELS[k].K || 1));
        const j = (await post('/dayavg', { ev: 0, day: 0, matches: ms, min: Math.min(DAY_MIN, ms.length), decks, own: ids, hp, limit: L.sec, reps: L.reps, nopool: true, id: JSON.stringify(['サイト', day().id, rule, all, L.reps]) })).job; let s2;
        for (;;) { await sleep(400); alive(); s2 = await (await DeckpickCalc.fetch('/dayavgstate')).json(); if (s2.job !== j) throw new Error('計算が途中で入れ替わりました'); if (s2.data && s2.data.pick) out.day = s2.data; say('run-status', `仮想対戦で確かめています${s2.data && s2.data.total ? `(${s2.data.ready}/${s2.data.total}デッキ)` : ''}`); if (!s2.running) break }
        if (s2.err) out.why = '仮想対戦の確かめが途中で止まりました: ' + s2.err;
      }
      alive(); show(out); say('run-status', '');
    } catch (e) { if (e.name !== 'AbortError') console.error(e); say('run-status', me.quiet ? '' : e.name === 'AbortError' ? '中止しました' : e.message || String(e)); DeckpickCalcCancel() } finally { busy = null; if (me.quiet) ranKey = ''; lockUI(); if (!el('results').querySelector('.tp-deck')) el('results').replaceChildren(TP.empty(NO_RESULT)) }
  }
  const DeckpickCalcCancel = () => { if (window.DeckpickCalc) DeckpickCalc.fetch('/cancel', { method: 'POST', body: '{}' }).catch(() => {}) };
  function show(o) {
    last = o; const key = ids => ids.join(), list = [], used = new Set(), add = (ids, label, val) => { if (list.length >= 5 || used.has(key(ids))) return; used.add(key(ids)); list.push({ ids, label, val }) };
    if (o.day) add(o.day.pick, '仮想対戦の平均・一番良かったデッキ', { big: sgn(o.day.mean), notes: ['誤差 ±' + Number(o.day.se).toFixed(2)] });
    o.ai.forEach((r, i) => add(r.ids, `相性AIの点・${i + 1}位`, { big: sgn(r.score), value: r.score, notes: [i ? `1位との差 −${(o.ai[0].score - r.score).toFixed(2)}` : ''] }));
    const box = el('results'); box.replaceChildren(TP.decks(list.map((d, n) => ({ rank: n + 1, big: d.val.big, value: d.val.value, notes: [d.label, [...d.val.notes, `コスト合計 ${d.ids.reduce((a, id) => a + BYID.get(id).cost, 0)} / ${S.cap}`].filter(Boolean).join('・')],
      tiles: d.ids.map((id, i) => tile(id, { badge: i ? '' : 'リーダー', sub: `${S.theme.includes(id) ? '補正 ' : ''}${S.pool === 'own' && lbOf(CH.get(id)) ? lbName(OWN[id], lbOf(CH.get(id))) + '・' : ''}C${BYID.get(id).cost}` })) }))));
    box.append(h('p', { class: 'dp-note' }, `${o.games}試合の並びで計算しました(計算のていねいさ「${o.level}」)。点と平均は、大きいほど有利です。${o.why ? o.why + '。' : ''}見えていないキャラは、入れた試合と使用率のデータから推測しています。`));
  }
  const sgn = v => (v >= 0 ? '+' : '') + Number(v).toFixed(2), name = id => (CH.get(id) || {}).name || String(id), icon = id => h('span', { class: 'dp-icon', html: charIconHTML(CH.get(id), { lazy: true, decorative: true }) });

  /* ---------- 読み取り ---------- */
  function addMatch(slots, t, old) {   // old = 同じ動画の読み直し。その試合を置きかえ、時刻はそのまま
    const m = blank(); m.t = t; let over = 0;
    slots.forEach((all, i) => { const s = SLOTS[i], d = m.decks[s], q = [], list = all.slice(); while (list.length > 5) { const weak = list.filter(e => !e.sure).sort((x, y) => x.score - y.score)[0]; if (!weak) break; list.splice(list.indexOf(weak), 1) } for (const e of list) { if (!CH.has(e.id) || d.includes(e.id)) continue; if (d.length >= 5) { over++; continue } d.push(e.id); q.push(e.sure ? 0 : [...new Set([...e.same, ...e.others])].filter(id => id !== e.id && CH.has(id))) } if (q.some(Boolean)) m.q[s] = q });
    const n = SLOTS.reduce((a, s) => a + count(m.decks[s]), 0), i = old ? S.matches.indexOf(old) : -1; if (!n) throw new Error('キャラを読み取れませんでした。「細かい設定」でゲームの画面を囲んで、もう一度読んでください');
    if (i >= 0) { m.t = old.t; S.matches[i] = m; cur = i } else { S.matches.push(m); if (S.matches.length > MAX_MATCH) S.matches.shift(); cur = S.matches.length - 1 } fileMatch = m; edit = null; save(); drawMatches();
    return `${when(m.t)} の試合を記録しました(${n}体)${over ? '。1つの枠に6体以上見えました。2試合以上が入った動画なら、「細かい設定」で1試合ずつに区切ってください' : ''}`;
  }
  async function readFile(f, old) {
    if (!f) return; await idle(); if (busy) return; const t0 = Date.now(); let ok = false; if (!old) fileMatch = null; say('added', ''); const ac = new AbortController(), me = busy = { kind: 'read', stop: () => { ac.abort(); DeckpickMedia.cancel() } }; lockUI(); file = f; el('fine-draw').disabled = false; let lock = null, t = 0;
    try {
      await loadScriptOnce('deckpick-media.js?v=' + VER); try { lock = await navigator.wakeLock.request('screen') } catch {}
      const bar = el('bar'), cv = el('view'), onStep = s => say('read-status', s); let r; bar.hidden = false; bar.value = 0;
        const sec = id => { const v = el(id).value.normalize('NFKC').trim(), m = v.match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/); return m ? (+m[1] || 0) * 60 + +m[2] : 0 };
        r = await DeckpickMedia.readVideo(file, { crop, from: sec('from'), to: sec('to'), signal: ac.signal, onStep, onFrame(v, at, p, a) {
          const now = performance.now(); if (now - t > 250) { t = now; const f = Math.min(1, 320 / Math.max(v.videoWidth, v.videoHeight)); cv.width = v.videoWidth * f; cv.height = v.videoHeight * f; cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height); cv.hidden = false }
          bar.value = p; if (a) onStep(`読み取り中 ${Math.round(p * 100)}%・${a.seen.reduce((x, y) => x + y, 0)}体。終わるまで、この画面を開いたままにしてください`);
        } });
      say('added', addMatch(r.slots, t0, old)); say('read-status', ''); ok = true;
    } catch (e) { if (!ac.signal.aborted) console.error(e); say('read-status', ac.signal.aborted ? '中止しました' : e.message || String(e)) } finally { busy = null; el('bar').hidden = true; el('view').hidden = true; if (lock) lock.release().catch(() => {}); lockUI() }
    if (ok) { go('check'); el('views').scrollIntoView({ block: 'nearest' }) }   // 読めたら、その試合のデッキを開いて見せる
  }
  function lockUI() { const r = busy && busy.kind === 'read', c = busy && busy.kind === 'calc'; for (const id of ['video', 'add', 'go-deck', 'del']) el(id).disabled = !!r; el('run').disabled = !!busy; el('event-body').inert = !!r; el('event-lock').hidden = !r; el('again').disabled = !!r || !file; if (go) go.mark(); el('read-stop').hidden = !r; el('stop').hidden = !c }
  /* 範囲を囲む */
  function bindCrop() {
    const cv = el('crop'), box = el('crop-box'); let a = null; const pos = e => { const r = cv.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))] };
    const paint = () => { box.hidden = !crop; if (crop) Object.assign(box.style, { left: crop.x * 100 + '%', top: crop.y * 100 + '%', width: crop.w * 100 + '%', height: crop.h * 100 + '%' }); say('crop-note', crop ? '囲んだ範囲だけを読みます' : '囲まなければ、画面全体から自動で探します') };
    cv.addEventListener('pointerdown', e => { a = pos(e); cv.setPointerCapture(e.pointerId); e.preventDefault() });
    cv.addEventListener('pointermove', e => { if (!a) return; const b = pos(e); crop = { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) }; paint() });
    const end = () => { if (a && crop && (crop.w < .1 || crop.h < .1)) crop = null; a = null; paint() }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    const draw = async () => { try { await loadScriptOnce('deckpick-media.js?v=' + VER); await DeckpickMedia.preview(file, el('crop-at').value / 100, cv); el('crop-wrap').hidden = false; paint() } catch (e) { say('crop-note', e.message || String(e)) } };
    el('fine-draw').addEventListener('click', draw); el('crop-at').addEventListener('change', () => { if (file && !el('crop-wrap').hidden) draw() }); el('crop-clear').addEventListener('click', () => { crop = null; paint() });
    el('again').addEventListener('click', () => { readFile(file, fileMatch) }); paint();
  }

  /* ---------- 10デッキの確認 ---------- */
  function drawMatches() {
    const m = match(), has = S.matches.some(seen), any = S.matches.length > 0, body = el('match-body'); el('match-card').hidden = !any; el('check-none').hidden = any; for (const id of ['cond-card', 'res-card']) el(id).hidden = !has; el('deck-none').hidden = has; el('match-card').append(body); body.hidden = !m; el('video-next').hidden = !has; TP.main(el('video'), !has); if (go) go.mark();
    el('log').replaceChildren(...S.matches.map((x, i) => { const on = i === cur, k = doubts(x); return h('li', { class: 'dp-game' + (on ? ' dp-on' : '') }, [h('button', { type: 'button', class: 'dp-game-h', 'data-i': i, 'aria-expanded': String(on), onclick() { cur = on ? -1 : i; edit = null; drawMatches(); el('log').querySelector(`[data-i="${i}"]`).focus() } }, [h('span', { class: 'dp-name' }, when(x.t)), h('span', { class: 'dp-label' }, `${SLOTS.reduce((a, s) => a + count(x.decks[s]), 0)}体${k ? `・「?」${k}体` : ''}`)])]) }).reverse());
    say('log-count', any ? `${S.matches.length}試合` : ''); if (!m) return; el('log').querySelector('.dp-on').append(body);
    const q = doubts(m), n = SLOTS.reduce((a, s) => a + count(m.decks[s]), 0); say('match-note', `${q ? `「?」の${q}体は自信がありません。押すと候補が出ます。` : n < 50 ? 'キャラを押すと直せます。' : ''}空いた枠は計算のときに推測します。`);
    el('rows').replaceChildren(...['上のチーム', '下のチーム'].map((t, g) => h('div', { class: 'dp-side', role: 'group', 'aria-label': t }, [h('h3', {}, t), h('div', { class: 'dp-team' }, SLOTS.slice(g * 5, g * 5 + 5).flatMap(s => [rowOf(s), edit && edit.s === s ? editOf(s, edit.i) : null].filter(Boolean)))])));
  }
  function rowOf(s) {
    const m = match(), d = m.decks[s], q = m.q[s] || [], kids = [];
    for (let i = 0; i < 5; i++) { const id = d[i], on = edit && edit.s === s && edit.i === i, un = id != null && !!q[i]; kids.push(h('button', { type: 'button', class: 'dp-cell' + (un ? ' dp-unsure' : '') + (id == null ? ' dp-empty' : ''), 'data-cell': s + ':' + i, 'aria-expanded': String(!!on), 'aria-label': `${seatName(s)}の${i + 1}体目 ${id == null ? '空き' : name(id)}${un ? '(自信なし)' : ''}`, onclick() { if (id == null) return pick(s, i); edit = on ? null : { s, i }; drawMatches(); const b = document.querySelector(`[data-cell="${s}:${i}"]`); if (b) b.focus() } }, id == null ? '+' : [icon(id), un ? h('span', { class: 'dp-mark', 'aria-hidden': 'true' }, '?') : null])) }
    return h('div', { class: 'dp-pcard' + (s === S.self ? ' dp-me' : '') }, [h('div', { class: 'dp-seat' }, [h('span', {}, seatName(s)), s === S.self ? h('span', { class: 'dp-pill' }, '自分') : null]), h('div', { class: 'dp-row5' }, kids)]);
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

  /* ---------- 条件 ---------- */
  const sw = (id, list, get, setv) => { const box = el(id); box.replaceChildren(...list.map(([v, label, sub]) => h('button', { type: 'button', role: 'radio', 'data-v': v, onclick() { setv(v); save(); drawOpts() } }, [label, sub ? h('small', {}, sub) : null]))); box.dp = get };
  function drawOpts() {
    for (const id of ['level']) { const b = el(id), v = b.dp(); for (const x of b.children) { const on = x.dataset.v === v; x.classList.toggle('active', on); x.setAttribute('aria-checked', String(on)); if (id === 'level') x.hidden = ORDER.indexOf(x.dataset.v) > 1 && !ended() } }
    el('self').value = S.self;
    drawUses(); drawMatches();
  }
  const shText = sh => sh === '全' ? '縛りなし' : sh + '縛り', dayText = d => `${shText(d.sh)}・コスト ${d.cap}`;
  function drawUses() {
    const n = S.matches.filter(seen).length, q = S.matches.reduce((a, m) => a + doubts(m), 0);
    say('uses', [n ? `試合 ${n}` : '試合がまだありません', q ? `自信のないキャラ ${q}体(「読み取りの確認」で直せます)` : ''].filter(Boolean).join('・'));
  }
  const lbName = (k, n) => k >= n ? '完凸' : k ? k + '凸' : '無凸';
  const lbOf = c => { const n = +(c.details && c.details.limitBreak) || 0; return n > 0 ? n : 0 };

  /* ---------- 手順(1 イベント設定 → 2 動画を選ぶ → 3 読み取りの確認 → 4 デッキ) ---------- */
  const settle = () => { event().ok = event().ok || '2026-01-01'; save(); go('video'); el('views').scrollIntoView({ block: 'nearest' }) };   // ok = 「次へ」を押したことがある印(前の形に合わせて日付の文字)
  function stepOf(k) {
    const E = event(), n = S.matches.filter(seen).length, q = S.matches.reduce((a, m) => a + (m.ok ? 0 : doubts(m)), 0);
    return k === 'event' ? { done: !!E.ok, sub: E.name + (E.days.length > 1 ? `・${dayName(E, E.day)}` : '') } : k === 'video' ? { done: n > 0, sub: busy && busy.kind === 'read' ? '読み取り中' : n ? `${n}試合` : '' } : k === 'check' ? { done: n > 0 && !q, sub: q ? `「?」${q}体` : '' } : { done: false, sub: calcing() ? '計算中' : '' };
  }

  /* ---------- イベント設定 ---------- */
  const resetRes = () => { quit(); ranKey = ''; last = null; el('results').replaceChildren(TP.empty(NO_RESULT)); say('run-status', '') };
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
    const th = S.theme, D = day(); say('theme-count', `${th.length}体${D.theme ? `(${dayName(E, E.day)}の分)` : ''}`); el('theme-list').replaceChildren(...(th.length ? th.map(id => tile(id, { kids: TP.cross(CH.get(id), () => { S.theme = th.filter(x => x !== id); edited() }) })) : [TP.empty('まだ選んでいません')]));
    say('ev-miss', E.src && E.miss.length ? `補正に入れていないもの: ${E.miss.join('、')}` : ''); say('ev-rule', D.rule ? `この日のルール: ${D.rule}${/レア度|デッキ上限/.test(D.rule) ? '(レア度やデッキの数の縛りは、おすすめのデッキには入りません)' : ''}` : '');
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
    el('theme-pick').addEventListener('click', () => openMultiPicker({ title: '補正キャラを選ぶ', tabsTop: true, confirmLabel: 'このキャラで決定', initialChars: S.theme.map(id => CH.get(id)), onConfirm(l) { S.theme = [...new Set(l.map(c => c.id))].filter(id => CH.has(id)); edited() } }));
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
      if (main && !busy && !touched && event() !== evs[0] && (event().auto || !known.has(main.src) && main.end >= t) || event() !== cur0) use(evs.includes(event()) && touched ? event() : evs[0] || event()); else if (cur0.mod !== mods) changed(); else drawEvent();
    } catch (e) { console.warn(e); say('news-status', `${e.message}。属性縛りなどは、下で自分で入れられます`) }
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
    bindEvent(); el('self').addEventListener('change', e => { S.self = e.target.value; save(); drawOpts() }); CharaAssets.onChange(() => { syncOwn(); drawUses() });
    for (const id of ['video', 'add']) el(id).addEventListener('click', () => { go('video'); el('video-file').click() }); for (const b of document.querySelectorAll('#dp-app [data-go-video]')) b.addEventListener('click', () => go('video')); el('video-file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; readFile(f) });
    el('read-stop').addEventListener('click', () => { if (busy && busy.kind === 'read') busy.stop() }); el('run').addEventListener('click', run); el('stop').addEventListener('click', () => { if (busy) { busy.stop = true; DeckpickCalcCancel() } });
    el('del').addEventListener('click', () => { if (!match() || !confirm(`${when(match().t)} の試合を削除しますか?`)) return; if (match() === fileMatch) fileMatch = null; S.matches.splice(cur, 1); say('added', ''); cur = Math.max(0, Math.min(cur, S.matches.length - 1)); edit = null; save(); drawMatches(); drawUses(); });
    el('results').replaceChildren(TP.empty(NO_RESULT)); el('video-next').addEventListener('click', () => go('check')); el('go-deck').addEventListener('click', () => { S.matches.forEach(m => { m.ok = true }); save(); go('deck'); el('views').scrollIntoView({ block: 'nearest' }); if (!busy && !last && S.matches.some(seen)) run() });
    go = TP.steps(el('views'), 'dp-tab-', stepOf, k => { if (k === 'deck') { drawOpts(); auto() } if (k === 'event') drawEvent() });
    bindCrop(); drawEvent(); drawOpts(); lockUI(); go(!event().ok ? 'event' : S.matches.length ? 'check' : 'video');
    for (const t of ['pointerdown', 'keydown']) el('app').addEventListener(t, () => { touched = true }, { once: true }); latest();   // もう触り始めていたら、開いているイベントは切り替えない
  };
})();
