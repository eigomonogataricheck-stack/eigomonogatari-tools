/* 見た目の切り替え(選んだ物は eigoTheme に保存。初期値は今の見た目) */
(() => {
const THEMES = [['', '黒鉛と朱', 'いつもの見た目'], ['pop', 'ポップ', '丸くて太い枠、明るい色'], ['washi', '和紙', '明朝体、罫線で区切る'], ['techo', '手帳', '革の手帳、付箋と判子'], ['card', 'カードバトル', '緑の卓に金枠のカード'], ['yume', 'ゆめ空', '淡いピンクと空色、丸いカード'], ['oshare', 'おしゃれ', '明朝と細い線、余白の多いグレージュ'], ['game', 'ゲーム風', 'レンガと木の板、金枠のカード']];
const dialog = document.createElement('dialog');
dialog.className = 'theme-dialog';
dialog.innerHTML = `<h2>見た目を選ぶ</h2><div class="theme-options">${THEMES.map(([id, name, note]) => `<button type="button" data-theme-id="${id}">${name}<small>${note}</small></button>`).join('')}</div><button type="button" class="reset-btn" data-theme-close>閉じる</button>`;
document.body.append(dialog);
const current = () => document.documentElement.dataset.theme || '';
const mark = () => dialog.querySelectorAll('[data-theme-id]').forEach(b => b.setAttribute('aria-pressed', b.dataset.themeId === current()));
dialog.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (e.target === dialog || b?.hasAttribute('data-theme-close')) return dialog.close();
  if (!b) return;
  const id = b.dataset.themeId;
  if (id) document.documentElement.dataset.theme = id; else delete document.documentElement.dataset.theme;
  try { localStorage.setItem('eigoTheme', id); } catch {}
  mark();
});
document.querySelectorAll('[data-theme-open]').forEach(b => b.addEventListener('click', () => {
  document.getElementById('moreSheet').hidden = true;
  mark();
  dialog.showModal();
}));
})();
