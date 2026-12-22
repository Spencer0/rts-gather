// A smooth orbit camera: zoom-to-cursor, edge pan, rotate. Intimate at one end, a diagram at the other.
export const HS = 0.55; // world height per terrain level
export function perspective(fov, asp, near, far) { const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far); return [f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]; }
export function ortho(s, near, far) { return [1 / s, 0, 0, 0, 0, 1 / s, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1]; }
export function lookAt(e, t, up = [0, 1, 0]) {
  let zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2]; let l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx; l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1];
}
export function mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }

export class Camera {
  constructor() { this.x = 50; this.z = 50; this.y = 2; this.dist = 17; this.yaw = 0.6; this.goal = { x: 50, z: 50, dist: 17, yaw: 0.6 }; this.shake = 0; this.aspect = 1.6; this.fov = 0.62; this.update(0, () => 3.2 * HS); }
  jump(x, z, dist) { this.goal.x = this.x = x; this.goal.z = this.z = z; if (dist) this.goal.dist = this.dist = dist; }
  pan(dx, dy) { // screen-relative
    const s = this.goal.dist * 0.0016, c = Math.cos(this.goal.yaw), n = Math.sin(this.goal.yaw);
    this.goal.x = Math.max(2, Math.min(98, this.goal.x + (dx * c + dy * n) * s));
    this.goal.z = Math.max(2, Math.min(98, this.goal.z + (-dx * n + dy * c) * s));
  }
  zoom(f, at) {
    const d = Math.max(6, Math.min(70, this.goal.dist * f));
    if (at) { const k = 1 - d / this.goal.dist; this.goal.x += (at[0] - this.goal.x) * k; this.goal.z += (at[1] - this.goal.z) * k; }
    this.goal.dist = d;
  }
  update(dt, ground) {
    const k = dt ? 1 - Math.exp(-dt * 14) : 1, g = this.goal;
    this.x += (g.x - this.x) * k; this.z += (g.z - this.z) * k; this.dist += (g.dist - this.dist) * k; this.yaw += (g.yaw - this.yaw) * k;
    this.y += (ground(this.x, this.z) - this.y) * (dt ? 1 - Math.exp(-dt * 5) : 1);
    const t = Math.min(1, (this.dist - 6) / 40);
    this.pitch = 0.62 + 0.43 * Math.sqrt(t);
    this.shake = Math.max(0, this.shake - dt * 2.5);
    const sh = this.shake * 0.12, sx = (Math.sin(performance.now() * 0.07) * sh), sy = (Math.cos(performance.now() * 0.091) * sh);
    this.target = [this.x + sx, this.y + sy, this.z];
    const h = Math.cos(this.pitch) * this.dist;
    this.eye = [this.target[0] + Math.sin(this.yaw) * h, this.y + Math.sin(this.pitch) * this.dist, this.target[2] + Math.cos(this.yaw) * h];
    this.view = lookAt(this.eye, this.target);
    this.proj = perspective(this.fov, this.aspect, 0.5, 260);
    this.vp = mul(this.proj, this.view);
    this.right = [this.view[0], this.view[4], this.view[8]]; this.up = [this.view[1], this.view[5], this.view[9]];
  }
  // ray through normalised device coordinates
  ray(nx, ny) {
    const t = Math.tan(this.fov / 2), r = this.right, u = this.up, f = [-this.view[2], -this.view[6], -this.view[10]];
    const d = [0, 1, 2].map(i => f[i] + r[i] * nx * t * this.aspect + u[i] * ny * t);
    const l = Math.hypot(...d);
    return [this.eye, d.map(v => v / l)];
  }
  project(x, y, z) {
    const m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, w];
  }
}
