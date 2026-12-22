// Worst-case cost of the simulation on a large late-game town: every step timed, plus the autosave.
import { play } from '../bots/bot.js';
import { step, serialize, deserialize } from '../src/sim/sim.js';
import { writeFileSync } from 'node:fs';
const [seed = '3', day = '72', out] = process.argv.slice(2);
let saved = null;
play('competent', +seed, 8, (S) => { if (S.day === +day) saved = serialize(S); });
if (!saved) throw new Error('the run ended before that day');
const S = deserialize(saved);
if (out) writeFileSync(out, saved);
const t = [];
for (let i = 0; i < 12000 && !S.won && !S.lost; i++) { const a = performance.now(); step(S); t.push(performance.now() - a); }
t.sort((a, b) => a - b);
const q = (p) => t[Math.min(t.length - 1, Math.floor(t.length * p))].toFixed(2);
let a = performance.now(); const text = serialize(S); const save = performance.now() - a;
console.log(`buildings ${S.buildings.length} wicks ${S.wicks.length} steps ${t.length}`);
console.log(`step ms: median ${q(0.5)}  p99 ${q(0.99)}  p99.9 ${q(0.999)}  worst ${t.at(-1).toFixed(2)}`);
console.log(`autosave: ${save.toFixed(2)} ms, ${(text.length / 1024).toFixed(0)} kB`);
