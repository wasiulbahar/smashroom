// Breakable things: definitions, spawning, shattering.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { canvasTex, grounded } from './style.js?v=41';
import { itemModel, fitInto } from './models.js?v=41';
import { softBox } from './props.js?v=41';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
let fine = false; // close-up detail: softened edges, seams and rough breaks (Realistic, Medium and up)
const V = (x, y, z) => new CANNON.Vec3(x, y, z);
const cylS = (rt, rb, h, n = 10) => new CANNON.Cylinder(rt, rb, h, n);
const boxS = (x, y, z) => new CANNON.Box(V(x, y, z));
const lathe = (pts, seg = 18) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const cyl = (rt, rb, h, s = 18) => new THREE.CylinderGeometry(rt, rb, h, s);
const bx = (w, h, d) => fine ? softBox(w, h, d, 0.008) : new THREE.BoxGeometry(w, h, d);
function m(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; }
// many parts into one mesh per material, so a detailed thing still draws fast
function mergeMesh(root) { const by = new Map(), out = new THREE.Group(); root.updateMatrixWorld(true);
  root.traverse(o => { if (!o.isMesh) return; const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld); for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a); by.has(o.material) ? by.get(o.material).push(g) : by.set(o.material, [g]); });
  for (const [mat, gs] of by) out.add(new THREE.Mesh(mergeGeometries(gs, false), mat)); return out; }
