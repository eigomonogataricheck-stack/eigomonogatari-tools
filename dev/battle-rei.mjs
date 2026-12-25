// 対戦の土台の動く例: node 例_対戦.mjs(battle-engine.js と同じフォルダに置く)
import { createRequire } from 'node:module';
const { Battle } = createRequire(import.meta.url)('./battle-engine.js');
const chara = (i, attr) => ({ name: attr + i, attrs: [attr], cost: 30, hp: 4000, power: 2500, skill: { name: '味方の攻撃力+50%', turn: 2, effects: [{ type: 'atk_up', bonus: 0.5, scope: 'team', turns: 2 }] } });
const team = (t, attr) => ({ players: [1, 2, 3, 4, 5].map((n) => ({ id: t + n, level: '難関大学', self_mode: true, deck: [1, 2, 3, 4, 5].map((i) => chara(i, attr)) })) });
const b = new Battle({ rules: { seed: 7 }, teams: { A: team('A', '水'), B: team('B', '風') } });
while (!b.finished) {
  const players = {};
  for (const p of b.all_players) players[p.id] = { correct: true, answer_code: 1, use_skill: true };
  const log = b.step({ players });
  console.log(`${log.turn}ターン目`, log.events.filter((e) => e.kind === 'attack').length, '回の攻撃');
}
console.log(b.result);
