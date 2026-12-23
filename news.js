/* 公式サイト(eigomonogatari.com)の告知を読む共通の部品: 一覧・URLの1件・文字・期間・カード番号。
 * 公式の記事データ(WordPress の公開API)をこの端末から直接読むだけで、こちらの情報は送らない。
 * 告知の中身の読み方は、対戦 = deckpick-news.js、協力 = coop-news.js、ゆる狩 = yurugari-ui.js。 */
window.EigoNews = (function () {
  'use strict';
  const API = 'https://eigomonogatari.com/wp-json/wp/v2/posts?_fields=slug,link,date,modified,title,content&', CATEGORY = { battle: 25, coop: 26, yurugari: 63 };
  const page = html => new DOMParser().parseFromString(html, 'text/html'), text = e => (e ? e.textContent : '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  async function get(q) {
    let r; try { r = await fetch(API + q, { credentials: 'omit', referrerPolicy: 'no-referrer' }) } catch { throw new Error('公式サイトを読めませんでした。通信を確かめてください') }
    if (!r.ok) throw new Error(`公式サイトを読めませんでした(${r.status})`); return r.json();
  }
  const list = (kind, n) => get(`categories=${CATEGORY[kind]}&per_page=${n}`);
  async function byUrl(s) {
    let u; try { u = new URL(s.normalize('NFKC').trim()) } catch { throw new Error('URLを、https:// から全部入れてください') }
    const slug = u.pathname.split('/').filter(Boolean).pop(); if (!/^(www\.)?eigomonogatari\.com$/.test(u.hostname) || !slug) throw new Error('公式サイト(eigomonogatari.com)のイベント告知のURLを入れてください');
    let name; try { name = decodeURIComponent(slug) } catch { name = slug }
    const [p] = await get('slug=' + encodeURIComponent(name)); if (!p) throw new Error('この告知は見つかりませんでした'); return p;
  }
  // 告知の日付には年が無いので、記事を出した日のあとで一番近い年にする(記事が少し遅れて出ることもあるので60日前まで)
  function dateOf(month, day, posted) {
    const y = +posted.slice(0, 4), iso = n => `${n}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return Date.parse(iso(y)) < Date.parse(posted.slice(0, 10)) - 60 * 864e5 ? iso(y + 1) : iso(y);
  }
  // 「12月23日(水)午後7時 ～ 12月26日(土)午前1時」。start・end は日本時間の日付、from・to は時刻(ミリ秒)
  function period(s, posted) {
    const m = /(\d{1,2})月(\d{1,2})日[^~〜～]{0,8}?(午前|午後)?(\d{1,2})[時:][^~〜～]{0,4}[~〜～]\s*(\d{1,2})月(\d{1,2})日[^\d午]{0,8}(午前|午後)?(\d{1,2})[時:]/.exec(s); if (!m) return null;
    const hour = (ap, h) => ap === '午後' ? +h % 12 + 12 : ap === '午前' ? +h % 12 : +h, start = dateOf(m[1], m[2], posted), end = dateOf(m[5], m[6], start), at = (d, h) => Date.parse(d + 'T00:00:00+09:00') + h * 36e5;
    return { start, end, from: at(start, hour(m[3], m[4])), to: at(end, hour(m[7], m[8])) };
  }
  const card = img => { const m = /\/(?:Card|Icon)(\d+)\.png/.exec(img.getAttribute('src') || ''); return m ? +m[1] : 0 };   // 絵の番号(図鑑の番号と同じ。6桁以上はスキンか色違い)
  const link = p => /^https:\/\/eigomonogatari\.com\//.test(p.link) ? p.link : '', title = p => text(page(p.title.rendered).body);
  return { page, text, list, byUrl, dateOf, period, card, link, title };
})();