function grp(...parts) { const g = new THREE.Group(); parts.forEach(p => g.add(p)); return g; }
// a vessel with real wall thickness: the outer profile from the foot centre up to the rim, then back down the inside
function vessel(outer, t, base = t, seg = 36) {
  const y0 = outer[0][1], rim = outer[outer.length - 1], pts = outer.map(q => [q[0], q[1]]);
  pts.push([Math.max(0.001, rim[0] - t * 0.5), rim[1] + t * 0.4]);
  for (let i = outer.length - 1; i >= 1; i--) { const [r, y] = outer[i]; if (y > y0 + base + 0.002) pts.push([Math.max(0.001, r - t), y]); }
  pts.push([Math.max(0.001, outer[1][0] - t * 1.5), y0 + base], [0, y0 + base]);
  return lathe(pts, seg);
}
function rrect(w, h, r) { // rounded rectangle centred on the origin
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}
// a slab with softened edges: w x h facing +z, d deep (or lying flat when flat = true: w x d footprint, h thick)
function slab(w, h, d, r, bevel = 0.003, flat = false) {
  const g = new THREE.ExtrudeGeometry(rrect(w, flat ? d : h, r), { depth: Math.max(0.0005, (flat ? h : d) - bevel * 2), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -((flat ? h : d) - bevel * 2) / 2); if (flat) g.rotateX(-Math.PI / 2); return g;
}
const PLATE = [[0, -0.0175], [0.058, -0.0175], [0.064, -0.012], [0.11, -0.007], [0.15, 0.005], [0.17, 0.0165], [0.168, 0.0185], [0.147, 0.0095], [0.108, 0.0005], [0.06, -0.004], [0, -0.004]];

// ---- generated pictures
const TX = {};
const lazy = (k, fn) => () => TX[k] || (TX[k] = fn());
const screenTex = lazy('screen', () => canvasTex(256, 160, (g, w, h) => { g.fillStyle = '#2e6bff'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 70px sans-serif'; g.fillText(':(', 24, 80); g.font = '16px sans-serif'; g.fillText('Your PC ran into a problem.', 24, 124); }));
const staticTex = lazy('static', () => canvasTex(128, 80, (g, w, h) => { for (let i = 0; i < w * h / 4; i++) { const v = Math.random() * 255 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect((i % (w / 2)) * 2, ((i / (w / 2)) | 0) * 2, 2, 2); } }));
const keysTex = lazy('keys', () => canvasTex(256, 88, (g, w, h) => { g.fillStyle = '#2b2b3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#d9d6e6'; for (let r = 0; r < 4; r++) for (let c = 0; c < 14; c++) g.fillRect(6 + c * 17.6, 6 + r * 20, 14, 16); }));
const spreadsheetTex = lazy('sheet', () => canvasTex(256, 160, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d7a46'; g.fillRect(0, 0, w, 18); g.strokeStyle = '#ccd'; for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 18); g.lineTo(x, h); g.stroke(); } for (let y = 18; y < h; y += 12) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.fillStyle = '#333'; g.font = '9px sans-serif'; for (let y = 28; y < h; y += 12) for (let x = 4; x < w; x += 32) if (Math.random() < .6) g.fillText((Math.random() * 999 | 0) + '', x, y); }));
const clockTex = lazy('clock', () => canvasTex(256, 256, (g, w) => { g.fillStyle = '#f4efe2'; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill(); g.fillStyle = '#222'; g.font = 'bold 26px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI * 2; g.fillText(i, 128 + Math.sin(a) * 95, 128 - Math.cos(a) * 95); }
  g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + 50, 128 - 30); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 - 20, 128 - 85); g.stroke(); }));
const paintingTex = lazy('painting', () => canvasTex(200, 160, (g, w, h) => { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#7fb2e6'); s.addColorStop(0.6, '#f1d29a'); g.fillStyle = s; g.fillRect(0, 0, w, h);
  g.fillStyle = '#3f6b3a'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.65); g.quadraticCurveTo(w * 0.4, h * 0.4, w, h * 0.7); g.lineTo(w, h); g.fill(); g.fillStyle = '#fff4c8'; g.beginPath(); g.arc(w * 0.75, h * 0.25, 14, 0, 7); g.fill(); }));
const targetTex = lazy('target', () => canvasTex(256, 256, (g) => { for (let i = 5; i > 0; i--) { g.fillStyle = i % 2 ? '#e8202c' : '#f4efe2'; g.beginPath(); g.arc(128, 128, i * 25, 0, 7); g.fill(); } }));
const hazardTex = lazy('hazard', () => canvasTex(128, 128, (g) => { g.fillStyle = '#c0392b'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#ffc531'; g.beginPath(); g.moveTo(64, 22); g.lineTo(108, 100); g.lineTo(20, 100); g.fill();
  g.fillStyle = '#140d1f'; g.font = 'bold 56px sans-serif'; g.textAlign = 'center'; g.fillText('!', 64, 94); }));
const portraitTex = lazy('portrait', () => canvasTex(160, 220, (g, w, h) => { g.fillStyle = '#1b1712'; g.fillRect(0, 0, w, h); const r = g.createRadialGradient(w / 2, h * 0.38, 5, w / 2, h * 0.4, 70); r.addColorStop(0, '#c9b49a'); r.addColorStop(1, '#3a2e22');
  g.fillStyle = r; g.beginPath(); g.ellipse(w / 2, h * 0.38, 38, 48, 0, 0, 7); g.fill(); g.fillStyle = '#2a2018'; g.fillRect(w / 2 - 55, h * 0.62, 110, h); g.fillStyle = '#0a0806'; for (const x of [-14, 14]) { g.beginPath(); g.ellipse(w / 2 + x, h * 0.36, 6, 4, 0, 0, 7); g.fill(); }
  g.fillStyle = '#a0141c'; g.beginPath(); g.arc(w / 2 + 14, h * 0.36, 1.8, 0, 7); g.arc(w / 2 - 14, h * 0.36, 1.8, 0, 7); g.fill(); }));

// ---- definitions. kind decides material, shards and sound. hp Infinity = never breaks (metal dents and bounces).
const GLASS = [0x2f8f5a, 0x6b8f2a, 0x3a6fa6, 0x8a4a1c], CLEAR = [0xeaf8ff, 0xf0ecff, 0xffffff], CHINA = [0xf4f1e8, 0xfff2d6, 0xdfeeff], BRIGHT = [0xff6b6b, 0xc56cf0, 0x54a0ff, 0xffc531, 0x2fd1c0];
const SMALL = ['table', 'shelf'], ANY = ['table', 'shelf', 'floor'], BIG = ['table', 'floor'];
export const DEFS = {
  bottle: { kind: 'glass', hp: 1, pts: 10, mass: 0.4, bv: 3.4, size: 0.15, spots: ANY, colors: GLASS,
    make: (M, c) => { const h = 0.34, r = 0.07; return { mesh: m(lathe([[0, -h / 2], [r, -h / 2], [r, 0.03], [r * 0.4, 0.11], [r * 0.38, h / 2], [0, h / 2]], 14), M('glass', c)), shape: cylS(r, r, h, 8), halfH: h / 2 }; } },
  cup: { kind: 'glass', hp: 1, pts: 8, mass: 0.25, bv: 3.2, size: 0.13, spots: SMALL, colors: CLEAR,
    make: (M, c) => ({ mesh: m(vessel([[0, -0.07], [0.046, -0.07], [0.048, -0.066], [0.06, 0.07]], 0.004, 0.016), M('glass', c)), shape: cylS(0.06, 0.048, 0.14, 8), halfH: 0.07 }) },
  wineglass: { kind: 'glass', hp: 1, pts: 12, mass: 0.2, bv: 3, size: 0.11, spots: SMALL, colors: CLEAR,
    make: (M, c) => ({ mesh: m(lathe([[0, -0.1], [0.045, -0.1], [0.045, -0.096], [0.012, -0.09], [0.005, -0.08], [0.005, -0.025], [0.012, -0.015], [0.035, 0.005], [0.048, 0.04], [0.05, 0.07], [0.046, 0.1],
      [0.044, 0.1015], [0.047, 0.07], [0.045, 0.04], [0.032, 0.009], [0.008, -0.009], [0, -0.011]], 36), M('glass', c)), shape: cylS(0.05, 0.045, 0.2, 8), halfH: 0.1 }) },
  beermug: { kind: 'glass', hp: 1, pts: 12, mass: 0.6, bv: 3.6, size: 0.15, spots: SMALL, colors: [0xfff1c4, 0xffffff],
    make: (M, c) => ({ mesh: grp(m(vessel([[0, -0.075], [0.05, -0.075], [0.053, -0.07], [0.056, 0.075]], 0.006, 0.022), M('glass', c)),
      m(cyl(0.049, 0.046, 0.104, 28), M('liquid', 0xe8a530), 0, -0.002), m(cyl(0.05, 0.05, 0.02, 28), M('plastic', 0xfaf4e0), 0, 0.058),
      m(new THREE.TorusGeometry(0.04, 0.011, 10, 20, Math.PI), M('glass', c), 0.056, 0, 0, 0, 0, -Math.PI / 2)), shape: cylS(0.065, 0.065, 0.15, 8), halfH: 0.075 }) },
  jar: { kind: 'glass', hp: 1, pts: 10, mass: 0.5, bv: 3.4, size: 0.15, spots: SMALL, colors: CLEAR,
    make: (M, c) => ({ mesh: grp(m(vessel([[0, -0.09], [0.064, -0.09], [0.07, -0.082], [0.07, 0.05], [0.06, 0.066], [0.06, 0.082]], 0.004, 0.01), M('glass', c)),
      m(cyl(0.064, 0.066, 0.1, 28), M('plastic', pick([0x8b1e2a, 0xc98a1a, 0x4a7a2a])), 0, -0.032),
      m(lathe([[0, 0.096], [0.061, 0.096], [0.064, 0.091], [0.064, 0.076], [0.06, 0.076], [0.06, 0.08], [0, 0.08]], 32), M('metal', 0xc9a227))), shape: cylS(0.072, 0.072, 0.18, 8), halfH: 0.09 }) },
  fishbowl: { kind: 'glass', hp: 1, pts: 20, mass: 1, bv: 3.2, size: 0.34, spots: SMALL, colors: [0xdff8ff],
    make: (M, c) => { const fish = grp(m(new THREE.SphereGeometry(0.02, 14, 10), M('plastic', 0xff7a1a)), m(new THREE.ConeGeometry(0.016, 0.022, 10), M('plastic', 0xff9a3a), -0.03, 0, 0, 0, 0, Math.PI / 2)); fish.children[0].scale.set(1.6, 1, 0.65); fish.position.set(0.03, -0.05, 0.02); fish.rotation.y = 0.6;
      return { mesh: grp(m(vessel([[0, -0.15], [0.08, -0.15], [0.14, -0.11], [0.17, -0.03], [0.16, 0.06], [0.11, 0.12], [0.095, 0.14], [0.105, 0.15]], 0.005, 0.01), M('glass', c)),
        m(lathe([[0, -0.138], [0.078, -0.138], [0.133, -0.104], [0.158, -0.03], [0.15, 0.05], [0, 0.05]], 32), M('liquid', 0x7fd0ff)), m(cyl(0.075, 0.08, 0.016, 24), M('stone', 0xc8a878), 0, -0.132), fish), shape: cylS(0.15, 0.1, 0.3, 10), halfH: 0.15 }; } },
  plate: { kind: 'ceramic', hp: 1, pts: 8, mass: 0.5, bv: 3.6, size: 0.34, spots: SMALL, colors: CHINA,
    make: (M, c) => ({ mesh: grp(m(lathe(PLATE, 48), M('ceramic', c)), m(new THREE.TorusGeometry(0.162, 0.0016, 4, 64), M('metal', 0xc9a227), 0, 0.0145, 0, Math.PI / 2)), shape: cylS(0.17, 0.12, 0.035, 12), halfH: 0.0175 }) },
  platestack: { kind: 'ceramic', hp: 1, pts: 40, mass: 3, bv: 3.6, size: 0.34, spots: SMALL, colors: CHINA, shards: 2.5,
    make: (M, c) => { const g = new THREE.Group(), geo = lathe(PLATE, 48); for (let i = 0; i < 6; i++) g.add(m(geo, M('ceramic', c), 0, -0.0475 + i * 0.019, 0, 0, i * 0.7)); return { mesh: g, shape: cylS(0.17, 0.17, 0.13, 12), halfH: 0.065 }; } },
  bowl: { kind: 'ceramic', hp: 1, pts: 8, mass: 0.4, bv: 3.6, size: 0.26, spots: SMALL, colors: [...CHINA, 0x9ec7e8],
    make: (M, c) => ({ mesh: m(vessel([[0, -0.05], [0.045, -0.05], [0.047, -0.043], [0.05, -0.042], [0.09, -0.024], [0.12, 0.01], [0.13, 0.05]], 0.005, 0.009), M('ceramic', c)), shape: cylS(0.13, 0.06, 0.1, 10), halfH: 0.05 }) },
  mug: { kind: 'ceramic', hp: 1, pts: 10, mass: 0.35, bv: 3.8, size: 0.16, spots: SMALL, colors: [0xff9f43, 0xff7eb6, 0xf4f1e8, 0x2fd1c0, 0x2b2b3a],
    make: (M, c) => ({ mesh: grp(m(cyl(0.06, 0.055, 0.12), M('ceramic', c)), m(new THREE.TorusGeometry(0.035, 0.012, 8, 12), M('ceramic', c), 0.065)), shape: cylS(0.065, 0.065, 0.12, 8), halfH: 0.06 }) },
  teapot: { kind: 'ceramic', hp: 1, pts: 25, mass: 0.9, bv: 3.6, size: 0.3, spots: SMALL, colors: [0xf4f1e8, 0x9ec7e8, 0xe8b4b8],
    make: (M, c) => { const mt = M('ceramic', c), body = m(new THREE.SphereGeometry(0.11, 24, 16), mt); body.scale.y = 0.8;
      return { mesh: grp(body, m(cyl(0.012, 0.025, 0.12, 10), mt, 0.12, 0.02, 0, 0, 0, -1), m(new THREE.TorusGeometry(0.05, 0.012, 8, 14), mt, -0.11, 0.02), m(cyl(0.05, 0.05, 0.02), mt, 0, 0.09), m(new THREE.SphereGeometry(0.016, 10, 8), mt, 0, 0.11)), shape: cylS(0.11, 0.11, 0.18, 10), halfH: 0.09 }; } },
  jug: { kind: 'ceramic', hp: 1, pts: 15, mass: 0.7, bv: 3.6, size: 0.2, spots: SMALL, colors: [0xf4f1e8, 0x3a6fa6, 0xc96f3b],
    make: (M, c) => { const mt = M('ceramic', c); return { mesh: grp(m(lathe([[0, -0.12], [0.08, -0.12], [0.09, 0], [0.06, 0.1], [0.075, 0.13]]), mt), m(new THREE.TorusGeometry(0.05, 0.012, 8, 14, Math.PI), mt, 0.07, 0.02, 0, 0, 0, -Math.PI / 2)), shape: cylS(0.08, 0.08, 0.25, 8), halfH: 0.125 }; } },
  vase: { kind: 'ceramic', hp: 1, pts: 15, mass: 0.8, bv: 3.4, size: 0.24, spots: ANY, colors: BRIGHT,
    make: (M, c) => ({ mesh: m(lathe([[0, -0.2], [0.08, -0.2], [0.12, -0.04], [0.07, 0.12], [0.05, 0.16], [0.075, 0.2], [0.06, 0.2]]), M('ceramic', c)), shape: cylS(0.1, 0.08, 0.4, 8), halfH: 0.2 }) },
  pot: { kind: 'ceramic', hp: 1, pts: 12, mass: 0.9, bv: 3.6, size: 0.26, spots: ANY, colors: [0xc96f3b, 0xb85c2c],
    make: (M, c) => ({ mesh: m(cyl(0.13, 0.09, 0.2), M('ceramic', c)), shape: cylS(0.13, 0.09, 0.2, 8), halfH: 0.1 }) },
  flowerpot: { kind: 'ceramic', hp: 1, pts: 12, mass: 1, bv: 3.6, size: 0.22, spots: ANY, colors: [0xc96f3b],
    make: (M, c) => ({ mesh: grp(m(cyl(0.1, 0.07, 0.16), M('ceramic', c)), m(new THREE.IcosahedronGeometry(0.11, 1), M('plastic', 0x3f8f3a), 0, 0.13)), shape: cylS(0.1, 0.07, 0.16, 8), halfH: 0.08 }) },
  doll: { kind: 'ceramic', hp: 1, pts: 25, mass: 0.6, bv: 3.4, size: 0.16, spots: SMALL, colors: [0x6b2a3a, 0x2a3a6b, 0xe8e0d0],
    make: (M, c) => { const skin = M('ceramic', 0xf3e6dc), lace = M('fabric', 0xf4efe6), dark = M('emissive', 0x1a1010), arm = new THREE.CapsuleGeometry(0.011, 0.05, 4, 8);
      return { mesh: grp(m(lathe([[0, -0.15], [0.075, -0.15], [0.07, -0.12], [0.05, -0.04], [0.03, 0.02], [0.022, 0.04], [0, 0.045]], 28), M('fabric', c)),
        m(new THREE.TorusGeometry(0.073, 0.006, 6, 28), lace, 0, -0.146, 0, Math.PI / 2), m(new THREE.TorusGeometry(0.025, 0.006, 6, 20), lace, 0, 0.036, 0, Math.PI / 2),
        m(new THREE.SphereGeometry(0.045, 24, 18), skin, 0, 0.085), m(new THREE.SphereGeometry(0.048, 24, 16, 0, Math.PI * 2, 0, 1.75), M('fabric', 0x3a2414), 0, 0.09, -0.004, -0.25),
        m(new THREE.SphereGeometry(0.006, 8, 6), dark, -0.016, 0.088, 0.041), m(new THREE.SphereGeometry(0.006, 8, 6), dark, 0.016, 0.088, 0.041), m(new THREE.SphereGeometry(0.004, 8, 6), M('emissive', 0xa0141c), 0, 0.068, 0.043),
        m(arm, skin, -0.034, 0.0, 0.004, 0, 0, -0.35), m(arm, skin, 0.034, 0.0, 0.004, 0, 0, 0.35), m(new THREE.TorusGeometry(0.012, 0.005, 6, 12), M('fabric', 0xd06080), 0.03, 0.125, -0.01)), shape: cylS(0.07, 0.07, 0.29, 8), halfH: 0.15 }; } },
  candlestick: { kind: 'metal', hp: Infinity, pts: 3, mass: 0.6, bv: 99, size: 0.14, spots: SMALL, colors: [0xc9a227, 0xb8bcc4],
    make: (M, c) => ({ mesh: grp(m(lathe([[0, -0.15], [0.065, -0.15], [0.065, -0.142], [0.05, -0.136], [0.02, -0.125], [0.014, -0.11], [0.022, -0.095], [0.013, -0.08], [0.011, 0.02], [0.02, 0.03], [0.012, 0.04], [0.012, 0.06], [0.03, 0.07], [0.032, 0.08], [0.014, 0.082], [0, 0.082]], 32), M('metal', c)),
      m(cyl(0.012, 0.0125, 0.1, 16), M('plastic', 0xf3ead8), 0, 0.132), m(new THREE.CapsuleGeometry(0.003, 0.025, 3, 6), M('plastic', 0xf3ead8), 0.012, 0.155),
      m(cyl(0.0015, 0.0015, 0.012, 6), M('emissive', 0x1a1010), 0, 0.188), m(new THREE.SphereGeometry(0.007, 10, 8), M('emissive', 0xffb347), 0, 0.2)), shape: cylS(0.06, 0.06, 0.3, 8), halfH: 0.15 }) },
  pan: { kind: 'metal', hp: Infinity, pts: 3, mass: 1.2, bv: 99, size: 0.3, spots: SMALL, colors: [0x2b2b30, 0x9aa0aa],
    make: (M, c) => ({ mesh: grp(m(cyl(0.14, 0.12, 0.04, 24), M('metal', c)), m(bx(0.22, 0.02, 0.03), M('plastic', 0x1a1a1a), 0.25, 0.01)), shape: cylS(0.14, 0.12, 0.04, 10), halfH: 0.02 }) },
  saucepan: { kind: 'metal', hp: Infinity, pts: 3, mass: 1, bv: 99, size: 0.22, spots: SMALL, colors: [0xb8bcc4, 0xb5653a],
    make: (M, c) => ({ mesh: grp(m(cyl(0.1, 0.1, 0.12, 24), M('metal', c)), m(bx(0.18, 0.02, 0.025), M('plastic', 0x1a1a1a), 0.19, 0.04)), shape: cylS(0.1, 0.1, 0.12, 10), halfH: 0.06 }) },
  kettle: { kind: 'metal', hp: Infinity, pts: 3, mass: 1, bv: 99, size: 0.22, spots: SMALL, colors: [0xb8bcc4, 0xd04030],
    make: (M, c) => ({ mesh: grp(m(lathe([[0, -0.1], [0.1, -0.1], [0.11, -0.02], [0.08, 0.08], [0.03, 0.1], [0, 0.1]]), M('metal', c)), m(new THREE.TorusGeometry(0.06, 0.01, 6, 14, Math.PI), M('plastic', 0x1a1a1a), 0, 0.1), m(cyl(0.01, 0.02, 0.1, 8), M('metal', c), 0.11, 0.01, 0, 0, 0, -0.9)), shape: cylS(0.1, 0.1, 0.2, 10), halfH: 0.1 }) },
  fork: { kind: 'metal', hp: Infinity, pts: 2, mass: 0.05, bv: 99, size: 0.16, spots: SMALL, colors: [0xc8ccd4],
    make: (M, c) => { const sh = new THREE.Shape(); sh.moveTo(-0.085, -0.006); sh.lineTo(0.02, -0.004); sh.lineTo(0.035, -0.012); sh.lineTo(0.085, -0.012); sh.lineTo(0.085, 0.012); sh.lineTo(0.035, 0.012); sh.lineTo(0.02, 0.004); sh.lineTo(-0.085, 0.006); sh.lineTo(-0.085, -0.006);
      for (const y of [-0.0055, 0, 0.0055]) { const h = new THREE.Path(); h.moveTo(0.05, y - 0.0012); h.lineTo(0.086, y - 0.0012); h.lineTo(0.086, y + 0.0012); h.lineTo(0.05, y + 0.0012); h.lineTo(0.05, y - 0.0012); sh.holes.push(h); }
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.003, bevelEnabled: false }); g.translate(0, 0, -0.0015); g.rotateX(-Math.PI / 2);
      return { mesh: m(g, M('metal', c)), shape: boxS(0.085, 0.004, 0.011), halfH: 0.004 }; } },
  keyboard: { kind: 'electronics', hp: 2, pts: 20, mass: 0.8, bv: 8, size: 0.46, spots: SMALL, colors: [0x2b2b3a, 0xc8c8d0],
    make: (M, c) => { const keys = [], dark = c === 0x2b2b3a, key = (w, x, z) => keys.push(new THREE.BoxGeometry(w - 0.003, 0.008, 0.0155).translate(x, 0.0085, z));
      for (let r = 0; r < 4; r++) for (let k = 0; k < 14; k++) key(0.0175, -0.205 + 0.019 * k + (r % 2) * 0.006, -0.055 + r * 0.021);
      key(0.03, -0.19, 0.029); key(0.03, -0.155, 0.029); key(0.13, -0.05, 0.029); key(0.03, 0.055, 0.029); key(0.03, 0.09, 0.029); for (let k = 0; k < 3; k++) key(0.0175, 0.14 + k * 0.019, 0.029);
      return { mesh: grp(m(slab(0.44, 0.022, 0.15, 0.01, 0.003, true), M('electronics', c), 0, -0.004), m(mergeGeometries(keys), M('plastic', dark ? 0x1c1c24 : 0xf0f0f4))), shape: boxS(0.22, 0.015, 0.075), halfH: 0.015 }; } },
  monitor: { kind: 'electronics', hp: 3, pts: 40, mass: 4, bv: 7.5, size: 0.72, spots: BIG, colors: [0x2b2b3a, 0xd9d6e6],
    make: (M, c) => { const mt = M('electronics', c), tx = Math.random() < 0.5 ? screenTex() : spreadsheetTex(), base = m(cyl(0.11, 0.12, 0.014, 36), mt, 0, -0.276, -0.02); base.scale.z = 0.7;
      return { mesh: grp(m(slab(0.72, 0.44, 0.024, 0.012, 0.004), M('electronics', 0x15151a), 0, 0.06), m(slab(0.42, 0.26, 0.05, 0.03, 0.01), mt, 0, 0.06, -0.035),
        m(new THREE.PlaneGeometry(0.68, 0.4), M('screen', 0xffffff, { map: tx }), 0, 0.065, 0.0165), m(slab(0.05, 0.16, 0.025, 0.008, 0.003), mt, 0, -0.18, -0.06, -0.12), base), shape: boxS(0.36, 0.29, 0.09), halfH: 0.29 }; } },
  tv: { kind: 'electronics', hp: 4, pts: 60, mass: 7, bv: 7, size: 0.96, spots: ['floor', 'table'], colors: [0x1d1b26],
    make: (M, c) => { const mt = M('electronics', c), g = grp(m(bx(0.96, 0.58, 0.08), mt, 0, 0.03), m(new THREE.PlaneGeometry(0.9, 0.52), M('screen', 0xffffff, { map: staticTex() }), 0, 0.03, 0.041));
      for (const x of [-0.35, 0.35]) g.add(m(bx(0.06, 0.05, 0.2), mt, x, -0.285)); return { mesh: g, shape: boxS(0.48, 0.31, 0.1), halfH: 0.31 }; } },
  crt: { kind: 'electronics', hp: 4, pts: 55, mass: 12, bv: 7, size: 0.6, spots: BIG, colors: [0xcfc6a8, 0x3a3a3a],
    make: (M, c) => ({ mesh: grp(m(bx(0.6, 0.5, 0.5), M('electronics', c)), m(new THREE.PlaneGeometry(0.48, 0.38), M('screen', 0xffffff, { map: staticTex() }), 0, 0.02, 0.252)), shape: boxS(0.3, 0.25, 0.25), halfH: 0.25 }) },
  printer: { kind: 'electronics', hp: 3, pts: 35, mass: 5, bv: 8.5, size: 0.52, spots: BIG, colors: [0xd4d4dc, 0xc4cad6],
    make: (M, c) => { const dark = M('electronics', 0x2b2b3a), paper = M('plastic', 0xfafafa);
      return { mesh: grp(m(slab(0.5, 0.2, 0.38, 0.03, 0.008, true), M('electronics', c), 0, -0.02), m(slab(0.46, 0.02, 0.3, 0.02, 0.004, true), M('electronics', 0xd0d0d8), 0, 0.088, -0.02),
        m(bx(0.36, 0.008, 0.17), M('electronics', 0x9a9aa6), 0, 0.15, -0.2, -0.9), m(bx(0.21, 0.003, 0.16), paper, 0, 0.155, -0.195, -0.9),
        m(bx(0.38, 0.026, 0.02), dark, 0, 0.025, 0.19), m(bx(0.34, 0.006, 0.12), M('electronics', 0xb0b0ba), 0, -0.03, 0.25), m(bx(0.21, 0.003, 0.1), paper, 0, -0.025, 0.24),
        m(slab(0.12, 0.006, 0.05, 0.01, 0.002, true), dark, 0.15, 0.1, 0.13), m(cyl(0.006, 0.006, 0.006, 12), M('plastic', 0x707080), 0.12, 0.105, 0.13), m(cyl(0.006, 0.006, 0.006, 12), M('plastic', 0x707080), 0.14, 0.105, 0.13), m(bx(0.012, 0.004, 0.006), M('emissive', 0x2fd18a), 0.18, 0.105, 0.13)),
        shape: boxS(0.25, 0.12, 0.19), halfH: 0.12 }; } },
  laptop: { kind: 'electronics', hp: 2, pts: 30, mass: 1.5, bv: 7, size: 0.36, spots: SMALL, colors: [0xb8bcc4, 0x2b2b3a],
    make: (M, c) => { const mt = M('electronics', c), lid = grp(m(bx(0.34, 0.22, 0.012), mt), m(new THREE.PlaneGeometry(0.31, 0.19), M('screen', 0xffffff, { map: spreadsheetTex() }), 0, 0, 0.007)); lid.position.set(0, 0.01, -0.11); lid.rotation.x = -0.25;
      return { mesh: grp(m(bx(0.34, 0.02, 0.24), mt, 0, -0.1), m(new THREE.PlaneGeometry(0.3, 0.12), M('screen', 0xffffff, { map: keysTex() }), 0, -0.089, 0.03, -Math.PI / 2), lid), shape: boxS(0.17, 0.11, 0.12), halfH: 0.11 }; } },
  phone: { kind: 'electronics', hp: 1, pts: 12, mass: 0.2, bv: 6, size: 0.15, spots: SMALL, colors: [0x1a1a22, 0xd9d6e6],
    make: (M, c) => ({ mesh: grp(m(slab(0.075, 0.009, 0.15, 0.01, 0.0015, true), M('electronics', c)), m(new THREE.PlaneGeometry(0.068, 0.142), M('screen', 0xffffff, { map: screenTex() }), 0, 0.0047, 0, -Math.PI / 2),
      m(slab(0.022, 0.003, 0.022, 0.005, 0.001, true), M('electronics', 0x101014), -0.018, -0.0055, -0.055), m(cyl(0.005, 0.005, 0.002, 14), M('glass', 0x222244), -0.018, -0.0072, -0.055)), shape: boxS(0.0375, 0.005, 0.075), halfH: 0.005 }) },
  speaker: { kind: 'electronics', hp: 2, pts: 25, mass: 3, bv: 7, size: 0.22, spots: ANY, colors: [0x1a1a22],
    make: (M, c) => ({ mesh: grp(m(bx(0.2, 0.32, 0.2), M('electronics', c)), m(cyl(0.07, 0.07, 0.02, 20), M('electronics', 0x3a3a44), 0, -0.05, 0.1, Math.PI / 2), m(cyl(0.03, 0.03, 0.02, 16), M('electronics', 0x3a3a44), 0, 0.09, 0.1, Math.PI / 2)), shape: boxS(0.1, 0.16, 0.1), halfH: 0.16 }) },
  microwave: { kind: 'electronics', hp: 3, pts: 40, mass: 8, bv: 8, size: 0.5, spots: BIG, colors: [0xe6e6ee, 0x2b2b30],
    make: (M, c) => ({ mesh: grp(m(bx(0.5, 0.3, 0.36), M('electronics', c)), m(new THREE.PlaneGeometry(0.32, 0.2), M('glass', 0x111111), -0.06, 0, 0.181), m(bx(0.08, 0.2, 0.01), M('electronics', 0x555560), 0.18, 0, 0.181)), shape: boxS(0.25, 0.15, 0.18), halfH: 0.15 }) },
  lamp: { kind: 'electronics', hp: 1, pts: 15, mass: 1.2, bv: 5, size: 0.2, spots: ANY, colors: [0xf2e2c4, 0x9ec7e8],
    make: (M, c) => ({ mesh: grp(m(cyl(0.07, 0.08, 0.02), M('metal', 0x2b2b30), 0, -0.18), m(cyl(0.01, 0.01, 0.3, 8), M('metal', 0x2b2b30), 0, -0.03), m(new THREE.ConeGeometry(0.1, 0.14, 18, 1, true), M('fabric', c), 0, 0.15), m(new THREE.SphereGeometry(0.03, 10, 8), M('emissive', 0xfff2c4), 0, 0.12)), shape: cylS(0.08, 0.08, 0.38, 8), halfH: 0.19 }) },
  clock: { kind: 'glass', hp: 1, pts: 15, mass: 0.8, bv: 4, size: 0.3, spots: SMALL, colors: [0x2b2b30, 0x8a5a3c],
    make: (M, c) => ({ mesh: grp(m(cyl(0.15, 0.15, 0.04, 28), M('plastic', c), 0, 0, 0, Math.PI / 2), m(new THREE.CircleGeometry(0.13, 28), M('screen', 0xffffff, { map: clockTex() }), 0, 0, 0.021)), shape: boxS(0.15, 0.15, 0.02), halfH: 0.15 }) },
  chair: { kind: 'wood', hp: 2, pts: 30, mass: 4, bv: 10, size: 0.5, spots: ['floor'], colors: [0xc58b52, 0x8a5a3c],
    make: (M, c) => { const mt = M('wood', c), g = grp(m(bx(0.44, 0.05, 0.44), mt), m(bx(0.44, 0.4, 0.05), mt, 0, 0.22, -0.2));
      for (const [x, z] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) g.add(m(bx(0.05, 0.43, 0.05), mt, x, -0.235, z));
      return { mesh: g, shape: boxS(0.22, 0.45, 0.22), halfH: 0.45 }; } },
  stool: { kind: 'wood', hp: 2, pts: 20, mass: 2.5, bv: 10, size: 0.36, spots: ['floor'], colors: [0xc58b52, 0x6b4430],
    make: (M, c) => { const mt = M('wood', c), g = grp(m(cyl(0.18, 0.18, 0.04, 20), mt, 0, 0.3));
      for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; g.add(m(cyl(0.02, 0.025, 0.62, 8), mt, Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12, Math.sin(a) * 0.15, 0, -Math.cos(a) * 0.15)); }
      return { mesh: g, shape: cylS(0.18, 0.15, 0.64, 8), halfH: 0.32 }; } },
  beachball: { kind: 'plastic', hp: Infinity, pts: 2, mass: 0.3, bv: 99, size: 0.45, spots: [], colors: [0xe83a3a, 0x2a8ad8, 0xf0c020],
    make: (M, c) => { const g = grp(m(new THREE.SphereGeometry(0.22, 20, 14), M('paint', c))); const band = m(new THREE.TorusGeometry(0.222, 0.05, 8, 24), M('paint', 0xf8f8f4)); band.rotation.x = Math.PI / 2; g.add(band); return { mesh: g, shape: new CANNON.Sphere(0.22), halfH: 0.22 }; } },
  gem: { kind: 'glass', hp: 1, pts: 500, mass: 0.3, bv: 3, size: 0.16, spots: [], colors: [0xff3a6a, 0x3ad8ff, 0x7aff6a],
    make: (M, c) => { const g = grp(m(new THREE.OctahedronGeometry(0.08, 0), M('glass', c), 0, 0.08, 0)); g.children[0].scale.y = 1.3; return { mesh: g, shape: boxS(0.06, 0.08, 0.06), halfH: 0.08 }; } },
  till: { kind: 'electronics', hp: 3, pts: 120, mass: 6, bv: 7, size: 0.45, spots: [], colors: [0x2a2a30],
    make: (M, c) => ({ mesh: grp(m(bx(0.42, 0.12, 0.36), M('plastic', c), 0, 0.06, 0), m(bx(0.34, 0.06, 0.3), M('metal', 0x8a8f96), 0, 0.15, 0.01), m(bx(0.26, 0.18, 0.03), M('screen', 0x1a3a2a), 0, 0.3, -0.12, -0.3), ...(fine ? [m(bx(0.4, 0.004, 0.004), M('plastic', 0x050506), 0, 0.105, 0.18), m(slab(0.12, 0.018, 0.02, 0.006, 0.003), M('metal', 0xb8bcc4), 0, 0.055, 0.186), m(slab(0.29, 0.21, 0.02, 0.012, 0.004), M('plastic', c), 0, 0.299, -0.13, -0.3), mergeMesh(grp(...Array.from({ length: 20 }, (_, i) => m(slab(0.034, 0.012, 0.034, 0.005, 0.002, true), M('plastic', i % 5 === 4 ? 0xb03a2a : 0xe8e4d8), -0.1 + (i % 5) * 0.045, 0.186, 0.09 - (i / 5 | 0) * 0.045))))] : [])), shape: boxS(0.21, 0.13, 0.18), halfH: 0.13 }) },
  scrapcube: { kind: 'metal', hp: Infinity, pts: 10, mass: 25, bv: 99, size: 0.6, spots: [], colors: [0x6a6a70, 0x7a5a3a, 0x5a6a7a, 0x8a3a2a, 0x4a5a3a],
    make: (M, c, o) => { const s = o.s || 0.6, g = grp(m(bx(s, s * 0.9, s), M('metal', c))); // a compacted block: crumpled panels poking out of every face
      for (let i = 0; i < 9; i++) { const f = m(bx(s * rand(0.25, 0.6), s * rand(0.04, 0.1), s * 0.03), M('paint', pick([0xb3202a, 0x2a5ab3, 0xd9a22a, 0xe8e8ec, 0x2a8a4a, c])), rand(-s / 2.4, s / 2.4), rand(-s / 2.6, s / 2.6), (Math.random() < 0.5 ? -1 : 1) * s * 0.5); f.rotation.set(rand(-0.4, 0.4), Math.random() < 0.5 ? 0 : Math.PI / 2, rand(-0.6, 0.6)); g.add(f); }
      return { mesh: g, shape: boxS(s / 2, s * 0.45, s / 2), halfH: s * 0.45 }; } },
  crate: { kind: 'wood', hp: 2, pts: 20, mass: 4, bv: 10, size: 0.45, spots: ['floor'], colors: [0xc69a5e],
    make: (M, c) => ({ mesh: m(bx(0.44, 0.44, 0.44), M('wood', c)), shape: boxS(0.22, 0.22, 0.22), halfH: 0.22 }) },
  frame: { kind: 'wood', hp: 1, pts: 15, mass: 0.6, bv: 4, size: 0.3, spots: SMALL, colors: [0x6b4430, 0xc9a227, 0x1a1a1a],
    make: (M, c, o) => ({ mesh: grp(m(bx(0.3, 0.24, 0.025), M('wood', c)), m(new THREE.PlaneGeometry(0.25, 0.19), M('photo', 0xffffff, { map: o.photo || paintingTex() }), 0, 0, 0.0135)), shape: boxS(0.15, 0.12, 0.0125), halfH: 0.12, tilt: true }) },
  cinder: { kind: 'stone', hp: 2, pts: 15, mass: 10, bv: 12, size: 0.4, spots: ['floor', 'table'], colors: [0x9a9590],
    make: (M, c) => { const sh = rrect(0.39, 0.19, 0.006); for (const x of [-0.095, 0.095]) sh.holes.push(rrect(0.13, 0.115, 0.012).getPoints(4).reduce((pth, q, i) => (i ? pth.lineTo(q.x + x, q.y) : pth.moveTo(q.x + x, q.y), pth), new THREE.Path()));
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.182, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 1, curveSegments: 3 }); g.translate(0, 0, -0.091); g.rotateX(-Math.PI / 2);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4 + 0.3, uv.getY(i) * 4 + 0.6); // spread the concrete texture across the block
      return { mesh: m(g, M('stone', c)), shape: boxS(0.195, 0.095, 0.095), halfH: 0.095 }; } },
  watercooler: { kind: 'plastic', hp: 2, pts: 35, mass: 6, bv: 9, size: 0.34, spots: ['floor'], colors: [0xf0f0f4],
    make: (M, c) => { const BOTTLE = [[0, 0.27], [0.03, 0.27], [0.03, 0.31], [0.12, 0.36], [0.14, 0.4], [0.14, 0.47], [0.133, 0.48], [0.14, 0.49], [0.14, 0.58], [0.12, 0.63], [0, 0.645]];
      return { mesh: grp(m(slab(0.3, 0.9, 0.3, 0.03, 0.01), M('plastic', c), 0, -0.2), m(bx(0.2, 0.17, 0.02), M('plastic', 0x2a2a30), 0, 0.06, 0.145), m(bx(0.17, 0.012, 0.07), M('metal', 0x9aa0aa), 0, -0.03, 0.16),
        m(bx(0.026, 0.03, 0.035), M('plastic', 0xd03030), -0.045, 0.1, 0.165), m(bx(0.026, 0.03, 0.035), M('plastic', 0x3060d0), 0.045, 0.1, 0.165), m(cyl(0.11, 0.13, 0.03, 32), M('plastic', c), 0, 0.265),
        m(lathe(BOTTLE, 36), M('glass', 0x6fc3ff)), m(lathe(BOTTLE.map(([r, y]) => [r * 0.94, y]).slice(1, -1).concat([[0, 0.6]]), 32), M('liquid', 0x3a9ae0))), shape: boxS(0.16, 0.65, 0.16), halfH: 0.65 }; } },
  // fixed things that stay put until they break (mass 0)
  window: { kind: 'glass', hp: 3, pts: 30, mass: 0, bv: 5, size: 1, spots: [], colors: [0xdff3ff], fixed: true,
    make: (M, c, o) => ({ mesh: m(bx(o.w, o.h, 0.012), M('glass', c)), shape: boxS(o.w / 2, o.h / 2, 0.03), halfH: o.h / 2 }) },
  mirror: { kind: 'glass', hp: 2, pts: 30, mass: 0, bv: 5, size: 0.7, spots: [], colors: [0xffffff], fixed: true,
    make: (M, c, o) => ({ mesh: grp(m(bx(o.w + 0.08, o.h + 0.08, 0.03), M('wood', 0x3a2a1a), 0, 0, -0.02), m(bx(o.w, o.h, 0.01), M('mirror', c))), shape: boxS(o.w / 2, o.h / 2, 0.03), halfH: o.h / 2 }) },
  portrait: { kind: 'wood', hp: 1, pts: 30, mass: 0, bv: 5, size: 0.7, spots: [], colors: [0x5a3a1a, 0xa07a2a], fixed: true,
    make: (M, c, o) => ({ mesh: grp(m(bx(0.62, 0.82, 0.05), M('wood', c)), m(new THREE.PlaneGeometry(0.5, 0.7), M('photo', 0xffffff, { map: o.photo || portraitTex() }), 0, 0, 0.026)), shape: boxS(0.31, 0.41, 0.04), halfH: 0.41 }) },
  cutout: { kind: 'photo', hp: 2, pts: 50, mass: 0, bv: 6, size: 0.7, spots: [], colors: [0xc8a878], fixed: true,
    make: (M, c, o) => ({ mesh: grp(m(bx(0.64, 1.5, 0.02), M('wood', c)), m(new THREE.PlaneGeometry(0.6, 1.46), M('photo', 0xffffff, { map: o.photo }), 0, 0, 0.011), m(new THREE.PlaneGeometry(0.6, 1.46), M('photo', 0xffffff, { map: o.photo }), 0, 0, -0.011, 0, Math.PI)), shape: boxS(0.32, 0.75, 0.04), halfH: 0.75 }) },
  carglass: { kind: 'glass', hp: 1, pts: 25, mass: 0, bv: 5, size: 1, spots: [], colors: [0x9fb7c4], fixed: true,
    make: (M, c, o) => ({ mesh: m(bx(o.w, o.h, o.d || 0.02), M('glass', c)), shape: boxS(o.w / 2, o.h / 2, Math.max(0.03, (o.d || 0.02) / 2)), halfH: o.h / 2 }) },
  carlight: { kind: 'glass', hp: 1, pts: 15, mass: 0, bv: 5, size: 0.25, spots: [], colors: [0xfff6d0], fixed: true,
    make: (M, c, o) => ({ mesh: m(bx(o.w, o.h, 0.04), M(o.glow ? 'emissive' : 'glass', c)), shape: boxS(o.w / 2, o.h / 2, 0.04), halfH: o.h / 2 }) },
  carmirror: { kind: 'plastic', hp: 1, pts: 15, mass: 0, bv: 5, size: 0.2, spots: [], colors: [0x1a1a1a], fixed: true,
    make: (M, c) => ({ mesh: grp(m(bx(0.18, 0.1, 0.06), M('plastic', c)), m(bx(0.15, 0.08, 0.005), M('mirror', 0xffffff), 0, 0, -0.032)), shape: boxS(0.09, 0.05, 0.04), halfH: 0.05 }) },
  // apartment: a fridge and a glass coffee table that stay put until they break
  fridge: { kind: 'electronics', hp: 5, pts: 120, mass: 0, bv: 9, size: 1, spots: [], colors: [0xeef0f2, 0xd8dce0], fixed: true,
    make: (M, c) => ({ mesh: grp(m(bx(0.7, 1.8, 0.66), M('electronics', c)), m(bx(0.69, 0.012, 0.01), M('plastic', 0x9aa0a8), 0, 0.28, 0.335),
      m(bx(0.03, 0.42, 0.04), M('metal', 0xb8bcc4), -0.28, 0.55, 0.36), m(bx(0.03, 0.7, 0.04), M('metal', 0xb8bcc4), -0.28, -0.25, 0.36)), shape: boxS(0.35, 0.9, 0.33), halfH: 0.9 }) },
  coffeetable: { kind: 'glass', hp: 2, pts: 80, mass: 0, bv: 6, size: 1, spots: [], colors: [0xcfe8f0], fixed: true,
    make: (M, c) => { const g = grp(m(bx(1.1, 0.025, 0.6), M('glass', c), 0, 0.2)); for (const [x, z] of [[-0.5, -0.25], [0.5, -0.25], [-0.5, 0.25], [0.5, 0.25]]) g.add(m(cyl(0.015, 0.015, 0.4, 8), M('metal', 0x2a2a2e), x, 0, z));
      return { mesh: g, shape: boxS(0.55, 0.21, 0.3), halfH: 0.21 }; } },
  // street furniture for Downtown (fixed until it breaks)
  hydrant: { kind: 'metal', hp: 3, pts: 40, mass: 0, bv: 99, size: 0.5, spots: [], colors: [0xc8282a, 0xe0b020], fixed: true,
    make: (M, c) => ({ mesh: grp(m(cyl(0.12, 0.14, 0.6, 16), M('paint', c), 0, -0.08), m(cyl(0.16, 0.16, 0.06, 16), M('paint', c), 0, -0.36), m(cyl(0.14, 0.12, 0.08, 16), M('paint', c), 0, 0.24),
      m(new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M('paint', c), 0, 0.27), m(cyl(0.05, 0.05, 0.36, 10), M('metal', 0x9aa0a8), 0, 0.02, 0, 0, 0, Math.PI / 2), m(cyl(0.06, 0.06, 0.1, 10), M('metal', 0x9aa0a8), 0, 0.02, 0.13, Math.PI / 2)),
      shape: boxS(0.16, 0.4, 0.16), halfH: 0.4 }) },
  vending: { kind: 'electronics', hp: 5, pts: 150, mass: 0, bv: 99, size: 1, spots: [], colors: [0xd0202a, 0x2050c0, 0x20a060], fixed: true,
    make: (M, c) => { const g = grp(m(bx(0.9, 1.9, 0.75), M('paint', c)), m(bx(0.55, 1.3, 0.02), M('glass', 0xcfe8f0), -0.1, 0.2, 0.38), m(bx(0.5, 1.25, 0.01), M('emissive', 0xfff4dc), -0.1, 0.2, 0.37),
      m(bx(0.2, 0.5, 0.03), M('plastic', 0x1a1a1e), 0.3, 0.3, 0.38), m(bx(0.6, 0.12, 0.03), M('plastic', 0x111111), -0.1, -0.7, 0.38));
      for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) g.add(m(cyl(0.04, 0.04, 0.12, 10), M('paint', pick([0xd0202a, 0x2050c0, 0xf0c020, 0x20a060])), -0.3 + k * 0.13, 0.65 - r * 0.3, 0.3));
      return { mesh: g, shape: boxS(0.45, 0.95, 0.38), halfH: 0.95 }; } },
  booth: { kind: 'glass', hp: 3, pts: 90, mass: 0, bv: 99, size: 1.1, spots: [], colors: [0xcfe0ea], fixed: true,
    make: (M, c) => { const red = M('paint', 0xb8262a), g = grp(m(bx(1, 0.15, 1), red, 0, 1.08), m(bx(1, 0.08, 1), red, 0, -1.11), m(bx(0.92, 0.12, 0.02), M('emissive', 0xfff2d0), 0, 0.95, 0.5));
      for (const [x, z] of [[-0.47, -0.47], [0.47, -0.47], [-0.47, 0.47], [0.47, 0.47]]) g.add(m(bx(0.06, 2.1, 0.06), red, x, 0, z));
      for (const [x, z, ry] of [[0, -0.47, 0], [-0.47, 0, Math.PI / 2], [0.47, 0, Math.PI / 2], [0, 0.47, 0]]) g.add(m(bx(0.86, 1.7, 0.012), M('glass', c), x, 0.05, z, 0, ry));
      g.add(m(bx(0.3, 0.4, 0.12), M('metal', 0x2a2a30), 0, 0.2, -0.38)); return { mesh: g, shape: boxS(0.5, 1.15, 0.5), halfH: 1.15 }; } },
  // museum: marble busts on pedestals
  bust: { kind: 'stone', hp: 2, pts: 60, mass: 14, bv: 5.5, size: 0.45, spots: ['shelf'], colors: [0xf2eee8, 0xe8e0d4, 0xd8d0c4],
    make: (M, c) => { const s = M('stone', c); return { mesh: grp(m(bx(0.28, 0.1, 0.26), s, 0, -0.28), m(bx(0.44, 0.26, 0.22), s, 0, -0.1), m(cyl(0.055, 0.07, 0.12, 16), s, 0, 0.07),
      m(new THREE.SphereGeometry(0.105, 20, 16).scale(1, 1.22, 1.08), s, 0, 0.21), m(new THREE.SphereGeometry(0.03, 8, 6), s, 0, 0.19, 0.11)), shape: boxS(0.22, 0.33, 0.13), halfH: 0.33 }; } },
  // supermarket: egg boxes and trolleys
  eggs: { kind: 'ceramic', hp: 1, pts: 15, mass: 0.4, bv: 2.6, size: 0.28, spots: SMALL, colors: [0xc8c0b0, 0x9ab0c8],
    make: (M, c) => { const g = grp(m(bx(0.3, 0.06, 0.12), M('plastic', c), 0, -0.01)); for (let i = 0; i < 6; i++) g.add(m(new THREE.SphereGeometry(0.023, 12, 10).scale(1, 1.25, 1), M('ceramic', 0xf6efe0), -0.1 + (i % 3) * 0.1, 0.03, i < 3 ? -0.03 : 0.03)); return { mesh: g, shape: boxS(0.15, 0.05, 0.06), halfH: 0.05 }; } },
  trolley: { kind: 'metal', hp: Infinity, pts: 5, mass: 12, bv: 99, size: 0.9, spots: [], colors: [0xb8bcc4],
    make: (M, c) => { const w = M('metal', c), d = M('plastic', 0x1a1a1e), g = grp(m(bx(0.56, 0.02, 0.86), w, 0, 0.12));
      for (const [x, z, w2, d2] of [[-0.28, 0, 0.02, 0.86], [0.28, 0, 0.02, 0.86], [0, -0.43, 0.56, 0.02], [0, 0.43, 0.56, 0.02]]) g.add(m(bx(w2, 0.44, d2), w, x, 0.34, z));
      g.add(m(bx(0.6, 0.03, 0.03), M('plastic', 0xc8202a), 0, 0.62, -0.5)); for (const x of [-0.24, 0.24]) for (const z of [-0.36, 0.36]) g.add(m(cyl(0.045, 0.045, 0.03, 12), d, x, -0.43, z, 0, 0, Math.PI / 2));
      for (const x of [-0.24, 0.24]) g.add(m(bx(0.02, 0.5, 0.02), w, x, -0.18, -0.4)); return { mesh: g, shape: boxS(0.3, 0.48, 0.45), halfH: 0.48 }; } },
  // tiny town: you are a giant
  mini: { kind: 'stone', hp: 1, pts: 12, mass: 2, bv: 2.4, size: 0.6, spots: [], colors: [0xc8b8a0, 0xa8b8c8, 0xd8a890, 0xb8c8a8, 0xe8e0d0, 0x8a98a8],
    make: (M, c, o) => { const w = o.w || 0.3, h = o.h || 0.6, d = o.d || 0.3, tex = miniWindows(); const mat = M('plastic', c, { map: tex });
      const g = grp(m(bx(w, h, d), mat), m(bx(w + 0.02, 0.025, d + 0.02), M('plastic', 0x5a5650), 0, h / 2 + 0.012)); return { mesh: g, shape: boxS(w / 2, h / 2, d / 2), halfH: h / 2 }; } },
  toycar: { kind: 'plastic', hp: 1, pts: 8, mass: 0.25, bv: 3, size: 0.12, spots: [], colors: [0xd01820, 0x1a5ad8, 0xf0c020, 0x2ab04a, 0xf0f0f0],
    make: (M, c) => ({ mesh: grp(m(bx(0.08, 0.035, 0.18), M('paint', c), 0, -0.005), m(bx(0.07, 0.03, 0.08), M('glass', 0x9fb7c4), 0, 0.027, -0.01)), shape: boxS(0.04, 0.03, 0.09), halfH: 0.03 }) },
  minitree: { kind: 'wood', hp: 1, pts: 4, mass: 0.2, bv: 3, size: 0.2, spots: [], colors: [0x3f6a2a, 0x4f7a34],
    make: (M, c) => ({ mesh: grp(m(cyl(0.012, 0.014, 0.08, 6), M('wood', 0x5a3a24), 0, -0.07), m(new THREE.ConeGeometry(0.07, 0.17, 8), M('fabric', c), 0, 0.04)), shape: boxS(0.05, 0.11, 0.05), halfH: 0.11 }) },
  // bowling pins: knocked over, not broken (a bat can still break one)
  pin: { kind: 'plastic', hp: 6, pts: 10, mass: 1.5, bv: 99, size: 0.38, spots: [], colors: [0xf6f4ee],
    make: (M, c) => { const prof = [[0, -0.19], [0.03, -0.19], [0.055, -0.1], [0.06, -0.04], [0.045, 0.04], [0.025, 0.09], [0.028, 0.13], [0.035, 0.16], [0.02, 0.19], [0, 0.19]].map(([r, y]) => new THREE.Vector2(r, y));
      return { mesh: grp(m(new THREE.LatheGeometry(prof, 20), M('plastic', c)), m(cyl(0.029, 0.027, 0.02, 20), M('plastic', 0xc8202a), 0, 0.105), m(cyl(0.027, 0.026, 0.012, 20), M('plastic', 0xc8202a), 0, 0.075)), shape: boxS(0.05, 0.19, 0.05), halfH: 0.19 }; } },
  // seasonal: pumpkins at Halloween, baubles and presents at Christmas
  pumpkin: { kind: 'ceramic', hp: 1, pts: 25, mass: 3, bv: 3.4, size: 0.34, spots: ['floor', 'table'], colors: [0xe87a18, 0xd8661a],
    make: (M, c) => { const g = grp(m(new THREE.SphereGeometry(0.17, 20, 14).scale(1, 0.78, 1), M('ceramic', c)), m(cyl(0.015, 0.02, 0.07, 8), M('wood', 0x4a5a24), 0, 0.15));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.14), M('photo', 0xffffff, { map: lanternFace() })); face.position.set(0, 0.0, 0.168); g.add(face); return { mesh: g, shape: boxS(0.16, 0.13, 0.16), halfH: 0.13 }; } },
  bauble: { kind: 'glass', hp: 1, pts: 15, mass: 0.1, bv: 2.8, size: 0.12, spots: SMALL, colors: [0xd01820, 0xd8b030, 0x1a8a4a, 0x2a5ad8, 0xc0c0c8],
    make: (M, c) => ({ mesh: grp(m(new THREE.SphereGeometry(0.055, 20, 16), M('metal', c)), m(cyl(0.012, 0.012, 0.02, 10), M('metal', 0xd8b030), 0, 0.06)), shape: boxS(0.05, 0.06, 0.05), halfH: 0.06 }) },
  gift: { kind: 'wood', hp: 1, pts: 20, mass: 0.8, bv: 3.5, size: 0.3, spots: ['floor', 'table'], colors: [0xc8202a, 0x1a6a3a, 0x2a4ab8, 0xd8b030],
    make: (M, c) => ({ mesh: grp(m(bx(0.26, 0.2, 0.26), M('paint', c)), m(bx(0.04, 0.205, 0.265), M('paint', 0xf0e0a0)), m(bx(0.265, 0.205, 0.04), M('paint', 0xf0e0a0)), m(new THREE.TorusGeometry(0.04, 0.012, 6, 12), M('paint', 0xf0e0a0), 0, 0.11, 0, Math.PI / 2)), shape: boxS(0.13, 0.1, 0.13), halfH: 0.1 }) },
  // the city's gas station: pumps that blow up when they break
  pump: { kind: 'explosive', hp: 2, pts: 80, mass: 0, bv: 99, size: 0.8, spots: [], colors: [0xd8d8dc, 0xc8202a],
    fixed: true, make: (M, c) => ({ mesh: grp(m(bx(0.7, 1.8, 0.5), M('paint', c)), m(bx(0.5, 0.35, 0.02), M('emissive', 0x1a3a2a), 0, 0.45, 0.26), m(bx(0.72, 0.25, 0.52), M('paint', 0xc8202a), 0, 0.82),
      m(cyl(0.03, 0.03, 0.9, 8), M('plastic', 0x111111), 0.38, -0.2, 0.1), m(bx(0.08, 0.2, 0.08), M('metal', 0x3a3a3e), 0.4, 0.3, 0.12)), shape: boxS(0.36, 0.9, 0.27), halfH: 0.9 }) },
  // Build & smash: dominoes to line up and knock over
  domino: { kind: 'wood', hp: 1, pts: 3, mass: 0.5, bv: 9, size: 0.3, spots: [], colors: [0xf2f0e8, 0xd8202a, 0x1e1e24, 0x2a6ad8, 0xf0c020],
    make: (M, c) => ({ mesh: grp(m(bx(0.25, 0.5, 0.05), M('plastic', c)), m(bx(0.2, 0.012, 0.052), M('plastic', c === 0x1e1e24 ? 0xf2f0e8 : 0x1e1e24))), shape: boxS(0.125, 0.25, 0.025), halfH: 0.25 }) },
  // wreckage you can pick up: legs, boards and beams from tables and shelves that gave way (never spawned, see adopt)
  leg: { kind: 'wood', hp: 3, pts: 10, mass: 2, bv: 99, size: 0.45, spots: [], colors: [0x8a6a4a] },
  plank: { kind: 'wood', hp: 3, pts: 15, mass: 3, bv: 99, size: 0.9, spots: [], colors: [0x8a6a4a] },
  beam: { kind: 'wood', hp: 4, pts: 20, mass: 4, bv: 99, size: 1.2, spots: [], colors: [0x8a6a4a] },
  // soft things: they squash, tear and spill what's inside
  pillow: { kind: 'fabric', hp: 2, pts: 20, mass: 0.6, bv: 99, size: 0.46, spots: ['floor', 'table'], colors: [0xa89c88, 0x9a4430, 0x3a6a78, 0xa87c34],
    make: (M, c) => { const g = bx(1, 1, 1).clone(), q = new THREE.BoxGeometry(1, 1, 1, 18, 4, 14), p = q.attributes.position; g.dispose(); // plump in the middle, pinched at the corners
      for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getZ(i) * 2, k = Math.sqrt(Math.max(0, (1 - u ** 4) * (1 - v ** 4))); p.setXYZ(i, u * 0.23 * (1 - 0.1 * (1 - v * v)), p.getY(i) * 2 * (0.006 + 0.075 * k) + Math.sin(u * 9 + v * 4) * 0.002 * k, v * 0.17 * (1 - 0.1 * (1 - u * u))); }
      q.computeVertexNormals(); return { mesh: grp(m(q, M('fabric', c))), shape: boxS(0.2, 0.065, 0.145), halfH: 0.065 }; } },
  teddy: { kind: 'fabric', hp: 2, pts: 30, mass: 0.5, bv: 99, size: 0.36, spots: ANY, colors: [0x9a6a3a, 0xc89a62, 0x7a5a48],
    make: (M, c) => { const f = M('fabric', c), l = M('fabric', 0xe0c8a0), k = M('plastic', 0x101012), ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, mt = f) => m(new THREE.SphereGeometry(r, 18, 14).scale(sx, sy, sz), mt, x, y, z);
      const g = grp(ball(0.09, 0, -0.06, 0, 1, 1.12, 0.9), ball(0.062, 0, -0.06, 0.036, 1, 1.15, 0.8, l), ball(0.078, 0, 0.095, 0.005), ball(0.034, 0, 0.078, 0.07, 1.1, 0.85, 0.8, l), ball(0.01, 0, 0.09, 0.098, 1.3, 1, 1, k));
      for (const s of [-1, 1]) g.add(ball(0.028, s * 0.06, 0.16, 0, 1, 1, 0.6), ball(0.017, s * 0.06, 0.16, 0.012, 1, 1, 0.5, l), ball(0.0085, s * 0.028, 0.115, 0.074, 1, 1, 1, k), ball(0.035, s * 0.1, -0.02, 0.025, 1, 1.7, 1), ball(0.042, s * 0.062, -0.135, 0.075, 1, 1, 1.5), ball(0.028, s * 0.062, -0.135, 0.128, 1, 1, 0.4, l));
      return { mesh: mergeMesh(g), shape: boxS(0.1, 0.175, 0.085), halfH: 0.175 }; } },
  cardbox: { kind: 'paper', hp: 1, pts: 12, mass: 0.7, bv: 8, size: 0.42, spots: ['floor', 'table'], colors: [0xb58a5a, 0xa87c4c],
    make: (M, c) => { const card = M('clay', c), tape = M('plastic', 0xcdb487), ink = M('clay', 0x4a3622); return { mesh: grp(m(bx(0.4, 0.3, 0.32), card), m(bx(0.052, 0.302, 0.322), tape), m(bx(0.402, 0.004, 0.003), ink, 0, 0.12, 0.16), m(bx(0.07, 0.07, 0.323), ink, 0.13, 0.05), m(bx(0.05, 0.05, 0.325), card, 0.13, 0.05)), shape: boxS(0.2, 0.15, 0.16), halfH: 0.15 }; } },
  papers: { kind: 'paper', hp: 1, pts: 12, mass: 0.8, bv: 3.4, size: 0.24, spots: SMALL, colors: [0xc4c0b6],
    make: (M, c) => { const g = new THREE.Group(); for (let i = 0; i < 6; i++) g.add(m(bx(0.21, 0.009, 0.29), M('clay', i % 3 ? c : 0xb4ae9e), rand(-0.006, 0.006), -0.0275 + i * 0.011, rand(-0.006, 0.006), 0, rand(-0.07, 0.07))); return { mesh: g, shape: boxS(0.105, 0.033, 0.145), halfH: 0.033 }; } },
  // explodes when it breaks: knocks everything around and sets off other cans
  gascan: { kind: 'explosive', hp: 1, pts: 25, mass: 3, bv: 7, size: 0.32, spots: ['floor', 'table'], colors: [0xc0392b, 0xd35400],
    make: (M, c) => ({ mesh: grp(m(bx(0.28, 0.34, 0.15), M('paint', c)), m(new THREE.PlaneGeometry(0.14, 0.14), M('photo', 0xffffff, { map: hazardTex() }), 0, -0.02, 0.076), m(bx(0.1, 0.04, 0.12), M('paint', c), 0.05, 0.19), m(cyl(0.018, 0.018, 0.08, 10), M('metal', 0x222222), -0.09, 0.2)),
      shape: boxS(0.14, 0.17, 0.075), halfH: 0.17 }) },
  // bullseye on a wall for target practice; only thrown things break it
  target: { kind: 'wood', hp: 1, pts: 50, mass: 0, bv: 4.5, size: 0.6, spots: [], colors: [0x8a5a3c], fixed: true,
    make: (M, c) => ({ mesh: grp(m(cyl(0.3, 0.3, 0.04, 32), M('wood', c), 0, 0, 0, Math.PI / 2), m(new THREE.CircleGeometry(0.28, 32), M('photo', 0xffffff, { map: targetTex() }), 0, 0, 0.021)), shape: boxS(0.3, 0.3, 0.04), halfH: 0.3 }) },
  carbody: { kind: 'metal', hp: Infinity, pts: 5, mass: 0, bv: 99, size: 2, spots: [], colors: [0xb3202a], fixed: true,
    make: (M, c) => { const p = M('paint', c), dark = M('plastic', 0x15151a), trim = M('metal', 0xb8bcc4), seat = M('fabric', 0x3a3632), q = grp();
      // the body is its own side view, pulled across the width: bonnet, belt line, boot and the wheel arches
      const sh = new THREE.Shape(); sh.moveTo(-2.06, 0.34); for (const wz of [-1.35, 1.35]) { sh.lineTo(wz - 0.41, 0.3); sh.absarc(wz, 0.34, 0.41, Math.PI, 0, true); sh.lineTo(wz + 0.41, 0.3); } sh.lineTo(2.06, 0.34); sh.quadraticCurveTo(2.12, 0.55, 2.06, 0.72); sh.quadraticCurveTo(1.98, 0.8, 1.7, 0.82); sh.lineTo(0.85, 0.89); sh.lineTo(-1.2, 0.9); sh.quadraticCurveTo(-1.9, 0.89, -2.02, 0.84); sh.quadraticCurveTo(-2.12, 0.6, -2.06, 0.34);
      const side = new THREE.ExtrudeGeometry(sh, { depth: 1.7, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.035, bevelSegments: 3, curveSegments: 14 }); side.translate(0, 0, -0.85); side.rotateY(-Math.PI / 2); q.add(m(side, p));
      q.add(m(bx(1.5, 0.4, 3.9), dark, 0, 0.5), m(slab(1.62, 0.07, 1.5, 0.12, 0.02, true), p, 0, 1.43, -0.24)); // floor and arches inside, roof
      for (const x of [-0.8, 0.8]) q.add(m(bx(0.07, 0.62, 0.08), p, x, 1.15, 0.6, -0.5), m(bx(0.07, 0.58, 0.1), p, x, 1.15, -1.05, 0.5), m(bx(0.06, 0.5, 0.09), dark, x, 1.15, -0.2));
      for (const x of [-0.4, 0.4]) q.add(m(slab(0.5, 0.14, 0.5, 0.06, 0.02, true), seat, x, 0.94, 0.02), m(slab(0.48, 0.46, 0.13, 0.08, 0.02), seat, x, 1.12, -0.24, -0.15), m(slab(0.22, 0.13, 0.08, 0.04, 0.015), seat, x, 1.35, -0.3)); q.add(m(slab(1.3, 0.36, 0.14, 0.08, 0.02), seat, 0, 1.06, -0.8, -0.2));
      q.add(m(bx(1.5, 0.12, 0.24), dark, 0, 0.94, 0.62), m(new THREE.TorusGeometry(0.15, 0.014, 8, 24), dark, 0.4, 1.06, 0.42, -0.4));
      q.add(m(slab(1.86, 0.2, 0.14, 0.06, 0.02), dark, 0, 0.42, 2.12), m(slab(1.86, 0.2, 0.14, 0.06, 0.02), dark, 0, 0.42, -2.12), m(bx(0.86, 0.13, 0.03), dark, 0, 0.67, 2.115), m(bx(0.44, 0.1, 0.012), M('plastic', 0xf0ecd8), 0, 0.43, 2.2), m(bx(0.44, 0.1, 0.012), M('plastic', 0xf0ecd8), 0, 0.62, -2.115), m(cyl(0.03, 0.03, 0.16, 12), trim, 0.55, 0.3, -2.14, Math.PI / 2));
      for (let k = 0; k < 3; k++) q.add(m(bx(0.84, 0.012, 0.02), trim, 0, 0.63 + k * 0.04, 2.13));
      if (fine) { const gap = M('plastic', 0x08080a), ln = (w, h, d, x, y, z, rx = 0) => q.add(m(new THREE.BoxGeometry(w, h, d), gap, x, y, z, rx)); // panel gaps, handles and mirrors
        for (const x of [-0.899, 0.899]) { ln(0.008, 0.5, 0.01, x, 0.62, 0.74); ln(0.008, 0.52, 0.01, x, 0.62, -0.2); ln(0.008, 0.4, 0.01, x, 0.69, -0.98); ln(0.008, 0.01, 1.48, x, 0.37, 0); for (const z of [-0.08, -0.84]) q.add(m(slab(0.13, 0.026, 0.026, 0.01, 0.004), trim, x * 1.01, 0.79, z, 0, Math.PI / 2)); q.add(m(slab(0.14, 0.1, 0.09, 0.03, 0.012), p, x * 1.09, 0.98, 0.66), m(new THREE.PlaneGeometry(0.11, 0.07), M('mirror', 0xffffff), x * 1.09, 0.98, 0.612, 0, Math.PI)); }
        ln(1.6, 0.012, 0.012, 0, 0.888, 0.92); ln(1.6, 0.012, 0.012, 0, 0.898, -1.32); }
      for (const x of [-1, 1]) { for (const z of [0.7, -0.24, -0.98]) q.add(m(bx(0.006, 0.44, 0.012), dark, x * 0.9, 0.64, z)); for (const z of [-0.12, -0.86]) q.add(m(bx(0.022, 0.024, 0.13), trim, x * 0.905, 0.8, z)); q.add(m(bx(0.02, 0.05, 1.8), dark, x * 0.9, 0.36, 0)); }
      const tyre = lathe([[0.2, -0.1], [0.31, -0.11], [0.335, -0.095], [0.34, -0.06], [0.34, 0.06], [0.335, 0.095], [0.31, 0.11], [0.2, 0.1]], 32);
      for (const [x, z] of [[-0.82, 1.35], [0.82, 1.35], [-0.82, -1.35], [0.82, -1.35]]) { const o = Math.sign(x); q.add(m(tyre, dark, x, 0.34, z, 0, 0, Math.PI / 2), m(cyl(0.21, 0.21, 0.1, 28), M('metal', 0x3a3c40), x, 0.34, z, 0, 0, Math.PI / 2), m(new THREE.TorusGeometry(0.205, 0.016, 8, 32), trim, x + o * 0.095, 0.34, z, 0, Math.PI / 2), m(cyl(0.05, 0.05, 0.05, 16), trim, x + o * 0.085, 0.34, z, 0, 0, Math.PI / 2));
        for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2, b = m(bx(0.03, 0.17, 0.045), trim, x + o * 0.08, 0.34 + Math.cos(a) * 0.12, z + Math.sin(a) * 0.12); b.rotation.x = a; q.add(b); } }
      const g = mergeMesh(q);
      return { mesh: g, shapes: [[boxS(0.9, 0.42, 2.1), V(0, 0.62, 0)], [boxS(0.85, 0.05, 0.85), V(0, 1.42, -0.22)]], halfH: 0 }; } },
};

