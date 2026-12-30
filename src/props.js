// What makes a box of a room look lived in: doors, skirting, pipes, sockets, curtains, plants.
// None of it is breakable or in your way; it's all merged into a few meshes per room.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTex, seeThrough } from './style.js?v=42';

const rand = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];

// lay a texture over a box at its true size (metres per repeat), with wood grain running along each board
export function worldUV(geo, dims, mat) {
  const M = mat.userData?.m; if (!M || !(mat.map || mat.normalMap)) return geo;
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv, [w, h, d] = dims, r = mat.map?.repeat || { x: 1, y: 1 }, per = p.count / 6, ou = Math.random(), ov = Math.random(), wood = mat.userData.grain === 'v';
  for (let i = 0; i < p.count; i++) { const s = Math.floor(i / per), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let [u, v, lu, lv] = s < 2 ? [z, y, d, h] : s < 4 ? [x, z, w, d] : [x, y, w, h]; if (wood && lu > lv) [u, v] = [v, u];
    uv.setXY(i, u / M / r.x + ou, v / M / r.y + ov); }
  return geo;
}
export function cylUV(geo, r, h, mat) { const M = mat.userData?.m; if (!M || !(mat.map || mat.normalMap)) return geo; const uv = geo.attributes.uv, rep = mat.map?.repeat || { x: 1, y: 1 }, k = Math.max(1, Math.round(r * 6.283 / M)); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k / rep.x, uv.getY(i) * h / M / rep.y); return geo; }
// a box with softly rounded edges, so they catch the light the way real furniture does
export const softBox = (w, h, d, r = 0.012) => { const m = Math.min(w, h, d); return m < 0.03 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, Math.min(r, m * 0.25)); };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
export function makeParts(scene) { // collects shapes, then draws one mesh per material
  const by = new Map(), P = { frame: null };
  P.add = (mat, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo; for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s)); if (P.frame) g.applyMatrix4(P.frame);
    if (!by.has(mat)) by.set(mat, []); by.get(mat).push(g); return P; };
  P.box = (mat, w, h, d, x, y, z, o = {}) => P.add(mat, worldUV(o.sharp ? new THREE.BoxGeometry(w, h, d) : softBox(w, h, d, o.r ?? 0.006), [w, h, d], mat), x, y, z, o.rx || 0, o.ry || 0, o.rz || 0);
  P.cyl = (mat, r, h, x, y, z, o = {}) => P.add(mat, cylUV(new THREE.CylinderGeometry(o.rt ?? r, r, h, o.seg || 14), r, h, mat), x, y, z, o.rx || 0, o.ry || 0, o.rz || 0);
  P.tube = (mat, pts, r, seg = 24) => P.add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(...q))), seg, r, 7));
  P.at = (x, y, z, ry, fn) => { const old = P.frame; P.frame = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); if (old) P.frame.premultiply(old); fn(P); P.frame = old; };
  P.done = statics => { for (const [mat, geos] of by) { const g = mergeGeometries(geos, false); if (!g) continue; const m = new THREE.Mesh(g, mat); m.castShadow = !mat.isMeshBasicMaterial; m.receiveShadow = true; m.userData.prop = true; scene.add(m); statics?.push(m); geos.forEach(q => q.dispose()); } by.clear(); };
  return P;
}

// soft shadows where things touch the floor, for fixed furniture
let blob = null;
export const blobTex = () => blob ||= canvasTex(64, 64, (g, w, h) => { const im = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = Math.abs(x / 31.5 - 1), v = Math.abs(y / 31.5 - 1), f = t => { const k = Math.min(1, Math.max(0, (1 - t) / 0.55)); return k * k * (3 - 2 * k); }; im.data[(y * w + x) * 4 + 3] = 255 * f(u) * f(v); } g.putImageData(im, 0, 0); });

