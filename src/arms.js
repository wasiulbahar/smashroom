// First-person arms: gloved hands that really close around what they hold, and the paths a swing follows.
// Everything here is in camera space: x right, y up, -z ahead.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const step = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); // a may be the larger end
  return k * k * (3 - 2 * k); };

// ---------- the hand (a right hand; the left is its mirror image)
// Rest pose: fingers point along -z, the palm faces -x, the index finger is on top (+y).
const FINGERS = [[0.033, -0.036, 0.98, 0.17], [0.011, -0.041, 1.08, 0.05], [-0.011, -0.037, 1.0, -0.07], [-0.032, -0.029, 0.8, -0.22]]
  .map(([y, z, k, spread]) => ({ o: V(0, y, z), d: V(0, spread, -1).normalize(), l: [0.044 * k, 0.029 * k, 0.023 * k], r: 0.0102 * (0.9 + 0.1 * k) }));
const THUMB = { o: V(-0.012, 0.022, 0.028), d: V(-0.35, 0.72, -0.6).normalize(), l: [0.042, 0.031, 0.025], r: 0.0122 };
const DIGITS = [...FINGERS, THUMB], PALM = 0.0145, WRIST = 0.062;

function capsule(p, a, b, ra, rb) { // distance to a rounded rod that tapers from ra to rb
  const bx = b.x - a.x, by = b.y - a.y, bz = b.z - a.z, px = p.x - a.x, py = p.y - a.y, pz = p.z - a.z;
  const h = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * h, py - by * h, pz - bz * h) - ra - (rb - ra) * h;
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const RODS = [...FINGERS.map(f => [V(0, f.o.y * 0.62, WRIST), f.o, 0.0155, 0.0138]), [V(-0.004, 0.008, WRIST), THUMB.o, 0.017, 0.016], [V(0, 0.01, WRIST - 0.01), V(0, 0.01, WRIST + 0.004), 0.025, 0.026], [V(0, -0.01, WRIST - 0.01), V(0, -0.01, WRIST + 0.004), 0.025, 0.026]];
const TIPS = DIGITS.map(f => f.o.clone().addScaledVector(f.d, f.l[0] + f.l[1] + f.l[2] - f.r));
const handDist = p => { let palm = 1; for (const r of RODS) palm = smin(palm, capsule(p, ...r), 0.012); let d = palm;
  DIGITS.forEach((f, i) => { d = smin(d, capsule(p, f.o, TIPS[i], f.r * 1.12, f.r * 0.94), i === 4 ? 0.014 : 0.005); }); return d; };

