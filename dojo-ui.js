/* 対戦の練習場のページ(#page-dojo)。page-loaders.js の openDojo が、最初に開いたときに読む。
   縛り・コスト → デッキ → 試合(仮想対戦の画面 battle-ui.js の battlePlay を使う)→ 結果 → 次の試合のデッキ…。
   ほかの9人のデッキは、その場で dojo-gen.js が1人ずつの席に合わせて作る(一覧からは出さない)。計算は dojo-engine.js、試合の比べと採点は dojo-worker.js(試合中に裏で)。保存キーは eigoDojo。部品は tool-parts.js */
window.initDojo = function () {
  'use strict';
  const TP = window.ToolParts, h = TP.h, DJ = window.Dojo, el = (id) => document.getElementById('dj-' + id), VER = '20261228-op14', KEY = 'eigoDojo';
  const ROSTER = window.zukanToRoster({ characters: chars }), BY = new Map(ROSTER.map((r) => [r.id, r])), CH = new Map(chars.map((c) => [c.details?.id ?? c.id, c]));
  const OTHERS = [1, 2, 3, 4, 5, 6, 7, 8, 9], NG = 200, SAME = 0.2, LR = 60, LS = 30, KEEPS = window.DojoGen.LOOK;   // NG = 採点の試合数、LR・LS = 最初の環境を学ぶ回数と秒数の上限、KEEPS = 覚えておく試合の数(9人がデッキを選ぶときに見る、新しい試合の数)。変更の良し悪しは、平均ランク点の差が SAME より大きいときだけ言う
  const PIC = { 全: 7, 火: 1, 水: 2, 風: 3, 火水: 4, 水風: 5, 火風: 6 }, RANK = { 2: '完全勝利', 1: '勝利', 0: '引き分け', '-1': '敗北', '-2': '完全敗北' };
  const NEW = () => ({ si: 0, cap: 350, mine: [null, null, null, null, null], last: null, hist: [], cur: null, pool: null, job: null, grade: null, seed: (Math.random() * 1e9) | 0, make: 3 });
  /* mine = 自分のデッキ、last = 前の試合 {n, decks, was(その前の10デッキ), point, turns}、hist = 新しい試合の10デッキ(古い順に KEEPS 試合まで。最初は想像の試合)、cur = 次の試合の10デッキ、pool = 作ったデッキの強い順 [[ids, 良さ]…]、job = 採点の頼み、grade = 採点の結果 */
  let D = NEW(), show, playing = false, sel = null, msg = '';
  const known = (d) => Array.isArray(d) && d.length === 5 && d.every((id) => id == null || BY.has(id)), all10 = (a) => Array.isArray(a) && a.length === 10 && a.every(known);
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (j) D = j.cap ? { ...D, ...j } : { ...D, si: j.si || 0, cap: (DJ.BANDS[j.bi] || DJ.BANDS[2])[1], mine: j.mine };   // 一覧のデッキを使っていた前の版の記録は、自分のデッキと条件だけ引き継ぐ
  } catch {}
  if (Array.isArray(D.mine)) D.mine = D.mine.map((id) => (BY.has(id) ? id : null));   // 図鑑から消えたキャラの枠は空にする
  if (!known(D.mine) || (D.last && !all10(D.last.decks)) || (D.cur && !all10(D.cur)) || (D.cur && !D.pool) || (D.pool && !D.pool.every((x) => known(x[0])))) D = { ...NEW(), si: D.si, cap: D.cap, mine: known(D.mine) ? D.mine : NEW().mine };
  delete D.fix;   // 前の版で手で決めたほかの人のデッキ(にやめた)
  delete D.see; delete D.know; if (D.make !== 3) { D.cur = D.pool = D.job = null; D.make = 3; }   // 作り方を変えたら(直接組むAI)、前の作り方で用意したデッキは使わない
  if (!Array.isArray(D.hist) || !D.hist.every(all10) || (D.last && !D.hist.length)) D.hist = D.last ? [D.last.was, D.last.decks].filter(all10) : [];   // 前の版の記録には無い
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch {} };
  const cap = () => D.cap, allow = () => DJ.SH[D.si][1], full = (d) => d.every((x) => x != null), cost = (d) => DJ.cost(d, BY);
  const okAttr = (id) => !allow() || BY.get(id).attrs.some((a) => allow().includes(a));
  const deckOf = (p) => (p === 0 ? D.mine : D.last.decks[p]);
  const bad = (d) => (!full(d) ? '5体そろっていません' : cost(d) > cap() ? `コストが${cost(d) - cap()}多い` : '');
  const who = (p) => (p === 0 ? '自分' : DJ.IDS[p]);

  /* ---------- 縛り・コスト ---------- */
  function setCond(k, v) {
    if (D[k] === v) return;
    if (D.last && !confirm('今の練習を終わりにして、1試合目から始めますか？')) return draw();
    clear(); D = { ...NEW(), si: D.si, cap: D.cap, mine: D.mine, [k]: v }; soon();
    D.mine = D.mine.map((id) => (id != null && okAttr(id) ? id : null)); save(); draw();
  }
  function drawCond() {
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
    D.mine = d;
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
    swap: (a, b) => { const [p, i] = at(a), [q, j] = at(b); if (p !== q) return; const d = deckOf(p).slice(); [d[i], d[j]] = [d[j], d[i]]; D.mine = d; save(); draw(); if (sel && !document.getElementById('picker').hidden) pickDeck(); },
    place: (id, c) => { const [p, i] = at(id); setSlot(p, i, c?.details?.id ?? c?.id); if (sel && !document.getElementById('picker').hidden) pickDeck(); },
  });
  /* 変えられるのは自分のデッキだけ。ほかの人のデッキと結果の画面は、押すとキャラの情報(図鑑と同じ小窓)を出す */
  const nth = (id) => chars.indexOf(CH.get(id)), info = (d, id) => openDetail(nth(id), false, d.filter((x) => x != null).map(nth));
  const five = (d, p, edit) => h('ol', { class: 'tp-five' }, d.map((id, i) => h('li', null, id == null
    ? h('button', { type: 'button', class: 'dj-empty', 'aria-label': `${i + 1}番目に入れる`, 'data-char-drag': `dojo:${p}:${i}`, onclick: () => openPick(p, i) }, '＋')
    : tile(id, edit ? { tag: 'button', attrs: { 'data-char-drag': `dojo:${p}:${i}`, onclick: () => openPick(p, i) } } : { tag: 'button', attrs: { onclick: () => info(d, id) } }))));
  const seat = (p, d, side, edit) => h('div', { class: 'dj-seat', 'data-seat': p }, [h('b', null, who(p)), five(d, p, edit), h('div', { class: 'dj-side' }, side)]);
  function drawDeck() {
    const list = [h('section', { class: 'dj-card', id: 'dj-mine' }, [h('h2', { class: 'tp-h' }, `${(D.last?.n || 0) + 1}試合目の自分のデッキ`), seat(0, D.mine, h('span', { class: cost(D.mine) > cap() ? 'dj-msg' : '' }, `${cost(D.mine)} / ${cap()}`), true)])];
    if (D.last) list.push(h('section', { class: 'dj-card', id: 'dj-others' }, [h('h2', { class: 'tp-h' }, '前の試合のほかの9人'), ...OTHERS.map((p) => seat(p, D.last.decks[p], [], false))]));
    el('decks').replaceChildren(...list);
    const m = bad(D.mine);
    el('start').textContent = playing ? '試合に戻る' : full(D.mine) ? '試合を始める' : 'デッキを組む';
    const wait = !playing && full(D.mine) && !m && thinking() && !gen.err;
    el('start').disabled = !playing && full(D.mine) && (!!m || wait);
    const T = trial && trial.key === tryKey() ? trial : null; el('try').disabled = playing || !full(D.mine) || !!m || !D.cur || !!(T && T.now == null && !T.err);
    el('try-out').textContent = playing || !T ? '' : T.err ? '採点できませんでした' : T.now == null ? '計算中' : `${T.now}点`;
    el('miss').textContent = playing ? '' : full(D.mine) && m ? m : gen.err ? 'デッキを作れませんでした' : wait ? rate() : '';
  }

  /* ---------- 試合 ---------- */
  function start() {
    if (playing) return show('play');
    if (!full(D.mine)) return openPick(0, D.mine.indexOf(null));
    if (thinking()) { prep(); return draw(); }
    const L = D.last, decks = D.cur.map((d, p) => (p === 0 ? D.mine : d).slice());
    const job = L ? { last: L, pool: D.pool, mine: D.mine.slice(), seed: D.seed } : null;
    playing = { decks, job }; page('dojo');
    const ok = battlePlay.start({ setup: DJ.setup(decks, BY), shibari: DJ.SH[D.si][0], band: DJ.BANDS[DJ.bandOf(D.cap)][0], cap: D.cap, mine: 'A1', seed: (D.seed % 100000) + 1,
      onDone(r) {
        playing = false; D.last = { n: (L?.n || 0) + 1, decks, was: L?.decks || null, point: r.point, turns: r.turns }; D.hist = [...D.hist, decks].slice(-KEEPS);
        D.job = job; D.grade = job?.out || null; D.seed = (D.seed * 7 + 13) % 1e9; D.cur = null; save(); settle(); wake(); prep(); draw(); show('deck'); window.scrollTo(0, 0);
      },
      onQuit() { playing = false; wake(); prep(); draw(); show('deck'); } });
    if (!ok) { playing = false; el('miss').textContent = '試合を始められませんでした'; return; }
    trial = null; pool.jobs = pool.jobs.filter((j) => j.kind !== 'try'); draw(); show('play'); wake(); prep(); requestAnimationFrame(watch);
  }

  /* ---------- ほかの9人のデッキを、その場で作る ---------- */
  const gen = { id: 0, busy: false, err: false, g: null, w: null, plan: null, ab: null, at: 0 };   // id = 今の計算の番号(条件を変えたら増やして、前の計算の答えを捨てる)、g = デッキを作る部品、plan = 次の試合の9人の、決まった所まで、ab = 部品を止める、at = 進み具合
  const thinking = () => !D.cur;
  let later = 0; const soon = () => { clearTimeout(later); later = setTimeout(prep, 600); };
  const pick = (L, rnd) => window.DojoGen.pick(L, rnd), tell = (v) => { gen.at = v; if (!playing && thinking()) el('miss').textContent = rate(); };
  /* 次の試合の9人のデッキを1人ずつ作る。1試合目の前は条件が決まったとき、2試合目からは前の試合の最中に始める。
     デッキを変えるかは負けた人ほど変えやすい。試合中は、変える見込みの高い人から順に全員ぶん先に作り、試合の後に、変えない人の分だけ捨てる。
     結果が悪いほど変える人が増えるだけなので(KEEP)、この順なら、ある人が変える時は先に作った人も必ず変えている。後から作り直す物は出ない */
  async function build(id) {
    if (!gen.g) { gen.ab = new AbortController(); gen.g = window.DojoGen.start({ ROSTER, BY, si: D.si, cap: D.cap, rnd: DJ.random(D.seed + 3), signal: gen.ab.signal,
      play: (J, tick, sig, full) => fight('grow', J, { full, tick, sig }) }); }
    if (D.hist.length < KEEPS) { const best = await learn(id); if (id !== gen.id) return; D.pool = D.pool || best.slice(0, 20); D.hist = [...gen.g.fill(best, KEEPS - D.hist.length), ...D.hist]; save(); }
    while (id === gen.id && (playing || !D.cur)) {
      const L = playing ? { decks: playing.decks } : D.last, key = JSON.stringify(L && L.decks);
      if (!gen.plan || gen.plan.key !== key) { const rnd = DJ.random(D.seed + 5); gen.plan = { key, u: Array.from({ length: 10 }, rnd), all: L ? L.decks.map((d) => d.slice()) : [D.mine.slice(), ...Array(9).fill(null)], left: OTHERS.map((p) => [rnd(), p]).sort((a, b) => a[0] - b[0]).map((x) => x[1]), rows: [], part: {}, did: new Set(), now: [] }; if (L) gen.plan.left.sort((a, b) => gen.plan.u[b] - gen.plan.u[a]); }
      const P = gen.plan; await Promise.all([side(id, P, 0), side(id, P, 1)]); if (id !== gen.id) return;   // 味方の5人と相手の5人は別々に決まるので、同時に進める
      if (playing) { if (!next(P, 0).concat(next(P, 1)).length) return; } else if (gen.plan === P && !P.left.length) return finish(P);
    }
  }
  /* その組で、次にデッキを作る人。試合中は、どんな結果でも変えない人だけを除く */
  function next(P, t) {
    const stay = (p, pt) => DJ.keeps(p, { A: pt, B: pt }, () => P.u[p]), L = D.last;
    if (playing) P.left = P.left.filter((p) => !stay(p, -2));
    else if (L) { P.left = P.left.filter((p) => !DJ.keeps(p, L.point, () => P.u[p])); for (const p of P.did) if (DJ.keeps(p, L.point, () => P.u[p])) P.all[p] = L.decks[p].slice(); }
    return P.left.filter((p) => (p < 5 ? 0 : 1) === t);
  }
  /* 試合が終わった時: いま作っている途中の人が、変えないと決まったら、そこで止める */
  function settle() { const P = gen.plan, L = D.last; if (P && P.key === JSON.stringify(L.decks)) for (const n of P.now) if (n && DJ.keeps(n.p, L.point, () => P.u[n.p])) n.ab.abort(); }
  const halt = (P) => { for (const n of (P && P.now) || []) if (n) n.ab.abort(); };
  async function side(id, P, t) {
    const now = () => id === gen.id && gen.plan === P && (playing || !D.cur) && JSON.stringify(playing ? playing.decks : D.last && D.last.decks) === P.key;
    while (now()) {
      const p = next(P, t)[0]; if (p == null) return;
      const hist = (playing ? [...D.hist, playing.decks] : D.hist).slice(-KEEPS), others = P.all.map((d, q) => (P.left.includes(q) ? null : d)), ratio = () => 0.15 + 0.85 * (9 - P.left.length + Object.values(P.part).reduce((a, b) => a + b, 0)) / 9;
      const near = P.all.map((d, q) => (others[q] || (playing && q !== p ? playing.decks[q] : null))), ab = new AbortController(); P.now[t] = { p, ab }; let rows;
      try { rows = await gen.g.seat(p, hist, others, (v) => { P.part[t] = v; tell(ratio()); }, near, ab.signal); } catch (e) { if (!ab.signal.aborted || id !== gen.id || gen.plan !== P) throw e; P.part[t] = 0; continue; } finally { P.now[t] = null; }
      if (id !== gen.id || gen.plan !== P) return;
      P.part[t] = 0; P.did.add(p); P.left = P.left.filter((q) => q !== p);
      if (rows.length) { P.all[p] = rows[0][0].slice(); P.rows.push(...rows.map(([d, v]) => [d, +(v - rows[0][1]).toFixed(3), p])); } else if (!P.all[p]) throw new Error('この条件で組めるデッキがありません');
    }
  }
  const fight = (kind, J, o) => new Promise((ok, no) => { const bad = () => no(new Error('計算の係が動きません')); if (!put(kind, J, (r) => (r ? ok(r) : bad()), o)) bad(); });
  /* 最初の環境: 図鑑の性能だけからデッキを組み、混ぜて戦わせて学ぶ(dojo-kumu.js)。LR 回か LS 秒まで。→ 強い順 [[デッキ, 良さ]…] */
  async function learn(id) {
    const rnd = DJ.random(D.seed + 7), w = gen.w = new Worker('dojo-grow-worker.js?v=' + VER), ask = (q) => new Promise((yes, no) => { w.onmessage = ({ data: r }) => (r.err ? no(new Error(r.err)) : yes(r)); w.onerror = () => no(new Error('計算の係が動きません')); w.postMessage(q); });
    let r = await ask({ start: { roster: ROSTER, si: D.si, cap: D.cap, seed: D.seed + 3, first: null, know: null } }); if (r.P.length < 10) throw new Error('この条件で組めるデッキがありません');
    for (let n = 0, t = Date.now(); n < LR && (n < 5 || Date.now() - t < LS * 1000) && id === gen.id; n++) {
      const g = Array.from({ length: 200 }, () => window.Kumu.seats(r.P, [], rnd, BY)), v = await fight('grow', g.map((d) => [d, Math.floor(rnd() * 1e9)]), { mix: true }); if (id !== gen.id) return null;
      r = await ask({ feed: g.map((d, k) => [d, v[k]]) }); tell(0.15 * Math.max((n + 1) / LR, (Date.now() - t) / 1000 / LS));
    }
    w.terminate(); if (gen.w === w) gen.w = null; return r.best;
  }
  function finish(P) {
    const old = (D.pool || []).map(([d, v]) => [d, v - 0.1, 9]), seen = new Set();   // 良さ = その席の一番良い物との差。前の試合で作った物は少し下げて残す
    D.pool = [...P.rows.sort((a, b) => b[1] - a[1] || (a[2] < 5 ? 0 : 1) - (b[2] < 5 ? 0 : 1)), ...old].filter(([d]) => !seen.has(d.join()) && seen.add(d.join())).sort((a, b) => b[1] - a[1]).slice(0, 24).map(([d, v]) => [d, v]);
    D.cur = P.all; gen.plan = null; save();
  }
  async function prep() {
    if ((D.cur && !playing) || gen.busy) return;
    const id = ++gen.id; gen.busy = true; gen.err = false; if (!playing) drawDeck();
    try {
      const job = playing ? playing.job : D.job && !D.grade ? D.job : null; if (job && !job.out) { await grade(job); if (id !== gen.id) return; }
      await build(id);
    } catch (e) { if (id === gen.id) { console.error(e); gen.err = !D.cur; } } finally { if (id === gen.id) { gen.busy = false; if (!playing) drawDeck(); } }
  }

  /* ---------- 裏の計算: 仕事 {kind, games: [[10席, seed]…], res} を、何本かの係で進める。頼んだ順 ---------- */
  const quitGrow = () => { if (gen.w) gen.w.terminate(); gen.w = null; halt(gen.plan); if (gen.ab) gen.ab.abort(); gen.ab = gen.g = gen.plan = null; gen.at = 0; };
  const pool = { ws: [], jobs: [], bad: false };
  function clear() { for (const w of pool.ws) w.terminate(); for (const j of pool.jobs) j.end(null); pool.ws = []; pool.jobs = []; gen.id++; gen.busy = gen.err = false; quitGrow(); trial = null; }
  function fail() { clear(); pool.bad = true; gen.err = !D.cur; if (D.job && !D.grade) D.grade = { err: true }; save(); if (!playing) draw(); }
  /* 計算の枠: ふだんは画面の1つを残して全部、試合中は画面と試合の操作AIに2つ残す。候補作り(相性AIの係)と戦わせる係で分け合い、片方しか無ければ全部使う。
     試合中に画面が遅れたら枠を減らし、戻ったら1つずつ増やす(watch) */
  const CORE = navigator.hardwareConcurrency || 4, TOP = Math.max(1, CORE - 1), PTOP = Math.max(1, CORE - 2), lane = { lim: PTOP, wide: 0, fights: TOP };
  function share() {
    const lim = playing ? lane.lim : TOP, calc = DeckpickCalc.busy(), want = pool.jobs.length > 0; lane.fights = calc && want ? Math.ceil(lim / 2) : lim;
    const wide = Math.max(1, calc && want ? lim - lane.fights : lim); if (wide !== lane.wide) DeckpickCalc.width(lane.wide = wide);
  }
  function watch(t0) {
    let last = t0, from = t0, late = 0, good = 0;
    const tick = (t) => {
      if (!playing) return; requestAnimationFrame(tick); const gap = t - last; last = t; if (gap > 1000) { from = t; late = 0; return; }   // 別のタブを見ていた間は数えない
      if (gap > 50) late++; if (t - from < 2000) return;
      if (late >= 3) { lane.lim = Math.max(1, Math.floor(lane.lim * 0.7)); good = 0; share(); } else if (++good >= 3 && lane.lim < PTOP) { lane.lim++; good = 0; wake(); }
      from = t; late = 0;
    };
    requestAnimationFrame(tick);
  }
  const room = (w) => pool.ws.filter((x) => x !== w && x.job).length < lane.fights;
  const wake = () => { share(); for (const w of pool.ws) if (w.ok && !w.job) give(w); };
  function give(w) {
    share();
    const j = room(w) && pool.jobs.find((x) => x.next < x.games.length); if (!j) { w.job = null; return; }
    w.job = j; w.at = j.next; j.next += j.full ? 1 : j.mix ? 5 : 10; w.postMessage({ games: j.games.slice(w.at, j.next), full: j.full, mix: j.mix });
  }
  function put(kind, games, end, { full, mix, tick, sig } = {}) {
    if (pool.bad) return false;
    const job = { kind, games, end, full, mix, tick, res: [], next: 0, fin: 0 }; pool.jobs.push(job);
    if (sig) sig.addEventListener('abort', () => { const i = pool.jobs.indexOf(job); if (i >= 0) { pool.jobs.splice(i, 1); end(null); } }, { once: true });
    if (pool.ws.length) { wake(); return true; }
    const N = Math.max(1, Math.min(matchMedia('(pointer:coarse)').matches ? 4 : 15, TOP));
    for (let k = 0; k < N; k++) {
      const w = new Worker('dojo-worker.js?v=' + VER); pool.ws.push(w);
      w.onerror = () => { if (pool.ws.includes(w)) fail(); };
      w.onmessage = ({ data: r }) => {
        if (!pool.ws.includes(w)) return; if (r.err) return fail(); if (r.ready) { w.ok = true; return give(w); }
        const j = w.job, at = w.at; give(w);
        if (!pool.jobs.includes(j)) return;
        r.v.forEach((v, i) => (j.res[at + i] = v)); j.fin += r.v.length; if (j.tick) j.tick(r.v.length);
        if (j.fin >= j.games.length) { pool.jobs.splice(pool.jobs.indexOf(j), 1); j.end(j.res); }
      };
      w.postMessage({ roster: ROSTER });
    }
    return true;
  }
  const rate = () => `計算中 ${Math.floor(Math.min(0.99, gen.at) * 100)}%`;
  /* 採点: 自分のデッキ・変える前・周りの人が使いそうなデッキ・作ったデッキの上位2つを、同じ相手で戦わせる */
  const grade = (job) => new Promise((fin) => {
    const rnd = DJ.random(job.seed + 77), old = job.last.decks[0], same = old.join() === job.mine.join(), A = job.pool;
    const next = () => OTHERS.map((p) => (DJ.keeps(p, job.last.point, rnd) ? job.last.decks[p] : pick(A, rnd)));
    const top = A.map((x) => x[0]).filter((d) => d.join() !== job.mine.join()).slice(0, 2), set = [null, job.mine, ...(same ? [] : [old]), ...top], games = [];
    for (let i = 0; i < NG; i++) { const x = next(), avg = pick(A, rnd); for (const d of set) games.push([[d || avg, ...x], i + 1]); }
    const ok = put('grade', games, (res) => {
      if (!res) return fin();
      const v = set.map((_, k) => { let s = 0; for (let i = 0; i < NG; i++) s += res[i * set.length + k]; return s / NG; }), g = (k) => DJ.grade(v[k], v[0]), at = set.length - top.length;
      let b = -1; top.forEach((_, k) => { if (v[at + k] > v[1] && (b < 0 || v[at + k] > v[at + b])) b = k; });
      const done = { now: g(1), old: same ? null : g(2), diff: same ? null : +(v[1] - v[2]).toFixed(3), best: b < 0 ? null : top[b], bestAt: b < 0 ? null : g(at + b), mine: job.mine, was: old };
      job.out = done; if (D.job === job) { D.grade = done; save(); drawResult(); }
      fin();
    }, { full: 2 });
    if (!ok) { job.out = { err: true }; if (D.job === job) { D.grade = job.out; save(); } fin(); }
  });

  /* 試合をせずに、自分のデッキを採点する。ほかの9人は試合ごとに、AIが作った強いデッキから引き直す */
  let trial = null; const tryKey = () => JSON.stringify([D.mine, D.cur, D.si, D.cap]);
  function tryMine() {
    const t = trial = { key: tryKey(), now: null }, rnd = DJ.random(D.seed + 91), games = [];
    for (let i = 0; i < NG; i++) { const avg = pick(D.pool, rnd), x = OTHERS.map(() => pick(D.pool, rnd)); for (const d of [avg, D.mine]) games.push([[d, ...x], i + 1]); }
    const ok = put('try', games, (res) => { if (trial !== t) return; if (!res) t.err = true; else { const v = [0, 1].map((k) => { let s = 0; for (let i = 0; i < NG; i++) s += res[i * 2 + k]; return s / NG; }); t.now = DJ.grade(v[1], v[0]); } drawDeck(); }, { full: 2 });
    if (!ok) t.err = true; drawDeck();
  }

  /* ---------- 結果 ---------- */
  function drawResult() {
    const L = D.last, out = el('out'); if (!L) return out.replaceChildren(TP.empty('まだ試合をしていません'));
    const G = D.grade, my = L.point.A, line = (t, d) => h('div', { class: 'dj-line' }, [h('h3', null, t), five(d, 0, false)]);
    const card = L.was ? h('section', { class: 'dj-card', id: 'dj-grade' }, [h('h2', { class: 'tp-h' }, 'デッキの読み'), ...(G?.err ? [TP.empty('採点できませんでした')] : !G ? [h('p', { class: 'dj-note', id: 'dj-rate', role: 'status' }, '計算中')]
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
