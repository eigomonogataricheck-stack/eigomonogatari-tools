/* ゆる狩デッキのページ(#page-yurugari)。app.js の openYurugari が、最初に開いたときに yurugari-engine.js の後で読む。
   計算は yurugari-engine.js、見た目は yurugari.css。id はすべて yg- で始める */
window.initYurugari = function () {
  'use strict';
  const YK = globalThis.YK;
  // このページでは、サイトの図鑑データ(app.js の chars)をそのまま使う
  if (!globalThis.YK_CHARS) globalThis.YK_CHARS = YK.dedupe(chars);
  startYurugari(YK, chars);
};
function startYurugari(YK, siteChars) {
  'use strict';
  const TP = window.ToolParts; // 対戦のデッキ選びと共通の部品(タイル・デッキの行・手順)
  const $ = (id) => document.getElementById('yg-' + id);
  const READ_WORKER = 'yurugari-read-worker.js?v=20261223-yg16&e=20261223-yg4&i=20261223-yg4'; // e = yurugari-engine.js、i = yurugari-icons.js の版
  const MEDIA_FILE = 'deckpick-media.js?v=20261223-dp15'; // 動画のコマを取り出す所は、対戦のデッキ選びと共用
  // 最初から入っているシーズン。新しいシーズンが分かったら、ここに足す(先頭が最初に選ばれる)
  const BUILTIN = [
    {
      id: 's46',
      src: 'event-yurugari-56', // 公式の告知の名前
      no: '46',
      name: 'アロハな豚を追え！',
      start: '2026-12-05',
      end: '2027-01-01',
      attr: YK.PARAMS.SEASON_LIMITS.value.attr,
      cost: YK.PARAMS.SEASON_LIMITS.value.cost,
      boosted: YK.PARAMS.BOOSTED_ALLIES.value.ids.slice(),
      seen: YK.PARAMS.LIKELY_ENEMIES.value.ids.slice(),
      added: [],
      stages: YK.PARAMS.ENEMY_STAGES.value.map((g) => ({ ...g })),
      useGuess: false,
      complete: true, // 実機の約60周で出そろった(もう1体いるのに一度も見ない確率は1万分の1未満)
    },
  ];
  const DECK_SIZE = YK.PARAMS.DECK_SIZE.value;
  const MODE_KEY = 'eigoYurugariMode';
  const EFFORT_KEY = 'eigoYurugariEffort';
  const SEASONS_KEY = 'eigoYurugariSeasons'; // { current, seasons: { id: 変えた項目だけ } }

  const store = (() => {
    try {
      return globalThis.localStorage || null;
    } catch (e) {
      return null;
    }
  })();

  // 別名の行(スキン・分類違い)は一覧に出さない
  const chars = YK.playableCharacters(YK.loadCharacters());
  const byId = new Map(chars.map((c) => [c.id, c]));
  // 共通のキャラ選択は図鑑の全員を出す。同じキャラの別の行(分類違いなど)は、名前でこのページの行に合わせる
  const skinById = new Map(siteChars.filter((c) => c.skinId).map((c) => [c.skinId, c])); // スキンは、元のキャラと同じ強さの別の絵
  const siteById = new Map(siteChars.map((c) => [c.id, c]));
  const idByName = new Map(chars.map((c) => [c.name, c.id]));
  const idOf = (c) => (byId.has(c.id) ? c.id : idByName.get(c.name));
  function pickMany(title, ids, onIds) {
    openMultiPicker({
      title,
      confirmLabel: 'このキャラで決定',
      tabsTop: true,
      initialChars: ids.map((id) => siteById.get(id)).filter(Boolean),
      onConfirm: (list) => onIds([...new Set(list.map(idOf).filter((id) => id != null))]),
    });
  }
  let likely = []; // 計算に使う、出る敵(選んだシーズンの物。applySeason が入れる)
  function h(tag, attrs, children) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      if (k === 'class') el.className = attrs[k];
      else if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    }
    for (const c of [].concat(children || [])) if (c != null) el.append(c);
    return el;
  }

  // 2択・3択の切り替え(見た目は base.css の .ui-switch)
  function mark(id, on) {
    $(id).classList.toggle('active', on);
    $(id).setAttribute('aria-checked', String(on));
  }
  const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('ja-JP');

  // ---- 状態 ----
  let mode = store && store.getItem(MODE_KEY) === 'owned' ? 'owned' : 'all';
  // 「キャラ資産だけ」を切り替えたら、前の結果は残さない
  function setMode(m) {
    mode = m;
    try {
      if (store) store.setItem(MODE_KEY, m);
    } catch (e) {
      /* 同上 */
    }
    cancelRun();
    $('run-status').textContent = '';
    $('results').replaceChildren(TP.empty(NO_RESULT));
  }

  // ---- キャラ資産(サイト共通。assets.js) ----
  function ownedMap() {
    const m = new Map(); // このページの id → 凸
    for (const id of CharaAssets.ids()) {
      const c = siteById.get(id);
      const at = c && idOf(c);
      if (at != null) m.set(at, Math.max(CharaAssets.get(id), m.has(at) ? m.get(at) : 0));
    }
    return m;
  }
  // 登録した凸のHP・攻撃力にする(凸の無いキャラはそのまま)
  function withLimitBreak(c, k) {
    const site = siteById.get(c.id);
    const n = site ? limitBreakMax(site) : 0;
    if (!n || k >= n) return c;
    return { ...c, maxHp: Number(limitBreakValue(site, 'hp', k)) || c.maxHp, maxPower: Number(limitBreakValue(site, 'power', k)) || c.maxPower };
  }

  // ---- 探し方(次に開いたときも同じ) ----
  let effort = store && ['quick', 'long'].includes(store.getItem(EFFORT_KEY)) ? store.getItem(EFFORT_KEY) : 'deep';
  function save(key, v) {
    try {
      if (store) store.setItem(key, v);
    } catch (e) {
      /* 保存できない環境では覚えないだけ */
    }
  }
  function renderEffort() {
    for (const k of ['quick', 'deep', 'long']) mark('effort-' + k, effort === k);
  }
  for (const k of ['quick', 'deep', 'long'])
    $('effort-' + k).addEventListener('click', () => {
      effort = k;
      save(EFFORT_KEY, k);
      renderEffort();
    });

  // ---- シーズン ----
  // 最初から入っている物は、変えた項目だけを上書きとして保存する(サイト側の更新が届くように)
  let saved = { current: '', seasons: {}, ok: {}, news: 0, gone: [] }; // news = 公式の告知を確かめた時刻、gone = 削除した告知(自動では入れ直さない)
  // // ok = 「次へ」で決めたシーズンと、その日付
  try {
    const v = JSON.parse((store && store.getItem(SEASONS_KEY)) || 'null');
    if (v && typeof v === 'object' && v.seasons && typeof v.seasons === 'object' && !Array.isArray(v.seasons))
      saved = { current: String(v.current || ''), seasons: v.seasons, ok: v.ok && typeof v.ok === 'object' ? v.ok : {}, news: Number(v.news) || 0, gone: Array.isArray(v.gone) ? v.gone.slice(-50) : [] };
  } catch (e) {
    /* 壊れた記録は使わない */
  }
  const builtinOf = (id) => BUILTIN.find((b) => b.id === id);
  const idList = (v) => [...new Set((Array.isArray(v) ? v : []).filter((id) => byId.has(id)))];
  const dayOf = (ms) => (ms > 0 ? new Date(ms + 9 * 36e5).toISOString().slice(0, 10) : ''); // 日本時間の日付
  const text = (v) => (typeof v === 'string' ? v : '');
  function readSeason(id) {
    const s = Object.assign({}, builtinOf(id) || {}, saved.seasons[id]);
    return {
      id,
      no: text(s.no),
      name: text(s.name),
      start: text(s.start),
      end: text(s.end),
      attr: text(s.attr),
      cost: text(s.cost),
      boosted: idList(s.boosted),
      skins: (Array.isArray(s.skins) ? s.skins : []).filter((id) => skinById.has(id)), // そのスキンだけが強化対象(元のキャラと、ほかのスキンは対象外)
      src: text(s.src),
      link: /^https:\/\/eigomonogatari\.com\//.test(s.link) ? s.link : '',
      mod: text(s.mod),
      rerun: s.rerun === true,
      auto: s.auto === true,
      mine: s.mine === true, // 人が直した。告知が後で変わっても上書きしない
      miss: (Array.isArray(s.miss) ? s.miss : []).filter((x) => typeof x === 'string'),
      from: s.start && dayOf(s.from) === s.start ? s.from : 0, // 始まる時刻と終わる時刻(告知から入れて、日付を直していないとき)
      to: s.end && dayOf(s.to) === s.end ? s.to : 0,
      seen: idList(s.seen),
      added: idList(s.added),
      stages: (builtinOf(id) || BUILTIN[0]).stages, // 出方は固定。前に保存した表は使わない
      useGuess: s.useGuess === true,
      complete: s.complete === true,
    };
  }
  // 新しい順。日付の無い物(作りかけ)は先頭
  const seasonIds = () => {
    const ids = [...new Set([...Object.keys(saved.seasons).filter((id) => !builtinOf(id)).reverse(), ...BUILTIN.map((b) => b.id)])];
    const at = new Map(ids.map((id) => [id, readSeason(id).start || '9']));
    return ids.sort((a, b) => (at.get(a) < at.get(b) ? 1 : at.get(a) > at.get(b) ? -1 : 0));
  };
  let season = readSeason(seasonIds().includes(saved.current) ? saved.current : BUILTIN[0].id);
  const GUESS_MIN = 5; // 出た敵がこの数より少ないうちは推測しない(シーズン46の記録では、5体で約7割が当たり)
  const FEW_ENEMIES = 50; // 出そろっていないシーズンで、これより少ないと結果に注意を出す(シーズン46の約半分)
  const NO_RESULT = '「デッキを探す」を押すと、倒せる数の多い順に5つ出ます';
  let showTab = null; // 番号つきの手順(最後に作る)
  const seasonLabel = (s) => (s.rerun ? '復刻' : '') + (s.no ? `シーズン${s.no}` : 'シーズン(番号なし)');
  let guess = { rule: null, list: [] };

  function storeSeasons() {
    try {
      store.setItem(SEASONS_KEY, JSON.stringify(saved));
      $('season-status').textContent = '';
    } catch (e) {
      $('season-status').textContent = 'このブラウザでは保存できませんでした(開いている間は使えます)';
    }
  }
  function patch(fields) {
    saved.seasons[season.id] = Object.assign({}, saved.seasons[season.id], fields);
    storeSeasons();
    applySeason();
  }
  function selectSeason(id) {
    cancelRun();
    if (reading) reading.abort(); // 読んでいる途中の動画は、替えた先のシーズンに足さない
    saved.current = id;
    storeSeasons();
    season = readSeason(id);
    $('results').replaceChildren(TP.empty(NO_RESULT));
    looking = null;
    showRead('', null);
    applySeason();
    fillEditor();
    openEditor();
  }

  const dayText = (d) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
    return m ? `${m[1]}年${+m[2]}月${+m[3]}日` : '';
  };
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  // 日程の欄(news-field.js)。同じシーズンを選び直しても、出ている結果は消さない
  const newsField = EigoNewsField($('news'), { label: 'シーズン', onPick: (id) => { $('news-status').textContent = ''; if (id !== season.id) selectSeason(id); }, onUrl: (url) => newsByUrl(url) });
  // 選んだシーズンの値を、計算と画面に入れる
  function applySeason() {
    season = readSeason(season.id);
    YK.PARAMS.ENEMY_STAGES.value = season.stages;
    YK.PARAMS.BOOSTED_ALLIES.value = { ...YK.PARAMS.BOOSTED_ALLIES.value, ids: season.boosted };
    const known = new Set([...season.seen, ...season.added]);
    const enough = season.seen.length >= GUESS_MIN;
    guess = {
      rule: !enough ? null : YK.findEnemyRule(season.seen, chars),
      list: !enough ? [] : YK.guessEnemies(season.seen, chars).filter((g) => g.fits && !known.has(g.c.id)).map((g) => g.c),
    };
    const use = new Set([...known, ...(season.useGuess ? guess.list.map((c) => c.id) : [])]);
    likely = chars.filter((c) => use.has(c.id));

    const md = (d) => { const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(d); return m ? `${+m[1]}/${+m[2]}` : ''; };
    newsField.set(
      seasonIds().map((id) => {
        const s = readSeason(id), when = s.start || s.end ? `${md(s.start)}〜${md(s.end)} ` : '';
        const phase = ended(s) ? '（終了）' : s.start && today() < s.start ? '（これから）' : s.start && s.end ? '（開催中）' : '';
        return { value: id, text: when + seasonLabel(s) + (s.name ? ` ${s.name}` : '') + phase, link: s.link };
      }),
      season.id,
    );
    $('season-miss').textContent = season.miss.length ? `告知から読めなかったもの: ${season.miss.join('、')}。下で入れてください` : '';
    $('use-guess').checked = season.useGuess;
    $('use-guess').disabled = guess.list.length === 0;
    $('use-guess').parentElement.hidden = guess.list.length === 0;
    $('use-guess-text').textContent = `推測の敵${guess.list.length}体も計算に入れる`;
    const over = needsNew();
    $('season-next').textContent = over ? '新しいシーズンを作る' : '次へ';
    $('season-keep').hidden = !over;
    $('season-new').hidden = over;
    $('enemy-next').hidden = !enemyDone();
    TP.main($('video'), !enemyDone());
    if (!showTab) return;
    if (showTab.now === 'enemy') renderPool();
    showTab.mark();
  }
  // ---- 手順(1 シーズン設定 → 2 動画を選ぶ → 3 デッキ) ----
  const ended = (s = season) => (s.to ? Date.now() >= s.to : !!s.end && today() > s.end);
  // 終わったシーズンは、終わったあとに「このまま進む」を押したときだけ済みにする
  // 告知から入れたシーズンは、終わっていてもそのまま使える(次のシーズンは告知が出たら自動で入る)
  const needsNew = () => ended() && !seasonDone() && !season.src;
  const seasonDone = () => !!saved.ok[season.id] && (!ended() || saved.ok[season.id] >= season.end);
  const enemyDone = () => likely.length >= GUESS_MIN;
  // 推測で足した敵は、読み取った敵と分けて数える
  const enemyCount = () => {
    const g = new Set(guess.list.map((c) => c.id)), n = likely.filter((c) => !g.has(c.id)).length;
    return likely.length ? `${n}体` + (likely.length > n ? `+推測${likely.length - n}` : '') : '';
  };
  const stepOf = (k) =>
    k === 'season' ? { done: seasonDone(), sub: seasonLabel(season) } : k === 'enemy' ? { done: enemyDone(), sub: enemyCount() } : { done: false };
  // 自分で作ったシーズンは、入れる欄を最初から開いておく
  const openEditor = () => { $('edit').open = !builtinOf(season.id) && !seasonDone(); };
  function confirmSeason() {
    if (!season.end) {
      $('edit').open = true;
      $('s-end').focus();
      $('season-status').textContent = '終わる日を入れてください';
      return;
    }
    saved.ok[season.id] = today();
    storeSeasons();
    applySeason();
    showTab.next();
  }
  $('season-next').addEventListener('click', () => (needsNew() ? createSeason({}) : confirmSeason()));
  $('season-keep').addEventListener('click', confirmSeason);
  $('enemy-next').addEventListener('click', () => showTab.next());

  let looking = null; // 出る敵のうち、押して中身を見ている1体
  const ACTS = { see: '実際に出た', unseen: '出る敵から外す', unadd: '出る敵から外す' };
  function renderPool() {
    const group = (title, list, act, cls) =>
      list.length
        ? [
            TP.h('h3', { class: 'tp-group' }, `${title} ${list.length}体`),
            TP.h('div', { class: 'tp-tiles' }, list.map((c) => TP.tile(c, { tag: 'button', cls: [cls, looking && looking.id === c.id ? 'tp-on' : ''].filter(Boolean).join(' '), attrs: { 'data-id': c.id, 'data-act': act, 'aria-pressed': String(!!looking && looking.id === c.id) } }))),
          ]
        : [];
    const of = (ids) => ids.map((id) => byId.get(id));
    const rows = [
      ...group(season.complete ? '実機で出た敵' : '出た敵', of(season.seen), 'unseen'),
      ...group('前のシーズンから写した敵', of(season.added), 'unadd'),
      ...group(`推測の敵`, guess.list, 'see', 'tp-guess'),
    ];
    $('likely-list').replaceChildren(...(rows.length ? rows : [TP.empty('敵はまだ記録なし')]));
    const box = $('pool-info');
    box.hidden = !looking;
    if (!looking) return;
    const c = byId.get(looking.id);
    box.replaceChildren(
      TP.tile(c, { name: false }),
      TP.h('div', { class: 'yg-grow' }, [TP.h('div', { class: 'yg-name' }, c.name), TP.h('div', { class: 'yg-label' }, `${c.category.middle}・${c.rare}・コスト${c.cost}・${c.skillTurn}ターン ${c.skill || ''}`)]),
      TP.h('button', { type: 'button', class: 'reset-btn', id: 'yg-pool-act' }, ACTS[looking.act]),
      TP.h('button', { type: 'button', class: 'mini-reset', id: 'yg-pool-close' }, '閉じる'),
    );
  }
  const see = (ids) => patch({ seen: [...new Set([...season.seen, ...ids])], added: season.added.filter((id) => !ids.includes(id)) });
  $('likely-list').addEventListener('click', (ev) => {
    const b = ev.target.closest('button[data-act]');
    if (!b) return;
    const id = Number(b.dataset.id);
    looking = looking && looking.id === id ? null : { id, act: b.dataset.act };
    renderPool();
    const again = $('likely-list').querySelector(`button[data-id="${id}"]`);
    if (again) again.focus({ preventScroll: true });
  });
  $('pool-info').addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    const at = looking;
    looking = null;
    if (b.id !== 'yg-pool-act') return renderPool();
    if (at.act === 'see') see([at.id]);
    else if (at.act === 'unadd') patch({ added: season.added.filter((x) => x !== at.id) });
    else patch({ seen: season.seen.filter((x) => x !== at.id) });
  });
  $('pool-pick').addEventListener('click', () =>
    pickMany('シーズンに出た敵を選ぶ', season.seen, (ids) => {
      const kept = season.seen.filter((id) => ids.includes(id));
      patch({ seen: [...new Set([...kept, ...ids])], added: season.added.filter((id) => !ids.includes(id)) });
    }),
  );
  $('use-guess').addEventListener('change', (ev) => patch({ useGuess: ev.target.checked }));

  // ---- 動画から足す ----
  // 録画のコマを裏で読む。戦いの敵は、いつも同じ高さ・決まった横位置に並ぶ。そこに2秒以内に2回見えたものだけを採る
  // (メニューなどの絵の読み違いは、高さか横位置がずれるので落ちる)
  const ENEMY_X = [0.337, 0.419, 0.5, 0.582, 0.663];
  let reading = null;
  function foundEnemies(shots) {
    const all = shots.flatMap((s) => s.list.filter((e) => ENEMY_X.some((x) => Math.abs(x - e.x) < 0.007)).map((e) => ({ ...e, t: s.t })));
    const near = (y) => all.filter((e) => Math.abs(e.y - y) < 0.0035);
    const rows = [...new Set(all.map((e) => Math.round(e.y * 500) / 500))].map((y) => [near(y).length, y]).sort((a, b) => b[0] - a[0]);
    if (!rows.length) return [];
    const ys = near(rows[0][1]).map((e) => e.y).sort((a, b) => a - b);
    const row = near(ys[ys.length >> 1]); // 一番多い高さ = 敵の並ぶ高さ。機種で変わるので、動画ごとに決める
    const count = new Map(), like = new Map(), full = new Map();
    for (const e of row) {
      if (!row.some((n) => n !== e && n.id === e.id && n.t !== e.t && Math.abs(n.t - e.t) <= 2 && Math.abs(n.x - e.x) < 0.02)) continue;
      count.set(e.id, (count.get(e.id) || 0) + 1);
      full.set(e.id, e.full);
      like.set(e.id, [...new Set([...(like.get(e.id) || []), ...e.alike])]);
    }
    // 進化の前後など、絵がほぼ同じ相手がいるとき: 登録済みのほう、無ければ背景まで比べて合ったほう、それも同じなら多く読めたほうとみなす
    const known = new Set([...season.seen, ...season.added]);
    const best = (id) => {
      if (known.has(id)) return id;
      const others = like.get(id).filter((x) => known.has(x) || count.has(x));
      const reg = others.filter((x) => known.has(x));
      if (reg.length) return reg.length === 1 ? reg[0] : id;
      const whole = others.filter((x) => full.get(x) > full.get(id) * 1.05 && count.get(x) >= Math.max(2, count.get(id) * 0.2));
      if (whole.length) return whole.sort((x, y) => full.get(y) - full.get(x))[0];
      if (others.some((x) => full.get(id) > full.get(x) * 1.05) && others.every((x) => count.get(id) >= count.get(x) * 0.2)) return id;
      return others.reduce((a, x) => (count.get(x) > count.get(a) * 2 ? x : a), id);
    };
    return [...new Set([...count.keys()].map(best))].filter((id) => byId.has(id));
  }
  // 同じ高さに、別々の敵が5体以上・8秒以上にわたって見えたら、その高さに決める(0 = まだ)
  function lockRow(shots) {
    const all = shots.flatMap((s) => s.list.filter((e) => ENEMY_X.some((x) => Math.abs(x - e.x) < 0.007)).map((e) => ({ ...e, t: s.t })));
    for (const a of all) {
      const near = all.filter((e) => Math.abs(e.y - a.y) < 0.0035), ts = near.map((e) => e.t);
      if (new Set(near.map((e) => e.id)).size >= 5 && Math.max(...ts) - Math.min(...ts) >= 8) return near.map((e) => e.y).sort((p, q) => p - q)[near.length >> 1];
    }
    return 0;
  }
  async function readVideo(file, signal, show) {
    if (!window.DeckpickMedia) await loadScriptOnce(MEDIA_FILE);
    const ways = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
    const workers = [], free = [], waiting = [], shots = [];
    let bad = null, left = 0, rowY = 0;
    const next = () => new Promise((ok) => (free.length ? ok(free.pop()) : waiting.push(ok)));
    const give = (w) => (waiting.length ? waiting.shift()(w) : free.push(w));
    const ask = (w, msg, move) => new Promise((ok, ng) => {
      w.onmessage = (m) => (m.data.error ? ng(new Error(m.data.error)) : ok(m.data.list));
      w.onerror = () => ng(new Error('動画を読む準備ができませんでした。ページを開き直して、もう一度お試しください'));
      w.postMessage(msg, move);
    });
    const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    const box = { l: 1, t: 1, r: 0, b: 0 }; // 画面の外側の黒い帯を除いた範囲(0〜1)
    try {
      show('読む準備をしています…', 0);
      for (let k = 0; k < ways; k++) workers.push(new Worker(READ_WORKER));
      await Promise.all(workers.map((w) => ask(w, {}).then(() => give(w))));
      await DeckpickMedia.frames(file, {
        signal,
        async onFrame(v, t, p) {
          if (bad) throw bad;
          const w = await next();
          if (bad) throw bad;
          growBox(v, box);
          const sw = (box.r - box.l) * v.videoWidth, sh = (box.b - box.t) * v.videoHeight;
          show('動画を読んでいます…', p);
          if (sw < 100 || sh < 100) return give(w);
          cv.width = Math.min(720, Math.round(sw));
          cv.height = Math.round((cv.width * sh) / sw);
          g.drawImage(v, box.l * v.videoWidth, box.t * v.videoHeight, sw, sh, 0, 0, cv.width, cv.height);
          const im = g.getImageData(0, 0, cv.width, cv.height);
          left++;
          ask(w, { y: rowY, img: { width: im.width, height: im.height, data: im.data } }, [im.data.buffer])
            .then((list) => { shots.push({ t, list }); rowY = rowY || lockRow(shots); }, (e) => { bad = e; })
            .finally(() => { left--; give(w); });
        },
      });
      while (left && !bad) await new Promise((r) => setTimeout(r, 50));
      if (bad) throw bad;
      return rowY ? shots : []; // 敵の並ぶ高さが決まらない録画(対戦など)からは足さない
    } finally {
      workers.forEach((w) => w.terminate());
    }
  }
  const boxCv = document.createElement('canvas');
  function growBox(v, box) {
    const n = 90, g = boxCv.getContext('2d', { willReadFrequently: true });
    boxCv.width = boxCv.height = n;
    g.drawImage(v, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data;
    const rows = Array(n).fill(0), cols = Array(n).fill(0);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4; if (d[o] + d[o + 1] + d[o + 2] > 90) { rows[y]++; cols[x]++; } }
    const lit = (a) => [a.findIndex((k) => k > 4), n - a.slice().reverse().findIndex((k) => k > 4)];
    const [t, b] = lit(rows), [l, r] = lit(cols);
    if (t < 0 || l < 0) return;
    box.l = Math.min(box.l, l / n); box.t = Math.min(box.t, t / n); box.r = Math.max(box.r, r / n); box.b = Math.max(box.b, b / n);
  }
  const showRead = (text, p) => {
    $('pool-status').textContent = text;
    $('bar').hidden = p == null;
    $('bar').value = p || 0;
  };
  $('video').addEventListener('click', () => $('video-file').click());
  $('read-stop').addEventListener('click', () => reading && reading.abort());
  $('video-file').addEventListener('change', async (ev) => {
    const file = ev.target.files[0];
    ev.target.value = '';
    if (!file || reading) return;
    cancelRun();
    const my = (reading = new AbortController()), id = season.id;
    const lockUi = (on) => { $('video').disabled = $('pool-pick').disabled = $('enemy-next').disabled = $('run').disabled = on; $('read-stop').hidden = !on; };
    lockUi(true);
    let lock = null, go = false;
    try {
      lock = navigator.wakeLock ? await navigator.wakeLock.request('screen').catch(() => null) : null;
      const shots = await readVideo(file, my.signal, (text, p) => my.signal.aborted || showRead(text, p));
      if (my.signal.aborted || season.id !== id) throw new DOMException('中止しました', 'AbortError');
      const got = foundEnemies(shots);
      if (!got.length) showRead('ゆる狩の敵が見つかりませんでした。戦っている所が映った録画を選んでください', null);
      else {
        const fresh = got.filter((x) => !season.seen.includes(x)).length;
        see(got);
        if (!season.complete && guess.list.length) patch({ useGuess: true });
        showRead(`${got.length}体を読み取り、${fresh}体を新しく足しました` + (season.seen.length < GUESS_MIN ? `。あと${GUESS_MIN - season.seen.length}体で残りの敵を推測できます` : ''), null);
        go = season.seen.length >= GUESS_MIN;
      }
    } catch (e) {
      if (season.id === id) showRead(e.name === 'AbortError' ? '途中でやめました' : e.message, null);
    } finally {
      if (lock) lock.release().catch(() => {});
      reading = null;
      lockUi(false);
    }
    if (go) { showTab('deck'); $('tabs').scrollIntoView({ block: 'nearest' }); if (showTab.now === 'deck') $('run').click(); }
  });

  // 設定を直す欄
  const sAttr = [...$('s-attr').querySelectorAll('button')];
  function fillEditor() {
    for (const k of ['no', 'name', 'start', 'end', 'cost']) $('s-' + k).value = season[k];
    for (const b of sAttr) b.setAttribute('aria-pressed', String(season.attr.includes(b.dataset.attr)));
    $('season-del').textContent = builtinOf(season.id) ? '最初の状態に戻す' : 'このシーズンを削除';
    const own = saved.seasons[season.id] || {};
    $('season-del').hidden = !!builtinOf(season.id) && !own.mine && !['seen', 'added', 'useGuess'].some((k) => k in own) && ('mod' in own || !Object.keys(own).length);
    $('boosted-count').textContent = season.boosted.length + season.skins.length ? `${season.boosted.length + season.skins.length}体(HPと攻撃力が1.5倍)` : '';
    $('boosted').replaceChildren(
      ...(season.boosted.length + season.skins.length
        ? season.boosted.map((id) => {
            const c = byId.get(id);
            return TP.tile(c, { kids: TP.cross(c, () => edit({ boosted: season.boosted.filter((x) => x !== id) })) });
          }).concat(season.skins.map((id) => {
            const c = skinById.get(id);
            return TP.tile(c, { sub: 'このスキンだけ', kids: TP.cross(c, () => edit({ skins: season.skins.filter((x) => x !== id) })) });
          }))
        : [TP.empty('まだいません')]),
    );
  }
  const edit = (fields) => {
    patch(season.src ? { ...fields, mine: true } : fields);
    fillEditor();
  };
  for (const k of ['no', 'name', 'start', 'end', 'cost'])
    $('s-' + k).addEventListener('change', (ev) => {
      edit({ [k]: ev.target.value.normalize('NFKC').trim() });
    });
  for (const b of sAttr)
    b.addEventListener('click', () => {
      b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
      edit({ attr: sAttr.filter((x) => x.getAttribute('aria-pressed') === 'true').map((x) => x.dataset.attr).join('') });
    });
  $('boosted-pick').addEventListener('click', () => pickMany('強化キャラを選ぶ', season.boosted, (ids) => edit({ boosted: ids })));
  function createSeason(base) {
    const id = 'u' + Date.now().toString(36);
    const last = Math.max(0, ...seasonIds().map((x) => Number(readSeason(x).no) || 0));
    saved.seasons[id] = Object.assign({ no: String(last + 1), name: '', start: '', end: '', attr: '', cost: '', boosted: [], seen: [], added: [], useGuess: false }, base);
    selectSeason(id);
    showTab('season');
  }
  $('season-new').addEventListener('click', () => createSeason({}));
  $('season-copy').addEventListener('click', () => {
    // 前のシーズンの敵は、新しいシーズンではまだ出ていないので「写した敵」に入れる
    const { attr, cost, boosted, skins, seen, added } = season;
    createSeason({ attr, cost, boosted, skins, added: [...seen, ...added] });
  });
  $('season-del').addEventListener('click', () => {
    if (!confirm(builtinOf(season.id) ? 'このシーズンを最初の状態に戻しますか?' : 'このシーズンを削除しますか?')) return;
    const id = season.id;
    if (season.src && !builtinOf(id)) saved.gone.push(season.src);
    delete saved.seasons[id];
    delete saved.ok[id];
    selectSeason(builtinOf(id) ? id : BUILTIN[0].id);
  });
  applySeason();
  fillEditor();
  renderEffort();

  // ---- 公式の告知(yurugari-news.js) ----
  const NEWS_FIELDS = ['no', 'name', 'rerun', 'start', 'end', 'from', 'to', 'attr', 'cost', 'boosted', 'skins', 'link', 'mod', 'miss'];
  const findChar = (n, name) => {
    if (byId.has(n)) return n;
    const key = name.replace(/\((スキン|レアスキン|色違い)\)$/, '');
    const c = chars.find((x) => x.name.normalize('NFKC') === key);
    return c ? c.id : null;
  };
  const findSkin = (n) => skinById.get(n) || null;
  // 告知1件をシーズンに入れて、その id を返す。出た敵の記録には触らない。自動のときは、人が直した物を上書きしない
  function takeNews(n, auto) {
    const id = seasonIds().find((x) => readSeason(x).src === n.src) || seasonIds().find((x) => { const s = readSeason(x); return !s.src && s.no === n.no && s.start === n.start; }) || n.src;
    const old = saved.seasons[id], mine = old && (old.mine || (!old.mod && NEWS_FIELDS.some((k) => k in old)));
    if (auto && old && (mine || old.mod === n.mod)) return id;
    const next = Object.assign({}, old, { src: n.src, mine: false, auto: old ? old.auto === true && auto : auto });
    for (const k of NEWS_FIELDS) next[k] = n[k];
    saved.seasons[id] = next;
    return id;
  }
  let touched = false; // 人が触ったあとは、自動でシーズンを切り替えない
  for (const ev of ['pointerdown', 'keydown']) $('app').addEventListener(ev, () => { touched = true; }, { once: true });
  const refresh = () => { applySeason(); fillEditor(); };
  // 開いたとき: 開催中と、これからのシーズンを入れる。無ければ一番新しい物。読みに行くのは1時間に1回まで
  async function latestNews() {
    if (Date.now() - saved.news < 36e5) return;
    try {
      const all = (await YurugariNews.recent(findChar, findSkin)).filter((n) => !saved.gone.includes(n.src));
      const live = all.filter((n) => n.to > Date.now()).sort((a, b) => a.from - b.from);
      const main = live[0] || all.slice().sort((a, b) => b.to - a.to)[0];
      const before = new Set(seasonIds()), ids = [...new Set([main, ...live])].filter(Boolean).map((n) => takeNews(n, true));
      saved.news = Date.now();
      storeSeasons();
      $('news-status').textContent = '';
      const move = main && ids[0] !== season.id && !touched && !reading && $('stop').hidden && (!saved.current || season.auto || (!before.has(ids[0]) && live.length));
      if (move) { selectSeason(ids[0]); showTab('season'); } else refresh();
    } catch (e) {
      console.warn(e);
      $('news-status').textContent = `${e.message}。シーズンは、下で自分で入れられます`;
    }
  }
  // 日程の欄に入れたURLの告知を読む。入れたら true
  async function newsByUrl(url) {
    const say = (t) => { $('news-status').textContent = t; };
    say('');
    try {
      const n = await YurugariNews.byUrl(url, findChar, findSkin);
      const had = seasonIds().find((x) => readSeason(x).src === n.src);
      if (had && readSeason(had).mine && !confirm('このシーズンは自分で直してあります。告知の内容に戻しますか?(出た敵の記録は残ります)')) return true;
      saved.gone = saved.gone.filter((x) => x !== n.src);
      selectSeason(takeNews(n, false));
      showTab('season');
      return true;
    } catch (e) {
      say(e.message);
      return false;
    }
  }

  // ---- 探す ----
  // 別々の出発点から同時に探し、良い物を採る。1本だけだと運で1位が27〜30体と揺れたため。
  // 同時に動かせないブラウザでは失敗を返し、呼んだ側が searchHere に切り替える
  let stopSearch = () => {};
  function searchMany(job, ways, show) {
    // ファイルを直接開いた画面では、裏の計算から他のファイルを読めない。部品の中身を文にして渡す
    const code = `${YK.parts.map((f) => `(${f})();`).join('\n')}
onmessage = (m) => {
  YK.PARAMS.ENEMY_STAGES.value = m.data.stages;
  const it = YK.searchDecks(m.data);
  let r = it.next();
  for (let t = Date.now(); !r.done; r = it.next()) if (Date.now() - t > 200) { t = Date.now(); postMessage({ p: r.value }); }
  postMessage({ res: r.value });
};`;
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const workers = [];
    const rate = Array(ways).fill(0);
    stopSearch = () => workers.forEach((w) => w.terminate());
    const one = (k) =>
      new Promise((ok, ng) => {
        const w = new Worker(url);
        workers.push(w);
        w.onerror = ng;
        w.onmessage = (m) => {
          if (m.data.res) ok(m.data.res);
          rate[k] = m.data.res ? 1 : m.data.p;
          show(rate.reduce((a, b) => a + b) / ways);
        };
        w.postMessage(Object.assign({}, job, { seed: k }));
      });
    return Promise.all(rate.map((_, k) => one(k)))
      .then((lists) => YK.mergeDecks(lists, job.topN))
      .finally(() => {
        workers.forEach((w) => w.terminate());
        URL.revokeObjectURL(url);
      });
  }

  // この画面の中で1本だけ探す。約0.05秒ずつ計算し、間に画面を動かす。
  // setTimeout だと、ページが裏に回ったときに60秒たっても終わらないことがあった(タイマーが絞られるためと推定)
  function searchHere(job, show, done, fail) {
    const relay = new MessageChannel();
    let it;
    let stopped = false;
    stopSearch = () => {
      stopped = true;
    };
    const step = () => {
      if (stopped) return;
      try {
        if (!it) it = YK.searchDecks(job);
        const until = Date.now() + 50;
        let r = it.next();
        while (!r.done && Date.now() < until) r = it.next();
        if (r.done) return done(r.value);
        show(r.value);
        relay.port2.postMessage(0);
      } catch (e) {
        fail(e);
      }
    };
    relay.port1.onmessage = step;
    step();
  }

  let turn = 0; // 何回目の探しか。やめた後に届いた結果を捨てるため
  const busy = (on) => {
    $('run').hidden = on;
    $('stop').hidden = !on;
  };
  function cancelRun() {
    if ($('stop').hidden) return;
    turn++;
    stopSearch();
    busy(false);
    $('run-status').textContent = '途中でやめました';
  }
  $('stop').addEventListener('click', cancelRun);
  $('run').addEventListener('click', () => {
    const my = ++turn;
    stopSearch = () => {};
    const pool = likely; // 探している間に敵を直しても、この回は始めたときの顔ぶれで通す
    const from = { season, guessed: guess.list.length };
    if (pool.length === 0) {
      $('results').replaceChildren(TP.empty('このシーズンの敵がまだ登録されていません。「動画を選ぶ」で足してください'));
      return;
    }
    busy(true);
    $('run-status').textContent = '探しています…';
    // 先に「探しています」を描かせてから重い計算に入る(画面を固めない)
    setTimeout(() => {
      if (my !== turn) return;
      const t0 = Date.now();
      const fail = (e) => {
        if (my !== turn) return;
        busy(false);
        $('run-status').textContent = '';
        renderResults([], e, null, pool, from);
      };
      const own = mode === 'owned' ? ownedMap() : null;
      // スキンだけが強化対象のとき: 強さは元のキャラと同じなので、そのスキンで出す前提で強化する。キャラ資産はスキンの有無を持たないので入れない
      const skins = own ? new Map() : new Map(from.season.skins.map((id) => [skinById.get(id).id, skinById.get(id)]));
      from.skins = skins;
      YK.PARAMS.BOOSTED_ALLIES.value = { ...YK.PARAMS.BOOSTED_ALLIES.value, ids: [...from.season.boosted, ...skins.keys()] };
      const allies = YK.boostAllies(own ? chars.map((c) => (own.has(c.id) ? withLimitBreak(c, own.get(c.id)) : c)) : chars);
      const job = {
        chars: allies,
        enemies: [],
        likely: pool,
        stages: YK.PARAMS.ENEMY_STAGES.value,
        allowSame: true,
        owned: own ? [...own.keys()] : null,
        costLimit: from.season.cost,
        attributeLimit: from.season.attr,
        effort,
        topN: 5,
      };
      const done = (res) => {
        if (my !== turn) return;
        busy(false);
        $('run-status').textContent = `${((Date.now() - t0) / 1000).toFixed(1)}秒`;
        renderResults(res, null, allies, pool, from);
      };
      const show = (p) => {
        if (my !== turn) return;
        $('run-status').textContent = `探しています… ${Math.floor(p * 100)}%`;
      };
      const ways = effort === 'quick' ? 1 : Math.min(4, (navigator.hardwareConcurrency || 1) - 1);
      if (ways >= 2) searchMany(job, ways, show).then(done, () => my === turn && searchHere(job, show, done, fail));
      else searchHere(job, show, done, fail);
    }, 30);
  });

  function renderResults(res, err, allies, pool, from) {
    const stat = new Map((allies || chars).map((c) => [c.id, c]));
    const box = $('results');
    box.textContent = '';
    if (err) {
      box.append(TP.empty('計算で問題が起きました: ' + (err && err.message ? err.message : String(err))));
      return;
    }
    if (res.length === 0) {
      const limit = YK.parseCostLimit(from.season.cost);
      let msg = '条件に合うデッキが組めませんでした。';
      if (mode === 'owned' && ownedMap().size < DECK_SIZE)
        msg = `キャラ資産が${ownedMap().size}体です。デッキは${DECK_SIZE}体なので、「キャラ資産」で${DECK_SIZE}体以上登録してください。`;
      else if (from.season.attr && YK.parseAttributeLimit(from.season.attr))
        msg = `属性縛り(${from.season.attr})${limit != null ? `とコスト上限${limit}` : ''}では${DECK_SIZE}体のデッキが組めません。どちらかをゆるめてください。`;
      else if (limit != null) msg = `コスト上限${limit}では${DECK_SIZE}体のデッキが組めません。上限を上げるか空にしてください。`;
      box.append(TP.empty(msg));
      return;
    }
    if (!from.season.complete && pool.length < FEW_ENEMIES) {
      const tip = from.guessed > 0 && !from.season.useGuess ? '「動画を選ぶ」の画面で「推測の敵も計算に入れる」を押すと、近い数字になりやすくなります。' : 'ゆる狩で見た敵を足してから、もう一度探してください。';
      box.append(TP.empty(`登録された敵が${pool.length}体だけなので、下の平均は当てになりません(シーズン46は101体でした)。${tip}`));
    }
    const rows = res.map((r, i) => {
      const deck = r.deck.map((id) => stat.get(id));
      const cost = deck.reduce((a, c) => a + c.cost, 0);
      const why = r.reasons.slice();
      const gap = Math.round((res[0].kills - r.kills) * 10) / 10;
      return {
        rank: i + 1,
        tiles: deck.map((c, k) => TP.tile(from.skins && from.skins.has(c.id) ? { ...c, ...from.skins.get(c.id), rare: c.rare } : c, { badge: k === 0 ? 'リーダー' : '', sub: `${c.boosted ? '強化 ' : ''}${from.skins && from.skins.has(c.id) ? 'スキン ' : ''}C${c.cost}` })),
        big: `${r.kills}`,
        unit: '体(平均)',
        value: r.kills,
        notes: [
          `多くは${r.killsLow}〜${r.killsHigh}体`,
          r.endlessKills != null ? `同じ敵が出続けたとき ${fmt(r.endlessKills)}体` : '',
          [i && gap ? `1位との差 −${gap}` : '', `コスト合計 ${cost}`].filter(Boolean).join('・'),
        ],
        moreLabel: '選んだ理由とHP・攻撃力',
        more: [
          TP.h('ol', null, deck.map((c) => TP.h('li', null, `${c.name}(${c.rare}) HP${fmt(c.maxHp)} 攻撃${fmt(c.maxPower)}`))),
          TP.h('ul', null, why.map((t) => TP.h('li', null, t))),
        ],
      };
    });
    box.append(TP.decks(rows));
    box.append(
      h('p', {
        class: 'yg-note',
        text:
          'この並び順のまま入れてください(攻撃の順番も計算に入っています)。自動スキル(使えるときすぐ使う)で、全問を1回目で正解する前提です。計算は、実際のゆる狩54周のターンごとのダメージと全部合うことを確かめてあります。' +
          `敵は毎回無作為に変わるので、${seasonLabel(from.season)}に出る敵${pool.length}体を決まりどおりの出方で何通りも並べて平均しています。`,
      }),
    );
  }

  CharaAssets.only($('owned'), () => mode === 'owned', (on) => setMode(on ? 'owned' : 'all'));
  $('results').replaceChildren(TP.empty(NO_RESULT));
  // 敵の一覧は、その手順を開いたときに作る(絵が多く、スマホで起動が重くなるため)
  showTab = TP.steps($('tabs'), 'yg-tab-', stepOf, (k) => {
    if (k === 'enemy') renderPool();
  });
  openEditor();
  showTab.next();
  latestNews();
}
