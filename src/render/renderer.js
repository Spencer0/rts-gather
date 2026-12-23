import { program, LIT_VS, LIT_FS, DEPTH_FS, GLOAM_VS, GLOAM_FS, WATER_VS, WATER_FS, PART_VS, PART_FS } from './gl.js';
import { Camera, HS, ortho, lookAt, mul } from './camera.js';
import { Mesh, STRIDE, hex } from './mesh.js';
import { MODELS, ROTORS, POI_MODELS, nodeModel, wickBody, wickFlame, wickFoot, cogBody, goodModel, palette, paletteKey } from './models.js';
import { skyAt, SEASON_LOOK } from './sky.js';
import { N, T, NODE, NODE_NAMES, idx } from '../sim/map.js';
import { GOODS } from '../data/goods.js';
import { BUILDINGS } from '../data/buildings.js';
import { DISC } from '../sim/core.js';
import { noise, hash2 } from '../sim/rng.js';
import { K } from '../sim/tuning.js';
import { season, phase } from '../sim/core.js';

const INST = 15;
const LAMP_COL = { glowlamp: [0.3, 1.0, 0.72], moonmoss: [0.35, 0.95, 0.6], mothertree: [0.4, 1.0, 0.78], prismbeacon: [0.82, 0.7, 1.0], skyhook: [0.75, 0.88, 1.0], sunlamp: [1.0, 0.86, 0.4], lighthouse: [1.0, 0.86, 0.55], slag: [1.0, 0.35, 0.15], bonfire: [1.0, 0.45, 0.16] };
const WARM = [1.0, 0.63, 0.28];
export const JOB_COL = { gather: '#7fb35a', work: '#5a8fd0', study: '#9a6ad0', special: '#e8609a', free: '#e8b53a' };

