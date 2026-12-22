// Minimal WebGL2 helpers and the handful of shaders the whole game uses (all compiled at load, so no mid-game hitch).
export function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, '#version 300 es\nprecision highp float;\nprecision highp sampler2DShadow;\n' + src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}

export const LIT_VS = `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aCol;
layout(location=3) in vec3 aEst; // emissive, sway, tintable
layout(location=4) in vec3 iPos; layout(location=5) in vec2 iRot; layout(location=6) in vec3 iScale;
layout(location=7) in vec3 iTint; layout(location=8) in vec4 iFx; // build, lit, flash, ghost
uniform mat4 uVP; uniform mat4 uShadowVP; uniform float uTime; uniform float uWind;
out vec3 vW; out vec3 vN; out vec3 vCol; out vec3 vEst; out vec3 vTint; out vec4 vFx; out vec4 vS; out float vLocalY;
void main() {
  vec3 p = aPos * iScale; vec3 n = aNrm / max(iScale, vec3(0.001));
  float cr = cos(iRot.y), sr = sin(iRot.y);
  p.xy = mat2(cr, sr, -sr, cr) * p.xy; n.xy = mat2(cr, sr, -sr, cr) * n.xy;
  float c = cos(iRot.x), s = sin(iRot.x);
  p.xz = mat2(c, -s, s, c) * p.xz; n.xz = mat2(c, -s, s, c) * n.xz;
  vec3 w = p + iPos;
  if (aEst.y > 0.0) { float ph = uTime * 2.3 + iPos.x * 1.7 + iPos.z * 2.1; w.x += sin(ph) * aEst.y * uWind; w.z += cos(ph * 0.8) * aEst.y * uWind * 0.6; }
  vW = w; vN = normalize(n); vCol = aCol; vEst = aEst; vTint = iTint; vFx = iFx; vLocalY = aPos.y;
  vS = uShadowVP * vec4(w + vN * 0.06, 1.0);
  gl_Position = uVP * vec4(w, 1.0);
}`;

