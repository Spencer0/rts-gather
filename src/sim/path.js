// Flow fields: one Dijkstra distance field per destination, shared by every walker heading there.
import { N, T } from './map.js';
const W = 8192; // bucket ring
export class Paths {
  constructor(S) { this.S = S; this.cache = new Map(); this.cost = new Uint8Array(N * N); this.dirty = true; this.buckets = Array.from({ length: 64 }, () => []); }
  invalidate() { this.dirty = true; }
  rebuild() {
    const S = this.S, c = this.cost;
    for (let i = 0; i < N * N; i++) {
      const t = S.map.type[i];
      let v = t === T.WATER || t === T.CLIFF ? 0 : t === T.MARSH ? 15 : 10;
      const b = S.occ[i];
      if (b) {
        const bd = b.def;
        if (bd.road && b.done) v = 6; else if (bd.bridge && b.done) v = 10; else if (bd.canal) v = 0; else if (bd.gate || bd.walk || bd.road || !b.done) v = v || (bd.bridge ? 0 : 10); else v = 0;
      }
      c[i] = v;
    }
    this.cache.clear(); this.dirty = false;
  }
  field(goal, size) {
    if (this.dirty) this.rebuild();
    const key = goal * 8 + size;
    let f = this.cache.get(key);
    if (f) return f;
    if (this.cache.size > 700) this.cache.clear();
    f = new Uint16Array(N * N).fill(65535);
    const B = this.buckets; for (const b of B) b.length = 0;
    let pending = 0;
    const gx = goal % N, gy = (goal / N) | 0;
    for (let y = gy - 1; y <= gy + size; y++) for (let x = gx - 1; x <= gx + size; x++) {
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      const i = y * N + x;
      const inside = x >= gx && y >= gy && x < gx + size && y < gy + size;
      if (inside) { if (this.cost[i]) { f[i] = 0; B[0].push(i); pending++; } continue; }
      if (this.cost[i]) { f[i] = 0; B[0].push(i); pending++; }
    }
    const cost = this.cost;
    for (let d = 0; pending > 0 && d < 65000; d++) {
      const b = B[d & 63];
      for (let k = 0; k < b.length; k++) {
        const i = b[k]; pending--;
        if (f[i] !== d) continue;
        const x = i % N;
        const relax = (j, mult) => {
          const c = cost[j]; if (!c) return;
          const nd = d + ((c * mult) >> 3);
          if (nd < f[j]) { f[j] = nd; B[nd & 63].push(j); pending++; }
        };
        if (x > 0) relax(i - 1, 8);
        if (x < N - 1) relax(i + 1, 8);
        if (i >= N) relax(i - N, 8);
        if (i < N * N - N) relax(i + N, 8);
        if (x > 0 && i >= N && cost[i - 1] && cost[i - N]) relax(i - N - 1, 11);
        if (x < N - 1 && i >= N && cost[i + 1] && cost[i - N]) relax(i - N + 1, 11);
        if (x > 0 && i < N * N - N && cost[i - 1] && cost[i + N]) relax(i + N - 1, 11);
        if (x < N - 1 && i < N * N - N && cost[i + 1] && cost[i + N]) relax(i + N + 1, 11);
      }
      b.length = 0;
    }
    this.cache.set(key, f);
    return f;
  }
  // next tile index downhill, or -1 if unreachable / arrived
  next(f, i) {
    let best = -1, bv = f[i];
    const x = i % N;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      if (!ox && !oy) continue;
      if (x + ox < 0 || x + ox >= N) continue;
      const j = i + oy * N + ox;
      if (j < 0 || j >= N * N || f[j] >= bv) continue;
      if (ox && oy && (!this.cost[i + ox] || !this.cost[i + oy * N])) continue;
      bv = f[j]; best = j;
    }
    return best;
  }
}
