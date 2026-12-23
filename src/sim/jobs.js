// What every Wick does, tick by tick: walking, gathering, hauling, building, exploring, sleeping.
import { GOODS } from '../data/goods.js';
import { N, NODE, NODE_GOOD, NODE_NAMES, T, idx, BIOMES } from './map.js';
import { K, SEASONS } from './tuning.js';
import { rand } from './rng.js';
import { trait, center, phase, season, log, turning, sum, totals, take, reveal, grantTech, pace, assignHomes, addWick, pop, housing, DISC, recipesFor } from './core.js';
import { STAGES, BARKS } from '../data/world.js';

const tileOf = (w) => Math.min(N - 1, Math.max(0, w.y | 0)) * N + Math.min(N - 1, Math.max(0, w.x | 0));

// Move toward a footprint (goal tile + size). Returns true on arrival.
// ---------------------------------------------------------------- fear of the night
const onStilts = (S, i) => S.tech.stilts && S.occ[i] && S.x.level - S.map.height[i] < 1.8;
const deadly = (S, i) => S.x.gloam[i] && !onStilts(S, i);
// is the night on this tile, or about to be? Well-lit ground is safe to stand on.
export function nearNight(S, i, r = 1) {
  if (S.x.level <= 0.3) return false;
  if (S.x.gloam[i]) return !onStilts(S, i);
  if (S.x.light[i] > 0.12) return false;
  const x = i % N, y = (i / N) | 0;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const xx = x + dx, yy = y + dy;
    if (xx >= 0 && yy >= 0 && xx < N && yy < N && S.x.gloam[yy * N + xx]) return true;
  }
  return false;
}
// no path home through the dark: edge toward the brightest dry ground next door
function scramble(S, w, dt) {
  const i = tileOf(w), x = i % N, y = (i / N) | 0;
  let best = -1, bv = -1e9;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const xx = x + dx, yy = y + dy;
    if ((!dx && !dy) || xx < 1 || yy < 1 || xx >= N - 1 || yy >= N - 1) continue;
    const j = yy * N + xx;
    if (!S.x.paths.cost[j]) continue;
    const v = (deadly(S, j) ? -10 : 0) + S.x.light[j] * 4 + S.map.height[j];
    if (v > bv) bv = v, best = j;
  }
  if (best < 0) return;
  const tx = (best % N) + 0.5 - w.x, ty = ((best / N) | 0) + 0.5 - w.y, d = Math.hypot(tx, ty) || 1, step = Math.min(d, K.walk * dt);
  w.x += (tx / d) * step; w.y += (ty / d) * step;
}
function flee(S, w, dt) {
  const h = S.x.refuge || S.buildings[0];
  w.st = 'Fleeing the night!';
  const x = w.x, y = w.y;
  walkB(S, w, h, dt * (S.tech.duskBell ? 1.9 : S.tech.bells ? 1.7 : 1.35));
  if (Math.abs(w.x - x) + Math.abs(w.y - y) < 1e-3 && nearNight(S, tileOf(w))) scramble(S, w, dt * 1.3);
}

// ---------------------------------------------------------------- going home to be rewicked
const visitDue = (S, w) => {
  const p = phase(S);
  return !w.auto && w.home && w.visited !== S.day && p >= 24 + (w.id * 37 % 120) && p < K.duskStart - 6 && S.x.level <= 0.4;
};
function visit(S, w, t, dt) {
  const home = S.x.byId.get(w.home);
  if (!home || home.drowned || !home.done || (t.p += dt) > 60) { w.task = null; w.visited = S.day; return; }
  if (!t.in) {
    w.st = 'Going home to be rewicked';
    if (walkB(S, w, home, dt)) { t.in = true; t.p = 0; home.visit = S.tick; }
    return;
  }
  w.st = 'At home, being rewicked';
  if (t.p < 3) return;
  w.visited = S.day; w.task = null; w.stuck = 0; home.visit = S.tick;
  w.flame = Math.min(S.perks.flameCap ? 130 : 100, w.flame + 20);
  w.morale = Math.min(100, w.morale + 2);
  const wax = S.tech.brightWax ? 0.3 : 0.25;
  if ((w.fresh || 0) < S.day && (S.x.total.wax || 0) >= wax) { take(S, 'wax', wax); w.fresh = S.day + (S.tech.brightWax ? 1 : 0); }
}

