// The fixed-timestep heart. step(S) advances exactly K.dt seconds; speed is just calling it more often.
import { GOODS } from '../data/goods.js';
import { TECHS } from '../data/techs.js';
import { STAGES } from '../data/world.js';
import { N, idx } from './map.js';
import { K } from './tuning.js';
import { rand } from './rng.js';
import { newGame as coreNew, attach, command, totals, phase, tideLevel, pop, log, turning, reveal, take, count, addWick, sum, seasonName, season, deserialize as coreLoad, serialize } from './core.js';
import { updateWick, dispatch, network, produce, abortTask } from './jobs.js';
import { computeLight, computeGloam, dusk, dawn, removeWick } from './night.js';
import { directorDawn, directorTick } from './director.js';

export { command, serialize, K };
export function newGame(seed, opts) {
  const S = coreNew(seed, opts);
  S.x.techs = TECHS;
  computeLight(S); totals(S);
  return S;
}
export function deserialize(str) {
  const S = coreLoad(str);
  S.x.techs = TECHS;
  computeLight(S); totals(S);
  S.x.level = tideLevel(S);
  computeGloam(S);
  return S;
}

function assign(S) {
  // fill wanted places, highest priority first; everyone left over carries
  const counts = new Map();
  for (const w of S.wicks) if (w.job) counts.set(w.job, (counts.get(w.job) || 0) + 1);
  const slots = S.buildings.filter(b => b.def.slots && b.done);
  for (const b of slots) {
    let n = counts.get(b.id) || 0;
    const want = b.paused || b.drowned || b.damage > 0.25 ? (b.drowned && b.b === 'capcellar' && S.tech.gloamFarming ? b.want : 0) : b.want;
    while (n > want) {
      const w = S.wicks.find(w => w.job === b.id);
      if (!w) break;
      w.job = 0; if (w.task && w.task.k !== 'sleep') w.task = null; w.carry = null; n--;
    }
    b.workers = n;
  }
  const order = slots.filter(b => !b.paused && !b.drowned && b.damage <= 0.25 && b.workers < b.want).sort((a, b) => b.prio - a.prio || a.workers - b.workers || a.id - b.id);
  if (!order.length) return;
  const free = S.wicks.filter(w => !w.job && (!w.task || w.task.k === 'sleep' || w.task.k === 'build' || (w.task.k === 'haul' && w.task.stage === 0)));
  for (const b of order) {
    if (!free.length) break;
    let bi = 0, bv = 1e9;
    free.forEach((w, i) => { const v = Math.hypot(w.x - b.x, w.y - b.y) - (w.sk[b.b] || 0) * 60; if (v < bv) bv = v, bi = i; });
    const w = free.splice(bi, 1)[0];
    abortTask(S, w); w.job = b.id; b.workers++;
  }
}

// Reservations are derived from live tasks, so an interrupted errand can never leak them.
function reconcile(S) {
  for (const b of S.buildings) b.inc = {}, b.resv = {};
  for (const w of S.wicks) {
    const t = w.task;
    if (!t || t.k !== 'haul') continue;
    const from = S.x.byId.get(t.from), to = S.x.byId.get(t.to);
    if (!to) continue;
    to.inc[t.g] = (to.inc[t.g] || 0) + t.n;
    if (t.stage === 0 && from) from.resv[t.g] = (from.resv[t.g] || 0) + t.n;
  }
}

function power(S, dt) {
  const P = S.x.powered; P.clear();
  const src = S.buildings.filter(b => b.def.power && b.done && !b.drowned && (!b.def.burns || b.fueled !== false));
  if (!src.length) return;
  for (const b of S.buildings) {
    if (b.def.kind !== 'work' || !b.done || b.paused || b.drowned) continue;
    for (const s of src) {
      if (Math.hypot(s.x - b.x, s.y - b.y) <= s.def.power) { P.set(b.id, Math.max(P.get(b.id) || 0, s.b === 'windmill' ? 0.4 + S.wind * 0.8 : 1)); }
    }
    if (P.has(b.id)) produce(S, b, dt * P.get(b.id) * 0.9, null);
  }
}

