// State creation, shared queries and the public command API. No DOM, no Math.random: bots run exactly this.
import { GOODS, GOOD_IDS } from '../data/goods.js';
import { BUILDINGS } from '../data/buildings.js';
import { RECIPES } from '../data/recipes.js';
import { TECHS } from '../data/techs.js';
import { STAGES, DISCOVERIES, NAMES, TRAITS } from '../data/world.js';
import { generate, N, idx, T, NODE, BIOMES } from './map.js';
import { rand, randInt, pick } from './rng.js';
import { Paths } from './path.js';
import { K, SEASONS } from './tuning.js';

export const RECIPES_BY_B = {};
for (const r of Object.values(RECIPES)) (RECIPES_BY_B[r.b] ||= []).push(r);
export const DISC = Object.fromEntries(DISCOVERIES.map(d => [d.id, d]));
const TRAIT_IDS = Object.keys(TRAITS);

export function newGame(seed = 1, opts = {}) {
  const S = {
    v: 1, seed, rng: seed | 0, tick: 0, t: 0, day: 1, nextId: 1,
    opts: { pressure: 1, mutators: [], ...opts },
    buildings: [], wicks: [], tech: {}, excl: {}, research: null, rqueue: [], rstore: {}, rprog: {},
    found: {}, secrets: {}, perks: {}, flags: {}, events: [], turns: [], history: [], lostWicks: [],
    policy: { dip: true, rations: false },
    dawn: { stage: 0, work: 0, have: {} },
    dir: { queue: [], quietUntil: 3, active: null, seen: {} },
    heart: 100, despair: 0, soot: 0, scars: 0, flare: 0, festivalDay: -9, deaths: [], wind: 0.6,
    stats: { produced: {}, built: {}, deaths: 0, crises: 0, burned: 0, hand: 0, trips: 0, cable: 0 },
    won: null, lost: null,
  };
  S.map = generate(S, seed);
  S.shroud = new Array(N * N).fill(1);
  S.touched = new Array(N * N).fill(0);
  S.wear = new Array(N * N).fill(0);
  attach(S);
  const c = N / 2;
  const h = addBuilding(S, 'hearth', c - 1, c - 1, true);
  h.inv = { berry: 24, timber: 10 };
  for (let i = 0; i < 4; i++) addWick(S, c - 1 + i, c + 2.5);
  assignHomes(S);
  reveal(S, c, c, 13);
  for (let y = c - 9; y <= c + 9; y++) for (let x = c - 9; x <= c + 9; x++) S.touched[idx(x, y)] = 0;
  log(S, 'story', 'The sun set a little lower today. Nobody has said anything.', 0);
  return S;
}

