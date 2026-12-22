import { GOODS, GOOD_IDS } from '../src/data/goods.js';
import { BUILDINGS } from '../src/data/buildings.js';
import { RECIPES } from '../src/data/recipes.js';
import { TECHS, TECH_IDS } from '../src/data/techs.js';
let errs = [];
const bad = (m) => errs.push(m);
for (const t of Object.values(TECHS)) { t.req.forEach(r => TECHS[r] || bad(`tech ${t.id} req ${r}`)); Object.keys(t.cost).forEach(g => GOODS[g] || bad(`tech ${t.id} cost ${g}`)); }
for (const b of Object.values(BUILDINGS)) { if (b.tech && !TECHS[b.tech]) bad(`building ${b.id} tech ${b.tech}`); Object.keys(b.cost).forEach(g => GOODS[g] || bad(`building ${b.id} cost ${g}`)); }
for (const r of Object.values(RECIPES)) { if (!BUILDINGS[r.b]) bad(`recipe ${r.id} b ${r.b}`); if (r.tech && !TECHS[r.tech]) bad(`recipe ${r.id} tech ${r.tech}`); [...Object.keys(r.in), ...Object.keys(r.out)].forEach(g => GOODS[g] || bad(`recipe ${r.id} good ${g}`)); }
// producibility closure for each fork choice
const excl = {}; for (const t of Object.values(TECHS)) if (t.excl) (excl[t.excl] ||= []).push(t.id);
function closure(banned) {
  const have = new Set(['timber', 'stone', 'reed', 'berry']), tech = new Set();
  const buildable = b => (!b.tech || tech.has(b.tech)) && Object.keys(b.cost).every(g => have.has(g));
  let changed = true;
  while (changed) {
    changed = false;
    const add = (s, x) => { if (!s.has(x)) { s.add(x); changed = true; } };
    for (const b of Object.values(BUILDINGS)) if (buildable(b)) { if (b.kind === 'gather') { add(have, b.out); for (const g in b.by || {}) add(have, g); }
      for (const r of Object.values(RECIPES)) if (r.b === b.id && (!r.tech || tech.has(r.tech)) && Object.keys(r.in).every(g => have.has(g))) Object.keys(r.out).forEach(g => add(have, g)); }
    for (const t of Object.values(TECHS)) if (!tech.has(t.id) && !banned.has(t.id) && t.req.every(r => tech.has(r)) && Object.keys(t.cost).every(g => have.has(g)) && (!t.anyCap || [...tech].filter(x => TECHS[x].capstone).length >= t.anyCap)) add(tech, t.id);
  }
  return { have, tech };
}
const groups = Object.values(excl);
for (let mask = 0; mask < 1 << groups.length; mask++) {
  const banned = new Set(groups.map((g, i) => g[(mask >> i & 1) ? 0 : 1]));
  const { have, tech } = closure(banned);
  const missT = TECH_IDS.filter(t => !banned.has(t) && !tech.has(t));
  const missG = GOOD_IDS.filter(g => !have.has(g) && g !== 'cogheart');
  if (missT.length || missG.length) bad(`fork ${[...banned]} unreachable tech:${missT} goods:${missG}`);
}
// uses & routes per good
const uses = {}, routes = {};
for (const g of GOOD_IDS) { uses[g] = new Set(); routes[g] = new Set(); }

for (const r of Object.values(RECIPES)) { for (const g in r.in) uses[g].add('recipe:' + r.id); for (const g in r.out) routes[g].add(r.id); }
for (const b of Object.values(BUILDINGS)) { for (const g in b.cost) uses[g].add('build:' + b.id); if (b.light?.fuel && b.light.fuel !== 'fuel') uses[b.light.fuel].add('light:' + b.id); if (b.kind === 'gather') { routes[b.out].add(b.id); for (const g in b.by || {}) routes[g].add(b.id); } }
for (const t of Object.values(TECHS)) for (const g in t.cost) uses[g].add('tech:' + t.id);
const { EXTRA_USES, STAGES } = await import('../src/data/world.js').catch(() => ({ EXTRA_USES: {}, STAGES: [] }));
for (const [g, l] of Object.entries(EXTRA_USES)) l.forEach(u => uses[g].add(u));
for (const s of STAGES) for (const g in s.cost) uses[g].add('dawn:' + s.name);
for (const g of GOOD_IDS) if (uses[g].size < 3) bad(`good ${g} only ${uses[g].size} uses: ${[...uses[g]]}`);
const multi = GOOD_IDS.filter(g => !GOODS[g].raw && routes[g].size >= 2).length;
const refined = GOOD_IDS.filter(g => !GOODS[g].raw).length;
console.log(`goods ${GOOD_IDS.length} (raw ${GOOD_IDS.length - refined}, refined ${refined}, refined with 2+ routes ${multi}); recipes ${Object.keys(RECIPES).length}; buildings ${Object.keys(BUILDINGS).length}; techs ${TECH_IDS.length} (pct ${Object.values(TECHS).filter(t => t.pct).length}); forks ${groups.length}`);
if (errs.length) { console.log(errs.join('\n')); process.exit(1); } else console.log('DATA OK');
