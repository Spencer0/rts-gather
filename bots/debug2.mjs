import { play } from './bot.js';
const [profile = 'competent', seed = 3, hours = 6] = process.argv.slice(2);
const { S } = play(profile, +seed, +hours);
const c = {};
for (const b of S.buildings) { const k = b.b + (b.done ? '' : '(site)'); c[k] = (c[k] || 0) + 1; }
console.log(JSON.stringify(c));
const t = S.x.total; console.log(Object.entries(t).filter(e=>e[1]>0).map(([k,v])=>k+':'+(v|0)).join(' '));
console.log('res', S.research, JSON.stringify(S.rstore), Object.keys(S.tech).join());
for (const b of S.buildings) if (['lensworks','mixer','smelter','mine','glasshouse','sifter','mortarpit','papermill','inkworks','study','kiln','dawnwell'].includes(b.b)) console.log(b.b, b.done, 'want', b.want, 'have', b.workers, b.status, b.recipe, JSON.stringify(b.inv), JSON.stringify(b.in), b.drowned?'DROWNED':'', b.damage);
console.log('pop', S.wicks.length, 'idle', S.wicks.filter(w=>w.st.startsWith('Free')).length, 'asleep', S.wicks.filter(w=>w.st.startsWith('Asleep')).length);
