/* 対戦の練習場の計算(画面なし。dojo-ui.js・dojo-worker.js・確かめの docs/対戦の練習場/check.cjs で共用)
 *   席は 0〜9(0〜4 = A1〜A5、5〜9 = B1〜B5)。デッキは [id×5]
 *   Dojo.keeps(席, 前の試合の結果, rnd) → デッキをそのままにするか。デッキを作るのは dojo-gen.js
 *   Dojo.sim(X, decks, seed, BY) → 自動操作どうしの1試合の、A側のランク点 */
(function (root) {
  "use strict";
  const SH = [["全", null], ["火", ["火"]], ["水", ["水"]], ["風", ["風"]], ["火水", ["火", "水"]], ["水風", ["水", "風"]], ["火風", ["火", "風"]]];
  const BANDS = [["低", 150], ["中", 220], ["高", 350], ["超高", 500]], IDS = ["A1", "A2", "A3", "A4", "A5", "B1", "B2", "B3", "B4", "B5"];
  /* デッキをそのままにする割合(前の試合のランク点ごと)。実際の対戦では、隣の試合で5体とも同じ人が約23% */
  const KEEP = { 2: 0.45, 1: 0.35, 0: 0.22, "-1": 0.12, "-2": 0.08 };
  const random = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const cost = (ids, BY) => ids.reduce((a, id) => a + (id == null ? 0 : BY.get(id).cost), 0);
  const bandOf = (cap) => { const i = BANDS.findIndex((x) => cap <= x[1]); return i < 0 ? 3 : i; };
  /* 前の試合の結果 point = {A, B} で、その席の人がデッキをそのままにするか(負けた人ほど変えやすい) */
  const keeps = (p, point, rnd) => rnd() < KEEP[point[p < 5 ? "A" : "B"]];
  const spec = (c) => ({ id: c.id, name: c.n, attrs: c.attrs, cost: c.cost, hp: c.hp, power: c.pw, limit_hp: c.lhp ?? null, limit_power: c.lpw ?? null, skill: c.sk ?? null, limit_break: true, theme: false });
  const player = (p, ids, BY) => ({ id: IDS[p], name: IDS[p], level: "難関大学", self_mode: true, cpu: false, deck: ids.map((id) => spec(BY.get(id))) });
  const setup = (decks, BY) => ({ A: decks.slice(0, 5).map((d, i) => player(i, d, BY)), B: decks.slice(5).map((d, i) => player(5 + i, d, BY)) });
  /* 自動操作どうしで1試合。X.play = 操作AIの部品(wasm/rsim_wasm)の play_batch。手の決め方とまとめ方は、試合の画面・元のプロジェクトと同じ */
  function sim(X, decks, seed, BY, mix) {
    const t = setup(decks, BY);
    const r = JSON.parse(X.play(JSON.stringify({ setup: { rules: { count_step: 1, damage_rand: [0.9, 1.1], damage_rounding: "none", max_turns: 40, seed }, teams: { A: { players: t.A }, B: { players: t.B } } } }))); return mix ? point(r) : r.pA;
  }
  /* 学ぶための点: 勝ち負けに、残った人数の差を混ぜる(勝ち負けだけより少ない試合で強さが分かる)。r = play_batch の答え */
  const point = (r) => r.pA * 0.5 + r.al.reduce((a, n, i) => a + (i < 5 ? n : -n), 0) * 0.2;
  /* 点: 50 = 周りの人が使いそうなデッキの平均と同じ。ランク点が平均0.5良ければ100、0.5悪ければ0 */
  const grade = (v, avg) => Math.round(Math.max(0, Math.min(100, 50 + 25 * (v - avg))));
  root.Dojo = { SH, BANDS, IDS, random, cost, bandOf, keeps, setup, sim, point, grade };
})(typeof window !== "undefined" ? window : self);
