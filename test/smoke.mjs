import { newGame, step, command, serialize, deserialize } from '../src/sim/sim.js';
const S = newGame(3);
for (let i = 0; i < 5 * 300 * 3; i++) step(S);
console.log(S.day, S.wicks.length, S.lost, S.wicks.map(w => w.st), S.heart, S.despair);
const s = serialize(S); const R = deserialize(s); for (let i = 0; i < 100; i++) step(R);
console.log('save bytes', s.length);
