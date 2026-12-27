/* 開発者向けの2ページ(対戦AIのしくみ・素材ダウンロード)。設定の開発者モードがオンのときだけ開ける。page-loaders.js の openDevPage が初回に読む。素材の一覧は dev-sozai.js(docs/公開準備_20261226/sozai.py が作る) */
(() => {
'use strict';
const flow = L => `<ol class="dv-flow">${L.map(([t, s]) => `<li><b>${t}</b><span>${s}</span></li>`).join('')}</ol>`;
const card = (t, h) => `<section class="settings-card"><h2>${t}</h2>${h}</section>`;
const text = (...L) => `<div class="dv-text">${L.map(x => x[0] === '<' ? x : `<p>${x}</p>`).join('')}</div>`;
const table = (head, L) => `<div class="dv-table"><table><thead><tr>${head.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${L.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
/* 2つのAIの相互作用の図。L = [操作AI, 相性AI](名前・すること)、ito・kaeri = 渡す物 */
const loop = `<div class="dv-loop"><div class="dv-node"><b>操作AI</b><span>試合の中の手を決める</span></div><div class="dv-pass"><p class="dv-go"><b>試合の結果</b><span>どのデッキが勝つかのお手本</span></p><p class="dv-back"><b>強いデッキ</b><span>次に練習する相手</span></p></div><div class="dv-node"><b>相性AI</b><span>デッキの良さを見積もる</span></div></div>`;
const HITO = () => [
  card('対戦AIとは', flow([['実際の試合', '味方と敵が使ったデッキ'], ['対戦AI', '今の環境を読み取る'], ['次の試合で勝てるデッキ', '5体と、その順番']]) + text(
    '対戦AIは、実際の試合から、次の試合で勝てるデッキを予測するAIです。',
    'ふつうのAIは、問題と正解の組をたくさん見て学びます。ところが対戦には、「この試合の次は、このデッキなら勝てた」という正解がありません。記録に残るのは、実際に使ったデッキの結果だけです。使わなかったデッキがどうなったかは、だれにも分かりません。',
    'そこで、正解を自分で作ります。ゲームと同じルールの仮想対戦を用意し、いろいろなデッキを実際に戦わせて、勝てるデッキを調べます。')),
  card('2つのAIでできている', loop + text(
    '仮想対戦には、キャラを動かす人が必要です。その役が操作AIです。操作が下手だと、強いデッキも弱く見えてしまいます。だから、先に作るのは操作AIです。',
    '操作AIがいれば、どのデッキの強さも調べられます。ただし、デッキの組み合わせは多すぎて、全部は戦わせられません。そこで、操作AIどうしの試合をお手本にして、戦わせなくても良さを見積もれる相性AIを作ります。',
    '相性AIが強いデッキを見つけると、操作AIはもっと手ごわい相手と練習できます。操作AIがうまくなると、試合の結果が正確になり、相性AIのお手本も良くなります。このくり返しで両方を強くするのが、全体の設計です。')),
  card('操作AI', flow([['手の候補を作る', 'スキル・順番・狙う相手'], ['1ターン進めてみる', '候補ごとに'], ['進んだ後を比べる', '一番良い手を選ぶ']]) + text(
    'だれを狙うか、いつスキルを使うかを、チーム5人分まとめて決めます。スキルを使う人と狙う相手は、つながっているからです。',
    'キャラの名前ではなく、HPや属性、スキルの効果を見て決めます。そのため、新しいキャラもそのまま使えます。') +
    '<h3>強くする方法</h3>' + flow([['AIどうしで戦う', '試合から場面を選ぶ'], ['別の手も試す', '同じ場面から最後まで'], ['良かった手を学ぶ', '結果の差がお手本'], ['また戦う', '強くなったAIどうしで']]) + text(
    '同じ場面から手だけを変えて最後まで戦わせると、どの手が良かったかが分かります。それを学んだAIどうしでまた戦い、新しく出てきた場面でも学び直します。')),
  card('相性AI', flow([['10人のデッキ', '味方5人と敵5人'], ['組み合わせを見る', 'デッキの中・味方・敵'], ['見込みの点', '試合をせずに出す']]) + text(
    'キャラ1体ずつの強さではなく、組み合わせを見ます。同じキャラでも、一緒に組むキャラや、味方と敵のデッキで価値が変わるからです。') +
    '<h3>「世界」を作る理由</h3>' + text(
    '正解を自分で作るには、デッキを戦わせる場所が要ります。それが「世界」です。縛りとコスト上限を1つ決め、その中で戦うデッキを集めた、練習用の環境のことです。',
    '実際の試合だけでは、数が少なく、縛りとコスト上限も限られます。1つの環境だけで学ぶと、そのくせを覚えて、ほかの環境で外します。',
    'そこで、条件の違う世界をたくさん作って学ばせます。初めての環境でも、デッキの良さを見積もれるようにするためです。') +
    '<h3>更新する方法</h3>' + flow([['世界を作る', '縛りとコスト上限を変える'], ['強いデッキを残す', '戦わせて作り替える'], ['操作AIどうしの試合', '結果を集める'], ['学び直す', '操作AIが強くなったら']]) + text(
    '世界は、実際にいるキャラだけで作ります。実際の試合は学習に入れず、確かめるために取っておきます。混ぜると、見抜いたのか、覚えていただけなのかが分からなくなるからです。')),
  card('デッキを選ぶとき', flow([['実際の試合', '自分の席を空ける'], ['直接組むAI', '相手を見て5体を組む'], ['相性AI', '良さそうな物を選ぶ'], ['操作AI', '仮想対戦で戦わせる'], ['おすすめのデッキ', 'もう一度戦わせて決める']]) + text(
    '直接組むAIは、相性AIの点が高いデッキを組めるように練習したAIです。組んだデッキを速い相性AIが選び、正確な操作AIが確かめます。たくさんの中から一番を選ぶと、運が良かっただけのデッキも残ります。だから、選んだ後にもう一度戦わせます。')),
  card('うまくいかない作り方', table(['作り方', 'うまくいかない理由'], [
    ['人気のデッキを正解にする', '人気があることと、勝てることは別'],
    ['過去の試合から、次に勝つデッキを直接当てる', '正解がなく、残った結果も運に大きく左右される'],
    ['何ターンも先まで読む', '相手の控えが見えない。想像で補うと、読むほど外れる'],
    ['盤面の良し悪しだけで手を選ぶ', '見たことのない盤面を、良く見すぎる'],
    ['1つの環境だけで練習する', 'その環境のくせを覚え、ほかで負ける'],
    ['相性AIの形だけを変える', '1試合の運が大きく、形を変えても見分ける力が伸びない']])),
].join('');
let aiDoc = null;
async function ai() {
  const box = document.getElementById('aiMount');
  box.innerHTML = `<div class="char-mode-tabs dv-tabs"><button type="button" class="active" aria-pressed="true">人間向け</button><button type="button" aria-pressed="false">AI向け</button></div><div>${HITO()}</div><div hidden><div class="dv-bar"><button type="button" class="reset-btn">.md を保存</button><button type="button" class="primary">全文をコピー</button></div><pre class="dv-doc" tabindex="0"></pre></div>`;
  const tabs = [...box.firstChild.children], [, hito, bun] = box.children, pre = bun.querySelector('pre'), [keep, copy] = bun.querySelectorAll('button');
  const load = async () => { if (aiDoc) return; pre.textContent = '読み込み中'; const r = await fetch('dev/taisen-ai.md.txt?v=20261227-gen1').catch(() => null); if (!r || !r.ok) { pre.textContent = '読み込めませんでした'; return; } pre.textContent = aiDoc = await r.text(); };
  tabs.forEach((b, i) => b.onclick = () => { tabs.forEach((x, j) => { x.classList.toggle('active', i === j); x.setAttribute('aria-pressed', i === j); }); hito.hidden = i === 1; bun.hidden = i === 0; if (i) load(); });
  keep.onclick = async () => { await load(); if (aiDoc) save(new Blob([aiDoc], { type: 'text/markdown' }), '対戦AIの仕組みと作り方.md'); };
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
/* 中身は並べず、組ごとに保存のボタンを1つだけ出す(12-26 本人)。file=1つのファイル、sets=ZIP。dir は ZIP の中のフォルダの名前 */
const filesOf = async s => (s.data ? await data() : s.ids ? s.ids.map(i => ({ name: i + '.webp', url: `${s.from}${i}.webp` })) : s.files).map(f => ({ name: (s.dir ? s.dir + '/' : '') + f.name, url: f.url }));
const read = async f => { const r = await fetch(f.url); if (!r.ok) throw new Error(f.name + ' ' + r.status); return [f.name, new Uint8Array(await r.arrayBuffer())]; };
function sozai() {
  const h = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
  document.getElementById('sozaiMount').replaceChildren(...window.SOZAI.map(g => {
    const label = g.file ? '.md を保存' : 'ZIP を保存', b = h('button', { type: 'button', className: 'reset-btn', textContent: label });
    b.setAttribute('aria-label', g.name + ' ' + label);
    b.onclick = async () => {
      b.disabled = true;
      try {
        if (g.file) save(new Blob([(await read(g.file))[1]], { type: 'text/markdown' }), g.file.name);
        else {
          const F = (await Promise.all(g.sets.map(filesOf))).flat(), L = [];
          for (let i = 0; i < F.length; i += 24) { L.push(...await Promise.all(F.slice(i, i + 24).map(read))); b.textContent = `${L.length} / ${F.length}`; }
          save(zip(L), g.name + '.zip');
        }
        b.textContent = label;
      } catch (e) { console.error(e); b.textContent = '保存できませんでした'; } finally { b.disabled = false; }
    };
    return h('section', { className: 'dv-save' }, h('h2', { textContent: g.name }), b);
  }));
}
window.DevPages = { ai, sozai };
})();
