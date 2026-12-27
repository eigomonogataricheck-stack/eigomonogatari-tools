/* 新キャラの評価のページ(#page-newchar)。page-loaders.js の openNewchar が、最初に開いたときに読む。
   キャラを足す・直す所は図鑑の「新キャラ」と同じ物(my-chars.js が、同じ箱をこのページへ移す)。計算は newchar-fight.js。
   表 = 属性の縛り×コスト上限の、点の差(入れたデッキ − 使わないデッキ)。列の属性を押すと、その列のデッキを下に出し、「計算」はその列を計算する
   新キャラを保存するとページが開き直るので、終わった分は、このタブの間だけ覚えておく(sessionStorage) */
window.initNewchar = function () {
  'use strict';
  const TP = window.ToolParts, h = TP.h, NF = window.NewcharFight, el = (id) => document.getElementById('nc-' + id), CH = new Map(chars.map((c) => [c.details?.id ?? c.id, c])), ROSTER = window.zukanToRoster({ characters: chars }), BY = new Map(ROSTER.map((r) => [r.id, r]));
  const PIC = { 全: 7, 火: 1, 水: 2, 風: 3, 火水: 4, 水風: 5, 火風: 6 }, name = (si) => { const n = Dojo.SH[si][0]; return n === '全' ? '縛りなし' : [...n].join('と'); }, KEEP = 'eigo2-newchar';
  let sel = null, si = 0, job = null, rows = [];
  const pt = (v) => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2), same = () => 'rs4' + JSON.stringify(CH.get(sel)?.details);   // 点の出し方を変えたら rs4 を変える(前の出し方の点を残さない)
  const all = () => { try { return JSON.parse(sessionStorage.getItem(KEEP)) || {}; } catch { return {}; } };
  const keep = () => { try { sessionStorage.setItem(KEEP, JSON.stringify({ ...all(), [sel]: { was: same(), rows } })); } catch {} };
  const plan = () => NF.plan(BY.get(sel)), at = (s, cap) => rows.find((r) => r.si === s && r.cap === cap), left = (L) => L.filter(([s, cap]) => !at(s, cap));
  function choose(c) { const id = c?.id ?? null; if (id === sel) return; if (job) job.abort(); sel = id; si = 0; const k = id == null ? null : all()[id]; rows = k && k.was === same() ? k.rows : []; el('status').textContent = ''; draw(); }
  function draw() {
    const on = sel != null, P = on ? plan() : [], sis = [...new Set(P.map((x) => x[0]))], caps = [...new Set(P.map((x) => x[1]))];
    el('who').replaceChildren(...(on ? [TP.tile(CH.get(sel))] : [])); el('run').hidden = !on; el('go').textContent = job ? '中止' : '対戦での評価を計算'; TP.main(el('go'), !job && document.getElementById('mc-form').hidden); el('all').hidden = !!job || !left(P).length;
    if (!on) return el('out').replaceChildren();
    const head = sis.map((s) => h('th', { scope: 'col' }, h('button', { type: 'button', class: 'reset-btn tp-attr', 'aria-label': name(s), 'aria-pressed': String(s === si), onclick: () => { si = s; draw(); } }, h('img', { src: `chara/ui/attr${PIC[Dojo.SH[s][0]]}.png`, alt: '', width: 28, height: 28 }))));
    const cell = (s, cap) => { const r = at(s, cap); return h('td', { class: s === si ? 'nc-on' : '' }, !r ? '' : r.use ? pt(r.diff) : '―'); };
    const five = (t, d) => h('div', { class: 'nc-deck' }, [h('h3', null, [t, h('span', null, pt(d.mean))]), h('ol', { class: 'tp-five' }, d.ids.map((i) => h('li', null, TP.tile(CH.get(i), { cls: i === sel ? 'tp-on' : '' }))))]);
    el('out').replaceChildren(h('table', { class: 'nc-table' }, [h('thead', null, h('tr', null, [h('th', { scope: 'col' }, 'コスト'), ...head])), h('tbody', null, caps.map((cap) => h('tr', null, [h('th', { scope: 'row' }, String(cap)), ...sis.map((s) => cell(s, cap))])))]),
      ...rows.filter((r) => r.si === si).sort((a, b) => a.cap - b.cap).map((r) => h('section', { class: 'nc-cap', 'data-cap': r.cap }, [h('h2', null, `コスト${r.cap}`), ...(r.use ? [h('b', null, [pt(r.diff), h('small', null, `±${r.err.toFixed(2)}`)]), five('入れる', r.use), five('使わない', r.not)] : [TP.empty('組めるデッキがありません')])])));
  }
  /* L = 計算する [縛り, 上限]。終わった分は表に足していく */
  async function go(L) {
    const my = (job = new AbortController()), id = sel; draw(); el('status').textContent = '計算中 0%';
    try {
      await NF.run({ id, added: MyChars.list().map((c) => c.id), jobs: L, ROSTER, signal: my.signal, on: (v, n) => { if (job === my) el('status').textContent = `計算中 ${Math.floor((100 * v) / n)}%`; }, done: (r) => { if (job === my && sel === id) { rows.push(r); keep(); draw(); } } });
      if (job === my) el('status').textContent = '';
    } catch (e) { if (job === my) el('status').textContent = e.name === 'AbortError' ? '' : '計算できませんでした'; if (e.name !== 'AbortError') console.error(e); }
    if (job === my) job = null; draw();
  }
  /* 選んだ属性。途中で止めた分は続きから、全部終わっていれば、その属性を作り直す */
  el('go').addEventListener('click', () => { if (job) return job.abort(); const L = plan().filter((x) => x[0] === si); let need = left(L); if (!need.length) { rows = rows.filter((r) => r.si !== si); need = L; } go(need); });
  el('all').addEventListener('click', () => { const L = left(plan()); if (!job && L.length) go([...L.filter((x) => x[0] === si), ...L.filter((x) => x[0] !== si)]); });
  MyChars.onOpen = (c) => { if (c) choose(c); else draw(); }; MyChars.onClose = draw;
  choose(MyChars.list().find((c) => c.id === MyChars.last) || MyChars.list()[0]); draw();
};
