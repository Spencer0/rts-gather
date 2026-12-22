// Art-directed light for every moment of the day and each season.
import { K } from '../sim/tuning.js';
const KEY = (p, sun, sky, ground, fog, night, grade, elev, azim) => ({ p, sun, sky, ground, fog, night, grade, elev, azim });
const KEYS = [
  KEY(0, [0.55, 0.38, 0.36], [0.5, 0.45, 0.66], [0.27, 0.21, 0.3], [0.66, 0.54, 0.68], 0.42, [1.0, 0.97, 1.05], 0.25, -1.3),
  KEY(28, [0.92, 0.7, 0.48], [0.55, 0.62, 0.78], [0.38, 0.3, 0.28], [0.93, 0.76, 0.66], 0.08, [1.02, 1.0, 1.0], 0.5, -0.9),
  KEY(85, [0.92, 0.86, 0.72], [0.52, 0.66, 0.84], [0.42, 0.37, 0.3], [0.7, 0.83, 0.92], 0.0, [1.0, 1.0, 1.0], 1.05, -0.2),
  KEY(145, [0.98, 0.76, 0.45], [0.52, 0.56, 0.72], [0.46, 0.31, 0.24], [0.96, 0.75, 0.55], 0.04, [1.05, 0.99, 0.93], 0.62, 0.8),
  KEY(192, [0.95, 0.43, 0.24], [0.42, 0.35, 0.62], [0.32, 0.2, 0.27], [0.62, 0.34, 0.46], 0.4, [1.05, 0.94, 1.0], 0.22, 1.25),
  KEY(222, [0.16, 0.22, 0.42], [0.18, 0.23, 0.46], [0.1, 0.09, 0.2], [0.1, 0.1, 0.24], 1.0, [0.95, 0.98, 1.1], 0.75, -0.6),
  KEY(276, [0.18, 0.25, 0.46], [0.19, 0.24, 0.48], [0.1, 0.09, 0.2], [0.11, 0.11, 0.26], 1.0, [0.95, 0.98, 1.1], 0.85, 0.3),
  KEY(300, [0.55, 0.38, 0.36], [0.5, 0.45, 0.66], [0.27, 0.21, 0.3], [0.66, 0.54, 0.68], 0.42, [1.0, 0.97, 1.05], 0.25, -1.3),
];
export const SEASON_LOOK = [
  { tint: [1.0, 1.05, 0.95], foliage: [1.0, 1.05, 0.98], snow: 0, light: [1, 1, 1], wet: 0.2 },
  { tint: [1.08, 1.03, 0.82], foliage: [1.08, 1.04, 0.85], snow: 0, light: [1.04, 1.01, 0.95], wet: 0 },
  { tint: [1.28, 0.86, 0.6], foliage: [1.42, 0.84, 0.52], snow: 0, light: [1.04, 0.95, 0.9], wet: 0.1 },
  { tint: [0.88, 0.92, 1.05], foliage: [0.86, 0.92, 1.0], snow: 1, light: [0.9, 0.96, 1.08], wet: 0 },
];
const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
export function skyAt(phase, season, storm = 0) {
  const p = ((phase % K.day) + K.day) % K.day;
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].p <= p) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  let t = Math.min(1, Math.max(0, (p - a.p) / (b.p - a.p))); t = t * t * (3 - 2 * t);
  const o = {};
  for (const k of ['sun', 'sky', 'ground', 'fog', 'night', 'grade', 'elev', 'azim']) o[k] = mix(a[k], b[k], t);
  const s = SEASON_LOOK[season];
  o.sun = o.sun.map((v, j) => v * s.light[j]); o.fog = o.fog.map((v, j) => v * s.light[j]);
  if (storm > 0) { const g = [0.34, 0.37, 0.46]; o.fog = mix(o.fog, g.map(v => v * (1 - o.night * 0.75)), storm * 0.7); o.sun = o.sun.map(v => v * (1 - storm * 0.55)); o.sky = mix(o.sky, g, storm * 0.5); }
  const c = Math.cos(o.elev);
  o.dir = [Math.sin(o.azim) * c, Math.sin(o.elev), Math.cos(o.azim) * c * 0.8 + 0.2];
  const l = Math.hypot(...o.dir); o.dir = o.dir.map(v => v / l);
  return o;
}