export function walk(S, w, goal, size, dt) {
  const paths = S.x.paths;
  const f = paths.field(goal, size);
  let speed = K.walk * trait(w, 'walk') * (w.flame < 30 ? 0.7 : 1) * (w.auto ? 0.9 : 1) * pace(S, w) * (S.tech.oldRoads && S.wear[tileOf(w)] > 30 ? 1.35 : 1);
  let left = speed * dt;
  for (let guard = 0; guard < 4 && left > 0; guard++) {
    const i = tileOf(w);
    if (f[i] === 0) return true;
    const n = paths.next(f, i);
    if (n < 0) { w.stuck += dt; return false; }
    // nobody walks into the night
    if (!w.auto && deadly(S, n) && !deadly(S, i)) { w.stuck += dt * 0.25; return false; }
    const tx = (n % N) + 0.5, ty = ((n / N) | 0) + 0.5;
    const dx = tx - w.x, dy = ty - w.y, d = Math.hypot(dx, dy);
    const terr = 10 / (paths.cost[n] || 10);
    const step = Math.min(left * terr, d);
    if (d > 1e-6) { w.x += (dx / d) * step; w.y += (dy / d) * step; }
    left -= step / terr + 1e-6;
    if (step < d) break;
  }
  w.stuck = 0;
  return f[tileOf(w)] === 0;
}
const goalOf = (b) => [idx(b.x, b.y), b.def.size];
const walkB = (S, w, b, dt) => { const [g, s] = goalOf(b); return walk(S, w, g, s, dt); };
export const isStore = (b) => b.def.kind === 'store';
export const lit = (S, x, y) => S.x.light[idx(x, y)] > 0.02;
const litB = (S, b) => lit(S, b.x + (b.def.size >> 1), b.y + (b.def.size >> 1));
export const avail = (b, g) => (b.inv[g] || 0) - (b.resv[g] || 0);
const room = (b) => b.def.cap - sum(b.inv) - sum(b.inc);
export function storeAccepts(b, g) {
  if (!isStore(b) || !b.done || b.drowned) return 0;
  if (b.def.only && !b.def.only.includes(g)) return 0;
  if (b.def.foodOnly && !GOODS[g].food) return 0;
  const share = b.def.only || b.def.cap < 100 ? 1 : 0.25;
  return Math.max(0, Math.min(room(b), b.def.cap * share - (b.inv[g] || 0) - (b.inc[g] || 0)));
}
const dist = (a, b) => Math.abs(a.x + a.def.size / 2 - b.x - b.def.size / 2) + Math.abs(a.y + a.def.size / 2 - b.y - b.def.size / 2);

// ---------------------------------------------------------------- demand
export function workshopInputs(S, b) {
  if (b.def.dips && b.dipping) return null;
  const r = b.recipe && recipesFor(S, b).find(r => r.id === b.recipe);
  return r ? r.in : null;
}
export function demands(S) {
  const D = [];
  const night = S.x.level > 0.4;
  const want = (b, g, n, score) => { if (n > 0.05 && !b.drowned) D.push({ b, g, n, score }); };
  let study = null, dawn = null;
  for (const b of S.buildings) {
    if (b.paused) continue;
    if (!b.done) {
      for (const g in b.def.cost) want(b, g, b.def.cost[g] - (b.in[g] || 0) - (b.inc[g] || 0), 30 + b.prio * 25);
      continue;
    }
    if (b.damage > 0.25) { want(b, 'plank', 2 - (b.in.plank || 0) - (b.inc.plank || 0), 45); continue; }
    if (b.b === 'study' && !study) study = b;
    if (b.b === 'dawnwell') dawn = b;
    if (b.def.kind === 'work') {
      if (!b.workers && !S.x.powered.get(b.id)) continue;
      const inp = workshopInputs(S, b);
      if (!inp) continue;
      for (const g in inp) {
        const have = (b.in[g] || 0) + (b.inc[g] || 0);
        if (have < inp[g] * 2) want(b, g, Math.ceil(inp[g] * 4 - have), (have < inp[g] ? 40 : 20) + b.prio * 25 + (b.b === 'cookpot' ? 15 : 0));
      }
    }
  }
  if (study && S.research) {
    const t = S.x.techs[S.research], have = (S.rstore[S.research] ||= {});
    for (const g in t.cost) want(study, g, Math.ceil(t.cost[g] * K.researchCost) - (have[g] || 0) - (study.inc[g] || 0), 52 + study.prio * 20);
  }
  if (dawn && S.dawn.stage < 4) {
    const s = STAGES[S.dawn.stage];
    for (const g in s.cost) want(dawn, g, Math.ceil(s.cost[g] * K.stageCost) - (S.dawn.have[g] || 0) - (dawn.inc[g] || 0), 48 + dawn.prio * 25);
  }
  // move produce out of workshops, and food into cellars
  for (const b of S.buildings) {
    if (isStore(b) || !b.done || b.drowned) continue;
    for (const g in b.inv) {
      const n = avail(b, g);
      if (n >= (b.def.kind === 'gather' ? 2 : 1)) D.push({ b: null, src: b, g, n, score: (sum(b.inv) > 16 ? 45 : 22) + b.prio * 10 });
    }
  }
  for (const c of S.buildings) {
    if (!c.done || c.drowned || !c.def.keeps && !c.def.rain) continue;
    for (const s of S.buildings) {
      if (!isStore(s) || s === c || s.def.keeps || !s.done) continue;
      for (const g in s.inv) { if (!GOODS[g].spoil || !c.def.keeps) continue; const n = Math.min(avail(s, g), storeAccepts(c, g)); if (n >= 2) D.push({ b: c, src: s, g, n, score: 12 }); }
    }
  }
  return D;
}

// per-dispatch index of who holds what, so late-game towns do not scan every building for every errand
function holders(S) {
  const by = {};
  for (const s of S.buildings) {
    if (!s.done || s.drowned) continue;
    for (const g in s.inv) if (avail(s, g) > 0.001) (by[g] ||= []).push(s);
  }
  return by;
}
function findSource(S, to, g, by) {
  let best = null, bv = 1e9;
  for (const s of by ? by[g] || [] : S.buildings) {
    if (s === to || !s.done || s.drowned || avail(s, g) <= 0.001 || nearNight(S, idx(s.x, s.y))) continue;
    const d = dist(s, to) - Math.min(6, avail(s, g));
    if (d < bv) bv = d, best = s;
  }
  return best;
}
function findStore(S, from, g) {
  let best = null, bv = 1e9;
  for (const s of S.buildings) {
    if (s === from || storeAccepts(s, g) < 1 || nearNight(S, idx(s.x, s.y))) continue;
    const d = dist(s, from) - (s.def.keeps && GOODS[g].spoil ? 20 : 0);
    if (d < bv) bv = d, best = s;
  }
  return best;
}
export function carryCap(S, w) {
  let c = K.carry * (S.tech.carryFrames ? 1.5 : 1) * (S.tech.handcarts ? 1.5 : 1) + (S.tech.slings ? 3 : 0);
  return trait(w, 'carry', c);
}

