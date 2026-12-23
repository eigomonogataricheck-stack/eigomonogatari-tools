/* ゆる狩デッキと対戦のデッキ選びで共通の部品(見た目は tool-parts.css)。
   app.js が、どちらかのページを最初に開いたときに読む */
window.ToolParts = (function () {
  'use strict';
  function h(tag, attrs, kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(kids == null ? [] : kids)) if (c != null) e.append(c);
    return e;
  }
  /* キャラ1体のタイル。tag:'button' なら押せる。name:false で名前を出さない */
  function tile(c, o = {}) {
    const pic = h('span', { class: 'tp-pic' });
    pic.innerHTML = charIconHTML(c, { lazy: true, decorative: true });
    if (o.badge) pic.append(h('span', { class: 'tp-badge' }, o.badge));
    const tag = o.tag || 'div';
    return h(tag, { type: tag === 'button' ? 'button' : null, class: 'tp-tile' + (o.cls ? ' ' + o.cls : ''), title: c.name, ...o.attrs }, [
      pic,
      o.name === false ? null : h('span', { class: 'tp-name' }, c.name),
      o.sub ? h('span', { class: 'tp-sub' }, o.sub) : null,
      ...[].concat(o.kids || []),
    ]);
  }
  /* タイルの右上の×。押すと外す */
  const cross = (c, onclick) => h('button', { type: 'button', class: 'tp-x', 'aria-label': `${c.name}を外す`, onclick }, '×');
  const empty = (text) => h('p', { class: 'tp-empty' }, text);
  /* デッキの行の一覧。d = { rank, tiles:[要素], big, unit, value(棒の長さの元。無ければ棒を出さない), notes:[文], more:[要素], moreLabel } */
  function decks(list) {
    const vs = list.map((d) => d.value).filter(Number.isFinite), lo = Math.min(...vs), hi = Math.max(...vs);
    return h('div', { class: 'tp-decks' }, list.map((d) => {
      const bar = Number.isFinite(d.value) ? h('div', { class: 'tp-meter', 'aria-hidden': 'true' }, h('i')) : null;
      if (bar) bar.firstChild.style.width = (hi > lo ? 8 + (92 * (d.value - lo)) / (hi - lo) : 100) + '%';
      return h('article', { class: 'tp-deck', 'aria-label': `${d.rank}番目のデッキ` }, [
        h('div', { class: 'tp-deck-main' }, [
          h('div', { class: 'tp-rank' }, String(d.rank)),
          h('ol', { class: 'tp-five' }, d.tiles.map((t) => h('li', null, t))),
          h('div', { class: 'tp-score' }, [h('div', null, [h('b', null, d.big), d.unit ? h('small', null, ' ' + d.unit) : null]), bar, ...(d.notes || []).filter(Boolean).map((t) => h('small', null, t))]),
        ]),
        d.more ? h('details', null, [h('summary', null, d.moreLabel || 'くわしく'), h('div', { class: 'tp-more' }, d.more)]) : null,
      ]);
    }));
  }
  /* 番号つきの手順。box の中の button[data-tab] を順番に並べ、id が prefix+名前 の面を切り替える。
     state(名前) = { done: 済んだか, sub: 名前の下の小さい文 }。どの手順も、いつでも押して開ける */
  function steps(box, prefix, state, onShow) {
    const bs = [...box.querySelectorAll('button[data-tab]')], keys = bs.map((b) => b.dataset.tab);
    for (const b of bs) b.replaceChildren(h('span', { class: 'tp-step-n', 'aria-hidden': 'true' }), h('span', { class: 'tp-step-t' }, [h('span', null, b.textContent), h('small')]));
    const show = (k) => {
      show.now = k;
      for (const x of keys) document.getElementById(prefix + x).hidden = x !== show.now;
      if (onShow) onShow(show.now);
      show.mark();
    };
    show.mark = () => bs.forEach((b, i) => {
      const s = state(keys[i]), on = keys[i] === show.now;
      b.classList.toggle('tp-done', !!s.done);
      if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      b.setAttribute('aria-label', `${i + 1} ${b.querySelector('.tp-step-t > span').textContent}${s.done ? '(済み)' : ''}`);
      b.querySelector('.tp-step-n').textContent = s.done && !on ? '✓' : i + 1;
      b.querySelector('small').textContent = s.sub || '';
    });
    /* 済んでいない一番前の手順へ。全部済んでいれば最後の手順へ */
    show.next = () => { show(keys.find((k) => !state(k).done) || keys[keys.length - 1]); box.scrollIntoView({ block: 'nearest' }); };
    box.addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (b) show(b.dataset.tab); });
    return show;
  }
  /* 目立つボタンは1画面に1つだけ。on なら主ボタン、違えば補助ボタンの見た目にする */
  const main = (b, on) => { b.classList.toggle('primary', on); b.classList.toggle('reset-btn', !on); };
  return { h, tile, cross, empty, decks, steps, main };
})();
