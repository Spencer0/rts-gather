// Icons are drawn, not downloaded: each good has its own outline as well as its own colour.
import { GOODS } from '../data/goods.js';
import { Mesh, STRIDE } from '../render/mesh.js';
import { MODELS, ROTORS } from '../render/models.js';
const cache = new Map();
export function goodIcon(id) {
  if (cache.has(id)) return cache.get(id);
  const c = document.createElement('canvas'); c.width = c.height = 40;
  const g = c.getContext('2d'), G = GOODS[id];
  g.translate(20, 20); g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = '#2b1d2e'; g.fillStyle = G.color;
  const poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke(); g.fill(); };
  const circ = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.fill(); };
  const rect = (x, y, w, h, r = 3) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke(); g.fill(); };
  const s = G.shape;
  if (s === 'log') { rect(-15, -6, 28, 13, 5); circ(12, 0, 6); g.fillStyle = '#e8c08a'; circ(12, 0, 3); }
  else if (s === 'board') { rect(-15, -10, 30, 6); rect(-13, -2, 30, 6); rect(-15, 6, 30, 6); }
  else if (s === 'rock') poly([[-14, 9], [-11, -5], [-1, -13], [10, -8], [15, 6], [5, 13]]);
  else if (s === 'lump') poly([[-13, 4], [-9, -9], [3, -11], [13, -2], [10, 11], [-6, 12]]);
  else if (s === 'pile') poly([[-16, 12], [-6, -3], [0, -10], [7, -2], [16, 12]]);
  else if (s === 'sheaf') { poly([[-12, -14], [-3, 0], [-10, 14], [10, 14], [3, 0], [12, -14], [0, -8]]); g.fillStyle = '#8a5a36'; rect(-6, -3, 12, 5, 1); }
  else if (s === 'drop') poly([[0, -15], [10, 2], [8, 10], [0, 14], [-8, 10], [-10, 2]]);
  else if (s === 'berry') { circ(-6, 4, 8); circ(7, 5, 7); circ(1, -5, 8); g.fillStyle = '#4f9a4a'; poly([[0, -12], [9, -16], [6, -9]]); }
  else if (s === 'crystal') poly([[0, -16], [9, -4], [6, 13], [-6, 13], [-9, -4]]);
  else if (s === 'block') { rect(-14, -8, 24, 19, 2); poly([[-14, -8], [-8, -14], [16, -14], [10, -8]]); }
  else if (s === 'mushroom') { rect(-4, 0, 8, 14); g.beginPath(); g.arc(0, 1, 14, Math.PI, 0); g.closePath(); g.stroke(); g.fill(); }
  else if (s === 'star') { const p = []; for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 6 : 15; p.push([Math.cos(a) * r, Math.sin(a) * r]); } poly(p); }
  else if (s === 'flask') { poly([[-4, -15], [4, -15], [4, -6], [12, 9], [8, 14], [-8, 14], [-12, 9], [-4, -6]]); }
  else if (s === 'coil') { circ(0, 0, 13); g.fillStyle = '#3a2a3a'; circ(0, 0, 5); g.beginPath(); g.moveTo(8, 8); g.lineTo(16, 14); g.stroke(); }
  else if (s === 'roll') { rect(-14, -9, 26, 19, 4); circ(12, 0.5, 8); }
  else if (s === 'sheet') { poly([[-10, -14], [5, -14], [12, -7], [12, 14], [-10, 14]]); g.beginPath(); for (const y of [-4, 2, 8]) { g.moveTo(-5, y); g.lineTo(7, y); } g.lineWidth = 2; g.stroke(); }
  else if (s === 'candle') { rect(-6, -4, 12, 18); g.fillStyle = '#ff9a30'; poly([[0, -16], [5, -8], [0, -4], [-5, -8]]); }
  else if (s === 'bowl') { g.beginPath(); g.arc(0, -1, 15, 0, Math.PI); g.closePath(); g.stroke(); g.fill(); g.fillStyle = '#fff0d0'; rect(-13, -6, 26, 6, 3); }
  else if (s === 'cake') { rect(-13, -3, 26, 15, 4); g.fillStyle = '#ffd98a'; rect(-9, -10, 18, 9, 4); g.fillStyle = '#e2556e'; circ(0, -12, 3); }
  else if (s === 'jar') { rect(-10, -8, 20, 22, 6); g.fillStyle = '#c9a06a'; rect(-8, -15, 16, 8, 2); }
  else if (s === 'pane') { rect(-12, -14, 24, 28, 2); g.beginPath(); g.moveTo(-7, 4); g.lineTo(4, -9); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); }
  else if (s === 'lens') { g.beginPath(); g.ellipse(0, 0, 9, 15, 0.5, 0, 7); g.stroke(); g.fill(); }
  else if (s === 'ingot') poly([[-15, 9], [-9, -7], [9, -7], [15, 9]]);
  else if (s === 'gear') { const p = []; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, r = i % 3 === 2 ? 10 : 15; p.push([Math.cos(a) * r, Math.sin(a) * r]); } poly(p); g.fillStyle = '#3a2a3a'; circ(0, 0, 4); }
  else if (s === 'tool') { rect(-3, -6, 6, 21); rect(-12, -14, 24, 10, 2); }
  else if (s === 'spring') { g.lineWidth = 7; g.beginPath(); for (let a = 0; a < 16; a += 0.2) { const r = a * 0.9; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); g.lineWidth = 3.5; g.strokeStyle = G.color; g.stroke(); }
  else if (s === 'sail') poly([[-3, -15], [14, 9], [-3, 9], [-3, 14], [-6, 14], [-6, -15]]);
  else circ(0, 0, 12);
  const url = c.toDataURL();
  cache.set(id, url);
  return url;
}

