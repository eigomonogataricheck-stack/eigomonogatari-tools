/* 対戦のデッキ選び: 公式サイト(eigomonogatari.com)の対戦イベントの告知を読み、日程・属性縛り・コスト上限・補正キャラにする。
 * 公式の記事データ(WordPress の公開API)をこの端末から直接読むだけで、こちらの情報は送らない。画面と保存は deckpick-ui.js。 */
(function () {
  'use strict';
  const ATTR = ['全', '火', '水', '風', '火水', '水風', '火風'], { text, page } = EigoNews;   // 読みに行く所と日付は news.js(協力・ゆる狩と共通)
  const dateOf = (s, posted) => { const m = /(\d{1,2})\/(\d{1,2})/.exec(s); return m ? EigoNews.dateOf(m[1], m[2], posted) : '' };
  function parse(p, chars) {
    const doc = page(p.content.rendered), has = new Set(chars.map(c => c.id)), miss = [], days = [];
    const table = [...doc.querySelectorAll('table')].find(t => t.rows[0] && /コスト/.test(text(t.rows[0]))); if (!table) return null;
    const head = [...table.rows[0].cells].map(text), at = k => head.findIndex(h => h.includes(k)), col = { date: at('日付'), land: at('国'), sh: at('属性'), cap: at('コスト'), rule: at('ルール') };
    for (const r of [...table.rows].slice(1)) {
      const v = k => text(r.cells[col[k]]), date = dateOf(v('date'), p.date); if (!date) continue;
      const land = v('land'), a = new Set(v('sh')), sh = ATTR.find(x => x.length === a.size && [...x].every(c => a.has(c))), cap = parseInt(v('cap'), 10);
      if (!sh || !(cap > 0)) { miss.push(`${v('date')} の属性「${v('sh')}」・コスト「${v('cap')}」`); if (!(cap > 0)) continue }
      days.push({ date, land: land.replace(/\s*\(.*|-test-?/g, '').trim(), sh: sh || '全', cap, rule: [(/\((.*)\)/.exec(land) || [])[1], v('rule')].filter(Boolean).join('・') });
    }
    if (!days.length) return null;
    const theme = [];
    for (const img of doc.querySelectorAll('img')) {
      const m = /\/Card(\d+)\.png/.exec(img.getAttribute('src') || ''); if (!m) continue;
      const name = text(img.closest('div'));
      if (m[1].length > 5) { miss.push(`${name}(スキンだけが対象。元のキャラは対象外)`); continue }   // 7桁はスキンの番号。サイトではスキンを元のキャラと分けていないので、補正には入れない
      const key = name.replace(/\((スキン|レアスキン|色違い)\)$/, ''), id = has.has(+m[1]) ? +m[1] : (chars.find(c => c.name.normalize('NFKC') === key) || {}).id;
      if (id == null) miss.push(name || `番号 ${m[1]}`); else if (!theme.includes(id)) theme.push(id);
    }
    // 日替わりの回は、その日のテーマ国の対戦キャラ(伝説を除く)も対象
    if (/テーマ国出身のゆる/.test(text(doc.body))) for (const d of days) {
      const own = chars.filter(c => c.middleCategory === '対戦' && c.heading === d.land && c.details.rare !== '伝').map(c => c.id);
      if (!own.length) miss.push(`${d.land}出身のキャラ`); d.theme = [...new Set([...own, ...theme])];
    }
    const title = EigoNews.title(p), dates = days.map(d => d.date).sort();
    return { src: p.slug, link: EigoNews.link(p), mod: p.modified, test: /テスト対戦/.test(title), name: title.replace(/対戦イベント|開催!?/g, '').replace(/[「」]/g, ' ').replace(/\s+/g, ' ').replace(/[、\s]+$/, '').trim().slice(0, 40) || title.slice(0, 40), start: dates[0], end: dates[dates.length - 1], theme, days, miss: [...new Set(miss)] };
  }
  window.DeckpickNews = {
    today: () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10),   // 日本時間。1日の対戦は翌1時までなので、1時までは前の日
    async recent(chars) { return (await EigoNews.list('battle', 6)).map(p => parse(p, chars)).filter(Boolean) },
    async byUrl(s, chars) {
      const n = parse(await EigoNews.byUrl(s), chars); if (!n) throw new Error('この告知には、対戦の日程の表がありません'); return n;
    }
  };
})();
