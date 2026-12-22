import { play } from './bot.js';
const [profile = 'competent', seed = 3, hours = 1] = process.argv.slice(2);
const { S } = play(profile, +seed, +hours);
console.log(S.turns.slice(-12));
const c = {};
for (const b of S.buildings) { const k = b.b + (b.done ? '' : '(site)'); c[k] = (c[k] || 0) + 1; }
console.log(c);
for (const b of S.buildings) if (b.def.slots || !b.done || b.def.kind === 'store') console.log(b.b, b.done, 'want', b.want, 'have', b.workers, b.status, b.recipe || '', 'inv', JSON.stringify(b.inv, (k, v) => typeof v === 'number' ? +v.toFixed(1) : v), 'in', JSON.stringify(b.in), 'resv', JSON.stringify(b.resv), b.drowned ? 'DROWNED' : '');
for (const w of S.wicks) console.log(w.name, w.job && S.x.byId.get(w.job)?.b, w.st, w.task?.k, Math.round(w.x), Math.round(w.y), w.flame | 0);