// Transient, rebuildable caches live under S.x and never reach the save file.
export function attach(S) {
  const x = {
    occ: new Array(N * N).fill(null), byId: new Map(), light: new Float32Array(N * N), gloam: new Uint8Array(N * N),
    lightDirty: true, netDirty: true, nets: [], total: {}, level: 0, claims: new Map(), powered: new Map(),
  };
  Object.defineProperty(S, 'x', { value: x, enumerable: false, writable: true, configurable: true });
  Object.defineProperty(S, 'occ', { value: x.occ, enumerable: false, writable: true, configurable: true });
  const paths = new Paths(S);
  Object.defineProperty(x, 'paths', { value: paths });
  for (const b of S.buildings) link(S, b);
}
function link(S, b) {
  Object.defineProperty(b, 'def', { value: BUILDINGS[b.b], enumerable: false, configurable: true });
  S.x.byId.set(b.id, b);
  for (let y = 0; y < b.def.size; y++) for (let x = 0; x < b.def.size; x++) S.occ[idx(b.x + x, b.y + y)] = b;
}
export function addBuilding(S, type, x, y, done = false) {
  const def = BUILDINGS[type];
  const b = { id: S.nextId++, b: type, x, y, done, build: 0, inv: {}, in: {}, inc: {}, resv: {}, want: def.slots ? Math.min(def.slots, 1) : 0, prio: 1, recipe: null, prog: 0, busy: null, paused: false, keep: 0, auto: false, damage: 0, status: '', fueled: true, drowned: false, workers: 0, placed: S.t };
  const rs = RECIPES_BY_B[type];
  if (rs) b.recipe = rs.find(r => !r.tech || S.tech[r.tech])?.id || null;
  S.buildings.push(b);
  link(S, b);
  S.x.paths.invalidate(); S.x.lightDirty = true; S.x.netDirty = true;
  return b;
}
export function removeBuilding(S, b) {
  for (let y = 0; y < b.def.size; y++) for (let x = 0; x < b.def.size; x++) S.occ[idx(b.x + x, b.y + y)] = null;
  S.buildings.splice(S.buildings.indexOf(b), 1);
  S.x.byId.delete(b.id);
  for (const w of S.wicks) { if (w.job === b.id) w.job = 0; if (w.task && (w.task.to === b.id || w.task.from === b.id || w.task.b === b.id)) w.task = null; }
  S.x.paths.invalidate(); S.x.lightDirty = true; S.x.netDirty = true;
}
export function addWick(S, x, y, automaton = false) {
  const used = new Set(S.wicks.map(w => w.name));
  let name = pick(S, NAMES), n = 2;
  while (used.has(name)) name = pick(S, NAMES) + (n > 3 ? ' ' + n : ''), n++;
  const t1 = pick(S, TRAIT_IDS); let t2 = pick(S, TRAIT_IDS);
  const w = { id: S.nextId++, name: automaton ? 'Cog ' + name : name, tr: automaton ? ['deft'] : t1 === t2 ? [t1] : [t1, t2], x, y, flame: 100, morale: 65, hungry: 0, job: 0, task: null, carry: null, st: 'Looking around', sk: {}, sick: 0, auto: automaton, born: S.day, visited: S.day - 1, fresh: 0, dark: 0, stuck: 0 };
  S.wicks.push(w);
  return w;
}
export const trait = (w, k, d = 1) => { let v = d; for (const t of w.tr) if (TRAITS[t][k] !== undefined) v = k === 'carry' ? v + TRAITS[t][k] : v * TRAITS[t][k]; return v; };

// Every Wick with a bed gets one home: the free bed nearest to where they work.
export function assignHomes(S) {
  const beds = new Map(S.buildings.filter(b => b.done && b.def.housing).map(b => [b, b.def.housing]));
  const hearth = S.buildings[0];
  for (const w of S.wicks) {
    if (w.auto) continue;
    const at = (w.job && S.x.byId.get(w.job)) || hearth;
    let best = null, bv = 1e9;
    for (const [b, n] of beds) { if (!n) continue; // a real house always beats a cot beside the Hearth
      const d = Math.hypot(b.x - at.x, b.y - at.y) + (b === hearth ? 1000 : 0); if (d < bv) bv = d, best = b; }
    w.home = best ? best.id : 0;
    if (best) beds.set(best, beds.get(best) - 1);
  }
}

// How briskly a Wick moves and works: fresh wax from home helps, a wick left untrimmed drags.
export function pace(S, w) {
  if (w.auto) return 1;
  let p = 1;
  if (S.day - (w.visited ?? S.day) > 1) p *= 0.75;
  if ((w.fresh || 0) >= S.day) p *= 1.15;
  return p;
}

export function log(S, type, msg, sev = 1, at = null, key = null) {
  if (key && S.flags['ev_' + key] === S.day) return;
  if (key) S.flags['ev_' + key] = S.day;
  S.events.push({ n: (S.flags.evn = (S.flags.evn || 0) + 1), t: S.t, day: S.day, type, msg, sev, at });
  if (S.events.length > 60) S.events.shift();
}
export function turning(S, msg) { S.turns.push({ day: S.day, msg }); if (S.turns.length > 200) S.turns.shift(); }