export function step(S) {
  if (S.lost || S.won) return;
  const dt = K.dt;
  const before = phase(S);
  S.tick++; S.t = Math.round(S.tick * dt * 10) / 10;
  let p = phase(S);
  const newDay = p < before;
  if (newDay) {
    S.day++;
    dawn(S);
    directorDawn(S);
    for (const b of S.buildings) if (b.def.burns && b.done) { totals(S); b.fueled = ['timber', 'peat', 'charcoal', 'oil'].some(g => (S.x.total[g] || 0) >= 4); if (b.fueled) { let need = b.def.burns; for (const g of ['timber', 'peat', 'charcoal', 'oil']) { need -= take(S, g, need / GOODS[g].fuel) * GOODS[g].fuel; if (need <= 0) break; } } }
    // cogheart automata wake
    if (count(S, 'clockhouse') && (S.x.total.cogheart || 0) >= 1 && S.wicks.filter(w => w.auto).length < 30) { take(S, 'cogheart', 1); const c = S.buildings.find(b => b.b === 'clockhouse'); addWick(S, c.x + 0.5, c.y + 2.5, true); S.flags.automaton = true; }
  }
  if (before < K.duskStart - 4 && p >= K.duskStart - 4) dusk(S);
  directorTick(S, dt, p);

  if (S.flare > 0) { S.flare -= dt; if (S.flare <= 0) S.x.lightDirty = true; }
  if (S.tick % 5 === 0) totals(S);
  if (S.tick % 25 === 0 || S.x.lightDirty) computeLight(S);
  if (S.tick % 5 === 0) { S.x.level = tideLevel(S); computeGloam(S); }
  S.wind = Math.max(0.1, Math.min(1, S.wind + (rand(S) - 0.5) * 0.02));

  if (S.tick % 5 === 1) assign(S);
  if (S.tick % 25 === 7) reconcile(S);
  const idle = [];
  for (let i = 0; i < S.wicks.length; i++) updateWick(S, S.wicks[i], dt, idle);
  if (S.tick % 3 === 0 && idle.length) dispatch(S, idle);
  if (S.tick % 5 === 2) network(S, dt * 5);
  // the ground remembers: feet wear paths in
  if (S.tick % 5 === 4) for (const w of S.wicks) if (w.task && !w.auto) { const i = idx(Math.max(0, Math.min(N - 1, w.x | 0)), Math.max(0, Math.min(N - 1, w.y | 0))); if (w.task.k !== 'sleep' && !S.occ[i] && S.wear[i] < 255) S.wear[i]++; }
  power(S, dt);
  if (S.tick % 5 === 3) environment(S, dt * 5);
}

function environment(S, dt) {
  // flames: the dark, sickness, rest
  const G = S.x.gloam;
  const dead = [];
  const infirm = S.buildings.find(b => b.b === 'infirmary' && b.done && b.workers && !b.drowned);
  for (const w of S.wicks) {
    const i = idx(Math.max(0, Math.min(N - 1, w.x | 0)), Math.max(0, Math.min(N - 1, w.y | 0)));
    if (G[i] && !w.auto && !(S.tech.stilts && S.occ[i] && S.x.level - S.map.height[i] < 1.8)) {
      // the night puts candles out: a moment's guttering, then gone
      w.dark = (w.dark || 0) + dt;
      w.flame = Math.max(1, w.flame - 8 * dt); w.morale = Math.max(0, w.morale - dt * 0.6);
      const grace = K.nightGrace * (S.tech.handLamps ? 4 : 1) * (w.tr.includes('owlish') ? 2 : 1) * (S.tech.glowblood ? 2 : 1);
      if (w.dark > grace) {
        if (S.tech.relighting && S.flags.relit !== S.day) {
          S.flags.relit = S.day; w.dark = 0; w.task = null; w.carry = null; w.scared = 0;
          w.x = S.buildings[0].x + 1.5; w.y = S.buildings[0].y + 3.5;
          log(S, 'good', w.name + ' was relit at the Hearth.', 2, [w.x, w.y]);
        } else dead.push(w);
      }
    } else if ((w.dark = 0) || !w.hungry && w.sick <= 0) w.flame = Math.min(S.perks.flameCap ? 130 : 100, w.flame + dt * (w.task?.k === 'sleep' ? 0.5 : 0.12));
    if (w.sick > 0) {
      w.sick -= dt; if (w.flame > 9 || w.hungry) w.flame -= dt * 0.35;
      if (infirm && (S.x.total.tincture || 0) >= 0.5) { take(S, 'tincture', 0.5); w.sick = 0; w.flame += 20; }
    }
    if (w.flame <= 0) dead.push(w);
    // sight
    if (S.tick % 10 === 3) reveal(S, w.x, w.y, (S.tech.wayfinding ? 7.5 : 6) * (S.tech.farSight ? 1.5 : 1));
    if (w.task?.k === 'sleep' && G[i] === 0) w.flame = Math.min(100, w.flame);
  }
  for (const w of dead) { S.flags.lastDeath = S.day; removeWick(S, w, w.dark > 0 ? 'was caught by the night and went out' : w.sick > 0 ? 'guttered with the pox' : w.hungry > 1 ? 'starved down to nothing' : G[idx(w.x | 0, w.y | 0)] ? 'went out in the night' : season(S) === 3 ? 'froze in the dark of winter' : 'guttered out'); }
  if (S.tick % 50 === 3) for (const b of S.buildings) if (b.done) reveal(S, b.x + b.def.size / 2, b.y + b.def.size / 2, (S.tech.farSight ? 1.5 : 1) * (b.def.reveal ? b.def.reveal : b.def.light ? b.def.light.r + 4 : 5));
  // the Hearth
  const h = S.buildings[0];
  // Siege: the Hearth's own glow keeps its stones dry, but once the night closes in all around, it starves.
  // Lamps or walls further out break the ring.
  let ringed = 0;
  for (let k = 0; k < 40; k++) { const a = (k / 40) * Math.PI * 2; if (G[idx((h.x + 1.5 + Math.cos(a) * 9) | 0, (h.y + 1.5 + Math.sin(a) * 9) | 0)]) ringed++; }
  const depth = S.x.level - S.map.height[idx(h.x + 1, h.y + 1)];
  S.x.siege = h.drowned ? 1 : Math.max(0, ringed / 40 - 0.5) * 2 * Math.max(0, Math.min(1, (depth - 1) / 2.5));
  if (S.x.siege > 0.04) {
    const was = S.heart;
    if (!h.drowned) log(S, 'warn', 'The night has ringed the Hearth. Light the ground further out, or wall it.', 2, [h.x + 1.5, h.y + 1.5], 'siege');
    S.heart -= K.heartDrain * dt * S.opts.pressure * (h.drowned ? 1 : 0.6 * S.x.siege);
    if (was > 75 && S.heart <= 75) log(S, 'warn', 'The Hearth hisses. The night is at its stones.', 3);
    if (was > 40 && S.heart <= 40) log(S, 'warn', 'The Hearth is guttering! Flare it, or light the ground around it.', 3);
  } else if (!(S.x.level > 0.5)) S.heart = Math.min(100, S.heart + dt * 0.12);
  // drowned stores spoil
  for (const b of S.buildings) if (b.drowned && b.def.kind === 'store') for (const g in b.inv) if (g !== 'stone' && g !== 'water') b.inv[g] = Math.max(0, b.inv[g] * (1 - 0.004 * dt));
  // rain fills cisterns, soot hangs in the air
  for (const b of S.buildings) if (b.def.rain && b.done && (b.inv.water || 0) < 60) b.inv.water = (b.inv.water || 0) + 0.12 * dt;
  let soot = 0;
  for (const b of S.buildings) if (b.def.soot && b.done && (b.working > S.tick - 10 || b.def.kind === 'light' && b.fueled)) soot += b.def.soot;
  S.soot = Math.max(0, Math.min(1, S.soot + soot * 0.00014 * dt - S.soot * 0.004 * dt));
  // courier moths: lures beside stores haul for free
  for (const l of S.buildings) {
    if (l.b !== 'mothlure' || !l.done) continue;
    const store = S.buildings.find(s => s.def.kind === 'store' && s.done && Math.hypot(s.x - l.x, s.y - l.y) <= 5);
    if (!store) continue;
    for (const hut of S.buildings) {
      if (hut.def.kind !== 'gather' || Math.hypot(hut.x - store.x, hut.y - store.y) > 10) continue;
      for (const g in hut.inv) { const n = Math.min(dt * 0.5, hut.inv[g] - (hut.resv[g] || 0), 300 - sum(store.inv)); if (n > 0) { hut.inv[g] -= n; store.inv[g] = (store.inv[g] || 0) + n; } }
    }
  }
  // reveal of endings, loss
  if (S.heart <= 0) end(S, 'engulfed');
  else if (pop(S) === 0) end(S, 'snuffed');
  else if (S.despair >= 100) end(S, 'despair');
  else if (S.dawn.stage >= 4) win(S);
}

