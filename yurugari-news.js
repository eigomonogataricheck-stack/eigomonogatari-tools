/* ゆる狩デッキ: 公式サイトのゆる狩の告知を読み、シーズン(番号・名前・期間・属性縛り・コスト上限・強化キャラ)にする。
 * 読みに行く所と日付は news.js(対戦・協力と共通)。画面と保存は yurugari-ui.js。出る敵は告知に無いので、ここでは扱わない。 */
window.YurugariNews = (function () {
  'use strict';
  // find(番号, 名前) → 図鑑のキャラの番号(無ければ null)、skin(7桁の番号) → そのスキンの行(無ければ null)
  function parse(p, find, skin) {
    const { text, card } = EigoNews, doc = EigoNews.page(p.content.rendered), title = EigoNews.title(p), all = text(doc.body), plain = title.normalize('NFKC');
    if (!/ゆる狩/.test(plain)) return null;
    const span = EigoNews.period(all.slice(Math.max(0, all.indexOf('開催期間'))), p.date), head = [...doc.querySelectorAll('h1,h2,h3,h4')].find(h => /強化キャラ/.test(text(h)));
    if (!span || !head) return null;
    const miss = [], boosted = [], skins = [];
    const attr = /属性\s*:\s*([全火水風]+)/.exec(all), cost = /コスト上限\s*:\s*(\d+)/.exec(all);
    if (!attr) miss.push('属性縛り'); if (!cost) miss.push('コスト上限');
    for (const img of doc.querySelectorAll('img')) {
      const n = /\/Card\d+\.png/.test(img.getAttribute('src') || '') && head.compareDocumentPosition(img) & Node.DOCUMENT_POSITION_FOLLOWING ? card(img) : 0; if (!n) continue;
      const name = text(img.closest('div')).replace(/※.*$/, '').trim(), only = n > 99999;
      const id = only ? (skin(n) ? n : null) : find(n, name), to = only ? skins : boosted;
      if (id == null) miss.push(`強化キャラ「${name || '番号 ' + n}」`); else if (!to.includes(id)) to.push(id);
    }
    if (!boosted.length && !skins.length) miss.push('強化キャラ');
    return { src: p.slug, link: EigoNews.link(p), mod: p.modified, miss, no: (/シーズン\s*(\d+)/.exec(plain) || [])[1] || '', name: ((/「\s*(.+?)\s*」/.exec(title) || [])[1] || '').slice(0, 40), rerun: /復刻/.test(plain),
      start: span.start, end: span.end, from: span.from, to: span.to, attr: attr ? [...'火風水'].filter(c => attr[1].includes(c)).join('') : '', cost: cost ? cost[1] : '', boosted, skins };
  }
  return {
    recent: async (find, skin) => (await EigoNews.list('yurugari', 4)).map(p => parse(p, find, skin)).filter(Boolean),
    async byUrl(s, find, skin) { const n = parse(await EigoNews.byUrl(s), find, skin); if (!n) throw new Error('この告知には、ゆる狩のシーズンが載っていません'); return n }
  };
})();
