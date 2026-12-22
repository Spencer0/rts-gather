// Light, the Gloam, and everything that happens when the sun moves.
import { GOODS, GOOD_IDS } from '../data/goods.js';
import { N, T, NODE, idx } from './map.js';
import { K } from './tuning.js';
import { rand } from './rng.js';
import { tideLevel, season, pop, housing, take, burn, totals, log, turning, trait, count, center, reveal, addWick, sum } from './core.js';
import { TRAITS } from '../data/world.js';

export const lightRadius = (S, b) => {
  const l = b.def.light;
  if (!l) return 0;
  let r = l.r;
  if (b.b === 'hearth') r = Math.max(4, r - S.scars * 0.45) + (S.flare > 0 ? 8 : 0);
  return r;
};
export function lightSources(S) {
  const out = [];
  const flarestacks = !!S.tech.flarestacks;
  for (const b of S.buildings) {
    if (!b.done) continue;
    let r = 0, glow = false;
    if (b.def.light) {
      if (b.def.light.fuel && !b.fueled) r = b.b === 'hearth' ? 3 : 0;
      else r = lightRadius(S, b);
      glow = !!b.def.light.glow;
      if (b.def.light.fuel && b.paused) r = 0;
    } else if (flarestacks && (b.b === 'kiln' || b.b === 'smelter' || b.b === 'glasshouse') && b.workers) r = 4;
    if (r > 0) out.push({ x: b.x + b.def.size / 2, y: b.y + b.def.size / 2, r, glow, id: b.id, type: b.b });
  }
  if (S.secrets.warmSlagActive) for (const b of S.buildings) if ((b.inv.slag || 0) >= 30) out.push({ x: b.x + 1, y: b.y + 1, r: 4, id: b.id, type: 'slag' });
  return out;
}
export function computeLight(S) {
  const L = S.x.light; L.fill(0);
  const src = S.x.sources = lightSources(S);
  for (const s of src) {
    const r = s.r;
    for (let y = Math.max(0, Math.floor(s.y - r)); y < Math.min(N, s.y + r); y++) for (let x = Math.max(0, Math.floor(s.x - r)); x < Math.min(N, s.x + r); x++) {
      const d = Math.hypot(x + 0.5 - s.x, y + 0.5 - s.y);
      if (d >= r) continue;
      const v = 1 - d / r, i = y * N + x;
      if (v > L[i]) L[i] = v;
    }
  }
  S.x.lightDirty = false;
  S.x.litWork = S.buildings.some(b => b.done && b.def.slots && b.want && L[idx(b.x + (b.def.size >> 1), b.y + (b.def.size >> 1))] > 0.02);
}

export function wallHeight(S, b) {
  if (!b || !b.def.wall || !b.done) return 0;
  let h = b.def.wall === 0.9 ? 0.9 : b.def.wall === 3 ? 4.5 : 2.2;
  if (S.x.bastion) h += 1.2;
  if (S.perks.wallWise) h += 0.4;
  return h;
}

// The Gloam floods from the world's edge and the night wells, over anything lower than the tide, unless walled or lit.
const queue = new Int32Array(N * N);
export function computeGloam(S) {
  const G = S.x.gloam, L = S.x.level, H = S.map.height, light = S.x.light;
  G.fill(0);
  let tail = 0;
  S.x.bastion = count(S, 'bastion') > 0;
  if (L > 0.2) {
    const tryAdd = (i) => {
      if (G[i]) return;
      const depth = L - H[i];
      if (depth <= 0) return;
      const b = S.occ[i];
      if (b && b.def.wall && H[i] + wallHeight(S, b) >= L) return;
      if (light[i] > 0.02 + 0.055 * Math.max(0, depth - 1)) return;
      G[i] = 1; queue[tail++] = i;
    };
    for (let k = 0; k < N; k++) { tryAdd(k); tryAdd((N - 1) * N + k); tryAdd(k * N); tryAdd(k * N + N - 1); }
    for (const w of S.map.wells) { tryAdd(w); tryAdd(w + 1); tryAdd(w + N); }
    for (let head = 0; head < tail; head++) {
      const i = queue[head], x = i % N;
      if (x > 0) tryAdd(i - 1);
      if (x < N - 1) tryAdd(i + 1);
      if (i >= N) tryAdd(i - N);
      if (i < N * N - N) tryAdd(i + N);
    }
    for (let k = 0; k < tail; k++) S.touched[queue[k]] = 1;
  }
  let refuge = null, hi = -1;
  for (const b of S.buildings) {
    let wet = 0;
    const s = b.def.size;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      const i = (b.y + y) * N + b.x + x;
      if (G[i] && !b.def.sky && !(S.tech.stilts && b.def.kind !== 'infra' && L - H[i] < 1.8)) wet++;
    }
    const was = b.drowned;
    b.drowned = wet * 2 >= s * s && !b.def.wall && !b.def.road && !b.def.bridge && !b.def.canal;
    if (b.drowned && !was && b.def.kind !== 'light' && b.done) log(S, 'warn', 'The night has reached the ' + b.def.name + '.', 1, center(b), 'drown_' + b.b);
    if (!b.drowned && b.done && b.def.kind === 'store') { const c = center(b); const h = H[(b.y * N + b.x)]; if (b.b === 'hearth' && hi < 0) { refuge = b; hi = h; } if (h > hi + 1) { refuge = b; hi = h; } }
  }
  S.x.refuge = refuge || S.buildings[0];
}

