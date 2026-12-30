// Fire you can see into, wet floors, and a mirror image for water and polished stone. Realistic look only.
import * as THREE from 'three';

// ---------- the mirror: the room drawn once more from below the floor, small, and only while something shiny is in view
export const WET = { uMir: { value: null }, uMirM: { value: new THREE.Matrix4() }, uMirK: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uTime: { value: 0 }, uPlane: { value: 0 } };
const vcam = new THREE.PerspectiveCamera(), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const eye = new THREE.Vector3(), aim = new THREE.Vector3(), plane = new THREE.Plane(), up = new THREE.Vector3(0, 1, 0), clip = new THREE.Vector4(), q = new THREE.Vector4(), size = new THREE.Vector2();
let rt = null, skip = 0;
// how far down the picture reaches: no floor in view, no work to do
export const floorInView = cam => { const e = cam.matrixWorld.elements, down = Math.asin(Math.max(-1, Math.min(1, e[9]))) + cam.fov * Math.PI / 360; return down > 0; }; // e[9] is the up part of the backward axis: above 0 when looking down
export function drawMirror(renderer, scene, cam, { y = 0, scale = 0.5, every = 1, hide = [], far = 80 } = {}) {
  cam.updateMatrixWorld(); eye.setFromMatrixPosition(cam.matrixWorld);
  if (eye.y <= y + 0.05 || !floorInView(cam)) { WET.uMirK.value = 0; return false; }
  if (WET.uMirK.value && skip++ % every) return false; // the last picture is still good: it is looked up from where it was taken
  renderer.getSize(size); const w = Math.max(64, size.x * scale | 0), h = Math.max(64, size.y * scale | 0);
  rt ||= new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
  cam.getWorldDirection(aim).add(eye); vcam.up.set(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion())); vcam.up.y *= -1;
  vcam.position.set(eye.x, 2 * y - eye.y, eye.z); aim.y = 2 * y - aim.y; vcam.lookAt(aim); vcam.near = cam.near; vcam.far = Math.min(far, cam.far); vcam.fov = cam.fov; vcam.aspect = cam.aspect; vcam.updateProjectionMatrix(); vcam.updateMatrixWorld();
  WET.uMirM.value.copy(bias).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
  plane.setFromNormalAndCoplanarPoint(up, eye.set(0, y - 0.01, 0)).applyMatrix4(vcam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); // cut away everything under the floor
  const p = vcam.projectionMatrix, e = p.elements; q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
  const seen = hide.filter(o => o?.visible), auto = renderer.shadowMap.autoUpdate, old = renderer.getRenderTarget(); seen.forEach(o => { o.visible = false; });
  WET.uMir.value = null; WET.uMirK.value = 0; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, vcam); renderer.setRenderTarget(old);
  renderer.shadowMap.autoUpdate = auto; seen.forEach(o => { o.visible = true; }); WET.uMir.value = rt.texture; WET.uMirK.value = 1; return true;
}
export const noMirror = () => { WET.uMirK.value = 0; WET.uMir.value = null; };

