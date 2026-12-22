// An automated player. It sees what a player sees and acts only through command().
import { command, newGame, step, K } from '../src/sim/sim.js';
import { BUILDINGS } from '../src/data/buildings.js';
import { TECHS, TECH_IDS } from '../src/data/techs.js';
import { RECIPES } from '../src/data/recipes.js';
import { GOODS } from '../src/data/goods.js';
import { STAGES } from '../src/data/world.js';
import { N, NODE, NODE_NAMES, T, idx } from '../src/sim/map.js';
import { canPlace, techAvailable, unlocked, totals, pop, housing, count, recipesFor, sum, season, tidePeak, RECIPES_BY_B } from '../src/sim/core.js';
import { wallHeight } from '../src/sim/night.js';

export const PROFILES = {
  competent: { think: 3, miss: 0.08, lag: 2 },
  newcomer: { think: 14, miss: 0.4, lag: 5, noEmergency: false, sloppy: true },
  optimiser: { think: 1, miss: 0, lag: 0, tight: true },
  greedy: { think: 3, miss: 0.08, lag: 2, grow: 1.5, lamps: 0.6 },
  turtle: { think: 3, miss: 0.08, lag: 2, grow: 0.75, lamps: 1.6, walls: true },
  explorer: { think: 3, miss: 0.08, lag: 2, explore: 4 },
  neglect: { think: 25, miss: 0.6, lag: 9, lamps: 0, noEmergency: true, ignore: true },
  flame: { think: 3, miss: 0.08, lag: 2, path: { light: 'everflame', creed: 'lampmothers', ground: 'greatWall', carry: 'cableways', power: 'boilers' }, favour: 'flame' },
  glow: { think: 3, miss: 0.08, lag: 2, path: { light: 'moonmoss', creed: 'lampmothers', ground: 'stilts', carry: 'canals', power: 'windSails' }, favour: 'glow' },
  stone: { think: 3, miss: 0.08, lag: 2, path: { light: 'everflame', creed: 'lampmothers', ground: 'greatWall', carry: 'canals', power: 'windSails' }, favour: 'stone' },
  gear: { think: 3, miss: 0.08, lag: 2, path: { light: 'moonmoss', creed: 'tinkers', ground: 'greatWall', carry: 'cableways', power: 'boilers' }, favour: 'gear' },
  sky: { think: 3, miss: 0.08, lag: 2, path: { light: 'moonmoss', creed: 'lampmothers', ground: 'stilts', carry: 'cableways', power: 'windSails' }, favour: 'sky' },
  chaos: { think: 1, miss: 0, lag: 0, chaos: true },
};