export function dusk(S) {
  // lamps draw their fuel for the night
  totals(S);
  let dark = 0, total = 0;
  const trim = S.tech.wickTrim ? 0.66 : 1;
  const lamps = S.buildings.filter(b => b.done && b.def.light?.fuel);
  const hx = S.buildings[0];
  lamps.sort((a, b) => Math.hypot(a.x - hx.x, a.y - hx.y) - Math.hypot(b.x - hx.x, b.y - hx.y));
  for (const b of lamps) {
    total++;
    if (b.paused) continue;
    const l = b.def.light, need = l.per * trim;
    if (l.fuel === 'fuel') b.fueled = burn(S, need) < 0.5;
    else {
      b.fuelBank = b.fuelBank || 0;
      if (b.fuelBank < need) { const got = take(S, l.fuel, Math.min(S.x.total[l.fuel] || 0, Math.ceil(need - b.fuelBank))); b.fuelBank += got; }
      b.fueled = b.fuelBank >= need - 1e-6;
      if (b.fueled) b.fuelBank -= need;
    }
    if (!b.fueled) dark++;
  }
  if (dark) log(S, 'warn', dark + ' lamp' + (dark > 1 ? 's' : '') + ' of ' + total + ' had nothing to burn tonight.', 2, null, 'fuel');
  S.x.lightDirty = true;
}

