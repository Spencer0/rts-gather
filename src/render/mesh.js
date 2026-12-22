// Tiny procedural modeller. Every asset in the game is built here from faceted, chamfered primitives with painted vertex colours.
// Vertex: position(3) normal(3) colour(3) emissive(1) sway(1) tintable(1) = 12 floats
export const STRIDE = 12;
export const hex = (s) => { const n = parseInt(s.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
export const shade = (c, k) => { const v = typeof c === 'string' ? hex(c) : c; return v.map(x => Math.min(1, x * k)); };
const col = (c) => (typeof c === 'string' ? hex(c) : c);

export class Mesh {
  constructor() { this.v = []; this.emit = 0; this.sway = 0; this.tint = 0; this.grad = 0.16; }
  get count() { return this.v.length / STRIDE; }
  tri(a, b, c, color) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = col(color);
    for (const p of [a, b, c]) this.v.push(p[0], p[1], p[2], nx, ny, nz, k[0], k[1], k[2], this.emit, this.sway * Math.max(0, p[1]), this.tint);
  }
  // quad with a painted vertical gradient: darker at the foot, warmer at the top
  quad(a, b, c, d, color) {
    const k = col(color);
    const g = (p, q) => { const t = (p[1] + q[1]) / 2; return this.grad ? k.map(x => Math.min(1, x * (1 - this.grad + Math.min(1.6, Math.max(0, t)) * this.grad * 0.95))) : k; };
    this.tri(a, b, c, g(a, c)); this.tri(a, c, d, g(a, d));
  }
  // box with chamfered vertical edges; (x,z) centre, y base
  box(x, y, z, w, h, d, color, o = {}) {
    const b = o.bevel ?? Math.min(w, d, h) * 0.12, tw = (o.taper ?? 1) * w, td = (o.taper ?? 1) * d;
    const ring = (yy, W, D) => [[-W / 2 + b, -D / 2], [W / 2 - b, -D / 2], [W / 2, -D / 2 + b], [W / 2, D / 2 - b], [W / 2 - b, D / 2], [-W / 2 + b, D / 2], [-W / 2, D / 2 - b], [-W / 2, -D / 2 + b]].map(([a, c]) => [x + a, yy, z + c]);
    const lo = ring(y, w, d), hi = ring(y + h, tw, td);
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; this.quad(lo[j], lo[i], hi[i], hi[j], color); }
    for (let i = 1; i < 7; i++) this.tri(hi[0], hi[i + 1], hi[i], shade(color, o.topShade ?? 1.1));
    return this;
  }
  cyl(x, y, z, r, h, color, o = {}) {
    const n = o.n ?? 8, r2 = o.r2 ?? r;
    const lo = [], hi = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + (o.rot ?? 0); lo.push([x + Math.cos(a) * r, y, z + Math.sin(a) * r]); hi.push([x + Math.cos(a) * r2, y + h, z + Math.sin(a) * r2]); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (r2 > 0.001) this.quad(lo[i], hi[i], hi[j], lo[j], color); else this.tri(lo[i], hi[i], lo[j], shade(color, 0.9 + (i % 2) * 0.12)); }
    if (r2 > 0.001 && !o.open) for (let i = 1; i < n - 1; i++) this.tri(hi[0], hi[i + 1], hi[i], shade(color, o.topShade ?? 1.12));
    return this;
  }
  cone(x, y, z, r, h, color, n = 8) { return this.cyl(x, y, z, r, h, color, { r2: 0, n }); }
  // gabled roof running along x
  roof(x, y, z, w, h, d, color, over = 0.12) {
    const W = w / 2 + over, D = d / 2 + over;
    const a = [x - W, y, z - D], b = [x + W, y, z - D], c = [x + W, y, z + D], e = [x - W, y, z + D], r1 = [x - W, y + h, z], r2 = [x + W, y + h, z];
    this.quad(b, a, r1, r2, shade(color, 0.92)); this.quad(e, c, r2, r1, color);
    this.tri(a, e, r1, shade(color, 0.75)); this.tri(c, b, r2, shade(color, 0.75));
    this.box(x, y + h - 0.04, z, w + over * 2.2, 0.09, 0.14, shade(color, 0.7), { bevel: 0.02 });
    return this;
  }
  // lumpy faceted ball
  blob(x, y, z, rx, ry, color, o = {}) {
    const n = o.n ?? 7, m = o.m ?? 4, seed = o.seed ?? 1, rz = o.rz ?? rx;
    const pt = (i, j) => {
      const th = (j / m) * Math.PI, ph = (i / n) * Math.PI * 2 + (j % 2) * 0.4;
      const k = j === 0 || j === m ? 1 : 1 + ((Math.sin((i % n) * 12.9898 + j * 78.233 + seed) * 43758.5453) % 1) * (o.lump ?? 0.18);
      return [x + Math.sin(th) * Math.cos(ph) * rx * k, y - Math.cos(th) * ry * k, z + Math.sin(th) * Math.sin(ph) * rz * k];
    };
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
      const k = shade(color, 0.82 + (j / m) * 0.34 + ((i + j) % 2) * 0.04);
      if (j > 0) this.tri(a, c, b, k);
      if (j < m - 1) this.tri(a, d, c, k);
    }
    return this;
  }
  glow(amount, fn) { const p = this.emit; this.emit = amount; fn(); this.emit = p; return this; }
  wind(amount, fn) { const p = this.sway; this.sway = amount; fn(); this.sway = p; return this; }
  team(fn) { const p = this.tint; this.tint = 1; fn(); this.tint = p; return this; }
  data() { return new Float32Array(this.v); }
}