// ---------- floors that can get wet, and water. shine = how polished it is when dry, below 0 = carpet, which soaks it up; POOL = always water
const HEAD = `uniform sampler2D uMir; uniform mat4 uMirM; uniform float uMirK, uWet, uRain, uTime, uShine; float gPool = 0.0, gDamp = 0.0, gFlat = 0.0; vec3 gWp, gWn;
  float wh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 9358.55); }
  float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }
  vec2 rings(vec2 p){ vec2 o = vec2(0.0); for (int k = 0; k < 2; k++) { vec2 s = p * (3.0 + float(k) * 1.7) + float(k) * 7.3, c = floor(s); float t = uTime * 1.3 + wh(c) * 9.0, a = fract(t); vec2 d = fract(s) - 0.3 - 0.4 * vec2(wh(c + floor(t)), wh(c + floor(t) + 5.1)); float r = length(d), w = r - a * 0.42; o += d / max(r, 0.01) * sin(w * 60.0) * exp(-w * w * 500.0) * (1.0 - a); } return o; }
`;
const SURFACE = `#include <normal_fragment_maps>
  gWp = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz; gWn = (vec4(normal, 0.0) * viewMatrix).xyz; gFlat = step(0.8, (vec4(normalize(vNormal), 0.0) * viewMatrix).y);
  #ifdef POOL
    gPool = 1.0; gDamp = 0.0;
  #else
    if (uWet > 0.01) { float n = wn(gWp.xz * 0.55) * 0.65 + wn(gWp.xz * 1.7 + 3.1) * 0.35; gPool = smoothstep(1.0 - uWet * 0.62, 1.08 - uWet * 0.62, n + 0.12) * gFlat * step(0.0, uShine); gDamp = smoothstep(0.0, 0.35, uWet) * gFlat; }
  #endif
  if (gPool + gDamp > 0.0) {
    vec2 wob = rings(gWp.xz) * uRain * 0.35;
    #ifdef POOL
      wob += (vec2(wn(gWp.xz * 2.2 + uTime * 0.5), wn(gWp.xz * 2.2 - uTime * 0.4 + 9.0)) - 0.5) * 0.06;
    #endif
    gWn = normalize(mix(gWn, vec3(wob.x, 1.0, wob.y), gPool)); normal = normalize((viewMatrix * vec4(gWn, 0.0)).xyz);
    diffuseColor.rgb *= 1.0 - 0.36 * gDamp - 0.1 * gPool * gDamp; roughnessFactor = mix(roughnessFactor * (1.0 - 0.45 * gDamp), 0.07, gPool);
  }`;
const SHINE = `{ float k = uMirK * gFlat * max(gPool, uShine < 0.0 ? 0.0 : max(uShine, gDamp * 0.3)); vec4 m = uMirM * vec4(gWp, 1.0);
    if (k > 0.01 && m.w > 0.0) { vec2 uv = m.xy / m.w + gWn.xz * vec2(0.05, 0.09) * mix(0.35, 1.0, gPool); float c = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), f = mix(0.1, 0.03, gPool) + 0.9 * pow(1.0 - c, mix(3.2, 5.0, gPool));
      vec3 r = min(textureLod(uMir, clamp(uv, 0.002, 0.998), mix(1.3, 0.0, gPool)).rgb, vec3(12.0)); outgoingLight += (r * f - reflectedLight.indirectSpecular) * k;
      #ifdef POOL
        diffuseColor.a = max(diffuseColor.a, f);
      #endif
    } }
  #include <opaque_fragment>`;
function wetCompile(sh, r) {
  const d = this.userData; d.first?.call(this, sh, r); Object.assign(sh.uniforms, WET); sh.uniforms.uShine = d.shine;
  sh.fragmentShader = HEAD + sh.fragmentShader.replace('#include <normal_fragment_maps>', SURFACE).replace('#include <opaque_fragment>', SHINE);
}
export function wettable(m, shine = 0, pool = false) {
  if (!m.isMeshStandardMaterial || m.userData.shine) return m;
  m.userData.shine = { value: shine }; if (Object.hasOwn(m, 'onBeforeCompile')) m.userData.first = m.onBeforeCompile;
  m.onBeforeCompile = wetCompile; m.customProgramCacheKey = () => 'wet' + (m.userData.first || ''); if (pool) m.defines = { ...m.defines, POOL: 1 }; m.needsUpdate = true; return m;
}