export function dawn(S) {
  totals(S);
  const people = S.wicks.filter(w => !w.auto);
  // homes
  const homes = [];
  for (const b of S.buildings) if (b.done && b.def.housing) for (let i = 0; i < b.def.housing; i++) homes.push(b.id);
  people.forEach((w, i) => w.home = homes[i] || 0);
  // meals: variety matters
  const foods = GOOD_IDS.filter(g => GOODS[g].food);
  const eaten = new Set();
  let hungry = 0, turn = S.day;
  for (const w of people) {
    let need = trait(w, 'food') * (S.policy.rations ? 0.6 : 1);
    for (let tries = 0; tries < foods.length * 2 && need > 0.01; tries++) {
      // prefer prepared food, rotate for variety
      let g = null;
      for (let k = 0; k < foods.length; k++) { const c = foods[(turn + k) % foods.length]; if ((S.x.total[c] || 0) > 0.05 && c !== 'berry' && c !== 'glowcap') { g = c; break; } }
      turn++;
      if (!g) g = (S.x.total.berry || 0) > 0.05 ? 'berry' : (S.x.total.glowcap || 0) > 0.05 ? 'glowcap' : null;
      if (!g) break;
      const v = GOODS[g].food || 0.5;
      const got = take(S, g, Math.min(need / v, S.x.total[g]));
      need -= got * v; eaten.add(g);
      if (got <= 0) break;
    }
    if (need > 0.2) { w.hungry++; w.flame -= 16; hungry++; } else { w.hungry = 0; w.flame = Math.min(S.perks.flameCap ? 130 : 100, w.flame + 28); }
  }
  if (hungry) log(S, 'warn', hungry + ' Wick' + (hungry > 1 ? 's' : '') + ' went without breakfast.', 2, null, 'hunger');
  // cheer
  const mead = take(S, 'mead', Math.min(S.x.total.mead || 0, people.length * 0.12));
  const hasMead = mead >= people.length * 0.08 && people.length > 0;
  // winter warmth
  const cold = S.dir.active?.kind === 'cold' && S.dir.active.until >= S.day;
  let froze = false;
  if (season(S) === 3 || cold) {
    let need = people.length * 0.28 * (cold ? 2.2 : 1) * (S.tech.warmth ? 0.5 : 1);
    if (S.secrets.warmSlag && S.buildings.some(b => (b.inv.slag || 0) >= 30)) need *= 0.3;
    if (burn(S, need) > need * 0.25) { froze = true; for (const w of people) w.flame -= 12; log(S, 'warn', 'The homes are cold. Fuel has run out.', 2, null, 'cold'); }
  }
  // spoilage
  for (const b of S.buildings) {
    if (b.def.keeps) continue;
    for (const g in b.inv) {
      const sp = GOODS[g].spoil;
      if (!sp) continue;
      const lost = b.inv[g] * sp * (season(S) === 3 ? 0.5 : 1) * (b.def.sky ? 0.3 : 1);
      b.inv[g] -= lost;
      if (lost > 0.01) b.inv.rot = Math.min(40, (b.inv.rot || 0) + lost * 0.5);
    }
  }
  // spirit
  const houses = homes.length;
  let avg = 0;
  people.forEach((w, i) => {
    let t = 52 + Math.min(4, eaten.size) * 6 + (hasMead ? 9 * trait(w, 'cheer') : 0) + (eaten.has('cake') ? 6 * trait(w, 'cheer') : 0);
    t += i < houses ? 6 : -18;
    t -= S.soot * 22 + (w.hungry ? 18 + w.hungry * 6 : 0) + (S.policy.rations ? 9 : 0) + (froze ? 14 : 0);
    t -= Math.min(24, S.deaths.filter(d => S.day - d <= 2).length * 6);
    if (S.x.shrine) t += 12;
    if (S.buildings.some(b => b.b === 'mothertree' && b.done)) t += 8;
    w.morale += (Math.max(0, Math.min(100, t)) - w.morale) * 0.35 * trait(w, 'morale');
    w.morale = Math.max(0, Math.min(100, w.morale));
    avg += w.morale;
  });
  avg = people.length ? avg / people.length : 0;
  S.mood = avg;
  S.x.shrine = count(S, 'shrine') > 0;
  if (avg < 34) S.despair += (34 - avg) * 1.1 * (S.tech.lampmothers ? 0.35 : 1) * S.opts.pressure;
  else S.despair -= 14;
  S.despair = Math.max(0, Math.min(100, S.despair));
  if (S.despair > 30) log(S, 'warn', S.despair > 65 ? 'Despair: some are walking toward the dark.' : 'Spirits are failing. The Wicks talk in whispers.', S.despair > 65 ? 3 : 2, null, 'despair');
  if (S.despair > 70 && people.length > 1) {
    const w = people.reduce((a, b) => (b.morale < a.morale ? b : a));
    removeWick(S, w, 'walked out into the night');
  }
  // regrowth
  const se = season(S);
  const { node, amt, type } = S.map;
  for (let i = N + 1; i < N * N - N - 1; i++) {
    const k = node[i];
    if (!k || amt[i] > 0) continue;
    if (k === NODE.TREE) { const near = [i - 1, i + 1, i - N, i + N].some(j => node[j] === NODE.TREE && amt[j] > 0); if (rand(S) < (near ? 0.22 : 0.04) * (S.perks.fastRegrow ? 2 : 1) * (se === 3 ? 0.3 : 1)) amt[i] = 24; }
    else if (k === NODE.BUSH) { if (se !== 3 && rand(S) < 0.6) amt[i] = 14; }
    else if (k === NODE.REEDS) { if (rand(S) < (se === 3 ? 0.15 : 0.45)) amt[i] = 30; }
    else if (k === NODE.BLOOM) { if (se < 2 && rand(S) < 0.8) amt[i] = 12; }
  }
  if (se !== 3) for (let i = N + 1; i < N * N - N - 1; i++) if ((node[i] === NODE.BUSH || node[i] === NODE.BLOOM || node[i] === NODE.REEDS) && amt[i] > 0) amt[i] = Math.min(node[i] === NODE.REEDS ? 30 : 14, amt[i] + 3);
  // secrets that are simply true, found or not
  const stones = S.map.pois.find(p => p.id === 'ringSeven');
  const nearStones = S.buildings.some(b => b.b === 'belltower' && b.done && Math.hypot(b.x + 1 - (stones.i % N), b.y + 1 - ((stones.i / N) | 0)) < 7);
  S.secrets.singingStonesActive = nearStones;
  S.secrets.warmSlagActive = S.buildings.some(b => (b.inv.slag || 0) >= 30);
  // day-cycle bookkeeping
  S.heart = Math.min(100, S.heart + 30);
  S.history.push({ day: S.day, pop: people.length, goods: Math.round(Object.values(S.x.total).reduce((a, b) => a + b, 0)), tech: Object.keys(S.tech).length, lamps: S.buildings.filter(b => b.def.light && b.done).length, mood: Math.round(avg) });
  S.deaths = S.deaths.filter(d => S.day - d <= 3);
}

export function removeWick(S, w, how) {
  const i = S.wicks.indexOf(w);
  if (i < 0) return;
  if (w.task && w.task.k === 'haul') {
    const s = S.x.byId.get(w.task.from), d = S.x.byId.get(w.task.to);
    if (w.task.stage === 0 && s && s.resv[w.task.g]) s.resv[w.task.g] = Math.max(0, s.resv[w.task.g] - w.task.n);
    if (d && d.inc[w.task.g]) d.inc[w.task.g] = Math.max(0, d.inc[w.task.g] - w.task.n);
  }
  S.wicks.splice(i, 1);
  if (!w.auto) {
    S.deaths.push(S.day); S.lostWicks.push(w.name); S.stats.deaths++;
    log(S, 'death', w.name + ' ' + how + '.', 2, [w.x, w.y]);
    turning(S, w.name + ' ' + how + '.');
  }
}
