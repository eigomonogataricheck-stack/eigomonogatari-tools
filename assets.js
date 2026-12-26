/* キャラ資産(持っているキャラと凸)。サイト全体で共通の1つのデータ。
   保存 eigoCharaAssets = { キャラid: 凸 }。読み書きは必ず CharaAssets を通す(計算に使うページは onChange で受け取る)。
   画面(#page-assets)は図鑑と同じ共通部品(絞り込み・分類・検索)で、カードだけ「持ってる」と凸の付いた物に替える。 */
window.CharaAssets = (function () {
  'use strict';
  const KEY = 'eigoCharaAssets', OLD_DP = 'eigoDeckpickOwn', OLD_YG = 'eigoYurugariOwned';
  const own = new Map(), before = new Map(), subs = [], byId = new Map();
  const maxOf = (c) => limitBreakMax(c), lbName = (k, n) => (k >= n ? '完凸' : k ? k + '凸' : '無凸');
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } };

  /* ---------- データ ---------- */
  function put(id, k) {
    id = Number(id); const c = byId.get(id); if (!c) return;
    if (k == null) { if (own.has(id)) before.set(id, own.get(id)); own.delete(id); return }
    own.set(id, Math.max(0, Math.min(maxOf(c), Math.trunc(k))));
  }
  function fill(v) { own.clear(); if (v && typeof v === 'object') for (const [id, k] of Object.entries(v)) if (Number.isFinite(k)) put(id, k) }
  function load() {
    byId.clear(); for (const c of chars) if (!byId.has(c.id)) byId.set(c.id, c);
    if (localStorage.getItem(KEY) != null) fill(read(KEY));
    else { // ページごとに持っていた前の「手持ち」を、最初の1回だけ引き継ぐ。凸の無いゆる狩の分は完凸
      const yg = read(OLD_YG); if (Array.isArray(yg)) for (const id of yg) put(id, Infinity);
      const dp = read(OLD_DP); if (dp && typeof dp === 'object') for (const [id, k] of Object.entries(dp)) if (Number.isInteger(k) && k >= 0) put(id, k);
      if (own.size) save();
    }
    tell(); if (document.getElementById('page-assets').classList.contains('active')) open();
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(own))); return true } catch { showSaveError(); return false } }
  function showSaveError() { $('assetsCount').textContent = '保存できませんでした(ブラウザの保存の空きを確かめてください)' }
  const tell = () => { for (const f of subs) f() };
  function commit() { drawCount(); save(); tell() }
  // k: 凸の数。null で外す。undefined なら完凸(さっき外したキャラは前の凸)
  const wanted = (id, k) => (k === undefined ? (own.has(id) ? own.get(id) : before.has(id) ? before.get(id) : Infinity) : k);
  function set(id, k) { put(id, wanted(Number(id), k)); commit() }
  function setMany(ids, k) { for (const id of ids) put(id, wanted(Number(id), k)); commit() }
  addEventListener('storage', (e) => { if (e.key === KEY && byId.size) { fill(read(KEY)); tell(); if (ready) draw() } });

  /* ---------- 画面 ---------- */
  const nav = { large: '', middle: '', small: '', mode: 'filter' };
  const view = { nav, inPicker: false, card: assetCard, select(a, m, s) { nav.large = a; nav.middle = m; nav.small = s || ''; $('assetsCategorySheet').hidden = true; draw(); toTop() }, ids: { large: 'assetsLargeTabs', middle: 'assetsMiddleChips', small: 'assetsSmallChips', sheet: 'assetsCategorySheet', sheetBody: 'assetsCategorySheetBody', box: 'assetsBox', path: 'assetsCurrentPath', count: 'assetsCurrentCount' } };
  let filter = null, ready = false, show = 'all';
  const shown = (x) => show === 'all' || own.has(x.c.id) === (show === 'on');
  const toTop = () => requestAnimationFrame(() => window.scrollTo(0, Math.min(scrollY, Math.max(0, $('page-assets').offsetTop - 44))));

  // 絵そのものがボタン(色つき = 持ってる、灰色 = 持ってない)。凸は絵の角の数字を押して選ぶ
  function assetCard(c) {
    const id = c.id, n = maxOf(c), box = document.createElement('div'), pic = document.createElement('button');
    box.className = 'asset-card'; box.dataset.asset = id;
    pic.type = 'button'; pic.className = 'asset-pic'; pic.dataset.charIndex = chars.indexOf(c); pic.title = c.name || ''; pic.setAttribute('aria-label', `${c.name}を持っている`); pic.append(createCharIcon(c, { lazy: true, decorative: true }));
    pic.onclick = () => { set(id, own.has(id) ? null : undefined); sync(box) };
    box.append(pic);
    if (n) {
      const l = document.createElement('label'), num = document.createElement('b'), s = document.createElement('select'); l.className = 'asset-lb'; s.setAttribute('aria-label', `${c.name}の凸数`);
      for (let k = n; k >= 0; k--) s.add(new Option(lbName(k, n), k));
      s.onchange = () => { set(id, Number(s.value)); sync(box) }; l.append(num, s); box.append(l);
    }
    sync(box); return box;
  }
  function sync(box) {
    const id = Number(box.dataset.asset), on = own.has(id), [pic, l] = box.children;
    box.classList.toggle('is-on', on); pic.setAttribute('aria-pressed', String(on));
    if (l) { const n = maxOf(byId.get(id)), k = on ? own.get(id) : n; l.hidden = !on; l.firstChild.textContent = k >= n ? '完' : k; l.classList.toggle('less', k < n); l.lastChild.value = k }
  }
  function drawCount() {
    let less = 0; for (const [id, k] of own) if (k < maxOf(byId.get(id))) less++;
    $('assetsCount').textContent = `持ってる ${own.size}体(完凸でない ${less}体)/全${byId.size}体`;
  }
  function selectMode(m) { nav.mode = m; if (m === 'filter') filter.view = 'results'; draw(); toTop() }
  function draw() {
    const m = nav.mode, cat = m === 'category', search = m === 'search', q = search ? $('assetsSearch').value : '', list = results(q).filter(shown);
    renderModeTabs($('assetsModeTabs'), m, selectMode);
    $('assetsNameField').hidden = !search; $('assetsCategoryBars').hidden = $('assetsCurrent').hidden = !cat; $('assetsBox').hidden = m === 'filter';
    for (const b of $('assetsShow').children) { const on = b.dataset.v === show; b.classList.toggle('active', on); b.setAttribute('aria-checked', String(on)) }
    if (m === 'filter') { if (filter.view === 'form') filter.showForm(); else filter.draw() } else filter.hide();
    if (cat) { renderCategoryNav(view, results('')); renderCategoryItems(view, list) }
    if (search) { if (q.trim()) renderNameSearchGroups(list, $('assetsBox'), false, assetCard); else $('assetsBox').innerHTML = '<p class="picker-empty">キャラ名を入力してください</p>' }
    drawCount();
  }
  // 今の条件に当てはまる全員(絞り込みは、まだ下まで描いていない分も含む)
  const visible = () => (nav.mode === 'filter' ? filter.filtered().map((x) => x.c.id) : [...$('assetsBox').querySelectorAll('[data-asset]')].map((x) => Number(x.dataset.asset)));
  const syncAll = () => $('page-assets').querySelectorAll('[data-asset]').forEach(sync);
  function open() {
    if (!byId.size) return;
    if (!ready) {
      ready = true;
      filter = createCharacterFilter({ prefix: 'as', mount: $('asFilterMount'), base: () => chars.map((c, i) => ({ c, i })).filter(shown), card: assetCard, scrollTop: toTop });
      // 条件を選ぶ画面では、一覧に対する操作を隠す
      new MutationObserver(() => { $('assetsBar').hidden = !filter.root.hidden }).observe(filter.root, { attributes: true, attributeFilter: ['hidden'] });
      $('assetsSearch').addEventListener('input', draw);
      $('assetsSheetBack').onclick = () => { $('assetsCategorySheet').hidden = true };
      for (const b of $('assetsShow').children) b.onclick = () => { show = b.dataset.v; draw() };
      $('assetsAllOn').onclick = () => { setMany(visible().filter((id) => !own.has(id))); syncAll() };
      $('assetsAllOff').onclick = () => { const l = visible().filter((id) => own.has(id)); if (l.length && confirm(`表示中の${l.length}体を「持ってない」にしますか?`)) { setMany(l, null); syncAll() } };
    }
    draw();
  }
  /* デッキ提案の「キャラ資産だけ」。協力・ゆる狩デッキ・対戦のデッキ選びで共通。box に、押すたびに切り替わるボタンと、資産が空のときだけ出るリンクを入れる */
  function only(box, get, change) {
    const b = document.createElement('button'), link = document.createElement('button'), on = document.createElement('b');
    b.type = link.type = 'button'; b.className = 'toggle-btn'; b.append('キャラ資産だけ', on);
    link.className = 'mini-reset'; link.textContent = 'キャラ資産を開く'; link.onclick = () => showPage('assets');
    const draw = () => { b.setAttribute('aria-pressed', String(!!get())); on.textContent = get() ? 'ON' : 'OFF'; link.hidden = !get() || own.size > 0 };
    b.onclick = () => { change(!get()); draw() };
    box.classList.add('assets-only'); box.replaceChildren(b, link); subs.push(draw); draw();
  }
  return { load, open, only, has: (id) => own.has(Number(id)), get: (id) => own.get(Number(id)), set, setMany, ids: () => [...own.keys()], all: () => Object.fromEntries(own), size: () => own.size, max: (id) => (byId.has(Number(id)) ? maxOf(byId.get(Number(id))) : 0), lbName, onChange: (f) => subs.push(f) };
})();