export const phase = (S) => S.t % K.day;
export const season = (S) => Math.floor((S.day - 1) / K.seasonDays) % 4;
export const seasonName = (S) => SEASONS[season(S)];
export const isNight = (S) => { const p = phase(S); return p >= K.duskStart + 8 || p < 6; };
export function tidePeak(S, day = S.day) {
  let v = K.tideBase + K.tidePerDay * Math.min(day, 75);
  if (Math.floor((day - 1) / K.seasonDays) % 4 === 3) v += K.tideWinter;
  const a = S.dir.active;
  if (a && a.kind === 'deeptide' && a.day === day) v += K.tideDeep * a.sev;
  for (let i = 0; i < S.dawn.stage; i++) v += STAGES[i].surge * 0.6;
  if (S.dawn.stage < 4 && Object.keys(S.dawn.have).length) v += STAGES[S.dawn.stage].surge * 0.4;
  if (S.secrets.singingStonesActive) v -= 0.6;
  if (S.opts.mutators.includes('deep')) v += 0.35;
  return v * (0.82 + 0.18 * S.opts.pressure);
}
export function tideLevel(S) {
  const p = phase(S);
  if (p < K.duskStart) return p < 12 && S.day > 1 ? tidePeak(S, S.day - 1) * 0.55 * (1 - p / 12) : 0;
  const up = Math.min(1, (p - K.duskStart) / 45);
  const down = p > K.ebbStart ? Math.max(0.55, 1 - ((p - K.ebbStart) / (K.day - K.ebbStart)) * 0.45) : 1;
  return tidePeak(S) * up * down;
}

export function totals(S) {
  const t = S.x.total;
  for (const g of GOOD_IDS) t[g] = 0;
  for (const b of S.buildings) for (const g in b.inv) t[g] += b.inv[g];
  return t;
}
export const sum = (o) => { let s = 0; for (const k in o) s += o[k]; return s; };
export const has = (S, cost) => { const t = S.x.total; for (const g in cost) if ((t[g] || 0) < cost[g] - 1e-6) return false; return true; };
// Upkeep (food, fuel, dipping...) is drawn straight from stores, nearest the Hearth first. Never goes negative.
export function take(S, g, n) {
  let left = n;
  for (const b of S.buildings) {
    if (left <= 1e-9) break;
    const have = (b.inv[g] || 0) - (b.resv[g] || 0);
    if (have <= 0) continue;
    const use = Math.min(have, left);
    b.inv[g] -= use; left -= use;
    if (b.inv[g] < 1e-6) delete b.inv[g];
  }
  S.x.total[g] = Math.max(0, (S.x.total[g] || 0) - (n - left));
  return n - left;
}
export function pay(S, cost) { if (!has(S, cost)) return false; const t = totals(S); for (const g in cost) if (t[g] < cost[g] - 1e-6) return false; for (const g in cost) take(S, g, cost[g]); return true; }
export const FUELS = ['timber', 'peat', 'charcoal', 'oil'];
export function burn(S, amount) {
  let left = amount;
  for (const g of FUELS) {
    if (left <= 0) break;
    const v = GOODS[g].fuel;
    const got = take(S, g, Math.min(S.x.total[g] || 0, left / v));
    left -= got * v;
  }
  S.stats.burned += amount - Math.max(0, left);
  return Math.max(0, left);
}
export const pop = (S) => S.wicks.reduce((a, w) => a + (w.auto ? 0 : 1), 0);
export const housing = (S) => Math.min(K.popCap, S.buildings.reduce((a, b) => a + (b.done && b.def.housing || 0), 0));
export const count = (S, type, doneOnly = true) => S.buildings.reduce((a, b) => a + (b.b === type && (!doneOnly || b.done) ? 1 : 0), 0);
export const center = (b) => [b.x + b.def.size / 2, b.y + b.def.size / 2];

