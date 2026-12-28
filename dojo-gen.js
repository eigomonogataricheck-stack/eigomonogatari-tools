/* 練習場のほかの9人のデッキ作り(画面なし。dojo-ui.js と確かめの docs/対戦の練習場/kumi9.mjs で共用)。
 *   対戦のデッキ選びと同じ探し方を、9人それぞれの席でする: その人の席を空けて、新しい試合に強いデッキを直接組むAIが出し(deckpick-calc.js)、操作AIで戦わせて絞る(deckpick-search.js)。量はデッキ選びと同じ
 *   見る試合は新しい LOOK 試合。足りない分は、dojo-kumu.js が図鑑の性能だけから戦わせて学んだデッキの、想像の試合で埋める(実際の対戦の記録は使わない)
 *   G = DojoGen.start({ ROSTER, BY, si, cap, rnd, play([[10デッキ, 乱数]…], 進み具合)→A側の点, signal })
 *     G.fill(強い順 [[デッキ, 良さ]…], n) → 想像の n 試合 [10デッキ]… / G.seat(席, 試合の一覧(古い順), 今決まっている10席, 進み具合) → [[デッキ, 測り直した点]…](高い順)
 *   DojoGen.pick(強い順 [[デッキ, 良さ]…], rnd) … 強い物ほど選ばれやすく1つ */
