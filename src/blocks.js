// The city's buildings and street furniture, made by rules (Realistic only; Stylized keeps its plain blocks).
// A building picks a kind (brick, stone, flats, office, tower), gets its floors, and the kind's rules hang the parts on it.
// Parts are one box and one cylinder shape drawn thousands of times in batches, one batch per city block, and only blocks near you are drawn.
import * as THREE from 'three';
import { canvasTex } from './style.js?v=44';
import { foliage } from './props.js?v=44';

const rand = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)], FL = 3.2, WALK = 0.15;

// ---- windows: a 4x4 sheet per kind for the frames, plus a mask that says where the glass is. Every glass pixel looks into a made-up room
const SHEETS = {
  sash: (g, c, G) => { for (const x of [13, 74]) { G.frame(x, 26, 41, 76, '#e8e2d4', 4); G.glass(x + 4, 30, 33, 68); G.bar(x + 2, 62, 37, 5, '#e8e2d4'); G.bar(x + 19, 30, 3, 68, '#e8e2d4'); } },
  tall: (g, c, G) => { G.frame(36, 16, 56, 92, '#3a3430', 5); G.glass(41, 21, 46, 82); G.bar(62, 21, 4, 82, '#3a3430'); G.bar(41, 44, 46, 4, '#3a3430'); G.bar(41, 74, 46, 3, '#3a3430'); },
  door: (g, c, G) => { G.frame(16, 22, 96, 106, '#d8d8d4', 4); G.glass(20, 26, 88, 100); G.bar(61, 26, 6, 100, '#d8d8d4'); G.bar(20, 42, 88, 3, '#d8d8d4'); },
  strip: (g, c, G) => { G.frame(0, 30, 128, 66, '#2a2c30', 4); G.glass(0, 34, 128, 58); for (const x of [0, 42, 84, 125]) G.bar(x, 34, 3, 58, '#2a2c30'); },
  curtain: (g, c, G) => { g.fillStyle = '#26343e'; g.fillRect(0, 0, 128, 128); G.glass(0, 0, 128, 104); g.fillStyle = '#1c2830'; g.fillRect(0, 104, 128, 24); for (const x of [0, 62, 125]) G.bar(x, 0, 3, 128, '#8a949a'); G.bar(0, 102, 128, 3, '#8a949a'); },
  ground: (g, c, G) => { const k = ['WDWS', 'SWDB', 'WWDB', 'BSWD'][c >> 2][c & 3];
    if (k === 'W') { G.frame(6, 12, 116, 96, '#1e2024', 5); G.glass(11, 17, 106, 78); G.bar(62, 17, 4, 78, '#1e2024'); g.fillStyle = '#2c3034'; g.fillRect(6, 98, 116, 30); }
    if (k === 'D') { G.frame(26, 8, 76, 120, '#2a2420', 6); G.glass(33, 34, 28, 74); G.glass(67, 34, 28, 74); G.glass(33, 14, 62, 14); g.fillStyle = '#c8a860'; g.fillRect(58, 74, 3, 12); g.fillRect(67, 74, 3, 12); }
    if (k === 'S') { g.fillStyle = '#5c6268'; g.fillRect(8, 14, 112, 114); for (let y = 14; y < 128; y += 5) { g.fillStyle = 'rgba(20,22,26,.55)'; g.fillRect(8, y, 112, 1.6); g.fillStyle = 'rgba(255,255,255,.10)'; g.fillRect(8, y + 2, 112, 1); }
      g.save(); g.translate(64, 78); g.rotate(-0.1); g.font = '900 34px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = '#1a1420'; g.fillStyle = ['#e85a8a', '#4ac0b0', '#f0b030', '#8a6ae0'][c >> 2]; const w = ['ZAP', 'KOZE', 'RUIN', 'OHNO'][c >> 2]; g.strokeText(w, 0, 0); g.fillText(w, 0, 0); g.restore(); g.fillStyle = '#3a3e42'; g.fillRect(4, 8, 120, 9); }
    if (k === 'B') for (const [x, y, w, h, col] of [[24, 40, 34, 48, '#d8c8a0'], [62, 34, 36, 52, '#b84a3a'], [40, 78, 30, 40, '#4a7a9a']]) { g.fillStyle = col; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(20,18,16,.7)'; for (let i = 0; i < 4; i++) g.fillRect(x + 4, y + 6 + i * 9, w - 8 - i * 4, i ? 2.5 : 5); } },
};
function sheet(kind, lit) { // lit: phones get painted lights instead of rooms
  const run = mask => canvasTex(512, 512, g => { g.clearRect(0, 0, 512, 512); if (mask) { g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); }
    for (let c = 0; c < 16; c++) { g.save(); g.translate((c & 3) * 128, (c >> 2) * 128); g.beginPath(); g.rect(0, 0, 128, 128); g.clip();
      SHEETS[kind](g, c, mask ? { frame() {}, bar(x, y, w, h) { g.fillStyle = '#000'; g.fillRect(x, y, w, h); }, glass(x, y, w, h) { g.fillStyle = lit ? lit[c] : '#fff'; g.fillRect(x, y, w, h); } }
        : { frame(x, y, w, h, col) { g.fillStyle = 'rgba(12,10,9,.75)'; g.fillRect(x - 2, y - 2, w + 4, h + 4); g.fillStyle = col; g.fillRect(x, y, w, h); }, bar(x, y, w, h, col) { g.fillStyle = col; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y + h - 1, w, 1); }, glass(x, y, w, h) { const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#50687e'); gr.addColorStop(1, '#1a222c'); g.fillStyle = gr; g.fillRect(x, y, w, h); } });
      if (mask) { g.globalCompositeOperation = 'source-over'; } g.restore(); } });
  const t = [run(false), run(true)]; for (const x of t) { x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; } t[1].colorSpace = lit ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t;
}
const ROOMS = { uNight: { value: 0 }, uSky: { value: new THREE.Color(0x9ab0c8) }, uClock: { value: 0 } };
function roomCompile(sh) {
  Object.assign(sh.uniforms, ROOMS);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    uniform float uNight, uClock; uniform vec3 uSky; vec3 inRoom; float gM;
    float rh(vec2 p){ p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 43.7); }`)
    .replace('#include <map_fragment>', `#include <map_fragment>
    { vec2 cq = vMapUv * 4.0, id = floor(cq), f = fract(cq); gM = texture2D(emissiveMap, vEmissiveMapUv).r; inRoom = vec3(0.0); float fuzz = clamp(max(fwidth(cq.x), fwidth(cq.y)) * 2.5 - 0.15, 0.0, 1.0);
      if (gM > 0.004) { // only glass has a room behind it, and only near enough to see it
      vec3 n = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz), e = normalize((vec4(-vViewPosition, 0.0) * viewMatrix).xyz);
      float a = rh(id), b = rh(id + 17.3), k = rh(id + 73.1), on = step(1.0 - 0.52 * uNight - 0.08, k); vec3 lamp = b > 0.75 ? vec3(0.75, 0.9, 1.0) : vec3(1.0, 0.74, 0.42), wall = a < 0.3 ? vec3(0.78, 0.7, 0.58) : a < 0.55 ? vec3(0.62, 0.68, 0.7) : a < 0.8 ? vec3(0.82, 0.8, 0.76) : vec3(0.6, 0.42, 0.34), r = wall * (uSky * (1.0 - uNight) * 0.16 + on * lamp * 0.42);
      if (fuzz < 1.0) { vec3 d = vec3(dot(e, vec3(n.z, 0.0, -n.x)), e.y, max(-dot(e, n), 0.06)); d.xy += vec2(1e-4);
      vec3 size = vec3(4.0, ${FL}, 4.4), p = vec3(f * size.xy, 0.0), tt = (step(vec3(0.0), d) * size - p) / d; float t = min(tt.x, min(tt.y, tt.z)); vec3 h = p + d * t;
      float c = rh(id + 41.9); vec3 col = wall;
      if (t == tt.z) { col *= 0.85; vec2 q = h.xy - vec2(0.7 + b * 2.0, 1.1); if (q.x > 0.0 && q.x < 0.8 && q.y > 0.0 && q.y < 0.7) col = vec3(0.25 + c * 0.4, 0.3, 0.4 - b * 0.2); if (h.x > 3.0 && h.x < 3.8 && h.y < 2.1 && c > 0.5) col = vec3(0.3, 0.2, 0.13); }
      else if (t == tt.x) col *= 0.66; else col = d.y < 0.0 ? vec3(0.34, 0.24, 0.16) : vec3(0.8);
      vec3 q = p + d * (2.7 / d.z); if (q.z < h.z && q.y < 0.95 && q.y > 0.0 && q.x > 0.4 + b && q.x < 2.0 + b) { col = mix(vec3(0.22, 0.2, 0.24), vec3(0.45, 0.25, 0.2), c); h = q; } // a sofa or a desk
      float deep = 1.0 - h.z / 5.2; vec3 l2 = vec3(2.0, 2.9, 2.2) - h;
      vec3 light = uSky * (1.0 - uNight) * (0.1 + 0.42 * deep * deep) + on * lamp * (0.32 + 0.9 / (0.8 + dot(l2, l2))) * mix(0.5, 1.25, uNight);
      if (a > 0.93 && uNight > 0.4) light += vec3(0.2, 0.35, 0.7) * (0.45 + 0.4 * sin(uClock * 7.0 + a * 90.0) * sin(uClock * 3.1)); // somebody is watching TV
      vec3 near = col * light; q = p + d * (0.14 / d.z); float cur = c * 0.34, drop = b * b * 0.75; // curtains and blinds, just behind the glass
      if (abs(f.x + d.x * 0.03 - 0.5) > 0.5 - cur * 0.5 || q.y / size.y > 1.0 - drop * 0.8) near = (0.5 + 0.12 * sin(q.x * 38.0)) * mix(vec3(0.9, 0.86, 0.78), wall, 0.4) * (uSky * (1.0 - uNight) * 0.6 + on * lamp * 0.38);
      r = mix(near, r, fuzz); }
      vec3 m = reflect(e, n); float fr = 0.07 + 0.93 * pow(1.0 - clamp(-dot(e, n), 0.0, 1.0), 4.0), roofs = 0.18 + 0.3 * rh(vec2(floor(atan(m.x, m.z) * 5.0), 3.0));
      #ifdef MIRRORED
      fr = max(fr, 0.42);
      #endif
      inRoom = mix(r, uSky * mix(0.3, 1.0, smoothstep(roofs, roofs + 0.04, m.y)), fr); diffuseColor.rgb *= 1.0 - gM; diffuseColor.a = max(diffuseColor.a, gM); } }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(0.7, 0.12, gM);')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = inRoom * gM;');
}

export function makeBlocks({ scene, S, K, merge }) {
  const LOW = S.quality === 'low', B = {}, mats = {}, batches = new Map(), blinkers = [];
  const LIGHTS = Array.from({ length: 16 }, () => Math.random() < 0.4 ? pick(['#ffd890', '#ffce80', '#bfe0ff']) : '#000');
  const glass = kind => mats[kind] ||= (() => { const [map, mask] = sheet(kind, LOW && LIGHTS), m = new THREE.MeshStandardMaterial({ map, emissiveMap: mask, emissive: 0xffffff, emissiveIntensity: LOW ? 0 : 1, alphaTest: 0.5, roughness: 0.3, envMapIntensity: S.envI * 0.6, polygonOffset: true, polygonOffsetFactor: -1 });
    if (!LOW) { m.onBeforeCompile = roomCompile; if (kind === 'curtain') m.defines = { ...m.defines, MIRRORED: 1 }; m.customProgramCacheKey = () => 'room' + (kind === 'curtain'); } return m; })();
  // ---- parts in batches
  const paint = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, envMapIntensity: S.envI }), box = new THREE.BoxGeometry(1, 1, 1), tube = new THREE.CylinderGeometry(0.5, 0.5, 1, 10), cone = new THREE.CylinderGeometry(0.04, 0.5, 1, 14);
  const o = new THREE.Object3D(); o.rotation.order = 'YXZ'; const C = new THREE.Color();
  const part = (geo, w, h, d, x, y, z, col, ry = 0, rx = 0, rz = 0, mat = paint, far = 95) => { const size = Math.max(w, d) > 1.1 && h > 0.12 ? 2 : Math.max(Math.min(w, h), Math.min(w, d), Math.min(h, d)) < 0.07 ? 0 : 1, big = size === 2, k = `${Math.floor(x / 50)},${Math.floor(z / 50)},${geo.uuid},${mat.uuid},${size}`;
    if (!batches.has(k)) batches.set(k, { geo, mat, big, far: far > 95 ? far : [48, 72, 105][size], m: [], c: [] }); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(w, h, d); o.updateMatrix(); const b = batches.get(k); b.m.push(o.matrix.clone()); b.c.push(C.set(col).clone()); };
  const face = (x, z, w, d, nx, nz) => { const ry = Math.atan2(nx, nz), half = nx ? w / 2 : d / 2, len = nx ? d : w; // hang things on a wall: u along it, y up, out from it
    const f = { len, ry, nx, nz, put: (u, y, out, bw, bh, bd, col, o2 = {}) => part(o2.geo || box, bw, bh, bd, x + nx * (half + out) + nz * u, WALK + y, z + nz * (half + out) - nx * u, col, ry, o2.rx, o2.rz),
      glaze: (kind, u, y, bw, bh, cols, rows) => { const g = new THREE.PlaneGeometry(bw, bh), uv = g.attributes.uv, i = Math.floor(rand(0, 40)), j = Math.floor(rand(0, 40)); for (let n = 0; n < 4; n++) uv.setXY(n, (i + uv.getX(n) * cols) / 4, (j + uv.getY(n) * rows) / 4);
        const m = new THREE.Mesh(g, glass(kind)); m.position.set(x + nx * (half + 0.025) + nz * u, WALK + y + bh / 2, z + nz * (half + 0.025) - nx * u); m.rotation.y = ry; m.receiveShadow = true; scene.add(m); merge.push(m); } }; return f; };

  // ---- the kinds
  const stone = 0xb9b0a0, iron = 0x24262a;
  const KINDS = {
    brick: { skins: [['brick'], ['brick', 0xc8a890], ['brick', 0x9a8078]], win: 'sash',
      trim(f, cw, cols, rows, H, B) { const t = B.tint; f.put(0, 4, 0.06, f.len + 0.12, 0.26, 0.16, t); f.put(0, H - 0.5, 0.12, f.len + 0.3, 0.3, 0.28, t); f.put(0, H - 0.12, 0.24, f.len + 0.6, 0.34, 0.52, t); for (let u = -f.len / 2 + 0.4; u < f.len / 2; u += 0.8) f.put(u, H - 0.42, 0.24, 0.2, 0.26, 0.4, t);
        for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) for (const s of [-0.235, 0.24]) { const u = (c + 0.5 - cols / 2 + s) * cw, y = 4 + r * FL; f.put(u, y + 0.6, 0.08, cw * 0.38, 0.1, 0.2, t); f.put(u, y + 2.62, 0.04, cw * 0.38, 0.22, 0.1, t); }
        if (rows > 1 && f.i === B.escape) { const u = (Math.floor(cols / 2) + 0.5 - cols / 2) * cw; for (let r = 0; r < rows; r++) { const y = 4.35 + r * FL; f.put(u, y, 0.62, 3, 0.06, 1.15, iron); for (const h of [0.5, 1]) { f.put(u, y + h, 1.18, 3, 0.05, 0.05, iron); for (const s of [-1.5, 1.5]) f.put(u + s, y + h, 0.62, 0.05, 0.05, 1.15, iron); } for (let p = -1.5; p <= 1.5; p += 0.5) f.put(u + p, y + 0.5, 1.18, 0.035, 1, 0.035, iron);
          if (r < rows - 1) { const s = r % 2 ? 1 : -1, a = Math.atan2(FL, 2.2), L = Math.hypot(FL, 2.2); for (const w of [0.6, 1.0]) f.put(u, y + FL / 2, w, L, 0.1, 0.04, iron, { rz: s * a }); for (let k = 1; k < 9; k++) f.put(u + s * (k / 9 - 0.5) * 2.2, y + k / 9 * FL, 0.8, 0.26, 0.03, 0.4, iron); } } } },
      roof(b, H) { if (Math.random() < 0.7) { const x = b.x + rand(-2.5, 2.5), z = b.z + rand(-2.5, 2.5); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) part(box, 0.14, 2.4, 0.14, x + a, WALK + H + 1.5, z + c, iron); part(tube, 3, 2.8, 3, x, WALK + H + 4, z, 0x7a5a3c); for (const y of [3, 4, 5]) part(tube, 3.06, 0.08, 3.06, x, WALK + H + y, z, iron); part(cone, 3.3, 1.1, 3.3, x, WALK + H + 5.9, z, 0x4a4038); } } },
    stone: { skins: [['concreteFloor', 0xd8cfbc], ['plaster', 0xe2d6bc], ['concreteFloor', 0xc8b8a0]], win: 'tall',
      trim(f, cw, cols, rows, H, B) { const t = B.tint; for (let c = 0; c <= cols; c++) f.put((c - cols / 2) * cw * 0.985, 4 + rows * FL / 2, 0.08, 0.5, rows * FL, 0.2, t); f.put(0, 3.95, 0.12, f.len + 0.24, 0.42, 0.3, t); f.put(0, H - 0.35, 0.2, f.len + 0.5, 0.5, 0.44, t); f.put(0, H + 0.02, 0.36, f.len + 0.84, 0.26, 0.76, t); for (let u = -f.len / 2 + 0.3; u < f.len / 2; u += 1.05) f.put(u, H - 0.28, 0.42, 0.22, 0.4, 0.5, t);
        for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { const u = (c + 0.5 - cols / 2) * cw, y = 4 + r * FL; f.put(u, y + 0.42, 0.1, cw * 0.52, 0.14, 0.26, t); f.put(u, y + 2.92, 0.12, cw * 0.54, 0.16, 0.3, t); if (r === 0 || r === rows - 1) f.put(u, y + 2.7, 0.06, cw * 0.46, 0.28, 0.12, t); if (r === 1) { f.put(u, y + 0.36, 0.45, cw * 0.62, 0.12, 0.8, t); f.put(u, y + 1.25, 0.82, cw * 0.6, 0.05, 0.05, iron); for (let p = -4; p <= 4; p++) f.put(u + p * cw * 0.073, y + 0.82, 0.82, 0.035, 0.85, 0.035, iron); } }
        if (rows > 4) f.put(0, 4 + (rows - 1) * FL, 0.12, f.len + 0.2, 0.2, 0.26, t); },
      roof(b, H) { const g = new THREE.CylinderGeometry(0.5 * Math.SQRT2 * 0.8, 0.5 * Math.SQRT2, 1, 4, 1).rotateY(Math.PI / 4), m = new THREE.Mesh(g.toNonIndexed(), mats.slate ||= new THREE.MeshStandardMaterial({ color: 0x3e464e, roughness: 0.6, flatShading: true, envMapIntensity: S.envI })); m.geometry.computeVertexNormals(); m.scale.set(b.w - 0.4, 2.6, b.d - 0.4); m.position.set(b.x, WALK + H + 1.6, b.z); m.castShadow = true; scene.add(m); merge.push(m);
        for (const f of b.faces) for (let c = 0; c < b.cols; c++) { const u = (c + 0.5 - b.cols / 2) * f.len / b.cols; f.put(u, H + 1.5, -0.65, 1.3, 1.9, 1.2, stone); f.put(u, H + 1.5, -0.03, 0.85, 1.25, 0.06, 0x1c2630); f.put(u, H + 2.52, -0.6, 1.55, 0.16, 1.4, 0x3e464e); } for (const s of [-1, 1]) part(box, 0.9, 2.6, 1.6, b.x + s * b.w * 0.36, WALK + H + 3.2, b.z + rand(-2, 2), 0x8a5a48); } },
    flats: { skins: [['plaster', 0xe6e0d2], ['plaster', 0xd8b8a0], ['plaster', 0xb8c8c4], ['blockWall', 0xc8c0b4]], win: 'door',
      trim(f, cw, cols, rows, H, B) { for (let r = 0; r < rows; r++) { const y = 4 + r * FL; f.put(0, y + 0.02, 0.03, f.len + 0.06, 0.24, 0.1, B.tint); for (let c = 0; c < cols; c++) { const u = (c + 0.5 - cols / 2) * cw;
          if ((c + f.i) % 2 === 0) { f.put(u, y + 0.02, 0.7, cw * 0.92, 0.2, 1.4, 0xb8b4ac); if (B.solid) { f.put(u, y + 0.62, 1.36, cw * 0.92, 1, 0.07, B.accent); for (const s of [-0.46, 0.46]) f.put(u + s * cw, y + 0.62, 0.7, 0.07, 1, 1.36, B.accent); }
            else { f.put(u, y + 1.12, 1.36, cw * 0.92, 0.06, 0.06, iron); for (const s of [-0.46, 0.46]) f.put(u + s * cw, y + 1.12, 0.7, 0.05, 0.05, 1.36, iron); for (let p = 0; p <= 12; p++) f.put(u + (p / 12 - 0.5) * cw * 0.92, y + 0.6, 1.36, 0.03, 1, 0.03, iron); }
            if (Math.random() < 0.3) f.put(u + rand(-1.2, 1.2), y + 0.5, 0.95, 0.5, 0.75, 0.5, pick([0x4a7a34, 0x3f6a2a, 0xa85a3a, 0xe8e0d0])); if (Math.random() < 0.25) f.put(u + rand(-0.6, 0.6), y + 1.55, 1.3, 1.0, 0.8, 0.03, pick([0xd8e0e8, 0xc85a5a, 0x5a7ac8, 0xe8d080])); }
          else { for (const h of [0.35, 0.95]) f.put(u, y + h, 0.12, cw * 0.72, 0.05, 0.05, iron); if (Math.random() < 0.55) { f.put(u + cw * 0.44, y + 1.0, 0.24, 0.8, 0.56, 0.34, 0xd8d8d4); f.put(u + cw * 0.44, y + 1.0, 0.415, 0.44, 0.44, 0.02, 0x3a3e42); } } } } f.put(0, H - 0.05, 0.1, f.len + 0.3, 0.4, 0.3, B.tint); },
      roof(b, H) { part(box, 3.2, 2.6, 3.2, b.x, WALK + H + 1.6, b.z, 0xc8c0b4); for (let i = 0; i < 4; i++) { const x = b.x + rand(-5, 5), z = b.z + rand(-5, 5), h = rand(1.8, 3.4); part(tube, 0.06, h, 0.06, x, WALK + H + h / 2, z, iron); for (let k = 0; k < 4; k++) part(box, 1.1 - k * 0.2, 0.03, 0.03, x, WALK + H + h - k * 0.25, z, iron, 0.6); } } },
    office: { skins: [['concreteFloor', 0xb4aea4], ['blockWall', 0xc4beb4], ['plaster', 0xa8a498]], win: 'strip',
      trim(f, cw, cols, rows, H, B) { for (let r = 0; r < rows; r++) f.put(0, 4 + r * FL + 2.55, 0.26, f.len + 0.2, 0.1, 0.55, B.tint); for (let c = 0; c <= cols; c++) f.put((c - cols / 2) * cw * 0.985, 4 + (H - 4) / 2, 0.17, 0.34, H - 4, 0.36, B.tint); f.put(0, 3.95, 0.3, f.len + 0.6, 0.5, 0.62, B.tint); f.put(0, H, 0.2, f.len + 0.44, 0.7, 0.44, B.tint); },
      roof(b, H) { part(box, b.w * 0.5, 2.8, b.d * 0.45, b.x, WALK + H + 1.7, b.z, 0x8a8880); for (let i = 0; i < 3; i++) { const x = b.x + (i - 1) * 3.2, z = b.z + b.d * 0.33; part(box, 2, 1.2, 1.8, x, WALK + H + 1, z, 0xb0b4b4); part(tube, 1.4, 0.2, 1.4, x, WALK + H + 1.7, z, iron); } } },
    tower: { skins: [['concreteFloor', 0x5a6268], ['concreteFloor', 0x4a5058]], win: 'curtain', full: true,
      trim(f, cw, cols, rows, H, B) { for (let c = 0; c <= cols; c++) f.put((c - cols / 2) * cw * 0.995, 4 + rows * FL / 2, 0.12, 0.16, rows * FL, 0.26, B.tint); f.put(0, 3.9, 0.7, f.len + 0.2, 0.22, 1.5, 0x2c3238); f.put(0, H - 0.2, 0.1, f.len + 0.24, 0.9, 0.24, B.tint); },
      roof(b, H) { part(box, b.w * 0.55, 3, b.d * 0.55, b.x, WALK + H + 1.7, b.z, 0x6a747a); const h = rand(7, 13); part(tube, 0.22, h, 0.22, b.x, WALK + H + 3 + h / 2, b.z, 0xc8ccd0, 0, 0, 0, paint, 400); blinkers.push([b.x, WALK + H + 3 + h, b.z]); } },
  };
  let bag = [];
  B.kind = floors => { const ok = floors >= 9 ? ['tower', 'office', 'tower', 'stone'] : floors >= 5 ? ['brick', 'stone', 'flats', 'office', 'flats', 'brick'] : ['brick', 'stone', 'flats', 'brick']; if (!bag.some(k => ok.includes(k))) bag = bag.concat(ok).sort(() => Math.random() - 0.5); return bag.splice(bag.findIndex(k => ok.includes(k)), 1)[0]; }; // draws from a shuffled bag, so neighbours differ
  B.skin = kind => { const s = pick(KINDS[kind].skins); return S.surface(s[0], 6, 8, s[1]); };
  // b: { x, z, w, d, floors, kind, street: [[nx, nz], ...] the walls people see up close, shop: the one with the shop in the middle, or null }
  B.raise = b => {
    const T = KINDS[b.kind]; b.tint = b.kind === 'tower' ? pick([0x9aa4aa, 0x6a747a, 0xb09a78]) : pick([stone, 0xd8d0c0, 0xa89a88]); b.accent = pick([0xc86a4a, 0x4a7a8a, 0xd8a840, 0x6a8a5a, 0xe8e4dc]); b.solid = Math.random() < 0.5; b.escape = Math.floor(rand(0, 2));
    const tiers = b.kind === 'tower' && b.floors > 10 || b.kind === 'stone' && b.floors > 8 ? [[1, Math.ceil(b.floors * 0.6)], [0.74, b.floors - Math.ceil(b.floors * 0.6)]] : [[1, b.floors]]; let y0 = 4, H = 0;
    for (const [k, fl] of tiers) { const w = b.w * k, d = b.d * k, rows = y0 === 4 ? fl - 1 : fl; H = y0 + rows * FL + (rows ? 0.6 : 0);
      if (k < 1) { const m = K.box(w, H - y0, d, b.skin, b.x, WALK + (H + y0) / 2, b.z, { cast: true, phys: false }); merge.push(m); }
      b.faces = []; b.cols = Math.max(1, Math.round((w - 0.8) / 4));
      if (rows > 0) [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([nx, nz]) => { const f = face(b.x, b.z, w, d, nx, nz), cols = Math.max(1, Math.round((f.len - 0.8) / 4)), run = T.full ? f.len : f.len - 0.6, i = b.street.findIndex(s => s[0] === nx && s[1] === nz); f.i = i;
        f.glaze(T.win, 0, y0, run, rows * FL, cols, rows); if (i >= 0) { b.faces.push(f); if (!LOW) { f.put2 = f.put; f.put = (u, y, ...r) => f.put2(u, y + y0 - 4, ...r); T.trim(f, run / cols, cols, rows, H - y0 + 4, b); f.put = f.put2; } else f.put(0, H - 0.1, 0.15, f.len + 0.4, 0.4, 0.4, b.tint); } });
      y0 = H; }
    merge.push(K.box(b.w * tiers.at(-1)[0] + 0.3, 0.4, b.d * tiers.at(-1)[0] + 0.3, S.mat('stone', 0x8a8580), b.x, WALK + H + 0.2, b.z, { phys: false }));
    if (tiers.length > 1) { const h1 = 4 + (tiers[0][1] - 1) * FL + 0.8; merge.push(K.box(b.w + 0.3, 0.4, b.d + 0.3, S.mat('stone', 0x8a8580), b.x, WALK + h1, b.z, { phys: false })); }
    if (b.floors > 1 && !LOW) T.roof({ ...b, w: b.w * tiers.at(-1)[0], d: b.d * tiers.at(-1)[0] }, H);
    // the ground floor: shop windows, doors, shutters and posters, under a painted band
    for (const [nx, nz] of b.street) { const f = face(b.x, b.z, b.w, b.d, nx, nz), shop = b.shop && b.shop[0] === nx && b.shop[1] === nz, col = pick([0x2a3a4a, 0x6a2a2a, 0x2a4a3a, 0x3a3430, 0x8a6a3a, 0x20242a]);
      const spans = shop ? [[-(f.len / 2 + 2.3) / 2, f.len / 2 - 2.7, 1], [(f.len / 2 + 2.3) / 2, f.len / 2 - 2.7, 1]] : [[0, f.len - 0.8, Math.round((f.len - 0.8) / 4)]];
      for (const [u, w, n] of spans) { f.glaze('ground', u, 0.05, w, 3.3, n, 1); if (LOW) continue; if (!shop) f.put(u, 3.5, 0.1, w, 0.42, 0.18, col);
        for (let c = 0; c < n; c++) if (Math.random() < 0.45) { const a = u + (c + 0.5 - n / 2) * w / n, cw = w / n * 0.94, s = pick([0xb83a3a, 0x2a6a5a, 0xd8a030, 0x3a5a9a, 0xe0d8c8]); for (let k = 0; k < 6; k++) f.put(a + (k - 2.5) * cw / 6, 3.05, 0.55, cw / 6, 0.05, 1.2, k % 2 ? 0xf0ece0 : s, { rx: 0.42 }); } }
      if (!LOW) { f.put(0, 0.2, 0.05, f.len + 0.1, 0.42, 0.12, 0x5a5650); for (const s of [-1, 1]) f.put(s * (f.len / 2 - 0.2), 1.95, 0.07, 0.42, 3.8, 0.16, b.tint); } }
  };
  // ---- the street: trees, benches, bins, bollards, kerbs, crossings
  const trunkM = S.mat('wood', 0x6a5240), crowns = []; const crown = () => { if (!crowns.length) for (let i = 0; i < 3; i++) { const m = foliage(scene, S, [[0, 0.1, 0, 1.75], [rand(-0.5, 0.5), 0.9, rand(-0.4, 0.4), 1.25]]); m.removeFromParent(); m.material.customDepthMaterial = null; crowns.push(m); } return pick(crowns); };
  B.tree = (x, z, k = 1) => { const c = crown(), s = k * rand(0.85, 1.15), h = 2.6 * s; part(tube, 0.26 * s, h, 0.26 * s, x, WALK + h / 2, z, 0x6a5240); for (const a of [0.5, 2.6, 4.6]) part(tube, 0.12 * s, 1.3 * s, 0.12 * s, x + Math.sin(a) * 0.3 * s, WALK + h + 0.3 * s, z + Math.cos(a) * 0.3 * s, 0x6a5240, a, 0.5); part(c.geometry, s, s, s, x, WALK + h + 1.1 * s, z, pick([0x8a9a78, 0x7a8f70, 0x95986a]), rand(0, 6.3), 0, 0, c.material, 130); K.obstacles.push([x - 0.25, x + 0.25, z - 0.25, z + 0.25]); };
  B.street = (cx, cz, half) => { // what stands along the four sides of a block
    const e = half - 0.75; for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const at = u => [cx + nx * e + nz * u, cz + nz * e - nx * u], ry = Math.atan2(nx, nz);
      part(box, half * 2 + 0.04, 0.2, 0.3, cx + nx * (half - 0.13), WALK - 0.08, cz + nz * (half - 0.13), 0xc4beb2, ry); // kerb
      for (const u of [-3.75, 3.75]) { const [x, z] = at(u); part(box, 1.2, 0.03, 1.2, x, WALK + 0.012, z, 0x2c2a28, ry); B.tree(x, z, 1.05); } if (LOW) continue;
      if (Math.random() < 0.7) { const [x, z] = at(0); for (const k of [-0.16, 0, 0.16]) part(box, 1.7, 0.05, 0.12, x + nx * k, WALK + 0.46, z + nz * k, 0x8a5a34, ry); for (const h of [0.66, 0.84]) part(box, 1.7, 0.12, 0.04, x + nx * 0.24, WALK + h, z + nz * 0.24, 0x8a5a34, ry); for (const s of [-0.7, 0.7]) part(box, 0.06, 0.46, 0.5, x + nz * s, WALK + 0.23, z - nx * s, iron, ry); }
      { const [x, z] = at(-1.6); part(tube, 0.46, 0.85, 0.46, x, WALK + 0.43, z, 0x2c4a3c); part(tube, 0.5, 0.06, 0.5, x, WALK + 0.88, z, iron); }
      for (const u of [-half + 1.1, -half + 2.4, half - 2.4, half - 1.1]) { const [x, z] = at(u); part(tube, 0.16, 0.85, 0.16, x, WALK + 0.42, z, 0x2a2c30); part(tube, 0.18, 0.08, 0.18, x, WALK + 0.72, z, 0xd8d8d0); }
      for (const u of [-14, -7, 7, 14]) { const [x, z] = at(u + 0.6); part(tube, 0.07, 1.05, 0.07, x, WALK + 0.52, z, 0x6a7076); part(box, 0.2, 0.34, 0.14, x, WALK + 1.2, z, 0x4a5258, ry); } } };
  B.crossing = (x, z, open) => { // zebra stripes and stop lines on each arm of a crossing; open: which arms exist
    const w = mats.white ||= new THREE.MeshStandardMaterial({ color: 0xd8d6cc, roughness: 0.8, envMapIntensity: S.envI, transparent: true, opacity: 0.82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const flat = (px, pz, a, b, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(a, b), w); m.position.set(px, 0.014, pz); m.rotation.set(-Math.PI / 2, 0, ry); m.receiveShadow = true; scene.add(m); merge.push(m); };
    for (const [nx, nz] of open) { const ry = nx ? Math.PI / 2 : 0; for (let u = -5; u <= 5; u += 1) flat(x + nx * 8 + nz * u, z + nz * 8 + nx * u, 0.5, 2.2, ry); const s = 3; flat(x + nx * 9.8 + nz * s, z + nz * 9.8 - nx * s, 5.6, 0.32, ry); } };
  B.done = () => {
    const list = []; for (const b of batches.values()) { const m = new THREE.InstancedMesh(b.geo, b.mat, b.m.length); b.m.forEach((x, i) => { m.setMatrixAt(i, x); m.setColorAt(i, b.c[i]); }); m.castShadow = b.big; m.receiveShadow = true; m.computeBoundingSphere(); m.userData.far = b.far; if (LOW) m.userData.far *= 0.6; scene.add(m); list.push(m); }
    const red = blinkers.length && new THREE.InstancedMesh(new THREE.SphereGeometry(0.35, 8, 6), S.mat('emissive', 0xff2010), blinkers.length); if (red) { blinkers.forEach((p, i) => red.setMatrixAt(i, new THREE.Matrix4().setPosition(...p))); red.frustumCulled = false; scene.add(red); }
    let wait = 0; return (t, dt, day, follow, sky) => { ROOMS.uNight.value = day.night; ROOMS.uSky.value.copy(sky).multiplyScalar(1.15 - 0.95 * day.night); ROOMS.uClock.value = t % 1000; if (LOW) for (const k in mats) if (mats[k].emissiveMap) mats[k].emissiveIntensity = day.night * 1.4;
      if (red) red.visible = day.night > 0.1 && t % 1.6 < 0.8; if ((wait -= dt) > 0) return; wait = 0.4;
      for (const m of list) { const s = m.boundingSphere; m.visible = Math.hypot(s.center.x - follow.x, s.center.z - follow.z) - s.radius * 0.7 < m.userData.far - 25; } };
  };
  return B;
}