const SHARD = {
  glass: { geo: new THREE.TetrahedronGeometry(1), he: s => [s * 0.45, s * 0.45, s * 0.45], n: 14 },
  ceramic: { geo: new THREE.CylinderGeometry(1, 1, 0.25, 3), he: s => [s * 0.6, s * 0.125, s * 0.6], n: 10 },
  electronics: { geo: new THREE.BoxGeometry(1, 1, 1), he: s => [s * 0.5, s * 0.5, s * 0.5], n: 13 },
  wood: { geo: new THREE.BoxGeometry(1, 0.35, 0.35), he: s => [s * 0.5, s * 0.175, s * 0.175], n: 8 },
  stone: { geo: new THREE.DodecahedronGeometry(0.6), he: s => [s * 0.5, s * 0.5, s * 0.5], n: 9 },
  plastic: { geo: new THREE.CylinderGeometry(1, 1, 0.3, 4), he: s => [s * 0.6, s * 0.15, s * 0.6], n: 9 },
  photo: { geo: new THREE.BoxGeometry(1, 1, 0.05), he: s => [s * 0.5, s * 0.5, s * 0.05], n: 14 },
};
SHARD.fabric = { geo: new THREE.BoxGeometry(1, 0.08, 0.7), he: s => [s * 0.5, Math.max(0.01, s * 0.05), s * 0.35], n: 5 };
SHARD.paper = { geo: new THREE.BoxGeometry(1, 0.05, 0.8), he: s => [s * 0.5, Math.max(0.01, s * 0.04), s * 0.4], n: 8 };
SHARD.metal = SHARD.electronics;
const SOFT = { fabric: 1, paper: 1 }, MAT = { fabric: 'fabric', paper: 'clay', photo: 'wood' };
SHARD.explosive = SHARD.electronics;
SHARD.clay = { geo: new THREE.SphereGeometry(1, 8, 6).scale(1, 0.6, 1), he: s => [s * 0.8, s * 0.5, s * 0.8], n: 6 };

