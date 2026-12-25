/* 開発者向けの2ページ(対戦AIのしくみ・素材ダウンロード)。設定の開発者モードがオンのときだけ開ける。page-loaders.js の openDevPage が初回に読む。素材の一覧は dev-sozai.js(docs/公開準備_20261226/sozai.py が作る) */
(() => {
'use strict';
const flow = L => `<ol class="dv-flow">${L.map(([t, s]) => `<li><b>${t}</b><span>${s}</span></li>`).join('')}</ol>`;
const bars = L => `<dl class="dv-bars">${L.map(([t, v, n]) => `<div><dt>${t}</dt><dd><i style="--v:${v}"></i><b>${n}</b></dd></div>`).join('')}</dl>`;
const card = (t, h) => `<section class="settings-card"><h2>${t}</h2>${h}</section>`;
const text = (...L) => `<div class="dv-text">${L.map(x => x[0] === '<' ? x : `<p>${x}</p>`).join('')}</div>`;
const table = (head, L) => `<div class="dv-table"><table><thead><tr>${head.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${L.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const HITO = () => [
  card('2つのAI', `<div class="dv-two"><div><b>操作AI</b><span>試合の中で、だれを狙うか、いつスキルを使うかを決める</span></div><div><b>相性AI</b><span>試合をせずに、デッキの良さを見積もる</span></div></div>` + text(
    '目的は、その日の対戦で点が高くなるデッキを、なるべく早く見つけることです。デッキの強さは、操作AIどうしを戦わせた点の平均で決めます。',
    '点は、完勝が2、勝ちが1、引き分けが0、負けが−1、完敗が−2です。勝ち負けだけで数えるより、勝ち方の差まで分かります。',
    'AIを2つに分けたのは、速さのためです。1回の対戦は5対5で、1人が5体を持つので、登場するキャラは50体になります。候補のデッキを全部戦わせると時間が足りません。そこで、相性AIが大まかに選び、操作AIが実際に戦わせて確かめます。',
    'よく使われているデッキを正解にはしていません。人気のデッキと、その日に勝てるデッキは同じとは限らないからです。')),
  card('土台: 対戦の計算', flow([['スキル', '短縮だけは先に効く'], ['効果をかける', '属性変化、遅延、回復、強化、守り'], ['攻撃', '順番に1人ずつ'], ['蘇生', '倒れた味方を戻す'], ['交代', '次のキャラか幽霊']]) + text(
    'AIの前に、ゲームと同じルールで1ターンずつ計算する部品を作りました。ダメージは、攻撃力、属性、問題レベル、回答、強化、守り、乱数を掛けて出します。',
    'ここがずれると、その上のAIは全部ずれます。そのため、画面用と高速計算用の2つを作り、同じ乱数で同じ結果になるかを比べています。',
    '乱数の散らばり方など、まだ確かめられていない所もあります。今は0.9〜1.1が同じ割合で出ると仮定しています。')),
  card('操作AI: 1回の手の決め方', flow([['盤面を見る', 'HP・属性・スキルのターン'], ['手の候補を作る', '平均およそ22通り'], ['1ターン進める', '乱数を変えて3通り'], ['点を付ける', '273個の数字から'], ['一番良い手', '差が小さければ変えない']]) + text(
    'まず、下地の版が手を1つ決めます。次に、スキルを使う人、順番、回答、狙いを変えた計画を約22通り作ります。1人ずつでなくチーム5人分をまとめて変えるのは、スキルを使う人と狙う相手がつながっているからです。',
    '計画ごとに1ターンだけ進め、進んだ後の盤面を273個の数字にします。残りの人数、HPの割合、使えるスキル、火力などです。その数字から、今の手よりどれだけ点が上がるかを当てます。',
    'キャラの名前は使いません。性能の数字だけで決めるので、新しいキャラが増えてもそのまま動きます。相手の控えも見ません。実際の対戦で見えないからです。') +
    '<h3>学び方</h3>' + text('AIどうしの試合から場面を選び、候補の計画をそれぞれ最後まで8回ずつ打ち直します。その平均の点が、学ぶための正解です。強くなったAIどうしの試合でまた学び直し、これを3周しました。使った試合は36,000です。') +
    '<h3>前の版からの伸び(1試合あたりの点)</h3>' + bars([['チームの計画を学んだ最初の版', .52, '+0.096'], ['3周学んだ今の版', 1, '+0.183']]) +
    '<h3>うまくいかなかった試し</h3>' + table(['試したこと', '点の差', '分かったこと'], [
      ['2ターン先まで読む', '−0.031', '見えない控えを考えずに読むと、かえって外す'],
      ['控えを仮のキャラにして最後まで読む', '−0.051', '仮のキャラが実際と違い、読みがずれる'],
      ['盤面の良さだけを見て選ぶ', '−0.13〜−0.16', '学んだことのない盤面を良く見すぎる'],
      ['狙いだけを1つの環境で学ぶ', '−0.079', '学んだ環境では +0.071。ほかでは負けた']]) +
    text('相手の控えを知っていれば +0.130 になります。先読みが弱いのでなく、見えない情報の分だけ外していました。そこで、長く読むのをやめ、1ターンだけ進めて学んだ点で比べる形にしました。')),
  card('操作AIを速くする', text(
    '強い版は、最初は1秒に0.86試合しか進みませんでした。時間を測ると、約9割が候補の計画を作る所でした。',
    'まず、手を1つも変えずに速くしました。同じ計算を何度もしないように、攻撃する人と相手のダメージを先に表にし、一度出した答えを使い回します。のべ2,400試合で全部の手が元と同じになることを確かめました。',
    '次に、候補を作る時だけ探す範囲を狭くしました。選ぶ所は変えていません。見せていないデッキで6,000組戦わせ、点の差は −0.015 でした。先に決めた線(−0.020)の中なので、この版を使っています。') +
    '<h3>1秒に進む試合(サーバー、1スレッド)</h3>' + bars([['前', .035, '0.86'], ['手は同じまま', .53, '13.3'], ['今', 1, '25.0']]) +
    '<h3>強い版との点の差(1試合あたり)</h3>' + bars([['今の版(6,000組)', .07, '−0.015'], ['軽い版(3,000組)', 1, '−0.224']]) +
    '<h3>うまくいかなかった試し</h3>' + table(['試したこと', '失う得'], [['粗い点で候補を先に絞る', '7〜30%'], ['候補を種類ごとになくす', '2〜14%']])),
  card('相性AI: 点の出し方', flow([['キャラを数字にする', 'コスト・属性・HP・攻撃・スキル'], ['組み合わせを見る', 'デッキの中・味方・敵'], ['足し合わせる', 'チームの見込みの点']]) + text(
    '1体を13個の数字にし、50体をまとめて読みます。どのキャラとどのキャラが組になると強いかを、同じデッキ、味方、敵に分けて見ます。大きさは約182万個の重みです。',
    'チームAとBを入れ替えると、点の符号だけが変わる作りです。どちらの側にいるかで点が変わる間違いは起きません。',
    '学習には、実装済みの1,429体で作った280の世界、336,000試合を使いました。縛りとコスト上限を変えながら、強いデッキが残るように作っています。実際の対戦のデッキは学習に入れず、確かめだけに使います。混ぜると、本当に見抜いたのか覚えただけなのか分からなくなるからです。') +
    '<h3>今の成績(見せていない14の世界)</h3>' + table(['見る所', '値'], [['見積もった点と実際の点の相関', '0.717'], ['勝ち負けの正解率', '81.3%'], ['1体だけ替えた時、どちらが良いか', '57.9%']]) +
    text('弱い所は最後の1つです。ほとんど同じデッキの差は小さく、1試合の運の方が大きくなります。正解の側もぶれるので、上限は約68%です。今は、1体だけ違うデッキを同じ相手と同じ乱数で比べる、新しいデータを作っています。') +
    '<h3>うまくいかなかった試し</h3>' + table(['試したこと', '結果'], [
      ['点の当て方を2通りに変える', '1体替えは57.1%から最大58.3%。ほかの成績が下がり、線に届かず'],
      ['重みを8ビットにして軽くする', 'ずれが最大0.27。上位の差(約0.05)より大きい'],
      ['候補のデッキをさらに増やす', '−0.004で、伸びなし'],
      ['過去の点から次の10試合を当てる', 'うまくいっても +0.041 が上限']])),
  card('デッキを選ぶ流れ', flow([['相性AI', '候補をたくさん出す'], ['操作AI(軽い版)', '戦わせて絞る'], ['1〜2体を替える', '良い候補から作る'], ['操作AI(強い版)', '戦わせて比べる'], ['もう一度戦わせる', '+0.1以上だけ出す']]) + text(
    '相手と味方は、読み取った新しい60試合です。自分の席だけを空け、候補のデッキを入れて戦わせます。',
    '環境は毎日変わるので、新しい4、8、12、16試合と全試合に分けて選びます。新しい試合だけを見ると変化に早く気づけますが、運にも左右されます。どちらが良いかは日によって違うため、分けて出しています。',
    '最後にもう一度、別の乱数で戦わせます。たくさんの中から一番を選ぶと、たまたま良かった物が残るからです。画面の点は、この測り直しの点だけです。')),
  card('練習場の相手の作り方', flow([['300個作る', '図鑑の性能だけから'], ['戦わせる', '軽い版の操作AI'], ['強さを学ぶ', '性能・キャラ・デッキ'], ['作り替える', '強い20個を残す']]) + text(
    '練習場では、先に計算したデッキも、実際の対戦の記録も使いません。その場で作り、戦わせ、強い物を残して繰り返します。新しいキャラも、図鑑に入ればすぐ候補になります。',
    '同じ作り方をデッキ選びの候補にも足してみましたが、確かめの点が0.233から0.017に下がったので入れていません。')),
  card('強さの確かめ方', flow([['合格の線を決める', '戦わせる前に'], ['見せていないデッキ', '席を入れ替えて両方で'], ['1試合の点の差', '平均と誤差で見る']]) + text(
    '線を先に決めるのは、結果を見てから都合よく決めないためです。判定は1回だけで、やり直しません。',
    '相手は4種類あります。実際のデッキ、強いデッキを集めた環境、架空のキャラ、無作為のデッキです。1つだけで強くなった版は、ほかで弱くなっていることが多いので採りません。')),
  card('開発中', '<ul class="dv-list"><li>相性AIの学習データの作り直し(約181万試合)</li><li>新キャラの評価</li><li>まだ無い環境(使われるデッキ)の予想</li></ul>')
].join('');
let aiDoc = null;
async function ai() {
  const box = document.getElementById('aiMount');
  box.innerHTML = `<div class="char-mode-tabs dv-tabs"><button type="button" class="active" aria-pressed="true">人間向け</button><button type="button" aria-pressed="false">AI向け</button></div><div>${HITO()}</div><div hidden><div class="dv-bar"><button type="button" class="reset-btn">.md を保存</button><button type="button" class="primary">全文をコピー</button></div><pre class="dv-doc" tabindex="0"></pre></div>`;
  const tabs = [...box.firstChild.children], [, hito, bun] = box.children, pre = bun.querySelector('pre'), [keep, copy] = bun.querySelectorAll('button');
  const load = async () => { if (aiDoc) return; pre.textContent = '読み込み中'; const r = await fetch('dev/taisen-ai.md.txt?v=20261226-dv4').catch(() => null); if (!r || !r.ok) { pre.textContent = '読み込めませんでした'; return; } pre.textContent = aiDoc = await r.text(); };
  tabs.forEach((b, i) => b.onclick = () => { tabs.forEach((x, j) => { x.classList.toggle('active', i === j); x.setAttribute('aria-pressed', i === j); }); hito.hidden = i === 1; bun.hidden = i === 0; if (i) load(); });
  keep.onclick = async () => { await load(); if (aiDoc) save(new Blob([aiDoc], { type: 'text/markdown' }), '対戦AI_引き継ぎ.md'); };
  copy.onclick = async () => { await load(); if (!aiDoc) return; try { await navigator.clipboard.writeText(aiDoc); copy.textContent = 'コピーしました'; } catch { getSelection().selectAllChildren(pre); copy.textContent = document.execCommand('copy') ? 'コピーしました' : 'コピーできませんでした'; } setTimeout(() => { copy.textContent = '全文をコピー'; }, 2000); };
}

/* ---------- 素材ダウンロード ---------- */
const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
/* 縮めずにまとめるだけの zip(絵はもう縮んでいる)。L = [[名前, Uint8Array]…] */
function zip(L) {
  const out = [], dir = []; let at = 0; const enc = new TextEncoder();
  for (const [name, b] of L) {
    let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); c = ~c >>> 0;
    const n = enc.encode(name), h = v => { const x = new DataView(new ArrayBuffer(26)); x.setUint16(0, 20, true); x.setUint16(2, 0x800, true); x.setUint16(8, 0x21, true); x.setUint32(10, c, true); x.setUint32(14, b.length, true); x.setUint32(18, b.length, true); x.setUint16(22, n.length, true); return new Uint8Array(x.buffer); };
    const e = new DataView(new ArrayBuffer(14)); e.setUint32(10, at, true);
    out.push(Uint8Array.of(80, 75, 3, 4), h(), n, b); dir.push(Uint8Array.of(80, 75, 1, 2, 20, 0), h(), new Uint8Array(e.buffer), n); at += 30 + n.length + b.length;
  }
  const size = dir.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, L.length, true); e.setUint16(10, L.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Blob([...out, ...dir, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
/* メニューの印は、ページの中の絵をそのままファイルの形にする */
const marks = () => [...document.querySelectorAll('#sidebar button')].filter(b => b.querySelector('svg')).map(b => { const s = b.querySelector('svg').cloneNode(true); s.removeAttribute('class'); s.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); s.setAttribute('width', 96); s.setAttribute('height', 96); s.style.color = getComputedStyle(document.documentElement).getPropertyValue('--ui-heading').trim(); return { name: b.textContent.trim() + '.svg', url: 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(s)) }; });
const text8 = (name, s, type) => { const b = new Blob([s], { type }); return { name, url: URL.createObjectURL(b), size: b.size }; };
/* キャラのデータ: 図鑑に出している物だけを、JSON と CSV にする(絵の場所は入れない) */
async function data() {
  const r = await fetch('zukan_beta.json'); if (!r.ok) throw new Error('図鑑を読めません(' + r.status + ')');
  const C = (await r.json()).characters, q = v => { v = v == null ? '' : String(v); return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }, csv = (h, L) => '\ufeff' + [h, ...L].map(x => x.map(q).join(',')).join('\r\n') + '\r\n';
  const D = C.filter(c => c.details), kind = c => [c.largeCategory, c.middleCategory, c.smallCategory, c.heading];
  return [
    text8('キャラ_全部.json', JSON.stringify(C.map(({ imageUrl, ...c }) => c), null, 1), 'application/json'),
    text8('キャラ_性能.csv', csv(['ID', '名前', '属性', 'コスト', 'HP', '攻撃', '最大凸', '完凸HP', '完凸攻撃', 'レア', 'スキルターン', 'スキル'], D.map(({ id, name, details: d }) => [id, d.name ?? name, d.attribute, d.cost, d.hp, d.power, d.limitBreak, d.limitHp, d.limitPower, d.rare, d.skillTurn, d.skill])), 'text/csv'),
    text8('キャラ_スキルの効果.csv', csv(['ID', '名前', '効果', '効果量(1=100%)', '続くターン', '効く味方', '効く相手', '本文'], D.flatMap(({ id, name, details: d }) => (d.skillEffects || []).map(e => [id, d.name ?? name, e.effect, e.value, e.duration, e.applier, e.target, e.sourceText]))), 'text/csv'),
    text8('キャラ_分類.csv', csv(['ID', '名前', '大分類', '中分類', '小分類', '見出し'], C.map(c => [c.id, c.name, ...kind(c)])), 'text/csv')];
}
/* 配色: 配色.css の色を1つずつ絵にする */
async function colors() {
  const s = await (await fetch('dev/haishoku.css')).text();
  return [...s.matchAll(/(--ui-[\w-]+):(#[0-9a-f]{3,8})/gi)].map(([, n, c]) => ({ name: `${n.slice(5)}_${c.slice(1)}.svg`, url: 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="${c}"/></svg>`) }));
}
const filesOf = async g => g.marks ? marks() : g.data ? data() : g.colors ? colors() : g.ids ? g.ids.map(i => ({ name: i + '.webp', url: `${g.dir}${i}.webp` })) : g.files.map(f => typeof f === 'string' ? { name: f.split('/').pop(), url: f } : f);
const MB = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const MORE = 120;
function sozai() {
  const box = document.getElementById('sozaiMount'), G = window.SOZAI; let turn = 0;
  const h = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
  const tabs = h('div', { className: 'char-mode-tabs dv-tabs' }, ...G.map((g, i) => h('button', { type: 'button', textContent: g.name, onclick: () => draw(i) }))), body = h('div');
  const tile = f => h('a', { href: f.url, download: f.name, title: f.name + ' を保存' }, f.size ? h('i', { textContent: f.name.split('.').pop() }) : h('img', { src: f.url, alt: '', loading: 'lazy' }), h('span', { textContent: f.name }), ...(f.size ? [h('small', { textContent: MB(f.size) })] : []));
  function part(s, F) {
    const label = `まとめて保存(${F.length}件)`, all = h('button', { type: 'button', className: 'reset-btn', textContent: label });
    all.onclick = async () => {
      all.disabled = true;
      try { const L = []; for (let i = 0; i < F.length; i += 24) { L.push(...await Promise.all(F.slice(i, i + 24).map(async f => { const r = await fetch(f.url); if (!r.ok) throw new Error(f.name + ' ' + r.status); return [f.name, new Uint8Array(await r.arrayBuffer())]; }))); all.textContent = `${Math.min(F.length, i + 24)} / ${F.length}`; } save(zip(L), s.name + '.zip'); all.textContent = label; }
      catch (e) { console.error(e); all.textContent = '保存できませんでした'; } finally { all.disabled = false; }
    };
    const grid = h('div', { className: 'dv-grid' }), more = h('button', { type: 'button', className: 'reset-btn dv-more', textContent: 'もっと見る' }); let n = 0;
    more.onclick = () => { grid.append(...F.slice(n, n + MORE).map(tile)); n += MORE; more.hidden = n >= F.length; }; more.onclick();
    return h('section', { className: 'dv-part' }, h('div', { className: 'dv-part-head' }, h('h2', { textContent: s.name }), all), grid, more);
  }
  async function draw(i) {
    const my = ++turn; [...tabs.children].forEach((b, j) => { b.classList.toggle('active', i === j); b.setAttribute('aria-pressed', i === j); });
    const L = await Promise.all(G[i].sets.map(async s => { try { return part(s, await filesOf(s)); } catch (e) { console.error(e); return h('p', { textContent: s.name + ': 読み込めませんでした' }); } }));
    if (my === turn) body.replaceChildren(...L);
  }
  box.replaceChildren(tabs, body); draw(0);
}
window.DevPages = { ai, sozai };
})();
