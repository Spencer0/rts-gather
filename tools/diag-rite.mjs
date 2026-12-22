import { play } from '../bots/bot.js';
import { STAGES } from '../src/data/world.js';
import { RECIPES } from '../src/data/recipes.js';
import { BUILDINGS } from '../src/data/buildings.js';
const [profile, seed, hours = '7'] = process.argv.slice(2);
const { S } = play(profile, +seed, +hours);
const st = STAGES[S.dawn.stage];
if (!st || S.won) { console.log(profile, seed, 'done', S.won?.ending); process.exit(); }
console.log(profile, seed, 'stage', S.dawn.stage, 'research', S.research);
const short = Object.entries(st.cost).filter(([g, n]) => (S.dawn.have[g] || 0) < n);
const seen = new Set();
const dig = (g, d) => {
  if (seen.has(g) || d > 3) return; seen.add(g);
  console.log('  '.repeat(d), g, 'stock', Math.floor(S.x.total[g] || 0), 'made', Math.floor(S.stats.produced[g] || 0));
  for (const r of Object.values(RECIPES)) if (r.out[g] && (!r.tech || S.tech[r.tech])) for (const b of S.buildings.filter(b => b.b === r.b)) if (b.recipe === r.id || b.workers) console.log('  '.repeat(d), '   ', b.b, b.recipe, b.workers + '/' + b.want, b.status, b.drowned ? 'DROWNED' : '');
  for (const r of Object.values(RECIPES)) if (r.out[g]) Object.keys(r.in).forEach(i => (S.x.total[i] || 0) < r.in[i] * 2 && dig(i, d + 1));
};
for (const [g, n] of short) { console.log('need', g, n - (S.dawn.have[g] || 0)); dig(g, 1); }
console.log('pop', S.wicks.length, 'free', S.wicks.filter(w => !w.job).length, 'dawnwell', S.buildings.find(b => b.b === 'dawnwell')?.status, S.buildings.find(b => b.b === 'dawnwell')?.workers, S.dawn.work);
for (const b of S.buildings) if (b.b === 'apiary' || b.b === 'press') console.log(b.b, b.x, b.y, b.workers + '/' + b.want, b.status, JSON.stringify(b.inv), 'drowned', b.drowned, 'done', b.done);