// ---- real fragments: cut the object's own triangles with a few planes through the impact point,
// so every piece is a piece of that object, with its shape, colour and texture.
function collectTris(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), out = [], m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v = new THREE.Vector3(), n = new THREE.Vector3();
  let count = 0;
  root.traverse(o => {
    if (!o.isMesh || o.userData.ol || o.userData.hl || o.userData.gold) return;
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, idx = g.index;
    if (!pos) return;
    m4.multiplyMatrices(inv, o.matrixWorld); n3.getNormalMatrix(m4);
    const cache = new Array(pos.count);
    const get = i => cache[i] || (cache[i] = (v.fromBufferAttribute(pos, i).applyMatrix4(m4), nor ? n.fromBufferAttribute(nor, i).applyMatrix3(n3).normalize() : n.set(0, 1, 0),
      [v.x, v.y, v.z, n.x, n.y, n.z, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, 0, 0, 0]));
    const cnt = idx ? idx.count : pos.count, polys = [];
    for (let i = 0; i + 2 < cnt; i += 3) polys.push([get(idx ? idx.getX(i) : i), get(idx ? idx.getX(i + 1) : i + 1), get(idx ? idx.getX(i + 2) : i + 2)]);
    count += polys.length; out.push({ mat: Array.isArray(o.material) ? o.material[0] : o.material, polys });
  });
  return { parts: out, count };
}
// how a material breaks: [bumpiness and step as a share of the object's size, largest step in metres]. Cuts by a blade stay flat.
const ROUGH = { stone: [0.07, 0.17, 0.12], ceramic: [0.035, 0.12, 0.05], wood: [0.11, 0.11, 0.07], glass: [0.014, 0.25, 0.12], paper: [0.05, 0.15, 0.08], fabric: [0.05, 0.15, 0.08], plastic: [0.035, 0.18, 0.1] };
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 - 1640531527); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 2147483648 - 1; };
const lump = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k, l = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t);
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w); };
// the bumps of one cut: the same place always gives the same bump, so both halves of a break still fit together
function crack(n, kind, ext, grain) { const [a, e, top] = ROUGH[kind] || [0.025, 0.2, 0.12], wood = kind === 'wood', along = Math.abs(n[grain]), amp = Math.min(0.06, ext * a) * (wood ? 0.3 + along : 1), f = 1 / Math.min(0.12, ext * (wood ? 0.14 : 0.3)), o = Math.random() * 99, st = [f, f, f]; if (wood) st[grain] *= 0.1; // wood splinters along its grain
  const at = q => q.of === st ? q.d : (q.of = st, q.d = amp * (0.65 * lump(q[0] * st[0] + o, q[1] * st[1], q[2] * st[2]) + 0.35 * lump(q[0] * st[0] * 2.9, q[1] * st[1] * 2.9 + o, q[2] * st[2] * 2.9))); // worked out once per point
  return { n, at, e: Math.max(0.009, Math.min(top, ext * e)), push: q => { const d = at(q); q[8] += n[0] * d; q[9] += n[1] * d; q[10] += n[2] * d; return q; } }; }
