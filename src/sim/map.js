// Seeded map with authored constraints: a meadow hollow ringed by four regions whose bearings vary per seed.
import { fbm, noise, hash2, rand, randInt } from './rng.js';
import { DISCOVERIES } from '../data/world.js';
export const N = 100;
export const BIOMES = ['meadow', 'bramble', 'fen', 'chalk', 'flats'];
export const T = { GRASS: 0, WOOD: 1, MARSH: 2, CHALK: 3, SAND: 4, WATER: 5, CLIFF: 6 };
export const NODE = { NONE: 0, TREE: 1, ROCK: 2, REEDS: 3, CLAY: 4, SAND: 5, PEAT: 6, VEIN: 7, BLOOM: 8, SHARD: 9, BUSH: 10 };
export const NODE_NAMES = ['', 'tree', 'rock', 'reeds', 'clay', 'sand', 'peat', 'vein', 'bloom', 'shard', 'bush'];
export const NODE_GOOD = [null, 'timber', 'stone', 'reed', 'clay', 'sand', 'peat', 'ore', 'nectar', 'sunshard', 'berry'];
export const NODE_MAX = [0, 24, 120, 30, 90, 140, 110, 160, 12, 14, 14];
export const idx = (x, y) => y * N + x;

export function generate(S, seed) {
  const height = new Array(N * N), type = new Array(N * N), biome = new Array(N * N), node = new Array(N * N).fill(0), amt = new Array(N * N).fill(0);
  const cx = N / 2, cy = N / 2;
  const rot = (randInt(S, 4) * Math.PI) / 2 + (rand(S) - 0.5) * 0.35;
  const mirror = rand(S) < 0.5 ? -1 : 1;
  const BASE = { meadow: 3.2, bramble: 3.9, fen: 1.7, chalk: 6.2, flats: 2.7 };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y), dx = x - cx, dy = y - cy;
    const wob = (fbm(x / 13, y / 13, seed) - 0.5) * 11;
    const d = Math.hypot(dx, dy) + wob;
    let a = (Math.atan2(dy * mirror, dx) - rot + (fbm(x / 17, y / 17, seed + 9) - 0.5) * 0.9 + Math.PI * 8) % (Math.PI * 2);
    const sector = Math.floor(a / (Math.PI / 2)) % 4;
    const outer = ['bramble', 'fen', 'flats', 'chalk'][sector];
    const b = d < 21 ? 'meadow' : outer;
    const blend = Math.min(1, Math.max(0, (d - 15) / 12));
    let h = BASE.meadow * (1 - blend) + BASE[outer] * blend + (fbm(x / 9, y / 9, seed + 3) - 0.5) * 2.6;
    if (outer === 'chalk' && d > 24) h += Math.min(3, (d - 24) / 9);
    // the hearth sits on a gentle rise, ringed by lower ground
    const r = Math.hypot(dx, dy);
    if (r < 10) h = h * (r / 10) + 3.45 * (1 - r / 10);
    biome[i] = BIOMES.indexOf(b);
    height[i] = Math.round(h * 20) / 20;
    type[i] = { meadow: T.GRASS, bramble: T.WOOD, fen: T.MARSH, chalk: T.CHALK, flats: T.SAND }[b];
    if (b === 'chalk' && noise(x / 4, y / 4, seed + 20) > 0.76) type[i] = T.CLIFF;
    if (b === 'fen' && noise(x / 5, y / 5, seed + 21) > 0.73) { type[i] = T.WATER; height[i] = 0.9; }
  }
  // a stream from the heights to the fen, skirting the hollow
  const chalkA = rot + Math.PI * 1.75, fenA = rot + Math.PI * 0.75;
  for (let s = 0; s <= 260; s++) {
    const t = s / 260;
    const a = chalkA + (fenA - chalkA) * t + (noise(t * 7, 0, seed + 30) - 0.5) * 0.5;
    const r = 15 + Math.abs(t - 0.5) * 66 + (noise(t * 11, 3, seed + 31) - 0.5) * 6;
    const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r * mirror);
    for (const [ox, oy] of [[0, 0], [1, 0], [0, 1]]) {
      const X = x + ox, Y = y + oy;
      if (X > 0 && Y > 0 && X < N - 1 && Y < N - 1) { type[idx(X, Y)] = T.WATER; height[idx(X, Y)] = Math.max(0.8, Math.min(height[idx(X, Y)] - 0.7, 4)); }
    }
  }
  const put = (i, k, a) => { if (type[i] !== T.WATER && type[i] !== T.CLIFF) { node[i] = k; amt[i] = a ?? NODE_MAX[k]; } };
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const i = idx(x, y), b = BIOMES[biome[i]], r = Math.hypot(x - cx, y - cy);
    if (r < 6) continue;
    const h = hash2(x, y, seed + 40), c = noise(x / 5, y / 5, seed + 41), c2 = noise(x / 4, y / 4, seed + 42);
    if (b === 'bramble') { if (c > 0.4 && h < 0.42) put(i, NODE.TREE); else if (h > 0.985) put(i, NODE.BUSH); else if (h > 0.97 && c2 > 0.6) put(i, NODE.BLOOM); }
    else if (b === 'meadow') { if (c > 0.66 && h < 0.3) put(i, NODE.TREE); else if (h > 0.988) put(i, NODE.BUSH); else if (c2 > 0.78 && h < 0.2) put(i, NODE.BLOOM); else if (h > 0.996) put(i, NODE.ROCK); }
    else if (b === 'fen') { if (c > 0.55 && h < 0.35) put(i, NODE.PEAT); else if (c2 > 0.55 && h < 0.45) put(i, NODE.REEDS); else if (h > 0.99) put(i, NODE.TREE); }
    else if (b === 'chalk') { if (c > 0.62 && h < 0.3) put(i, NODE.ROCK); else if (c2 > 0.7 && h < 0.3 && r > 28) put(i, NODE.VEIN); else if (h > 0.985 && height[i] > 6.6) put(i, NODE.SHARD); }
    else if (b === 'flats') { if (c > 0.52 && h < 0.3) put(i, NODE.SAND); else if (c2 > 0.75 && h < 0.2) put(i, NODE.CLAY); else if (h > 0.992) put(i, NODE.SHARD); else if (h > 0.985) put(i, NODE.ROCK); }
    if (type[i] === T.MARSH || type[i] === T.GRASS) for (const j of [i - 1, i + 1, i - N, i + N]) if (type[j] === T.WATER && h < 0.45) { put(i, NODE.REEDS); break; }
  }
  // authored starting clusters: everything the first hour needs is in walking distance
  const spin = rand(S) * Math.PI * 2;
  const cluster = (ang, dist, k, count, spread) => {
    const ox = cx + Math.cos(spin + ang) * dist, oy = cy + Math.sin(spin + ang) * dist;
    for (let n = 0, tries = 0; n < count && tries < 400; tries++) {
      const x = Math.round(ox + (rand(S) - 0.5) * spread), y = Math.round(oy + (rand(S) - 0.5) * spread);
      const i = idx(x, y);
      if (node[i] === k || Math.hypot(x - cx, y - cy) < 4.5) continue;
      if (type[i] === T.WATER || type[i] === T.CLIFF) { type[i] = T.GRASS; height[i] = 3; }
      node[i] = k; amt[i] = NODE_MAX[k]; n++;
    }
  };
  cluster(0, 9, NODE.TREE, 26, 9); cluster(0.9, 6, NODE.BUSH, 7, 4); cluster(2.1, 9, NODE.ROCK, 12, 6);
  cluster(3.2, 10, NODE.REEDS, 16, 6); cluster(4.2, 11, NODE.CLAY, 10, 5); cluster(5.2, 13, NODE.TREE, 24, 9);
  cluster(1.5, 14, NODE.BUSH, 7, 6); cluster(2.7, 15, NODE.BLOOM, 8, 6); cluster(4.8, 16, NODE.ROCK, 8, 5);
  for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) { const i = idx(x, y); node[i] = 0; type[i] = T.GRASS; }
  // every region must hold its signature resource
  const ensure = (bname, k, min) => {
    const tiles = []; let have = 0;
    for (let i = 0; i < N * N; i++) if (BIOMES[biome[i]] === bname && type[i] !== T.WATER && type[i] !== T.CLIFF) { tiles.push(i); if (node[i] === k) have++; }
    for (let guard = 0; have < min && tiles.length && guard < 900; guard++) {
      const c = tiles[randInt(S, tiles.length)];
      for (let n = 0; n < 6 && have < min; n++) { const j = c + randInt(S, 4) - 2 + (randInt(S, 4) - 2) * N; if (j > 0 && j < N * N && !node[j] && type[j] !== T.WATER && type[j] !== T.CLIFF) { put(j, k); have++; } }
    }
  };
  ensure('chalk', NODE.VEIN, 30); ensure('chalk', NODE.SHARD, 16); ensure('chalk', NODE.ROCK, 40);
  ensure('flats', NODE.SAND, 60); ensure('flats', NODE.SHARD, 10); ensure('flats', NODE.CLAY, 20);
  ensure('fen', NODE.PEAT, 60); ensure('fen', NODE.REEDS, 40); ensure('bramble', NODE.TREE, 200); ensure('bramble', NODE.BLOOM, 16);
  // night wells: where the gloam wells up from
  const wells = [];
  for (let k = 0; k < 5; k++) {
    const a = spin + (k / 5) * Math.PI * 2 + rand(S) * 0.6, r = 25 + rand(S) * 12;
    const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
    wells.push(idx(x, y));
    for (let oy = -3; oy <= 3; oy++) for (let ox = -3; ox <= 3; ox++) { const i = idx(x + ox, y + oy); const d = Math.hypot(ox, oy); if (d <= 3) { height[i] = Math.min(height[i], 0.8 + d * 0.5); if (d < 1.5) { node[i] = 0; type[i] = T.MARSH; } } }
  }
  // discoveries
  const pois = [];
  const used = [];
  for (const d of DISCOVERIES) {
    let best = -1;
    for (let tries = 0; tries < 3000; tries++) {
      const x = 4 + randInt(S, N - 8), y = 4 + randInt(S, N - 8), i = idx(x, y);
      if (BIOMES[biome[i]] !== d.biome || type[i] === T.WATER || type[i] === T.CLIFF) continue;
      const r = Math.hypot(x - cx, y - cy);
      if (r < 11 || (d.biome !== 'meadow' && r < 25)) continue;
      if (used.some(u => Math.hypot(u[0] - x, u[1] - y) < (tries < 1500 ? 8 : 4))) continue;
      best = i; used.push([x, y]); break;
    }
    if (best < 0) for (let i = 0; i < N * N; i++) if (BIOMES[biome[i]] === d.biome && type[i] !== T.WATER && type[i] !== T.CLIFF && !pois.some(p => p.i === i)) { best = i; break; }
    node[best] = 0; type[best] = type[best] === T.CLIFF ? T.CHALK : type[best];
    pois.push({ id: d.id, i: best, found: false });
  }
  return { height, type, biome, node, amt, wells, pois };
}
