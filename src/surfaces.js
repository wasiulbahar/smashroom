// Surfaces and skies made in code, for the realistic look: each one is worked out from a height field,
// so its colour, bumps and shine agree with each other. All of them tile.
import * as THREE from 'three';

const N = 512, R = new Float32Array(65536); for (let i = 0; i < R.length; i++) R[i] = Math.random();
const sm = t => t * t * (3 - 2 * t), clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, step = (a, b, x) => sm(clamp((x - a) / (b - a)));
function noise(x, y, p, q = p, s = 0) { // value noise that repeats every p cells across and q down
  const xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi), w = (a, m) => ((a % m) + m) % m;
  const x0 = w(xi, p), x1 = w(xi + 1, p), y0 = w(yi, q), y1 = w(yi + 1, q), at = (a, b) => R[(a + b * 257 + s * 7919) & 65535];
  const a = at(x0, y0), b = at(x1, y0), c = at(x0, y1), d = at(x1, y1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(u, v, f, o = 4, s = 0) { let t = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { t += a * noise(u * f, v * f, f, f, s + i); n += a; a *= 0.5; f *= 2; } return t / n; }
const cell = (a, b, s = 0) => R[(a * 131 + b * 977 + s * 53) & 65535];

// each returns [height 0..1, r, g, b (0..255), roughness 0..1]; bump = how deep the relief is
const GEN = {
  paint: { bump: 1.1, f: (u, v) => { const m = fbm(u, v, 3, 3), p = noise(u * 128, v * 128, 128) * 0.6 + noise(u * 256, v * 256, 256) * 0.4, c = 232 + m * 14 + p * 3; return [p * 0.7 + m * 0.3, c, c, c - 1, 0.72 + m * 0.12]; } }, // rolled wall paint
  marble: { bump: 0.15, f: (u, v) => { const w = fbm(u, v, 3, 4, 3), a = Math.abs(fbm(u + w * 0.35, v + w * 0.25, 3, 5, 9) - 0.5) * 2, b = Math.abs(fbm(u - w * 0.2, v + w * 0.3, 6, 4, 17) - 0.5) * 2, vein = Math.pow(1 - a, 9) * 0.8 + Math.pow(1 - b, 14) * 0.35, c = 236 - vein * 95 - w * 14; return [0.5, c, c - 1, c - 3 + vein * 6, 0.16 + vein * 0.1]; } },
  subway: { bump: 5, f: (u, v) => { const r = Math.floor(v * 16), x = u * 8 + (r % 2) * 0.5, c = Math.floor(x) % 8, fx = x - Math.floor(x), fy = v * 16 - r, e = Math.min(fx * 2, (1 - fx) * 2, fy, 1 - fy), k = step(0.015, 0.06, e), t = 226 + cell(c, r) * 14, g = 172 + noise(u * 128, v * 128, 128) * 26; return [k * 0.9 + cell(c, r, 3) * 0.06, g + (t - g) * k, g + (t - g) * k, g + (t + 1 - g) * k, 0.88 - 0.76 * k]; } },
  porcelain: { bump: 1.6, f: (u, v) => { const x = u * 2, y = v * 2, fx = x % 1, fy = y % 1, e = Math.min(fx, 1 - fx, fy, 1 - fy), k = step(0.003, 0.009, e), sp = noise(u * 256, v * 256, 256), m = fbm(u, v, 4, 4), t = 206 + m * 22 - (sp > 0.86 ? 34 : 0) + (cell(x | 0, y | 0) - 0.5) * 8; return [k, 120 + (t - 120) * k, 118 + (t - 119) * k, 114 + (t - 118) * k, 0.8 - 0.52 * k + m * 0.12]; } },
  brushed: { bump: 0.5, f: (u, v) => { const s = noise(u * 5, v * 256, 5, 256) * 0.6 + noise(u * 14, v * 256, 14, 256, 5) * 0.4, m = fbm(u, v, 3, 3), c = 186 + s * 26 + m * 10; return [s, c, c + 1, c + 3, 0.27 + s * 0.12 + m * 0.12]; } },
  corrug: { bump: 9, f: (u, v) => { const h = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 14), n = fbm(u, v, 4, 5) * 0.75 + noise(u * 28, v * 5, 28, 5) * 0.25, k = step(0.55, 0.7, n + (1 - h) * 0.05), g = 150 + fbm(u, v, 8, 3, 4) * 40, d = noise(u * 128, v * 128, 128) * 30; return [h * 0.96 + d * 0.0006, g + (112 + d - g) * k, g + (66 + d * 0.6 - g) * k, g + 4 + (40 + d * 0.3 - g) * k, 0.42 + k * 0.5]; } },
  hull: { bump: 3.5, f: (u, v) => { const X = u * 2, Y = v * 2, cx = X | 0, cy = Y | 0, sp = cell(cx, cy, 2) > 0.5; let fx = X % 1, fy = Y % 1; if (sp) fy = (fy * 2) % 1; else fx = (fx * 2) % 1; const ax = sp ? 1 : 0.5, ay = sp ? 0.5 : 1, e = Math.min(Math.min(fx, 1 - fx) * ax, Math.min(fy, 1 - fy) * ay), k = step(0.002, 0.009, e), id = cell(cx * 3 + ((sp ? (Y % 1) * 2 : (X % 1) * 2) | 0), cy, 6);
    const rx = Math.min(fx, 1 - fx) * ax - 0.05, ry = Math.min(fy, 1 - fy) * ay - 0.05, riv = step(0.012, 0.007, Math.hypot(rx, ry)), sc = noise(u * 9, v * 220, 9, 220) > 0.9 ? 10 : 0, c = 188 + id * 26 + fbm(u, v, 5, 4) * 16 - sc; return [k * 0.8 + riv * 0.2, 86 + (c - 86) * k, 90 + (c - 88) * k, 96 + (c - 90) * k, 0.62 - 0.2 * k]; } },
  sand: { bump: 3.2, f: (u, v) => { const g = noise(u * 256, v * 256, 256), w = fbm(u, v, 3, 3), r = 0.5 + 0.5 * Math.sin((v * 11 + w * 1.6 + fbm(u, v, 6, 2, 5) * 0.5) * Math.PI * 2), c = g * 26 + r * 12 + w * 14; return [r * 0.55 + g * 0.35, 186 + c, 160 + c, 118 + c * 0.9, 0.96]; } },
  raked: { bump: 7, f: (u, v) => { const g = noise(u * 256, v * 256, 256), r = Math.pow(0.5 + 0.5 * Math.sin((v * 14 + (fbm(u, v, 2, 2) - 0.5) * 0.12) * Math.PI * 2), 0.7), c = g * 30 + r * 16; return [r * 0.8 + g * 0.2, 178 + c, 170 + c, 152 + c, 0.97]; } },
  grass: { bump: 6, f: (u, v) => { const a = noise(u * 180, v * 60, 180, 60), b = noise(u * 70, v * 200, 70, 200, 7), h = Math.max(a, b), m = fbm(u, v, 4, 4), k = h * 0.7 + 0.3; return [h, (58 + m * 52) * k, (84 + m * 44) * k, (26 + m * 20) * k, 0.95]; } },
  weave: { bump: 2.6, f: (u, v) => { const a = Math.sin(u * Math.PI * 2 * 32), b = Math.sin(v * Math.PI * 2 * 32), h = 0.5 + 0.5 * (Math.sign(a * b) > 0 ? Math.abs(b) : Math.abs(a)), n = noise(u * 128, v * 128, 128), c = 196 + h * 34 + n * 24; return [h * 0.8 + n * 0.2, c, c, c, 0.95]; } },
  water: { bump: 3, f: (u, v) => { const w = fbm(u, v, 5, 4), x = fbm(u + w * 0.1, v, 9, 3, 11); return [w * 0.6 + x * 0.4, 255, 255, 255, 0.06]; } },
  plank: { bump: 2, f: (u, v) => { const c = (u * 8) | 0, fu = (u * 8) % 1, y = v + cell(c, 1), r = Math.floor(y * 2) % 2, fy = (y * 2) % 1, e = Math.min(fu, 1 - fu, fy * 6, (1 - fy) * 6), k = step(0.008, 0.03, e), id = cell(c, r, 4), g = noise(u * 160, v * 5 + id * 5, 160, 5) * 0.6 + noise(u * 50, v * 2, 50, 2, c) * 0.4, t = 0.76 + id * 0.24 + (g - 0.5) * 0.3; return [k * 0.8 + g * 0.1, 40 + (196 * t - 40) * k, 24 + (146 * t - 24) * k, 12 + (96 * t - 12) * k, 0.34 + g * 0.14 + (1 - k) * 0.4]; } }, // varnished floorboards, running along v
};
const made = new Map();
export function generate(id) { // { diff, nor, rough } canvases textures, worked out once
  if (made.has(id)) return made.get(id);
  const { f, bump } = GEN[id], H = new Float32Array(N * N), out = {}, img = {};
  for (const k of ['diff', 'nor', 'rough']) img[k] = new ImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, [h, r, g, b, ro] = f(x / N, y / N), j = i * 4; H[i] = h;
    img.diff.data[j] = r; img.diff.data[j + 1] = g; img.diff.data[j + 2] = b; img.diff.data[j + 3] = 255; const q = clamp(ro) * 255; img.rough.data[j] = 255; img.rough.data[j + 1] = q; img.rough.data[j + 2] = 255; img.rough.data[j + 3] = 255; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const at = (a, b) => H[((b + N) % N) * N + ((a + N) % N)], dx = (at(x - 1, y) - at(x + 1, y)) * bump, dy = (at(x, y + 1) - at(x, y - 1)) * bump, l = Math.hypot(dx, dy, 1), j = (y * N + x) * 4, d = img.nor.data;
    d[j] = (dx / l * 0.5 + 0.5) * 255; d[j + 1] = (dy / l * 0.5 + 0.5) * 255; d[j + 2] = (1 / l * 0.5 + 0.5) * 255; d[j + 3] = 255; }
  for (const k of ['diff', 'nor', 'rough']) { const c = document.createElement('canvas'); c.width = c.height = N; c.getContext('2d').putImageData(img[k], 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (k === 'diff') t.colorSpace = THREE.SRGBColorSpace; out[k] = t; }
  made.set(id, out); return out;
}