const far2 = (a, b) => { const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return Math.sqrt(x * x + y * y + z * z); }, mix = (a, b, t) => { const o = new Array(11); for (let k = 0; k < 11; k++) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
// split a broken face finely and bump every new point; a shared edge is always split the same way, so no gaps open up
function roughen(a, b, c, k, out, deep = 0) {
  const half = (p, q) => { if (deep > 4 || far2(p, q) <= k.e * 1.1) return null; const m = mix(p, q, 0.5), d = k.at(m) - (k.at(p) + k.at(q)) / 2; m[8] += k.n[0] * d; m[9] += k.n[1] * d; m[10] += k.n[2] * d; return m; };
  const ab = half(a, b), bc = half(b, c), ca = half(c, a), go = (x, y, z) => roughen(x, y, z, k, out, deep + 1), n = !!ab + !!bc + !!ca;
  if (!n) return out.push([a, b, c]); if (n === 3) { go(a, ab, ca); go(ab, b, bc); go(ca, bc, c); return go(ab, bc, ca); }
  if (n === 1) { if (ab) { go(a, ab, c); return go(ab, b, c); } if (bc) { go(b, bc, a); return go(bc, c, a); } go(c, ca, b); return go(ca, a, b); }
  if (!ab) { go(c, ca, bc); go(ca, a, b); return go(ca, b, bc); } if (!bc) { go(a, ab, ca); go(ab, b, c); return go(ab, c, ca); } go(b, bc, ab); go(bc, c, a); go(bc, a, ab);
}
// close the cut: join the cut edges into loops, sort outer edges from holes, and fill between them, so broken pieces are solid
function capPolys(segs, pl, front, back, k0) {
  if (segs.length < 3 || segs.length > (k0 ? 1600 : 700)) return; const near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 2e-5, left = segs.slice(), loops = [];
  while (left.length) { const [a, b] = left.pop(), loop = [a]; let end = b, open = false;
    while (!near(end, a)) { loop.push(end); const k = left.findIndex(q => near(q[0], end) || near(q[1], end)); if (k < 0) { open = true; break; } const q = left.splice(k, 1)[0]; end = near(q[0], end) ? q[1] : q[0]; }
    if (!open && loop.length > 2) loops.push(loop); }
  if (!loops.length) return; const n = new THREE.Vector3(pl[0], pl[1], pl[2]), u = new THREE.Vector3(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize(), w = n.clone().cross(u);
  const flat = loops.map(l => { const p = l.map(q => new THREE.Vector2(q[0] * u.x + q[1] * u.y + q[2] * u.z, q[0] * w.x + q[1] * w.y + q[2] * w.z)); return { l, p, area: Math.abs(THREE.ShapeUtils.area(p)), holes: [] }; }).filter(f => f.area > 1e-8).sort((a, b) => b.area - a.area);
  const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i].y > pt.y) !== (poly[j].y > pt.y) && pt.x < (poly[j].x - poly[i].x) * (pt.y - poly[i].y) / (poly[j].y - poly[i].y) + poly[i].x) c = !c; return c; };
  const outer = []; flat.forEach((f, i) => { const around = flat.slice(0, i).filter(o => inside(f.p[0], o.p)); if (around.length % 2) around[around.length - 1].holes.push(f); else outer.push(f); });
  if (k0) for (const f of flat) { const s = Math.sign(THREE.ShapeUtils.area(f.p)) * (outer.includes(f) ? 1 : -1), N = f.p.length, q = f.p.map(v => v.clone()); f.l.forEach((v, i) => { if (!v.sag) return; const a = q[(i + N - 1) % N], b = q[(i + 1) % N], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; f.p[i].x -= (b.y - a.y) / l * v.sag * s; f.p[i].y += (b.x - a.x) / l * v.sag * s; }); } // points added along a straight edge lean in by a hair, or the triangulator drops them
  for (const f of outer) { const all = [f, ...f.holes], pts = all.flatMap(o => o.l), xy = all.flatMap(o => o.p); let tris; try { tris = THREE.ShapeUtils.triangulateShape(f.p, f.holes.map(o => o.p)); } catch (e) { continue; }
    for (const t of tris) for (const [side, s] of [[front, -1], [back, 1]]) { const v = t.map(k => [pts[k][0], pts[k][1], pts[k][2], n.x * s, n.y * s, n.z * s, xy[k].x * 2, xy[k].y * 2, pts[k][8], pts[k][9], pts[k][10]]); // make each triangle face outward
        const cr = (xy[t[1]].x - xy[t[0]].x) * (xy[t[2]].y - xy[t[0]].y) - (xy[t[1]].y - xy[t[0]].y) * (xy[t[2]].x - xy[t[0]].x); if (cr * s < 0) v.reverse(); v.cap = k0 || true; side.push(v); } }
}
function splitPoly(poly, pl, front, back, segs, k) {
  const d = poly.map(q => q[0] * pl[0] + q[1] * pl[1] + q[2] * pl[2] - pl[3]);
  let pos = false, neg = false; for (const x of d) { if (x > 1e-6) pos = true; else if (x < -1e-6) neg = true; }
  if (!neg) return front.push(poly); if (!pos) return back.push(poly);
  const f = [], b = [];
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length, a = poly[i], c = poly[j], da = d[i], dc = d[j];
    if (da >= 0) f.push(a); if (da <= 0) b.push(a);
    if ((da > 0 && dc < 0) || (da < 0 && dc > 0)) { const t = da / (da - dc), mid = mix(a, c, t); k?.push(mid); f.push(mid); b.push(mid); }
  }
  const on = f.filter(q => b.includes(q)); if (on.length === 2) { const [p, q] = on, L = k ? far2(p, q) : 0, n = k ? Math.min(60, Math.ceil(L / k.e)) : 1;
    if (n > 1) { const add = []; for (let i = 1; i < n; i++) { const m = mix(p, q, i / n), d0 = k.at(m) - (k.at(p) * (n - i) + k.at(q) * i) / n; m[8] += k.n[0] * d0; m[9] += k.n[1] * d0; m[10] += k.n[2] * d0; m.sag = L * 0.004 * i * (n - i) / (n * n); add.push(m); }
      for (const w of [f, b]) { const i = w.indexOf(p), j = w.indexOf(q); if (j === i + 1) w.splice(j, 0, ...add); else if (i === j + 1) w.splice(i, 0, ...add.slice().reverse()); else if (j) w.push(...add.slice().reverse()); else w.push(...add); }
      const all = [p, ...add, q]; for (let i = 0; i < n; i++) segs.push([all[i], all[i + 1]]);
    } else segs?.push(on); }
  if (poly.cap) f.cap = b.cap = poly.cap; if (f.length >= 3) front.push(f); if (b.length >= 3) back.push(b);
}
// returns [{ group, centroid (root-local), half, verts }]
let _miniWin = null, _face = null;
function miniWindows() { // a tiny building's facade: rows of little lit and dark windows
  if (_miniWin) return _miniWin; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128); for (let r = 0; r < 8; r++) for (let k = 0; k < 4; k++) { g.fillStyle = Math.random() < 0.3 ? '#ffe6a0' : '#4a5a6a'; g.fillRect(8 + k * 30, 6 + r * 15, 18, 9); }
  _miniWin = new THREE.CanvasTexture(c); _miniWin.colorSpace = THREE.SRGBColorSpace; _miniWin.wrapS = _miniWin.wrapT = THREE.RepeatWrapping; return _miniWin;
}
function lanternFace() { if (_face) return _face; const c = document.createElement('canvas'); c.width = 128; c.height = 96; const g = c.getContext('2d'); g.clearRect(0, 0, 128, 96); g.fillStyle = '#ffd24a';
  for (const x of [32, 96]) { g.beginPath(); g.moveTo(x - 16, 40); g.lineTo(x, 14); g.lineTo(x + 16, 40); g.fill(); }
  g.beginPath(); g.moveTo(14, 58); for (let i = 0; i <= 8; i++) g.lineTo(14 + i * 12.5, i % 2 ? 72 : 60); g.lineTo(114, 64); g.quadraticCurveTo(64, 96, 14, 58); g.fill();
  _face = new THREE.CanvasTexture(c); _face.colorSpace = THREE.SRGBColorSpace; return _face; }
