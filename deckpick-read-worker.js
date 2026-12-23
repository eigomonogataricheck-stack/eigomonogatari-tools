/* デッキ選び: 動画・スクショのコマからキャラを読む係(この端末の中だけで動く)。照合の中身は deckpick-read.js。
 * init {wasm:[URL], meta:URL, icons: 全キャラの絵のRGB(Uint8Array)} / scan {img, full} 盤面の場所だけ探す / open 動画の読み始め
 * frame {img, t} 動画の1コマ / result 動画の結果 / still {imgs} スクショをまとめて読む。答えはすべて {id, …}(失敗は {id, err}) */
'use strict';
importScripts('deckpick-read.js' + self.location.search);
let rd = null, tr = null, fo = null, seed = null;
async function load(urls) {
  for (let i = 0; i < urls.length; i++) try {
    const r = await fetch(urls[i]); if (!r.ok) throw new Error('読み取りの部品を読めません(' + r.status + ')');
    return (await WebAssembly.instantiate(await r.arrayBuffer(), {})).instance.exports;
  } catch (e) { if (i === urls.length - 1) throw e }
}
// 見た目が同じで、番号の違うキャラ(絵だけでは決められない)
const twins = i => { const id = rd.idOf(i), out = new Set(); for (let k = 0; k < rd.N; k++) if (rd.group[k] === rd.group[i] && !rd.special(k) && rd.idOf(k) !== id) out.add(rd.idOf(k)); return [...out] };
const pack = slots => slots.map(s => s.map(e => { const same = twins(e.idx); return { id: e.id, t0: e.t0, sec: e.sec, n: e.n, score: e.score, margin: e.margin, others: e.others, same, sure: !same.length && e.score >= .7 && e.margin >= .1 } }));
const act = {
  async init(m) { const [ex, meta] = await Promise.all([load(m.wasm), fetch(m.meta).then(r => { if (!r.ok) throw new Error('絵の一覧を読めません(' + r.status + ')'); return r.json() })]); rd = DeckpickRead.createReader(ex, m.icons, meta); return { n: rd.N } },
  scan(m) { const r = rd.findBoard(m.img, { quick: !m.full }); if (r) seed = { size: m.img.w + 'x' + m.img.h, boards: [r.board] }; return { found: !!r, board: r && r.board } },
  open() { tr = DeckpickRead.createTracker(rd); fo = DeckpickRead.createFollower(rd, tr, seed); return {} },
  frame(m) { const r = fo.add(m.img, m.t); return { ok: !!r, board: r && r.board, seen: tr.slots.map(s => s.events.length) } },
  result() { const r = { slots: pack(tr.result()), stat: fo.stat }; tr = fo = null; return r },
  still(m) {   // 1枚ごとに読み、枠ごとに撮った順で並べる
    const t = DeckpickRead.createTracker(rd, { confirm: 1, minSec: 0 }), miss = [], weak = Array.from({ length: 10 }, () => []);
    m.imgs.forEach((img, k) => { const r = rd.findBoard(img); if (!r) { miss.push(k); return } t.add(r.read, k); r.read.cells.forEach((c, i) => { if (c.idx < 0 && c.score >= .3 && c.cands.length && !rd.special(c.best)) weak[i].push([...new Set(c.cands.filter(([n]) => !rd.special(n)).map(([n]) => rd.idOf(n)))].slice(0, 5)) }) });
    const slots = pack(t.result()); weak.forEach((w, i) => { for (const others of w) if (!slots[i].some(e => others.includes(e.id))) { slots[i].push({ id: others[0], others: others.slice(1), same: [], sure: false, score: 0, margin: 0 }); break } });
    return { slots, miss };
  }
};
let q = Promise.resolve();
onmessage = e => { const m = e.data; q = q.then(async () => { try { postMessage({ id: m.id, ...(await act[m.cmd](m)) }) } catch (err) { postMessage({ id: m.id, err: String(err && err.message || err) }) } }) };
