// デッキ選び: 対戦画面の1コマから、上下5枠ずつのキャラを見分ける(端末の中だけで動く)。
// 画面の大きさ・比率は決め打ちしない。「同じ幅のカードが5枚並んだ段」が上下に2つある所を、
// 大きさ・横と上下の位置・段の間を変えながら探し、見つかった場所を基準に読む。
// 照合の考え方は判定ツール(eigomon_detector v7)と同じ。重い所は wasm/deckpick.wasm(元は 03_仮想対戦/本体/tools/rdeck_wasm)。
// Worker と Node の両方から使う。
(function (root) {
  'use strict';
  const R = 48, PAD = 2, BIG = R + PAD * 2;
  const MIN_SCORE = .45, MIN_MARGIN = .04, SURE_SCORE = .8, SURE_MARGIN = .15;
  // 本物の録画(縦長 約19.5:9)で測った形。探す順番と、2段の組み合わせの目安に使うだけ
  const CELL_TOP = .1337, CELL_BOTTOM = .1665, ROW_RATIO = CELL_BOTTOM / CELL_TOP, GAP = .2726 / CELL_TOP;
  // 段の組み合わせ。問題が出ている間(上の段が小さい)と、答え合わせの後(上下同じ大きさで間が広い)の2通り
  const SHAPES = [[ROW_RATIO, GAP], [1, 3.8]];

  // ex: deckpick.wasm の exports / icons: 全キャラの48角のRGBを続けて並べた Uint8Array / meta: deckpick-icons.json / fresh: 後ろに足した絵の数(見分けのつかない組をここで作る)
  function createReader(ex, icons, meta, fresh = 0) {
    // 7桁の番号は同じキャラの別の絵。先頭の1桁と末尾の2桁を除くと図鑑の番号になる(例 2074401 → 744)
    const ids = meta.ids.map(v => v > 9999 ? +String(v).slice(1, -2) : v), N = ids.length, special = i => ids[i] === 0;
    // 見分けのつかない絵の組(meta.group)に、同じキャラの別の絵も合わせる
    const top = meta.group.slice(), root = g => { while (top[g] !== g) g = top[g]; return g }, first = new Map();
    meta.group.forEach(g => { top[g] = g });
    ids.forEach((v, i) => { if (!v) return; const g = root(meta.group[i]); if (first.has(v)) top[g] = root(first.get(v)); else first.set(v, g) });
    let group = meta.group.map(root);
    const u8 = (p, n) => new Uint8Array(ex.memory.buffer, p, n), f32 = (p, n) => new Float32Array(ex.memory.buffer, p, n);
    { const p = ex.alloc(icons.length); u8(p, icons.length).set(icons); ex.read_init(N, p); ex.release(p, icons.length) }
    const pBig = ex.alloc(BIG * BIG * 12), pOut = ex.alloc(256);
    // 絵を計算部品のメモリに置く。img = {w,h,data(RGBA)} → {w,h,p}
    let pool = [];
    function put(img) { if (img.p) return img; const n = img.w * img.h * 4; let e = pool.find(x => x.n === n && !x.busy); if (!e) { pool = pool.filter(x => { if (!x.busy && pool.length > 3) { ex.release(x.p, x.n); return false } return true }); e = { n, p: ex.alloc(n) }; pool.push(e) } e.busy = true; u8(e.p, n).set(img.data.length > n ? img.data.subarray(0, n) : img.data); return { w: img.w, h: img.h, p: e.p, free() { e.busy = false } } }
    function resize(img, x, y, w, h, ow, oh, p) { ex.resize(img.p, img.w, img.h, x, y, w, h, ow, oh, p) }
    // 1枠を読む。now = 今入っていると分かっている絵(同じならすぐ終わる)
    function readCell(img, x, y, c, now = -1) {
      const p = PAD * c / R; resize(img, x - p, y - p, c + 2 * p, c + 2 * p, BIG, BIG, pBig);
      const n = ex.read_cell(pBig, now, pOut, 14), o = f32(pOut, n * 2), list = []; for (let i = 0; i < n; i++) list.push([o[i * 2], o[i * 2 + 1]]);
      const [b, s] = list[0]; if (n === 1) return { best: b, idx: special(b) ? -1 : b, score: s, margin: .2, kept: true, cands: [] };
      const other = list.find(([k]) => group[k] !== group[b]), margin = s - Math.max(0, other ? other[1] : 0);
      return { best: b, idx: s >= MIN_SCORE && margin >= MIN_MARGIN && !special(b) ? b : -1, score: s, margin, cands: list.slice(0, 6) };
    }
    const cellsOf = b => [0, 1].flatMap(r => [0, 1, 2, 3, 4].map(i => [b[r].cx + (i - 2.5) * b[r].c, b[r].y, b[r].c]));
    // 1枠ぶん横にずれて捉えていないか、隣の列も読んで確かめる(端の枠が両方の段で読めないときだけ)。ずれていたら正しい盤面を返す
    function unshift(img, b, r) {
      for (const [d, e] of [[-1, 4], [1, 0]]) {
        if (r.cells[e].score >= .6 || r.cells[e + 5].score >= .6) continue;
        const b2 = b.map(row => ({ ...row, cx: row.cx + d * row.c })); if (b2.some(q => q.cx - 2.5 * q.c < -q.c * .2 || q.cx + 2.5 * q.c > img.w + q.c * .2)) continue;
        const r2 = readBoard(img, b2); if (r2.soft > r.soft) return { board: b2, read: r2 };
      }
      return null;
    }
    // 盤面 b の10枠を読む
    // quick: 上の段が1枠も読めなければ、そこで打ち切る(盤面でないと分かるため)
    function readBoard(img0, b, now, quick) {
      const img = put(img0);
      const at = cellsOf(b), d = []; for (let i = 0; i < 10; i++) { if (quick && i === 5 && !d.some(e => e.score >= .6)) break; d.push(readCell(img, ...at[i], now ? now[i] : -1)) } while (d.length < 10) d.push({ best: -1, idx: -1, score: 0, margin: 0, cands: [] }); const fit = [0, 0]; let chars = 0, soft = 0;
      d.forEach((e, i) => { const sure = e.score >= SURE_SCORE && e.margin >= SURE_MARGIN; if (sure) { fit[i < 5 ? 0 : 1]++; if (!special(e.best)) chars++ } if (e.score >= .6 && e.margin >= .1) soft++ });
      if (img !== img0) img.free();
      return { cells: d, fit, chars, soft, mean: d.reduce((a, e) => a + e.score, 0) / 10, battle: chars >= 3, onBoard: fit[0] + fit[1] >= 4 && fit[0] >= 1 && fit[1] >= 1 };
    }
    // ---- 盤面さがし ----
    const pStrip = ex.alloc(82 * 18 * 12);
    // カード幅 c の「5枚並んだ段」らしさを、画面のすべての位置で出す。手がかりは、等間隔の縦の縁6本と、上下の縁2本
    function rowPeaks(img, c, cx0, n) {
      const f = 16 / c, W = Math.round(img.w * f), H = Math.floor(img.h * f); if (W < 80 || H < 40) return [];
      const from = cx0 == null ? 0 : Math.max(0, Math.round(cx0 * f - 40) - 1), to = cx0 == null ? W - 80 : Math.min(W - 80, Math.round(cx0 * f - 40) + 1), wd = to - from + 1; if (wd < 1) return [];
      const a = ex.alloc(W * H * 12), b = ex.alloc(wd * H * 4), out = []; resize(img, 0, 0, img.w, img.h, W, H, a); ex.comb(a, W, H, from, wd, b); const map = f32(b, wd * H);
      for (let y = 1; y + 17 < H; y++) for (let x = 0; x < wd; x++) { const v = map[y * wd + x]; if (v < 25) continue; let top = true; for (let j = -1; j < 2 && top; j++) for (let i = -1; i < 2; i++) if (x + i >= 0 && x + i < wd && map[(y + j) * wd + x + i] > v) { top = false; break } if (top) out.push({ cx: (x + from + 40) / f, c, y: y / f, s: v / 100 }) }
      ex.release(a, W * H * 12); ex.release(b, wd * H * 4); return out.sort((a, b) => b.s - a.s).slice(0, n);
    }
    // 読めた絵を手がかりに、段の位置と幅を細かく合わせる
    function refineRow(img, row, cells) {
      const known = cells.map((e, i) => [i, e.best, e]).filter(([, , e]) => e.score >= .55 && e.margin >= .08); if (known.length < 2) return row;
            // y はカードの上端だが、幅と一緒に動かないよう、中央の高さ my で合わせる
      const val = r => { let s = 0; for (const [i, n] of known) { resize(img, r.cx + (i - 2.5) * r.c, r.my - r.c / 2, r.c, r.c, R, R, pBig); s += ex.read_one(pBig, n) } return s };
      let best = { cx: row.cx, my: row.y + row.c / 2, c: row.c }, bs = val(best);
      for (const st of [.03, .012, .005]) for (let turn = 0; turn < 5; turn++) { let moved = false; for (const [k, d] of [['my', 1], ['my', -1], ['cx', 1], ['cx', -1], ['c', .7], ['c', -.7]]) { const t = { ...best }; t[k] += d * st * row.c; const s = val(t); if (s > bs + 1e-4) { best = t; bs = s; moved = true } } if (!moved) break }
      best = { cx: best.cx, y: best.my - best.c / 2, c: best.c };
      return best;
    }
    const strict = r => r.fit[0] >= 2 && r.fit[1] >= 2 && r.fit[0] + r.fit[1] >= 6 && r.chars >= 2;
    // 荒れた動画用の少しゆるい条件: 上下とも3枠以上、合わせて8枠以上がそこそこ読める
    const loose = r => { const n = k => r.cells.slice(k, k + 5).filter(e => e.score >= .6 && e.margin >= .1).length; return n(0) >= 3 && n(5) >= 3 && n(0) + n(5) >= 8 && r.chars >= 1 };
    function small(img) { const f = Math.min(1, (img.w > img.h ? 1100 : 480) / img.w, 1100 / img.h); if (f > .8) return { f: 1, img, end() {} }; const w = Math.round(img.w * f), h = Math.round(img.h * f), q = ex.alloc(w * h * 12); resize(img, 0, 0, img.w, img.h, w, h, q); const p = f32(q, w * h * 3), d = new Uint8Array(w * h * 4); for (let i = 0, j = 0; j < p.length; i += 4) { d[i] = p[j++] + .5; d[i + 1] = p[j++] + .5; d[i + 2] = p[j++] + .5 } ex.release(q, w * h * 12); const o = put({ w, h, data: d }); return { f: w / img.w, img: o, end: o.free } }
    // opt.near: 前に見つけた盤面(同じ大きさ・同じ横位置で、上下だけ探し直す) / opt.quick: よくある大きさだけ
    // ゲームの画面は縦長 9:16 に収まり、余った所に壁の模様が入る。よくある大きさ = 画面幅か、高さ×9/16
    function findBoard(img0, opt = {}) { const img = put(img0), sm = small(img); try { return search(img, sm, opt) } finally { sm.end(); if (img !== img0) img.free() } }
    function search(img, { f, img: s }, opt) {
      const rows = [], seen = new Set(), tried = [];
      const add = (c, cx) => { const key = Math.round(Math.log(c) / Math.log(1.02)) + ':' + (cx == null ? '' : Math.round(cx / c * 4)); if (seen.has(key) || c < 12 || c * 5 > s.w * 1.02) return; seen.add(key); rows.push(...rowPeaks(s, c, cx, cx == null ? 40 : 12)) };
      // 細かく読む前に、10枠を16角の粗い照合で見て、キャラらしい候補だけ残す
      const rough = r => { if (r.r == null) { const e = r.c / 16; resize(s, r.cx - 2.5 * r.c - e, r.y - e, 5 * r.c + 2 * e, r.c + 2 * e, 82, 18, pStrip); r.r = ex.read_rough(pStrip, pOut); const o = f32(pOut, 2); r.at = { cx: r.cx + o[0] * e, y: r.y + o[1] * e, c: r.c } } return r.r };
      const check = max => {
        const fresh = [];
        for (const [ratio, gap] of SHAPES) {
          const pairs = []; let looked = 0;
          for (const a of rows) for (const b of rows) { if (Math.abs(a.cx - b.cx) > a.c * .2) continue; const q = b.c / a.c / ratio, g = (b.y - a.y) / a.c / gap; if (q < .94 || q > 1.06 || g < .85 || g > 1.2) continue; pairs.push({ a, b, s: Math.min(a.s, b.s) + .3 * (a.s + b.s) - 2 * Math.abs(Math.log(q)) - Math.abs(Math.log(g)) }) }
          for (const p of pairs.sort((x, y) => y.s - x.s)) {
            if (looked >= max * 12) break; if (tried.some(t => Math.abs(t.a.y - p.a.y) < p.a.c * .1 && Math.abs(t.b.y - p.b.y) < p.b.c * .1 && Math.abs(t.a.cx - p.a.cx) < p.a.c * .1 && Math.abs(t.a.c / p.a.c - 1) < .025)) continue;
            tried.push(p); looked++; p.r = Math.min(rough(p.a), rough(p.b)); if (p.r > .5) fresh.push(p);
          }
        }
        for (const p of fresh.sort((x, y) => y.r - x.r).slice(0, max)) {
          let b = [p.a.at, p.b.at].map(r => ({ cx: r.cx / f, y: r.y / f, c: r.c / f })), r = readBoard(img, b); if (r.soft < 2) continue;
          b = b.map((row, k) => refineRow(img, row, r.cells.slice(k * 5, k * 5 + 5))); r = readBoard(img, b);
          if (!strict(r) && !loose(r)) continue;
          return unshift(img, b, r) || { board: b, read: r };
        }
        return null;
      };
      if (opt.near) { for (const r of opt.near) for (const k of [1, ROW_RATIO, 1 / ROW_RATIO]) add(r.c * f * k, r.cx * f); return check(2) }
      const widths = [...new Set([s.w, Math.min(s.w, s.h * 9 / 16)])];
      for (const w of widths) for (const k of [1, 1.025, .975]) { add(w * CELL_TOP * k); add(w * CELL_BOTTOM * k) }
      const hit = check(3); if (hit || opt.quick) return hit;
      for (let c = Math.min(s.w, s.h) * .2; c >= 14; c /= 1.035) add(c);
      return check(5);
    }
    // 足した絵を1枚ずつ読み、自分とほとんど差の無い絵(進化で同じ絵など)を同じ組にする(差の線 .05 は、まとめた見本と同じ)
    for (let k = N - fresh; k < N; k++) {
      const img = { w: BIG, h: BIG, data: new Uint8Array(BIG * BIG * 4).fill(255) }, at = v => Math.max(0, Math.min(R - 1, v - PAD));
      for (let y = 0; y < BIG; y++) for (let x = 0; x < BIG; x++) for (let c = 0; c < 3; c++) img.data[(y * BIG + x) * 4 + c] = icons[((k * R + at(y)) * R + at(x)) * 3 + c];
      const p = put(img), r = readCell(p, PAD, PAD, R); p.free();
      for (const [i, s] of r.cands) if (i !== k && !special(i) && s >= r.score - .05) { const a = root(group[i]), b = root(group[k]); if (a !== b) top[Math.max(a, b)] = Math.min(a, b) }
    }
    if (fresh) group = group.map(root);
    return { put, findBoard, readBoard, unshift, group, special, idOf: i => ids[i], N };
  }

  // 枠ごとに「誰が、どの順で、何秒見えたか」をまとめる
  function createTracker(reader, { confirm = 3, minSec = 1 } = {}) {
    const slots = Array.from({ length: 10 }, () => ({ now: -1, cand: null, events: [] }));
    return {
      slots, now: () => slots.map(s => s.now),
      add(read, t) {
        if (!read.battle) return;
        read.cells.forEach((d, i) => {
          if (d.idx < 0) return; const s = slots[i], g = reader.group[d.idx], last = s.events[s.events.length - 1];
          if (last && reader.group[last.idx] === g) { s.cand = null; if (t - last.t1 < 2) last.sec += t - last.t1; last.t1 = t; last.n++; last.votes[d.idx] = (last.votes[d.idx] || 0) + 1; if (last.votes[d.idx] > last.votes[last.idx]) last.idx = d.idx; if (d.score > last.score) last.score = d.score; if (!d.kept) { last.sum += d.score; last.m++; for (const [n, v] of d.cands) if (reader.group[n] !== g && !reader.special(n) && v > (last.other[n] || 0)) last.other[n] = v; if (d.margin > last.margin) last.margin = d.margin } s.now = last.idx; return }
          if (!s.cand || s.cand.g !== g) s.cand = { g, n: 0, t0: t };
          s.cand.n++;
          if (s.cand.n >= confirm) { s.events.push({ idx: d.idx, t0: s.cand.t0, t1: t, sec: t - s.cand.t0, n: s.cand.n, votes: { [d.idx]: s.cand.n }, score: d.score, margin: d.margin, sum: d.score, m: 1, other: {} }); s.now = d.idx; s.cand = null; for (const [n, v] of d.cands) if (reader.group[n] !== g && !reader.special(n)) s.events[s.events.length - 1].other[n] = v }
        });
      },
      // 枠ごとの登場順。短すぎる物は除き、同じキャラは最初だけ残す
      result() {
        return slots.map(s => { const out = [], seen = new Map(); for (const e of s.events) { const g = reader.group[e.idx], old = seen.get(g); if (old) { old.sec += e.sec; old.n += e.n; continue } const o = { idx: e.idx, id: reader.idOf(e.idx), t0: e.t0, t1: e.t1, sec: e.sec, n: e.n, score: e.score, margin: e.margin, others: Object.entries(e.other).sort((a, b) => b[1] - a[1]).map(([n]) => reader.idOf(+n)).filter((v, i, l) => l.indexOf(v) === i).slice(0, 5) }; seen.set(g, o); out.push(o) } return out.filter(o => o.sec >= minSec && (o.sec >= 3 || o.score >= .6)) });   // 演出の途中の読み違いは「3秒未満で点が低い」(録画では点.57以下・2秒以下。本物は.62以上・14秒以上)
      }
    };
  }
  // コマを順に受け取り、盤面を追いながら読む。見つけた配置は覚え、次のコマではまずそこを読む(探し直しは遅いので間を空ける)
  function createFollower(reader, tracker, seed) {
    let boards = seed ? seed.boards.map(b => ({ board: b, n: 1 })) : [], miss = 0, size = seed ? seed.size : '', wait = 0; const stat = { frames: 0, read: 0, search: 0 };
    return {
      stat, boards: () => boards,
      // full: 全部の大きさを試してよいか。省くと、まだ一度も見つかっていない間だけ、間を空けて試す
      add(img0, t, { full } = {}) {
        const img = reader.put(img0), now = tracker ? tracker.now() : undefined; stat.frames++;
        try {
          if (size !== img.w + 'x' + img.h) { size = img.w + 'x' + img.h; boards = []; wait = 0 }
          let best = null;
          for (const b of boards) { let r = reader.readBoard(img, b.board, now, true); const u = r.soft >= 2 && reader.unshift(img, b.board, r); if (u) { b.board = u.board; r = u.read } if (!best || r.soft > best.read.soft || (r.soft === best.read.soft && r.mean > best.read.mean)) best = { board: b.board, read: r }; if (r.onBoard) { b.n++; break } }
          if (!best || !best.read.onBoard) {
            best = null;
            // 演出などで盤面が隠れている間の探し直しは遅い。場所がもう分かっているときは、4回に1回だけ探す(ゲームの画面が動いたときのため)
            if (--wait < 0) { stat.search++; const rare = miss % 4 !== 3, hit = (boards.length && !(rare && boards.length > 1 && boards[1].n >= 10) && reader.findBoard(img, { near: boards.slice(0, 2).flatMap(b => b.board) })) || (boards.length && boards[0].n >= 10 && rare ? null : reader.findBoard(img, { quick: full == null ? boards.length > 0 || miss % 4 !== 0 : !full })); wait = hit ? 0 : Math.min(3, miss >> 1); if (hit) { miss = 0; best = hit; boards.unshift({ board: hit.board, n: 1 }); boards.sort((x, y) => y.n - x.n); boards.length = Math.min(4, boards.length) } else miss++ }
          }
          if (best) { stat.read++; if (tracker) tracker.add(best.read, t) }
          return best;
        } finally { if (img !== img0) img.free() }
      }
    };
  }
  root.DeckpickRead = { createReader, createTracker, createFollower };
})(typeof self !== 'undefined' ? self : globalThis);