class Batch {
  constructor(gl, mesh, cap = 8) {
    this.gl = gl; this.count = mesh.count; this.n = 0; this.cap = cap;
    this.data = new Float32Array(cap * INST);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    this.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bufferData(gl.ARRAY_BUFFER, mesh.data(), gl.STATIC_DRAW);
    for (const [loc, size, off] of [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 3, 9]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE * 4, off * 4); }
    this.ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.ib);
    for (const [loc, size, off] of [[4, 3, 0], [5, 2, 3], [6, 3, 5], [7, 3, 8], [8, 4, 11]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, INST * 4, off * 4); gl.vertexAttribDivisor(loc, 1); }
    gl.bindVertexArray(null);
  }
  add(x, y, z, yaw = 0, roll = 0, sx = 1, sy = sx, sz = sx, r = 1, g = 1, b = 1, build = 1, lit = 1, flash = 0, ghost = 0) {
    if (this.n >= this.cap) { this.cap *= 2; const d = new Float32Array(this.cap * INST); d.set(this.data); this.data = d; }
    const d = this.data, o = this.n++ * INST;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = yaw; d[o + 4] = roll; d[o + 5] = sx; d[o + 6] = sy; d[o + 7] = sz; d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = build; d[o + 12] = lit; d[o + 13] = flash; d[o + 14] = ghost;
  }
  upload() { if (!this.n) return; const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.ib); gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, this.n * INST), gl.DYNAMIC_DRAW); }
  draw() { if (!this.n) return 0; const gl = this.gl; gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, this.count, this.n); return 1; }
  free() { this.gl.deleteBuffer(this.vb); this.gl.deleteBuffer(this.ib); this.gl.deleteVertexArray(this.vao); }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.camera = new Camera();
    this.scale = 1; this.maxScale = 1; this.shadows = true; this.frameAvg = 16; this.reducedMotion = false; this.flashes = new Map();
    this.particles = []; this.floaters = [];
    this.initGL();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.initGL(); if (this.S) this.setGame(this.S, true); });
  }
  initGL() {
    const gl = this.gl = this.canvas.getContext('webgl2', { antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('This browser does not offer WebGL2, which GLOAMTIDE needs.');
    this.lit = program(gl, LIT_VS, LIT_FS);
    this.depth = program(gl, LIT_VS, DEPTH_FS);
    this.gloamP = program(gl, GLOAM_VS, GLOAM_FS);
    this.waterP = program(gl, WATER_VS, WATER_FS);
    this.partP = program(gl, PART_VS, PART_FS);
    this.batches = new Map(); this.palKey = null;
    this.tex = { light: this.makeTex(200, 200, gl.RGBA8, gl.RGBA), shroud: this.makeTex(N, N, gl.R8, gl.RED), gloam: this.makeTex(N, N, gl.R8, gl.RED), wear: this.makeTex(N, N, gl.R8, gl.RED), detail: this.detailTexture() };
    // shadow target
    this.shadowSize = 1536;
    this.shadowTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.shadowSize, this.shadowSize);
    for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    this.shadowFB = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // particles
    this.partCap = 6000; this.partData = new Float32Array(this.partCap * 10);
    this.partVao = gl.createVertexArray(); gl.bindVertexArray(this.partVao);
    const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    this.partBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf);
    for (const [loc, size, off] of [[1, 4, 0], [2, 4, 4], [3, 2, 8]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 40, off * 4); gl.vertexAttribDivisor(loc, 1); }
    gl.bindVertexArray(null);
    this.gloamSmooth = new Float32Array(N * N); this.gloamBytes = new Uint8Array(N * N); this.shroudSmooth = new Float32Array(N * N).fill(1);
    this.lightData = new Uint8Array(200 * 200 * 4); this.lightSig = null;
  }
  makeTex(w, h, internal, format, data = null) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, gl.UNSIGNED_BYTE, data);
    for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    return { t, w, h, internal, format };
  }
  upload(tex, data) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, tex.t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, tex.w, tex.h, tex.format, gl.UNSIGNED_BYTE, data); }
  detailTexture() {
    // hand-painted brush mottling, generated once: tiling value noise with soft strokes
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    let r = 12345; const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 1500; i++) {
      const x = rnd() * S, y = rnd() * S, rx = 4 + rnd() * 18, ry = rx * (0.25 + rnd() * 0.4), a = -0.5 + rnd() * 1.1, v = Math.round(70 + rnd() * 140);
      g.fillStyle = `rgba(${v},${v},${v},${0.12 + rnd() * 0.22})`;
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (x + ox < -30 || x + ox > S + 30 || y + oy < -30 || y + oy > S + 30) continue; g.beginPath(); g.ellipse(x + ox, y + oy, rx, ry, a, 0, 7); g.fill(); }
    }
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const ex = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ex) gl.texParameterf(gl.TEXTURE_2D, ex.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return { t };
  }

  batch(key, make, cap) {
    let b = this.batches.get(key);
    if (!b) { const m = new Mesh(); make(m); b = new Batch(this.gl, m, cap); this.batches.set(key, b); }
    return b;
  }
  modelBatch(type) { return this.batch('b:' + type, m => MODELS[type](m, this.pal)); }
  // build every mesh up front so nothing compiles or allocates mid-game
  warm() {
    for (const t in MODELS) this.modelBatch(t);
    for (const t in ROTORS) this.batch('r:' + t, m => ROTORS[t].mesh(m, this.pal));
    for (let k = 1; k <= 10; k++) for (let v = 0; v < 3; v++) this.batch('n:' + NODE_NAMES[k] + v, m => nodeModel(m, NODE_NAMES[k], v), 64);
  }

  // ---------------------------------------------------------------- world
  setGame(S, keepCamera) {
    this.S = S;
    this.pal = palette(S); this.palKey = paletteKey(S);
    for (const b of this.batches.values()) b.free();
    this.batches.clear();
    this.warm();
    this.buildTerrain();
    this.particles.length = 0; this.lightSig = null; this.prev = new Map(); this.born = new Map(); this.firstFrame = true;
    for (let i = 0; i < N * N; i++) this.shroudSmooth[i] = S.shroud[i];
    if (!keepCamera) { const h = S.buildings[0]; this.camera.jump(h.x + 1.5, h.y + 1.5, 15); this.camera.y = this.ground(h.x + 1.5, h.y + 1.5); }
  }
  levelAt(x, z) { // bilinear terrain level between tile centres
    const m = this.S.map.height;
    const fx = Math.min(N - 1.001, Math.max(0, x - 0.5)), fz = Math.min(N - 1.001, Math.max(0, z - 0.5));
    const x0 = fx | 0, z0 = fz | 0, tx = fx - x0, tz = fz - z0;
    const h = (i, j) => { const k = idx(Math.min(N - 1, i), Math.min(N - 1, j)); return this.S.map.type[k] === T.CLIFF ? m[k] + 1.6 : this.S.map.type[k] === T.WATER ? m[k] - 0.35 : m[k]; };
    return (h(x0, z0) * (1 - tx) + h(x0 + 1, z0) * tx) * (1 - tz) + (h(x0, z0 + 1) * (1 - tx) + h(x0 + 1, z0 + 1) * tx) * tz;
  }
  ground(x, z) { return this.levelAt(x, z) * HS; }
  buildTerrain() {
    const S = this.S, m = S.map, seed = S.seed;
    const COL = [['#86b455', '#6f9e48', '#a3c465'], ['#5f8a48', '#4f7640', '#7b9a4e'], ['#55705c', '#45604f', '#6a7a5a'], ['#b3ac9c', '#948d80', '#c4bfb0'], ['#c49f62', '#b28c53', '#d4b276'], ['#3f6a70', '#345a62', '#4a7a78'], ['#8d8698', '#716a7e', '#a59db0']].map(a => a.map(hex));
    const NV = N + 1;
    const hgt = new Float32Array(NV * NV), col = [], grass = new Float32Array(NV * NV);
    for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) {
      const k = j * NV + i;
      const jx = (hash2(i, j, seed) - 0.5) * 0.34, jz = (hash2(i, j, seed + 5) - 0.5) * 0.34;
      hgt[k] = this.levelAt(i + jx, j + jz) * HS + (hash2(i, j, seed + 9) - 0.5) * 0.09;
      const n = noise(i / 4.5, j / 4.5, seed + 60), n2 = noise(i / 1.7, j / 1.7, seed + 61);
      const c = [0, 0, 0]; let g = 0, cnt = 0;
      for (const [ox, oy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
        const t = idx(Math.max(0, Math.min(N - 1, i + ox)), Math.max(0, Math.min(N - 1, j + oy)));
        const tt = m.type[t], set = COL[tt];
        const pick = n > 0.62 ? set[2] : n < 0.4 ? set[1] : set[0];
        for (let q = 0; q < 3; q++) c[q] += pick[q] * (0.9 + n2 * 0.2);
        g += tt === T.GRASS || tt === T.WOOD ? 1 : tt === T.MARSH ? 0.6 : 0; cnt++;
      }
      const hl = 0.86 + Math.min(0.3, this.levelAt(i, j) * 0.033);
      col[k] = c.map(v => (v / cnt) * hl); grass[k] = g / cnt;
    }
    const pos = (i, j) => [i + (hash2(i, j, seed) - 0.5) * 0.34, hgt[j * NV + i], j + (hash2(i, j, seed + 5) - 0.5) * 0.34];
    const normals = new Array(NV * NV);
    for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) {
      const hl = hgt[j * NV + Math.max(0, i - 1)], hr = hgt[j * NV + Math.min(N, i + 1)], hu = hgt[Math.max(0, j - 1) * NV + i], hd = hgt[Math.min(N, j + 1) * NV + i];
      const nx = hl - hr, nz = hu - hd, l = Math.hypot(nx, 2, nz);
      normals[j * NV + i] = [nx / l, 2 / l, nz / l];
    }
    const mesh = new Mesh();
    const v = mesh.v;
    const emit = (i, j, c, tri) => { const k = j * NV + i, p = pos(i, j), n = normals[k]; const s = 0.62, nn = [n[0] * s + tri[0] * (1 - s), n[1] * s + tri[1] * (1 - s), n[2] * s + tri[2] * (1 - s)]; v.push(p[0], p[1], p[2], nn[0], nn[1], nn[2], c[0], c[1], c[2], 0, 0, grass[k]); };
    const tri = (a, b, c, tint) => {
      const P = [a, b, c].map(([i, j]) => pos(i, j));
      const u = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], w = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const l = Math.hypot(...n); const nn = n.map(q => q / l);
      for (const [i, j] of [a, b, c]) { let cc = col[j * NV + i].map(q => q * tint); if (nn[1] < 0.8) cc = cc.map((q, z) => q * 0.45 + [0.45, 0.36, 0.34][z] * 0.55); emit(i, j, cc, nn); }
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const t1 = 0.95 + hash2(i, j, seed + 70) * 0.1, t2 = 0.95 + hash2(i, j, seed + 71) * 0.1;
      if ((i + j) % 2) { tri([i, j], [i, j + 1], [i + 1, j + 1], t1); tri([i, j], [i + 1, j + 1], [i + 1, j], t2); }
      else { tri([i, j], [i, j + 1], [i + 1, j], t1); tri([i + 1, j], [i, j + 1], [i + 1, j + 1], t2); }
    }
    this.terrain = new Batch(this.gl, mesh, 1);
    this.terrain.add(0, 0, 0); this.terrain.upload();
    // gloam sheet and water surfaces
    const gl = this.gl;
    const sheet = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) sheet.push(i + a, hgt[(j + b) * NV + i + a], j + b);
    this.gloamMesh = this.simpleMesh(sheet);
    const water = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = idx(i, j); if (m.type[k] !== T.WATER) continue;
      const y = (m.height[k] - 0.06) * HS;
      for (const [a, b] of [[-0.2, -0.2], [-0.2, 1.2], [1.2, 1.2], [-0.2, -0.2], [1.2, 1.2], [1.2, -0.2]]) water.push(i + a, y, j + b);
    }
    this.waterMesh = this.simpleMesh(water);
    gl.bindVertexArray(null);
    // scatter: grass tufts, pebbles, fungi — static decoration
    this.decor = [];
    for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
      const k = idx(i, j), tt = m.type[k], h = hash2(i, j, seed + 80);
      if (tt === T.WATER || tt === T.CLIFF) { if (tt === T.CLIFF && h < 0.4) this.decor.push({ k: 'pebble', v: 2, x: i + h, z: j + 0.5, s: 2.5 + h * 3, i: k }); continue; }
      for (let q = 0; q < 2; q++) {
        const r = hash2(i * 2 + q, j, seed + 81), x = i + hash2(i, j * 2 + q, seed + 82), z = j + hash2(i + q, j, seed + 83);
        let kind = null, v = 0;
        if ((tt === T.GRASS || tt === T.WOOD) && r < 0.22) kind = 'tuft';
        else if (tt === T.MARSH && r < 0.14) { kind = 'tuft'; v = 2; } else if (tt === T.MARSH && r > 0.965) { kind = 'fungus'; v = (i + j) % 3; }
        else if (tt === T.SAND && r < 0.04) { kind = 'tuft'; v = 1; } else if (r > 0.955) { kind = 'pebble'; v = tt === T.CHALK ? 2 : (i % 2); }
        if (kind) this.decor.push({ k: kind, v, x, z, s: 0.7 + hash2(i, j, seed + 84 + q) * 0.7, i: k, y: this.ground(x, z) });
      }
    }
  }
  simpleMesh(arr) {
    const gl = this.gl, vao = gl.createVertexArray(), b = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    return { vao, n: arr.length / 3 };
  }

  // ---------------------------------------------------------------- per-frame textures
  updateLight() {
    const S = this.S, src = S.x.sources || [];
    let sig = src.length; for (const s of src) sig = (sig * 31 + s.id * 7 + Math.round(s.r * 4)) % 1000000007;
    if (sig === this.lightSig) return;
    this.lightSig = sig;
    const d = this.lightData; d.fill(0);
    for (const s of src) {
      const col = LAMP_COL[s.type] || (s.glow ? LAMP_COL.glowlamp : WARM);
      const cx = s.x * 2, cy = s.y * 2, r = s.r * 2.15;
      for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(200, cy + r); y++) for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(200, cx + r); x++) {
        const q = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
        if (q >= 1) continue;
        const v = (1 - q * q) * (1 - q * 0.5), o = (y * 200 + x) * 4;
        // screen blend keeps overlapping lamps from burning out
        for (let c = 0; c < 3; c++) d[o + c] = 255 - ((255 - d[o + c]) * (255 - col[c] * v * 215)) / 255;
      }
    }
    this.upload(this.tex.light, d);
  }
  updateFields(dt) {
    const S = this.S, G = S.x.gloam, sm = this.gloamSmooth, out = this.gloamBytes;
    const k = this.firstFrame ? 1 : Math.min(1, dt * 2.6);
    for (let i = 0; i < N * N; i++) { sm[i] += (G[i] - sm[i]) * k; out[i] = sm[i] * 255; }
    this.upload(this.tex.gloam, out);
    if (this.firstFrame || (this.frameNo % 6) === 0) {
      const ss = this.shroudSmooth, o = this.shroudBytes ||= new Uint8Array(N * N);
      for (let i = 0; i < N * N; i++) { ss[i] += (S.shroud[i] - ss[i]) * (this.firstFrame ? 1 : 0.35); o[i] = ss[i] * 255; }
      this.upload(this.tex.shroud, o);
      const wb = this.wearBytes ||= new Uint8Array(N * N);
      for (let i = 0; i < N * N; i++) wb[i] = Math.min(255, (S.wear[i] - 8) * 4) | 0, S.wear[i] <= 8 && (wb[i] = 0);
      this.upload(this.tex.wear, wb);
    }
  }

  // ---------------------------------------------------------------- particles
  emit(x, y, z, o = {}) {
    if (this.particles.length > 2600) return;
    this.particles.push({ x, y, z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, g: o.g || 0, life: o.life || 1, age: 0, size: o.size || 0.1, grow: o.grow || 0, col: o.col || [1, 1, 1], a: o.a ?? 1, shape: o.shape || 0, add: !!o.add, flat: !!o.flat });
  }
  burst(x, y, z, col, n = 10, o = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = 0.4 + Math.random() * (o.speed || 1.4); this.emit(x, y, z, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 0.6 + Math.random() * 1.6, g: -5, life: 0.5 + Math.random() * 0.5, size: o.size || 0.08, col, shape: o.shape ?? 1 }); } }
  ringAt(x, z, col, size = 0.8) { this.emit(x, this.ground(x, z) + 0.08, z, { col, size, grow: 0.8, life: 0.5, shape: 2, flat: true }); }

  ambient(dt, sky) {
    const S = this.S, cam = this.camera, R = () => Math.random();
    const rate = this.reducedMotion ? 0.3 : 1;
    const near = (x, z) => Math.abs(x - cam.x) < cam.dist * 1.3 && Math.abs(z - cam.z) < cam.dist * 1.3;
    for (const b of S.buildings) {
      if (!b.done) continue;
      const x = b.x + b.def.size / 2, z = b.y + b.def.size / 2;
      if (!near(x, z)) continue;
      const y = this.ground(x, z), working = b.working > S.tick - 8 && !b.drowned;
      const P = (p) => R() < p * dt * rate;
      // someone is indoors being rewicked: warm light at the door and a curl of wax-smoke
      if (b.visit > S.tick - 16) { this.frameHalos.push([x, y + 0.45, z + b.def.size * 0.45, 0.55, [1, 0.72, 0.3], 0.7]); if (P(7)) this.emit(x + (R() - 0.5) * 0.3, y + 1.1, z, { vy: 0.7, life: 1.3, size: 0.09, grow: 0.12, col: [1, 0.86, 0.55], a: 0.6, shape: 3 }); }
      if (b.b === 'hearth' && P(9)) this.emit(x + (R() - 0.5) * 0.7, y + 1.2, z + (R() - 0.5) * 0.7, { vy: 1 + R(), life: 1.2, size: 0.05, col: [1, 0.7, 0.25], add: true, shape: 1 });
      if (b.b === 'hearth' && P(2)) this.emit(x, y + 1.9, z, { vy: 0.5, vx: S.wind * 0.5, life: 3, size: 0.2, grow: 0.3, col: [0.55, 0.5, 0.55], a: 0.25, shape: 3 });
      if (working && ['kiln', 'glasshouse', 'smelter', 'bakehouse', 'gasworks', 'boiler', 'sunforge', 'chandlery', 'cookpot'].includes(b.b) && P(b.def.soot ? 5 : 2)) {
        const dark = b.def.soot ? 0.3 : 0.85;
        this.emit(x - 0.2, y + 1.8, z - 0.2, { vy: 0.65, vx: S.wind * 0.6 * R(), life: 2.6, size: 0.14, grow: 0.28, col: [dark, dark, dark * 1.05], a: 0.45, shape: 3 });
      }
      if (working && ['sawpit', 'woodcot', 'quarry', 'gearshop', 'toolsmith', 'mine'].includes(b.b) && P(3)) this.burst(x + (R() - 0.5), y + 0.5, z + (R() - 0.5), b.b === 'quarry' || b.b === 'mine' ? [0.75, 0.76, 0.8] : [0.95, 0.75, 0.45], 3, { size: 0.045 });
      if (b.b === 'bonfire' && b.fueled && P(20)) this.emit(x + (R() - 0.5) * 1.6, y + 1.2, z + (R() - 0.5) * 1.6, { vy: 1.5 + R() * 1.5, vx: (R() - 0.5), life: 1.4, size: 0.09, col: [1, 0.55, 0.15], add: true, shape: 1 });
      if (b.def.light && b.fueled && !b.paused && sky.night > 0.15 && b.def.kind === 'light') {
        // halo: the cheap, honest bloom
        const col = LAMP_COL[b.b] || (b.def.light.glow ? LAMP_COL.glowlamp : WARM);
        const top = { torch: 0.95, candlepost: 1.3, oillamp: 1.6, glowlamp: 0.95, sunlamp: 1.35, lighthouse: 2.8, prismbeacon: 2.4, bonfire: 1.6, mothertree: 2.6, skyhook: 5.8, moonmoss: 0.3 }[b.b] || 1.4;
        this.frameHalos.push([x, y + top, z, b.b === 'skyhook' ? 4 : b.b === 'moonmoss' ? 0.7 : 0.5 + b.def.light.r * 0.09, col, 0.42 * sky.night]);
      }
      if (b.b === 'torch' && b.fueled && !b.paused && sky.night > 0.1) { if (P(14)) this.emit(x + (R() - 0.5) * 0.08, y + 0.95, z + (R() - 0.5) * 0.08, { vy: 0.7, life: 0.45, size: 0.14, grow: -0.2, col: [1, 0.62, 0.2], add: true }); }
      if (b.b === 'candlepost' && b.fueled && sky.night > 0.1) this.frameHalos.push([x, y + 1.4 + Math.sin(this.time * 9 + b.id) * 0.01, z, 0.14, [1, 0.8, 0.4], 0.95]);
      if (b.dipping && P(8)) this.burst(x, y + 0.9, z + 0.6, [1, 0.93, 0.66], 2, { size: 0.05 });
      if (b.damage > 0.25 && P(4)) this.emit(x + (R() - 0.5), y + 0.8, z + (R() - 0.5), { vy: 0.4, life: 1.4, size: 0.18, grow: 0.2, col: [0.25, 0.22, 0.24], a: 0.5, shape: 3 });
    }
    // weather and drifting life around the view
    const se = season(S), gale = S.dir.active?.kind === 'gale' && S.dir.active.day === S.day && phase(S) > K.duskStart;
    const span = cam.dist * 1.2;
    const spawn = (p, fn) => { let n = p * dt * rate; while (n > 0) { if (R() < n) fn(cam.x + (R() - 0.5) * span * 2, cam.z + (R() - 0.5) * span * 2); n--; } };
    if (se === 3) spawn(70, (x, z) => this.emit(x, this.ground(x, z) + 4 + R() * 3, z, { vy: -0.9, vx: S.wind * 0.6 + (R() - 0.5) * 0.4, life: 5, size: 0.035, col: [0.95, 0.97, 1], a: 0.9 }));
    if (se === 2) spawn(9, (x, z) => this.emit(x, this.ground(x, z) + 2 + R() * 2, z, { vy: -0.45, vx: S.wind * 1.2, vz: (R() - 0.5), life: 5, size: 0.07, col: R() < 0.5 ? [0.9, 0.5, 0.18] : [0.8, 0.3, 0.15], shape: 1 }));
    if (se === 0 && !gale) spawn(14, (x, z) => this.emit(x, this.ground(x, z) + 5, z, { vy: -7, vx: 0.6, life: 0.75, size: 0.2, col: [0.6, 0.75, 1], a: 0.35, shape: 4 }));
    if (se === 1 && sky.night < 0.3) spawn(5, (x, z) => this.emit(x, this.ground(x, z) + 0.3 + R(), z, { vy: 0.12, vx: (R() - 0.5) * 0.3, life: 5, size: 0.025, col: [1, 0.95, 0.6], add: true }));
    if (sky.night > 0.5 && se !== 3) spawn(8, (x, z) => { if (!S.x.gloam[idx(Math.max(0, Math.min(99, x | 0)), Math.max(0, Math.min(99, z | 0)))]) this.emit(x, this.ground(x, z) + 0.3 + R() * 0.8, z, { vx: (R() - 0.5) * 0.4, vy: (R() - 0.5) * 0.2, vz: (R() - 0.5) * 0.4, life: 3, size: 0.05, col: [0.7, 1, 0.5], add: true }); });
    if (gale) { spawn(90, (x, z) => this.emit(x, this.ground(x, z) + 0.5 + R() * 3, z, { vx: 9 + R() * 4, vz: 1.5, life: 0.6, size: 0.05, col: [0.85, 0.88, 0.95], a: 0.55, shape: 1 })); if (!this.reducedMotion) cam.shake = Math.max(cam.shake, 0.18); }
    // motes rising off the night's surface
    if (S.x.level > 1) spawn(26, (x, z) => { const k = idx(Math.max(0, Math.min(99, x | 0)), Math.max(0, Math.min(99, z | 0))); if (S.x.gloam[k] && !S.shroud[k]) this.emit(x, S.x.level * HS + 0.05, z, { vy: 0.25 + R() * 0.3, life: 2.2, size: 0.04, col: [0.65, 0.5, 1], add: true }); });
    if (S.won) spawn(120, (x, z) => this.emit(x, this.ground(x, z), z, { vy: 1 + R() * 2, life: 3, size: 0.07, col: [1, 0.85, 0.45], add: true }));
  }

  // ---------------------------------------------------------------- frame
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * this.scale;
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr)), h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.camera.aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
  }
  adapt(ms) {
    this.frameAvg += (ms - this.frameAvg) * 0.05;
    if ((this.adaptT = (this.adaptT || 0) + 1) < 45) return;
    if (this.frameAvg > 24 && this.scale > 0.5) { this.scale = Math.max(0.5, this.scale - 0.12); this.adaptT = 0; }
    else if (this.frameAvg > 30 && this.shadows) { this.shadows = false; this.adaptT = 0; }
    else if (this.frameAvg < 18 && this.scale < this.maxScale) { this.scale = Math.min(this.maxScale, this.scale + 0.08); this.adaptT = 0; }
  }

  frame(S, alpha, dt, view) {
    if (this.lost) return;
    if (S !== this.S) this.setGame(S);
    if (paletteKey(S) !== this.palKey) { // the town's architecture changes with its philosophy
      this.pal = palette(S); this.palKey = paletteKey(S);
      for (const [k, b] of this.batches) if (k[0] === 'b' || k[0] === 'r') { b.free(); this.batches.delete(k); }
      this.warm();
    }
    const gl = this.gl, cam = this.camera;
    this.frameNo = (this.frameNo || 0) + 1;
    this.time = (this.time || 0) + dt;
    this.resize();
    cam.update(dt, (x, z) => this.ground(x, z));
    const active = S.dir.active;
    const stormTarget = active && active.day >= S.day - 0 && ['gale', 'cold', 'deeptide'].includes(active.kind) ? 0.7 : 0;
    this.storm = (this.storm || 0) + (stormTarget - (this.storm || 0)) * Math.min(1, dt * 0.6);
    const sky = view.sky || skyAt(phase(S) + (alpha || 0) * K.dt, season(S), this.storm);
    if (S.won) { sky.sun = [1.1, 0.95, 0.7]; sky.sky = [0.7, 0.75, 0.95]; sky.ground = [0.6, 0.45, 0.35]; sky.fog = [1, 0.88, 0.7]; sky.night = 0; sky.dir = [0.3, 0.85, 0.4]; }
    this.sky = sky;
    const look = SEASON_LOOK[season(S)];
    this.updateLight(); this.updateFields(dt);
    this.frameHalos = [];
    this.fill(S, alpha, dt, view);
    if (dt > 0) this.ambient(dt, sky);
    this.firstFrame = false;

    // shadow pass
    const ext = Math.min(46, cam.dist * 0.95 + 4);
    const texel = (ext * 2) / this.shadowSize;
    const tx = Math.round(cam.x / texel) * texel, tz = Math.round(cam.z / texel) * texel;
    const eye = [tx + sky.dir[0] * 60, cam.y + sky.dir[1] * 60, tz + sky.dir[2] * 60];
    const svp = mul(ortho(ext, 1, 140), lookAt(eye, [tx, cam.y, tz]));
    let draws = 0;
    const list = [...this.batches.values()].filter(b => b.n);
    for (const b of list) b.upload();
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true);
    if (this.shadows) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFB); gl.viewport(0, 0, this.shadowSize, this.shadowSize); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.depth.p);
      gl.uniformMatrix4fv(this.depth.u.uVP, false, svp); gl.uniform1f(this.depth.u.uTime, this.time); gl.uniform1f(this.depth.u.uWind, this.windAmt);
      for (const b of list) draws += b.draw();
      draws += this.terrain.draw();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(sky.fog[0] * 0.6, sky.fog[1] * 0.6, sky.fog[2] * 0.6, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const fogNear = cam.dist + 16, fogFar = cam.dist + 70;
    const levelY = S.x.level * HS;
    this.levelSmooth = (this.levelSmooth ?? levelY) + (levelY - (this.levelSmooth ?? levelY)) * Math.min(1, dt * 3 + (dt ? 0 : 1));
    const danger = Math.max(0, Math.min(1, (60 - S.heart) / 50)) * (0.6 + 0.4 * Math.sin(this.time * 4)) + Math.max(0, S.despair - 60) / 100;
    const P = this.lit, u = P.u;
    gl.useProgram(P.p);
    const binds = [[u.uLight, this.tex.light.t], [u.uShroud, this.tex.shroud.t], [u.uGloam, this.tex.gloam.t], [u.uDetail, this.tex.detail.t], [u.uShadow, this.shadowTex], [u.uWear, this.tex.wear.t]];
    binds.forEach(([loc, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); if (loc) gl.uniform1i(loc, i); });
    gl.uniformMatrix4fv(u.uVP, false, cam.vp); gl.uniformMatrix4fv(u.uShadowVP, false, svp);
    gl.uniform1f(u.uTime, this.time); gl.uniform1f(u.uWind, this.windAmt);
    gl.uniform3fv(u.uSunDir, sky.dir); gl.uniform3fv(u.uSunCol, sky.sun); gl.uniform3fv(u.uSkyCol, sky.sky); gl.uniform3fv(u.uGroundCol, sky.ground);
    gl.uniform3fv(u.uFogCol, sky.fog); gl.uniform3fv(u.uEye, cam.eye); gl.uniform3fv(u.uSeasonTint, look.tint); gl.uniform3fv(u.uFoliage, look.foliage);
    const soot = S.soot;
    gl.uniform3f(u.uGrade, sky.grade[0] * (1 - soot * 0.1), sky.grade[1] * (1 - soot * 0.14), sky.grade[2] * (1 - soot * 0.2));
    gl.uniform1f(u.uNight, sky.night); gl.uniform1f(u.uFogNear, fogNear); gl.uniform1f(u.uFogFar, fogFar); gl.uniform1f(u.uSnow, look.snow); gl.uniform1f(u.uLevelY, this.levelSmooth);
    gl.uniform1f(u.uShadowOn, this.shadows ? 1 : 0); gl.uniform1f(u.uDanger, danger);
    gl.uniform1f(u.uTerrain, 1); draws += this.terrain.draw();
    gl.uniform1f(u.uTerrain, 0); for (const b of list) draws += b.draw();

    // transparent layers
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    const sheet = (P, mesh) => {
      if (!mesh.n) return;
      gl.useProgram(P.p); const u = P.u;
      [[u.uGloam, this.tex.gloam.t], [u.uDetail, this.tex.detail.t], [u.uLight, this.tex.light.t], [u.uShroud, this.tex.shroud.t]].forEach(([loc, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); if (loc) gl.uniform1i(loc, i); });
      gl.uniformMatrix4fv(u.uVP, false, cam.vp); gl.uniform1f(u.uTime, this.time); gl.uniform3fv(u.uFogCol, sky.fog); gl.uniform3fv(u.uEye, cam.eye); gl.uniform1f(u.uFogNear, fogNear); gl.uniform1f(u.uFogFar, fogFar); gl.uniform1f(u.uNight, sky.night);
      if (u.uLevelY) gl.uniform1f(u.uLevelY, this.levelSmooth);
      if (u.uSkyCol) { gl.uniform3fv(u.uSkyCol, sky.sky); gl.uniform3fv(u.uSunCol, sky.sun); gl.uniform1f(u.uSnow, look.snow); }
      gl.bindVertexArray(mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, mesh.n); draws++;
    };
    sheet(this.waterP, this.waterMesh);
    if (this.levelSmooth > 0.25) sheet(this.gloamP, this.gloamMesh);
    draws += this.drawParticles(dt, view);
    gl.depthMask(true); gl.bindVertexArray(null);
    this.draws = draws;
  }

  fill(S, alpha, dt, view) {
    const cam = this.camera;
    for (const b of this.batches.values()) b.n = 0;
    const span = cam.dist * 1.35 + 8;
    const vis = (x, z, r = 0) => Math.abs(x - cam.x) < span + r && Math.abs(z - cam.z) < span + r;
    const active = S.dir.active;
    this.windAmt = (active?.kind === 'gale' && active.day === S.day ? 2.6 : 0.5 + S.wind * 0.6) * (this.reducedMotion ? 0.2 : 1);
    const m = S.map;
    const sn = this.sky;
    // resources
    const x0 = Math.max(0, (cam.x - span) | 0), x1 = Math.min(N, cam.x + span), z0 = Math.max(0, (cam.z - span) | 0), z1 = Math.min(N, cam.z + span);
    for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) {
      const k = j * N + i, n = m.node[k];
      if (!n || this.shroudSmooth[k] > 0.9) continue;
      const v = (i * 7 + j * 13) % 3;
      const amt = m.amt[k];
      const x = i + 0.5 + (hash2(i, j, 3) - 0.5) * 0.35, z = j + 0.5 + (hash2(i, j, 4) - 0.5) * 0.35, y = this.ground(x, z);
      let kind = NODE_NAMES[n], s = 0.85 + hash2(i, j, 5) * 0.35;
      if (amt <= 0) { if (n === NODE.TREE) this.batch('n:stump' + v, q => nodeModel(q, 'stump', v), 64).add(x, y, z, 0, 0, s); continue; }
      if (n === NODE.ROCK || n === NODE.PEAT || n === NODE.SAND || n === NODE.CLAY || n === NODE.VEIN) s *= 0.7 + 0.3 * Math.min(1, amt / 60);
      const flash = this.flashes.get('n' + k) || 0;
      const sq = flash * Math.sin(flash * 25) * 0.25;
      this.batch('n:' + kind + v, q => nodeModel(q, kind, v), 64).add(x, y - 0.03, z, hash2(i, j, 6) * 6.28, 0, s * (1 + sq), s * (1 - sq), s * (1 + sq), 1, 1, 1, 1, 1, flash * 0.3);
    }
    if (cam.dist < 40) for (const d of this.decor) {
      if (!vis(d.x, d.z) || this.shroudSmooth[d.i] > 0.5 || S.occ[d.i] || m.node[d.i]) continue;
      this.batch('n:' + d.k + d.v, q => nodeModel(q, d.k, d.v), 256).add(d.x, d.y ?? this.ground(d.x, d.z), d.z, d.x * 7, 0, d.s);
    }
    // discoveries
    for (const p of m.pois) {
      const x = (p.i % N) + 0.5, z = ((p.i / N) | 0) + 0.5;
      if (this.shroudSmooth[p.i] > 0.9 || !vis(x, z, 2)) continue;
      const d = DISC[p.id];
      this.batch('p:' + d.model, q => POI_MODELS[d.model](q, this.pal)).add(x, this.ground(x, z) - 0.04, z, (p.i % 7) * 0.9, 0, 1, 1, 1, 1, 1, 1, 1, p.found ? 0.35 : 1, 0, 0);
      if (!p.found) { this.frameHalos.push([x, this.ground(x, z) + 2.2 + Math.sin(this.time * 2 + p.i) * 0.15, z, 0.2, [1, 0.92, 0.55], 0.95]); this.frameHalos.push([x, this.ground(x, z) + 2.2 + Math.sin(this.time * 2 + p.i) * 0.15, z, 0.6, [1, 0.8, 0.3], 0.35]); }
    }
    // buildings
    const plinth = this.batch('x:plinth', q => { q.grad = 0; q.box(0, -1, 0, 1, 1, 1, '#8a8494', { bevel: 0.02 }); });
    const scaffold = this.batch('x:scaffold', q => { for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) q.box(x, 0, z, 0.07, 1, 0.07, '#c8a060'); for (const z of [-0.5, 0.5]) { q.box(0, 0.5, z, 1, 0.05, 0.05, '#c8a060'); q.box(0, 0.96, z, 1, 0.05, 0.05, '#c8a060'); } });
    for (const b of S.buildings) {
      const s = b.def.size, x = b.x + s / 2, z = b.y + s / 2;
      if (!vis(x, z, s)) continue;
      let lo = 1e9, hi = -1e9;
      for (const [a, c] of [[0.2, 0.2], [s - 0.2, 0.2], [0.2, s - 0.2], [s - 0.2, s - 0.2], [s / 2, s / 2]]) { const h = this.ground(b.x + a, b.y + c); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      const onWater = m.type[idx(b.x, b.y)] === T.WATER;
      let y = onWater ? (m.height[idx(b.x, b.y)]) * HS : lo + (hi - lo) * 0.65;
      const stilts = S.tech.stilts && !b.def.wall && !b.def.road && !b.def.canal && !b.def.walk && b.def.kind !== 'light' && b.b !== 'garden';
      if (stilts) y += 0.45;
      if (!b.def.road && !b.def.walk && !b.def.canal && !b.def.bridge && !b.def.wall && s >= 2 && b.b !== 'garden') plinth.add(x, y + 0.04, z, 0, 0, s * 0.9, stilts ? 0.12 : Math.max(0.15, y - lo + 0.2), s * 0.9, 0.95, 0.92, 0.9);
      if (stilts) for (const [a, c] of [[0.25, 0.25], [s - 0.25, 0.25], [0.25, s - 0.25], [s - 0.25, s - 0.25]]) plinth.add(b.x + a, y, b.y + c, 0, 0, 0.12, y - lo + 0.1, 0.12, 0.6, 0.45, 0.35);
      // a settling squash when it lands
      let born = this.born.get(b.id);
      if (born === undefined) this.born.set(b.id, born = { t: this.firstFrame ? -9 : this.time, done: b.done });
      if (b.done && !born.done) { born.done = true; born.t = this.time; this.burst(x, y + 0.3, z, [0.95, 0.85, 0.6], 8 + s * 6, { speed: s }); this.ringAt(x, z, [1, 0.92, 0.6], s); }
      const age = this.time - born.t;
      const sq = age < 0.6 ? Math.sin(age * 16) * (0.6 - age) * 0.22 : 0;
      const need = Object.values(b.def.cost).reduce((a, c) => a + c, 0) || 1, got = Object.values(b.in).reduce((a, c) => a + c, 0);
      const build = b.done ? 1 : 0.06 + Math.min(1, got / need) * 0.14 + b.build * 0.8;
      const stopped = b.done && (b.drowned || b.paused || (b.def.light?.fuel && !b.fueled) || b.damage > 0.25);
      const working = b.working > S.tick - 8;
      const litAmt = stopped ? 0 : b.def.kind === 'work' ? (working ? 1 : 0.25) : b.def.light?.fuel ? (sn.night > 0.1 ? 1 : 0.15) : b.def.kind === 'house' ? (sn.night > 0.3 ? 1 : 0.3) : 1;
      const tint = stopped ? (b.drowned ? [0.62, 0.55, 0.95] : [0.66, 0.62, 0.66]) : [1, 1, 1];
      const flash = this.flashes.get('b' + b.id) || 0;
      const bob = working && !this.reducedMotion && b.def.kind === 'work' ? Math.abs(Math.sin(this.time * 6 + b.id)) * 0.022 : 0;
      const yaw = b.def.wall && b.b !== 'gate' && b.b !== 'ashline' ? this.wallYaw(S, b) : b.b === 'gate' || b.b === 'canal' || b.b === 'bridge' ? this.wallYaw(S, b) : 0;
      const yawB = b.b === 'canal' || b.b === 'bridge' ? yaw + 1.5708 : yaw;
      const hgtScale = b.b === 'mothertree' || b.b === 'skyhook' ? 1 : 1;
      this.modelBatch(b.b).add(x, y, z, yawB, 0, 1 + sq, (1 - sq + bob) * hgtScale, 1 + sq, tint[0], tint[1], tint[2], build, litAmt, flash * 0.35);
      if (!b.done && s > 1) scaffold.add(x, y, z, 0, 0, s * 0.92, 1.1, s * 0.92);
      const rot = ROTORS[b.b];
      if (rot && b.done) {
        const spin = (b.b === 'windmill' ? !b.drowned && !b.paused : working && !stopped) ? this.time * rot.speed * (b.b === 'windmill' ? 0.5 + S.wind * 1.5 : 1) : b.id;
        const rb = this.batch('r:' + b.b, q => rot.mesh(q, this.pal));
        if (rot.flat) rb.add(x + rot.at[0], y + rot.at[1], z + rot.at[2], spin, 0, 1, 1, 1, tint[0], tint[1], tint[2], 1, litAmt);
        else rb.add(x + rot.at[0], y + rot.at[1], z + rot.at[2], 0, spin, 1, 1, 1, tint[0], tint[1], tint[2], 1, litAmt);
      }
      if (b.b === 'dawnwell' && b.done) {
        for (let k = 1; k <= S.dawn.stage; k++) this.modelBatch('dawn' + k).add(x, y, z, k === 3 ? this.time * 0.2 : 0, 0, 1, 1, 1);
        if (S.dawn.stage < 4 && S.dawn.work > 0) this.modelBatch('dawn' + (S.dawn.stage + 1)).add(x, y, z, 0, 0, 1, 1, 1, 1, 1, 1, 0.1 + S.dawn.work / 500, 0.6);
      }
    }
    if (view.ghost) {
      const g = view.ghost, d = BUILDINGS[g.type];
      for (const t of g.tiles) {
        const x = t.x + d.size / 2, z = t.y + d.size / 2;
        this.modelBatch(g.type).add(x, this.ground(x, z) + 0.05, z, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, t.bad ? 2 : 1);
      }
    }
    this.fillWicks(S, alpha, dt, view);
    for (const [k, v] of this.flashes) { const n = v - dt * 2.2; if (n <= 0) this.flashes.delete(k); else this.flashes.set(k, n); }
  }
  wallYaw(S, b) {
    const same = (x, y) => { const o = S.occ[idx(x, y)]; return o && (o.def.wall && o.b !== 'ashline' || o.def.canal || o.def.bridge) ? 1 : 0; };
    const h = same(b.x - 1, b.y) + same(b.x + 1, b.y), v = same(b.x, b.y - 1) + same(b.x, b.y + 1);
    return v > h ? 1.5708 : 0;
  }
  flash(key) { this.flashes.set(key, 1); }

  fillWicks(S, alpha, dt, view) {
    const body = this.batch('w:body', wickBody, 128), flame = this.batch('w:flame', wickFlame, 128), foot = this.batch('w:foot', wickFoot, 256), cog = this.batch('w:cog', cogBody, 32);
    const shadow = view.marks;
    const rate = Math.min(3, view.speed || 1), P = (n) => Math.random() < n * dt * rate;
    const seen = new Set();
    for (const w of S.wicks) {
      seen.add(w.id);
      let p = this.prev.get(w.id);
      if (!p) this.prev.set(w.id, p = { x: w.x, z: w.y, yaw: (w.id % 6) * 1.1, walk: 0, moving: 0, born: this.firstFrame ? -9 : this.time });
      const ox = ((w.id * 37) % 11 - 5) * 0.045, oz = ((w.id * 53) % 13 - 6) * 0.04;
      // ease toward the simulated position: smooth at any frame rate
      const tx = w.x + ox, tz = w.y + oz;
      const k = dt > 0 ? 1 - Math.exp(-dt * Math.max(14, 10 * (view.speed || 1))) : 0;
      if (Math.hypot(tx - p.x, tz - p.z) > 4) p.x = tx, p.z = tz;
      const dx = (tx - p.x) * k, dz = (tz - p.z) * k;
      p.x += dx; p.z += dz;
      const sp = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
      if (sp > 0.35) { const a = Math.atan2(-dx, dz); let da = a - p.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); p.yaw += da * Math.min(1, dt * 12); }
      p.moving += ((sp > 0.35 ? 1 : 0) - p.moving) * Math.min(1, dt * 9);
      p.walk += Math.hypot(dx, dz) * 7.5; // stride follows ground covered: no foot sliding
      const k2 = idx(Math.max(0, Math.min(99, p.x | 0)), Math.max(0, Math.min(99, p.z | 0)));
      if (this.shroudSmooth[k2] > 0.8) continue;
      let y = this.ground(p.x, p.z);
      const occ = S.occ[k2];
      if (occ?.def.bridge) y += 0.45;
      if (w.task?.k === 'visit' && w.task.in) continue; // indoors, being rewicked
      const asleep = w.st === 'Asleep';
      const busy = /Working|Harvesting|Building|Making|Gathering|Studying|Raising|Looking|Mending|Dipping/.test(w.st) && p.moving < 0.3;
      const hop = Math.abs(Math.sin(p.walk)) * 0.07 * p.moving;
      const work = busy ? Math.abs(Math.sin(this.time * 7 + w.id)) : 0;
      const idleT = (this.time * 0.6 + w.id * 1.37) % 7;
      const fidget = !busy && p.moving < 0.2 && idleT < 0.8 ? Math.sin(idleT / 0.8 * Math.PI) : 0;
      const sq = 1 + hop * 0.7 - work * 0.13 - (asleep ? 0.3 : 0) + Math.sin(this.time * 2.4 + w.id) * 0.015 + fidget * 0.12;
      if (w.dark > 0 && P(14)) this.emit(p.x, y + 0.7, p.z, { vy: 0.6, life: 0.9, size: 0.12, grow: 0.15, col: [0.35, 0.3, 0.45], a: 0.7, shape: 3 });
      else if (!w.auto && (w.fresh || 0) >= S.day && P(0.6)) this.emit(p.x, y + 0.75, p.z, { vy: 0.4, life: 0.8, size: 0.035, col: [1, 0.9, 0.5], add: true, shape: 1 });
      const pop = Math.min(1, (this.time - p.born) * 2.2);
      const sc = 1.12 * (pop < 1 ? pop * (1.3 - pop * 0.3) : 1);
      const yaw = p.yaw + (fidget ? Math.sin(idleT * 6) * 0.7 * fidget : 0);
      const job = w.job ? S.x.byId.get(w.job) : null;
      const jc = hex(JOB_COL[job ? (job.b === 'study' ? 'study' : job.def.kind) : 'free'] || JOB_COL.work);
      const selected = view.selected?.has(w.id), hovered = view.hoverWick === w.id;
      const flash = selected ? 0.1 : hovered ? 0.16 : 0;
      const sick = w.sick > 0 ? [0.8, 1, 0.65] : w.flame < 30 ? [0.8, 0.75, 0.9] : [1, 1, 1];
      const by = y + 0.04 + hop;
      (w.auto ? cog : body).add(p.x, by, p.z, yaw, asleep ? 0.9 : Math.sin(p.walk) * 0.13 * p.moving, sc * (2 - sq), sc * sq, sc * (2 - sq), 1, 1, 1, 1, 1, flash);
      // the team band takes the job colour
      body.data[(body.n - 1) * INST + 8] = 1;
      this.batch('w:band' + jc.join(), q => { q.grad = 0; q.cyl(0, 0.17, 0, 0.212, 0.085, jc, { r2: 0.2, n: 8, open: true }); }, 64).add(p.x, by, p.z, yaw, asleep ? 0.9 : Math.sin(p.walk) * 0.13 * p.moving, sc * (2 - sq), sc * sq, sc * (2 - sq));
      const c = Math.cos(yaw), s = Math.sin(yaw);
      if (!asleep) for (const side of [-1, 1]) {
        const step = Math.sin(p.walk + (side > 0 ? Math.PI : 0)) * p.moving;
        const lx = side * 0.09 * sc, lz = step * 0.11;
        foot.add(p.x + c * lx - s * lz, y + Math.max(0, step) * 0.07, p.z + s * lx + c * lz, yaw, 0, sc);
      }
      const h = Math.max(0.3, Math.min(1.2, w.flame / 85));
      const fl = 1 + Math.sin(this.time * 13 + w.id * 3) * 0.1 + Math.sin(this.time * 7.3 + w.id) * 0.07;
      const lean = -Math.sin(p.walk) * 0.1 * p.moving - p.moving * 0.25;
      const fx = asleep ? p.x - Math.cos(yaw) * 0.38 : p.x, fz = asleep ? p.z - Math.sin(yaw) * 0.38 : p.z;
      const fy = asleep ? y + 0.2 : by + 0.5 * sc * sq;
      flame.add(fx, fy, fz, yaw, lean, h * sc * (asleep ? 0.6 : 1), h * fl * sc * (asleep ? 0.55 : 1), h * sc * (asleep ? 0.6 : 1), 1, w.morale < 30 ? 0.6 : 1, w.flame < 30 ? 1.4 : 1);
      if (this.sky.night > 0.2) this.frameHalos.push([fx, fy + 0.13 * h, fz, 0.34 * h, [1, 0.66, 0.25], 0.36 * this.sky.night]);
      if (asleep && ((this.frameNo + w.id * 17) % 90) === 0) this.emit(p.x, y + 0.6, p.z, { vy: 0.35, vx: 0.15, life: 1.6, size: 0.05, grow: 0.04, col: [0.8, 0.85, 1], a: 0.7, shape: 2 });
      if (w.carry) {
        const g = GOODS[w.carry.g];
        this.batch('g:' + w.carry.g, q => goodModel(q, g.shape, g.color), 16).add(p.x - s * 0.24, by + 0.18 + work * 0.05, p.z + c * 0.24, yaw, 0, 1);
      }
      if (busy && dt > 0 && Math.random() < dt * 2.2 && /Harvesting|Gathering/.test(w.st)) {
        const nk = idx(Math.max(0, Math.min(99, w.x | 0)), Math.max(0, Math.min(99, w.y | 0)));
        const n = S.map.node[nk];
        this.flashes.set('n' + nk, 0.8);
        this.burst(w.x, y + 0.4, w.y, n === NODE.TREE ? [0.7, 0.5, 0.3] : n === NODE.BUSH ? [0.9, 0.35, 0.45] : n === NODE.ROCK ? [0.75, 0.75, 0.8] : [0.8, 0.8, 0.45], 3, { size: 0.045 });
      }
      if (shadow) shadow.push({ x: p.x, z: p.z, y, w, selected, hovered });
      p.y = y;
    }
    for (const id of this.prev.keys()) if (!seen.has(id)) { const p = this.prev.get(id); this.burst(p.x, (p.y || 0) + 0.5, p.z, [1, 0.75, 0.4], 14, { size: 0.06, shape: 0 }); this.prev.delete(id); }
  }

  drawParticles(dt, view) {
    const gl = this.gl, cam = this.camera, d = this.partData;
    let n = 0;
    const put = (x, y, z, size, r, g, b, a, shape, flat) => { if (n >= this.partCap) return; const o = n++ * 10; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = size; d[o + 4] = r; d[o + 5] = g; d[o + 6] = b; d[o + 7] = a; d[o + 8] = shape; d[o + 9] = flat; };
    const ps = this.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.age += dt;
      if (p.age >= p.life) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
    const emitSet = (add) => {
      n = 0;
      for (const p of ps) { if (p.add !== add) continue; const t = p.age / p.life; put(p.x, p.y, p.z, Math.max(0.01, p.size + p.grow * p.age), p.col[0], p.col[1], p.col[2], p.a * Math.min(1, (1 - t) * 2.5) * Math.min(1, p.age * 10 + 0.3), p.shape, p.flat ? 1 : 0); }
      if (add) for (const [x, y, z, s, c, a] of this.frameHalos) put(x, y, z, s, c[0], c[1], c[2], a, 0, 0);
      if (!add && view.decals) for (const q of view.decals) put(q.x, q.y ?? this.ground(q.x, q.z) + 0.1, q.z, q.size, q.col[0], q.col[1], q.col[2], q.a ?? 1, q.shape ?? 2, q.flat ?? 1);
      return n;
    };
    gl.useProgram(this.partP.p);
    gl.uniformMatrix4fv(this.partP.u.uVP, false, cam.vp); gl.uniform3fv(this.partP.u.uRight, cam.right); gl.uniform3fv(this.partP.u.uUp, cam.up);
    gl.bindVertexArray(this.partVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.partBuf);
    let draws = 0;
    for (const add of [false, true]) {
      const c = emitSet(add);
      if (!c) continue;
      gl.blendFunc(gl.ONE, add ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
      gl.bufferData(gl.ARRAY_BUFFER, d.subarray(0, c * 10), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, c); draws++;
    }
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    return draws;
  }

  // ---------------------------------------------------------------- picking
  pick(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const nx = ((clientX - r.left) / r.width) * 2 - 1, ny = 1 - ((clientY - r.top) / r.height) * 2;
    const [o, d] = this.camera.ray(nx, ny);
    let t = 0;
    for (let i = 0; i < 400; i++) {
      t += 0.5;
      const x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t;
      if (x < -5 || z < -5 || x > N + 5 || z > N + 5) continue;
      if (y <= this.ground(x, z)) {
        let lo = t - 0.5, hi = t;
        for (let k = 0; k < 10; k++) { const mid = (lo + hi) / 2; if (o[1] + d[1] * mid <= this.ground(o[0] + d[0] * mid, o[2] + d[2] * mid)) hi = mid; else lo = mid; }
        return [o[0] + d[0] * hi, o[2] + d[2] * hi];
      }
    }
    return null;
  }
  screen(x, y, z) {
    const r = this.canvas.getBoundingClientRect(), p = this.camera.project(x, y, z);
    return [(p[0] * 0.5 + 0.5) * r.width + r.left, (0.5 - p[1] * 0.5) * r.height + r.top, p[2]];
  }
}