function startHaul(S, w, src, to, g, n) {
  w.task = { k: 'haul', g, n, from: src.id, to: to.id, stage: 0 };
  src.resv[g] = (src.resv[g] || 0) + n;
  to.inc[g] = (to.inc[g] || 0) + n;
}
const dec = (o, g, n) => { if (o[g] !== undefined) { o[g] -= n; if (o[g] < 1e-6) delete o[g]; } };
// A posted Wick whose building is full carries the output to a store themselves, so a town with no free hands still flows.
const isFull = (b) => b.def.kind === 'gather' ? sum(b.inv) >= 24 : b.def.kind === 'work' && !b.busy && sum(b.inv) >= 20;
function clearOutput(S, w, b) {
  for (const g of Object.keys(b.inv).sort((x, y) => avail(b, y) - avail(b, x))) {
    if (avail(b, g) < 1) continue;
    const to = findStore(S, b, g);
    if (!to || (S.x.level > 0.4 && !w.auto && (!litB(S, b) || !litB(S, to)))) continue;
    startHaul(S, w, b, to, g, Math.min(carryCap(S, w), avail(b, g), storeAccepts(to, g)));
    return true;
  }
  return false;
}
// The other direction: a posted Wick who has run out of ingredients goes and gets them.
function lacking(S, b) {
  const out = [];
  const short = (g, need, have) => { if (have + (b.inc[g] || 0) < need - 1e-6) out.push([g, need - have - (b.inc[g] || 0)]); };
  if (b.b === 'study') { const t = S.research && S.x.techs[S.research]; if (t) for (const g in t.cost) short(g, Math.ceil(t.cost[g] * K.researchCost), S.rstore[S.research]?.[g] || 0); }
  else if (b.b === 'dawnwell') { const s = STAGES[S.dawn.stage]; if (s) for (const g in s.cost) short(g, Math.ceil(s.cost[g] * K.stageCost), S.dawn.have[g] || 0); }
  else if (b.def.kind === 'work' && !b.busy) { const inp = workshopInputs(S, b); for (const g in inp || {}) if ((b.in[g] || 0) + (b.inc[g] || 0) < inp[g] - 1e-6) out.push([g, inp[g] * 4 - (b.in[g] || 0) - (b.inc[g] || 0)]); }
  return out;
}
function fetchInput(S, w, b) {
  for (const [g, need] of lacking(S, b)) {
    const src = findSource(S, b, g);
    if (!src || (S.x.level > 0.4 && !w.auto && (!litB(S, b) || !litB(S, src)))) continue;
    startHaul(S, w, src, b, g, Math.min(need, carryCap(S, w), avail(src, g)));
    return true;
  }
  return false;
}
export function abortTask(S, w) {
  const t = w.task;
  if (t && t.k === 'haul') {
    const s = S.x.byId.get(t.from), d = S.x.byId.get(t.to);
    if (t.stage === 0 && s) dec(s.resv, t.g, t.n);
    if (d) dec(d.inc, t.g, t.n);
  }
  w.task = null;
}

// Give idle hands something to carry or build.
export function dispatch(S, idle) {
  if (!idle.length) return;
  const D = demands(S);
  const night = S.x.level > 0.4;
  const builds = S.buildings.filter(b => !b.paused && ((!b.done && Object.keys(b.def.cost).every(g => (b.in[g] || 0) >= b.def.cost[g] - 0.01)) || (b.done && b.damage > 0.25 && (b.in.plank || 0) >= 2)) && !b.drowned);
  const busyBuild = new Map();
  for (const w of S.wicks) if (w.task?.k === 'build') busyBuild.set(w.task.b, (busyBuild.get(w.task.b) || 0) + 1);
  const by = holders(S);
  let served = 0;
  for (const w of idle) {
    if (served > 10) break;
    let pickB = null, bv = -1e9;
    for (const b of builds) {
      if ((busyBuild.get(b.id) || 0) >= b.def.size) continue;
      if (night && !litB(S, b)) continue;
      if (nearNight(S, idx(b.x, b.y))) continue;
      const v = 40 + b.prio * 25 - Math.hypot(b.x - w.x, b.y - w.y);
      if (v > bv) bv = v, pickB = b;
    }
    let pickD = null, pickS = null, pickT = null, dv = bv;
    for (const d of D) {
      if (d.n <= 0.05 || d.score + 0 <= dv) continue;
      let src = d.src, to = d.b;
      if (!src) { src = d.src0; if (!src || avail(src, d.g) <= 0.001) src = d.src0 = findSource(S, to, d.g, by); if (!src) d.n = 0; }
      if (!src) continue;
      if (!to) { to = d.to0; if (!to || storeAccepts(to, d.g) < 1) to = d.to0 = findStore(S, src, d.g); if (!to) d.n = 0; }
      if (!to) continue;
      if (night && (!litB(S, src) || !litB(S, to))) continue;
      const v = d.score - (Math.hypot(src.x - w.x, src.y - w.y) + dist(src, to) * 0.5) * 0.45;
      if (v > dv) dv = v, pickD = d, pickS = src, pickT = to;
    }
    if (pickD) {
      let n = Math.min(pickD.n, carryCap(S, w), avail(pickS, pickD.g));
      if (!pickD.b) n = Math.min(n, storeAccepts(pickT, pickD.g));
      if (n <= 0.001) { pickD.n = 0; continue; }
      startHaul(S, w, pickS, pickT, pickD.g, n);
      pickD.n -= n; served++;
    } else if (pickB) {
      w.task = { k: 'build', b: pickB.id };
      busyBuild.set(pickB.id, (busyBuild.get(pickB.id) || 0) + 1);
    }
  }
}