export function makeBot(S, profileName = 'competent', seed = 7) {
  const P = { grow: 1, lamps: 1, explore: 1, path: null, ...PROFILES[profileName] };
  let r = seed * 2654435761 >>> 0;
  const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
  if (!P.path) P.path = { light: rnd() < 0.5 ? 'everflame' : 'moonmoss', creed: rnd() < 0.5 ? 'lampmothers' : 'tinkers', ground: rnd() < 0.5 ? 'greatWall' : 'stilts', carry: rnd() < 0.5 ? 'cableways' : 'canals', power: rnd() < 0.5 ? 'windSails' : 'boilers' };
  const C = N / 2;
  const cmd = (c) => command(S, c);
  const tot = (g) => S.x.total[g] || 0;
  const have = (type) => count(S, type, false);
  const mine = (type) => S.buildings.filter(b => b.b === type);

  // ---- find a spot near a point
  function spot(type, ox, oy, maxR = 30, extra) {
    const d = BUILDINGS[type];
    for (let ring = 2; ring < maxR; ring++) {
      const steps = Math.max(8, ring * 6);
      const start = rnd() * steps;
      for (let k = 0; k < steps; k++) {
        const a = ((k + start) / steps) * Math.PI * 2;
        const x = Math.round(ox + Math.cos(a) * ring - d.size / 2), y = Math.round(oy + Math.sin(a) * ring - d.size / 2);
        // keep a walking gap between buildings
        let crowded = false;
        if (d.size > 1) for (let j = -1; j <= d.size && !crowded; j++) for (let i = -1; i <= d.size; i++) { const o = S.occ[idx(x + i, y + j)]; if (o && !o.def.walk && !o.def.road && o.def.size > 1) { crowded = true; break; } }
        if (crowded) continue;
        if (canPlace(S, type, x, y)) continue;
        if (extra && !extra(x, y)) continue;
        return [x, y];
      }
    }
    return null;
  }
  function build(type, ox = C, oy = C, maxR = 30, extra) {
    const p = spot(type, ox, oy, maxR, extra);
    if (!p) return false;
    return cmd({ type: 'place', b: type, x: p[0], y: p[1] }).ok;
  }
  // a site for a gather hut: where the reserves are richest and nearest
  function nodeSite(type) {
    const d = BUILDINGS[type], kind = NODE_NAMES.indexOf(d.node);
    let best = null, bv = -1e9;
    const owned = mine(type);
    for (let y = 4; y < N - 4; y += 3) for (let x = 4; x < N - 4; x += 3) {
      if (S.shroud[idx(x, y)]) continue;
      let n = 0;
      for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) { const k = idx(Math.max(0, Math.min(N - 1, x + i)), Math.max(0, Math.min(N - 1, y + j))); if (S.map.node[k] === kind && S.map.amt[k] > 0) n++; }
      if (n < 3) continue;
      if (owned.some(o => Math.hypot(o.x - x, o.y - y) < 6)) n *= 0.3;
      const v = Math.min(n, 20) * 1.4 - Math.hypot(x - C, y - C);
      if (v > bv) bv = v, best = [x, y];
    }
    return best;
  }
  const nodesLeft = (b) => { if (!b.def.node) return 1; const kind = NODE_NAMES.indexOf(b.def.node); let n = 0; const R = b.def.radius; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { if (i * i + j * j > R * R) continue; const x = b.x + 1 + i, y = b.y + 1 + j; if (x < 0 || y < 0 || x >= N || y >= N) continue; const k = idx(x, y); if (S.map.node[k] === kind && S.map.amt[k] > 0) n++; } return n; };

  // ---- research choice: a weighted walk toward the Dawnwell
  const needScore = (t) => {
    let s = 100 - t.tier * 18 - t.work * 0.05;
    if (P.favour && t.branch === P.favour) s += 28;
    const vital = { cordage: 60, candlecraft: 55, clayDig: 45, charring: 50, brickwork: 45, cellars: 30, mortar: 35, grottos: 20, masonry: 15, papermaking: 35, priorities: 10, weaving: 30, delving: 34, smelting: 32, gearwrights: 30, glassblowing: 34, standingOrders: 14, carryFrames: 34, roads: 22, apiary: 22, composting: 14, stormLanterns: 30, windbreaks: 20, soapmaking: 22, leaching: 18, lampOil: 30, mothLures: 16, peatCutting: 24, preserving: 28, toolmaking: 24, toolUse: 16, longhouses: 26, wireDrawing: 24, lenscraft: 26, shardDelving: 26, bottledSun: 24, springs: 20, duskstone: 28, prismatics: 26, mothsilk: 20, sailmaking: 20, liftBreath: 18, glowjelly: 22, physic: 14, sporelore: 14, lighthouses: 12, inkmaking: 16, dawnwell: 500 };
    s += vital[t.id] || 0;
    if (goalTechs.has(t.id)) s += 140;
    if (t.capstone) { const caps = TECH_IDS.filter(k => S.tech[k] && TECHS[k].capstone).length; s += caps < 2 && Object.keys(S.tech).length > 45 ? 70 : -30; }
    if (t.excl) s += P.path[t.excl] === t.id ? 30 : -1000;
    return s;
  };
  let stuck = { id: null, since: 0, p: 0 }; const shelved = new Map();
  // goods demanded by the Dawnwell or a half-built site that nothing can yet make -> research toward them
  let goalTechs = new Set();
  function plotGoals() {
    goalTechs = new Set();
    const need = [];
    if (S.tech.dawnwell) for (let k = S.dawn.stage; k < 4; k++) need.push(...Object.keys(STAGES[k].cost));
    const seen = new Set();
    const chain = (id) => { if (!id || S.tech[id]) return; goalTechs.add(id); TECHS[id].req.forEach(chain); for (const g in TECHS[id].cost) good(g); };
    const good = (g) => {
      if (seen.has(g)) return; seen.add(g);
      if (Object.values(BUILDINGS).some(b => b.kind === 'gather' && (b.out === g || b.by?.[g]) && (!b.tech || S.tech[b.tech]))) return;
      const ok = Object.values(RECIPES).find(r => r.out[g] && (!r.tech || S.tech[r.tech]) && (!BUILDINGS[r.b].tech || S.tech[BUILDINGS[r.b].tech]));
      if (ok) { Object.keys(ok.in).forEach(good); return; }
      const r = Object.values(RECIPES).find(r => r.out[g]);
      if (r) { chain(BUILDINGS[r.b].tech); chain(r.tech); Object.keys(r.in).forEach(good); }
      else chain(Object.values(BUILDINGS).find(b => b.out === g)?.tech);
    };
    need.forEach(good);
  }
  function research() {
    plotGoals();
    if (S.research && goalTechs.size && !goalTechs.has(S.research) && [...goalTechs].some(id => techAvailable(S, id))) S.research = null;
    if (S.research) {
      const prog = (S.rprog[S.research] || 0) + Object.values(S.rstore[S.research] || {}).reduce((a, b) => a + b, 0);
      if (stuck.id !== S.research || prog > stuck.p + 0.01) stuck = { id: S.research, since: S.t, p: prog };
      else if (S.t - stuck.since > 500 && S.research !== 'dawnwell') { shelved.set(S.research, S.t + 900); S.research = null; } else return;
      if (S.research) return;
    }
    let best = null, bv = -500;
    for (const id of TECH_IDS) {
      if (!techAvailable(S, id)) continue;
      const t = TECHS[id];
      // don't start what the town cannot supply
      let can = true;
      // never made yet is fine, as long as something we know how to build could make it
      for (const g in t.cost) if (!tot(g) && !gatherer(g) && !Object.values(RECIPES).some(r => r.out[g] && (!r.tech || S.tech[r.tech]) && unlocked(S, BUILDINGS[r.b]))) can = false;
      let v = needScore(t) - (can ? 0 : 400) - ((shelved.get(id) || 0) > S.t ? 90 : 0) + rnd() * 8;
      if (v > bv) bv = v, best = id;
    }
    if (best) cmd({ type: 'research', tech: best });
  }

  // ---- what goods are we short of, in order of urgency
  function wantsList() {
    const W = {};
    const add = (g, n, pri) => { if (!W[g] || W[g].pri < pri) W[g] = { n: Math.max(n, W[g]?.n || 0), pri }; else W[g].n = Math.max(W[g].n, n); };
    const people = pop(S);
    add('timber', 40, 6); add('stone', 30, 5); add('plank', 30, 5.5); add('berry', 20 + people, 7); add('mash', people * 2.2, 8);
    add('water', 12, 7.5); add('reed', 14, 4);
    if (have('torch')) add('timber', 40 + have('torch') * 3, 6);
    add('wax', 12, 4);
    if (S.tech.candlecraft) add('candle', 10 + have('candlepost') * 2 + have('torch'), 6);
    if (S.tech.cordage) add('rope', 14, 4);
    if (S.tech.charring) add('charcoal', 16, 4);
    if (S.tech.brickwork) add('brick', 24, 3.5);
    if (season(S) >= 2) { add('charcoal', 10 + people, 6); add('timber', 40 + people * 2, 6.5); }
    if (S.tech.preserving && season(S) >= 2) add('preserve', people * 2, 6);
    if (S.tech.lampOil && have('oillamp') + have('lighthouse')) add('oil', 8 + have('oillamp') + have('lighthouse') * 4, 6);
    if (have('glowlamp')) add('jelly', 6 + have('glowlamp'), 6);
    if (have('sunlamp')) add('sunbottle', 3, 5);
    if (S.tech.soapmaking) add('soap', Math.ceil(people / 3), 4.5);
    if (S.tech.brewing) add('mead', people * 0.6, S.despair > 20 ? 7 : 3.5);
    if (S.tech.honeycakes) add('cake', people, 3);
    if (S.research) { const t = TECHS[S.research], h = S.rstore[S.research] || {}; for (const g in t.cost) { const n = t.cost[g] - (h[g] || 0); if (n > 0) add(g, n, 6.8); } }
    if (S.dawn.stage < 4 && have('dawnwell')) for (const g in STAGES[S.dawn.stage].cost) { const n = STAGES[S.dawn.stage].cost[g] - (S.dawn.have[g] || 0); if (n > 0) add(g, n, 6.5); }
    for (const b of S.buildings) if (!b.done) for (const g in b.def.cost) add(g, b.def.cost[g] - (b.in[g] || 0), 6.2);
    // chase intermediates
    for (let pass = 0; pass < 4; pass++) for (const g of Object.keys(W)) {
      if (tot(g) >= W[g].n) continue;
      const r = bestRecipe(g);
      if (r) for (const i in r.in) add(i, Math.min(30, r.in[i] * 6), W[g].pri - 0.15 * (pass + 1));
    }
    return W;
  }
  function bestRecipe(g) {
    let best = null, bv = -1e9;
    for (const r of Object.values(RECIPES)) {
      if (!r.out[g] || (r.tech && !S.tech[r.tech]) || !unlocked(S, BUILDINGS[r.b])) continue;
      let v = r.out[g] / r.t;
      for (const i in r.in) v -= tot(i) >= r.in[i] * 2 ? 0 : S.stats.produced[i] || gatherer(i) ? 0.3 : 2;
      if (Object.keys(r.out)[0] !== g) v -= 0.5;
      if (have(r.b)) v += 0.15;
      if (v > bv) bv = v, best = r;
    }
    return best;
  }
  const gatherer = (g) => Object.values(BUILDINGS).find(b => b.kind === 'gather' && (b.out === g || b.by?.[g]) && unlocked(S, b));

  // ---- staffing: every hut and workshop earns its hands by how short its output is
  function staff(W) {
    const workers = S.wicks.length;
    const hungry = tot('mash') + tot('cake') + tot('preserve') + tot('berry') * 0.6 < pop(S) * 1.5;
    const jobs = [];
    for (const b of S.buildings) {
      if (!b.def.slots || !b.done) continue;
      let v = 0, n = b.def.slots;
      if (b.b === 'study') { v = S.research ? 6 : 0; n = Math.min(3, 1 + Math.floor(workers / 14)); }
      else if (b.b === 'dawnwell') { v = 8.5; n = 4; }
      else if (b.def.kind === 'gather') {
        const g = b.def.out, w = W[g];
        const short = w ? Math.max(0, 1 - tot(g) / Math.max(1, w.n)) : 0;
        v = short > 0 ? w.pri * (0.35 + short) : tot(g) < 30 ? 1 : 0;
        for (const x in b.def.by || {}) if (W[x] && tot(x) < W[x].n) v = Math.max(v, W[x].pri * 0.5);
        if (nodesLeft(b) === 0) { v *= 0.4; if (!['bloom', 'reeds', 'tree', 'bush'].includes(b.def.node) && rnd() < 0.3 && nodeSite(b.b)) cmd({ type: 'demolish', id: b.id }); }
        if (b.b === 'capcellar' || b.b === 'well') n = b.def.slots;
      } else if (b.def.kind === 'work') {
        // pick the recipe whose output we want most
        let best = null, bv = 0;
        for (const r of recipesFor(S, b)) {
          const out = Object.keys(r.out)[0], w = W[out];
          if (!w) continue;
          let s = Math.max(0, 1 - tot(out) / Math.max(1, w.n)) * w.pri;
          for (const i in r.in) if (tot(i) + (b.in[i] || 0) < r.in[i]) s *= 0.25;
          if (s > bv) bv = s, best = r;
        }
        if (best) { if (b.recipe !== best.id) cmd({ type: 'recipe', id: b.id, r: best.id }); v = bv; } else v = 0;
        if (b.def.dips && S.policy.dip && pop(S) < housing(S) && tot('wax') >= 4 && tot('reed') >= 2) v = Math.max(v, 6);
      } else { v = b.b === 'infirmary' ? 2.5 : 1; n = 1; }
      if (hungry && (b.b === 'garden' || b.b === 'cookpot' || b.b === 'well')) v += 6;
      if (b.drowned) v = 0;
      jobs.push({ b, v, n });
    }
    jobs.sort((a, b) => b.v - a.v);
    const haulers = Math.max(1, Math.round(workers * (P.sloppy ? 0.2 : S.tech.cableways || S.tech.canals ? 0.28 : 0.36)));
    let free = workers - haulers;
    const given = new Map(jobs.map(j => [j.b.id, 0]));
    // one each first, then fill the most wanted
    for (const j of jobs) if (j.v > 1.2 && free > 0) given.set(j.b.id, 1), free--;
    for (const j of jobs) { if (j.v <= 2) continue; while (free > 0 && given.get(j.b.id) < j.n) given.set(j.b.id, given.get(j.b.id) + 1), free--; }
    for (const j of jobs) { if (j.b.want !== given.get(j.b.id)) cmd({ type: 'want', id: j.b.id, n: given.get(j.b.id) }); cmd({ type: 'prio', id: j.b.id, n: j.v > 6 ? 2 : j.v > 2 ? 1 : 0 }); }
  }

  const pending = () => S.buildings.filter(b => !b.done && !b.def.road && !b.def.wall).length;
  const canAfford = (type) => Object.entries(BUILDINGS[type].cost).every(([g, n]) => tot(g) >= n * 0.5 || S.stats.produced[g] > n);
  function tryBuild(type, maxPending = 3) {
    if (!unlocked(S, BUILDINGS[type]) || pending() >= maxPending || !canAfford(type)) return false;
    const d = BUILDINGS[type];
    if (d.node) { const s = nodeSite(type); return s ? build(type, s[0], s[1], 10) : false; }
    if (type === 'garden' || type === 'capcellar') return build(type, C, C, 30, (x, y) => S.map.height[idx(x, y)] >= 2.6);
    if (type === 'well') return build(type, C, C, 26, (x, y) => S.map.height[idx(x, y)] >= 2.2);
    return build(type, C, C, 34, (x, y) => S.map.height[idx(x, y)] >= 2.7);
  }

  // a site nobody can supply blocks everything queued behind it: take it down, as a player would
  const siteSeen = new Map();
  function clearStalled() {
    for (const b of S.buildings) {
      if (b.done || b.def.wall) continue;
      const got = Object.values(b.in).reduce((a, c) => a + c, 0) + b.build * 100;
      const e = siteSeen.get(b.id);
      if (!e || got > e.got + 0.01) siteSeen.set(b.id, { got, at: S.t });
      else if (S.t - e.at > 600 && !b.def.unique) cmd({ type: 'demolish', id: b.id });
    }
  }
  // the great works need a lot of level ground: clear small things for them if need be
  function placeGreat(type) {
    const d = BUILDINGS[type];
    let best = null, bv = 1e9;
    for (let y = 3; y < N - d.size - 3; y++) for (let x = 3; x < N - d.size - 3; x++) {
      const why = canPlace(S, type, x, y);
      const dist = Math.hypot(x + d.size / 2 - C, y + d.size / 2 - C);
      if (why && why !== 'Something is already here') continue;
      const inWay = new Set();
      let ok = true;
      for (let j = 0; j < d.size && ok; j++) for (let i = 0; i < d.size; i++) {
        const k = idx(x + i, y + j), o = S.occ[k];
        if (o) { if (o.def.size > 2 || o.def.unique || o.def.capstone) { ok = false; break; } inWay.add(o); }
        else if (S.shroud[k] || S.map.type[k] === T.CLIFF || S.map.type[k] === T.WATER || (S.map.node[k] && S.map.amt[k] > 0 && NODE_NAMES[S.map.node[k]] !== 'bush')) { ok = false; break; }
      }
      const v = dist + inWay.size * 4;
      if (ok && v < bv) bv = v, best = [x, y, inWay];
    }
    if (!best) return;
    for (const o of best[2]) cmd({ type: 'demolish', id: o.id });
    cmd({ type: 'place', b: type, x: best[0], y: best[1] });
  }
  // the smaller tools a player reaches for once they exist: depots, paths, walls, water and sky
  function conveniences() {
    const some = (p) => rnd() < p;
    const stores = S.buildings.filter(b => b.def.kind === 'store');
    if (some(0.08) && unlocked(S, BUILDINGS.depot) && have('depot') < 4) {
      const far = S.buildings.find(b => b.def.kind === 'gather' && !stores.some(s => Math.hypot(s.x - b.x, s.y - b.y) < 9));
      if (far) return build('depot', far.x, far.y, 6);
    }
    if (some(0.05) && S.tech.cisterns && have('cistern') < 2) return tryBuild('cistern', 4);
    if (some(0.05) && S.tech.balloons && have('balloon') < 2) return tryBuild('balloon', 4);
    if (some(0.06) && S.tech.roads && have('road') < 30 && tot('stone') > 25) { // wear a street toward a busy hut
      const huts = S.buildings.filter(b => b.def.kind === 'gather'), h = huts[(rnd() * huts.length) | 0];
      if (h) for (let k = 2; k < 9; k++) cmd({ type: 'place', b: 'road', x: Math.round(C + (h.x - C) * k / 10), y: Math.round(C + (h.y - C) * k / 10) });
      return;
    }
    if (some(0.04) && S.tech.bridges && have('bridge') < 6) for (let k = 0; k < 400; k++) { const x = (rnd() * N) | 0, y = (rnd() * N) | 0; if (Math.hypot(x - C, y - C) < 30 && cmd({ type: 'place', b: 'bridge', x, y }).ok) return; }
    const wall = S.tech.greatWall && tot('concrete') > 12 ? 'rampart' : S.tech.sluices && tot('copper') > 4 && some(0.2) ? 'gate' : S.tech.masonry && tot('stone') > 40 ? 'dike' : null;
    if (wall && some(0.05) && have('dike') + have('rampart') + have('gate') < 40) { // a short run across a low approach
      const a = rnd() * Math.PI * 2;
      for (let k = -3; k <= 3; k++) cmd({ type: 'place', b: wall, x: Math.round(C + Math.cos(a) * 13 - Math.sin(a) * k), y: Math.round(C + Math.sin(a) * 13 + Math.cos(a) * k) });
      return;
    }
    if (some(0.05) && S.secrets.ashLines && have('ashline') < 20 && tot('ash') > 30) { const a = rnd() * Math.PI * 2; for (let k = -3; k <= 3; k++) cmd({ type: 'place', b: 'ashline', x: Math.round(C + Math.cos(a) * 11 - Math.sin(a) * k), y: Math.round(C + Math.sin(a) * 11 + Math.cos(a) * k) }); return; }
    if (some(0.05) && S.tech.canals && have('barge') < 3 && tot('stone') > 15) { // dig a short basin and dock on it
      const hubs = S.buildings.filter(b => b.def.slots), h = hubs[(rnd() * hubs.length) | 0];
      if (h && !mine('barge').some(o => Math.hypot(o.x - h.x, o.y - h.y) < 12)) {
        const x = h.x + 3, y = h.y;
        for (let k = 0; k < 4; k++) cmd({ type: 'place', b: 'canal', x: x + k, y: y + 2 });
        cmd({ type: 'place', b: 'barge', x, y });
      }
    }
  }
  function construct(W) {
    clearStalled();
    conveniences();
    if (S.tech.dawnwell && !have('dawnwell')) placeGreat('dawnwell');
    const people = pop(S);
    const mp = P.tight ? 4 : 3;
    // the basics, then whatever the shortage list asks for
    const base = ['woodcot', 'garden', 'sawpit', 'quarry', 'cookpot', 'well', 'chandlery', 'study', 'reedcut'];
    for (const t of base) if (!have(t)) { if (tryBuild(t, mp)) return; }
    if (people + 1 >= housing(S) && housing(S) < Math.min(90, 8 + S.day * 0.9 * P.grow) && !S.buildings.some(b => b.def.kind === 'house' && !b.done)) {
      if (tot('mash') + tot('berry') + tot('cake') + tot('preserve') > people) if (tryBuild('longhouse', mp) || tryBuild('cottage', mp)) return;
    }
    const scale = (t) => ({ woodcot: 1 + people / 18, garden: 1 + people / 9, cookpot: 1 + people / 24, well: 1 + people / 16, quarry: 1 + people / 40, sawpit: 1 + people / 30, chandlery: 1 + people / 30, reedcut: 1 + people / 35, kiln: 1 + people / 30, claypit: 1 + people / 40 }[t] || 1 + people / 55);
    const list = Object.entries(W).filter(([g, w]) => tot(g) < w.n * 0.6).sort((a, b) => b[1].pri - a[1].pri);
    for (const [g] of list) {
      const gh = gatherer(g);
      let type = gh?.id;
      const rec = !type ? bestRecipe(g) : null;
      if (rec) type = rec.b;
      if (!type) continue;
      const n = have(type);
      if (n >= Math.floor(scale(type))) continue;
      if (tryBuild(type, mp)) return;
    }
    if (tot('berry') + tot('mash') + tot('cake') < people * 3 && have('garden') < 1 + people / 5) if (tryBuild('garden', mp)) return;
    // storage
    const stores = S.buildings.filter(b => b.def.kind === 'store' && !b.def.keeps && !b.def.only);
    const used = stores.reduce((a, b) => a + sum(b.inv), 0), cap = stores.reduce((a, b) => a + b.def.cap, 0);
    if (used > cap * 0.6 && !stores.some(b => !b.done)) if (tryBuild('storehouse', mp)) return;
    if (S.tech.cellars && have('cellar') < 1 + people / 40) if (tryBuild('cellar', mp)) return;
    if (S.tech.cableways && have('cable') < 2 + people / 8 && tot('gear') >= 1) { const far = S.buildings.filter(b => b.done && b.def.slots).sort(() => rnd() - 0.5).find(b => !mine('cable').some(c => Math.hypot(c.x - b.x, c.y - b.y) < 7)); if (far && build('cable', far.x, far.y, 6)) return; }
    if (S.tech.mothLures && have('mothlure') < 2) if (tryBuild('mothlure', mp)) return;
    if (S.tech.windbreaks && have('windbreak') < Math.min(6, S.day / 6)) if (tryBuild('windbreak', mp)) return;
    if (S.tech.windSails && have('windmill') < 3) if (tryBuild('windmill', mp)) return;
    if (S.tech.boilers && have('boiler') < 2) if (tryBuild('boiler', mp)) return;
    if (S.tech.physic && !have('infirmary')) if (tryBuild('infirmary', mp)) return;
    if (S.tech.lampmothers && !have('shrine')) if (tryBuild('shrine', mp)) return;
    if (S.tech.tinkers && !have('clockhouse')) if (tryBuild('clockhouse', mp)) return;
    if (S.tech.bells && !have('belltower')) if (tryBuild('belltower', mp)) return;
    if (S.tech.kites && have('scoutpost') < 2) { if (build('scoutpost', C + (rnd() - 0.5) * 30, C + (rnd() - 0.5) * 30, 10)) return; }
    for (const id of ['sunforge', 'mothertree', 'bastion', 'orrery', 'skyhook']) if (S.tech[id] && !have(id)) if (tryBuild(id, mp)) return;
  }

  // ---- hold back the night
  function defend() {
    if (P.lamps === 0) return;
    const peak = tidePeak(S, S.day + 2) + (S.dir.queue[0]?.kind === 'deeptide' && S.dir.queue[0].day <= S.day + 2 ? 1.25 * P.lamps : 0) + (P.lamps - 1) * 0.6;
    // every important building should be lit if the tide will reach its footing
    const L = S.x.light;
    let placed = 0;
    if (S.buildings.filter(b => !b.done && b.def.kind === 'light').length >= 2) placed = 99;
    const targets = S.buildings.filter(b => b.def.kind !== 'infra' && b.def.kind !== 'light' && !b.def.sky).sort((a, b) => (a.b === 'hearth' ? -1 : b.b === 'hearth' ? 1 : (S.map.height[idx(a.x, a.y)] - S.map.height[idx(b.x, b.y)])));
    for (const b of targets) {
      if (placed >= 1 + (S.day > 20 ? 1 : 0)) break;
      const i = idx(b.x + (b.def.size >> 1), b.y + (b.def.size >> 1));
      const depth = peak - S.map.height[i];
      if (depth <= 0 && b.b !== 'hearth') continue;
      const need = 0.05 + 0.055 * Math.max(0, depth - 1);
      let weakest = 1, wx = 0, wy = 0;
      for (const [ox, oy] of [[b.def.size >> 1, b.def.size >> 1]]) { const k = idx(b.x + ox, b.y + oy); if (L[k] < weakest) weakest = L[k], wx = b.x + ox, wy = b.y + oy; }
      if (weakest > need + (b.b === 'hearth' ? 0.12 : 0.02)) continue;
      const lamp = ['prismbeacon', 'lighthouse', 'mothertree', 'bonfire', 'sunlamp', 'oillamp', 'glowlamp', 'moonmoss', 'candlepost', 'torch'].find(t => {
        const d = BUILDINGS[t];
        if (!unlocked(S, d) || !canAfford(t)) return false;
        const f = d.light.fuel;
        if (f && f !== 'fuel' && tot(f) < 2) return false;
        if (t === 'sunlamp') return tot('sunbottle') > 2;
        if (t === 'bonfire') return have(t) < 2 && tot('charcoal') + tot('timber') > 60;
        if (t === 'lighthouse') return have(t) < 3;
        return true;
      });
      if (!lamp) break;
      if (build(lamp, wx, wy, 5)) placed++;
    }
    // walls across the low approaches
    if (P.walls && (S.tech.masonry) && have('dike') + have('rampart') < S.day * 3) {
      const type = S.tech.greatWall ? 'rampart' : 'dike';
      for (let k = 0; k < 4; k++) { const a = rnd() * Math.PI * 2, x = Math.round(C + Math.cos(a) * 12), y = Math.round(C + Math.sin(a) * 12); if (tot(type === 'rampart' ? 'concrete' : 'stone') > 6) cmd({ type: 'place', b: type, x, y }); }
    }
    if (!P.noEmergency) {
      if (S.heart < 55 && S.x.level > 1) { cmd({ type: 'flare' }); for (let k = 0; k < 6; k++) { const a = rnd() * 6.3; build('torch', C + Math.cos(a) * 4, C + Math.sin(a) * 4, 5); } }
      if (S.despair > 40) { if (!cmd({ type: 'festival' }).ok && S.despair > 70) cmd({ type: 'feast' }); }
      if (pop(S) <= 2) cmd({ type: 'kindle' });
    }
  }

  function explore() {
    if (S.wicks.filter(w => w.task?.k === 'explore' || w.task?.k === 'move').length >= (P.explore > 1 ? 2 : 1)) return;
    if (pop(S) < 6 || S.x.level > 0.3 || S.t % K.day > 150) return;
    if (rnd() > 0.05 * P.explore) return;
    const known = S.map.pois.filter(p => !p.found && !S.shroud[p.i]);
    const d = (p) => Math.hypot((p.i % N) - C, ((p.i / N) | 0) - C);
    if (known.length) { known.sort((a, b) => d(a) - d(b)); cmd({ type: 'explore', poi: known[0].id }); return; }
    // scout the fog, pushing outward
    for (let tries = 0; tries < 30; tries++) {
      const a = rnd() * Math.PI * 2, rr = 14 + rnd() * Math.min(34, S.day * 1.6 + 6);
      const x = Math.round(C + Math.cos(a) * rr), y = Math.round(C + Math.sin(a) * rr);
      if (x > 1 && y > 1 && x < N - 1 && y < N - 1 && S.shroud[idx(x, y)]) { cmd({ type: 'scout', i: idx(x, y) }); return; }
    }
  }

  function chaos() {
    const types = Object.keys(BUILDINGS), kinds = ['place', 'demolish', 'want', 'prio', 'pause', 'recipe', 'research', 'gather', 'move', 'explore', 'scout', 'festival', 'flare', 'feast', 'kindle', 'trade', 'keep', 'auto', 'dip', 'rations'];
    for (let n = 0; n < 4; n++) {
      const type = kinds[(rnd() * kinds.length) | 0];
      const b = S.buildings[(rnd() * S.buildings.length) | 0];
      if (type === 'demolish' && rnd() < 0.8) continue;
      cmd({ type, b: types[(rnd() * types.length) | 0], x: (C - 14 + rnd() * 28) | 0, y: (C - 14 + rnd() * 28) | 0, id: b.id, n: ((rnd() * 8) | 0) - 2, r: recipesFor(S, b)[0]?.id, tech: TECH_IDS[(rnd() * TECH_IDS.length) | 0], i: (rnd() * N * N) | 0, poi: S.map.pois[(rnd() * S.map.pois.length) | 0].id, wick: S.wicks[(rnd() * S.wicks.length) | 0]?.id, on: rnd() < 0.5 });
    }
  }

  let next = 0;
  return function act() {
    if (S.t < next || S.lost || S.won) return;
    next = S.t + P.think * (0.7 + rnd() * 0.6);
    totals(S);
    if (S.t < 45) { // the first minute: by hand
      if (!S.wicks.some(w => w.task?.k === 'hand')) { const kinds = tot('timber') < 20 ? NODE.TREE : NODE.BUSH; let best = -1, bv = 1e9; for (let y = C - 14; y < C + 14; y++) for (let x = C - 14; x < C + 14; x++) { const k = idx(x, y); if (S.map.node[k] === kinds && S.map.amt[k] > 0) { const d = Math.hypot(x - C, y - C); if (d < bv) bv = d, best = k; } } if (best >= 0) cmd({ type: 'gather', i: best }); }
    }
    if (P.chaos) { chaos(); }
    if (rnd() < P.miss) return;
    research();
    const W = wantsList();
    staff(W);
    construct(W);
    if (rnd() >= P.miss) defend();
    explore();
    if (S.dir.offer && (W[Object.keys(S.dir.offer.get)[0]]) && tot(Object.keys(S.dir.offer.give)[0]) > S.dir.offer.give[Object.keys(S.dir.offer.give)[0]] * 2) cmd({ type: 'trade' });
  };
}

export function play(profile, seed, maxHours = 9, onDay) {
  const S = newGame(seed);
  const bot = makeBot(S, profile, seed * 31 + 5);
  const max = (maxHours * 3600) / K.dt;
  let day = 0;
  const metrics = { lastUnlock: 0, maxGap: 0, seenTech: 0, crisisSurvived: 0, minStock: 0 };
  for (let i = 0; i < max && !S.lost && !S.won; i++) {
    step(S);
    if (i % 5 === 0) bot();
    if (i % 50 === 0) {
      const u = Object.keys(S.tech).length + Object.keys(S.found).length + S.stats.crises + Object.keys(S.stats.built).length;
      if (u !== metrics.seenTech) { metrics.maxGap = Math.max(metrics.maxGap, S.t - metrics.lastUnlock); metrics.lastUnlock = S.t; metrics.seenTech = u; }
    }
    if (S.day !== day) { day = S.day; onDay?.(S); }
  }
  return { S, metrics };
}