function fracture(root, impact, nPlanes, ds, cut, inner, rough) { // cut: one exact plane (a katana slice) instead of random ones
  const { parts, count } = collectTris(root); if (!count) return [];
  if (count > 60000) nPlanes = Math.min(nPlanes, 2);
  const box = new THREE.Box3(); for (const part of parts) for (const poly of part.polys) for (const q of poly) box.expandByPoint(new THREE.Vector3(q[0], q[1], q[2]));
  const ext = box.getSize(new THREE.Vector3()).length() / 2, at = impact ? impact.clone().clamp(box.min, box.max) : box.getCenter(new THREE.Vector3());
  // panes crack outward from where they were hit, right through their thickness; everything else splits every which way
  const dim = box.getSize(new THREE.Vector3()), thin = Math.min(dim.x, dim.y, dim.z), pane = !cut && thin < 0.05 && [dim.x, dim.y, dim.z].filter(q => q > 0.2).length === 2, ax = dim.x === thin ? 'x' : dim.y === thin ? 'y' : 'z', turn = rand(0, 3);
  if (pane) nPlanes = nPlanes < 3 ? 3 : 5;
  const grain = dim.x > dim.y && dim.x > dim.z ? 0 : dim.y > dim.z ? 1 : 2; // rough: the kind of thing it is, and breaks come out bumpy
  let cells = [parts.map(q => q.polys)];
  for (let j = 0; j < nPlanes; j++) {
    const nrm = cut && j === 0 ? cut.clone().normalize() : new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize(), pt = cut && j === 0 ? at.clone() : at.clone().add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(ext * (j ? 0.3 : 0.06)));
    if (pane) { const a = turn + j * Math.PI / (nPlanes - 1) + rand(-0.2, 0.2), c = Math.cos(a), q = Math.sin(a); ax === 'x' ? nrm.set(rand(-0.1, 0.1), c, q) : ax === 'y' ? nrm.set(c, rand(-0.1, 0.1), q) : nrm.set(c, q, rand(-0.1, 0.1)); nrm.normalize(); pt.copy(at); if (j === nPlanes - 1) pt.addScaledVector(nrm, ext * rand(0.25, 0.4)); }
    const pl = [nrm.x, nrm.y, nrm.z, nrm.dot(pt)], next = [], k0 = rough && count < 30000 ? crack(pl, rough, ext, grain) : null;
    for (const cell of cells) {
      const f = cell.map(() => []), b = cell.map(() => []);
      cell.forEach((polys, k) => { const segs = []; for (const poly of polys) splitPoly(poly, pl, f[k], b[k], segs, k0); if (segs.length) capPolys(segs, pl, f[k], b[k], k0); });
      if (f.some(x => x.length)) next.push(f); if (b.some(x => x.length)) next.push(b);
    }
    cells = next;
  }
  const out = [];
  for (const cell of cells) {
    const c = new THREE.Vector3(), bb = new THREE.Box3(); let nv = 0;
    for (const polys of cell) for (const poly of polys) for (const q of poly) { c.x += q[0]; c.y += q[1]; c.z += q[2]; nv++; bb.expandByPoint(new THREE.Vector3(q[0], q[1], q[2])); }
    if (!nv) continue; c.multiplyScalar(1 / nv);
    const half = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5); if (Math.max(half.x, half.y, half.z) < 0.012) continue;
    const group = new THREE.Group();
    cell.forEach((all, k) => { for (const cap of [false, true]) {
      const polys = all.filter(q => !!q.cap === cap); if (!polys.length) continue; const P = [], N = [], U = [];
      const put = (q, n) => { P.push(q[0] + q[8] - c.x, q[1] + q[9] - c.y, q[2] + q[10] - c.z); n ? N.push(n.x, n.y, n.z) : N.push(q[3], q[4], q[5]); U.push(q[6], q[7]); };
      for (const poly of polys) { const L = poly.length, tris = [];
        if (rough && L > 4) { const m = poly[0].map((_, i) => poly.reduce((a, q) => a + q[i], 0) / L); poly.forEach((q, i) => tris.push([m, q, poly[(i + 1) % L]])); } else for (let i = 1; i + 1 < L; i++) tris.push([poly[0], poly[i], poly[i + 1]]);
        if (!cap || !poly.cap.at) { for (const t of tris) for (const q of t) put(q); continue; }
        const bits = []; for (const t of tris) roughen(...t, poly.cap, bits);
        for (const t of bits) { const [a, b, d] = t, X = q => q[0] + q[8], Y = q => q[1] + q[9], Z = q => q[2] + q[10], ax = X(a), ay = Y(a), az = Z(a), ux = X(b) - ax, uy = Y(b) - ay, uz = Z(b) - az, vx = X(d) - ax, vy = Y(d) - ay, vz = Z(d) - az, n = { x: uy * vz - uz * vy, y: uz * vx - ux * vz, z: ux * vy - uy * vx }, l = Math.hypot(n.x, n.y, n.z) || 1; n.x /= l; n.y /= l; n.z /= l; for (const q of t) put(q, n); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      const mesh = new THREE.Mesh(g, cap && inner || ds(parts[k].mat)); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
    } });
    out.push({ group, centroid: c, half, vol: half.x * half.y * half.z });
  }
  return out.sort((a, b) => b.vol - a.vol);
}
// push the surface in where it was hit. Triangles near the blow are split small enough to bend; the rest of the mesh is left alone.
export function dentMesh(o, at, dir, r, depth) {
  const src = o.geometry, sph = (src.boundingSphere || (src.computeBoundingSphere(), src.boundingSphere)).clone().applyMatrix4(o.matrixWorld); if (sph.center.distanceTo(at) > sph.radius + r || Array.isArray(o.material) || !src.attributes.position) return null;
  const g = src.index ? src.toNonIndexed() : src, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; if (p.count > 120000) return null;
  const P = [], N = [], U = [], inv = o.matrixWorld.clone().invert(), a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), edge = r * 0.42; let moved = 0;
  const W = (q, out) => out.set(q[0], q[1], q[2]).applyMatrix4(o.matrixWorld), mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  const push = q => { const w = W(q, a3), d = w.distanceTo(at) * (1 + 0.22 * Math.sin(w.x * 71 + w.y * 53) * Math.sin(w.z * 67 + w.y * 31)); if (d < r) { const k = 1 - (d / r) ** 2; w.addScaledVector(dir, depth * k * k * (0.85 + 0.3 * Math.sin(w.x * 90 + w.z * 110 + w.y * 80))).applyMatrix4(inv); moved++; P.push(w.x, w.y, w.z); return true; } P.push(q[0], q[1], q[2]); return false; };
  const tri = (a, b, c, deep) => {
    const A = W(a, new THREE.Vector3()), B = W(b, new THREE.Vector3()), C = W(c, new THREE.Vector3()), l = [A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)], mx = Math.max(...l), near = b3.copy(A).add(B).add(C).multiplyScalar(1 / 3).distanceTo(at) < r + mx;
    if (near && deep < 12 && mx > edge) { const i = l.indexOf(mx), [x, y, z] = i === 0 ? [a, b, c] : i === 1 ? [b, c, a] : [c, a, b], h = mid(x, y); tri(x, h, z, deep + 1); tri(h, y, z, deep + 1); return; }
    const s = P.length, bent = [push(a), push(b), push(c)].some(Boolean); if (bent) { A.fromArray(P, s); B.fromArray(P, s + 3).sub(A); C.fromArray(P, s + 6).sub(A); B.cross(C).normalize(); }
    for (const q of [a, b, c]) { if (bent) { A.set(q[3], q[4], q[5]).multiplyScalar(0.35).add(B).normalize(); N.push(A.x, A.y, A.z); } else N.push(q[3], q[4], q[5]); U.push(q[6], q[7]); } };
  const get = i => [p.getX(i), p.getY(i), p.getZ(i), n ? n.getX(i) : 0, n ? n.getY(i) : 1, n ? n.getZ(i) : 0, u ? u.getX(i) : 0, u ? u.getY(i) : 0];
  for (let i = 0; i + 2 < p.count; i += 3) tri(get(i), get(i + 1), get(i + 2), 0);
  if (!moved) return null;
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); out.computeBoundingSphere();
  o.geometry = out; for (const c of o.children) if (c.isMesh && c.geometry === src) c.geometry = out; // the ink outline and the gold shell follow
  if (o.userData.bent) src.dispose(); o.userData.bent = true; return out;
}