// Cable masts and barge docks carry goods with no hands at all.
export function network(S, dt) {
  if (S.x.netDirty) buildNets(S);
  if (!S.x.nets.length) return;
  const D = demands(S).sort((a, b) => b.score - a.score);
  for (const net of S.x.nets) {
    let budget = net.rate * dt;
    for (const d of D) {
      if (budget <= 0) break;
      let src = d.src, to = d.b;
      if (to && !net.set.has(to.id)) continue;
      if (src && !net.set.has(src.id)) continue;
      if (!src) { src = null; for (const id of net.ids) { const s = S.x.byId.get(id); if (s && s !== to && s.done && !s.drowned && avail(s, d.g) > 0.001) { src = s; break; } } }
      if (!src) continue;
      if (!to) { for (const id of net.ids) { const s = S.x.byId.get(id); if (s && s !== src && storeAccepts(s, d.g) >= 1) { to = s; break; } } }
      if (!to) continue;
      let n = Math.min(budget, d.n, avail(src, d.g));
      if (!d.b) n = Math.min(n, storeAccepts(to, d.g));
      if (n <= 0.001) continue;
      dec(src.inv, d.g, n); deliver(S, to, d.g, n);
      d.n -= n; budget -= n; S.stats.cable += n;
    }
  }
}
function buildNets(S) {
  S.x.netDirty = false;
  const nets = S.x.nets = [];
  const group = (hubs, linked, rate, reach) => {
    const seen = new Set();
    for (const h of hubs) {
      if (seen.has(h.id)) continue;
      const comp = [h]; seen.add(h.id);
      for (let k = 0; k < comp.length; k++) for (const o of hubs) if (!seen.has(o.id) && linked(comp[k], o)) { seen.add(o.id); comp.push(o); }
      const set = new Set();
      for (const b of S.buildings) if (!b.def.wall && !b.def.road && !b.def.canal && comp.some(c => Math.max(Math.abs(center(c)[0] - center(b)[0]), Math.abs(center(c)[1] - center(b)[1])) <= reach + b.def.size / 2)) set.add(b.id);
      nets.push({ set, ids: [...set], rate: rate + comp.length * 0.4, hubs: comp.map(c => c.id) });
    }
  };
  const masts = S.buildings.filter(b => b.b === 'cable' && b.done);
  if (masts.length) group(masts, (a, b) => Math.hypot(a.x - b.x, a.y - b.y) <= 16, 3, 5);
  const docks = S.buildings.filter(b => b.def.dock && b.done);
  if (docks.length) {
    // connected components of water and canal
    const comp = new Int32Array(N * N); let c = 0;
    const wet = (i) => S.map.type[i] === T.WATER || (S.occ[i]?.def.canal && S.occ[i].done);
    const touching = (d) => { const out = new Set(); for (let j = -1; j <= 2; j++) for (let i = -1; i <= 2; i++) { const k = idx(d.x + i, d.y + j); if (wet(k)) { if (!comp[k]) { comp[k] = ++c; const q = [k]; while (q.length) { const a = q.pop(); for (const n of [a - 1, a + 1, a - N, a + N]) if (n >= 0 && n < N * N && !comp[n] && wet(n)) comp[n] = c, q.push(n); } } out.add(comp[k]); } } return out; };
    const reach = new Map(docks.map(d => [d.id, touching(d)]));
    group(docks, (a, b) => [...reach.get(a.id)].some(x => reach.get(b.id).has(x)), 8, 7);
  }
}

export function deliver(S, to, g, n) {
  if (!to.done || to.damage > 0.25) { to.in[g] = (to.in[g] || 0) + n; return; }
  if (to.b === 'study' && S.research && S.x.techs[S.research].cost[g]) { const h = (S.rstore[S.research] ||= {}); h[g] = (h[g] || 0) + n; return; }
  if (to.b === 'dawnwell' && S.dawn.stage < 4 && STAGES[S.dawn.stage].cost[g]) { S.dawn.have[g] = (S.dawn.have[g] || 0) + n; return; }
  if (to.def.kind === 'work') { const inp = workshopInputs(S, to); if (inp && inp[g]) { to.in[g] = (to.in[g] || 0) + n; return; } }
  to.inv[g] = (to.inv[g] || 0) + n;
}

// ---------------------------------------------------------------- the gather loop
function findNode(S, w, hut) {
  const kind = NODE_NAMES.indexOf(hut.def.node);
  const [cx, cy] = center(hut), r = hut.def.radius;
  let best = -1, bv = 1e9;
  const night = S.x.level > 0.3;
  for (let y = Math.max(1, (cy - r) | 0); y < Math.min(N - 1, cy + r); y++) for (let x = Math.max(1, (cx - r) | 0); x < Math.min(N - 1, cx + r); x++) {
    const i = y * N + x;
    if (S.map.node[i] !== kind || S.map.amt[i] <= 0 || S.shroud[i] || nearNight(S, i)) continue;
    if (night && S.x.light[i] <= 0.02) continue;
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (d > r) continue;
    const v = d + (S.x.claims.has(i) && S.x.claims.get(i) !== w.id ? 6 : 0);
    if (v < bv) bv = v, best = i;
  }
  return best;
}
function harvest(S, i, n) {
  const k = S.map.node[i];
  const finite = !(S.tech.deepQuarry && (k === NODE.ROCK || k === NODE.CLAY || k === NODE.SAND || k === NODE.PEAT));
  const got = Math.min(n, S.map.amt[i]);
  if (finite) S.map.amt[i] -= got;
  if (S.map.amt[i] <= 0) { S.map.amt[i] = 0; if (k === NODE.ROCK || k === NODE.VEIN || k === NODE.SHARD || k === NODE.SAND || k === NODE.CLAY || k === NODE.PEAT) S.map.node[i] = 0; }
  return got;
}
const bump = (S, g, n) => { S.stats.produced[g] = (S.stats.produced[g] || 0) + n; };

