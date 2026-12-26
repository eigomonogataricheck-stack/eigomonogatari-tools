/* 設定ページ(#page-settings): 見た目の切り替えと開発者モード。
   見た目は eigoTheme(初期値は黒鉛と朱)、開発者モードは eigoDevMode に保存。開発者モードの出し入れは app.js の applyDevMode */
(() => {
const THEMES = [['', '黒鉛と朱', 'いつもの見た目'], ['pop', 'ポップ', '丸くて太い枠、明るい色'], ['washi', '和紙', '明朝体、罫線で区切る'], ['techo', '手帳', '革の手帳、付箋と判子'], ['card', 'カードバトル', '緑の卓に金枠のカード'], ['yume', 'ゆめ空', '淡いピンクと空色、丸いカード'], ['oshare', 'おしゃれ', '明朝と細い線、余白の多いグレージュ'], ['game', 'ゲーム風', 'レンガと木の板、金枠のカード']];
const box = document.getElementById('themeOptions'), dev = document.getElementById('devMode');
box.innerHTML = THEMES.map(([id, name, note]) => `<button type="button" data-theme-id="${id}">${name}<small>${note}</small></button>`).join('');
const mark = () => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.themeId === (document.documentElement.dataset.theme || '')));
box.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  const id = b.dataset.themeId;
  if (id) document.documentElement.dataset.theme = id; else delete document.documentElement.dataset.theme;
  try { localStorage.setItem('eigoTheme', id); } catch {}
  mark();
});
mark();
if (IS_PHONE) dev.closest('section').remove();   // 項目ごと出さない。保存した設定と新キャラは残す
else {
dev.checked = devMode();
uiBuildSwitch(dev);
dev.uiSwitch.setAttribute('aria-labelledby', 'devModeLabel');
dev.addEventListener('change', () => {
  try { localStorage.setItem('eigoDevMode', dev.checked ? '1' : '0'); } catch {}
  if (MyChars.any()) return location.reload();   // 足した新キャラを、一覧と計算に出し入れする
  applyDevMode();
});
}
addEventListener('DOMContentLoaded', applyDevMode);   // 仕様詳細・データ移行の本文ができたあとに1回
})();
