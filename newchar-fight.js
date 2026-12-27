/* 新キャラの評価の計算(画面なし)。属性の縛り×コスト上限ごとに試合を作り、その1席に「そのキャラを必ず入れたデッキ」と「使わないデッキ」を入れて戦わせ、点の差を出す。
 *   試合は、計算のたびに、今いるキャラだけ(足した新キャラは入れない)で作る。その縛りで組めるデッキを、図鑑の性能だけから戦わせて学び(dojo-kumu.js)、それを相手に直接組むAIが勝てるデッキを組み、最新の操作AIで比べて強い物と入れ替える(raise。くり返す)。残った強いデッキだけを並べる。実際の対戦の記録は使わない
 *   作るのは100試合だけで、デッキ探しも候補の比べも最後の点も、その100試合を相手にする。0点の基準は、今いるキャラだけの一番強いデッキ。入れるデッキは、そのキャラ1体だけを決めて(枠は1〜5のどこでも)、残り4体と並びを最初から組む。強いデッキの1体をそのキャラに替えた物は使わない(合うデッキは別)。
 *   基準も、同じ試合・同じ席・同じ量で最初から組む(直接組むAI → 操作AI)。点は、上位3つの平均どうしの差
 *   NewcharFight.run({ id, added(足したキャラの番号。相手にも基準にも使わない), jobs:[[縛りの番号, 上限]…], ROSTER, signal, on(済んだ数+途中, 全部の数), done({si, cap, diff, err(差のぶれ), use:{ids, mean(そのデッキの100試合の平均)}, not:{ids, mean}, sec:[試合を作った秒, 点を出した秒]}か{si, cap, use:null}) })
 *   NewcharFight.plan(キャラ) → そのキャラが出られる [[縛りの番号, 上限]…] */