export function gatherRate(S, hut) {
  const def = hut.def, se = season(S);
  let m = 1;
  const i = idx(hut.x + (def.size >> 1), hut.y + (def.size >> 1));
  if (hut.b === 'garden') {
    m = [1, 1.2, 0.9, S.tech.trellis ? 0.45 : 0.15][se] * (S.tech.trellis ? 1.5 : 1) * (1 - S.soot * 0.5);
    if (S.touched[i]) m *= 1.6;
  }
  if (hut.b === 'capcellar') m = S.touched[i] ? (S.tech.gloamFarming ? 2 : 1.6) : 1;
  if (hut.b === 'well') m = S.map.height[i] < 2.8 ? 1.4 : 1;
  if (hut.b === 'apiary') m = se === 3 ? 0 : se === 1 ? 1.25 : 1;
  if (hut.b === 'mine' && S.perks.richMines) m = 1.5;
  if (hut.b === 'garden' && S.tech.rootsong) m *= 1.5;
  if (S.opts.mutators.includes('meagre')) m *= 0.75;
  if (S.dir.active?.kind === 'cold' && S.dir.active.until >= S.day) { if (hut.b === 'garden' || hut.b === 'apiary') m *= 0.2; if (hut.b === 'well') m *= 0.5; }
  return m;
}

function doGather(S, w, hut, dt) {
  const def = hut.def;
  let t = w.task;
  if (!t || t.k !== 'gather' || t.b !== hut.id) t = w.task = { k: 'gather', b: hut.id, stage: 0, p: 0, i: -1 };
  if (sum(hut.inv) >= 24) { hut.status = 'Full — waiting for haulers'; w.st = 'Waiting: output is full'; walkB(S, w, hut, dt); return; }
  const rate = gatherRate(S, hut);
  if (rate <= 0) { hut.status = 'Nothing to gather this season'; w.st = hut.status; walkB(S, w, hut, dt); return; }
  const speed = rate * pace(S, w) * trait(w, 'gather') * (1 + (w.sk[hut.b] || 0)) * (w.tooled ? 1.5 : 1);
  // A spent deposit is never a dead end: the hut scrapes the dregs, slowly, so nothing can become unmakeable.
  let dregs = false;
  if (def.node && t.stage === 0 && S.x.level <= 0.3 && (t.i < 0 || S.map.amt[t.i] <= 0)) {
    if (S.tick >= (hut.lookAt || 0)) { t.i = findNode(S, w, hut); hut.lookAt = t.i < 0 ? S.tick + 50 : 0; }
    dregs = t.i < 0 || S.map.amt[t.i] <= 0;
  }
  if (!def.node || dregs) {
    if (!walkB(S, w, hut, dt)) { w.st = 'Walking to the ' + def.name; return; }
    t.p += (dt * speed * (dregs ? 0.4 : 1)) / def.t;
    w.st = 'Working the ' + def.name; hut.status = dregs ? 'Scraping the dregs: the ' + def.node + ' is spent' : 'Working'; hut.working = S.tick;
    if (t.p >= 1) {
      t.p = 0;
      hut.inv[def.out] = (hut.inv[def.out] || 0) + K.yield; bump(S, def.out, K.yield);
      if (hut.b === 'garden' && (S.x.total.compost || 0) >= 0.1) { take(S, 'compost', 0.1); hut.inv[def.out] += 1; bump(S, def.out, 1); }
      learn(w, hut.b); useTool(S, w);
    }
    return;
  }
  if (t.stage === 0) {
    if (t.i < 0 || S.map.amt[t.i] <= 0 || S.x.gloam[t.i]) {
      t.i = findNode(S, w, hut);
      if (t.i < 0) { hut.status = S.x.level > 0.3 ? 'Too dark out there' : 'No ' + def.node + ' left in reach'; w.st = hut.status; walkB(S, w, hut, dt); return; }
    }
    S.x.claims.set(t.i, w.id);
    if (walk(S, w, t.i, 1, dt)) t.stage = 1; else { w.st = 'Heading out for ' + GOODS[def.out].name.toLowerCase(); if (w.stuck > 3) { t.i = -1; w.stuck = 0; } }
    hut.status = 'Working';
  } else if (t.stage === 1) {
    if (S.map.amt[t.i] <= 0) { t.stage = 0; t.i = -1; return; }
    t.p += (dt * speed) / def.t; w.st = 'Harvesting ' + GOODS[def.out].name.toLowerCase(); hut.working = S.tick;
    if (t.p >= 1) {
      t.p = 0; t.stage = 2;
      let got = harvest(S, t.i, K.yield);
      // only a tree with real wood left is spared, or crumbs would last forever
      if (S.tech.coppice && def.node === 'tree' && S.map.amt[t.i] >= 1) S.map.amt[t.i] += got / 2;
      if (hut.b === 'capcellar' && S.tech.nightCaps) got += 1;
      if (hut.b === 'mine' && S.tech.deepVeins) got += 1;
      w.carry = { g: def.out, n: got };
      S.x.claims.delete(t.i);
      learn(w, hut.b); useTool(S, w);
    }
  } else {
    w.st = 'Bringing it back';
    if (walkB(S, w, hut, dt)) {
      if (w.carry) {
        hut.inv[w.carry.g] = (hut.inv[w.carry.g] || 0) + w.carry.n; bump(S, w.carry.g, w.carry.n);
        for (const g in def.by || {}) { const n = w.carry.n * def.by[g]; hut.inv[g] = (hut.inv[g] || 0) + n; bump(S, g, n); }
        w.carry = null;
      }
      t.stage = 0;
    }
  }
}
const learn = (w, k) => { w.sk[k] = Math.min(0.3, (w.sk[k] || 0) + 0.004); };
const useTool = (S, w) => { w.tooled = false; if (S.tech.toolUse && (S.x.total.tool || 0) >= 12) { take(S, 'tool', 0.04); w.tooled = true; } };

