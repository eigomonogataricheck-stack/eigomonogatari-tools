/* 開発者向けの2ページ(対戦AIのしくみ・素材ダウンロード)。設定の開発者モードがオンのときだけ開ける。page-loaders.js の openDevPage が初回に読む。素材の一覧は dev-sozai.js(docs/公開準備_20261226/sozai.py が作る) */
(() => {
'use strict';
const flow = L => `<ol class="dv-flow">${L.map(([t, s]) => `<li><b>${t}</b><span>${s}</span></li>`).join('')}</ol>`;
const bars = L => `<dl class="dv-bars">${L.map(([t, v, n]) => `<div><dt>${t}</dt><dd><i style="--v:${v}"></i><b>${n}</b></dd></div>`).join('')}</dl>`;
const card = (t, h) => `<section class="settings-card"><h2>${t}</h2>${h}</section>`;
function ai() {
  document.getElementById('aiMount').innerHTML = [
    card('2つのAI', `<div class="dv-two"><div><b>操作AI</b><span>試合の中で、だれを狙うか、いつスキルを使うかを決める</span></div><div><b>相性AI</b><span>試合をせずに、デッキの良さを見積もる</span></div></div>`),
    card('操作AI: 1回の手の決め方', flow([['盤面を見る', 'HP・属性・スキルのターン'], ['手の候補を作る', '平均およそ22通り'], ['少し先まで進める', '候補ごとに試す'], ['点を付ける', '学習したモデル'], ['一番良い手', 'その手で動く']])),
    card('相性AI: 点の出し方', flow([['キャラを数字にする', 'コスト・属性・HP・攻撃・スキル'], ['組み合わせを見る', 'デッキの中・味方・敵'], ['足し合わせる', 'デッキ1つの見込みの点']]) + '<p>仮想対戦の結果から学ぶ</p>'),
    card('デッキを選ぶ流れ', flow([['相性AI', '候補をたくさん出す'], ['操作AI(軽い版)', '戦わせて絞る'], ['1〜2体を替える', '良い候補から作る'], ['操作AI(強い版)', '戦わせて比べる'], ['もう一度戦わせる', '+0.1以上だけ出す']])),
    card('強さの確かめ方', flow([['合格の線を決める', '戦わせる前に'], ['見せていないデッキ', '席を入れ替えて両方で'], ['1試合の点の差', '平均と誤差で見る']]) + '<h3>強い版との点の差(1試合あたり)</h3>' + bars([['強い版を速くした物(6,000試合)', .07, '−0.015'], ['軽い版(3,000試合)', 1, '−0.224']]) + '<h3>1秒に進む試合(強い版・同じ手のまま)</h3>' + bars([['前', .066, '0.86'], ['今', 1, '13.1']])),
    card('開発中', '<ul class="dv-list"><li>新キャラの評価</li><li>相性AIの学習データの作り直し</li><li>まだ無い環境(使われるデッキ)の予想</li></ul>')
  ].join('');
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
const filesOf = g => g.marks ? marks() : (g.ids ? g.ids.map(i => `${g.dir}${i}.webp`) : g.files).map(u => ({ name: u.split('/').pop(), url: u }));
const MORE = 120;
function sozai() {
  const box = document.getElementById('sozaiMount'), G = window.SOZAI; let now = 0, n = MORE, busy = false;
  const h = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
  function draw() {
    const g = G[now], F = filesOf(g), kinds = [...new Set(G.map(x => x.own))];
    const tabs = kinds.map(own => h('div', { className: 'dv-kind' }, h('h2', { textContent: own ? '自作の素材' : 'ゲームの画像' }), h('div', { className: 'dv-chips' }, ...G.map((x, i) => x.own === own ? h('button', { type: 'button', className: 'reset-btn', textContent: x.name, ariaPressed: String(i === now), onclick: () => { if (busy) return; now = i; n = MORE; draw(); } }) : ''))));
    const all = h('button', { type: 'button', className: 'primary', textContent: `まとめて保存(${F.length}件)` });
    all.onclick = async () => {
      if (busy) return; busy = true; all.disabled = true;
      try { const L = []; for (let i = 0; i < F.length; i += 24) { L.push(...(await Promise.all(F.slice(i, i + 24).map(async f => { const r = await fetch(f.url); return r.ok ? [f.name, new Uint8Array(await r.arrayBuffer())] : null; }))).filter(Boolean)); all.textContent = `${Math.min(F.length, i + 24)} / ${F.length}`; } if (!L.length) throw new Error('0件'); save(zip(L), g.name + '.zip'); all.textContent = `まとめて保存(${F.length}件)`; }
      catch (e) { console.error(e); all.textContent = '保存できませんでした'; } finally { busy = false; all.disabled = false; }
    };
    const grid = h('div', { className: 'dv-grid' }, ...F.slice(0, n).map(f => h('a', { href: f.url, download: f.name, title: f.name + ' を保存' }, h('img', { src: f.url, alt: '', loading: 'lazy' }), h('span', { textContent: f.name }))));
    box.replaceChildren(...tabs, h('div', { className: 'dv-bar' }, all), grid, ...(F.length > n ? [h('button', { type: 'button', className: 'reset-btn dv-more', textContent: 'もっと見る', onclick: () => { n += MORE * 2; draw(); } })] : []));
  }
  draw();
}
window.DevPages = { ai, sozai };
})();
