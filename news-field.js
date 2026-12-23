/* 日程の欄(協力・対戦・ゆる狩で共通)。1つの入力欄で「一覧から選ぶ」と「告知のURLを入れる」を切り替え、ボタンも1つ
   (選んでいる間 = 告知を見る、URLを入れた間 = 読み込む)。見た目は base.css の .news-field、一覧の開閉と位置は ui-parts.js。
   使う側: const f = EigoNewsField(置き場所, { label, onPick(value), onUrl(url) })、f.set([{ value, text, link }], 選んでいる value)。
   onUrl は、入ったら true、だめなら false を返す(false の間は、打ったURLを残す)。
   一覧は開いたときにだけ作る。set() は何度呼ばれても、変わった所しか触らない(作り直しの繰り返しで選べなくならないように) */
window.EigoNewsField = function (host, { label, onPick, onUrl }) {
  const HINT = '選ぶか、告知のURLを貼る', id = `news-field-${host.id}`;
  const make = (tag, props, attrs = {}) => { const e = Object.assign(document.createElement(tag), props); for (const k in attrs) e.setAttribute(k, attrs[k]); return e };
  const form = make('form', { className: 'news-field', noValidate: true });
  const input = make('input', { type: 'text', id, autocomplete: 'off', spellcheck: false, placeholder: HINT }, { role: 'combobox', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-autocomplete': 'none', autocapitalize: 'off' });
  const arrow = make('button', { type: 'button', className: 'news-field-arrow', tabIndex: -1 }, { 'aria-label': '一覧を開く' });
  const go = make('button', { type: 'submit', className: 'reset-btn news-field-go', textContent: '告知を見る' });
  const box = make('span', { className: 'news-field-box' }), row = make('div', { className: 'news-field-row' }), menu = make('span', { className: 'coop-styled-select-menu', hidden: true, id: `${id}-list` }, { role: 'listbox', 'aria-label': label });
  menu._home = box; menu._button = input;
  box.append(input, arrow, menu); row.append(box, go); form.append(make('label', { className: 'news-field-label', htmlFor: id, textContent: label }), row); host.replaceChildren(form);

  let items = [], value = '', url = false, busy = false, at = -1, touch = false;
  const now = () => items.find(x => x.value === value), isOpen = () => !menu.hidden;
  const put = (e, k, v) => { if (e[k] !== v) e[k] = v };
  function sync() {
    if (!url) { put(input, 'value', now()?.text || ''); put(input, 'title', input.value) }
    put(go, 'textContent', url ? '読み込む' : '告知を見る'); put(go, 'disabled', busy || !url && !now()?.link);
  }
  function setUrl(on) { url = on; put(input, 'title', ''); put(input, 'placeholder', on ? 'https://eigomonogatari.com/…' : HINT); if (!on) input.inputMode = ''; sync() }
  const close = () => { if (isOpen()) closeAllSelectMenus(); at = -1; input.removeAttribute('aria-activedescendant') };
  function open() {
    if (isOpen() || busy) return;
    const option = (text, on, click) => { const b = make('button', { type: 'button', className: 'coop-styled-select-option', textContent: text, tabIndex: -1, id: `${id}-${menu.children.length}` }, { role: 'option', 'aria-selected': String(on) }); b.onclick = e => { e.preventDefault(); e.stopPropagation(); click() }; menu.append(b) };
    menu.replaceChildren(); at = -1;
    option('告知のURLを入れる', false, typeUrl);
    for (const x of items) option(x.text, !url && x.value === value, () => pick(x.value));
    closeAllSelectMenus(menu); menu.hidden = false; input.setAttribute('aria-expanded', 'true'); positionFloatingSelectMenu(input, menu, 200);
    menu.scrollTop = 0; const on = menu.querySelector('[aria-selected="true"]'); if (on) requestAnimationFrame(() => { if (isOpen()) menu.scrollTop = Math.max(0, on.offsetTop - 80) });
  }
  function pick(v) { close(); setUrl(false); onPick(v); sync(); input.setSelectionRange(0, 0); input.scrollLeft = 0; if (touch) input.blur() }
  function typeUrl() { close(); input.blur(); setUrl(true); input.inputMode = 'url'; input.value = ''; input.focus() }
  function move(step) {
    open(); const all = menu.children, from = at < 0 ? [...all].findIndex(b => b.getAttribute('aria-selected') === 'true') : at;
    at = Math.min(all.length - 1, Math.max(0, from + step)); for (const b of all) b.classList.toggle('is-at', b === all[at]);
    input.setAttribute('aria-activedescendant', all[at].id); all[at].scrollIntoView({ block: 'nearest' });
  }

  // 欄の中・一覧・ボタンを押しても、入力欄から抜けた扱いにしない
  for (const e of [arrow, go, menu]) e.addEventListener('mousedown', ev => { if (ev.target !== menu) ev.preventDefault() });
  // 指で押したときは、選ぶだけなのに文字盤が出て一覧を隠さないようにする(「告知のURLを入れる」を押すと出る。貼り付けはそのままできる)
  input.addEventListener('pointerdown', e => { touch = e.pointerType === 'touch'; if (!url) input.inputMode = touch ? 'none' : '' });
  input.addEventListener('click', e => { e.stopPropagation(); if (url) return; input.setSelectionRange(0, input.value.length, 'backward'); input.scrollLeft = 0; open() });
  arrow.addEventListener('click', e => { e.stopPropagation(); isOpen() ? close() : open() });
  input.addEventListener('input', () => { close(); if (!url) { setUrl(true); input.inputMode = 'url' } });
  input.addEventListener('blur', () => { if (url && !input.value.trim()) setUrl(false) });
  input.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1) }
    else if (e.key === 'Escape') { e.stopPropagation(); if (isOpen()) close(); else if (url) setUrl(false) }
    else if (e.key === 'Tab') close();
    else if (e.key === 'Enter' && isOpen() && at >= 0) { e.preventDefault(); menu.children[at].click() }
    else if (e.key === 'Enter' && !url) { e.preventDefault(); open() }
  });
  form.addEventListener('submit', async e => {
    e.preventDefault(); if (busy) return; close();
    if (!url) { const link = now()?.link; if (link) window.open(link, '_blank', 'noopener,noreferrer'); return }
    if (!input.value.trim()) return input.focus();
    busy = true; sync();
    try { if (await onUrl(input.value)) setUrl(false) } finally { busy = false; sync() }
  });
  return { set(list, v) { items = list; value = v; sync() } };
};