window.NewcharFight = (() => {
  'use strict';
  const VER = '20261227-at2', CAPS = [150, 200, 250, 300, 350, 400, 450, 500], LEARN = 30, RAISE = 2, ELITE = 16, TURN = [[0, 99], [1, 2], [1, 3], [3, 5], [3, 8]], GAMES = 100, FIRST = 24, NEXT = 12, STEP = [[10, 8], [20, 8], [40, 5], [100, 5]], TOP = 3;   // LEARN = 最初に学ぶ回数(1回200試合)、RAISE = 強いデッキと入れ替える回数、ELITE = 残す強いデッキの数(どれも4体以上は同じでない)、TURN = 枠ごとに候補にするスキルのターン(デッキ選びと同じ)、GAMES = 相手にする試合の数、FIRST = 直接組むAIの答えから試す数、NEXT = 上位を少し変えて足す数、STEP = [何試合目まで戦わせるか, 残す数](4体以上同じ物は1つにして、違う組み方を残す)、TOP = 点を平均する上位の数
  const gone = () => new DOMException('中止しました', 'AbortError');
  /* 計算の係。1試合ずつ配る */
  function crew(ROSTER, signal) {
    const n = Math.max(1, Math.min(15, (navigator.hardwareConcurrency || 4) - 1)), Q = [], ws = [];
    const quit = (e) => { ws.forEach((w) => w.terminate()); Q.splice(0).forEach((j) => j.no(e || gone())); };
    const give = (w) => { if (!w.ok || w.j) return; const j = Q.find((x) => x.next < x.L.length); if (!j) return; w.j = j; w.at = j.next; j.next += j.step; w.postMessage({ games: j.L.slice(w.at, j.next), full: !j.light, mix: j.light }); };
    for (let i = 0; i < n; i++) {
      const w = new Worker('dojo-worker.js?v=' + VER); ws.push(w); w.onerror = () => quit(new Error('計算の係が動きません'));
      w.onmessage = ({ data: r }) => { if (r.err) return quit(new Error(r.err)); if (r.ready) w.ok = true; else { const j = w.j; w.j = null; r.v.forEach((v, k) => { j.out[w.at + k] = v; }); j.fin += r.v.length; if (j.tick) j.tick(r.v.length); if (j.fin === j.L.length) { Q.splice(Q.indexOf(j), 1); j.yes(j.out); } } give(w); };
      w.postMessage({ roster: ROSTER });
    }
    signal.addEventListener('abort', () => quit());
    return { quit, play: (L, tick, light) => new Promise((yes, no) => { if (signal.aborted) return no(gone()); Q.push({ L, tick, light: !!light, step: light ? 5 : 1, yes, no, out: [], next: 0, fin: 0 }); ws.forEach(give); }) };
  }
  /* その上限の強いデッキを学ぶ → { best: 強い順 [[デッキ, 良さ]…], know } */
  async function learn(ROSTER, BY, C, si, cap, know, rounds, signal, tell, per = 200) {
    const rnd = Dojo.random(cap + (Date.now() % 1e6)), w = new Worker('dojo-grow-worker.js?v=' + VER), end = () => w.terminate(); signal.addEventListener('abort', end);
    const ask = (q) => new Promise((yes, no) => { w.onmessage = ({ data: r }) => (r.err ? no(new Error(r.err)) : yes(r)); w.onerror = () => no(new Error('計算の係が動きません')); w.postMessage(q); });
    try {
      let r = await ask({ start: { roster: ROSTER, si, cap, seed: cap, first: null, know } }); if (r.P.length < 10) return null;
      for (let n = 0; n < rounds; n++) { const g = Array.from({ length: per }, () => Kumu.seats(r.P, [], rnd, BY)), v = await C.play(g.map((d) => [d, Math.floor(rnd() * 1e9)]), null, true); r = await ask({ feed: g.map((d, k) => [d, v[k]]) }); if (signal.aborted) throw gone(); tell((n + 1) / rounds); }
      return r;
    } finally { end(); signal.removeEventListener('abort', end); }
  }
  /* 強いデッキほど多く引いて n 試合。同じ組に4体以上同じデッキ・2人目の短縮と、同じ試合に全く同じデッキは入れない(練習場と同じ) */
  const like = (a, b) => a.filter((i) => b.includes(i)).length >= 4;
  const fast = (d, BY) => d.filter((id) => BY.get(id).sk?.effects.some((e) => e.type === 'shorten')).length;
  function deal(best, n, rnd, BY, soft = 0.15) {
    const w = best.map(([, v]) => Math.exp((v - best[0][1]) / soft)), all = w.reduce((a, b) => a + b, 0), draw = () => { let t = rnd() * all; for (let i = 0; i < best.length; i++) if ((t -= w[i]) < 0) return best[i][0]; return best[0][0]; };
    return Array.from({ length: n }, () => { const G = []; for (let p = 0; p < 10; p++) { let d; for (let t = 0; t < 200; t++) { d = draw(); if (!G.some((m, i) => (i < 5) === (p < 5) && (like(m, d) || (fast(d, BY) && fast(m, BY)))) && !G.some((m) => m.join() === d.join())) break; } G.push(d); } return G; });
  }
  const seated = (G) => G.map((d, i) => ({ d: d.map((x, k) => (k === i % 10 ? [] : x)), seat: i % 10 }));
  /* 似た物(4体以上同じ)は1つにまとめ、強い順に n 個。短縮のデッキは1組1人までしか入れないので、6個まで。足りなければ似た物で埋める */
  function pack(L, n, BY) {
    const out = [], rest = []; let q = 0; for (const x of L.slice().sort((a, b) => b[1] - a[1])) { const f = fast(x[0], BY) > 0; if (out.length < n && !out.some((y) => like(y[0], x[0])) && (!f || q < 6)) { out.push(x); if (f) q++; } else if (!f) rest.push(x); }
    return [...out, ...rest.slice(0, Math.max(0, Math.min(n, 12) - out.length))].sort((a, b) => b[1] - a[1]);
  }
  /* 学んだデッキ best を相手に、直接組むAIが勝てるデッキを組む → 最新の操作AIで、今の強いデッキと同じ試合で比べる → 強い物を残し、その集まりで試合を組み直す。RAISE 回くり返す */
  async function raise({ BY, C, sh, cap, best, chars, use, rnd, signal, tell }) {
    const can = new Set(use.map((c) => c.id)), turn = (c) => c.sk?.turn ?? 0, quick = (c) => fast([c.id], BY) > 0, ok = (d) => d.length === 5 && new Set(d).size === 5 && d.every((x) => can.has(x)) && Dojo.cost(d, BY) <= cap && d.filter((x) => BY.get(x).r === '伝').length <= 1 && fast(d, BY) <= 1;
    const slots = (plain) => { const U = plain ? use.filter((c) => !quick(c)) : use; return TURN.map(([a, b]) => { const S = U.filter((c) => turn(c) >= a && turn(c) <= b); return (S.length ? S : U).map((c) => c.id); }); }, S0 = slots(false), S1 = slots(true);
    let E = pack(best.filter((x) => ok(x[0])), ELITE, BY); if (!E.length) return best;
    for (let r = 0; r < RAISE; r++) {
      const found = [], say = (v) => tell((r + v) / RAISE), G = seated(deal(E, 48, rnd, BY, 0.3)), g = seated(deal(E, 24, rnd, BY, 0.3)), base = Math.floor(rnd() * 1e9);
      for (let k = 0; k < 3; k++) found.push(...await DeckpickCalc.propose({ sh, cap, chars, mine: {}, allow: k ? S1 : S0, games: G.slice(k * 16, k * 16 + 16), scenes: 1000, sec: 30, n: 40, signal }, (v) => say((0.3 * (k + v)) / 3)));
      const score = async (L, a, b, from, to) => { let c = 0; const T = g.slice(a, b), v = await C.play(L.flatMap((d) => T.map((x, i) => [x.d.map((m, k) => (k === x.seat ? d : m)), base + a + i])), () => say(from + ((to - from) * ++c) / (L.length * T.length))); return L.map((_, k) => T.reduce((s, x, i) => s + (x.seat < 5 ? 1 : -1) * v[k * T.length + i], 0)); };
      const news = pack(found.map((x) => [x.ids, x.score]).filter((x) => ok(x[0]) && !E.some((e) => e[0].join() === x[0].join())), 30, BY).map((x) => x[0]), s1 = news.length ? await score(news, 0, 8, 0.3, 0.5) : [];
      const go = news.map((d, i) => [d, s1[i]]).sort((a, b) => b[1] - a[1]).slice(0, 12), all = [...E.map((x) => x[0]), ...go.map((x) => x[0])], old = await score(E.map((x) => x[0]), 0, 8, 0.5, 0.6), s2 = await score(all, 8, 24, 0.6, 1);   // 新しい候補は8試合で半分に絞り、残りと今の強いデッキを同じ24試合で比べる
      E = pack(all.map((d, i) => [d, ((i < E.length ? old[i] : go[i - E.length][1]) + s2[i]) / 24]), ELITE, BY);
    }
    return E;
  }
  const plan = (c) => Dojo.SH.flatMap(([, allow], si) => (!allow || c.attrs.some((a) => allow.includes(a)) ? CAPS.filter((cap) => cap >= c.cost + 60).map((cap) => [si, cap]) : []));
  async function run({ id, added = [], jobs, ROSTER, signal, on, done }) {
    const BY = new Map(ROSTER.map((r) => [r.id, r])), C = crew(ROSTER, signal), rnd = Dojo.random(id + (Date.now() % 1e6));
    const now = ROSTER.filter((c) => c.id !== id && !added.includes(c.id)), chars = ROSTER.map((r) => ({ id: r.id, cost: r.cost, leg: r.r === '伝', x: DeckpickCalc.encode({ cost: r.cost, attrs: r.attrs, hp: r.lhp || Math.round(r.hp * 1.6), power: r.lpw || Math.round(r.pw * 1.6), skill: r.sk || null }) }));
    const turn = (c) => c.sk?.turn ?? 0;
    try {
      for (const [n, [si, cap]] of jobs.entries()) {
        const [sh, allow] = Dojo.SH[si], t0 = performance.now(), L = await learn(now, BY, C, si, cap, null, LEARN, signal, (v) => on(n + 0.2 * v, jobs.length)); if (!L) { done({ si, cap, use: null }); continue; }
        const others = now.filter((c) => c.cost > 0 && c.cost <= cap && (!allow || c.attrs.some((a) => allow.includes(a)))), E = await raise({ BY, C, sh, cap, best: L.best, chars, use: others, rnd, signal, tell: (v) => on(n + 0.2 + 0.45 * v, jobs.length) });
        const test = seated(deal(E, GAMES, rnd, BY, 0.3)), t1 = performance.now();
        const tell = (v) => on(n + 0.65 + 0.35 * v, jobs.length); let fin = 0;
        /* 探し方は2つとも同じ量。use = そのキャラを必ず入れる。基準の側は、相手を強くした時に見つかった上位も候補に入れる */
        const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length, good = (a, b) => avg(b.v) - avg(a.v), kinds = (L, n) => { const out = []; for (const x of L) if (out.length < n && !out.some((y) => like(y.ids, x.ids))) out.push(x); return out; };   // L は良い順。似た物(4体以上同じ)は1つだけ
        const fits = (k) => { const S = others.filter((c) => turn(c) >= TURN[k][0] && turn(c) <= TURN[k][1]); return (S.length ? S : others).map((c) => c.id); };
        /* L のデッキを to 試合目まで戦わせる。どのデッキも同じ試合・同じ乱数。v = 試合ごとの点 */
        const fight = async (L, to) => {
          const J = [], who = []; for (const x of L) for (let i = x.v.length; i < to; i++) { const g = test[i]; J.push([g.d.map((d, k) => (k === g.seat ? x.ids : d)), 7e8 + i]); who.push([x, i, g.seat < 5 ? 1 : -1]); }
          if (J.length) (await C.play(J, () => tell(0.4 + 0.6 * Math.min(0.99, ++fin / 2100)))).forEach((p, k) => { const [x, i, sgn] = who[k]; x.v[i] = sgn * p; });
        };
        const side = (use) => {
          const can = new Set([...(use ? [id] : []), ...others.map((c) => c.id)]);
          const ok = (d) => d.length === 5 && d.includes(id) === use && new Set(d).size === 5 && d.every((x) => can.has(x)) && Dojo.cost(d, BY) <= cap && d.filter((x) => BY.get(x).r === '伝').length <= 1 && fast(d, BY) <= 1;
          return {
            /* 直接組むAI(番号でなく性能で見る)に5回聞く。入れる側は、そのキャラを1〜5枠目に1回ずつ置く。相手のデッキは毎回100試合の全部を渡し、そのまま使う試合は20ずつずらして全部にあてる */
            async ask() {
              const lists = [], cand = [0, 1, 2, 3, 4].map(fits), key = new Set();
              for (let i = 0; i < 5; i++) { const R = await DeckpickCalc.propose({ sh, cap, chars, mine: {}, allow: cand.map((A, k) => (use && k === i ? [id] : A)), games: [...test.slice(i * 20), ...test.slice(0, i * 20)], scenes: 500, sec: 20, n: 40, signal }, (v) => tell(0.2 * ((use ? 0 : 1) + (i + v) / 5))).catch((e) => { if (!/組めません/.test(e.message)) throw e; return []; }); lists.push(R.filter((x) => ok(x.ids))); }   // その枠に置くと組めない時は空
              const L = lists.flatMap((R) => kinds(R, 6)).sort((a, b) => b.score - a.score), all = [...(use ? [] : E.slice(0, 6).map((x) => ({ ids: x[0] })).filter((x) => ok(x.ids))), ...kinds(L, FIRST), ...L];   // 違う組み方を先に取り、足りなければ似た物で埋める
              this.seeds = all.map((x) => x.ids).filter((d) => !key.has(d.join()) && key.add(d.join())).slice(0, FIRST); return this.seeds.length > 0;
            },
            /* 少ない試合から始めて絞る → 100試合全部で戦わせた上位 TOP 個 */
            async find() {
              const mv = DeckpickSearch.moves({ BY, cap, good: [...new Set(this.seeds.flat())], everyone: [...can], can: null, rnd }), seen = new Set(this.seeds.map((d) => d.join())); let L = this.seeds.map((ids) => ({ ids, v: [] }));
              for (const [r, [to, keep]] of STEP.entries()) {
                await fight(L, to); L = kinds(L.sort(good), keep);
                if (!r) for (let t = 0, m = 0; t < 200 && m < NEXT; t++) {   // 上位4つの入れ替え・混ぜ合わせを足す
                  const a = L[Math.floor(rnd() * Math.min(4, L.length))].ids, b = L[Math.floor(rnd() * L.length)].ids, d = rnd() < 0.6 ? mv.change(a) : a.map((v, k) => (rnd() < 0.5 ? v : b[k]));
                  if (d && ok(d) && !seen.has(d.join())) { seen.add(d.join()); L.push({ ids: d, v: [] }); m++; }
                }
              }
              return L.slice(0, TOP);
            },
          };
        };
        const A = side(true), B = side(false); if (!others.length || !(await A.ask()) || !(await B.ask())) { done({ si, cap, use: null }); continue; }
        const [ka, kb] = await Promise.all([A.find(), B.find()]), m = Math.min(ka.length, kb.length), mean = (L) => test.map((_, i) => avg(L.slice(0, m).map((x) => x.v[i]))), pa = mean(ka), pb = mean(kb), D = pa.map((x, i) => x - pb[i]), diff = avg(D);   // 上位どうしの差。同じ100試合・同じ乱数
        done({ si, cap, diff, err: Math.sqrt(avg(D.map((x) => (x - diff) ** 2)) / GAMES), use: { ids: ka[0].ids, mean: avg(ka[0].v) }, not: { ids: kb[0].ids, mean: avg(kb[0].v) }, sec: [(t1 - t0) / 1000, (performance.now() - t1) / 1000] });
      }
    } finally { C.quit(); }
  }
  return { run, plan, CAPS };
})();