// ---- things on walls. Local space: x along the wall, y up, z out into the room
const run = (L, fn) => { const n = Math.max(1, Math.round(L / 0.8)); for (let i = 0; i < n; i++) fn(-L / 2 + (i + 0.5) * L / n, L / n); }; // short lengths, so a hole knocked through the wall can take its piece out
export const WALL = {
  skirt: (P, L, mat, h = 0.11, t = 0.018) => run(L, (x, w) => P.box(mat, w, h, t, x, h / 2, t / 2, { sharp: true })),
  crown: (P, L, H, mat, h = 0.09, t = 0.05) => { P.box(mat, L, h, t, 0, H - h / 2, t / 2, { r: 0.01 }); P.box(mat, L, 0.03, t * 0.5, 0, H - h - 0.012, t * 0.25, { r: 0.004 }); },
  rail: (P, L, y, mat) => run(L, (x, w) => P.box(mat, w, 0.05, 0.024, x, y, 0.012, { sharp: true })),
  panels: (P, L, H, mat, step = 0.75) => { run(L, (x, w) => { P.box(mat, w, H, 0.014, x, H / 2, 0.007, { sharp: true }); P.box(mat, w, 0.06, 0.04, x, H, 0.02, { sharp: true }); P.box(mat, w, 0.1, 0.026, x, H - 0.09, 0.013, { sharp: true }); P.box(mat, w, 0.16, 0.028, x, 0.08, 0.014, { sharp: true }); }); const n = Math.max(1, Math.round(L / step)), w = L / n; for (let i = 0; i <= n; i++) P.box(mat, 0.07, H - 0.02, 0.024, -L / 2 + i * w, H / 2, 0.012, { r: 0.004 }); },
  socket: (P, x, y, M) => { P.box(M.white, 0.085, 0.085, 0.01, x, y, 0.005, { r: 0.003 }); for (const s of [-1, 1]) P.cyl(M.black, 0.005, 0.004, x + s * 0.014, y, 0.011, { rx: Math.PI / 2, seg: 8 }); },
  lightswitch: (P, x, M) => { P.box(M.white, 0.08, 0.12, 0.01, x, 1.2, 0.005, { r: 0.003 }); P.box(M.white, 0.03, 0.05, 0.012, x, 1.2, 0.012, { rx: 0.18, r: 0.003 }); },
  vent: (P, x, y, M, w = 0.6, h = 0.32) => { P.box(M.frame, w, h, 0.012, x, y, 0.006); P.box(M.black, w - 0.06, h - 0.06, 0.006, x, y, 0.012, { sharp: true }); for (let i = 0; i < 7; i++) P.box(M.frame, w - 0.06, 0.008, 0.03, x, y - h / 2 + 0.05 + i * (h - 0.1) / 6, 0.018, { rx: 0.6, sharp: true }); },
  door: (P, x, M, o = {}) => { const w = o.w || 0.95, h = o.h || 2.1, f = M.frame, s = M.door; // frame, slab with two raised panels (or a flat fire door), handle, hinges
    for (const k of [-1, 1]) P.box(f, 0.09, h + 0.08, 0.07, x + k * (w / 2 + 0.045), (h + 0.08) / 2, 0.035); P.box(f, w + 0.18, 0.09, 0.07, x, h + 0.045, 0.035);
    P.box(s, w, h, 0.045, x, h / 2, 0.03, { r: 0.004 });
    if (o.fire) { P.box(M.metal, w * 0.8, 0.055, 0.05, x, 1.02, 0.09, { r: 0.012 }); for (const k of [-1, 1]) P.box(M.metal, 0.05, 0.09, 0.07, x + k * w * 0.4, 1.02, 0.08); P.box(M.metal, w - 0.02, 0.22, 0.004, x, 0.14, 0.054, { sharp: true }); }
    else { for (const [y0, y1] of [[0.18, 0.92], [1.08, h - 0.16]]) { const ph = y1 - y0, cy = (y0 + y1) / 2; P.box(s, w - 0.3, ph, 0.016, x, cy, 0.054, { r: 0.007 }); P.box(s, w - 0.42, ph - 0.12, 0.014, x, cy, 0.066, { r: 0.006 }); }
      P.cyl(M.metal, 0.027, 0.012, x + w / 2 - 0.09, 1.02, 0.06, { rx: Math.PI / 2 }); P.cyl(M.metal, 0.01, 0.05, x + w / 2 - 0.09, 1.02, 0.085, { rx: Math.PI / 2 }); P.box(M.metal, 0.13, 0.02, 0.018, x + w / 2 - 0.145, 1.02, 0.108, { r: 0.007 }); }
    for (const y of [0.3, h - 0.3]) P.cyl(M.metal, 0.012, 0.1, x - w / 2 - 0.002, y, 0.058, { seg: 8 });
    if (o.exit) { P.box(M.black, 0.42, 0.2, 0.06, x, h + 0.3, 0.03); P.add(o.exit, new THREE.PlaneGeometry(0.38, 0.16), x, h + 0.3, 0.0615); } },
  extinguisher: (P, x, M) => { P.cyl(M.red, 0.075, 0.42, x, 0.95, 0.1); P.add(M.red, new THREE.SphereGeometry(0.075, 14, 8, 0, 6.3, 0, 1.57), x, 1.16, 0.1); P.cyl(M.metal, 0.02, 0.08, x, 1.25, 0.1); P.box(M.black, 0.1, 0.02, 0.03, x + 0.02, 1.3, 0.1); P.tube(M.black, [[x + 0.02, 1.26, 0.12], [x + 0.13, 1.2, 0.14], [x + 0.1, 0.95, 0.16], [x + 0.07, 0.85, 0.15]], 0.011, 14); P.box(M.metal, 0.03, 0.5, 0.02, x, 0.98, 0.01); },
  radiator: (P, x, M, w = 1) => { const n = Math.round(w / 0.075); for (let i = 0; i < n; i++) P.box(M.white, 0.06, 0.58, 0.09, x - w / 2 + (i + 0.5) * w / n, 0.45, 0.09, { r: 0.02 }); for (const y of [0.2, 0.7]) P.cyl(M.white, 0.022, w + 0.1, x, y, 0.09, { rz: Math.PI / 2 }); P.cyl(M.metal, 0.012, 0.2, x + w / 2 + 0.05, 0.1, 0.09); P.cyl(M.white, 0.026, 0.07, x + w / 2 + 0.07, 0.7, 0.09, { rz: Math.PI / 2 }); },
  curtains: (P, x, y0, y1, w, mat, rod) => { P.cyl(rod, 0.014, w + 0.5, x, y1 + 0.05, 0.1, { rz: Math.PI / 2 }); for (const s of [-1, 1]) { P.add(rod, new THREE.SphereGeometry(0.03, 10, 8), x + s * (w / 2 + 0.26), y1 + 0.05, 0.1);
      const cw = w * 0.3, g = new THREE.PlaneGeometry(cw, y1 - y0, 40, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / cw, v = (p.getY(i) + (y1 - y0) / 2) / (y1 - y0), gather = 1 - 0.14 * Math.sin(v * 3.1); p.setX(i, p.getX(i) * gather); p.setZ(i, Math.sin(u * 44 + s) * (0.022 + 0.018 * (1 - v)) + Math.sin(u * 17) * 0.012); } g.computeVertexNormals(); P.add(mat, g, x + s * (w / 2 + 0.02), (y0 + y1) / 2, 0.1); } },
  conduit: (P, x, y0, y1, M, r = 0.013) => { P.cyl(M.metal, r, y1 - y0, x, (y0 + y1) / 2, 0.03, { seg: 8 }); P.box(M.metal, 0.09, 0.13, 0.05, x, y0, 0.03); for (let y = y0 + 0.4; y < y1; y += 0.8) P.box(M.metal, 0.05, 0.02, 0.045, x, y, 0.022, { sharp: true }); },
};