export const LIT_FS = `
in vec3 vW; in vec3 vN; in vec3 vCol; in vec3 vEst; in vec3 vTint; in vec4 vFx; in vec4 vS; in float vLocalY;
uniform vec3 uSunDir, uSunCol, uSkyCol, uGroundCol, uFogCol, uEye, uSeasonTint, uFoliage, uGrade;
uniform float uNight, uFogNear, uFogFar, uTime, uSnow, uLevelY, uTerrain, uShadowOn, uWet, uDanger;
uniform sampler2D uLight, uShroud, uGloam, uDetail, uWear; uniform sampler2DShadow uShadow;
out vec4 outColor;
float shadow() {
  if (uShadowOn < 0.5) return 1.0;
  vec3 q = vS.xyz / vS.w * 0.5 + 0.5;
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
  float t = 1.0 / float(textureSize(uShadow, 0).x), z = q.z - 0.0018;
  return 0.25 * (texture(uShadow, vec3(q.xy + vec2(-t, -t), z)) + texture(uShadow, vec3(q.xy + vec2(t, -t), z)) + texture(uShadow, vec3(q.xy + vec2(-t, t), z)) + texture(uShadow, vec3(q.xy + vec2(t, t), z)));
}
void main() {
  if (vFx.x < 0.999 && vLocalY > vFx.x * 3.0 + 0.12) discard;
  if (vFx.w > 0.5 && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5) discard;
  vec2 uv = vW.xz / 100.0;
  vec3 n = normalize(vN);
  vec3 base = mix(vCol, vCol * vTint, max(vEst.z, uTerrain > 0.5 ? 0.0 : 0.0));
  if (vEst.z < 0.5) base = vCol * vTint;
  if (uTerrain > 0.5) {
    base = mix(vCol, vCol * uSeasonTint, vEst.z);
    float d = texture(uDetail, vW.xz * 0.085).r; float d2 = texture(uDetail, vW.zx * 0.021 + 0.37).r;
    base = mix(base, vec3(0.55, 0.42, 0.29), texture(uWear, vW.xz / 100.0).r * 0.7);
    base *= 0.74 + d * 0.34 + d2 * 0.2;
  } else if (vEst.y > 0.0) base *= uFoliage;
  float snow = uSnow * smoothstep(0.55, 0.9, n.y) * (1.0 - vEst.x);
  base = mix(base, vec3(0.76, 0.81, 0.93), snow * (uTerrain > 0.5 ? 0.2 + 0.55 * texture(uDetail, vW.xz * 0.05).r : 0.45));
  float ndl = dot(n, uSunDir); float wrap = ndl * 0.55 + 0.45;
  float toon = smoothstep(0.12, 0.62, wrap) * 0.75 + wrap * 0.25;
  float sh = shadow();
  vec3 amb = mix(uGroundCol, uSkyCol, n.y * 0.5 + 0.5);
  vec3 lit = base * (amb * 0.86 + uSunCol * toon * mix(0.3, 0.9, sh));
  vec4 lm = texture(uLight, uv);
  float flick = 0.95 + 0.05 * sin(uTime * 7.0 + vW.x * 1.3) * sin(uTime * 5.3 + vW.z);
  float heightFade = 1.0 - clamp((vW.y - 6.0) * 0.05, 0.0, 0.5);
  lit += base * lm.rgb * lm.rgb * (0.05 + uNight * 1.05) * flick * heightFade * (0.75 + 0.25 * n.y);
  vec3 eye = normalize(uEye - vW);
  float rim = pow(1.0 - max(dot(eye, n), 0.0), 3.0) * (uTerrain > 0.5 ? 0.0 : 1.0);
  lit += rim * (uSkyCol * 0.55 + lm.rgb * uNight * 0.6);
  lit += vCol * vEst.x * vFx.y * (0.55 + uNight * 0.65) * flick;
  lit = mix(lit, vec3(dot(lit, vec3(0.3, 0.55, 0.15))) * vec3(0.75, 0.62, 1.0), vFx.y < 0.05 && uTerrain < 0.5 ? 0.45 : 0.0);
  lit += vec3(1.0, 0.95, 0.75) * vFx.z;
  if (vFx.w > 1.5) lit = vec3(1.0, 0.25, 0.3); else if (vFx.w > 0.5) lit = vec3(0.45, 1.0, 0.65) * (0.7 + 0.3 * toon);
  float g = texture(uGloam, uv).r;
  if (g > 0.05 && vW.y < uLevelY + 0.05) lit = mix(lit, lit * vec3(0.32, 0.2, 0.62) + vec3(0.025, 0.0, 0.07), smoothstep(0.1, 0.6, g));
  lit *= uGrade;
  lit = mix(lit, lit * vec3(1.12, 0.8, 0.82), uDanger);
  float fog = smoothstep(uFogNear, uFogFar, distance(uEye, vW));
  lit = mix(lit, uFogCol, fog);
  float sm = texture(uShroud, uv).r;
  if (sm > 0.01) { float c = texture(uDetail, vW.xz * 0.03 + uTime * 0.004).r; lit = mix(lit, uFogCol * (0.5 + c * 0.35), smoothstep(0.05, 0.85, sm)); }
  float edge = max(max(-uv.x, uv.x - 1.0), max(-uv.y, uv.y - 1.0));
  if (edge > 0.0) lit = mix(lit, uFogCol * 0.6, clamp(edge * 30.0, 0.0, 1.0));
  // gentle filmic shoulder and ordered dither against banding
  lit = lit / (1.0 + max(lit - 0.72, 0.0) * 0.75);
  float dith = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  outColor = vec4(lit + (dith - 0.5) / 255.0, 1.0);
}`;

export const DEPTH_FS = `
in float vLocalY; in vec4 vFx;
out vec4 o;
void main() { if (vFx.x < 0.999 && vLocalY > vFx.x * 3.0 + 0.12) discard; if (vFx.w > 0.5) discard; o = vec4(1.0); }`;

export const GLOAM_VS = `
layout(location=0) in vec3 aPos; // x, ground height, z
uniform mat4 uVP; uniform float uLevelY, uTime;
out vec3 vW; out float vDepth;
void main() {
  float y = uLevelY + sin(aPos.x * 0.7 + uTime * 1.3) * 0.045 + cos(aPos.z * 0.9 - uTime * 1.1) * 0.045;
  vW = vec3(aPos.x, y, aPos.z); vDepth = y - aPos.y;
  gl_Position = uVP * vec4(vW, 1.0);
}`;
export const GLOAM_FS = `
in vec3 vW; in float vDepth;
uniform sampler2D uGloam, uDetail, uLight, uShroud; uniform float uTime, uFogNear, uFogFar, uNight; uniform vec3 uFogCol, uEye;
out vec4 o;
void main() {
  vec2 uv = vW.xz / 100.0;
  float m = texture(uGloam, uv).r;
  float a = smoothstep(0.18, 0.62, m);
  if (a < 0.01) discard;
  float n1 = texture(uDetail, vW.xz * 0.06 + vec2(uTime * 0.018, uTime * 0.011)).r;
  float n2 = texture(uDetail, vW.zx * 0.11 - vec2(uTime * 0.025, -uTime * 0.013)).r;
  float swirl = smoothstep(0.42, 0.62, n1 * 0.6 + n2 * 0.55);
  vec3 col = mix(vec3(0.055, 0.025, 0.17), vec3(0.2, 0.09, 0.45), swirl);
  float edge = (1.0 - smoothstep(0.32, 0.78, m)) + (1.0 - smoothstep(0.02, 0.32, vDepth));
  edge = clamp(edge * (0.65 + n2 * 0.8), 0.0, 1.0);
  col = mix(col, vec3(0.62, 0.42, 1.0), edge * 0.85);
  // drowned stars drifting beneath the surface
  vec2 cell = floor(vW.xz * 1.6 + vec2(n1, n2) * 0.6);
  float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
  if (h > 0.965) { vec2 f = fract(vW.xz * 1.6 + vec2(n1, n2) * 0.6) - 0.5; col += vec3(0.8, 0.85, 1.0) * smoothstep(0.16, 0.0, length(f)) * (0.5 + 0.5 * sin(uTime * 2.0 + h * 90.0)); }
  col += texture(uLight, uv).rgb * 0.5;
  col = mix(col, uFogCol, smoothstep(uFogNear, uFogFar, distance(uEye, vW)));
  float sm = texture(uShroud, uv).r;
  col = mix(col, uFogCol * 0.6, sm * 0.8);
  o = vec4(col, a * clamp(0.62 + vDepth * 0.28 + edge * 0.3, 0.0, 0.94));
}`;