(function (root) {
  "use strict";
  const LOOK = 16, ASK = { scenes: 1000, sec: 90, n: 40 }, PLAN = { games: 200, first: 12, gen: 8, last: 1, check: 16, more: 0, ranges: [], line: -Infinity };   // 1人も選べないと困るので、下限なしで一番良い物を採る。n = 戦わせるのは上から first 個なので、それが入る数。sec は、試合中に少ない係で探しても場面の数(scenes)に届く長さ
  const TURN = [[0, 99], [1, 2], [1, 3], [3, 5], [3, 8]], SHORT = 0.15;   // TURN = 枠ごとに候補にするスキルのターン(デッキ選びと同じ)
  const like = (a, b) => a.filter((id) => b.includes(id)).length >= 4;
  function pick(L, rnd) { const w = L.map(([, v]) => Math.exp((v - L[0][1]) / SHORT)); let t = rnd() * w.reduce((a, x) => a + x, 0); for (let i = 0; i < L.length; i++) { t -= w[i]; if (t < 0) return L[i][0].slice(); } return L[0][0].slice(); }
  function start({ ROSTER, BY, si, cap, rnd, play, signal }) {
    const [sh, allow] = Dojo.SH[si], use = ROSTER.filter((c) => c.cost > 0 && c.cost <= cap && (!allow || c.attrs.some((a) => allow.includes(a)))), can = new Set(use.map((c) => c.id));
    const quick = new Set(use.filter((c) => c.sk && c.sk.effects.some((e) => e.type === "shorten")).map((c) => c.id)), fast = (d) => d.filter((id) => quick.has(id)).length;   // 短縮のキャラ。1デッキ1体、1組1人まで
    const any = (a) => a[Math.floor(rnd() * a.length)], hp = (c) => c.lhp || Math.round(c.hp * 1.6), pw = (c) => c.lpw || Math.round(c.pw * 1.6), full = (d) => d && d.length === 5 && d.every((id) => id != null);
    const chars = ROSTER.map((r) => ({ id: r.id, cost: r.cost, leg: r.r === "伝", x: DeckpickCalc.encode({ cost: r.cost, attrs: r.attrs, hp: hp(r), power: pw(r), skill: r.sk || null }) }));
    const slots = (plain) => TURN.map(([a, b]) => { const L = use.filter((c) => !(plain && quick.has(c.id))), S = L.filter((c) => { const t = c.sk?.turn ?? 0; return t >= a && t <= b; }); return (S.length ? S : L).map((c) => c.id); }), S0 = slots(false), S1 = slots(true);
    const fine = (d) => d.length === 5 && new Set(d).size === 5 && d.every((id) => can.has(id)) && Dojo.cost(d, BY) <= cap && d.filter((id) => BY.get(id).r === "伝").length <= 1 && fast(d) <= 1;
    const mates = (all, p) => all.filter((d, i) => i !== p && (i < 5) === (p < 5) && full(d));
    const fits = (d, p, all) => { const M = mates(all, p); return fine(d) && !M.some((m) => like(m, d)) && !(fast(d) && M.some(fast)) && !all.some((m, i) => i !== p && m && m.join() === d.join()); };
    const ask = (games, plain, on, sig) => DeckpickCalc.propose({ ...ASK, sh, cap, chars, mine: {}, allow: plain ? S1 : S0, games, signal: sig || signal }, on);
    /* 1試合ぶんの10席を、候補から引く */
    function table(draw) { const all = Array(10).fill(null); for (let p = 0; p < 10; p++) { let d = null; for (let t = 0; t < 60; t++) { const e = draw(); d = d || e; if (e && fits(e, p, all)) { d = e; break; } } all[p] = d; } return all; }
    const memo = Array.from({ length: 10 }, () => ({ d: {} }));   // 席ごとに、戦わせた試合の点を覚える。次の試合でも同じ試合の分は使い回す
    const bank = [new Map(), new Map()];   // 組ごとに、先に作った人の候補 [デッキ → 相性AIの点]。同じ相手と戦う味方の候補も比べるので、1人あたりの探す量は少なくて済む
    /* 相手は新しい試合のまま、味方は、もうデッキが決まった人だけ次のデッキに替えて見る。前の試合の味方だけに合わせると、全員が味方頼みの補助のデッキを選び、5人そろうと弱い */
    /* near = 似たデッキを避けて見る10席(試合中は、変えるか決まっていない人の今のデッキも入れる)。sig = この席だけを止める */
    async function seat(p, hist, all, on, near = all, sig) {
      const games = hist.slice(-LOOK).map((d) => ({ d: d.map((x, k) => (k === p ? [] : (k < 5) === (p < 5) && full(all[k]) ? all[k] : x)), seat: p })).filter((g) => g.d.every((x, k) => k === p || full(x))), plain = mates(near, p).some(fast), ok = (d) => fits(d, p, near);
      const B = bank[p < 5 ? 0 : 1], own = await ask(games, plain, (v) => on && on(0.4 * v), sig), had = new Set(own.map((x) => x.ids.join())), found = [...own, ...[...B].filter(([k]) => !had.has(k)).map(([k, score]) => ({ ids: k.split(",").map(Number), score }))].sort((a, b) => b.score - a.score), seeds = found.map((x) => x.ids).filter(ok), good = [...new Set(seeds.flat())]; if (!seeds.length) return [];
      for (const x of own.slice(0, 20)) { B.delete(x.ids.join()); B.set(x.ids.join(), x.score); } for (const k of [...B.keys()].slice(0, -60)) B.delete(k);
      const m = memo[p]; m.d = Object.fromEntries(Object.entries(m.d).sort((a, b) => b[1].t - a[1].t).slice(0, 60));
      const T = await DeckpickSearch.run({ games, seeds, ok, ai: new Map(found.map((x) => [x.ids.join(), x.score])), memo: m, rnd, plan: PLAN, ...DeckpickSearch.moves({ BY, cap, good, everyone: [...can].filter((id) => !(plain && quick.has(id))), can: null, rnd }), play: (J, full, tick) => play(J, tick, sig, full), on: (_, v) => on && on(0.4 + 0.6 * v), turn: null });   // turn: null = 見た目を整えるための試し(枠の流れ)はしない。強さは上がらず、戦わせる試合の半分以上がこれだった
      return T.length ? T[0].rows.map((x) => [x.ids, x.mean]) : [];
    }
    /* 強い順 [[デッキ, 良さ]…] から引いて、想像の n 試合にする */
    const fill = (best, n) => Array.from({ length: n }, () => table(() => pick(best, rnd)));
    return { fill, seat };
  }
  root.DojoGen = { start, pick, LOOK };
})(typeof window !== "undefined" ? window : self);