// ---------------------------------------------------------------- workshops
function doWork(S, w, b, dt) {
  if (!w.task || w.task.k !== 'work' || w.task.b !== b.id) w.task = { k: 'work', b: b.id };
  if (!walkB(S, w, b, dt)) { w.st = 'Walking to the ' + b.def.name; return; }
  if (b.b === 'study') { study(S, w, b, dt); return; }
  if (b.b === 'dawnwell') { rite(S, w, b, dt); return; }
  if (b.def.kind !== 'work') { w.st = 'Tending the ' + b.def.name; return; }
  const speed = pace(S, w) * trait(w, 'work') * (1 + (w.sk[b.b] || 0)) * (S.x.level > 0.4 && !S.tech.nightShift ? 0.6 : 1);
  produce(S, b, dt * speed, w);
  w.st = b.status;
}
export function produce(S, b, amount, w) {
  if (b.def.dips && dip(S, b, amount)) return;
  let rs = recipesFor(S, b);
  if (!b.busy) {
    if (b.auto && S.tech.standingOrders) {
      let best = null, bv = 1e9;
      for (const r of rs) {
        if (!Object.keys(r.in).every(g => (b.in[g] || 0) + (S.x.total[g] || 0) >= r.in[g])) continue;
        const v = S.x.total[Object.keys(r.out)[0]] || 0;
        if (v < bv) bv = v, best = r;
      }
      if (best) b.recipe = best.id;
    }
    const r = rs.find(r => r.id === b.recipe);
    if (!r) { b.status = 'No recipe chosen'; return; }
    const main = Object.keys(r.out)[0];
    // workshops rest once the town has plenty, so idle machines never bury the stores
    if ((S.x.total[main] || 0) >= (b.keep || (main === "candle" || main === "mash" ? 260 : 150))) { b.status = "Resting: enough " + GOODS[main].name.toLowerCase(); return; }
    if (sum(b.inv) >= 20) { b.status = 'Blocked — output is full'; return; }
    for (const g in r.in) if ((b.in[g] || 0) < r.in[g] - 1e-6) { b.status = 'Starved of ' + GOODS[g].name.toLowerCase(); b.lack = g; return; }
    for (const g in r.in) dec(b.in, g, r.in[g]);
    b.busy = r.id; b.prog = 0; b.lack = null;
  }
  const r = rs.find(r => r.id === b.busy);
  if (!r) { b.busy = null; return; }
  b.prog += amount / r.t;
  b.working = S.tick;
  b.status = 'Making ' + GOODS[Object.keys(r.out)[0]].name.toLowerCase();
  if (b.prog >= 1) {
    for (const g in r.out) { b.inv[g] = (b.inv[g] || 0) + r.out[g]; bump(S, g, r.out[g]); }
    b.busy = null; b.prog = 0;
    if (w) learn(w, b.b);
  }
}
function dip(S, b, amount) {
  const cost = { wax: S.tech.lampmothers ? K.dipWax - 1 : K.dipWax, reed: K.dipReed };
  if (!b.dipping) {
    if (!S.policy.dip || pop(S) + S.buildings.filter(o => o.dipping).length >= housing(S)) return false;
    for (const g in cost) if ((S.x.total[g] || 0) < cost[g]) return false;
    for (const g in cost) take(S, g, cost[g]);
    b.dipping = true; b.dipProg = 0;
  }
  b.dipProg += amount / K.dipWork; b.working = S.tick;
  b.status = 'Dipping a new Wick';
  if (b.dipProg >= 1) {
    b.dipping = false;
    const w = addWick(S, b.x + 0.5, b.y + b.def.size + 0.5);
    assignHomes(S);
    S.flags.dipped = true;
    log(S, 'good', w.name + ' was dipped, and has opinions already.', 1, [w.x, w.y]);
  }
  return true;
}
// "4 Preserves, 6 Reed": everything still missing, not just the first thing
const needList = (cost, have, scale) => Object.entries(cost).map(([g, n]) => [g, Math.ceil(n * scale - (have[g] || 0) - 1e-6)]).filter(([, n]) => n > 0).map(([g, n]) => n + ' ' + GOODS[g].name).join(', ');
function study(S, w, b, dt) {
  const id = S.research;
  if (!id) { w.st = b.status = 'Waiting for a question to study'; return; }
  const t = S.x.techs[id], have = S.rstore[id] || {};
  const short = needList(t.cost, have, K.researchCost);
  if (short) { w.st = b.status = 'Can\'t study ' + t.name + ': need ' + short; return; }
  S.rprog[id] = (S.rprog[id] || 0) + (dt * trait(w, 'study') * (1 + (w.sk.study || 0))) / (t.work * K.researchWork);
  learn(w, 'study'); b.working = S.tick;
  w.st = b.status = 'Studying ' + t.name;
  if (S.rprog[id] >= 1) {
    delete S.rprog[id]; delete S.rstore[id];
    grantTech(S, id);
  }
}
function rite(S, w, b, dt) {
  if (S.dawn.stage >= 4) return;
  const s = STAGES[S.dawn.stage];
  const short = needList(s.cost, S.dawn.have, K.stageCost);
  if (short) { w.st = b.status = 'Can\'t perform ' + s.name + ': need ' + short; return; }
  let haste = 1;
  if ((S.x.total.cogheart || 0) >= 1) { haste = 1.5; take(S, 'cogheart', 0.002 * dt); }
  S.dawn.work += dt * haste * trait(w, 'work'); b.working = S.tick;
  w.st = b.status = 'Raising ' + s.name;
  if (S.dawn.work >= s.work * K.stageWork) {
    S.dawn.work = 0; S.dawn.have = {}; S.dawn.stage++;
    turning(S, 'Completed ' + s.name + ' of the Dawnwell.');
    log(S, 'story', s.name + ' stands. The night feels it.', 2, [b.x + 3, b.y + 3]);
  }
}