export function createItems({ scene, world, S, onBreak, onClink }) {
  const dsCache = new Map(); // fragments are open shells, so their materials draw both sides
  const ds = mat => { if (mat.side === THREE.DoubleSide) return mat; let c = dsCache.get(mat); if (!c) { c = mat.clone(); if (mat.defines) c.defines = { ...mat.defines }; c.side = THREE.DoubleSide; c.onBeforeCompile = mat.onBeforeCompile; dsCache.set(mat, c); } return c; };
  fine = S.realistic && S.quality !== 'low';
  const api = { list: [], chunks: [], sparks: [], queue: [], photo: null, DEFS };
  const M = S.mat;
  // what things look like where they broke: raw clay under the glaze, pale fresh wood, the green edge of glass
  const INNER = { ceramic: c => M('clay', c === 0xc96f3b || c === 0xb85c2c ? 0xb8602e : 0xe6dccb), wood: () => M('wood', 0xe8c89a), fabric: () => M('fabric', 0xb0aa9e), paper: c => M('clay', c === 0xc4c0b6 ? c : 0xb08c60), glass: () => M('glass', 0x9fdcc4), stone: () => M('stone', 0xd8d2c8) };

  function add(key, x, y, z, ry = 0, o = {}) {
    const def = DEFS[key], color = o.color ?? pick(def.colors), r = def.make(M, color, { photo: api.photo, ...o });
    const src = S.realistic && !(key === 'frame' && api.photo) && itemModel(key); // realistic look: swap in a real model, sized to the simple shape
    if (src) { const g = new THREE.Group(); g.add(fitInto(src, new THREE.Box3().setFromObject(r.mesh), 'item')); r.mesh = g; }
    if (o.scale) { r.mesh.scale.setScalar(o.scale); const hs = new THREE.Box3().setFromObject(r.mesh).getSize(new THREE.Vector3()).multiplyScalar(0.5); r.shape = new CANNON.Box(V(hs.x * 0.8, hs.y, hs.z * 0.8)); r.shapes = null; r.halfH = hs.y; } // a giant version (boss)
    r.mesh.traverse(n => { if (n.isMesh) { n.castShadow = !def.fixed || key === 'carbody'; n.receiveShadow = true; if (S.realistic) [].concat(n.material).forEach(grounded); } });
    if (def.kind !== 'glass' && key !== 'bowl') S.outline(r.mesh, 1.05); // outlines show through see-through and open vessels, so those go without
    scene.add(r.mesh);
    const body = new CANNON.Body({ mass: o.mass ?? def.mass, position: V(x, def.fixed ? y : y + r.halfH + 0.01, z) }); // fixed things: y is their centre
    if (r.shapes) r.shapes.forEach(([s, off]) => body.addShape(s, off)); else body.addShape(r.shape);
    body.quaternion.setFromEuler(o.rx || 0, ry, 0);
    body.sleepSpeedLimit = 0.15; body.angularDamping = 0.2; body.linearDamping = 0.02;
    world.addBody(body);
    const it = { key, def, mesh: r.mesh, body, color, hp: def.hp * (o.hpMul || 1), born: performance.now(), pop: 0, dead: false, fixed: !!(def.fixed || o.fixed), group: o.group, tag: o.tag };
    if (it.fixed) { r.mesh.position.copy(body.position); r.mesh.quaternion.copy(body.quaternion); }
    body.addEventListener('collide', e => {
      if (it.dead || it.queued || it.held) return;
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (SOFT[def.kind] && v > 0.8) { const n = e.contact.ni; api.squash(it, new THREE.Vector3(n.x, n.y, n.z), Math.min(1, v / 7)); }
      const limit = it.thrown ? def.bv * 0.55 : def.bv;
      if (v > limit && performance.now() - it.born > 900) { it.queued = true; api.queue.push([it, v]); }
      else if (v > 1.4) { onClink(def.kind, Math.min(1, v / 5), body.position, def.size);
        if (v > limit * 0.6 && !it.fixed && !it.worn && CHIPS[def.kind] && performance.now() - it.born > 900) { const r = e.contact.bi === body ? e.contact.ri : e.contact.rj; it.worn = it.queued = true; api.queue.push([it, v, new THREE.Vector3(body.position.x + r.x, body.position.y + r.y, body.position.z + r.z)]); } } // a hard knock that doesn't quite break it takes a chip out
    });
    api.list.push(it); return it;
  }
  api.add = add;
  // turn a loose piece of a wrecked table or shelf into something you can grab, swing and break
  api.adopt = (key, mesh, body) => {
    const it = { key, def: DEFS[key], mesh, body, color: 0x8a6a4a, hp: DEFS[key].hp, born: performance.now(), pop: 0, dead: false, fixed: false, debris: true };
    api.list.push(it); return it;
  };

  api.batch = (pool, slots, n = 14) => {
    const placed = api.list.filter(i => !i.dead && !i.fixed).map(i => ({ x: i.body.position.x, y: i.body.position.y - 0.2, z: i.body.position.z, r: i.def.size / 2 }));
    const order = [...slots].sort(() => Math.random() - 0.5); let count = 0;
    for (const s of order) {
      if (count >= n) break;
      const opts = pool.filter(k => DEFS[k] && DEFS[k].spots.includes(s.k) && (!s.max || DEFS[k].size <= s.max));
      if (!opts.length) continue;
      const key = pick(opts), r = DEFS[key].size / 2;
      if (placed.some(p => Math.abs(p.y - s.y) < 0.35 && Math.hypot(p.x - s.x, p.z - s.z) < r + p.r + 0.03)) continue;
      if (s.w && r > s.w) continue;
      placed.push({ x: s.x, y: s.y, z: s.z, r });
      const tilt = DEFS[key].tilt ? -0.25 : 0;
      add(key, s.x + rand(-0.02, 0.02), s.y, s.z + rand(-0.02, 0.02), s.ry ?? (s.k === 'shelf' || DEFS[key].size > 0.45 ? rand(-0.25, 0.25) : rand(0, 6.28)), { rx: tilt });
      count++;
    }
    return count;
  };

  // a 3-2-1 pyramid of cups on a free table spot: knock the bottom and the lot comes down
  api.pyramid = slots => {
    const free = slots.filter(s => s.k === 'table' && s.w >= 0.3 && !api.list.some(i => !i.dead && Math.abs(i.body.position.y - s.y - 0.1) < 0.3 && Math.hypot(i.body.position.x - s.x, i.body.position.z - s.z) < 0.45));
    if (!free.length) return false;
    const s = free[Math.floor(Math.random() * free.length)], color = pick(DEFS.cup.colors);
    [[-0.13, 0], [0, 0], [0.13, 0], [-0.065, 1], [0.065, 1], [0, 2]].forEach(([x, row]) => { const it = add('cup', s.x + x, s.y + row * 0.142, s.z, 0, { color }); it.body.sleep(); });
    return true;
  };

  const CHIPS = { ceramic: 0.2, wood: 0.24, stone: 0.24 };
  // knock the nearest corner off: the piece falls, the rest carries on as the same object
  api.chip = (it, at, k = CHIPS[it.def.kind] || 0.18) => {
    if (it.dead || it.golden || it.held || it.boss || (it.chips || 0) > 1 || !it.mesh.parent) return false;
    const root = it.mesh; root.updateMatrixWorld(true); const box = new THREE.Box3(), inv = root.matrixWorld.clone().invert(), t = new THREE.Vector3();
    root.traverse(o => { if (o.isMesh && !o.userData.ol && !o.userData.hl) { o.geometry.boundingBox || o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv)); } });
    const c = box.getCenter(new THREE.Vector3()), h = box.getSize(new THREE.Vector3()).multiplyScalar(0.5), l = root.worldToLocal(at.clone()).sub(c), sg = v => v < 0 ? -1 : 1;
    const n = new THREE.Vector3(sg(l.x) / h.x, sg(l.y) / h.y, sg(l.z) / h.z).normalize(); n.x *= rand(0.7, 1.3); n.y *= rand(0.7, 1.3); n.z *= rand(0.7, 1.3); n.normalize();
    let ext = -Infinity; root.traverse(o => { if (!o.isMesh || o.userData.ol || o.userData.hl) return; const p = o.geometry.attributes.position, mm = inv.clone().multiply(o.matrixWorld); for (let i = 0; i < p.count; i += p.count > 6000 ? 3 : 1) ext = Math.max(ext, t.fromBufferAttribute(p, i).applyMatrix4(mm).dot(n)); }); // how far the real surface reaches that way
    const out = new THREE.Vector3(sg(l.x) * h.x, sg(l.y) * h.y, sg(l.z) * h.z), W = ext - c.dot(n), pt = new THREE.Vector3(); let fr = null, d = k * W, big = Math.max(h.x, h.y, h.z);
    for (let i = 0; i < 3; i++) { // cut deeper if it only shaved a sliver, shallower if it took too much
      pt.copy(c).addScaledVector(out, (W - d) / out.dot(n)); let f; try { f = fracture(root, pt.clone(), 1, ds, n, INNER[it.def.kind]?.(it.color), fine && it.def.kind); } catch (e) { return false; }
      const s = f[1] && Math.max(f[1].half.x, f[1].half.y, f[1].half.z) / big; if (f.length === 2 && s < 0.6) { fr = f; break; } d *= f.length < 2 ? 1.7 : 0.6; f.forEach(x => x.group.traverse(m => m.geometry?.dispose()));
    } if (!fr) return false;
    const g = new THREE.Group(), q = root.getWorldQuaternion(new THREE.Quaternion()), sc = root.getWorldScale(new THREE.Vector3()), tone = root.userData; g.position.copy(root.position); g.quaternion.copy(root.quaternion); g.scale.copy(root.scale); g.userData = tone;
    fr[0].group.position.copy(fr[0].centroid); g.add(fr[0].group); if (it.def.kind !== 'glass') S.outline(fr[0].group, 1.05);
    for (const o of [...root.children]) if (o.userData.ol && o.isMesh && o.geometry.type === 'PlaneGeometry' && t.copy(o.position).sub(pt).dot(n) < 0) g.add(o); // cracks on the part that's left stay
    scene.remove(root); scene.add(g); it.mesh = g; it.chips = (it.chips || 0) + 1;
    for (const f of fr.slice(1)) { const w = g.localToWorld(f.centroid.clone()); f.group.position.copy(w); f.group.quaternion.copy(q); f.group.scale.copy(sc); S.outline(f.group, 1.04); scene.add(f.group);
      const b = new CANNON.Body({ mass: Math.max(0.03, it.def.mass * 0.05), shape: boxS(Math.max(0.01, f.half.x * sc.x), Math.max(0.01, f.half.y * sc.y), Math.max(0.01, f.half.z * sc.z)), position: V(w.x, w.y, w.z) }), o = n.clone().applyQuaternion(q); b.quaternion.set(q.x, q.y, q.z, q.w);
      b.velocity.set(o.x * 1.6 + rand(-0.4, 0.4), 1 + Math.max(0, o.y), o.z * 1.6 + rand(-0.4, 0.4)); b.angularVelocity.set(rand(-8, 8), rand(-8, 8), rand(-8, 8)); b.sleepSpeedLimit = 0.3; b.sleepTimeLimit = 0.4; world.addBody(b); api.chunks.push({ mesh: f.group, body: b, kind: it.def.kind, own: true, color: it.color }); }
    trim(); return true;
  };
  api.dent = (it, at, dir, r, depth) => { if ((it.dents || 0) > 7) return; let n = 0; it.mesh.updateMatrixWorld(true); const ms = []; it.mesh.traverse(o => { if (o.isMesh && !o.userData.ol && !o.userData.hl && !o.userData.gold && !o.userData.cracked && !(o.material.isMeshBasicMaterial)) ms.push(o); }); for (const o of ms) if (dentMesh(o, at, dir, r, depth)) n++; if (n) it.dents = (it.dents || 0) + 1; return n; };
  api.squash = (it, dir, k) => { const l = dir.clone().applyQuaternion(it.mesh.quaternion.clone().invert()), a = [Math.abs(l.x), Math.abs(l.y), Math.abs(l.z)]; it.sqA = a.indexOf(Math.max(...a)); it.sqV = Math.min(12, (it.sqV || 0) + k * 9 * (it.def.kind === 'paper' ? 0.35 : 1)); it.sq ||= 0; it.sq0 ||= it.mesh.scale.clone(); };

  // ---------- the mess that stays: when a piece has to make room, it is left lying there as cheap scenery
  const heaps = {}, HEAP = S.quality === 'low' ? 160 : 320, KEEP = S.quality === 'low' ? 25 : 80, kept = [], m4 = new THREE.Matrix4(), pq = new THREE.Quaternion(), pp = new THREE.Vector3(), ps = new THREE.Vector3(), NONE = new THREE.Matrix4().makeScale(0, 0, 0), tint = new THREE.Color();
  function settle(c) {
    const b = c.body, q = b.position, C = SHARD[c.kind], he = b.shapes[0]?.halfExtents; if (!C || !he || c.kind === 'clay' || q.y < 0 || q.y > 0.22 || b.velocity.length() > 0.5) return;
    if (c.own && Math.max(he.x, he.y, he.z) > 0.04) { // a real fragment keeps its own shape, it just stops moving
      c.mesh.position.set(q.x, q.y, q.z); c.mesh.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); c.mesh.traverse(o => { if (o.isMesh) o.castShadow = false; }); kept.push({ c, x: q.x, z: q.z, he, mass: b.mass });
      if (kept.length > KEEP) { const o = kept.shift().c.mesh; scene.remove(o); o.traverse(m => m.geometry && m.geometry.dispose()); } return true;
    }
    const H = heaps[c.kind] ||= (() => { const k = MAT[c.kind] || c.kind, im = new THREE.InstancedMesh(C.geo, M(k === 'explosive' ? 'metal' : k, c.kind === 'glass' ? 0x9fdcc4 : 0xffffff), HEAP); im.frustumCulled = false; im.receiveShadow = true; im.count = 0; im.setColorAt(0, tint.set(0xffffff)); scene.add(im); return { im, at: [], i: 0, n: 0 }; })();
    const one = C.he(1), i = H.i; H.i = (i + 1) % HEAP; if (!H.at[i]) H.n++; ps.set(he.x / one[0], he.y / one[1], he.z / one[2]); m4.compose(pp.set(q.x, q.y, q.z), pq.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w), ps); H.im.setMatrixAt(i, m4);
    H.im.setColorAt(i, tint.set(c.kind === 'glass' ? 0xffffff : c.color ?? 0xbbbbbb)); H.at[i] = { x: q.x, z: q.z, color: c.color }; H.im.count = Math.max(H.im.count, i + 1); H.im.instanceMatrix.needsUpdate = H.im.instanceColor.needsUpdate = true;
  }
  // bring settled pieces back to life where something disturbs them
  api.wake = (x, z, r, max = 20) => { let n = 0;
    for (let i = kept.length - 1; i >= 0 && n < max; i--) { const k = kept[i]; if (Math.hypot(k.x - x, k.z - z) > r) continue; kept.splice(i, 1); n++; const m = k.c.mesh, b = new CANNON.Body({ mass: k.mass, shape: boxS(k.he.x, k.he.y, k.he.z), position: V(m.position.x, m.position.y + 0.01, m.position.z) }); b.quaternion.set(m.quaternion.x, m.quaternion.y, m.quaternion.z, m.quaternion.w); b.sleepSpeedLimit = 0.3; b.sleepTimeLimit = 0.4; world.addBody(b); k.c.body = b; api.chunks.push(k.c); }
    for (const kind in heaps) { const H = heaps[kind]; for (let i = 0; i < H.at.length && n < max; i++) { const a = H.at[i]; if (!a || Math.hypot(a.x - x, a.z - z) > r) continue; H.im.getMatrixAt(i, m4); m4.decompose(pp, pq, ps); H.im.setMatrixAt(i, NONE); H.im.instanceMatrix.needsUpdate = true; H.at[i] = null; H.n--; n++;
    const C = SHARD[kind], one = C.he(1), mesh = new THREE.Mesh(C.geo, M(MAT[kind] || (kind === 'explosive' ? 'metal' : kind), a.color ?? 0xbbbbbb)); mesh.scale.copy(ps); mesh.castShadow = true; scene.add(mesh);
    const b = new CANNON.Body({ mass: 0.05, shape: boxS(one[0] * ps.x, one[1] * ps.y, one[2] * ps.z), position: V(pp.x, pp.y + 0.01, pp.z) }); b.quaternion.set(pq.x, pq.y, pq.z, pq.w); b.sleepSpeedLimit = 0.3; b.sleepTimeLimit = 0.4; b.linearDamping = 0.05; world.addBody(b); api.chunks.push({ mesh, body: b, kind, color: a.color }); } } if (n) trim(); return n; };
  api.near = (x, z, r) => { for (const k of kept) if (Math.hypot(k.x - x, k.z - z) < r) return k.c.kind; for (const k in heaps) for (const a of heaps[k].at) if (a && Math.hypot(a.x - x, a.z - z) < r) return k; return null; };
  api.mess = () => { const o = [...api.chunks.map(c => [c.body.position.x, c.body.position.z]), ...kept.map(k => [k.x, k.z])]; for (const k in heaps) for (const a of heaps[k].at) if (a) o.push([a.x, a.z]); return o; }; // where all of it lies
  api.messy = () => { let n = api.chunks.length + kept.length + bits.filter(b => b.on && b.p.y < 0.5).length; for (const k in heaps) n += heaps[k].n; return n; };

  // feathers, stuffing and loose sheets: too light to tumble, they rock down through the air and stir when you pass
  const bits = [], BITS = { feather: 150, fluff: 90, sheet: 70 }, light = {}, e3 = new THREE.Euler(); api.floorAt = () => 0;
  const LG = { feather: () => { const g = new THREE.PlaneGeometry(0.028, 0.085, 2, 6).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getZ(i) / 0.0425; p.setX(i, p.getX(i) * Math.sqrt(Math.max(0.02, 1 - t * t)) * (1 - 0.3 * t)); p.setY(i, 0.012 * t * t); } g.computeVertexNormals(); return g; },
    fluff: () => { const g = new THREE.SphereGeometry(0.022, 10, 7), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.35 * Math.sin(p.getX(i) * 400 + p.getY(i) * 310) * Math.cos(p.getZ(i) * 350); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k); } g.computeVertexNormals(); return g; },
    sheet: () => { const g = new THREE.PlaneGeometry(0.21, 0.29, 3, 4).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, 0.022 * (p.getX(i) / 0.105) ** 2 + 0.012 * Math.sin(p.getZ(i) * 14)); g.computeVertexNormals(); return g; } };
  api.flutter = (type, p, n, color = 0xffffff, force = 1.6, dir = { x: 0, y: 0.6, z: 0 }) => {
    const L = light[type] ||= (() => { const mt = M(type === 'sheet' ? 'clay' : 'fabric', color === 0xffffff ? type === 'sheet' ? 0xccc8be : 0xd6d1c8 : color).clone(); mt.side = THREE.DoubleSide; if (S.realistic && mt.emissive) mt.emissive.set(0x1c1a17); const im = new THREE.InstancedMesh(LG[type](), mt, BITS[type]); im.count = 0; im.frustumCulled = false; im.receiveShadow = true; scene.add(im); return { im, a: [], i: 0 }; })();
    for (let k = 0; k < n; k++) { let b = L.a[L.i]; if (!b) { b = L.a[L.i] = { type, L, i: L.i, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler() }; bits.push(b); } L.i = (L.i + 1) % BITS[type];
      b.p.set(p.x + rand(-0.12, 0.12), p.y + rand(-0.05, 0.12), p.z + rand(-0.12, 0.12)); b.v.set(dir.x * force + rand(-1, 1) * force, dir.y * force + rand(0, 1.3) * force, dir.z * force + rand(-1, 1) * force); b.r.set(rand(-1, 1), rand(0, 6.28), rand(-1, 1)); b.s = rand(0.7, 1.25); b.ph = rand(0, 6.28); b.on = true; b.rest = false; b.fl = api.floorAt(b.p); b.ft = rand(0.1, 0.4); }
    L.im.count = L.a.length;
  };
  api.stir = (x, z, r, k = 1, y = 9) => { let n = 0; for (const b of bits) { if (!b.on || b.p.y > y) continue; const dx = b.p.x - x, dz = b.p.z - z, d = Math.hypot(dx, dz); if (d > r) continue; const f = k * (1 - d / r); b.rest = false; b.ft = 0.2; b.v.set(b.v.x + dx / (d || 1) * f * 1.6, b.v.y + f * rand(0.7, 1.6), b.v.z + dz / (d || 1) * f * 1.6); n++; } return n; };
  api.sweepBits = (x, z, r) => { let n = 0; for (const b of bits) if (b.on && b.p.y < 0.5 && Math.hypot(b.p.x - x, b.p.z - z) < r) { b.on = false; b.L.im.setMatrixAt(b.i, NONE); b.L.im.instanceMatrix.needsUpdate = true; n++; } return n; };
  function drift(dt) {
    for (const b of bits) { if (!b.on || b.rest) continue; const fall = b.type === 'sheet' ? 1.1 : b.type === 'fluff' ? 0.8 : 0.5, drag = Math.exp(-(b.type === 'sheet' ? 2.6 : 3.4) * dt); b.ph += dt * (b.type === 'sheet' ? 3.6 : 4.6);
      b.v.x = b.v.x * drag + Math.sin(b.ph) * dt * 1.5; b.v.z = b.v.z * drag + Math.cos(b.ph * 0.8) * dt * 1.1; b.v.y = -fall + (b.v.y + fall) * drag + Math.abs(Math.sin(b.ph)) * dt * 0.7; b.p.addScaledVector(b.v, dt); if ((b.ft -= dt) < 0) { b.ft = 0.35; b.fl = api.floorAt(b.p); }
      const lie = b.type === 'fluff' ? 0.013 : 0.006 + b.i % 9 * 0.0007; if (b.p.y <= b.fl + lie) { b.p.y = b.fl + lie; b.v.set(0, 0, 0); b.rest = true; b.r.x *= 0.05; b.r.z *= 0.05; } else { b.r.x = Math.sin(b.ph) * 0.7; b.r.z = Math.cos(b.ph * 0.9) * 0.6; b.r.y += dt * 1.3; }
      b.L.im.setMatrixAt(b.i, m4.compose(b.p, pq.setFromEuler(b.r), ps.setScalar(b.s))); b.L.im.instanceMatrix.needsUpdate = true; }
  }

  function remove(it) { it.mesh.traverse(o => o.userData.bent && o.geometry.dispose()); it.dead = true; world.removeBody(it.body); scene.remove(it.mesh); }
  api.remove = remove;

  const shardMax = () => S.Q.chunks;
  function trim() { while (api.chunks.length > shardMax()) { let i = api.chunks.findIndex(c => c.body.sleepState === 2); const c = api.chunks.splice(Math.max(0, i), 1)[0]; world.removeBody(c.body); if (settle(c)) continue; scene.remove(c.mesh); if (c.own) c.mesh.traverse(o => o.geometry && o.geometry.dispose()); } }
  // crumbs come in a few uneven shapes instead of one perfect one
  const jag = C => C.geos ||= [0, 1, 2].map(k => { const g = C.geo.index ? C.geo.toNonIndexed() : C.geo.clone(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], q = v.map(x => Math.round(x * 50)), j = a => 1 + 0.38 * hash(q[0] + k * 57 + a * 13, q[1], q[2]); p.setXYZ(i, v[0] * j(1), v[1] * j(2), v[2] * j(3)); } g.computeVertexNormals(); return g; });
  api.shard = (kind, s, color, p, base, dir, force, spread, map) => {
    const C = SHARD[kind] || SHARD.electronics;
    const mat = kind === 'photo' && map ? M('photo', 0xffffff, { map }) : M(MAT[kind] || kind, color);
    const mesh = new THREE.Mesh(fine && kind !== 'clay' && kind !== 'photo' ? pick(jag(C)) : C.geo, mat); mesh.scale.setScalar(s); mesh.castShadow = true; scene.add(mesh);
    const [x, y, z] = C.he(s);
    const body = new CANNON.Body({ mass: Math.max(0.02, s * s * s * 40), shape: boxS(x, y, z),
      position: V(p.x + rand(-0.3, 0.3) * spread, p.y + rand(0, 0.4) * spread, p.z + rand(-0.3, 0.3) * spread) });
    body.velocity.set(base.x + dir.x * force * rand(0.4, 1.2) + rand(-2, 2), base.y + dir.y * force * rand(0.3, 1) + rand(0.5, 3.5), base.z + dir.z * force * rand(0.4, 1.2) + rand(-2, 2));
    body.angularVelocity.set(rand(-15, 15), rand(-15, 15), rand(-15, 15));
    body.sleepSpeedLimit = 0.3; body.sleepTimeLimit = 0.4; body.linearDamping = 0.05;
    world.addBody(body); api.chunks.push({ mesh, body, kind, color }); trim();
  };
  // 'spark' = a glowing streak that bounces, 'drop' = liquid, 'grit' = crumbs and slivers that catch the light but don't glow
  const BIT = { spark: new THREE.BoxGeometry(0.005, 0.005, 1), drop: new THREE.SphereGeometry(0.011, 7, 5), grit: new THREE.TetrahedronGeometry(0.009) };
  api.sparks_ = (p, n, color = 0xffffff, type = 'spark') => {
    const mat = type === 'spark' ? M('emissive', color) : type === 'drop' ? M('paint', color) : M(color === 0xffffff ? 'mirror' : 'clay', color);
    for (let i = 0; i < n; i++) { const s = new THREE.Mesh(BIT[type], mat), k = type === 'spark' ? 1.5 : 1; s.position.set(p.x, p.y, p.z); if (type === 'spark') s.scale.z = 0.03; else s.scale.setScalar(rand(0.5, 1.8)); scene.add(s);
      api.sparks.push({ mesh: s, type, hops: 0, v: new THREE.Vector3(rand(-3, 3) * k, rand(0.5, 4) * k, rand(-3, 3) * k), life: type === 'spark' ? rand(0.25, 0.8) : rand(0.6, 1.2) }); }
  };

  // shatter: the object comes apart into pieces of itself (smaller near the hit), plus a little grit. Reports via onBreak.
  const MAXFR = { low: 8, medium: 14, high: 18 };
  api.remove = it => remove(it);
  api.shatter = (it, dir, force, fromHit, hitPoint, chunky, cut) => { // cut: a world-space plane normal for a clean two-piece slice // chunky: a sledgehammer knocks it into fewer, bigger pieces
    if (it.dead) return; if (api.silly) chunky = true; // silly physics: big cartoon chunks
    if (it.boss) { if (!fromHit) it.hp -= Math.max(1, force * 0.4); if (it.hp > 0) { api.onBossHit?.(it); return; } } // bosses wear down; only the last blow breaks them
    const d = it.def, p = it.body.position, vel = it.fixed ? V(0, 0, 0) : it.body.velocity, root = it.mesh;
    let made = 0;
    try {
      root.updateMatrixWorld(true);
      const hitW = hitPoint ? hitPoint.clone() : new THREE.Vector3(p.x - dir.x * d.size * 0.3, p.y, p.z - dir.z * d.size * 0.3);
      const frags = fracture(root, root.worldToLocal(hitW.clone()), cut ? 1 : (d.size > 0.45 ? 4 : 3) - (S.quality === 'low' ? 1 : 0) - (chunky || SOFT[d.kind] ? 1 : 0), ds, cut && cut.clone().transformDirection(root.matrixWorld.clone().invert()), INNER[d.kind]?.(it.color), fine && !cut && d.kind).slice(0, MAXFR[S.quality] || 10);
      const total = frags.reduce((a, f) => a + f.half.x * f.half.y * f.half.z, 0) || 1, q = root.getWorldQuaternion(new THREE.Quaternion()), sc = root.getWorldScale(new THREE.Vector3());
      for (const f of frags) {
        const w = root.localToWorld(f.centroid.clone()), out = w.clone().sub(hitW), dist = out.length() || 0.01; out.multiplyScalar(1 / dist);
        f.group.position.copy(w); f.group.quaternion.copy(q); f.group.scale.copy(sc); S.outline(f.group, 1.04); scene.add(f.group);
        const hx = Math.max(0.012, f.half.x * sc.x), hy = Math.max(0.012, f.half.y * sc.y), hz = Math.max(0.012, f.half.z * sc.z);
        const body = new CANNON.Body({ mass: Math.max(0.03, (d.mass || d.size * 2) * f.half.x * f.half.y * f.half.z / total), shape: boxS(hx, hy, hz), position: V(w.x, w.y, w.z) });
        body.quaternion.set(q.x, q.y, q.z, q.w);
        const near = 1 / (0.35 + dist / Math.max(0.1, d.size)), k = force * rand(0.45, 1) * Math.min(1.6, near);
        body.velocity.set(vel.x + dir.x * k + out.x * (1 + force * 0.3) + rand(-0.6, 0.6), vel.y + dir.y * k + out.y * (1 + force * 0.2) + rand(0.4, 2.2), vel.z + dir.z * k + out.z * (1 + force * 0.3) + rand(-0.6, 0.6));
        body.angularVelocity.set(rand(-9, 9), rand(-9, 9), rand(-9, 9));
        body.sleepSpeedLimit = 0.3; body.sleepTimeLimit = 0.4; body.linearDamping = 0.05; body.angularDamping = 0.1;
        body.addEventListener('collide', e => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v > 1.2) onClink(d.kind, Math.min(1, v / 6), body.position, Math.max(hx, hy, hz) * 2); });
        world.addBody(body); api.chunks.push({ mesh: f.group, body, kind: d.kind, own: true, color: it.color }); made++;
      }
    } catch (e) { console.warn('fracture failed, using plain shards', e); }
    remove(it);
    const n = Math.round((SHARD[d.kind].n + d.size * 8) * (d.shards || 1) * (made ? 0.4 : 1) * (chunky ? 0.5 : 1) * (cut ? 0.15 : 1));
    const map = d.kind === 'photo' ? api.photo : null;
    for (let i = 0; i < n; i++) {
      const col = d.kind === 'electronics' ? pick([it.color, it.color, 0x222233, 0x1fae5b, 0xcfcfd8]) : (Math.random() < 0.85 ? it.color : 0xffffff);
      api.shard(d.kind, Math.min(0.35, d.size) * (made ? rand(0.05, 0.13) : rand(0.1, 0.26)), col, p, vel, dir, force, Math.min(d.size, 1), map);
    }
    trim();
    const up = { x: dir.x * 0.5, y: 0.7, z: dir.z * 0.5 };
    if (d.kind === 'fabric') { api.flutter(it.key === 'pillow' ? 'feather' : 'fluff', p, it.key === 'pillow' ? 70 : 34, 0xffffff, 1.7, up); if (it.key === 'pillow') api.flutter('fluff', p, 8, 0xffffff, 1.2, up); }
    if (it.key === 'papers') api.flutter('sheet', p, 22, 0xffffff, 1.9, up); if (it.key === 'cardbox') api.flutter('fluff', p, 10, 0xffffff, 1.3, up);
    if (d.kind === 'glass') api.sparks_(p, 26, 0xffffff, 'grit');
    if (d.kind === 'electronics') api.sparks_(p, 14, 0xffc531);
    if (d.kind === 'stone') api.sparks_(p, 24, 0xb8b0a8, 'grit');
    if (d.kind === 'ceramic') api.sparks_(p, 14, 0xe6dccb, 'grit');
    if (d.kind === 'wood') api.sparks_(p, 14, 0xd8b484, 'grit');
    onBreak(it, fromHit);
  };

  api.flush = () => {
    while (api.queue.length) { const [it, v, chip] = api.queue.shift(); if (chip) { it.queued = false; if (api.chip(it, chip)) api.onChip?.(it, chip); continue; } const bv = it.body.velocity;
      api.shatter(it, new THREE.Vector3(bv.x, Math.abs(bv.y), bv.z).normalize(), Math.min(v * 0.3, 4), false); }
    api.list = api.list.filter(it => { if (!it.dead && it.body.position.y < -3) remove(it); return !it.dead; });
  };

  api.sync = dt => {
    if (bits.length) drift(Math.min(dt, 0.05));
    const lost = b => !Number.isFinite(b.position.x + b.position.y + b.position.z + b.velocity.x + b.velocity.y + b.velocity.z); // a body the physics lost track of would throw on every sound and hit: take it out
    for (const it of api.list) if (!it.dead && lost(it.body)) remove(it);
    for (let i = api.chunks.length - 1; i >= 0; i--) if (lost(api.chunks[i].body)) { world.removeBody(api.chunks[i].body); scene.remove(api.chunks[i].mesh); api.chunks.splice(i, 1); }
    for (const it of api.list) {
      if (it.sq0) { const h = Math.min(dt, 0.03); it.sqV += (-520 * it.sq - (it.def.kind === 'paper' ? 40 : 17) * it.sqV) * h; it.sq = Math.max(-0.2, Math.min(0.55, it.sq + it.sqV * h)); const a = 1 - it.sq, b = 1 + it.sq * 0.38; it.mesh.scale.set(it.sq0.x * (it.sqA === 0 ? a : b), it.sq0.y * (it.sqA === 1 ? a : b), it.sq0.z * (it.sqA === 2 ? a : b)); if (Math.abs(it.sq) + Math.abs(it.sqV) < 0.004) { it.mesh.scale.copy(it.sq0); it.sq0 = null; it.sq = it.sqV = 0; } } // give, then spring back
      if (!it.fixed) { it.mesh.position.copy(it.body.interpolatedPosition); it.mesh.quaternion.copy(it.body.interpolatedQuaternion); }
      if (it.pop > 0) { it.pop = Math.max(0, it.pop - dt * 6); if (!S.realistic && !it.sq0 && !SOFT[it.def.kind]) it.mesh.scale.setScalar(1 + it.pop * (it.fixed ? 0.04 : 0.15)); else if (it.fixed) { it.mesh.quaternion.copy(it.body.quaternion); it.mesh.rotateX(Math.sin(it.pop * 22) * it.pop * 0.012); } } // cartoon squash, or a shudder
    }
    for (const c of api.chunks) { c.mesh.position.copy(c.body.interpolatedPosition); c.mesh.quaternion.copy(c.body.interpolatedQuaternion); }
    api.sparks = api.sparks.filter(s => { s.life -= dt; s.v.y -= 9.8 * dt; const o = s.mesh; o.position.addScaledVector(s.v, dt);
      if (o.position.y < 0.006 && s.v.y < 0) { if (s.hops++ > 1 || s.type === 'drop') s.life = 0; else { o.position.y = 0.006; s.v.y *= -0.4; s.v.x *= 0.65; s.v.z *= 0.65; } }
      if (s.type === 'spark') { const sp = s.v.length(); o.lookAt(o.position.x + s.v.x, o.position.y + s.v.y, o.position.z + s.v.z); o.scale.set(1, 1, Math.max(0.012, sp * 0.022) * Math.min(1, s.life * 4)); } else o.rotation.x += dt * 10;
      if (s.life <= 0) { scene.remove(o); return false; } return true; });
  };
  return api;
}