// Building thumbnails are painted from the very same meshes the world uses.
export function buildingIcon(type, pal) {
  const key = 'b' + type + pal.roof + pal.wall;
  if (cache.has(key)) return cache.get(key);
  const m = new Mesh(); MODELS[type](m, pal);
  if (ROTORS[type]) { const r = new Mesh(); ROTORS[type].mesh(r, pal); const at = ROTORS[type].at; for (let i = 0; i < r.v.length; i += STRIDE) { r.v[i] += at[0]; r.v[i + 1] += at[1]; r.v[i + 2] += at[2]; } m.v.push(...r.v); }
  const tris = [];
  const cy = Math.cos(0.65), sy = Math.sin(0.65), cp = Math.cos(0.6), sp = Math.sin(0.6);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const v = m.v;
  for (let i = 0; i < v.length; i += STRIDE * 3) {
    const pts = []; let depth = 0;
    for (let k = 0; k < 3; k++) {
      const o = i + k * STRIDE, x = v[o] * cy - v[o + 2] * sy, z = v[o] * sy + v[o + 2] * cy, y = v[o + 1];
      const X = x, Y = -(y * cp - z * sp), D = y * sp + z * cp;
      pts.push([X, Y]); depth += D;
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    }
    const nx = v[i + 3] * cy - v[i + 5] * sy, ny = v[i + 4], emit = v[i + 9];
    const l = emit > 0.3 ? 1.1 : 0.62 + Math.max(0, ny * 0.45 - nx * 0.25 + 0.1);
    tris.push({ pts, depth, col: `rgb(${Math.min(255, v[i + 6] * 255 * l) | 0},${Math.min(255, v[i + 7] * 255 * l) | 0},${Math.min(255, v[i + 8] * 255 * l) | 0})` });
  }
  tris.sort((a, b) => a.depth - b.depth);
  const c = document.createElement('canvas'); c.width = c.height = 72;
  const g = c.getContext('2d');
  const s = 66 / Math.max(x1 - x0, y1 - y0, 0.6);
  g.translate(36 - ((x0 + x1) / 2) * s, 36 - ((y0 + y1) / 2) * s);
  for (const t of tris) { g.fillStyle = g.strokeStyle = t.col; g.lineWidth = 0.6; g.beginPath(); t.pts.forEach(([x, y], i) => (i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s))); g.closePath(); g.fill(); g.stroke(); }
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}