// ---------------------------------------------------------------- per-wick update
export function updateWick(S, w, dt, idle) {
  let t = w.task;
  const tile = tileOf(w);
  const dark = S.x.level > 0.4;
  // the night comes first, before any order or errand
  if (!w.auto && S.x.level > 0.3) {
    if (nearNight(S, tile, S.tech.duskBell ? 3 : 1)) w.scared = S.t + 4;
    if (w.scared > S.t) {
      if (t && t.k !== 'flee') {
        if (t.k === 'haul' && t.stage === 1) { w.carry = null; }
        if (t.k === 'explore') log(S, 'warn', w.name + ' turned back from the dark.', 1, [w.x, w.y], 'turnback');
        abortTask(S, w);
      }
      w.task = { k: 'flee' };
      flee(S, w, dt);
      return;
    }
  }
  if (t && t.k === 'flee') t = w.task = null;
  if (t && t.k === 'visit') { visit(S, w, t, dt); return; }
  if ((!t || t.k === 'work' || t.k === 'sleep' || (t.k === 'gather' && t.stage === 0)) && !w.carry && visitDue(S, w)) { w.task = { k: 'visit', p: 0 }; return; }
  if (t && t.k === 'move') {
    if (walk(S, w, t.i, 1, dt) || w.stuck > 4) { w.st = 'Waiting where you sent them'; if ((t.wait -= dt) <= 0) w.task = null; } else w.st = 'Trundling over';
    return;
  }
  if (t && t.k === 'explore') {
    const p = S.map.pois.find(p => p.id === t.poi);
    if (!p || p.found) { w.task = null; return; }
    if (!walk(S, w, p.i, 1, dt * trait(w, 'scout') * (S.tech.wayfinding ? 1.25 : 1))) { w.st = 'Exploring'; if (w.stuck > 3) { w.task = null; log(S, 'warn', w.name + ' cannot find a way there.', 1); } return; }
    t.p += dt / 6; w.st = 'Looking very closely';
    if (t.p >= 1) { claim(S, p, w); w.task = null; }
    return;
  }
  if (t && t.k === 'hand') {
    if (t.stage === 0) {
      if (S.map.amt[t.i] <= 0) { if (w.carry) t.stage = 2; else w.task = null; return; }
      if (walk(S, w, t.i, 1, dt)) t.stage = 1; else { w.st = 'Going to gather'; if (w.stuck > 3) w.task = null; }
    } else if (t.stage === 1) {
      const k = S.map.node[t.i];
      if (S.map.amt[t.i] <= 0 || !k) { t.stage = 2; return; }
      t.p += dt / 2.2; w.st = 'Gathering by hand';
      if (t.p >= 1) { t.p = 0; const g = NODE_GOOD[k]; const got = harvest(S, t.i, 4); w.carry = { g, n: got }; S.stats.hand += got; bump(S, g, got); t.stage = 2; }
    } else {
      if (!w.carry) { w.task = null; return; }
      let s = t.s && S.x.byId.get(t.s);
      if (!s) { s = findStore(S, { x: w.x, y: w.y, def: { size: 0 } }, w.carry.g) || S.buildings[0]; t.s = s.id; }
      w.st = 'Carrying it home';
      if (walkB(S, w, s, dt)) {
        s.inv[w.carry.g] = (s.inv[w.carry.g] || 0) + w.carry.n; w.carry = null; t.s = 0; S.stats.trips++;
        if (--t.trips <= 0) w.task = null; else t.stage = 0;
      }
    }
    return;
  }
  // sleep through unlit nights
  const job = w.job ? S.x.byId.get(w.job) : null;
  if (dark && !w.auto) {
    const workLit = job && litB(S, job) && !job.drowned;
    const hauling = t && (t.k === 'haul' || t.k === 'build');
    if (!workLit && !hauling && (!t || t.k !== 'haul')) {
      if (job && t && t.k !== 'sleep') w.task = null;
      const lit = !job;
      if (job || !S.x.litWork) {
        if (w.carry && t?.k !== 'gather') w.carry = null;
        const home = (w.home && S.x.byId.get(w.home)) || S.buildings[0];
        w.task = { k: 'sleep' };
        w.st = walkB(S, w, home, dt) ? 'Asleep' : 'Heading home for the night';
        return;
      }
    }
  }
  if (t && t.k === 'sleep') w.task = null;
  if (job) {
    if (job.drowned && !(S.tech.gloamFarming && job.b === 'capcellar')) { w.st = 'Cannot work: ' + job.def.name + ' is drowned'; walkB(S, w, S.buildings[0], dt); w.task = null; return; }
    if (job.paused || !job.done || job.damage > 0.25) { w.st = 'Waiting at a stopped ' + job.def.name; walkB(S, w, job, dt); return; }
    const errand = w.task?.k === 'haul' || (!w.carry && ((isFull(job) && clearOutput(S, w, job)) || fetchInput(S, w, job)));
    if (!errand) {
      if (job.def.kind === 'gather') doGather(S, w, job, dt); else doWork(S, w, job, dt);
      if (isFull(job) && !Object.keys(job.inv).some(g => avail(job, g) >= 1 && findStore(S, job, g))) {
        const g = Object.keys(job.inv).sort((x, y) => job.inv[y] - job.inv[x])[0];
        job.status = w.st = 'Full: no store has room for ' + GOODS[g].name.toLowerCase();
      }
      return;
    }
    t = w.task;
  }
  // hauling (free hands, or a posted Wick on an errand for their own building) and building
  if (t && t.k === 'haul') {
    const src = S.x.byId.get(t.from), to = S.x.byId.get(t.to);
    if (!to || (t.stage === 0 && !src)) { abortTask(S, w); w.carry = null; return; }
    if (t.stage === 0) {
      w.st = 'Fetching ' + GOODS[t.g].name.toLowerCase();
      if (walkB(S, w, src, dt)) {
        const n = Math.min(t.n, src.inv[t.g] || 0);
        dec(src.resv, t.g, t.n);
        if (n <= 1e-4) { dec(to.inc, t.g, t.n); w.task = null; return; }
        dec(src.inv, t.g, n);
        if (n < t.n) dec(to.inc, t.g, t.n - n);
        t.n = n; t.stage = 1; w.carry = { g: t.g, n };
      } else if (w.stuck > 3) { w.st = 'Cannot reach the ' + src.def.name; abortTask(S, w); }
    } else {
      w.st = 'Carrying ' + GOODS[t.g].name.toLowerCase() + ' to the ' + to.def.name;
      if (walkB(S, w, to, dt)) { dec(to.inc, t.g, t.n); deliver(S, to, t.g, t.n); w.carry = null; w.task = null; S.stats.trips++; }
      else if (w.stuck > 3) { dec(to.inc, t.g, t.n); S.buildings[0].inv[t.g] = (S.buildings[0].inv[t.g] || 0) + t.n; w.carry = null; w.task = null; w.st = 'Could not get through; took it home'; }
    }
    return;
  }
  if (t && t.k === 'build') {
    const b = S.x.byId.get(t.b);
    if (!b || (b.done && b.damage <= 0.25)) { w.task = null; return; }
    if (!walkB(S, w, b, dt)) { w.st = 'Off to build the ' + b.def.name; if (w.stuck > 3) w.task = null; return; }
    w.st = (b.done ? 'Mending the ' : 'Building the ') + b.def.name; b.working = S.tick;
    const size = b.def.size;
    b.build += (dt * trait(w, 'work')) / (b.def.capstone ? 120 : size === 1 ? 1.5 : size * 4);
    if (b.build >= 1) {
      if (b.done) { b.damage = 0; dec(b.in, 'plank', 2); }
      else {
        b.done = true; if (b.def.housing) assignHomes(S); b.in = {}; S.stats.built[b.b] = (S.stats.built[b.b] || 0) + 1;
        S.x.lightDirty = true; S.x.netDirty = true; S.x.paths.invalidate();
        if (size > 1 || b.def.capstone) log(S, 'build', b.def.name + ' is finished.', b.def.capstone ? 2 : 0, center(b));
        if (b.def.capstone || b.def.unique) turning(S, 'Raised the ' + b.def.name + '.');
      }
      b.build = 0; w.task = null;
    }
    return;
  }
  if (w.carry) { const h = S.buildings[0]; w.st = 'Bringing it home'; if (walkB(S, w, h, dt)) { h.inv[w.carry.g] = (h.inv[w.carry.g] || 0) + w.carry.n; w.carry = null; } return; }
  idle.push(w);
  w.st = 'Free hand: nothing to carry';
  // wander home so idle Wicks gather by the fire instead of freezing in place
  const h = S.buildings[0];
  if (Math.hypot(w.x - h.x - 1.5, w.y - h.y - 1.5) > 4.5) walkB(S, w, h, dt * 0.6);
}

export function claim(S, p, w) {
  const d = DISC[p.id];
  p.found = true; S.found[p.id] = S.day;
  const lost = Object.values(S.x.techs || {}).filter(t => t.relic === p.id);
  for (const t of lost) log(S, 'tech', 'A lost art can now be studied: ' + t.name, 2); S.x.paths.invalidate();
  const rw = d.reward;
  if (rw.goods) for (const g in rw.goods) S.buildings[0].inv[g] = (S.buildings[0].inv[g] || 0) + rw.goods[g];
  if (rw.tech) grantTech(S, rw.tech, 'Discovered');
  if (rw.reveal) reveal(S, (p.i % N) + 0.5, ((p.i / N) | 0) + 0.5, rw.reveal / 2.5);
  if (rw.perk) S.perks[rw.perk] = true;
  if (rw.wick) { const n = addWick(S, w.x, w.y); log(S, 'good', n.name + ' wakes, and asks what year it is.', 1); }
  if (d.secret) S.secrets[d.secret] = true;
  log(S, 'discovery', d.name, 2, [(p.i % N) + 0.5, ((p.i / N) | 0) + 0.5]);
  S.events[S.events.length - 1].poi = p.id;
  totals(S);
}