// ---------- fire: the shader walks through a box of air and adds up the hot gas in it
const FIRE = {
  vertexShader: 'varying vec3 vP, vC; void main(){ vP = position; vC = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float uT, uK, uSeed; uniform vec3 uS, uTint; uniform vec2 uLean; varying vec3 vP, vC;
    float h3(vec3 p){ p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    void main(){
      vec3 d = normalize(vP - vC), a = (vec3(-0.5, 0.0, -0.5) - vC) / d, b = (vec3(0.5, 1.0, 0.5) - vC) / d, lo = min(a, b), hi = max(a, b); float t0 = max(0.0, max(lo.x, max(lo.y, lo.z))), t1 = min(hi.x, min(hi.y, hi.z)); if (t1 <= t0) discard;
      float dt = (t1 - t0) / float(N), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), T = 1.0, unit = length(d * uS) * dt; vec3 sum = vec3(0.0);
      for (int i = 0; i < N; i++) { vec3 p = vC + d * (t0 + dt * (float(i) + j)), w = p * uS; float h = p.y;
        w.xz += uLean * h * h; vec3 s = w * vec3(4.2, 2.6, 4.2) + vec3(uSeed, uSeed - uT * 3.4, 0.0); float n = n3(s) * 0.62 + n3(s * 2.3 + vec3(0.0, -uT * 2.6, 4.0)) * 0.38; // noise that climbs, faster in the fine detail
        vec2 c = p.xz + (n - 0.5) * vec2(0.45, -0.35) * h; float r = length(c) * 2.0, body = 1.0 - r / mix(0.9, 0.34, h), heat = body * 0.8 + (n - 0.55) * (1.0 + 2.2 * h) - h * h * 0.75;
        float den = smoothstep(0.0, 0.3, heat) * smoothstep(0.0, 0.06, h) * smoothstep(1.0, 0.75, h) * smoothstep(1.0, 0.8, r); if (den < 0.01) continue;
        vec3 col = mix(vec3(0.75, 0.05, 0.004), mix(vec3(1.0, 0.2, 0.018), vec3(1.0, 0.5, 0.12), smoothstep(0.35, 0.95, heat)), smoothstep(0.05, 0.45, heat));
        float e = 1.0 - exp(-den * unit * 7.0); sum += T * col * e * (0.45 + 1.7 * heat * heat); T *= 1.0 - e * 0.7; }
      float g = 1.0 - T; gl_FragColor = vec4(sum * uTint * uK, g);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` };
export const FIRE_EV = { value: 1 }; // the room's exposure: a flame looks equally bright in a dark room and a light one
const BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), local = new THREE.Vector3();
// a flame w wide, h tall, d deep, standing on (0, 0, 0). update(t, k, camera position): k = how fierce, 0 to 1
export function makeFlame(w, h, d, { steps = 10, tint = [1, 1, 1], gain = 2.2, embers = 8 } = {}) {
  const u = { uT: { value: 0 }, uK: { value: gain }, uSeed: { value: Math.random() * 40 }, uS: { value: new THREE.Vector3(w, h, d) }, uTint: { value: new THREE.Vector3(...tint) }, uLean: { value: new THREE.Vector2() } };
  const mat = new THREE.ShaderMaterial({ ...FIRE, uniforms: u, defines: { N: steps }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  const m = new THREE.Mesh(BOX, mat); m.renderOrder = 6; m.userData.noOutline = true; m.scale.set(w, h, d);
  const g = new THREE.BufferGeometry(), pos = new Float32Array(embers * 3), seeds = Array.from({ length: embers }, () => [Math.random(), Math.random() * 6.28, 0.5 + Math.random() * 0.7]); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.011, color: new THREE.Color(3, 0.9, 0.15), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); pts.frustumCulled = false; m.add(pts);
  m.userData.flame = { w, h, d, size(k) { m.scale.set(w * k, h * k, d * k); u.uS.value.copy(m.scale); }, update(t, k, cam, lx = 0, lz = 0) { u.uT.value = t % 500; u.uK.value = gain * k / FIRE_EV.value; u.uLean.value.set(lx, lz);
    seeds.forEach(([s, a, v], i) => { const p = (s + t * v * 0.55) % 1; pos[i * 3] = Math.cos(a + p * 5) * (0.12 + 0.2 * p); pos[i * 3 + 1] = p * 1.7; pos[i * 3 + 2] = Math.sin(a + p * 4) * (0.12 + 0.2 * p); }); g.attributes.position.needsUpdate = true; pts.material.opacity = Math.min(1, k) * 0.8;
    if (cam) { m.updateMatrixWorld(); m.worldToLocal(local.copy(cam)); const inn = Math.abs(local.x) < 0.7 && Math.abs(local.z) < 0.7 && local.y > -0.2 && local.y < 1.2; mat.side = inn ? THREE.BackSide : THREE.FrontSide; mat.depthTest = !inn; } },
    dispose() { m.removeFromParent(); mat.dispose(); g.dispose(); pts.material.dispose(); } };
  return m;
}
