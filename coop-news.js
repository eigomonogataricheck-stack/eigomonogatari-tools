/* 協力の敵を公式の告知から入れる。読むのは news.js、枠に入れるのはここ(coopEnemies)。
   保存は eigoCoopNews: at = 最後に読みに行った時刻、list = 読んだ告知、view = 見ている告知、seen = 自動で入れた告知、put = 入れた告知とその中身(人が直したかを見分ける) */
(function () {
  'use strict';
  const KEY = 'eigoCoopNews', { page, text, card } = EigoNews, POS = ['左', '真ん中', '右'];
  let S = { at: 0, list: [], view: '', seen: '', put: null }, started = false;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)) } catch {} };
  const say = t => { $('coopNewsStatus').textContent = t };

  /* 告知1件。enemies = 15体そろっている最後の(=一番下の)ステージ。ランダム協力は出る候補の表だけなので pool に入れる */
  function parse(p) {
    const doc = page(p.content.rendered), stages = [], pool = [], seen = new Set();
    for (const e of doc.querySelectorAll('h3,img')) {
      if (e.tagName === 'H3') { if (/^ステージ名/.test(text(e))) stages.push({ name: e.textContent.trim().replace(/^ステージ名\s*[:：]?\s*/, ''), enemies: [] }); continue }
      const id = card(e); if (!id) continue;
      if (/\/Icon\d+\.png/.test(e.getAttribute('src'))) { const name = text(e.closest('tr')?.cells[1]); if (!seen.has(id)) { seen.add(id); pool.push({ id, name }) } continue }
      if (!stages.length) continue;
      let box = e.parentElement; while (box && !box.querySelector('p')) box = box.parentElement;
      stages[stages.length - 1].enemies.push({ id, name: text(box?.querySelector('p')).replace(/【[^】]*】$/, '') });
    }
    const full = stages.filter(s => s.enemies.length === 15), stage = full[full.length - 1], when = EigoNews.period(text(doc.body), p.date), title = EigoNews.title(p);
    return { src: p.slug, link: EigoNews.link(p), mod: p.modified, test: /テスト/.test(title), name: title.replace(/協力イベント(?=開催)|開催!?$/g, '').replace(/^「([^」]*)」$/, '$1').trim() || title,
      from: when?.from || 0, to: when?.to || 0, when: when ? whenText(when) : '', stage: stage?.name || '', stages: full.length, enemies: stage?.enemies || [], pool };
  }
  const whenText = w => { const f = t => { const d = new Date(t + 9 * 36e5); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${d.getUTCHours()}時` }; return `${f(w.from)}〜${f(w.to)}` };
  const usable = n => n.enemies.length || n.pool.length;
  const phase = n => !n.to ? '' : Date.now() > n.to ? '終了' : Date.now() < n.from ? 'これから' : '開催中';

  const snap = () => JSON.stringify(coopEnemies.map(e => [coopCharacterKey(e.character), Number(e.hp) || 0, e.attribute]));
  const empty = () => coopEnemies.every(e => !e.character);
  const untouched = () => S.put && S.put.snap === snap();
  /* 図鑑に無くて枠が空いた敵 */
  const missing = n => n.enemies.map((x, i) => coopFindCharacter(x.id) ? '' : `${Math.floor(i / 3) + 1}層${POS[i % 3]}「${x.name}」`).filter(Boolean);
  function put(n) {
    n.enemies.forEach((x, i) => { const c = coopFindCharacter(x.id), d = c?.details || {}; coopEnemies[i] = { character: c, hp: Number(d.hp) || 0, attribute: c ? norm(d.attribute) : '火' } });
    S.put = { src: n.src, mod: n.mod, snap: snap() }; S.view = n.src; save(); renderCoopEnemies(); calculateCoop(); saveCoopState(); coopSyncTabs();
  }
  /* 人が選んだとき。手で入れた敵が消えるときだけ確かめる */
  function choose(n) {
    if (n.enemies.length && !empty() && !untouched() && !confirm(`入っている敵を、「${n.stage}」の敵に入れ替えますか?`)) { draw(); return false }
    S.view = n.src; if (n.enemies.length) put(n); else save(); draw(); return true;
  }
  /* 自動: 開催中 → これから → 一番新しい終わった協力 の順に1つ選び、敵が空か、前に入れたままのときだけ入れる */
  function auto() {
    const now = Date.now(), all = S.list.filter(n => n.enemies.length && !n.url), live = all.filter(n => n.to > now).sort((a, b) => a.test - b.test || a.from - b.from), n = live[0] || all.filter(n => !n.test).sort((a, b) => b.to - a.to)[0];
    if (n) {
      const changed = S.put?.src === n.src && S.put.mod !== n.mod;
      if ((S.seen !== n.src || changed) && (empty() && !changed || untouched())) put(n);
      S.seen = n.src;
    }
    if (!S.list.some(x => x.src === S.view)) S.view = n?.src || ''; save();
  }

  /* 日程の並び: 開催中 → これから(近い順) → 終わった物(新しい順) → 日程が読めない物 */
  const RANK = { 開催中: 0, これから: 1, 終了: 2, '': 3 };
  const byDate = (a, b) => { const p = RANK[phase(a)], q = RANK[phase(b)]; return p - q || (p < 2 ? a.from - b.from : b.to - a.to) };
  const label = x => `${x.when || '日程不明'} ${x.name}${phase(x) && `（${phase(x)}）`}`;
  /* 画面の変化のたびに呼ばれる(coopSyncTabs)。中身が同じなら何も触らない: 触ると、その変化でまた呼ばれて繰り返し続ける */
  let drawn = '', field;
  function draw() {
    const n = S.list.find(x => x.src === S.view), items = [...S.list].sort(byDate).map(x => ({ value: x.src, text: label(x), link: x.link })), live = S.list.find(x => x !== n && x.pool.length && !x.enemies.length && x.to > Date.now());
    const sig = JSON.stringify([items, n?.src, n?.mod, live?.src]); if (sig === drawn) return; drawn = sig;
    field.set(items, n?.src || '');
    const miss = n ? missing(n) : [], random = !!n && !n.enemies.length;
    $('coopNewsMiss').textContent = miss.length ? `図鑑に無い敵の枠を空けています: ${miss.join('、')}` : '';
    $('coopNewsInfo').textContent = random ? '敵はランダムに決まるため、自動では入りません。出た敵を下で選んでください' : '';
    $('coopNewsLive').textContent = live ? `${phase(live)}の「${live.name}」は、敵がランダムに決まる協力です` : '';
    $('coopNewsPool').hidden = true; if (random) drawPool(n);
  }
  async function drawPool(n) {
    await loadScriptOnce('tool-parts.js?v=20261223-tp5'); if (S.view !== n.src) return;
    const pool = $('coopNewsPool'); pool.hidden = false; pool.querySelector('summary').textContent = `出る可能性のある敵 ${n.pool.length}体`;
    pool.querySelector('div').replaceChildren(...n.pool.map(x => { const c = coopFindCharacter(x.id); if (c) return ToolParts.tile(c); const e = document.createElement('div'); e.className = 'tp-tile'; e.innerHTML = `<span class="tp-name">${esc(x.name.replace(/【[^】]*】$/, ''))}</span>`; return e }));
  }

  async function latest() {
    if (Date.now() - S.at < 36e5) { auto(); return draw() }
    try {
      const got = (await EigoNews.list('coop', 10)).map(parse).filter(usable), own = S.list.filter(x => x.url && !got.some(g => g.src === x.src));
      S.list = [...own, ...got]; S.at = Date.now(); auto(); say('');
    } catch (e) { console.warn(e); say(`${e.message}。敵は、下で自分で選べます`) }
    draw();
  }
  /* 欄に入れたURLの告知を読む。入れたら true */
  async function byUrl(url) {
    say('');
    try {
      const n = parse(await EigoNews.byUrl(url)); if (!usable(n)) throw new Error(`「${n.name}」の告知には、敵が載っていません`);
      if (!S.list.some(x => x.src === n.src && !x.url)) n.url = true;
      S.list = [n, ...S.list.filter(x => x.src !== n.src)].filter((x, i, a) => !x.url || a.slice(0, i).filter(y => y.url).length < 5);
      choose(n); return true;
    } catch (e) { say(e.message); return false }
  }
  /* 協力ページを開くたびに呼ぶ(app.js の showPage) */
  window.openCoopNews = async function () {
    for (let i = 0; i < 100 && !(typeof chars !== 'undefined' && chars.length); i++) await new Promise(r => setTimeout(r, 100));
    if (!chars.length) return;
    if (!started) {
      started = true; try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch {}
      field = EigoNewsField($('coopNewsField'), { label: '協力の日程', onPick(src) { const n = S.list.find(x => x.src === src); if (n) { say(''); choose(n) } }, onUrl: byUrl });
    }
    latest();
  };
  window.syncCoopNews = () => { if (started) draw() };
})();