// ---- overhead
export const CEIL = {
  joists: (P, x1, x2, z1, z2, H, mat, step = 1.2, w = 0.09, h = 0.2) => { for (let z = z1 + step / 2; z < z2; z += step) P.box(mat, x2 - x1, h, w, (x1 + x2) / 2, H - h / 2, z, { r: 0.006 }); },
  duct: (P, x, z1, z2, H, mat, r = 0.2) => { P.cyl(mat, r, z2 - z1, x, H - r - 0.12, (z1 + z2) / 2, { rx: Math.PI / 2, seg: 22 }); for (let z = z1 + 0.6; z < z2; z += 1.2) { P.add(mat, new THREE.TorusGeometry(r + 0.004, 0.012, 6, 24), x, H - r - 0.12, z); P.box(mat, 0.02, 0.14, 0.02, x, H - 0.06, z, { sharp: true }); } },
  pipe: (P, x, z1, z2, y, mat, r = 0.03) => { P.cyl(mat, r, z2 - z1, x, y, (z1 + z2) / 2, { rx: Math.PI / 2 }); for (let z = z1 + 0.7; z < z2; z += 1.6) P.cyl(mat, r + 0.012, 0.05, x, y, z, { rx: Math.PI / 2 }); },
};

export function rug(w, d, base, trim, accent) { return canvasTex(256, 384, (g, W, H) => { g.fillStyle = trim; g.fillRect(0, 0, W, H); g.fillStyle = base; g.fillRect(16, 16, W - 32, H - 32); g.strokeStyle = accent; g.lineWidth = 3; g.strokeRect(26, 26, W - 52, H - 52); g.strokeRect(34, 34, W - 68, H - 68);
  for (let y = 60; y < H - 50; y += 38) for (let x = 60; x < W - 50; x += 34) { g.fillStyle = (x + y) % 3 ? accent : trim; g.beginPath(); g.moveTo(x, y - 11); g.lineTo(x + 9, y); g.lineTo(x, y + 11); g.lineTo(x - 9, y); g.fill(); }
  g.fillStyle = trim; g.beginPath(); g.ellipse(W / 2, H / 2, 58, 84, 0, 0, 7); g.fill(); g.strokeStyle = accent; g.lineWidth = 5; g.stroke(); g.fillStyle = base; g.beginPath(); g.ellipse(W / 2, H / 2, 34, 52, 0, 0, 7); g.fill();
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,240,220'},${Math.random() * 0.12})`; g.fillRect(Math.random() * W, Math.random() * H, 1, 2); } }); }

// ---- plants: sprays of leaf cards, cut out by their own picture
let leaf = null;
const leafTex = () => leaf ||= canvasTex(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); for (let i = 0; i < 46; i++) { const a = rand(0, 6.28), r = Math.sqrt(Math.random()) * 50, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, l = rand(9, 17), k = rand(0.55, 1); g.save(); g.translate(x, y); g.rotate(rand(0, 6.28)); g.fillStyle = `rgb(${200 * k | 0},${230 * k | 0},${150 * k | 0})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.62, l, 0); g.quadraticCurveTo(0, l * 0.62, -l, 0); g.fill(); g.strokeStyle = 'rgba(60,80,30,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); } });
export function foliage(scene, S, clumps) { // clumps: [x, y, z, radius, squash]
  const mat = S.realistic ? seeThrough(new THREE.MeshStandardMaterial({ map: leafTex(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.75, vertexColors: true, envMapIntensity: S.envI }), 'leaf') : new THREE.MeshToonMaterial({ map: leafTex(), alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true });
  const geos = [], o = new THREE.Object3D(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 0, 1), c = new THREE.Color();
  for (const [x, y, z, r, sq = 0.85, hue = 0.26] of clumps) { const k = Math.min(70, Math.round(26 * r + 16));
    for (let i = 0; i < k; i++) { n.set(rand(-1, 1), rand(-0.5, 1), rand(-1, 1)).normalize(); const s = r * rand(0.55, 0.9), g = new THREE.PlaneGeometry(s, s).toNonIndexed(), q = r * rand(0.55, 0.95); o.position.set(x + n.x * q, y + n.y * q * sq, z + n.z * q); o.quaternion.setFromUnitVectors(up, n); o.rotateZ(rand(0, 6.28)); o.rotateX(rand(-0.6, 0.6)); o.updateMatrix(); g.applyMatrix4(o.matrix);
      const N = g.attributes.normal, col = new Float32Array(N.count * 3); c.setHSL(hue + rand(-0.03, 0.02), rand(0.38, 0.55), 0.17 + 0.13 * (n.y * 0.5 + 0.5) + rand(-0.02, 0.03)); for (let j = 0; j < N.count; j++) { N.setXYZ(j, n.x, n.y * 0.8 + 0.3, n.z); col.set([c.r * 1.6, c.g * 1.6, c.b * 1.6], j * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); geos.push(g); } }
  const m = new THREE.Mesh(mergeGeometries(geos), mat); m.castShadow = true; m.receiveShadow = true; scene.add(m); geos.forEach(g => g.dispose()); return m;
}
// a natural boulder: a ball pushed in and out
export function rock(r, seed = Math.random() * 99, flat = 0.75) { const g = new THREE.IcosahedronGeometry(r, 4), p = g.attributes.position, uv = g.attributes.uv, v = new THREE.Vector3(); const planes = []; for (let i = 0; i < 9; i++) planes.push([new THREE.Vector3(Math.sin(seed + i * 2.4), Math.cos(seed * 1.7 + i * 1.9) * 0.8, Math.sin(seed * 0.6 + i * 3.7)).normalize(), rand(0.72, 0.95)]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).divideScalar(r); for (const [n, d] of planes) { const e = v.dot(n) - d; if (e > 0) v.addScaledVector(n, -e * 0.85); } const w = Math.sin(v.x * 7 + seed) * Math.sin(v.y * 8 + seed * 2) * Math.sin(v.z * 7.5) * 0.05 + Math.sin(v.x * 19 + v.y * 23 + seed) * 0.012; v.multiplyScalar((1 + w) * r); p.setXYZ(i, v.x, v.y * flat, v.z); uv.setXY(i, v.x * 0.9 + v.y * 0.4, v.z * 0.9 + v.y * 0.5); } g.deleteAttribute('normal'); const w = mergeVertices(g, 1e-3 * r); w.computeVertexNormals(); return w; } // shared corners, so it isn't faceted
export function palm(P, S, x, z, h, lean = 0.6) { const bark = S.mat('wood', 0x8a6a4a), pts = [], top = [x + lean, h, z + lean * 0.4]; for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push([x + lean * t * t, h * t, z + lean * 0.4 * t * t]); } P.tube(bark, pts, 0.13, 20); for (let i = 1; i < 14; i++) { const t = i / 14; P.cyl(bark, 0.14, 0.03, x + lean * t * t, h * t, z + lean * 0.4 * t * t, { rt: 0.165, seg: 10 }); }
  const green = S.mat('plastic', 0x4a7a34); green.side = THREE.DoubleSide; seeThrough(green, 'leaf'); for (let i = 0; i < 11; i++) { const a = i / 11 * 6.28 + rand(-0.2, 0.2), L = rand(1.7, 2.3), droop = rand(0.7, 1.2), g = new THREE.PlaneGeometry(L, 0.55, 14, 6), p = g.attributes.position; for (let j = 0; j < p.count; j++) { const t = p.getX(j) / L + 0.5, s = p.getY(j) / 0.275, w = Math.sin(Math.min(1, t * 1.15 + 0.06) * Math.PI) ** 0.6, saw = 1 - 0.35 * Math.abs(Math.sin(t * 40)) * Math.abs(s); p.setXYZ(j, t * L, Math.sin(t * 1.9) * 0.45 - t * t * droop - Math.abs(s) * 0.12, s * 0.275 * w * saw); } g.computeVertexNormals(); P.add(green, g, ...top, 0, a, 0); } }

// Fit out a finished room. Everything goes where the wall is really free: not behind shelves, pictures, windows or fixtures.
const THEMES = { // skirting, crown, extras on the walls, what runs across the ceiling
  industrial: { wall: ['fire', 'extinguisher', 'conduit', 'conduit', 'vent', 'socket'], ceil: ['duct', 'pipes'] },
  ruin: { wall: ['conduit', 'conduit', 'vent'], ceil: ['pipes'] },
  victorian: { panel: [1.05, 0x3a2418], crown: 0x3a2418, wall: ['door'], door: 0x4a2c1c },
  office: { skirt: 0x5a6068, wall: ['door', 'extinguisher', 'socket', 'socket', 'switch', 'vent', 'radiator'], door: 0x9a6a42 },
  kitchen: { skirt: 0xd8d8d4, wall: ['fire', 'extinguisher', 'socket', 'socket', 'switch', 'vent'] },
  home: { skirt: 0xf2f0ea, crown: 0xf2f0ea, wall: ['door', 'door', 'radiator', 'socket', 'socket', 'switch'], door: 0xeeece6 },
  museum: { skirt: 0xece6da, tall: 0.22, crown: 0xece6da, big: 0.2, rail: 1.0, wall: ['double', 'vent', 'switch'], door: 0x5a3622 },
  store: { skirt: 0x5a6068, wall: ['fire', 'extinguisher', 'extinguisher', 'socket', 'vent', 'vent'], ceil: ['duct', 'duct2', 'pipes'] },
  works: { wall: ['fire', 'extinguisher', 'conduit', 'conduit', 'conduit', 'vent', 'vent'], ceil: ['duct', 'pipes', 'girders'] },
  station: { wall: ['conduit', 'conduit', 'conduit', 'vent', 'vent', 'extinguisher'], ceil: ['pipes'] },
  lounge: { skirt: 0x1c1a22, rail: 0.95, crown: 0x1c1a22, wall: ['fire', 'extinguisher', 'socket', 'vent'] },
  studio: { skirt: 0xe0d8c8, wall: ['door', 'radiator', 'socket', 'socket', 'switch'], ceil: ['joists'], door: 0x7a94a0 },
};
export function dress(K, S, scene, theme) {
  const T = THEMES[theme]; if (!T) return; const { w, d, h: H, oz } = K.shell, P = makeParts(scene), O = makeParts(scene);
  const M = { white: S.mat('plastic', 0xe8e6e0), black: S.mat('plastic', 0x141416), metal: S.mat('metal', 0xa8acb0), red: S.mat('paint', 0xb01a20), frame: S.mat('paint', T.skirt || T.crown || 0x6a7078), door: S.mat(theme === 'victorian' || theme === 'museum' || theme === 'office' ? 'wood' : 'paint', T.door || 0x4a5a64) };
  const walls = K.walls.map(([x, z, ry, L]) => { const c = Math.cos(ry), s = Math.sin(ry), loc = (px, pz) => [(px - x) * c - (pz - z) * s, (px - x) * s + (pz - z) * c], busy = []; // where along the wall (and at what height) something already is
    for (const [a, b, e, f] of K.obstacles) { const p = loc(a, e), q = loc(b, f); if (Math.min(p[1], q[1]) < 0.75) busy.push([Math.min(p[0], q[0]), Math.max(p[0], q[0]), 0, 9]); }
    for (const [px, pz, pw, py, ph] of K.hung) { const p = loc(px, pz); if (Math.abs(p[1]) < 0.4) busy.push([p[0] - pw / 2, p[0] + pw / 2, py - ph / 2, py + ph / 2]); }
    return { x, z, ry, L, busy }; });
  const put = (W, y0, y1, fn, solid = false) => { for (let n = 0; n < 60; n++) { const q = pick(walls), t = rand(-q.L / 2 + W / 2 + 0.25, q.L / 2 - W / 2 - 0.25); if (q.busy.some(([a, b, c, e]) => t + W / 2 + 0.08 > a && t - W / 2 - 0.08 < b && y1 > c && y0 < e)) continue;
    q.busy.push([t - W / 2, t + W / 2, y0, y1]); P.at(q.x, 0, q.z, q.ry, () => fn(t)); if (solid) { const c = Math.cos(q.ry), s = Math.sin(q.ry), cx = q.x + t * c, cz = q.z - t * s, hw = Math.abs(c) * W / 2 + 0.12, hd = Math.abs(s) * W / 2 + 0.12; K.obstacles.push([cx - hw, cx + hw, cz - hd, cz + hd]); } return; } };
  const exit = () => new THREE.MeshBasicMaterial({ map: canvasTex(256, 108, (g, a, b) => { g.fillStyle = '#0a7a3c'; g.fillRect(0, 0, a, b); g.fillStyle = '#eafff2'; g.font = 'bold 72px Rubik, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('EXIT', a / 2, b / 2 + 4); }) });
  for (const k of T.wall) ({
    fire: () => put(1.2, 0, 2.5, x => WALL.door(P, x, M, { fire: true, exit: exit() }), true), door: () => put(1.2, 0, 2.3, x => WALL.door(P, x, M), true), double: () => put(2.2, 0, 2.7, x => { for (const s of [-1, 1]) WALL.door(P, x + s * 0.52, M, { w: 0.96, h: 2.4 }); }, true),
    extinguisher: () => put(0.35, 0.5, 1.5, x => WALL.extinguisher(P, x, M), true), conduit: () => put(0.2, 0.2, H, x => WALL.conduit(P, x, rand(0.4, 1.2), H, M)), vent: () => put(0.7, H - 0.75, H - 0.25, x => WALL.vent(P, x, H - 0.5, M)),
    socket: () => put(0.15, 0.2, 0.4, x => WALL.socket(P, x, 0.3, M)), switch: () => put(0.15, 1, 1.4, x => WALL.lightswitch(P, x, M)), radiator: () => put(1.3, 0, 0.9, x => WALL.radiator(P, x, M), true) })[k]();
  for (const q of walls) P.at(q.x, 0, q.z, q.ry, () => {
    if (T.skirt) WALL.skirt(P, q.L, M.frame, T.tall); if (T.rail) WALL.rail(P, q.L, T.rail, M.frame); if (T.panel) WALL.panels(P, q.L, T.panel[0], S.mat('wood', T.panel[1])); });
  if (T.crown) for (const q of walls) O.at(q.x, 0, q.z, q.ry, () => WALL.crown(O, q.L, H, M.frame, T.big, T.big ? 0.14 : undefined));
  const z1 = oz - d / 2, z2 = oz + d / 2, tin = S.surface('brushed', 1, 1);
  for (const k of T.ceil || []) ({ duct: () => CEIL.duct(O, -w * 0.31, z1, z2, H, tin), duct2: () => CEIL.duct(O, w * 0.31, z1, z2, H, tin), pipes: () => { CEIL.pipe(O, w * 0.4, z1, z2, H - 0.14, M.red, 0.03); CEIL.pipe(O, w * 0.4 + 0.12, z1, z2, H - 0.14, M.metal, 0.022); },
    girders: () => CEIL.joists(O, -w / 2, w / 2, z1, z2, H, S.mat('paint', 0x4a5258), 2.6, 0.16, 0.3), joists: () => CEIL.joists(O, -w / 2, w / 2, z1, z2, H, S.mat('wood', 0x6a4a30)) })[k]();
  P.done(K.statics); O.done();
}