// turn the distance field into a smooth mesh (surface nets: one point per crossed cell, one quad per crossed edge)
function skinOf(dist, lo, hi, s) {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / s) + 1), at = (i, j, k) => i + n[0] * (j + n[1] * k), f = new Float32Array(n[0] * n[1] * n[2]), p = V(0, 0, 0);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) f[at(i, j, k)] = dist(p.set(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s));
  const id = new Int32Array(f.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0; const v = q => f[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))];
    for (let a = 0; a < 8; a++) for (const b of [a | 1, a | 2, a | 4]) { if (a === b) continue; const fa = v(a), fb = v(b); if (fa < 0 === fb < 0) continue; const t = fa / (fa - fb); c++;
      x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; }
    if (c) { id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / c) * s, lo[1] + (j + y / c) * s, lo[2] + (k + z / c) * s); }
  }
  const quad = (a, b, c, d, flip) => { if (Math.min(a, b, c, d) < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) { const a = f[at(i, j, k)] < 0;
    if (a !== f[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !a);
    if (a !== f[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !a);
    if (a !== f[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !a); }
  return { pos, idx };
}

let handGeo = null;
function handGeometry(bare) {
  if (!handGeo) {
    const { pos, idx } = skinOf(handDist, [-0.075, -0.07, -0.165], [0.034, 0.115, 0.105], 0.0032), g = new THREE.BufferGeometry(), N = pos.length / 3;
    const nor = [], uv = [], si = [], sw = [], glove = [], wrap = [], p = V(0, 0, 0), e = 0.0012;
    for (let i = 0; i < N; i++) {
      p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); const n = V(0, 0, 0), D = (x, y, z) => handDist(V(p.x + x, p.y + y, p.z + z));
      n.set(D(e, 0, 0) - D(-e, 0, 0), D(0, e, 0) - D(0, -e, 0), D(0, 0, e) - D(0, 0, -e)).normalize(); nor.push(n.x, n.y, n.z);
      Math.abs(n.x) > 0.6 ? uv.push(p.z * 9, p.y * 9) : uv.push(p.z * 9, p.x * 9);
      // which finger this bit of skin belongs to, and how far along it: near a joint it follows both bones
      let best = 0, bd = 1; DIGITS.forEach((f, k) => { const d = capsule(p, f.o, TIPS[k], f.r, f.r); if (d < bd) { bd = d; best = k; } });
      const f = DIGITS[best], s = V(0, 0, 0).subVectors(p, f.o).dot(f.d), b = 1 + best * 3, w = best === 4 ? 0.013 : 0.009;
      let a, c, t; if (s < f.l[0] * 0.5) { a = 0; c = b; t = step(-w, w, s); } else if (s < f.l[0] + f.l[1] * 0.5) { a = b; c = b + 1; t = step(-0.007, 0.007, s - f.l[0]); } else { a = b + 1; c = b + 2; t = step(-0.006, 0.006, s - f.l[0] - f.l[1]); }
      si.push(a, c, 0, 0); sw.push(1 - t, t, 0, 0);
      const total = f.l[0] + f.l[1] + f.l[2], finger = s > 0.004, seam = finger ? Math.min(Math.abs(s - f.l[0]), Math.abs(s - f.l[0] - f.l[1])) : 1;
      const pad = Math.max(step(-0.2, -0.45, n.x), finger ? step(total * 0.74, total * 0.84, s) : 0), knuckle = best < 4 ? step(-0.028, -0.018, s) * step(0.012, 0.002, s) * step(0.2, 0.45, n.x) : 0; // work gloves: tan hide, dark grip on the palm and fingertips, a padded knuckle strip
      const dark = Math.max(pad, knuckle), col = [0.52, 0.33, 0.16].map((q, k) => q + ([0.1, 0.1, 0.11][k] - q) * dark), dim = seam < 0.0022 ? 0.6 : 1; glove.push(...col.map(q => q * dim));
      const cloth = !finger || s < 0.012, band = Math.sin((p.z + p.y * 0.35) * 420) > 0.86 ? 0.62 : 1, flush = 1 - 0.18 * (seam < 0.005 ? 1 : 0); // bare hands: boxing wraps over skin
      wrap.push(...(cloth && best < 4 || p.z > 0.03 ? [0.78 * band, 0.75 * band, 0.68 * band] : [0.72, 0.42 * flush, 0.3 * flush]));
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx); g.computeBoundingSphere();
    const make = c => { const q = g.clone(); q.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return q; };
    const line = g.clone(), lp = line.attributes.position; for (let i = 0; i < N; i++) lp.setXYZ(i, pos[i * 3] + nor[i * 3] * 0.0026, pos[i * 3 + 1] + nor[i * 3 + 1] * 0.0026, pos[i * 3 + 2] + nor[i * 3 + 2] * 0.0026);
    handGeo = { glove: make(glove), bare: make(wrap), line };
  }
  return bare ? handGeo.bare : handGeo.glove;
}

const AX = V(0, 1, 0), AHEAD = V(0, 0, -1);
function makeHand(mat, bare, ink) {
  const root = new THREE.Bone(), bones = [root], g = new THREE.Group();
  for (const f of DIGITS) { let par = root, at = f.o.clone(); for (let k = 0; k < 3; k++) { const b = new THREE.Bone(); b.position.copy(at); par.add(b); bones.push(b); par = b; at = f.d.clone().multiplyScalar(f.l[k]); } }
  g.add(root); root.updateMatrixWorld(true); const sk = new THREE.Skeleton(bones);
  for (const [geo, m] of ink ? [[handGeometry(bare), mat], [handGeo.line, ink]] : [[handGeometry(bare), mat]]) { const s = new THREE.SkinnedMesh(geo, m); s.bind(sk, new THREE.Matrix4()); s.frustumCulled = false; s.receiveShadow = true; g.add(s); }
  const straight = FINGERS.map(f => Q().setFromUnitVectors(f.d, AHEAD)), hinge = straight.map(q => AX.clone().applyQuaternion(q.clone().invert())), q1 = Q(), q2 = Q(), d = V(0, 0, 0);
  // close the hand around a bar of radius r: each finger segment lies flat against it
  g.userData.close = r => {
    const R = r + 0.0105, turn = l => 2 * Math.atan(l / (2 * R));
    FINGERS.forEach((f, i) => { const b = 1 + i * 3; bones[b].quaternion.setFromAxisAngle(AX, Math.min(1.5, turn(f.l[0]))).multiply(straight[i]);
      bones[b + 1].quaternion.setFromAxisAngle(hinge[i], Math.min(1.65, turn(f.l[1]) * 1.15)); bones[b + 2].quaternion.setFromAxisAngle(hinge[i], Math.min(1.05, turn(f.l[2]) * 1.1)); });
    const c = hold(r), P = [THUMB.o]; for (const [a, up] of [[0.75, 0.034], [-0.15, 0.03], [-0.95, 0.022]]) P.push(V(c.x - Math.cos(a) * (R + 0.007), up, c.z + Math.sin(a) * (R + 0.007)));
    const loose = step(0.05, 0.12, r); let was = Q(); // the thumb comes round the other side
    for (let k = 0; k < 3; k++) { d.subVectors(P[k + 1], P[k]).normalize().lerp(THUMB.d, loose).normalize(); q1.setFromUnitVectors(THUMB.d, d); bones[13 + k].quaternion.copy(q2.copy(was).invert()).multiply(q1); was = q1.clone(); }
  };
  return g;
}
const hold = r => { const R = r + 0.0105, a = Math.min(1.5, 2 * Math.atan(0.044 / (2 * R))); return V(-(r + PALM), 0, -0.037 + R * Math.tan(a / 2) * 0.8); }; // where the bar sits in the hand

// ---------- both arms
const UPPER = 0.36, FORE = 0.32;
export function makeArms(S, { sleeve = 0x2b2f45, bare = false } = {}) {
  const group = new THREE.Group(), mat = S.mat('fabric', 0xffffff).clone(); mat.vertexColors = true; mat.onBeforeCompile = S.mat('fabric', 0xffffff).onBeforeCompile; if (mat.normalScale) mat.normalScale.set(0.5, 0.5);
  const ink = S.realistic ? null : new THREE.MeshBasicMaterial({ color: 0x15121f, side: THREE.BackSide }), cloth = S.mat('fabric', sleeve), cuffMat = S.mat('fabric', bare ? 0xd8d0c0 : 0x1c1c20);
  const folds = (r0, r1, n) => { const g = new THREE.LatheGeometry(Array.from({ length: 25 }, (_, i) => { const t = i / 24; return new THREE.Vector2(r0 + (r1 - r0) * t, t); }), 26), p = g.attributes.position; // cloth bunches up towards the wrist
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), t = p.getY(i), a = Math.atan2(z, x), k = 1 + 0.055 * (1 - t * 0.6) * Math.sin(t * n + Math.sin(a * 2) * 1.6) + 0.03 * Math.sin(a * 3 + t * 9); p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); return g; };
  const foreGeo = folds(0.037, 0.055, 46), upGeo = folds(0.055, 0.07, 22), cuffGeo = new THREE.LatheGeometry([[0.029, 0.05], [0.034, 0.052], [0.0365, 0.06], [0.0375, 0.088], [0.039, 0.094], [0.035, 0.097]].map(q => new THREE.Vector2(q[0], q[1] - WRIST - 0.012)), 26).rotateX(Math.PI / 2);
  const mesh = (geo, m, par) => { const o = new THREE.Mesh(geo, m); o.receiveShadow = true; par.add(o); if (ink) { const l = new THREE.Mesh(geo, ink); l.scale.set(1.08, 1.01, 1.08); o.add(l); } return o; };
  const arms = [-1, 1].map(side => {
    const hand = makeHand(mat, bare, ink); hand.scale.x = side; group.add(hand);
    return { side, hand, cuff: mesh(cuffGeo, cuffMat, group), wrist: mesh(new THREE.SphereGeometry(0.0355, 20, 14), cuffMat, group), fore: mesh(foreGeo, cloth, group), up: mesh(upGeo, cloth, group), elbow: mesh(new THREE.SphereGeometry(0.057, 18, 12), cloth, group), c: V(side * 0.3, -0.7, -0.4), q: Q(), r: 0.03, z: V(0, 0, 1), key: '', k: 1, c0: V(0, 0, 0), q0: Q(), r0: 0.03 };
  });
  const m4 = new THREE.Matrix4(), x = V(0, 0, 0), y = V(0, 0, 0), z = V(0, 0, 0), sh = V(0, 0, 0), wr = V(0, 0, 0), el = V(0, 0, 0), t1 = V(0, 0, 0), t2 = V(0, 0, 0), tc = V(0, 0, 0), tq = Q();
  const bone = (o, a, b) => { o.position.copy(a); t1.subVectors(b, a); const l = t1.length() || 1e-4; o.quaternion.setFromUnitVectors(AX, t1.multiplyScalar(1 / l)); o.scale.set(1, l, 1); };
  return { group, arms,
    // side -1 left, 1 right. Hold a bar through `c` that runs along `axis`. `key` names what is being held: when it changes the hand travels there instead of jumping.
    // back: which way the wrist points away from the bar; left out, it follows the elbow
    hold(side, c, axis, r, key, dt, back) {
      const A = arms[side < 0 ? 0 : 1]; if (A.key !== key) { A.key = key; A.k = 0; A.c0.copy(A.c); A.q0.copy(A.q); A.r0 = A.r; }
      y.copy(axis).normalize(); back ? z.copy(back) : z.set(side * 0.42, -0.62, 0.02).sub(c); z.addScaledVector(y, -z.dot(y)); if (z.lengthSq() < 0.004) z.copy(A.z).addScaledVector(y, -A.z.dot(y)); z.normalize(); A.z.copy(z);
      x.crossVectors(y, z); tq.setFromRotationMatrix(m4.makeBasis(x, y, z)); A.k = Math.min(1, A.k + dt / 0.17); const k = step(0, 1, A.k);
      A.c.lerpVectors(A.c0, c, k); A.q.copy(A.q0).slerp(tq, k); A.r = A.r0 + (r - A.r0) * k; A.hand.userData.close(A.r);
      const h = hold(A.r); h.x *= side; A.hand.quaternion.copy(A.q); A.hand.position.copy(A.c).sub(h.applyQuaternion(A.q));
      wr.set(0, 0, WRIST + 0.012).applyQuaternion(A.q).add(A.hand.position); sh.set(side * 0.21, -0.3, 0); t2.subVectors(wr, sh); let d = t2.length(); const s = Math.max(1, d / (UPPER + FORE - 0.02)), U = UPPER * s, F = FORE * s; t2.normalize(); // a long reach stretches the sleeve a little
      const a = (U * U - F * F + d * d) / (2 * d), hgt = Math.sqrt(Math.max(0, U * U - a * a)); tc.set(side * 0.7, -1, 0.25).addScaledVector(t2, -(side * 0.7 * t2.x - t2.y + 0.25 * t2.z)).normalize(); // elbows hang down and out
      el.copy(sh).addScaledVector(t2, a).addScaledVector(tc, hgt); bone(A.fore, wr, el); bone(A.up, el, sh); A.elbow.position.copy(el);
      A.wrist.position.copy(wr); A.cuff.position.copy(wr); t1.subVectors(el, wr).normalize(); t2.set(0, 0, 1).applyQuaternion(A.q).add(t1).normalize(); A.cuff.quaternion.setFromUnitVectors(tc.set(0, 0, 1), t2); // the cuff sits half way round the bend of the wrist
    } };
}