export function reveal(S, cx, cy, r) {
  const r2 = r * r;
  for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(N, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(N, cx + r); x++) {
    const i = y * N + x;
    if (S.shroud[i] && (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 < r2) S.shroud[i] = 0;
  }
}

// ---------------------------------------------------------------- availability
// would this lesson be open once everything in `planned` has been learned?
function ready(S, id, planned) {
  const t = TECHS[id], has = (k) => S.tech[k] || planned.includes(k);
  if (t.relic && !S.found[t.relic]) return false;
  if (t.anyCap && new Set([...Object.keys(S.tech), ...planned].filter(k => TECHS[k]?.capstone)).size < t.anyCap) return false;
  return t.req.every(has);
}
export function queueable(S, id) {
  const t = TECHS[id], planned = [S.research, ...S.rqueue].filter(Boolean);
  if (!t || S.tech[id] || planned.includes(id)) return false;
  if (t.excl && (S.excl[t.excl] || planned.some(k => TECHS[k].excl === t.excl))) return false;
  return ready(S, id, planned);
}
export function techAvailable(S, id) {
  const t = TECHS[id];
  if (!t || S.tech[id]) return false;
  if (t.excl && S.excl[t.excl]) return false;
  if (t.relic && !S.found[t.relic]) return false;
  if (t.anyCap && Object.keys(S.tech).filter(k => TECHS[k].capstone).length < t.anyCap) return false;
  return t.req.every(r => S.tech[r]);
}
export function unlocked(S, def) {
  if (def.unbuildable) return false;
  if (def.secret) return !!S.secrets[def.secret];
  return !def.tech || !!S.tech[def.tech];
}
export const recipesFor = (S, b) => (RECIPES_BY_B[b.b] || []).filter(r => !r.tech || S.tech[r.tech]);
export function grantTech(S, id, how) {
  const t = TECHS[id];
  if (!t || S.tech[id] || (t.excl && S.excl[t.excl])) return false;
  S.tech[id] = true;
  if (t.excl) { S.excl[t.excl] = id; turning(S, 'The town chose ' + t.name + '.'); }
  if (t.capstone) turning(S, 'Raised the knowledge of the ' + t.name + '.');
  for (const b of S.buildings) if (!b.recipe && RECIPES_BY_B[b.b]) b.recipe = recipesFor(S, b)[0]?.id || null;
  if (S.research === id) S.research = null;
  S.rqueue = S.rqueue.filter(q => q !== id && !(TECHS[q].excl && TECHS[q].excl === t.excl));
  if (S.research && TECHS[S.research].excl && TECHS[S.research].excl === t.excl) S.research = null;
  while (!S.research && S.rqueue.length) { const q = S.rqueue.shift(); if (techAvailable(S, q)) S.research = q; }
  log(S, 'tech', (how || 'Learned') + ': ' + t.name, 1);
  S.x.lightDirty = true; S.x.netDirty = true; S.x.paths.invalidate();
  return true;
}

// ---------------------------------------------------------------- placement
export function canPlace(S, type, x, y) {
  const d = BUILDINGS[type];
  if (!d || !unlocked(S, d)) return 'Not yet known';
  if (d.unique && S.buildings.some(b => b.b === type)) return 'Only one can exist';
  let lo = 99, hi = -99;
  for (let j = 0; j < d.size; j++) for (let i = 0; i < d.size; i++) {
    const X = x + i, Y = y + j;
    if (X < 1 || Y < 1 || X >= N - 1 || Y >= N - 1) return 'Off the edge of the world';
    const k = idx(X, Y), tt = S.map.type[k];
    if (S.shroud[k]) return 'Unexplored';
    if (S.occ[k]) return 'Something is already here';
    if (tt === T.CLIFF) return 'Too steep';
    if (tt === T.WATER && !d.bridge && !d.canal) return 'That is water';
    if (d.bridge && tt !== T.WATER) return 'Bridges go over water';
    const n = S.map.node[k];
    if (n && S.map.amt[k] > 0 && (n === NODE.ROCK || n === NODE.TREE || n === NODE.VEIN || n === NODE.SHARD || (!d.drag && (n === NODE.PEAT || n === NODE.SAND || n === NODE.CLAY)))) return 'Clear ground needed';
    if (S.map.pois.some(p => !p.found && p.i === k)) return 'Something old lies here';
    lo = Math.min(lo, S.map.height[k]); hi = Math.max(hi, S.map.height[k]);
  }
  if (!d.drag && hi - lo > 1.3) return 'Ground too uneven';
  if (d.dock) {
    let wet = false;
    for (let j = -1; j <= d.size; j++) for (let i = -1; i <= d.size; i++) { const k = idx(x + i, y + j); if (S.map.type[k] === T.WATER || S.occ[k]?.def.canal) wet = true; }
    if (!wet) return 'A dock needs water or canal beside it';
  }
  return null;
}

// ---------------------------------------------------------------- commands
export function command(S, c) {
  if (S.won && c.type !== 'continue' || S.lost) return { ok: false, why: 'The story is over' };
  const no = (why) => ({ ok: false, why });
  const b = c.id ? S.x.byId.get(c.id) : null;
  switch (c.type) {
    case 'place': {
      const why = canPlace(S, c.b, c.x, c.y);
      if (why) return no(why);
      const d = BUILDINGS[c.b];
      for (let j = 0; j < d.size; j++) for (let i = 0; i < d.size; i++) { const k = idx(c.x + i, c.y + j); if (S.map.node[k] && !d.drag) { S.map.node[k] = 0; S.map.amt[k] = 0; } }
      const nb = addBuilding(S, c.b, c.x, c.y, Object.keys(d.cost).length === 0);
      S.flags.placed = true;
      return { ok: true, id: nb.id };
    }
    case 'demolish': {
      if (!b || b.b === 'hearth') return no('The Hearth cannot be moved');
      const fresh = !b.done || S.t - b.placed < 20;
      const back = {};
      for (const g in b.def.cost) back[g] = (b.done ? b.def.cost[g] : (b.in[g] || 0)) * (fresh ? 1 : 0.5);
      for (const g in b.inv) back[g] = (back[g] || 0) + b.inv[g];
      for (const g in b.in) if (b.done) back[g] = (back[g] || 0) + b.in[g];
      removeBuilding(S, b);
      const h = S.buildings[0];
      for (const g in back) if (back[g] > 0) h.inv[g] = (h.inv[g] || 0) + back[g];
      totals(S);
      return { ok: true, fresh };
    }
    case 'want': if (!b || !b.def.slots) return no('No places here'); b.want = Math.max(0, Math.min(b.def.slots, c.n)); return { ok: true };
    case 'prio': if (!b) return no(''); b.prio = Math.max(0, Math.min(2, c.n)); return { ok: true };
    case 'pause': if (!b) return no(''); b.paused = !b.paused; S.x.lightDirty = true; return { ok: true };
    case 'recipe': if (!b || !recipesFor(S, b).some(r => r.id === c.r)) return no('Unknown recipe'); if (b.recipe !== c.r) { b.recipe = c.r; b.auto = false; } return { ok: true };
    case 'keep': if (!b || !S.tech.standingOrders) return no('Needs Standing Orders'); b.keep = Math.max(0, c.n | 0); return { ok: true };
    case 'auto': if (!b || !S.tech.standingOrders) return no('Needs Standing Orders'); b.auto = !b.auto; return { ok: true };
    case 'unqueue': {
      // dropping the current lesson starts the next; whatever needed the dropped one goes too
      const kept = [];
      for (const q of [S.research, ...S.rqueue]) if (q && q !== c.tech && ready(S, q, kept)) kept.push(q);
      S.research = kept.shift() || null; S.rqueue = kept; return { ok: true };
    }
    case 'reorder': {
      const list = [S.research, ...S.rqueue].filter(Boolean), i = list.indexOf(c.tech), j = i + Math.sign(c.dir);
      if (i < 0 || j < 0 || j >= list.length) return no('');
      [list[i], list[j]] = [list[j], list[i]];
      // a lesson can never come before what it depends on
      for (let k = 0; k < list.length; k++) if (!ready(S, list[k], list.slice(0, k))) return no('It needs what comes before it');
      S.research = list.shift(); S.rqueue = list; return { ok: true };
    }
    case 'research': {
      const t = TECHS[c.tech];
      if (!t) return no('Unknown');
      if (c.queue) {
        if (!queueable(S, c.tech)) return no('Not yet');
        if (!S.research) S.research = c.tech; else S.rqueue.push(c.tech);
        return { ok: true };
      }
      if (!techAvailable(S, c.tech)) return no(t.excl && S.excl[t.excl] ? 'You chose another path' : 'Not yet');
      // keep: the lesson being set aside goes to the front of the queue
      if (c.keep && S.research && S.research !== c.tech) S.rqueue.unshift(S.research);
      S.rqueue = S.rqueue.filter(q => q !== c.tech);
      S.research = c.tech; return { ok: true };
    }
    case 'gather': {
      if (S.x.gloam[c.i]) return no('The night is there');
      const n = S.map.node[c.i];
      if (!n || S.map.amt[c.i] <= 0) return no('Nothing to gather');
      if (S.shroud[c.i]) return no('Unexplored');
      let w = c.wick ? S.wicks.find(v => v.id === c.wick) : null;
      if (!w) w = nearestFree(S, c.i);
      if (!w) return no('Every Wick is busy');
      w.task = { k: 'hand', i: c.i, p: 0, stage: 0, trips: 3 }; w.job = 0;
      return { ok: true, wick: w.id };
    }
    case 'assign': {
      const w = S.wicks.find(v => v.id === c.wick);
      if (!w || !b || !b.def.slots || !b.done) return no('No places here');
      const here = S.wicks.filter(v => v.job === b.id && v !== w);
      if (here.length >= b.def.slots) return no('No places left');
      if (w.job && w.job !== b.id) { const old = S.x.byId.get(w.job); if (old) old.want = Math.max(0, old.want - 1); }
      w.job = b.id; w.task = null; b.want = Math.max(b.want, here.length + 1);
      return { ok: true };
    }
    case 'move': {
      const w = S.wicks.find(v => v.id === c.wick);
      if (!w) return no('');
      if (S.x.gloam[c.i] && !w.auto) return no('The night is there');
      w.job = 0; w.task = { k: 'move', i: c.i, wait: 4 };
      return { ok: true };
    }
    case 'explore': {
      const p = S.map.pois.find(p => p.id === c.poi);
      if (!p || p.found) return no('Nothing more there');
      if (S.x.gloam[p.i]) return no('The night lies over it. Go by day, or light the way.');
      let w = c.wick ? S.wicks.find(v => v.id === c.wick) : null;
      if (!w) w = nearestFree(S, p.i, true);
      if (!w) return no('No Wick can be spared');
      w.job = 0; w.task = { k: 'explore', poi: p.id, p: 0 };
      return { ok: true, wick: w.id };
    }
    case 'scout': {
      const w = c.wick ? S.wicks.find(v => v.id === c.wick) : nearestFree(S, c.i, true);
      if (!w) return no('No Wick can be spared');
      w.job = 0; w.task = { k: 'move', i: c.i, wait: 1 };
      return { ok: true, wick: w.id };
    }
    case 'dip': S.policy.dip = !!c.on; return { ok: true };
    case 'rations': if (!S.tech.rationing) return no('Needs Rationing'); S.policy.rations = !!c.on; return { ok: true };
    case 'festival': {
      if (!S.tech.festival) return no('Needs Lantern Festival');
      if (S.day - S.festivalDay < 3) return no('The town is still sweeping up');
      if (!pay(S, { mead: 8, candle: 12 })) return no('Needs 8 mead and 12 candles');
      S.festivalDay = S.day;
      for (const w of S.wicks) w.morale = Math.min(100, w.morale + 22);
      S.despair = Math.max(0, S.despair - 30);
      let back = 0;
      while (back < 2 && S.lostWicks.length && pop(S) < housing(S)) { const l = S.lostWicks.pop(); const w = addWick(S, N / 2, N / 2 + 2); w.name = l; back++; if (!S.secrets.feastReturn) S.secrets.feastReturn = true; }
      log(S, 'good', back ? 'Lanterns up! ' + back + ' who guttered found their way back.' : 'Lanterns up! Spirits soar.', 1);
      return { ok: true };
    }
    case 'flare': {
      if (S.flare > 0) return no('Already flaring');
      totals(S);
      if ((S.x.total.sunbottle || 0) >= 1) take(S, 'sunbottle', 1);
      else { const f = FUELS.reduce((a, g) => a + (S.x.total[g] || 0) * GOODS[g].fuel, 0); if (f < 24) return no('Needs 24 fuel or a Bottled Sun'); burn(S, 24); }
      S.flare = 80; S.scars++; S.x.lightDirty = true;
      log(S, 'warn', 'The Hearth roars. It will never burn quite as wide again.', 2);
      turning(S, 'Burned the stores in an emergency flare.');
      return { ok: true };
    }
    case 'feast': {
      const eat = {}; let v = 0;
      totals(S);
      for (const g of GOOD_IDS) if (GOODS[g].food && S.x.total[g] > 0) { eat[g] = S.x.total[g] * 0.7; v += eat[g] * GOODS[g].food; }
      if (v < pop(S)) return no('Not enough in the larder for a feast');
      for (const g in eat) take(S, g, eat[g]);
      for (const w of S.wicks) w.morale = Math.min(100, w.morale + 35);
      S.despair = Math.max(0, S.despair - 45);
      log(S, 'good', 'The last feast. The larder is nearly bare, and nobody regrets it yet.', 2);
      turning(S, 'Held a desperate feast.');
      return { ok: true };
    }
    case 'kindle': {
      if (pop(S) > 2) return no('Only when two or fewer remain');
      if (S.scars >= 4) return no('The Hearth has nothing left to give');
      addWick(S, N / 2, N / 2 + 2); addWick(S, N / 2 + 1, N / 2 + 2);
      S.scars++; S.x.lightDirty = true;
      turning(S, 'The Hearth gave of itself to make new Wicks.');
      return { ok: true };
    }
    case 'trade': {
      const a = S.dir.offer;
      if (!a) return no('No visitor');
      if (!pay(S, a.give)) return no('Not enough to trade');
      for (const g in a.get) S.buildings[0].inv[g] = (S.buildings[0].inv[g] || 0) + a.get[g];
      S.dir.offer = null; totals(S);
      return { ok: true };
    }
    case 'continue': S.flags.sandbox = true; S.won = null; return { ok: true };
    default: return no('Unknown order');
  }
}
function nearestFree(S, i, brave = false) {
  const x = i % N, y = (i / N) | 0;
  let best = null, bv = 1e9;
  for (const w of S.wicks) {
    if (w.task && (w.task.k === 'hand' || w.task.k === 'explore')) continue;
    let v = Math.hypot(w.x - x, w.y - y) + (w.job ? 1000 : 0) + (w.carry ? 30 : 0) + (w.task ? 10 : 0);
    if (brave) v /= trait(w, 'scout');
    if (v < bv) bv = v, best = w;
  }
  return best;
}

// ---------------------------------------------------------------- save
export function serialize(S) { return JSON.stringify(S); }
export function deserialize(str) {
  const S = JSON.parse(str);
  if (S.v !== 1) throw new Error('This save is from a different version');
  S.wear ||= new Array(N * N).fill(0);
  attach(S);
  return S;
}
