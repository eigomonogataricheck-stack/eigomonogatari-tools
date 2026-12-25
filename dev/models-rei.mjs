// 操作AIと相性AIの動く例: node 例_対戦AI.mjs(ほかのファイルと同じフォルダに置く)
import { readFileSync } from 'node:fs';
import init, { Op } from './op_fast.js';
const file = (n) => readFileSync(new URL('./' + n, import.meta.url));
const ATTR = ['火', '水', '風'], TYPES = ['none', 'atk_up', 'multi_attack', 'all_attack', 'shield', 'heal', 'revive', 'color_change', 'shorten', 'delay', 'cover', 'cover_leader'];

/* 例のデッキ。チームAは攻撃が少し高い */
const chara = (attr, power) => ({ name: attr, attrs: [attr], cost: 30, hp: 4000, power, skill: { name: '味方の攻撃力+50%', turn: 2, effects: [{ type: 'atk_up', bonus: 0.5, scope: 'team', turns: 2 }] } });
const team = (t, power) => ({ players: [1, 2, 3, 4, 5].map((n) => ({ id: t + n, name: t + n, level: '難関大学', self_mode: true, cpu: false, deck: ['火', '水', '風', '火', '水'].map((a) => chara(a, power)) })) });
const teams = { A: team('A', 3000), B: team('B', 2500) };

/* 操作AI: 20試合の平均 */
await init({ module_or_path: file('op_fast_bg.wasm') });
for (const f of ['op_v5.json', 'op_w31.json']) {
  const op = new Op(file(f).toString('utf8'));
  let sum = 0;
  for (let seed = 1; seed <= 20; seed++) sum += JSON.parse(op.play_batch(JSON.stringify({ setup: { rules: { count_step: 1, damage_rand: [0.9, 1.1], damage_rounding: 'none', max_turns: 40, seed }, teams } }))).pA;
  console.log(f, 'チームAのランク点の平均', sum / 20);
}

/* 相性AI: 1体を13個の数字にする */
const mask = (L) => (L || []).reduce((m, a) => m | (1 << ATTR.indexOf(a)), 0);
function encode(c) {
  const e = c.skill && c.skill.effects[0]; if (!e) return [c.cost, mask(c.attrs), c.hp, c.power, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const pct = e.bonus ?? e.cut ?? e.rate ?? e.hp_rate, amount = pct != null ? pct * 100 : e.hits ?? e.amount ?? 0;
  const scope = e.scope === 'self' ? 0 : e.scope === 'leader' ? 3 : e.attr ? 2 : 1;
  return [c.cost, mask(c.attrs), c.hp, c.power, c.skill.turn, TYPES.indexOf(e.type === 'cover' && e.to_leader ? 'cover_leader' : e.type), scope, ATTR.indexOf(e.attr) + 1, ATTR.indexOf(e.vs_attr) + 1, amount, e.turns ?? 1, mask(e.to), e.to_leader ? 1 : 0];
}
const x = Int16Array.from([...teams.A.players, ...teams.B.players].flatMap((p) => p.deck.flatMap(encode)), (v) => Math.max(-32768, Math.min(32767, Math.round(v))));
const ctx = Float32Array.of(150 / 500, 1, 0, 0, 0, 0, 0, 0);   // コスト上限150、縛りは「全」
const w = (await WebAssembly.instantiate(file('deckpick-fast.wasm'), {})).instance.exports, bin = file('deckpick-model.bin');
const weights = new Float32Array(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)), pw = w.alloc(bin.length);
new Float32Array(w.memory.buffer, pw, weights.length).set(weights);
if (w.nn_init(pw, weights.length) !== 1) throw new Error('重みの形が合いません');
const px = w.alloc(x.byteLength), pc = w.alloc(ctx.byteLength), po = w.alloc(4);
new Int16Array(w.memory.buffer, px, x.length).set(x); new Float32Array(w.memory.buffer, pc, 8).set(ctx);
w.nn_run(px, pc, 1, po);
console.log('相性AI チームAの見込みのランク点', new Float32Array(w.memory.buffer, po, 1)[0].toFixed(3));