// a sky that wraps all the way round, so it stays put when you look about: gradient, clouds lit from the sun's side, the sun itself
export function sky({ top, mid, low, ground = low, sun = null, sunColor = [255, 240, 210], clouds = 0.5, cloud = [255, 255, 255], shade = [150, 160, 175], stars = 0 }) {
  const W = 1024, H = 512, d = new Uint16Array(W * H * 4), one = THREE.DataUtils.toHalfFloat(1), mix = (a, b, t) => a + (b - a) * t;
  const s = sun && new THREE.Vector3(...sun).normalize(), v = new THREE.Vector3();
  for (let y = 0; y < H; y++) { const phi = (0.5 - (y + 0.5) / H) * Math.PI, sy = Math.sin(phi), cy = Math.cos(phi);
    for (let x = 0; x < W; x++) { const th = (x / W - 0.5) * Math.PI * 2, j = ((H - 1 - y) * W + x) * 4; v.set(Math.cos(th) * cy, sy, Math.sin(th) * cy); let col, hot = 0;
      if (sy < 0) col = [0, 1, 2].map(i => mix(low[i], ground[i], clamp(-sy * 8)));
      else { const t = Math.pow(sy, 0.6); col = [0, 1, 2].map(i => t < 0.45 ? mix(low[i], mid[i], sm(t / 0.45)) : mix(mid[i], top[i], sm((t - 0.45) / 0.55)));
        const near = s ? Math.max(0, v.dot(s)) : 0;
        if (s) { const glow = Math.pow(near, 6) * 0.25 + Math.pow(near, 60) * 0.5 + Math.pow(near, 1200) * 2; for (let i = 0; i < 3; i++) col[i] = mix(col[i], sunColor[i], Math.min(1, glow)); hot = Math.pow(near, 60) * 0.6 + Math.pow(near, 3000) * 40; }
        if (stars && cloudless(x, y) > 1 - stars * 0.004) { const b = 120 + R[(x * 31 + y) & 65535] * 135; col = [b, b, b]; }
        if (clouds && sy > 0.015) { const px = v.x / (sy + 0.12), pz = v.z / (sy + 0.12), n = cloudN(px, pz), k = step(1 - clouds * 0.62, 1.02 - clouds * 0.42, n) * step(0.015, 0.14, sy), dens = step(0.5, 0.86, n), lit = 1 - dens * 0.6 + Math.pow(near, 4) * 0.35;
          for (let i = 0; i < 3; i++) col[i] = mix(col[i], mix(shade[i], cloud[i], clamp(lit)), k * 0.92); hot *= 1 - k * dens * 0.9; } }
      for (let i = 0; i < 3; i++) d[j + i] = THREE.DataUtils.toHalfFloat(Math.pow(Math.max(0, col[i]) / 255, 2.2) * (1 + hot)); d[j + 3] = one; } } // real brightness, not 0 to 255: the sun is some 40 times brighter than the sky
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.userData.redraw = true; /* made for this room: freed with it */ t.needsUpdate = true; return t;
}
const cloudless = (x, y) => R[(x * 97 + y * 1031) & 65535];
function cloudN(x, z) { let t = 0, a = 0.55, f = 0.55, n = 0; for (let i = 0; i < 5; i++) { t += a * noise(x * f + i * 13.7, z * f * 1.25 + i * 7.1, 256, 256, i + 20); n += a; a *= 0.52; f *= 2.1; } return t / n; }
