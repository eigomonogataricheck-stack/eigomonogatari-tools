/* デッキ選び: 動画を画面で開いて、読み取りの係(deckpick-read-worker.js)へ1コマずつ渡す。
 * ファイルはこの端末のブラウザの中だけで開き、外へは送らない。画面の大きさ・比率は決め打ちしない(場所探しは係がする) */
(function () {
  'use strict';
  const VER = '20261226-ic2', DATA = '20261223-dp15', url = f => new URL(f + '?v=' + DATA, document.baseURI).href;
  const MAX_SHORT = 1440, MAX_LONG = 3200, GAP = .4;
  let w = null, ready = null, seq = 0; const wait = new Map();
  const ask = (cmd, o = {}, move = []) => new Promise((ok, ng) => { const id = ++seq; wait.set(id, { ok, ng }); w.postMessage({ id, cmd, ...o }, move) });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function stopWorker(why) { if (w) w.terminate(); w = null; ready = null; for (const p of wait.values()) p.ng(new Error(why)); wait.clear() }
  function once(el, name, ms, what) { return new Promise((ok, ng) => { const end = f => () => { clearTimeout(h); el.removeEventListener(name, a); el.removeEventListener('error', b); f() }, a = end(ok), b = end(() => ng(new Error(what))), h = setTimeout(b, ms); el.addEventListener(name, a); el.addEventListener('error', b) }) }
  const loadImage = async src => { const im = new Image(); im.decoding = 'async'; im.src = src; try { await im.decode() } catch (e) { throw new Error('画像を開けませんでした') } return im };
  /* 図鑑にいるのに、まとめた見本(deckpick-icons)に無いキャラの見本を、キャラの画像からその場で作る。図鑑データと画像を足すだけで読み取りの対象になる。
   * 重ね方は、まとめた見本と同じ(属性の背景 → 絵 → 属性の枠。120角で重ねて48角に縮める)。画像を開けないキャラは飛ばす */
  async function freshIcons(ids, R) {
    const have = new Set(ids), want = new Map(), layer = {}, get = f => layer[f] || (layer[f] = loadImage(f).catch(() => null)), out = [];
    for (const c of chars) { const m = /(?:Icon|\/)(\d+)\.(?:png|webp)$/.exec(c.imageUrl || ''), n = m ? +m[1] : +c.id; if (!isMyChar(c.id) && n > 0 && !have.has(n) && !want.has(n)) want.set(n, c) }
    const S = 120, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d', { willReadFrequently: true }), L = [...want];
    const one = async ([n, c]) => {
      const k = charAttrIndex(c.details && c.details.attribute), [bg, im, waku] = await Promise.all([k ? get(`tg/miniback${k}.webp`) : null, loadImage(`chara/icon/${n}.webp`).catch(() => null), k ? get(`tg/miniwaku${k}.webp`) : null]); if (!im) return;
      x.fillStyle = '#000'; x.fillRect(0, 0, S, S); for (const i of [bg, im, waku]) if (i) x.drawImage(i, 0, 0, S, S);
      out.push({ n, rgb: shrink(x.getImageData(0, 0, S, S).data, S, R) });
    };
    for (let i = 0; i < L.length; i += 8) await Promise.all(L.slice(i, i + 8).map(one));
    return out;
  }
  // 面の平均で縮める(RGBA → RGB)
  function shrink(d, S, R) {
    const f = S / R, o = new Uint8Array(R * R * 3), w = Array.from({ length: R }, (_, i) => { const l = []; for (let k = Math.floor(i * f); k < Math.ceil((i + 1) * f - 1e-9); k++) l.push([k, Math.min(k + 1, (i + 1) * f) - Math.max(k, i * f)]); return l });
    for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) for (let c = 0; c < 3; c++) { let s = 0; for (const [b, q] of w[y]) for (const [a, p] of w[x]) s += d[(b * S + a) * 4 + c] * p * q; o[(y * R + x) * 3 + c] = Math.round(s / f / f) }
    return o;
  }
  function start() {
    return ready || (ready = (async () => {
      const im = await loadImage(url('deckpick-icons.webp')), meta = await (await fetch(url('deckpick-icons.json'))).json(), R = 48, N = meta.ids.length, cv = document.createElement('canvas'), out = new Uint8Array(N * R * R * 3);
      cv.width = im.naturalWidth; cv.height = R; const x = cv.getContext('2d', { willReadFrequently: true });   // 1段ずつ読む(大きな絵を一度に開けない端末のため)
      for (let row = 0; row * meta.cols < N; row++) { x.clearRect(0, 0, cv.width, R); x.drawImage(im, 0, row * R, cv.width, R, 0, 0, cv.width, R); const d = x.getImageData(0, 0, cv.width, R).data; for (let c = 0; c < meta.cols && row * meta.cols + c < N; c++) { let o = (row * meta.cols + c) * R * R * 3; for (let yy = 0; yy < R; yy++) for (let xx = 0; xx < R; xx++) { const i = (yy * cv.width + c * R + xx) * 4; out[o++] = d[i]; out[o++] = d[i + 1]; out[o++] = d[i + 2] } } }
      const fresh = await freshIcons(meta.ids, R), icons = new Uint8Array(out.length + fresh.length * R * R * 3); icons.set(out); fresh.forEach((e, i) => { icons.set(e.rgb, out.length + i * R * R * 3); meta.ids.push(e.n); meta.group.push(N + i) });
      w = new Worker('deckpick-read-worker.js?v=' + VER);
      w.onmessage = e => { const m = e.data, p = wait.get(m.id); if (!p) return; wait.delete(m.id); m.err ? p.ng(new Error(m.err)) : p.ok(m) };
      w.onerror = e => stopWorker(e.message || '読み取りの係が止まりました');
      await ask('init', { wasm: [url('wasm/deckpick.wasm')], meta, fresh: fresh.length, icons }, [icons.buffer]);
    })().catch(e => { stopWorker('読み取りを始められません'); throw e }));
  }
  // 元の絵(動画か画像)から、使う範囲 crop(0〜1)を、向き rot で切り出す
  // 動画は willReadFrequently を付けない(付けると、映像を1枚取り出すのに約5倍かかる)
  function grabber(video) {
    const cv = document.createElement('canvas'), x = cv.getContext('2d', { willReadFrequently: !video });
    return (src, sw, sh, crop, rot = 0) => {
      const c = crop || { x: 0, y: 0, w: 1, h: 1 }, px = c.x * sw, py = c.y * sh, pw = c.w * sw, ph = c.h * sh, f = Math.min(1, MAX_SHORT / Math.min(pw, ph), MAX_LONG / Math.max(pw, ph)), W = Math.round(pw * f), H = Math.round(ph * f), turn = rot % 180 !== 0;
      const ow = turn ? H : W, oh = turn ? W : H; if (cv.width !== ow || cv.height !== oh) { cv.width = ow; cv.height = oh }
      x.setTransform(1, 0, 0, 1, 0, 0); if (rot) { x.translate(ow / 2, oh / 2); x.rotate(rot * Math.PI / 180); x.translate(-W / 2, -H / 2) }
      x.drawImage(src, px, py, pw, ph, 0, 0, W, H); const d = x.getImageData(0, 0, ow, oh); return { w: ow, h: oh, data: d.data };
    };
  }
  const send = (cmd, img, o) => ask(cmd, { img, ...o }, [img.data.buffer]);
  async function openVideo(file) {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(file); v.load();
    const close = () => { v.pause(); const u = v.src; v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u) };
    try {
      await once(v, 'loadeddata', 20000, 'この動画は、このブラウザでは開けませんでした。スマホの録画(H.265/HEVC)は、開けないブラウザがあります。別のブラウザ(PCなら Edge や Chrome)で試してください');
      if (!isFinite(v.duration)) { const p = once(v, 'durationchange', 10000, '動画の長さが分かりませんでした'); v.currentTime = 1e7; await p }
      if (!v.videoWidth) throw new Error('この動画には映像が入っていません');
    } catch (e) { close(); throw e }
    return { v, close };
  }
  async function seek(v, t) { const p = once(v, 'seeked', 15000, '動画の途中を開けませんでした'); v.currentTime = Math.max(0, Math.min(t, v.duration - .05)); await p }
  /** 開いた動画を再生しながら、from〜to 秒のコマを one(秒) へ順に渡す。one が遅ければ動画を待たせ、速さは自動で決める */
  async function play(v, from, to, one, signal) {
    if (!v.requestVideoFrameCallback) { for (let t = from; t < to; t += .3) { if (signal && signal.aborted) throw new DOMException('中止しました', 'AbortError'); await seek(v, t); await one(t) } return }
    return new Promise((ok, ng) => {
      let last = -1, rate = 4, busy = false, fin = false, hold = null, tick = null, moved = performance.now(), stuck = 0;
      const end = e => { if (fin) return; fin = true; clearInterval(tick); clearTimeout(hold); v.pause(); document.removeEventListener('visibilitychange', vis); e ? ng(e) : ok() };
      const go = () => { if (!fin && !document.hidden && !v.ended) v.play().catch(e => { if (e.name !== 'AbortError') end(new Error('動画を再生できませんでした。もう一度「動画を選ぶ」から始めてください')) }) };
      const vis = () => { if (document.hidden) v.pause(); else go() };
      const frame = async (now, m) => {
        if (fin) return; const t = m.mediaTime; moved = performance.now(); stuck = 0; if (t >= to) return end(); v.requestVideoFrameCallback(frame); if (busy) return; busy = true;
        // 読むのに時間がかかるコマの間は、動画を止めて待つ(見落とさないため)
        const gap = last < 0 ? .3 : t - last; hold = setTimeout(() => v.pause(), 180);
        last = t; try { await one(t) } catch (e) { return end(e) } clearTimeout(hold);
        rate = gap > GAP ? Math.max(1, rate * .75) : gap < GAP * .55 ? Math.min(8, rate * 1.15) : rate; if (Math.abs(v.playbackRate - rate) > .2) v.playbackRate = rate; busy = false; if (v.ended) return end(); if (v.paused) go();
      };
      document.addEventListener('visibilitychange', vis); v.playbackRate = rate; v.requestVideoFrameCallback(frame);
      tick = setInterval(() => { if (signal && signal.aborted) end(new DOMException('中止しました', 'AbortError')); else if (v.ended && !busy) end(); else if (v.currentTime >= to && !busy) end();
        // 再生が5秒進まなければ、少し先から再生し直す。3回続けてだめならあきらめて知らせる
        else if (busy || document.hidden) moved = performance.now();
        else if (performance.now() - moved > 5000) { if (++stuck > 3) return end(new Error('動画の再生が途中で止まりました。もう一度「動画を選ぶ」から始めてください')); moved = performance.now(); v.pause(); v.currentTime = Math.min(v.currentTime + .1, v.duration - .05); go() } }, 200); go();
    });
  }
  /** ゆる狩デッキ用: 動画のコマを順に渡すだけ(対戦のキャラ判定は読み込まない)。o = {signal, onFrame(video, 秒, 0〜1)} */
  async function frames(file, o) {
    const { v, close } = await openVideo(file); try { await seek(v, 0); await play(v, 0, v.duration, t => o.onFrame(v, t, Math.min(1, t / v.duration)), o.signal) } finally { close() }
  }
  /** 動画1本を読む。o = {from, to, crop, signal, onStep(文), onFrame(video, t, 0〜1, 答え)} → {slots, stat, rot} */
  async function readVideo(file, o = {}) {
    const stop = () => { if (o.signal && o.signal.aborted) throw new DOMException('中止しました', 'AbortError') }, say = o.onStep || (() => {});
    say('読み取りの準備をしています(初回は約4MBを読み込みます)'); await start(); stop();
    const { v, close } = await openVideo(file), grab = grabber(true);
    try {
      const from = Math.min(Math.max(0, o.from || 0), v.duration), to = o.to > from ? Math.min(o.to, v.duration) : v.duration, len = to - from; let rot = 0, found = false;
      const shot = r => grab(v, v.videoWidth, v.videoHeight, o.crop, r);
      // 先に十数か所を見て、カードが並んでいる場所と画面の向きを見つける
      const look = async (rots, points, full) => { for (let i = 0; i < points && !found; i++) { stop(); say('ゲームの画面を探しています'); await seek(v, from + len * (i + .5) / points); if (o.onFrame) o.onFrame(v, v.currentTime, 0, null); for (const r of rots) { const a = await send('scan', shot(r), { full }); stop(); if (a.found) { found = true; rot = r; break } } } };
      await look([0], 12, false); if (!found) await look([90, 270], 12, false); if (!found) await look([0], 7, true); if (!found) await look([90, 270], 5, true);
      if (!found) throw new Error('対戦のカードが並んだ画面が見つかりませんでした。「細かい設定」でゲームの画面の範囲を囲んで、もう一度読んでください');
      await ask('open'); await seek(v, from); say('動画を読んでいます');
      const one = async t => { const a = await send('frame', shot(rot), { t }); if (o.onFrame) o.onFrame(v, t, Math.min(1, (t - from) / len), a) };
      await play(v, from, to, one, o.signal);
      stop(); const r = await ask('result'); return { slots: r.slots, stat: r.stat, rot };
    } catch (e) { if (e.name === 'AbortError') stopWorker('中止しました'); throw e } finally { close() }
  }
  /** 範囲を囲むための1コマ。at = 0〜1 の場所 */
  async function preview(file, at, canvas) {
    const draw = (s, w, h) => { const f = Math.min(1, 900 / Math.max(w, h)); canvas.width = w * f; canvas.height = h * f; canvas.getContext('2d').drawImage(s, 0, 0, canvas.width, canvas.height) };
    const { v, close } = await openVideo(file); try { await seek(v, v.duration * at); draw(v, v.videoWidth, v.videoHeight) } finally { close() }
  }
  window.DeckpickMedia = { readVideo, frames, preview, start, cancel: () => stopWorker('中止しました'), sleep };
})();
