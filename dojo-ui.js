/* 対戦の練習場のページ(#page-dojo)。page-loaders.js の openDojo が、最初に開いたときに読む。
   縛り・コスト → デッキ → 試合(仮想対戦の画面 battle-ui.js の battlePlay を使う)→ 結果 → 次の試合のデッキ…。
   ほかの9人のデッキは、その場で dojo-kumu.js が作る(一覧からは出さない)。計算は dojo-engine.js、試合の比べと採点は dojo-worker.js(試合中に裏で)。保存キーは eigoDojo。部品は tool-parts.js */
window.initDojo = function () {
  'use strict';
  const TP = window.ToolParts, h = TP.h, DJ = window.Dojo, el = (id) => document.getElementById('dj-' + id), VER = '20261226-hy3', KEY = 'eigoDojo';
  const ROSTER = window.zukanToRoster({ characters: chars }), BY = new Map(ROSTER.map((r) => [r.id, r])), CH = new Map(chars.map((c) => [c.details?.id ?? c.id, c]));
  const OTHERS = [1, 2, 3, 4, 5, 6, 7, 8, 9], NG = 200, NR = 200, R0 = 5, NEED = 60, S1 = 75, S2 = 180, SAME = 0.2, SEE = [[5, '速い'], [10, 'ふつう'], [16, '遅い']], KEEPS = 16;   // SEE = 環境の変わる速さ = 次のデッキを作るときに見る新しい試合の数、KEEPS = 覚えておく試合の数、NG = 採点の試合数、NR = デッキ作りの1回の試合数、NEED = 1試合ぶんのデッキ作りに要る回数、S1・S2 = 1試合目の前・試合と試合の間にかける秒数の上限(それでも R0 回はする)。試合中も少ない係で計算を進め、NEED に届かなかった分を試合の合間に続ける。変更の良し悪しは、平均ランク点の差が SAME より大きいときだけ言う
  const PIC = { 全: 7, 火: 1, 水: 2, 風: 3, 火水: 4, 水風: 5, 火風: 6 }, RANK = { 2: '完全勝利', 1: '勝利', 0: '引き分け', '-1': '敗北', '-2': '完全敗北' };
  const NEW = () => ({ si: 0, cap: 350, mine: [null, null, null, null, null], fix: {}, last: null, hist: [], see: 10, cur: null, pool: null, job: null, grade: null, seed: (Math.random() * 1e9) | 0 });
  /* mine = 自分のデッキ、fix = 手で決めた席(その1試合だけ)、last = 前の試合 {n, decks, was(その前の10デッキ), point, turns}、hist = 新しい試合の10デッキ(古い順に KEEPS 試合まで)、see = 環境の変わる速さ、cur = 次の試合の10デッキ、pool = 作ったデッキの強い順 [[ids, 良さ]…]、job = 採点の頼み、grade = 採点の結果、know = 学んだ「性能の数字 → 強さ」(条件を替えても使う) */
  let D = NEW(), show, playing = false, sel = null, msg = '';
  const known = (d) => Array.isArray(d) && d.length === 5 && d.every((id) => id == null || BY.has(id)), all10 = (a) => Array.isArray(a) && a.length === 10 && a.every(known);
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (j) D = j.cap ? { ...D, ...j } : { ...D, si: j.si || 0, cap: (DJ.BANDS[j.bi] || DJ.BANDS[2])[1], mine: j.mine };   // 一覧のデッキを使っていた前の版の記録は、自分のデッキと条件だけ引き継ぐ
  } catch {}
  if (Array.isArray(D.mine)) D.mine = D.mine.map((id) => (BY.has(id) ? id : null));   // 図鑑から消えたキャラの枠は空にする
  if (!known(D.mine) || !Object.values(D.fix).every(known) || (D.last && !all10(D.last.decks)) || (D.cur && !all10(D.cur)) || (D.cur && !D.pool) || (D.pool && !D.pool.every((x) => known(x[0])))) D = { ...NEW(), si: D.si, cap: D.cap, mine: known(D.mine) ? D.mine : NEW().mine };
  if (!SEE.some(([n]) => n === D.see)) D.see = 10;
  if (!Array.isArray(D.hist) || !D.hist.every(all10) || (D.last && !D.hist.length)) D.hist = D.last ? [D.last.was, D.last.decks].filter(all10) : [];   // 前の版の記録には無い
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch {} };
  const cap = () => D.cap, allow = () => DJ.SH[D.si][1], full = (d) => d.every((x) => x != null), cost = (d) => DJ.cost(d, BY);
  const okAttr = (id) => !allow() || BY.get(id).attrs.some((a) => allow().includes(a));
  const deckOf = (p) => (p === 0 ? D.mine : D.fix[p] || D.last.decks[p]);
  const bad = (d) => (!full(d) ? '5体そろっていません' : cost(d) > cap() ? `コストが${cost(d) - cap()}多い` : '');
  const who = (p) => (p === 0 ? '自分' : DJ.IDS[p]);

  /* ---------- 縛り・コスト ---------- */
  function setCond(k, v) {
    if (D[k] === v) return;
    if (D.last && !confirm('今の練習を終わりにして、1試合目から始めますか？')) return draw();
    clear(); D = { ...NEW(), si: D.si, cap: D.cap, mine: D.mine, know: D.know, see: D.see, [k]: v }; soon();
    D.mine = D.mine.map((id) => (id != null && okAttr(id) ? id : null)); save(); draw();
  }
  /* 環境の変わる速さ。見る試合が変わるときだけ、次の試合のデッキを作り直す(試合中は、残りの計算から新しい方を使う) */
  function setSee(n) {
    if (D.see === n) return;
    const redo = D.last && !playing && Math.min(D.see, D.hist.length) !== Math.min(n, D.hist.length); D.see = n;
    if (redo) { clear(); gen.n = 0; D.cur = null; soon(); } save(); draw();
  }
  function drawCond() {
    if (!el('see').firstChild) el('see').append(...SEE.map(([n, t]) => h('button', { type: 'button', 'data-see': n, onclick: () => setSee(n) }, t)));
    for (const b of el('see').children) { const on = +b.dataset.see === D.see; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); }
    el('sh').replaceChildren(...DJ.SH.map(([n], i) => h('button', { type: 'button', class: 'reset-btn tp-attr', 'aria-label': n === '全' ? '縛りなし' : [...n].join('と'), 'aria-pressed': String(D.si === i), disabled: playing, onclick: () => setCond('si', i) }, h('img', { src: `chara/ui/attr${PIC[n]}.png`, alt: '', width: 28, height: 28 }))));
    if (!el('cap').contains(document.activeElement)) el('cap').innerHTML = capInputHTML(D.cap);
    for (const x of el('cap').querySelectorAll('input')) x.disabled = playing;
  }

  /* ---------- デッキ ---------- */
  const tile = (id, o) => TP.tile(CH.get(id), o);
  function setSlot(p, i, id) {
    const d = deckOf(p).slice(); d[i] = id; const ids = d.filter((x) => x != null);
    msg = id == null ? '' : !BY.has(id) ? 'このキャラは対戦に使えません' : !okAttr(id) ? '縛りの属性ではありません' : new Set(ids).size < ids.length ? '同じキャラは1体までです' : ids.filter((x) => BY.get(x).r === '伝').length > 1 ? '伝は1体までです' : '';
    if (msg) return false;
    if (p === 0) D.mine = d; else D.fix[p] = d;
    save(); draw(); return true;
  }
  function openPick(p, i) {
    sel = { p, i }; msg = ''; pickDeck();
    openBattlePicker((c) => {
      const id = c?.details?.id ?? c?.id, d = deckOf(p), at = sel.i ?? d.indexOf(null);
      if (at < 0) msg = '入れ替える枠を押してください';
      else if (setSlot(p, at, id)) { const nx = deckOf(p).indexOf(null); sel.i = nx < 0 ? null : nx; if (nx < 0 && !bad(deckOf(p))) { document.getElementById('picker').hidden = true; return; } }
      pickDeck();
    }, `${who(p)}のデッキ`, true);
    pickDeck();
  }
  function pickDeck() {
    const { p } = sel, d = deckOf(p);
    document.getElementById('pickerDeck').replaceChildren(h('div', { class: 'pk-deck-cost', role: 'status' }, ['合計コスト ', h('b', null, `${cost(d)} / ${cap()}`), msg ? h('span', { class: 'dj-msg' }, msg) : null]),
      h('div', { class: 'pk-deck-slots' }, d.map((id, i) => h('div', { class: 'pk-deck-slot' + (sel.i === i ? ' on' : '') }, id == null
        ? h('button', { type: 'button', class: 'tile empty', 'aria-label': `${i + 1}番目に入れる`, 'data-char-drag': `dojo:${p}:${i}`, onclick() { sel.i = i; msg = ''; pickDeck(); } }, '＋')
        : h('div', { class: 'dj-pk' }, [tile(id, { tag: 'button', name: false, cls: sel.i === i ? 'tp-on' : '', attrs: { 'data-char-drag': `dojo:${p}:${i}`, 'aria-label': `${CH.get(id).name}を入れ替える`, onclick() { sel.i = i; msg = ''; pickDeck(); } } }), TP.cross(CH.get(id), () => { setSlot(p, i, null); sel.i = i; pickDeck(); })])))));
  }
  const at = (id) => id.split(':').map(Number);
  registerCharDrag('dojo', {
    get: (id) => { const [p, i] = at(id), x = deckOf(p)[i]; return x == null ? null : CH.get(x) || null; },
    swap: (a, b) => { const [p, i] = at(a), [q, j] = at(b); if (p !== q) return; const d = deckOf(p).slice(); [d[i], d[j]] = [d[j], d[i]]; if (p === 0) D.mine = d; else D.fix[p] = d; save(); draw(); if (sel && !document.getElementById('picker').hidden) pickDeck(); },
    place: (id, c) => { const [p, i] = at(id); setSlot(p, i, c?.details?.id ?? c?.id); if (sel && !document.getElementById('picker').hidden) pickDeck(); },
  });
  const five = (d, p, edit) => h('ol', { class: 'tp-five' }, d.map((id, i) => h('li', null, id == null
    ? h('button', { type: 'button', class: 'dj-empty', 'aria-label': `${i + 1}番目に入れる`, 'data-char-drag': `dojo:${p}:${i}`, onclick: () => openPick(p, i) }, '＋')
    : tile(id, edit ? { tag: 'button', attrs: { 'data-char-drag': `dojo:${p}:${i}`, onclick: () => openPick(p, i) } } : {}))));
  const seat = (p, d, side, edit) => h('div', { class: 'dj-seat', 'data-seat': p }, [h('b', null, who(p)), five(d, p, edit), h('div', { class: 'dj-side' }, side)]);
  function drawDeck() {
    const list = [h('section', { class: 'dj-card', id: 'dj-mine' }, [h('h2', { class: 'tp-h' }, `${(D.last?.n || 0) + 1}試合目の自分のデッキ`), seat(0, D.mine, h('span', { class: cost(D.mine) > cap() ? 'dj-msg' : '' }, `${cost(D.mine)} / ${cap()}`), true)])];
    if (D.last) list.push(h('section', { class: 'dj-card', id: 'dj-others' }, [h('h2', { class: 'tp-h' }, '前の試合のほかの9人'), ...OTHERS.map((p) => seat(p, deckOf(p), D.fix[p] ? h('button', { type: 'button', class: 'mini-reset', onclick() { delete D.fix[p]; save(); draw(); } }, 'AIに任せる') : [], true))]));
    el('decks').replaceChildren(...list);
    const m = bad(D.mine), o = OTHERS.find((p) => D.fix[p] && bad(D.fix[p]));
    el('start').textContent = playing ? '試合に戻る' : full(D.mine) ? '試合を始める' : 'デッキを組む';
    const wait = !playing && full(D.mine) && !m && o == null && thinking() && !gen.err;
    el('start').disabled = !playing && full(D.mine) && (!!m || o != null || wait);
    const T = trial && trial.key === tryKey() ? trial : null; el('try').disabled = playing || !full(D.mine) || !!m || o != null || !D.cur || !!(T && T.now == null && !T.err);
    el('try-out').textContent = playing || !T ? '' : T.err ? '採点できませんでした' : T.now == null ? '計算中' : `${T.now}点`;
    el('miss').textContent = playing ? '' : full(D.mine) && m ? m : o != null ? `${who(o)}: ${bad(D.fix[o])}` : gen.err ? 'デッキを作れませんでした' : wait ? '計算中' : '';
  }

  /* ---------- 試合 ---------- */
  function start() {
    if (playing) return show('play');
    if (!full(D.mine)) return openPick(0, D.mine.indexOf(null));
    if (thinking()) { prep(); return draw(); }
    const L = D.last, decks = D.cur.map((d, p) => (p === 0 ? D.mine : D.fix[p] || d).slice());
    const job = L ? { last: L, fix: { ...D.fix }, pool: D.pool, mine: D.mine.slice(), seed: D.seed } : null;
    playing = { decks, job }; page('dojo');
    const ok = battlePlay.start({ setup: DJ.setup(decks, BY), shibari: DJ.SH[D.si][0], band: DJ.BANDS[DJ.bandOf(D.cap)][0], cap: D.cap, mine: 'A1', seed: (D.seed % 100000) + 1,
      onDone(r) {
        playing = false; D.last = { n: (L?.n || 0) + 1, decks, was: L?.decks || null, point: r.point, turns: r.turns }; D.hist = [...D.hist, decks].slice(-KEEPS);
        D.job = job; D.grade = job?.out || null; D.fix = {}; D.seed = (D.seed * 7 + 13) % 1e9; D.cur = null; save(); wake(); prep(); draw(); show('deck'); window.scrollTo(0, 0);
      },
      onQuit() { playing = false; wake(); draw(); show('deck'); } });
    if (!ok) { playing = false; el('miss').textContent = '試合を始められませんでした'; return; }
    trial = null; pool.jobs = pool.jobs.filter((j) => j.kind !== 'try'); draw(); show('play'); prep();
  }

  /* ---------- ほかの9人のデッキを、その場で作る ---------- */
  const gen = { id: 0, busy: false, err: false, P: null, w: null, n: 0, job: null };   // id = 今の計算の番号(条件を変えたら増やして、前の計算の答えを捨てる)、P = 比べているデッキ、w = 学ぶ係、n = 次の試合のために作り替えた回数、job = 今の試合の採点
  const thinking = () => !D.cur;
  let later = 0; const soon = () => { clearTimeout(later); later = setTimeout(prep, 600); };
  /* 学ぶ係(dojo-grow-worker.js)に頼んで、答えを待つ */
  const ask = (q) => new Promise((yes, no) => { const w = gen.w; w.onmessage = ({ data: r }) => (r.err ? no(new Error(r.err)) : yes(r)); w.onerror = () => no(new Error('計算の係が動きません')); w.postMessage(q); });
  /* 図鑑の性能からその場でデッキを組む → 混ぜて戦わせて学ぶ → 強い物を残して作り替える、を go(回数) が真の間くり返す。near = この練習の新しい試合の10デッキ(D.see 試合まで)。3割の席を、その中のどれかの試合の同じ席のデッキにして、その環境に強い物を選ぶ */
  async function grow(go, near, rnd) {
    const id = gen.id, any = (L) => L[Math.floor(rnd() * L.length)], many = (k, f) => Array.from({ length: k }, f), take = (r) => { gen.P = r.P; if (r.best.length) gen.best = r.best; if (r.know) D.know = r.know; };
    if (!gen.w) { gen.w = new Worker('dojo-grow-worker.js?v=' + VER); const r = await ask({ start: { roster: ROSTER, si: D.si, cap: D.cap, seed: D.seed + 3, first: D.pool ? D.pool.map((x) => x[0]) : null, know: D.know || null } }); if (id !== gen.id) return false; take(r); }
    if (gen.P.length < 10) throw new Error('この条件で組めるデッキがありません');
    while (go()) {
      const N = near(), g = many(NR, () => many(10, (_, p) => (N.length && rnd() < 0.3 ? any(N)[p] : any(gen.P)))), res = await new Promise((ok) => { if (!put('grow', g.map((d) => [d, Math.floor(rnd() * 1e9)]), ok, true)) ok(null); });
      if (id !== gen.id) return false; if (!res) throw new Error('計算の係が動きません');
      const r = await ask({ feed: g.map((d, k) => [d, res[k]]) }); if (id !== gen.id) return false; take(r); gen.n++;
    }
    return true;
  }
  /* 強い物ほど選ばれやすく1つ引く。同じ組の人と4体以上同じデッキと、ほかの人と全く同じデッキは避ける */
  function pick(L, rnd, mates = [], all = []) {
    const far = L.filter(([d]) => !all.some((m) => m && m.join() === d.join()) && !mates.some((m) => m.filter((id) => d.includes(id)).length >= 4)), A = far.length ? far : L, w = A.map(([, v]) => Math.exp((v - A[0][1]) / 0.15));
    let t = rnd() * w.reduce((a, x) => a + x, 0); for (let i = 0; i < A.length; i++) { t -= w[i]; if (t < 0) return A[i][0].slice(); } return A[0][0].slice();
  }
  const mates = (all, p) => (p < 5 ? all.slice(0, 5) : all.slice(5)).filter((d, i) => d && i !== p % 5);
  /* 次の試合の9人のデッキを作る。1試合目の前は条件が決まったとき、2試合目からは前の試合の最中に始める。試合中は採点とデッキ作りだけ進め、終わったら足りない分を続けてから組み替える。
     2試合目からは、学んだ物を引き継ぎ、新しい試合の相手に強い物を選ぶ。負けた人ほどデッキを変える */
  async function prep() {
    if ((D.cur && !playing) || gen.busy) return;
    const id = ++gen.id, rnd = DJ.random(D.seed + 3), near = () => (playing ? [...D.hist, playing.decks] : D.hist).slice(-D.see); if (!D.last && !playing) { quitGrow(); gen.n = 0; } gen.busy = true; gen.err = false; if (!playing) drawDeck();
    try {
      const job = playing ? playing.job : D.job && !D.grade ? D.job : null; if (job && !job.out) { await grade(job); if (id !== gen.id) return; }
      let t0 = 0; const more = () => { if (playing) return gen.n < NEED; t0 = t0 || Date.now(); return gen.n < R0 || (gen.n < NEED && Date.now() - t0 < (D.last ? S2 : S1) * 1000); };
      if (!await grow(more, near, rnd)) return;
      if (playing) return;   // 要る分は試合中に終わった。組み替えは、試合の結果が出てから
      const L = D.last; D.pool = gen.best; const all = L ? L.decks.map((d) => d.slice()) : [];
      if (L) { for (const p of OTHERS) if (!DJ.keeps(p, L.point, rnd)) all[p] = pick(D.pool, rnd, mates(all, p), all); } else for (let p = 0; p < 10; p++) all[p] = pick(D.pool, rnd, mates(all, p), all);
      D.cur = all; gen.n = 0; save();
    } catch (e) { if (id === gen.id) { console.error(e); gen.err = !D.cur; } } finally { if (id === gen.id) { gen.busy = false; if (!playing) drawDeck(); } }
  }

  /* ---------- 裏の計算: 仕事 {kind, games: [[10席, seed]…], res} を、何本かの係で進める。頼んだ順 ---------- */
  const quitGrow = () => { if (gen.w) gen.w.terminate(); gen.w = gen.P = null; };
  const pool = { ws: [], jobs: [], bad: false };
  function clear() { for (const w of pool.ws) w.terminate(); for (const j of pool.jobs) j.end(null); pool.ws = []; pool.jobs = []; gen.id++; gen.busy = gen.err = false; quitGrow(); gen.best = null; trial = null; }
  function fail() { clear(); pool.bad = true; gen.err = !D.cur; if (D.job && !D.grade) D.grade = { err: true }; save(); if (!playing) draw(); }
  /* 試合中に動かす係は3分の1まで(画面をカクカクさせない) */
  const room = (w) => !playing || pool.ws.filter((x) => x !== w && x.job).length < Math.max(1, Math.floor(pool.ws.length / 3));
  const wake = () => { for (const w of pool.ws) if (w.ok && !w.job) give(w); };
  function give(w) {
    const j = room(w) && pool.jobs.find((x) => x.next < x.games.length); if (!j) { w.job = null; return; }
    w.job = j; w.at = j.next; j.next += j.mix ? 5 : 10; w.postMessage({ games: j.games.slice(w.at, j.next), mix: j.mix });
  }
  function put(kind, games, end, mix) {
    if (pool.bad) return false;
    pool.jobs.push({ kind, games, end, mix, res: [], next: 0, fin: 0 });
    if (pool.ws.length) { wake(); return true; }
    const N = Math.max(1, Math.min(matchMedia('(pointer:coarse)').matches ? 3 : 8, (navigator.hardwareConcurrency || 4) - 2));
    for (let k = 0; k < N; k++) {
      const w = new Worker('dojo-worker.js?v=' + VER); pool.ws.push(w);
      w.onerror = () => { if (pool.ws.includes(w)) fail(); };
      w.onmessage = ({ data: r }) => {
        if (!pool.ws.includes(w)) return; if (r.err) return fail(); if (r.ready) { w.ok = true; return give(w); }
        const j = w.job, at = w.at; give(w);
        if (!pool.jobs.includes(j)) return;
        r.v.forEach((v, i) => (j.res[at + i] = v)); j.fin += r.v.length;
        if (j.fin >= j.games.length) { pool.jobs.splice(pool.jobs.indexOf(j), 1); j.end(j.res); }
      };
      w.postMessage({ roster: ROSTER });
    }
    return true;
  }
  const rate = () => '計算中';
  /* 採点: 自分のデッキ・変える前・周りの人が使いそうなデッキ・作ったデッキの上位2つを、同じ相手で戦わせる */
  const grade = (job) => new Promise((fin) => {
    const rnd = DJ.random(job.seed + 77), old = job.last.decks[0], same = old.join() === job.mine.join(), A = job.pool;
    const next = () => OTHERS.map((p) => job.fix[p] || (DJ.keeps(p, job.last.point, rnd) ? job.last.decks[p] : pick(A, rnd)));
    const top = A.map((x) => x[0]).filter((d) => d.join() !== job.mine.join()).slice(0, 2), set = [null, job.mine, ...(same ? [] : [old]), ...top], games = [];
    for (let i = 0; i < NG; i++) { const x = next(), avg = pick(A, rnd); for (const d of set) games.push([[d || avg, ...x], i + 1]); }
    const ok = put('grade', games, (res) => {
      if (!res) return fin();
      const v = set.map((_, k) => { let s = 0; for (let i = 0; i < NG; i++) s += res[i * set.length + k]; return s / NG; }), g = (k) => DJ.grade(v[k], v[0]), at = set.length - top.length;
      let b = -1; top.forEach((_, k) => { if (v[at + k] > v[1] && (b < 0 || v[at + k] > v[at + b])) b = k; });
      const done = { now: g(1), old: same ? null : g(2), diff: same ? null : +(v[1] - v[2]).toFixed(3), best: b < 0 ? null : top[b], bestAt: b < 0 ? null : g(at + b), mine: job.mine, was: old };
      job.out = done; if (D.job === job) { D.grade = done; save(); drawResult(); }
      fin();
    });
    if (!ok) { job.out = { err: true }; if (D.job === job) { D.grade = job.out; save(); } fin(); }
  });

  /* 試合をせずに、自分のデッキを採点する。ほかの9人は試合ごとに、AIが作った強いデッキから引き直す(手で決めた席はそのデッキ) */
  let trial = null; const tryKey = () => JSON.stringify([D.mine, D.fix, D.cur, D.si, D.cap]);
  function tryMine() {
    const t = trial = { key: tryKey(), now: null }, rnd = DJ.random(D.seed + 91), games = [];
    for (let i = 0; i < NG; i++) { const avg = pick(D.pool, rnd), x = OTHERS.map((p) => D.fix[p] || pick(D.pool, rnd)); for (const d of [avg, D.mine]) games.push([[d, ...x], i + 1]); }
    const ok = put('try', games, (res) => { if (trial !== t) return; if (!res) t.err = true; else { const v = [0, 1].map((k) => { let s = 0; for (let i = 0; i < NG; i++) s += res[i * 2 + k]; return s / NG; }); t.now = DJ.grade(v[1], v[0]); } drawDeck(); });
    if (!ok) t.err = true; drawDeck();
  }

  /* ---------- 結果 ---------- */
  function drawResult() {
    const L = D.last, out = el('out'); if (!L) return out.replaceChildren(TP.empty('まだ試合をしていません'));
    const G = D.grade, my = L.point.A, line = (t, d) => h('div', { class: 'dj-line' }, [h('h3', null, t), five(d, 0, false)]);
    const card = L.was ? h('section', { class: 'dj-card', id: 'dj-grade' }, [h('h2', { class: 'tp-h' }, 'デッキの読み'), ...(G?.err ? [TP.empty('採点できませんでした')] : !G ? [h('p', { class: 'dj-note', id: 'dj-rate', role: 'status' }, rate())]
      : [h('div', { class: 'dj-score' }, [h('b', null, String(G.now)), h('span', null, '点'), h('small', null, G.old == null ? '' : `変える前 ${G.old}点`), G.old == null ? null : h('em', { id: 'dj-verdict' }, Math.abs(G.diff) <= SAME ? '差なし' : G.diff > 0 ? '良い変更' : '悪い変更')]), G.old == null ? null : line('変える前', G.was), line(G.old == null ? '自分' : '変えた後', G.mine), G.best ? line(`もっと良かったデッキ ${G.bestAt}点`, G.best) : null])]) : null;
    const row = (p) => seat(p, L.decks[p], L.was && L.was[p].join() !== L.decks[p].join() ? h('span', null, '変更') : [], false);
    out.replaceChildren(...[h('section', { class: 'dj-band', id: 'dj-rank' }, [h('b', null, RANK[my]), h('small', null, `${L.n}試合目`)]), card,
      h('section', { class: 'dj-card', id: 'dj-all' }, [h('h2', { class: 'tp-h' }, 'この試合の10デッキ'), h('h3', null, '味方'), ...[0, 1, 2, 3, 4].map(row), h('h3', null, '相手'), ...[5, 6, 7, 8, 9].map(row)])].filter(Boolean));
  }

  /* 試合の間は、仮想対戦の画面をこのページの下に出す(仮想対戦のページを開いたら、中身を元に戻す) */
  function page(n) {
    const b = document.getElementById('page-battle'), on = n === 'dojo' && playing && show.now === 'play';
    b.classList.toggle('bt-dojo', on);
    if (on) { battlePlay.show(); b.classList.add('active'); } else { battlePlay.hide(); b.classList.toggle('active', n === 'battle'); }
  }
  window.dojoPage = page;
  function draw() { drawCond(); drawDeck(); drawResult(); if (show) show.mark(); }
  el('cond-next').addEventListener('click', () => { clearTimeout(later); prep(); show('deck'); });
  el('cap').addEventListener('change', (e) => { const v = capRead(e.target, D.cap); e.target.value = v; e.target.blur(); setCond('cap', v); drawCond(); });
  el('start').addEventListener('click', start); el('try').addEventListener('click', tryMine);
  el('again').addEventListener('click', () => { if (D.last) { show('deck'); window.scrollTo(0, 0); } else show('deck'); });
  show = TP.steps(el('views'), 'dj-tab-', (k) => (k === 'cond' ? { done: true, sub: `${DJ.SH[D.si][0] === '全' ? '縛りなし' : DJ.SH[D.si][0]}・〜${cap()}` } : k === 'deck' ? { done: !bad(D.mine), sub: `${(D.last?.n || 0) + 1}試合目` } : k === 'play' ? { done: !!D.last && !playing, sub: playing ? '試合中' : '' } : { done: !!D.last && !playing, sub: D.last ? RANK[D.last.point.A] : '' }),
    (k) => { el('idle').hidden = playing; el('again').textContent = D.last ? '次の試合へ' : 'デッキへ'; if (document.getElementById('page-dojo').classList.contains('active')) page('dojo'); });
  draw(); show(D.last ? 'result' : full(D.mine) ? 'deck' : 'cond');
  if (!D.cur) soon();
};
