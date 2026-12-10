/* 図鑑風画像: 1枚は小窓で見る・保存、図鑑の分類はまとめて zip で保存する。
   ゲーム素材を含むので、公開側へはユーザーの許可が出てから(部品は zukan-view/) */
const ZIMG_VIEW = 'zukan-view/view.js?v=20261210-skin1';
const ZIMG_PART = 60;      // zip 1個の体数(スマホのメモリを超えない量)
const ZIMG_PRELOAD = 6;    // 先読みする体数(同時に取りに行く上限)
const ZIMG_KB = 360;       // 1枚の大きさの目安。実際に作ったら実測に置き換える
let zimgCurrent = null, zimgBusy = false, zimgStop = false;

const zimgId = c => c?.id ?? c?.details?.id;
const zimgSkin = c => c?.skinId ?? null;
const zimgSafe = s => String(s ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 60);
async function zimgRender(canvas, id, skin) { await loadScriptOnce(ZIMG_VIEW); return ZukanView.render(canvas, id, skin); }
const zimgJpeg = canvas => new Promise((ok, ng) => canvas.toBlob(b => b ? ok(b) : ng(new Error('画像を作れません')), 'image/jpeg', 0.9));
function zimgDownload(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

async function zimgShow(i) {
  const c = chars[i], id = zimgId(c), skin = zimgSkin(c);
  if (id == null || id === '') return;
  zimgCurrent = i;
  $('zimgView').hidden = false;
  $('zimgName').textContent = c.name || '';
  $('zimgSave').disabled = true;
  try {
    const r = await zimgRender($('zimgCanvas'), id, skin);
    if (!r || zimgCurrent !== i) return;   // 後から呼び直した分があれば任せる
    if (r.art === false) $('zimgName').textContent = `${c.name || ''}: キャラの絵を読み込めませんでした。閉じてもう一度開いてください`;
    else $('zimgSave').disabled = false;
  } catch (e) { console.error(e); $('zimgName').textContent = '画像を読み込めませんでした'; }
}

// 図鑑で表示中の分類のキャラ(同じキャラは1体。スキンは別画像として残す)
function zimgList() {
  const heads = pickerTree(results(''))[zukanNav.large]?.[zukanNav.middle]?.[zukanNav.small] || {}, seen = new Set(), list = [];
  for (const items of Object.values(heads))
    for (const x of items) {
      const id = zimgId(x.c), skin = zimgSkin(x.c), key = skin != null && skin !== '' ? `${id}_${skin}` : String(id);
      if (id == null || id === '' || seen.has(key)) continue;
      seen.add(key); list.push({ id, skin, name: x.c.name || '' });
    }
  return list;
}

// 60体ずつ zip にして、できた順に保存する
async function zimgBulk() {
  const list = zimgList(), label = $('zukanCurrentPath').textContent;
  if (!list.length) return;
  const parts = Math.ceil(list.length / ZIMG_PART), name = zimgSafe(label.replace(/ ＞ /g, '_'));
  zimgClearLinks();
  $('zimgJob').hidden = false;
  $('zimgInfo').textContent = `${label}: ${list.length}体・約${Math.max(1, Math.round(list.length * ZIMG_KB / 1024))}MB` + (parts > 1 ? `(zip ${parts}個)` : '');
  if (zimgBusy) return;
  zimgBusy = true; zimgStop = false;
  $('zimgStop').textContent = '中止する';
  const status = $('zimgStatus'), canvas = document.createElement('canvas'), noArt = [];
  let saved = 0, pre = 0, files = [];
  try {
    status.textContent = `画像を作っています… 0 / ${list.length}`;
    await loadScriptOnce(ZIMG_VIEW);
    // 描画と書き出しは1体ずつ順に、読み込みだけ最大6体ぶん先読みする。絵が取れないときは1回やり直し、だめなら入れない
    for (const [n, c] of list.entries()) {
      if (zimgStop) break;
      while (pre < n + ZIMG_PRELOAD && pre < list.length) {
        const next = list[pre++];
        ZukanView.preload(next.skin || next.id);
      }
      status.textContent = `画像を作っています… ${n + 1} / ${list.length}`;
      let r = await ZukanView.render(canvas, c.id, c.skin);
      if (r && r.art === false && !zimgStop) r = await ZukanView.render(canvas, c.id, c.skin);
      if (zimgStop) break;
      if (r && r.art === false) noArt.push(c.name);
      else files.push({ name: `${c.skin || c.id}_${zimgSafe(c.name)}.jpg`, blob: await zimgJpeg(canvas) });
      if (((n + 1) % ZIMG_PART === 0 || n + 1 === list.length) && files.length) {
        const zip = await zimgPack(files), file = `図鑑風_${name}${parts > 1 ? `_${Math.floor(n / ZIMG_PART) + 1}` : ''}.zip`;
        saved += files.length; files = [];
        zimgDownload(zip, file);
        zimgAddLink(zip, file, parts > 1 ? `zip ${Math.floor(n / ZIMG_PART) + 1} をもう一度保存` : 'もう一度保存');
      }
    }
    if (zimgStop) status.textContent = `中止しました(保存済み ${saved}体)`;
    else if (!saved) status.textContent = 'キャラの絵を読み込めませんでした。通信を確かめて、もう一度押してください';
    else status.textContent = `保存しました: ${saved}体` + (noArt.length ? `。絵を読み込めず入れていないもの ${noArt.length}体: ${noArt.slice(0, 5).join('、')}${noArt.length > 5 ? ' ほか' : ''}` : '');
  } catch (e) {
    console.error(e);
    status.textContent = '作れませんでした。通信を確かめて、もう一度押してください';
  } finally {
    if (window.ZukanView) ZukanView.drop();
    canvas.width = canvas.height = 0;
    zimgBusy = false;
    $('zimgStop').textContent = '閉じる';
  }
}
// ブラウザが自動の保存を止めたとき用。小窓を閉じたら捨てる
function zimgAddLink(blob, file, text) {
  const a = document.createElement('a');
  a.className = 'reset-btn'; a.href = URL.createObjectURL(blob); a.download = file; a.textContent = text;
  $('zimgLinks').append(a);
}
function zimgClearLinks() {
  if (zimgBusy) return;
  $('zimgLinks').querySelectorAll('a').forEach(a => URL.revokeObjectURL(a.href));
  $('zimgLinks').replaceChildren();
}

// 圧縮しない zip(中身は JPEG なので圧縮しても減らない)。外部ライブラリは使わない
const ZIMG_CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
async function zimgPack(files) {
  const parts = [], central = [], enc = new TextEncoder();
  const now = new Date(), time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
  let offset = 0;
  const record = (size, fields) => { const b = new DataView(new ArrayBuffer(size)); for (const [pos, val, len] of fields) len === 4 ? b.setUint32(pos, val, true) : b.setUint16(pos, val, true); return b.buffer; };
  for (const f of files) {
    const name = enc.encode(f.name);
    let crc = 0xffffffff;
    for (const x of new Uint8Array(await f.blob.arrayBuffer())) crc = ZIMG_CRC[(crc ^ x) & 255] ^ (crc >>> 8);
    crc = (crc ^ 0xffffffff) >>> 0;
    const size = f.blob.size;
    parts.push(record(30, [[0, 0x04034b50, 4], [4, 20], [6, 0x0800], [10, time], [12, date], [14, crc, 4], [18, size, 4], [22, size, 4], [26, name.length]]), name, f.blob);
    central.push(record(46, [[0, 0x02014b50, 4], [4, 20], [6, 20], [8, 0x0800], [12, time], [14, date], [16, crc, 4], [20, size, 4], [24, size, 4], [28, name.length], [42, offset, 4]]), name);
    offset += 30 + name.length + size;
  }
  const centralSize = central.reduce((s, x) => s + x.byteLength, 0);
  return new Blob([...parts, ...central, record(22, [[0, 0x06054b50, 4], [8, files.length], [10, files.length], [12, centralSize, 4], [16, offset, 4]])], { type: 'application/zip' });
}

$('zimgBulk').onclick = zimgBulk;
$('zimgStop').onclick = () => {
  if (zimgBusy) { zimgStop = true; return; }
  zimgClearLinks();
  $('zimgJob').hidden = true;
};
$('zimgSave').onclick = () => {
  const c = chars[zimgCurrent], fileId = zimgSkin(c) || zimgId(c);
  $('zimgCanvas').toBlob(b => b && zimgDownload(b, `${fileId}_${zimgSafe(c.name)}.png`), 'image/png');
};