export const LOSSES = {
  engulfed: { name: 'Engulfed', text: 'The night closed over the Hearth, and the first flame went out.', cause: 'The Gloam stayed on the Hearth too long. Ring it with light or raise walls before the tide line reaches it; the Flare can buy one night.' },
  snuffed: { name: 'Snuffed Out', text: 'There is nobody left to tend the flame.', cause: 'Every Wick guttered: from hunger, cold, sickness or the night. Keep food ahead of numbers, fuel ahead of winter, and light where they work.' },
  despair: { name: 'The Long Walk', text: 'One by one, they chose the dark.', cause: 'Spirits stayed low for too many mornings. Varied food, mead, beds and fewer losses lift them; a festival or a last feast can turn it around.' },
};
function end(S, how) {
  S.lost = { how, day: S.day, ...LOSSES[how] };
  turning(S, LOSSES[how].name + '.');
  log(S, 'loss', LOSSES[how].text, 3);
}
export function scores(S) {
  const by = {};
  for (const id in S.tech) by[TECHS[id].branch] = (by[TECHS[id].branch] || 0) + 1;
  const n = (t) => count(S, t);
  return {
    dawn: (by.flame || 0) + (S.tech.everflame ? 8 : 0) + n('lighthouse') + n('bonfire') * 3 + n('oillamp') * 0.3 + Math.min(6, S.stats.burned / 400),
    moss: (by.glow || 0) + (S.tech.moonmoss ? 8 : 0) + n('glowlamp') * 0.4 + n('moonmoss') * 0.2 + n('mothertree') * 4,
    sky: (by.sky || 0) + n('balloon') * 2 + n('prismbeacon') + n('skyhook') * 4 + n('sunlamp') * 0.3 - 2,
    clock: (by.gear || 0) + (S.tech.tinkers ? 8 : 0) + n('orrery') * 4 + n('cable') * 0.15 + S.wicks.filter(w => w.auto).length * 0.3 - 1,
  };
}
function win(S) {
  const s = scores(S);
  const ending = Object.keys(s).reduce((a, b) => (s[b] > s[a] ? b : a));
  S.won = { ending, day: S.day, t: S.t };
  turning(S, 'The sun came home.');
}
