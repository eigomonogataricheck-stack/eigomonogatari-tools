/* ダメージの式。calculator.js の calculate() / skillState() と同じ順で計算する(同じ事は比べる試験で確かめる)。
   効果を最初に1回だけ読みほどいておくので、2333体を続けて計算できる */
window.Engine = (() => {
  const r = (a, b) => a / b, M = { 火: { 火: r(2, 3), 水: r(1, 3), 風: 1, 火水: 1 / 2, 水風: r(2, 3), 風火: r(5, 6), 全: r(2, 3) }, 水: { 火: 1, 水: r(2, 3), 風: r(1, 3), 火水: r(5, 6), 水風: 1 / 2, 風火: r(2, 3), 全: r(2, 3) }, 風: { 火: r(1, 3), 水: 1, 風: r(2, 3), 火水: r(2, 3), 水風: r(5, 6), 風火: 1 / 2, 全: r(2, 3) }, 火水: { 火: r(5, 6), 水: 1 / 2, 風: r(2, 3), 火水: r(2, 3), 水風: r(7, 12), 風火: 3 / 4, 全: r(2, 3) }, 水風: { 火: r(2, 3), 水: r(5, 6), 風: 1 / 2, 火水: 3 / 4, 水風: r(2, 3), 風火: r(7, 12), 全: r(2, 3) }, 風火: { 火: 1 / 2, 水: r(2, 3), 風: r(5, 6), 火水: r(7, 12), 水風: 3 / 4, 風火: r(2, 3), 全: r(2, 3) }, 全: { 火: r(2, 3), 水: r(2, 3), 風: r(2, 3), 火水: r(2, 3), 水風: r(2, 3), 風火: r(2, 3), 全: r(2, 3) } };
  const SELF = ['自身', '自分'], ANY = ['', '自身', '自分', 'リーダー', '全員', '味方全員', 'すべて', '全', '敵全員'], AT = ['火水', '水風', '風火', '火', '水', '風'];
  const cond = v => { v = String(v ?? ''); return ANY.includes(v) ? '' : AT.find(a => v.includes(a)) || ''; };
  const meet = (cur, req) => !req || cur === '全' || (req.length > 1 ? cur === req : cur.includes(req));
  const KIND = { 攻撃力アップ: 'atk', 連撃: 'hit', 全体攻撃: 'all', シールド: 'cut', かばう: 'cover', 集中: 'cover', かわす: 'cover', 回復: 'heal', 色変: 'col' };
  const comp = ([k, v, who, whoA, t, tA]) => { const w = String(who ?? ''); return { k: KIND[k] || '', n: k, v: k === '色変' ? String(v) : Number(v), pc: Number(v) * 100, own: ANY.includes(w) ? '' : cond(whoA ?? w), opp: cond(tA ?? t), self: SELF.includes(w) || w === 'リーダー', who: w, t: cond(tA ?? t) }; };
  const cutMul = a => { if (!a.length) return 1; a = a.map(v => Math.max(0, Math.min(100, v))).sort((x, y) => y - x); let m = 1; for (let i = 0; i < a.length; i++) m *= 1 - a[i] / 100 * 3 / (2 * (i + 1) + 1); return m; };
  const LV = { 4: 40, 5: 50, 6: 60, 7: 99 }, capOf = (lv, k) => Math.trunc(lv * (1 + .2 * k)), st = (max, lv, c) => { const b = Math.floor(max / 2); return b + Math.floor((max - b) * (c - 1) / (lv - 1)); };
  const fit = c => { if (c.fit == null) { c.fit = 0; for (const lv of [LV[c.L], 99, 60, 50, 40, 30, 20]) if (lv && st(c.b[0], lv, capOf(lv, c.L)) === c.hp && st(c.b[1], lv, capOf(lv, c.L)) === c.pw) { c.fit = lv; break; } } return c.fit; };
  const lb = (c, i, k) => { const top = i ? c.pw : c.hp; if (!c.L || k == null || k >= c.L) return top; const lv = fit(c); return lv ? st(c.b[i], lv, capOf(lv, k)) : Math.round(c.b[i] + (top - c.b[i]) * k / c.L); };
  const NONE = [];
  /* A が B を1回攻撃する。o: sa/sb=スキル, ea/eb=補正, ans, self, lv, buff, cut, ha/hb=味方から借りる効果, la/lb=凸, all5=今の計算機と同じく全体攻撃をいつも×5にする。
     計算機の欄から: pw/hpv=手で入れた Power/HP, aa/ab=手で選んだ属性, hits=追加の連撃, heal=追加の回復, all=全体攻撃 */
  function hit(A, B, o) {
    const ea = (o.sa ? A.e : NONE).concat(o.ha || NONE), eb = (o.sb ? B.e : NONE).concat(o.hb || NONE); let a = o.aa || A.a, b = o.ab || B.a;
    for (const e of ea) if (e.k === 'col' && meet(a, e.own) && meet(b, e.opp)) a = e.v; for (const e of eb) if (e.k === 'col' && meet(b, e.own) && meet(a, e.opp)) b = e.v;
    let atk = 1, hits = 1 + (o.hits || 0), all = !!o.all, cover = false; const cuts = o.cut ? o.cut.slice() : [], heal = o.heal ? o.heal.slice() : [];
    for (const e of ea) { if (!meet(a, e.own) || !meet(b, e.opp)) continue; if (e.k === 'atk') atk *= 1 + e.pc / 100; else if (e.k === 'hit') hits += Math.max(1, Math.floor(e.v)) - 1; else if (e.k === 'all') all = true; }
    for (const e of eb) { if (!meet(b, e.own) || !meet(a, e.opp)) continue; if (e.k === 'cut') cuts.push(e.pc); else if (e.k === 'cover') { cuts.push(e.pc); cover = true; } else if (e.k === 'heal') heal.push(e.pc); }
    const hp0 = (o.hpv ?? lb(B, 0, o.lb)) * (o.eb || 1); let hp = hp0;
    if (heal.length) { const mx = Math.max(hp0, B.hp * (o.eb || 1)), sum = heal.reduce((s, v) => s + mx * Math.max(0, v) / 100, 0), gap = Math.max(0, mx - hp0); hp += Math.floor(Math.min(Math.min(sum, gap) + Math.max(0, sum - gap) * .5, Math.max(0, mx * 2 - hp0))); }
    const x = (o.pw ?? lb(A, 1, o.la)) * o.ans * o.self * (o.ea || 1) * o.lv * (o.buff || 1) * atk * .75 * cutMul(cuts) * (all && (cover || o.all5) ? 5 : 1) * (M[a]?.[b] ?? 1) * hits;
    return { mn: Math.floor(x * .9), mx: Math.floor(x * 1.1), hp, col: a, hits };
  }
  return { comp, hit, lb, meet };
})();
