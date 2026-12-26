/* まとめて計算: 攻撃キャラ×攻撃対象の表。ダメージ式は calculator.js の calculate() と同じ(関数は共用) */
(() => {
const KEY = 'eigoCalcMulti', CELL = 52;
const SIDES = { a: { list: 'rows', badge: '攻', title: '攻撃キャラ', drag: 'multi' }, d: { list: 'defs', badge: '守', title: '攻撃対象', drag: 'multidef' } };
const HKEY = 'eigoCalcMultiHistory', SAVED = ['answer', 'self', 'level', 'buff', 'cut', 'rows', 'defs'];
const MARK = { kill: ['○', '確定撃破'], chance: ['△', '乱数撃破'], safe: ['×', '撃破不可'] };
const fresh = () => ({ answer: '1.2', self: true, level: '1.8', buff: '', cut: '', rows: [], defs: [] });
let st = { tab: 'single', closed: { a: false, d: false }, ...fresh() };
try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
delete st.def;
delete st.mode;

const root = $('calcMulti');
const charOf = key => key ? chars.find(c => characterKey(c) === key) || null : null;
const attrOf = c => { const a = canon(c?.details?.attribute); return ATTRS.includes(a) ? a : '全'; };
const nums = s => String(s).split(/[\s,、+]+/).map(raw).filter(Number.isFinite);
const hasSkill = c => !!(c?.details?.skill && c.details.skillEffects?.length);
const stat = (c, key, lb) => {
  const d = c.details || {}, top = key === 'hp' ? d.limitHp ?? d.hp : d.limitPower ?? d.power;
  return limitBreakMax(c) && lb != null ? limitBreakValue(c, key, lb) : Number(top ?? 0);
};
const zeroTurn = c => hasSkill(c) && String(c.details.skillTurn ?? '') !== '' && Number(c.details.skillTurn) === 0;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };

/* skillState は計算機の選択状態を読むので、組の状態に一時的に差し替えて呼ぶ */
function stateFor(a, aOn, d, dOn, aAttr, dAttr, hp) {
  const stores = [selected, skillEnabled, borrowedSkills, borrowedEnabled];
  const keep = stores.map(o => [o.attacker, o.defender]);
  Object.assign(selected, { attacker: a, defender: d });
  Object.assign(skillEnabled, { attacker: aOn, defender: dOn });
  Object.assign(borrowedSkills, { attacker: [], defender: [] });
  Object.assign(borrowedEnabled, { attacker: [], defender: [] });
  try { return skillState(aAttr, dAttr, hp); }
  finally { stores.forEach((o, i) => { o.attacker = keep[i][0]; o.defender = keep[i][1]; }); }
}

/* 1マス = 攻撃キャラ1体が単独で対象に当てたときの判定(今の計算機と同じ)。行の順番は結果に影響しない */
function judgeColumn(def) {
  const d = charOf(def.key), mul = def.event ? 1.5 : 1;
  const hp = d ? Math.max(0, stat(d, 'hp', def.lb)) * mul : 0;
  const maxHp = Math.max(hp, Number(d?.details?.limitHp ?? d?.details?.hp ?? 0) * mul);
  return st.rows.map(row => {
    const c = charOf(row.key);
    if (!c || !d) return null;
    const s = stateFor(c, row.skill, d, def.skill, attrOf(c), attrOf(d), hp);
    const total = hp + healAdded(hp, maxHp, s.healRates);
    const attackerBase = Math.max(0, stat(c, 'power', row.lb)) * (+st.answer || 1) * (st.self ? 1.2 : 1) * (row.event ? 1.5 : 1) * (+st.level || 1)
      * nums(st.buff).reduce((m, v) => m * (1 + v / 100), 1) * s.atk * .75;
    const b = attackerBase * cmul(nums(st.cut).concat(s.cuts)) * (s.all === true ? 5 : 1) * (MATCH[s.a]?.[s.d] ?? 1) * s.hits;
    if (!total) return null;
    const mn = Math.floor(b * .9), mx = Math.floor(b * 1.1);
    return { k: mn >= total ? 'kill' : mx >= total ? 'chance' : 'safe', mn, mx, total };
  });
}

const opts = (list, value) => list.map(([v, t]) => `<option value="${v}"${v === value ? ' selected' : ''}>${t}</option>`).join('');
const icon = (side, i) => `<span class="cm-icon" data-icon="${side}:${i}"></span>`;

/* 必要ターン0のスキルを持つキャラを、まとめて発動/解除する */
function zeroButton(side) {
  const rows = st[SIDES[side].list].filter(r => zeroTurn(charOf(r.key))), on = rows.length > 0 && rows.every(r => r.skill);
  return `<button type="button" class="mini-reset cm-zero${on ? ' active' : ''}" data-side="${side}" data-act="zero" aria-pressed="${on}"${rows.length ? '' : ' disabled'}>ターン0スキル${on ? '解除' : '発動'}</button>`;
}

/* 目立つボタンは、次にすることの1つだけ: 攻撃キャラを選ぶ → 攻撃対象を選ぶ → 結果を保存 */
const nextSide = () => !st.rows.length ? 'a' : !st.defs.length ? 'd' : '';

function listSide(side) {
  const m = SIDES[side], list = st[m.list], closed = st.closed[side];
  const items = list.map((row, i) => {
    const c = charOf(row.key);
    if (!c) return '';
    const id = `data-side="${side}" data-i="${i}"`, max = limitBreakMax(c), skill = c.details?.skill || 'スキルなし';
    return `<li class="cm-item">
      <button type="button" class="cm-face" ${id} data-act="change" data-char-drag="${m.drag}:${i}" title="${esc(c.name)}(押すと変更)">${icon(side, i)}</button>
      <div class="cm-text" title="${esc(skill)}"><strong>${esc(c.name)}</strong><small>${esc(skill)}</small></div>
      <button type="button" class="mini-reset danger" ${id} data-act="remove" aria-label="削除">×</button>
      <div class="cm-ctrl">
        ${max ? `<select ${id} data-lb aria-label="凸数">${opts(Array.from({ length: max + 1 }, (_, k) => [String(max - k), max - k === max ? '完凸' : limitBreakName(max - k, max)]), String(row.lb))}</select>` : ''}
        <button type="button" class="mini-reset${row.event ? ' active' : ''}" ${id} data-act="event" aria-pressed="${row.event}">補正</button>
        <button type="button" class="mini-reset${row.skill ? ' active' : ''}" ${id} data-act="skill" aria-pressed="${row.skill}"${hasSkill(c) ? '' : ' disabled'}>スキル</button>
        <button type="button" class="mini-reset" ${id} data-act="up" aria-label="上へ"${i ? '' : ' disabled'}>↑</button>
        <button type="button" class="mini-reset" ${id} data-act="down" aria-label="下へ"${i < list.length - 1 ? '' : ' disabled'}>↓</button>
      </div></li>`;
  }).join('');
  return `<article class="fighter ${side === 'a' ? 'attacker' : 'defender'}"><div class="fighter-title"><h2><span class="role-badge" aria-hidden="true">${m.badge}</span><span class="fighter-name">${m.title} ${list.length}体</span></h2>
    <div class="fighter-actions"><button type="button" class="mini-reset" data-side="${side}" data-act="fold" aria-expanded="${!closed}">${closed ? '開く' : '閉じる'}</button><button type="button" class="mini-reset danger" data-side="${side}" data-act="clear"${list.length ? '' : ' disabled'}>全削除</button></div></div>
    <div class="cm-addrow"><button type="button" class="${side === nextSide() ? 'primary' : 'reset-btn'} cm-add" data-side="${side}" data-act="add">キャラをまとめて選ぶ</button>${zeroButton(side)}</div>
    <ul class="cm-list"${closed ? ' hidden' : ''}>${items}</ul></article>`;
}

/* 表は画像の大きさを固定し、横幅に入らないときだけ分ける */
function resultCard() {
  if (!st.rows.length || !st.defs.length) return '<div class="cm-card" id="cmResult"><h2>結果</h2><p class="cm-empty">攻撃キャラと攻撃対象を選ぶと、ここに ○△× の表が出ます。</p></div>';
  const cols = st.defs.map((def, d) => ({ d, cells: judgeColumn(def) }));
  const per = Math.max(1, Math.floor((root.clientWidth - 32) / CELL) - 1);
  const tables = [];
  for (let from = 0; from < st.defs.length; from += per) {
    const part = cols.slice(from, from + per);
    const head = part.map((_, j) => `<th scope="col">${icon('d', from + j)}</th>`).join('');
    const body = st.rows.map((r, i) => `<tr><th scope="row">${icon('a', i)}</th>${part.map(col => {
      const k = col.cells[i]?.k, mk = MARK[k];
      return mk ? `<td class="cm-mark" data-state="${k}"><button type="button" data-act="damage" data-a="${i}" data-d="${col.d}" aria-label="${mk[1]}(押すと予想ダメージ)">${mk[0]}</button></td>` : '<td>―</td>';
    }).join('')}</tr>`).join('');
    tables.push(`<table class="cm-table" style="width:${(part.length + 1) * CELL}px"><thead><tr><th>攻＼守</th>${head}</tr></thead><tbody>${body}</tbody></table>`);
  }
  return `<div class="cm-card" id="cmResult"><h2>結果</h2><p class="cm-empty">攻撃キャラ1体の1回の攻撃で倒せるかを表示します。○ 確定撃破 / △ 乱数撃破 / × 撃破不可。マークを押すと予想ダメージを表示します。</p>
    <div class="cm-tables">${tables.join('')}</div><button type="button" class="primary cm-save" data-act="save">この結果を保存</button></div>`;
}

function fillIcons(scope) {
  scope.querySelectorAll('[data-icon]').forEach(el => {
    const [side, i] = el.dataset.icon.split(':'), c = charOf(st[SIDES[side].list][i]?.key);
    if (c) { el.title = c.name || ''; el.append(createCharIcon(c, { decorative: true })); }
  });
}
/* 保存した結果。件数の上限はない。容量がいっぱいのときは消さずに知らせる */
let historyOpen = false;
const readHistory = () => { try { const a = JSON.parse(localStorage.getItem(HKEY) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
function writeHistory(list) {
  try { localStorage.setItem(HKEY, JSON.stringify(list)); return true; }
  catch { alert('保存できませんでした。ブラウザーの保存容量がいっぱいです。不要な記録を削除してください。'); return false; }
}
const names = rows => rows.map(r => charOf(r.key)?.name).filter(Boolean).join('、');
function historyBox() {
  const list = readHistory();
  return `<details class="calculator-history" id="cmHistory"${historyOpen ? ' open' : ''}><summary>保存した記録 <span>${list.length}件</span><span class="calculator-history-arrow" aria-hidden="true"></span></summary>
    <div class="calculator-history-list">${list.map(item => `<div class="calculator-history-item"><div class="calculator-history-main"><strong>攻 ${item.rows.length}体 × 守 ${item.defs.length}体</strong><time>${new Date(item.savedAt).toLocaleString('ja-JP')}</time></div>
      <p class="calculator-history-result">攻: ${esc(names(item.rows))}<br>守: ${esc(names(item.defs))}</p>
      <div class="calculator-history-actions"><button type="button" class="mini-reset" data-act="load" data-id="${item.id}">呼び出す</button><button type="button" class="mini-reset danger" data-act="drop" data-id="${item.id}">削除</button></div></div>`).join('') || '<p class="calculator-history-empty">保存した記録はありません</p>'}</div></details>`;
}
function historyAction(act, id) {
  const list = readHistory();
  if (act === 'save') {
    const item = { id: Date.now().toString(36), savedAt: new Date().toISOString() };
    SAVED.forEach(k => item[k] = JSON.parse(JSON.stringify(st[k])));
    if (writeHistory([item, ...list])) { showToast('保存しました'); render(); }
  } else if (act === 'drop' && confirm('この記録を削除しますか?')) {
    if (writeHistory(list.filter(x => x.id !== id))) render();
  } else {
    const item = list.find(x => x.id === id);
    if (!item) return;
    SAVED.forEach(k => st[k] = item[k]);
    update();
    $('cmResult').scrollIntoView({ block: 'start' });
  }
}
/* ○△× を押すと、その組の予想ダメージだけを小窓で出す(表示の形は計算機と同じ) */
const pop = document.createElement('div');
pop.className = 'overlay cm-pop';
pop.hidden = true;
document.body.append(pop);
const closePop = () => { pop.hidden = true; };
pop.addEventListener('click', e => { if (e.target === pop || e.target.closest('[data-pop-close]')) closePop(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) closePop(); });
function showDamage(a, d) {
  const r = judgeColumn(st.defs[d])[a];
  if (!r) return;
  const { k, mn, mx, total } = r, rate = v => Math.min(100, Math.max(0, v / total * 100));
  const mp = Math.floor(mn / total * 100), xp = Math.floor(mx / total * 100), left = rate(total - mx);
  const rest = k === 'chance' ? `残りHP 0～${Math.max(0, Math.floor(total - mn)).toLocaleString()}`
    : k === 'safe' ? `残りHP ${Math.max(0, Math.ceil(total - mx)).toLocaleString()}～${Math.max(0, Math.ceil(total - mn)).toLocaleString()}` : '';
  pop.innerHTML = `<div class="cm-pop-box" role="dialog" aria-modal="true" aria-label="予想ダメージ">
    <button type="button" class="close close-button" data-pop-close aria-label="閉じる">×</button>
    <div class="cm-pop-pair">${icon('a', a)}<span aria-hidden="true">→</span>${icon('d', d)}</div>
    <small>予想ダメージ</small><b class="cm-pop-state" data-state="${k}">${MARK[k][1]}</b>
    <strong>${mn.toLocaleString()}～${mx.toLocaleString()}（${mp}%～${xp}%）</strong>
    <div class="hp-bar" role="img" aria-label="相手のHPに対するダメージ ${mp}%～${xp}%" style="--left:${left}%;--range:${rate(total - mn) - left}%"><i class="hp-left"></i><i class="hp-range"></i></div>
    <span class="cm-pop-rest">${rest}</span></div>`;
  fillIcons(pop);
  pop.hidden = false;
}
let width = 0;
function render() {
  width = root.clientWidth;
  root.innerHTML = `
    <div class="cm-card cm-bulkcard"><h2>一括設定<button type="button" class="mini-reset" data-act="foldbulk" aria-expanded="${!st.closed.bulk}">${st.closed.bulk ? '開く' : '閉じる'}</button></h2><div class="cm-bulk"${st.closed.bulk ? ' hidden' : ''}>
      <label class="cm-wide">自力モード<select data-set="self" data-switch>${opts([['1', '自力（×1.2）'], ['0', '他力（×1.0）']], st.self ? '1' : '0')}</select></label>
      <label>解答結果<select data-set="answer">${opts([['1.2', 'Excellent（×1.2）'], ['1', 'Correct（×1.0）'], ['0.5', '2回目で正解（×0.5）']], st.answer)}</select></label>
      <label>問題レベル<select data-set="level">${opts([['1.45', '小学生'], ['1.5', '中1'], ['1.55', '中2'], ['1.6', '中3'], ['1.65', '高1'], ['1.7', '高2'], ['1.75', '高3'], ['1.8', '難関']].map(([v, t]) => [v, `${t}（×${v}）`]), st.level)}</select></label>
      <label>追加攻撃力増加（%）<input type="text" data-extra="buff" autocomplete="off" placeholder="例: 50 30" value="${esc(st.buff)}"></label>
      <label>追加軽減率（%）<input type="text" data-extra="cut" autocomplete="off" placeholder="例: 50 30" value="${esc(st.cut)}"></label>
    </div></div>
    <div class="battle">${listSide('a')}${listSide('d')}</div>
    ${resultCard()}
    ${historyBox()}`;
  fillIcons(root);
  $('cmHistory').addEventListener('toggle', e => { historyOpen = e.target.open; });
  calculatorEnhanceSelects();
  calculatorRefreshStyledSelects();
}
const update = () => { save(); render(); };
addEventListener('resize', () => { if (!root.hidden && root.clientWidth && root.clientWidth !== width && chars.length) render(); });

const newRow = c => ({ key: characterKey(c), lb: limitBreakMax(c) || null, event: false, skill: false });

/* キャラ選択は計算機と同じ画面。まとめて選ぶときは、押すと選択/解除、なぞる(スマホは長押ししてから)・Shift で範囲 */
const picker = $('picker');
const bar = document.createElement('div');
bar.className = 'cm-pickbar';
bar.hidden = true;
picker.querySelector('.picker-modal').append(bar);
let barSide = 'a', anchor = null, drag = null;
const picked = () => st[SIDES[barSide].list];
const charAt = card => chars[+card.dataset.charIndex];
const visibleCards = () => [...picker.querySelectorAll('.zk-card[data-char-index]')].filter(el => el.offsetParent);
function markCards() {
  const keys = new Set(bar.hidden ? [] : picked().map(r => r.key));
  picker.querySelectorAll('.zk-card[data-char-index]').forEach(el => {
    const on = keys.has(characterKey(charAt(el)));
    el.classList.toggle('cm-sel', on);
    if (bar.hidden) el.removeAttribute('aria-pressed'); else el.setAttribute('aria-pressed', on);
  });
}
function renderBar() {
  const list = picked();
  bar.innerHTML = `<div class="cm-picked">${list.map((r, i) => `<button type="button" class="cm-chip" data-i="${i}" title="${esc(charOf(r.key)?.name)}(押すと外す)"></button>`).join('') || '<span class="cm-empty">押す・なぞる(長押し)・Shiftで範囲</span>'}</div><span class="cm-count">${list.length}体</span><button type="button" class="primary" data-done>完了</button>`;
  bar.querySelectorAll('.cm-chip').forEach(el => el.append(createCharIcon(charOf(list[el.dataset.i].key), { decorative: true })));
}
function setPicked(card, on) {
  const c = charAt(card), list = picked(), i = list.findIndex(r => r.key === characterKey(c));
  if (on && i < 0) list.push(newRow(c));
  else if (!on && i >= 0) list.splice(i, 1);
}
const refreshPick = () => { save(); renderBar(); markCards(); };
bar.addEventListener('click', e => {
  if (e.target.closest('[data-done]')) { picker.hidden = true; return; }
  const chip = e.target.closest('.cm-chip');
  if (chip) { picked().splice(+chip.dataset.i, 1); refreshPick(); }
});
new MutationObserver(() => { if (picker.hidden && !bar.hidden) { bar.hidden = true; clearInterval(drag?.scroll); drag = null; markCards(); render(); } }).observe(picker, { attributes: true, attributeFilter: ['hidden'] });
new MutationObserver(() => { if (!bar.hidden) markCards(); }).observe(picker.querySelector('.picker-layout'), { childList: true, subtree: true });

const cardOf = el => !bar.hidden && el?.closest?.('.zk-card[data-char-index]');
/* なぞり始めたカードから今のカードまでをまとめて選ぶ(戻れば元に戻る)。速くなぞっても飛ばない */
function applyRange(card) {
  const cards = visibleCards(), from = cards.indexOf(drag.card), to = cards.indexOf(card);
  if (to < 0 || card === drag.last) return;
  drag.last = card;
  st[SIDES[barSide].list] = [...drag.base];
  cards.slice(Math.min(from, to), Math.max(from, to) + 1).forEach(el => setPicked(el, drag.on));
  refreshPick();
}
function startDrag() { drag.active = true; drag.base = [...picked()]; anchor = drag.card; applyRange(drag.card); }
picker.addEventListener('pointerdown', e => {
  const card = cardOf(e.target);
  if (!card) return;
  e.stopPropagation(); /* 共通のドラッグ&ドロップは使わない */
  if (e.button !== 0) return;
  drag = { card, on: !card.classList.contains('cm-sel'), x: e.clientX, y: e.clientY, active: false, moved: false, touch: e.pointerType !== 'mouse' };
  if (drag.touch) drag.timer = setTimeout(() => { if (drag && !drag.moved) drag.armed = true; }, 350); /* ここから動かすと範囲、動かさずに離すとキャラの情報(catalog.js) */
}, true);
function dragOver(x, y) {
  const box = drag.card.closest('.picker-content'), r = box.getBoundingClientRect(), edge = 70;
  drag.px = x; drag.py = y;
  drag.speed = y < r.top + edge ? -Math.min(24, (r.top + edge - y) / 4) : y > r.bottom - edge ? Math.min(24, (y - r.bottom + edge) / 4) : 0;
  const card = cardOf(document.elementFromPoint(x, Math.min(Math.max(y, r.top + 12), r.bottom - 12)));
  if (card) applyRange(card);
  if (drag.speed && !drag.scroll) drag.scroll = setInterval(() => {
    if (!drag?.speed) return;
    box.scrollTop += drag.speed;
    dragOver(drag.px, drag.py);
  }, 16);
}
addEventListener('pointermove', e => {
  if (!drag) return;
  if (!drag.active && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
    if (drag.touch && !drag.armed) { drag.moved = true; clearTimeout(drag.timer); return; } /* 長押し前の指の動きはスクロール */
    startDrag();
  }
  if (drag.active) dragOver(e.clientX, e.clientY);
});
picker.addEventListener('touchmove', e => { if (drag?.active || drag?.armed) e.preventDefault(); }, { passive: false });
let swallow = false;
const endDrag = () => {
  if (!drag) return;
  clearTimeout(drag.timer);
  clearInterval(drag.scroll);
  swallow = drag.active || drag.moved;
  drag = null;
  setTimeout(() => { swallow = false; });
};
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);
picker.addEventListener('contextmenu', e => { if (cardOf(e.target)) e.preventDefault(); });
picker.addEventListener('click', e => {
  const card = cardOf(e.target);
  if (!card) return;
  e.preventDefault();
  e.stopPropagation();
  if (swallow) return;
  const cards = visibleCards(), from = cards.indexOf(anchor), to = cards.indexOf(card);
  if (e.shiftKey && from >= 0) cards.slice(Math.min(from, to), Math.max(from, to) + 1).forEach(el => setPicked(el, true));
  else { setPicked(card, !card.classList.contains('cm-sel')); anchor = card; }
  refreshPick();
}, true);

function openMultiPicker(cb, title, keep) {
  openBattlePicker(cb, title, keep);
  $('pickerDeck').hidden = true;
}
function addMany(side) {
  /* 詳細画面などから選ばれた場合のための受け口(通常はカードを押した時点で選択する) */
  openMultiPicker(c => { if (!picked().some(r => r.key === characterKey(c))) picked().push(newRow(c)); refreshPick(); }, `${SIDES[side].title}をまとめて選ぶ`, true);
  barSide = side; anchor = null; bar.hidden = false; renderBar(); markCards();
}
function change(side, i) {
  openMultiPicker(c => {
    if (st[SIDES[side].list].some(r => r.key === characterKey(c))) return showToast('同じキャラは選べません');
    st[SIDES[side].list][i] = newRow(c); update();
  }, `${SIDES[side].title}を選択`, false);
}

for (const box of [root, $('cmHead')]) box.addEventListener('click', e => {
  const b = e.target.closest('button[data-act]');
  if (!b || b.disabled) return;
  const { side, act } = b.dataset, i = +b.dataset.i;
  if (act === 'result') return $('cmResult').scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (['save', 'load', 'drop'].includes(act)) return historyAction(act, b.dataset.id);
  if (act === 'foldbulk') { st.closed.bulk = !st.closed.bulk; return update(); }
  if (act === 'damage') return showDamage(+b.dataset.a, +b.dataset.d);
  if (act === 'swap') { [st.rows, st.defs] = [st.defs, st.rows]; return update(); }
  if (act === 'reset') { const old = { ...st }; Object.assign(st, fresh()); offerUndo(() => { Object.assign(st, old); update(); }); return update(); }
  const m = SIDES[side], list = st[m.list];
  if (act === 'add') return addMany(side);
  if (act === 'change') return change(side, i);
  if (act === 'fold') st.closed[side] = !st.closed[side];
  else if (act === 'clear') st[m.list] = [];
  else if (act === 'zero') { const rows = list.filter(r => zeroTurn(charOf(r.key))), on = !rows.every(r => r.skill); rows.forEach(r => r.skill = on); }
  else if (act === 'event' || act === 'skill') list[i][act] = !list[i][act];
  else if (act === 'remove') list.splice(i, 1);
  else if (act === 'up' || act === 'down') { const j = act === 'up' ? i - 1 : i + 1; [list[i], list[j]] = [list[j], list[i]]; }
  update();
});
root.addEventListener('input', e => {
  const key = e.target.dataset.extra;
  if (!key) return;
  st[key] = e.target.value;
  save();
  $('cmResult').outerHTML = resultCard();
  fillIcons($('cmResult'));
});
root.addEventListener('change', e => {
  const el = e.target, d = el.dataset;
  if (d.set) st[d.set] = d.set === 'self' ? el.value === '1' : el.value;
  else if ('lb' in d) st[SIDES[d.side].list][d.i].lb = +el.value;
  else return;
  update();
});

for (const m of Object.values(SIDES)) registerCharDrag(m.drag, {
  get: i => charOf(st[m.list][i]?.key),
  swap: (a, b) => { const l = st[m.list]; [l[a], l[b]] = [l[b], l[a]]; update(); },
  place: (i, c) => { if (st[m.list].some(r => r.key === characterKey(c))) return showToast('同じキャラは選べません'); st[m.list][i] = newRow(c); update(); },
});

function showTab(tab) {
  st.tab = tab; save(); const page = $('page-calculator');
  page.classList.toggle('multi-on', tab === 'multi'); page.classList.toggle('all-on', tab === 'all');
  root.hidden = $('cmHead').hidden = tab !== 'multi'; $('calcAll').hidden = tab !== 'all';
  $('calcKind').querySelectorAll('[data-kind=multi],[data-kind=all]').forEach(b => { const on = b.dataset.kind === tab; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
  syncDetailMode();
  if (!chars.length) return;
  if (tab === 'multi') render();
  Wall.calc(tab === 'all' ? st.one : null);
}
/* 1体対全員: 選んだ1体を倒せるキャラ/に倒されるキャラ(中身は wall.js) */
const pickOne = () => openBattlePicker(c => { st.one = c.details?.id ?? c.id; save(); Wall.calc(st.one); }, 'キャラを選ぶ');
$('calcAllPick').addEventListener('click', pickOne);
window.CalcTabs = { show: showTab, pickOne, one: () => (st.tab === 'all' ? st.one : null) };
$('calcKind').addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (b) showTab(b.dataset.kind); });
showTab(st.tab);
(async () => {
  for (let i = 0; i < 200 && !chars.length; i++) await new Promise(r => setTimeout(r, 100));
  if (chars.length) { render(); showTab(st.tab); }
})();
})();