// ---------- how a swing moves
// p: where the bottom of the handle is, d: which way the handle points, v: which way the striking side faces
export const turn = (d, v) => { const y = V(...d).normalize(), x = V(...v); x.addScaledVector(y, -x.dot(y)).normalize(); return Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, V(0, 0, 0).crossVectors(x, y))); };
const key = (p, d, v) => ({ p: V(...p), q: turn(d, v) });
export const SWINGS = { // wind-up, contact, follow-through
  right: [key([0.46, -0.36, -0.46], [0.78, 0.6, 0.25], [-0.4, 0, -1]), key([0.1, -0.32, -0.6], [-0.04, 0.16, -1], [-1, -0.15, 0]), key([-0.26, -0.4, -0.5], [-0.92, 0.12, -0.35], [-0.3, 0, 1])],
  left: [key([-0.1, -0.34, -0.48], [-0.8, 0.58, 0.2], [0.4, 0, -1]), key([0.12, -0.32, -0.6], [0.05, 0.16, -1], [1, -0.15, 0]), key([0.42, -0.4, -0.5], [0.92, 0.12, -0.35], [0.3, 0, 1])],
  over: [key([0.16, -0.12, -0.46], [0.12, 0.8, 0.55], [0, 0.5, -1]), key([0.08, -0.34, -0.6], [-0.03, 0.12, -1], [0, -1, 0]), key([0.04, -0.52, -0.5], [-0.06, -0.5, -0.86], [0, -0.8, 0.5])],
  up: [key([0.34, -0.5, -0.42], [0.5, -0.5, -0.62], [-0.3, 0.6, -0.6]), key([0.12, -0.38, -0.58], [0, 0.02, -1], [0, 1, 0]), key([-0.06, -0.2, -0.5], [-0.3, 0.86, -0.3], [0, 0.4, 1])],
};
const mix = (a, b, k, out) => { out.p.lerpVectors(a.p, b.p, k); out.q.slerpQuaternions(a.q, b.q, k); return out; };
// t 0..1 (contact at 0.4), from: the pose it started in, back: how hard it bounced off (0 sails through, 1 stops dead)
export function swingPose(type, t, from, idle, back, out) {
  const [w, h, f] = SWINGS[type], ease = k => 1 - Math.pow(1 - k, 3);
  if (t < 0.18) return mix(from, w, step(0, 1, t / 0.18), out);
  if (t < 0.4) return mix(w, h, Math.pow((t - 0.18) / 0.22, 2.2), out);
  const end = mix(f, w, back * 0.7, { p: V(0, 0, 0), q: Q() }); if (back > 0.6) mix(h, w, 0.32 * back, end); // hard things throw it back the way it came
  if (t < 0.62) return mix(h, end, ease((t - 0.4) / 0.22), out);
  return mix(end, idle, step(0, 1, (t - 0.62) / 0.38), out);
}
// how far the body has turned into a blow, over the same 0..1 (contact at 0.4): coiled back, through, settling
export const windUp = t => t <= 0 || t >= 1 ? 0 : t < 0.18 ? -0.45 * step(0, 0.18, t) : t < 0.5 ? -0.45 + 1.45 * step(0.18, 0.5, t) : 1 - step(0.5, 1, t);
// swinging a carried thing: -0.4 drawn back, 0.4 in front of you at contact, 1 across the body, then home
export const carryArc = t => t <= 0 || t >= 1 ? 0 : t < 0.18 ? -0.4 * step(0, 0.18, t) : t < 0.4 ? -0.4 + 0.8 * Math.pow((t - 0.18) / 0.22, 1.6) : t < 0.6 ? 0.4 + 0.6 * (1 - Math.pow(1 - (t - 0.4) / 0.2, 2)) : 1 - step(0.6, 1, t);