export const WATER_VS = `
layout(location=0) in vec3 aPos;
uniform mat4 uVP; uniform float uTime;
out vec3 vW;
void main() { vW = aPos + vec3(0.0, sin(aPos.x * 1.9 + uTime * 1.7) * 0.025 + cos(aPos.z * 2.3 + uTime * 1.3) * 0.02, 0.0); gl_Position = uVP * vec4(vW, 1.0); }`;
export const WATER_FS = `
in vec3 vW;
uniform sampler2D uDetail, uLight, uShroud, uGloam; uniform float uTime, uNight, uFogNear, uFogFar, uSnow; uniform vec3 uFogCol, uEye, uSkyCol, uSunCol, uSunDir;
out vec4 o;
void main() {
  vec2 uv = vW.xz / 100.0;
  float a = texture(uDetail, vW.xz * 0.13 + vec2(uTime * 0.03, 0.0)).r, b = texture(uDetail, vW.zx * 0.19 - vec2(0.0, uTime * 0.026)).r;
  vec3 col = mix(vec3(0.06, 0.27, 0.42), vec3(0.2, 0.55, 0.66), a) * (uSkyCol * 0.9 + uSunCol * 0.5);
  float spark = smoothstep(0.72, 0.8, (a + b) * 0.62);
  col += spark * (uSunCol * 0.7 + 0.1);
  col += texture(uLight, uv).rgb * (0.2 + uNight * 0.8) * (0.3 + b);
  col = mix(col, vec3(0.8, 0.9, 1.0), uSnow * smoothstep(0.45, 0.6, a) * 0.7);
  col = mix(col, uFogCol, smoothstep(uFogNear, uFogFar, distance(uEye, vW)));
  col = mix(col, uFogCol * 0.6, texture(uShroud, uv).r);
  o = vec4(col, 0.86);
}`;

export const PART_VS = `
layout(location=0) in vec2 aQ;
layout(location=1) in vec4 iPos; // xyz, size
layout(location=2) in vec4 iCol;
layout(location=3) in vec2 iKind; // shape, flat
uniform mat4 uVP; uniform vec3 uRight, uUp;
out vec2 vQ; out vec4 vCol; out float vShape;
void main() {
  vec3 w = iKind.y > 0.5 ? iPos.xyz + vec3(aQ.x, 0.0, aQ.y) * iPos.w : iPos.xyz + (uRight * aQ.x + uUp * aQ.y) * iPos.w;
  vQ = aQ; vCol = iCol; vShape = iKind.x;
  gl_Position = uVP * vec4(w, 1.0);
}`;
export const PART_FS = `
in vec2 vQ; in vec4 vCol; in float vShape;
out vec4 o;
void main() {
  float r = length(vQ), a = vCol.a;
  if (vShape < 0.5) a *= smoothstep(1.0, 0.05, r);                       // soft glow
  else if (vShape < 1.5) a *= step(abs(vQ.x) + abs(vQ.y), 0.9);          // spark
  else if (vShape < 2.5) a *= smoothstep(0.07, 0.0, abs(r - 0.9));       // ring
  else if (vShape < 3.5) a *= step(r, 0.95) * (0.75 + 0.25 * step(r, 0.6)); // puff
  else if (vShape < 4.5) a *= step(abs(vQ.x), 0.08) * (1.0 - abs(vQ.y)); // rain streak
  else a *= step(max(abs(vQ.x), abs(vQ.y)), 1.0) * (0.35 + 0.65 * step(0.84, max(abs(vQ.x), abs(vQ.y)))); // tile
  if (a < 0.004) discard;
  o = vec4(vCol.rgb * a, a);
}`;
