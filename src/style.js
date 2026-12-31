// The two looks. Everything visual (materials, surfaces, lighting setup, post effects) goes through here.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { generate } from './surfaces.js?v=45';
import { WET, wettable, drawMirror, noMirror, FIRE_EV } from './firewater.js?v=45';

// Poly Haven CC0 textures in assets/textures (id_diff/nor/rough.webp), or `gen` for one made in code (surfaces.js).
// color = the flat colour used by the stylized look. m = how many metres one repeat covers in real life. grain = which way the wood runs in the picture.
export const SURF = {
  plywood: { id: 'plywood', color: 0x6c4f9e, m: 2.4 },
  rubber: { id: 'rubber_tiles', color: 0x4a3d5c, m: 2, lift: 1.9 },
  concreteFloor: { id: 'concrete_floor_damaged_01', color: 0x6b6670, m: 3, lift: 1.7 },
  blockWall: { id: 'concrete_block_wall', color: 0x8a8494, m: 1.7, lift: 2.2 },
  brick: { id: 'brick_wall_02', color: 0xa8553f, m: 1.5 },
  wallpaper: { id: 'decrepit_wallpaper', color: 0x4d3d5e, m: 2 },
  oldWood: { id: 'old_wood_floor', color: 0x6a4a34, m: 2.6, lift: 1.4 },
  carpet: { id: 'dirty_carpet', color: 0x56607a, m: 1.6, lift: 1.9 },
  plaster: { id: 'painted_plaster_wall', color: 0xcfc6e0, m: 2.6, lift: 1.3 },
  tiles: { id: 'floor_tiles_06', color: 0xd9d6cc, m: 1.6 },
  wallTiles: { id: 'dirty_tiles', color: 0x9fd6e0, m: 1.5 },
  asphalt: { id: 'asphalt_02', color: 0x3c3a48, m: 3.2 },
  rust: { id: 'rusty_metal_02', color: 0xb0603c, metal: 0.5, m: 1.6 },
  wood: { id: 'kitchen_wood', color: 0x9b6a43, m: 0.9, grain: 'v', lift: 1.25 },
  steel: { id: 'metal_plate', color: 0x8d96a8, metal: 0.8, m: 0.8, lift: 1.8 },
  paint: { gen: 'paint', color: 0xd8d0e4, m: 2 },
  marble: { gen: 'marble', color: 0xe8e2ee, m: 1.4 },
  subway: { gen: 'subway', color: 0xb8dce4, m: 1.2 },
  porcelain: { gen: 'porcelain', color: 0xdcdce6, m: 1.2 },
  brushed: { gen: 'brushed', color: 0x9aa4b4, metal: 1, m: 0.9 },
  corrug: { gen: 'corrug', color: 0xa0684a, metal: 0.45, m: 1.7 },
  hull: { gen: 'hull', color: 0x9aa4b8, metal: 0.35, m: 2.2 },
  sand: { gen: 'sand', color: 0xe0c08a, m: 2.4 },
  raked: { gen: 'raked', color: 0xe4d8ba, m: 2 },
  grass: { gen: 'grass', color: 0x6aaa4a, m: 1.5 },
  boards: { gen: 'plank', color: 0xb98a58, m: 1.1, grain: 'v' },
};

const loader = new THREE.TextureLoader();
const texCache = new Map(), pending = new Set();
// every picture is loaded and sent to the graphics card once; different repeats are light copies that share it
function base(id, kind) {
  const k = `${id}_${kind}`; if (texCache.has(k)) return texCache.get(k);
  let done; const wait = new Promise(r => { done = r; }); pending.add(wait);
  const fin = () => { t.userData.copies.forEach(c => { c.needsUpdate = true; }); t.userData.ok = true; pending.delete(wait); done(); };
  const t = loader.load(`assets/textures/${k}.webp`, fin, undefined, fin); t.userData = { copies: [] };
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (kind === 'diff') t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(k, t); return t;
}
function tex(id, kind, rx, ry) {
  const k = `${id}_${kind}_${rx}_${ry}`; if (texCache.has(k)) return texCache.get(k);
  const b = base(id, kind), t = b.clone(); t.userData = {}; t.repeat.set(rx, ry); if (b.userData.ok) t.needsUpdate = true; else b.userData.copies.push(t);
  texCache.set(k, t); return t;
}
// resolves once every texture asked for so far is in (or after `max` ms on a slow connection)
export const texturesReady = (max = 8000) => Promise.race([Promise.all([...pending]), new Promise(r => setTimeout(r, max))]);

// ---- soft darkening where surfaces meet: worked out from the distance to the room's floor, walls and ceiling, so it costs almost nothing
export const ROOM_AO = { lo: { value: new THREE.Vector3(-1e3, 0, -1e3) }, hi: { value: new THREE.Vector3(1e3, 1e3, 1e3) } };
export const setRoomBox = (lo, hi) => { ROOM_AO.lo.value.set(...lo); ROOM_AO.hi.value.set(...hi); };
const AO_GLSL = `#include <aomap_fragment>
  { vec3 wp = cameraPosition - ( vec4( vViewPosition, 0.0 ) * viewMatrix ).xyz, wn = ( vec4( normal, 0.0 ) * viewMatrix ).xyz, lo = wp - uAoLo, hi = uAoHi - wp; float o = 1.0;
    vec3 a = step( -0.03, lo ) * ( 0.5 * exp( -max( lo, 0.0 ) / 0.1 ) + 0.42 * exp( -max( lo, 0.0 ) / 0.6 ) ) * clamp( 0.62 - 0.62 * wn, 0.0, 1.0 );
    vec3 b = step( -0.03, hi ) * ( 0.5 * exp( -max( hi, 0.0 ) / 0.1 ) + 0.42 * exp( -max( hi, 0.0 ) / 0.6 ) ) * clamp( 0.62 + 0.62 * wn, 0.0, 1.0 );
    o = ( 1.0 - a.x ) * ( 1.0 - a.y ) * ( 1.0 - a.z ) * ( 1.0 - b.x ) * ( 1.0 - b.y ) * ( 1.0 - b.z );
    reflectedLight.indirectDiffuse *= o; reflectedLight.indirectSpecular *= o; reflectedLight.directDiffuse *= mix( 1.0, o, 0.55 ); }`;
// wear: smudges and hairline scratches in the shine of plain plastic, metal, paint and china, only when you are close
let wearTex = null; const WEAR = `#include <roughnessmap_fragment>
  #ifdef WEAR
  { float near = 1.0 - smoothstep( 1.4, 4.5, vViewPosition.z ); if ( near > 0.0 ) { vec3 an = abs( vWn ); vec2 q = an.x > an.y && an.x > an.z ? vWp.zy : an.y > an.z ? vWp.xz : vWp.xy;
    vec4 a = texture2D( uWear, q * 2.3 ), b = texture2D( uWear, q.yx * 0.71 + 0.37 ); roughnessFactor = clamp( roughnessFactor + near * ( ( a.r + b.r - 1.0 ) * 0.42 + a.g * 0.3 ), 0.03, 1.0 ); diffuseColor.rgb *= 1.0 + near * ( ( b.r - 0.5 ) * 0.14 + a.g * WEAR ); } }
  #endif`;
const wear = () => wearTex ||= (() => { const t = canvasTex(256, 256, (g, w) => { g.fillStyle = 'rgb(128,0,0)'; g.fillRect(0, 0, w, w); const R = Math.random; g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 260; i++) { const x = R() * w, y = R() * w, r = 6 + R() * 30, v = R() < 0.5 ? 255 : 0; for (const dx of [-w, 0, w]) for (const dy of [-w, 0, w]) { const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); q.addColorStop(0, `rgba(${v},0,0,.16)`); q.addColorStop(1, `rgba(${v},0,0,0)`); g.fillStyle = q; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2); } }
  g.globalCompositeOperation = 'lighter'; g.lineWidth = 0.7; for (let i = 0; i < 46; i++) { const x = R() * w, y = R() * w, a = R() * 6.3, l = 8 + R() * 50; g.strokeStyle = `rgba(0,255,0,${0.15 + R() * 0.5})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
function aoCompile(sh) { sh.uniforms.uWear = { value: wear() }; sh.vertexShader = '#ifdef WEAR\nvarying vec3 vWp, vWn;\n#endif\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef WEAR\nvWp = position; vWn = normal;\n#endif');
  sh.fragmentShader = '#ifdef WEAR\nvarying vec3 vWp, vWn; uniform sampler2D uWear;\n#endif\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', WEAR); sh.uniforms.uAoLo = ROOM_AO.lo; sh.uniforms.uAoHi = ROOM_AO.hi; sh.fragmentShader = 'uniform vec3 uAoLo;\nuniform vec3 uAoHi;\n' + sh.fragmentShader.replace('#include <aomap_fragment>', AO_GLSL); }
export const grounded = m => { if (m && (m.isMeshStandardMaterial) && !m.userData.ao) { m.userData.ao = true; m.onBeforeCompile = aoCompile; } return m; };
// glass without the costly see-through pass: clear when you look straight at it, mirror-like at a glancing angle, highlights at full strength
function glassCompile(sh) { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
  float fr = pow( 1.0 - saturate( abs( dot( normal, normalize( vViewPosition ) ) ) ), 3.0 ), ga = clamp( opacity + fr * 0.22 + max( totalSpecular.r, max( totalSpecular.g, totalSpecular.b ) ), 0.0, 1.0 );
  outgoingLight = ( totalDiffuse * ( opacity + fr * 0.25 ) + totalSpecular ) / max( ga, 0.02 ); diffuseColor.a = ga;
  #include <opaque_fragment>`); }

const grad = new THREE.DataTexture(new Uint8Array([70, 150, 255]), 3, 1, THREE.RedFormat);
grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true;
const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x140d1f, side: THREE.BackSide });

const WORN = { plastic: '0.10', electronics: '0.10', metal: '0.16', paint: '0.12', ceramic: '-0.06' }; // how much a scratch lightens it
export const QUALITY = {
  low: { pr: 1, shadow: 1024, post: false, ssao: false, chunks: 160 },
  medium: { pr: 1.5, shadow: 1024, post: true, ssao: false, chunks: 260 },
  high: { pr: 2, shadow: 2048, post: true, ssao: true, chunks: 360 },
};

// Guess what the device can handle, used for "Auto" quality.
export function detectGPU(renderer) {
  const mobile = matchMedia('(pointer:coarse)').matches;
  let name = '';
  try { const gl = renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info'); name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''; } catch (e) {}
  const weak = mobile || /intel|mali|adreno|powervr|apple gpu|swiftshader|llvmpipe|basic render/i.test(name);
  const strong = /rtx|gtx|radeon rx|radeon pro|arc a|apple m\d (pro|max|ultra)/i.test(name);
  return { name, mobile, tier: mobile ? 'low' : strong ? 'high' : weak ? 'medium' : 'medium', weak };
}

// ---- shadows that are crisp where a thing touches the ground and melt away with distance: find what blocks the light, and how far off it is, then blur to suit
const CH = THREE.ShaderChunk, swap = (k, a, b) => { if (!CH[k].includes(a)) console.warn('three.js changed: ' + k); CH[k] = CH[k].replace(a, b); };
swap('shadowmap_pars_fragment', 'float getShadow(', `float sssThru = 0.0;
	float softShadow( sampler2D map, vec2 size, vec4 c, vec2 slope, bool flat_ ) { // returns below zero when the plain filter will do
		float a = 6.2832 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), reach = flat_ ? 0.007 : 0.013, sum = 0.0, n = 0.0; vec2 r = vec2( cos( a ), sin( a ) ); bool nigh = gl_FragCoord.w > 0.028; const mat2 turn = mat2( - 0.73737, 0.67549, - 0.67549, - 0.73737 );
		if ( nigh ) for ( int i = 0; i < 6; i ++ ) { r = turn * r; vec2 o = r * sqrt( ( float( i ) + 0.5 ) / 6.0 ) * reach;
			float d = unpackRGBAToDepth( textureLod( map, c.xy + o, 0.0 ) ); if ( d < c.z + clamp( dot( o, slope ), -0.02, 0.02 ) - 0.0004 ) { sum += d; n += 1.0; } }
		float res = - 1.0;
		if ( n < 0.5 ) { // open light, most of the picture: four quick looks close by, so thin things still count, and done
			vec2 e = 1.2 / size; vec4 q = vec4( unpackRGBAToDepth( textureLod( map, c.xy + e, 0.0 ) ), unpackRGBAToDepth( textureLod( map, c.xy - e, 0.0 ) ), unpackRGBAToDepth( textureLod( map, c.xy + vec2( e.x, - e.y ), 0.0 ) ), unpackRGBAToDepth( textureLod( map, c.xy + vec2( - e.x, e.y ), 0.0 ) ) );
			if ( ! nigh ) res = dot( step( vec4( c.z ), q ), vec4( 0.25 ) ); // far away nobody sees the difference
			else if ( min( min( q.x, q.y ), min( q.z, q.w ) ) >= c.z ) res = 1.0;
		} else {
			float b = sum / n; sssThru = flat_ ? exp( - max( c.z - b, 0.0 ) * 130.0 ) : 0.0;
			float w = min( reach, flat_ ? ( c.z - b ) * 0.05 : ( ( 1.0 - 0.985 * b ) / ( 1.0 - 0.985 * c.z ) - 1.0 ) * 0.014 );
			if ( n > 5.5 ) res = 0.0; // deep in the shadow
			else if ( w * size.x >= 2.0 ) {
				sum = 0.0; for ( int i = 0; i < 12; i ++ ) { r = turn * r; vec2 o = r * sqrt( ( float( i ) + 0.5 ) / 12.0 ) * w;
					sum += step( c.z + clamp( dot( o, slope ), -0.02, 0.02 ) - 0.0002, unpackRGBAToDepth( textureLod( map, c.xy + o, 0.0 ) ) ); }
				res = sum / 12.0;
			}
		}
		return res;
	}
	float getShadow(`);
swap('shadowmap_pars_fragment', '		if ( frustumTest ) {', `		sssThru = 0.0;
		#ifdef SHADOWMAP_TYPE_PCF_SOFT
			vec3 sx = dFdx( shadowCoord.xyz ), sy = dFdy( shadowCoord.xyz ); float sd = sx.x * sy.y - sx.y * sy.x; // how the surface leans, so it doesn't shade itself
			vec2 slope = abs( sd ) > 1e-12 ? vec2( sy.y * sx.z - sx.y * sy.z, sx.x * sy.z - sy.x * sx.z ) / sd : vec2( 0.0 );
			float soft = frustumTest ? softShadow( shadowMap, shadowMapSize, shadowCoord, slope, ortho ) : -1.0; if ( soft >= 0.0 ) shadow = soft; else
		#endif
		if ( frustumTest ) {`);
swap('shadowmap_pars_fragment', '		shadowCoord.xyz /= shadowCoord.w;\n		shadowCoord.z += shadowBias;', '		bool ortho = abs( shadowCoord.w - 1.0 ) < 1e-5;\n		shadowCoord.xyz /= shadowCoord.w;\n		shadowCoord.z += shadowBias;');
// ---- subsurface scattering: thin or waxy things (SSS = the colour of the light that comes through) glow when lit from behind, and shade off gently
swap('lights_physical_pars_fragment', '	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}', `	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	#ifdef SSS
	{ float nl = dot( geometryNormal, directLight.direction ), wrap = max( 0.0, ( nl + 0.45 ) / 1.45 ) - dotNL, thru = max( 0.0, - nl ) * 0.6 + 0.9 * pow( saturate( dot( - geometryViewDir, normalize( directLight.direction + geometryNormal * 0.3 ) ) ), 5.0 );
	reflectedLight.directDiffuse += ( wrap * 0.5 + thru ) * directLight.color * SSS * BRDF_Lambert( material.diffuseColor ); }
	#endif
}`);
swap('lights_fragment_begin', 'vDirectionalShadowCoord[ i ] ) : 1.0;', `vDirectionalShadowCoord[ i ] ) : 1.0;
		#ifdef SSS
		directLight.color += directionalLight.color * sssThru * 0.45; // some light gets through the leaves in front
		#endif`);
export const THIN = { leaf: 'vec3(0.75, 1.0, 0.22)', wax: 'vec3(1.0, 0.62, 0.34)', cloth: 'vec3(0.85, 0.7, 0.5)' };
export const seeThrough = (m, k) => { if (m.isMeshStandardMaterial) m.defines = { ...m.defines, SSS: THIN[k] }; return m; };

let envTex = null, darkEnv = null;
const lift = (c, k) => new THREE.Color(c).multiplyScalar(k); // several of the photo textures were shot dark; this brings them back to life-like brightness
// ---- glow: things that really give off light write more than 1 into the picture's alpha, and only those bloom (white walls don't)
function litCompile(sh) { /* copies made while smashing lose the define, hence the fallback */ sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  #ifndef GLOW\n  #define GLOW 2.0\n  #endif\n  gl_FragColor.a = GLOW;'); }
export function lit(m, k = 2) {
  if (m.transparent) Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor }); // same look, but alpha adds up
  else { m.defines = { ...m.defines, GLOW: k.toFixed(2) }; m.onBeforeCompile = litCompile; }
  return m;
}
const GLOW_PICK = `uniform sampler2D tDiffuse; uniform float luminosityThreshold; varying vec2 vUv;
  void main(){ vec4 t = texture2D(tDiffuse, vUv); float v = max(t.r, max(t.g, t.b)), k = max(clamp(t.a - 1.0, 0.0, 1.0), smoothstep(luminosityThreshold, luminosityThreshold * 2.0, v)); // lit things, plus the sun glinting off metal
  gl_FragColor = vec4(t.rgb * k * min(1.0, luminosityThreshold * 1.5 / max(v, 1e-4)), 1.0); }`;

// ---- colour grading: each room's mood. sh tints the shadows, hi the bright parts; sat and con are colour strength and contrast
const LOOK = {
  classic: { sh: [0.93, 0.98, 1.06], hi: [1.05, 1, 0.94], sat: 1.05, con: 1.06 }, abandoned: { sh: [0.92, 1, 1.05], hi: [1.05, 1.01, 0.92], sat: 0.88, con: 1.03 },
  haunted: { sh: [0.82, 1.24, 1.12], hi: [1, 1.05, 0.86], sat: 0.85, con: 1.02 }, office: { sh: [0.95, 1.01, 1.03], hi: [0.98, 1.02, 1], sat: 0.9, con: 1.03 },
  kitchen: { sh: [0.98, 1, 1.02], hi: [1.04, 1, 0.95], sat: 1.06, con: 1.04 }, caryard: { sh: [0.88, 0.96, 1.12], hi: [1.1, 1, 0.86], sat: 1.08, con: 1.08 },
  apartment: { sh: [0.99, 0.98, 1.03], hi: [1.05, 1, 0.93], sat: 1.03, con: 1.04 }, downtown: { sh: [0.86, 0.95, 1.16], hi: [1.07, 0.98, 0.98], sat: 1.14, con: 1.1 },
  city: { sh: [0.95, 0.99, 1.06], hi: [1.03, 1, 0.98], sat: 1.06, con: 1.05 }, zengarden: { sh: [0.95, 1.03, 1.02], hi: [1.01, 1.02, 0.97], sat: 0.96, con: 1.02 },
  greenhouse: { sh: [0.95, 1.03, 0.98], hi: [1.04, 1, 0.96], sat: 1.1, con: 1.04 }, beach: { sh: [0.92, 0.95, 1.08], hi: [1.06, 1, 0.92], sat: 1.08, con: 1.05 },
  museum: { sh: [0.98, 0.98, 1.02], hi: [1.05, 1.01, 0.93], sat: 0.97, con: 1.07 }, supermarket: { sh: [0.97, 1.01, 1.02], hi: [1, 1.02, 1], sat: 1.1, con: 1.03 },
  tinytown: { sh: [0.98, 1, 1.04], hi: [1.03, 1, 0.98], sat: 1.16, con: 1.05 }, restaurant: { sh: [0.96, 1, 1.03], hi: [1.05, 1, 0.94], sat: 1.02, con: 1.07 },
  scrapyard: { sh: [0.98, 0.98, 1], hi: [1.07, 1.01, 0.88], sat: 0.9, con: 1.09 }, glassworks: { sh: [0.9, 0.97, 1.08], hi: [1.1, 0.99, 0.86], sat: 1.06, con: 1.1 },
  space: { sh: [0.9, 0.98, 1.12], hi: [0.98, 1.01, 1.04], sat: 0.92, con: 1.09 }, bowling: { sh: [1, 0.93, 1.1], hi: [1.06, 0.99, 0.95], sat: 1.12, con: 1.06 },
  warehouse: { sh: [0.88, 0.98, 1.1], hi: [1.02, 1.01, 0.97], sat: 0.88, con: 1.1 }, penthouse: { sh: [0.95, 0.96, 1.06], hi: [1.08, 1.01, 0.88], sat: 1.04, con: 1.07 },
  studio: { sh: [1, 0.98, 1], hi: [1.05, 1.01, 0.94], sat: 1, con: 1.03 },
};

// ---- motion blur: every pixel is smeared along the path it took since the last frame. Your own hands stay sharp when you turn, and smear when you swing
const BLUR = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uPrev: { value: new THREE.Matrix4() }, uRange: { value: new THREE.Vector2() }, uNear: { value: 1.2 }, uK: { value: 0 }, uGrip: { value: new THREE.Vector2() }, uTip: { value: new THREE.Vector2() }, uSwing: { value: new THREE.Vector2() } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform mat4 uPrev; uniform vec2 uRange, uGrip, uTip, uSwing; uniform float uNear, uK; varying vec2 vUv;
    float far(vec2 p){ float d = texture2D(tDepth, p).x; return step(uNear, uRange.x * uRange.y / (uRange.y - d * (uRange.y - uRange.x))); }
    void main(){
      vec4 own = texture2D(tDiffuse, vUv); float mine = far(vUv), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec4 q = uPrev * vec4(vec3(vUv, texture2D(tDepth, vUv).x) * 2.0 - 1.0, 1.0); vec2 v = mine * (vUv - (q.xy / q.w * 0.5 + 0.5)) * uK; float l = length(v); if (l > 0.035) v *= 0.035 / l;
      vec4 c = own; float n = 1.0;
      if (l > 0.0006) for (int i = 0; i < 8; i++) { vec2 p = vUv + v * ((float(i) + j) / 8.0 - 0.5); float w = far(p); c += texture2D(tDiffuse, p) * w; n += w; }
      c /= n;
      if (dot(uSwing, uSwing) > 0.0) { // the weapon: spread out along its arc, over whatever is behind it
        vec2 s = uSwing * clamp(distance(vUv, uGrip) / max(distance(uTip, uGrip), 0.05), 0.0, 1.2); vec4 a = vec4(0.0), b = vec4(0.0); float m = 0.0;
        for (int i = 0; i < 8; i++) { vec2 p = vUv + s * ((float(i) + j) / 8.0 - 0.5); float w = 1.0 - far(p); vec4 t = texture2D(tDiffuse, p); a += t * w; b += t * (1.0 - w); m += w; }
        if (m > 0.0) c = mix(mine > 0.5 ? c : m < 8.0 ? b / (8.0 - m) : own, a / m, m / 8.0);
      }
      gl_FragColor = c; }`,
};

export function makeStyle(name, renderer, quality) {
  const realistic = name === 'realistic';
  const mats = new Map();
  const S = { open: false, name, realistic, quality, Q: QUALITY[quality], envI: 1, composer: null, grainPass: null, look: {}, blur: true, baked: null, exposure: 1 };

  S.mat = (kind, color = 0xffffff, o = {}) => {
    const key = `${kind}|${color}|${o.map ? o.map.uuid : ''}`;
    if (mats.has(key)) return mats.get(key);
    let m;
    if (kind === 'screen' || kind === 'emissive' || kind === 'photo' && !realistic) {
      m = new THREE.MeshBasicMaterial({ color, map: o.map || null, toneMapped: kind !== 'emissive' });
      if (realistic && S.Q.post) m.color.multiplyScalar(kind === 'emissive' ? 3 : 1.3); // really brighter than the room
      if (realistic) lit(m, kind === 'emissive' ? 2 : 1.35);
    } else if (!realistic) {
      const glass = kind === 'glass' || kind === 'mirror' || kind === 'liquid';
      m = new THREE.MeshToonMaterial({ color: kind === 'mirror' ? 0xbfe6ff : color, gradientMap: grad, transparent: glass, opacity: glass ? 0.72 : 1, map: o.map || null });
    } else {
      const env = S.envI, C = new THREE.Color(color), sat = 1 - Math.min(C.r, C.g, C.b);
      if (kind === 'liquid') m = new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.6, roughness: 0.04, depthWrite: false, envMapIntensity: env });
      else if (kind === 'glass') { // coloured glass holds back more light than clear glass
        m = new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.05 + 0.5 * sat, roughness: 0.04, envMapIntensity: env, depthWrite: false }); m.onBeforeCompile = glassCompile;
      } else if (kind === 'mirror') m = new THREE.MeshStandardMaterial({ color: 0xe8eef0, metalness: 1, roughness: 0.02, envMapIntensity: env });
      else if (kind === 'ceramic') m = new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.12, envMapIntensity: env });
      else if (kind === 'metal') m = new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: 0.34, envMapIntensity: env * 1.15 });
      else if (kind === 'paint') m = new THREE.MeshPhysicalMaterial({ color, metalness: 0.25, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: env });
      else if (kind === 'wood') { m = new THREE.MeshStandardMaterial({ color: o.map ? color : lift(color, 1.35), map: o.map || tex('kitchen_wood', 'diff', 1, 1), roughness: 0.62, envMapIntensity: env }); if (!o.map) { m.normalMap = tex('kitchen_wood', 'nor', 1, 1); m.normalScale.set(0.5, 0.5); m.roughnessMap = tex('kitchen_wood', 'rough', 1, 1); m.roughness = 1.1; } m.userData = { m: 0.9, grain: 'v' }; }
      else if (kind === 'stone') { m = new THREE.MeshStandardMaterial({ color: lift(color, 3.4).multiply(new THREE.Color(0.8, 1, 1.4)), map: tex('concrete_floor_damaged_01', 'diff', 0.5, 0.5), normalMap: tex('concrete_floor_damaged_01', 'nor', 0.5, 0.5), roughnessMap: tex('concrete_floor_damaged_01', 'rough', 0.5, 0.5), roughness: 0.98, envMapIntensity: env }); m.userData = { m: 2 }; }
      else if (kind === 'photo') m = new THREE.MeshStandardMaterial({ color, map: o.map || null, roughness: 0.55, envMapIntensity: env }); // printed or painted: lit like everything else
      else if (kind === 'clay') m = new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, envMapIntensity: env });
      else if (kind === 'wax') m = seeThrough(new THREE.MeshStandardMaterial({ color, roughness: 0.45, envMapIntensity: env, emissive: 0x7a2c08, emissiveIntensity: 0.5 }), 'wax'); // a candle, lit from inside by its own flame
      else if (kind === 'fabric' || kind === 'thin') { const w = generate('weave'); m = new THREE.MeshStandardMaterial({ color, map: w.diff, normalMap: w.nor, roughness: 0.95, envMapIntensity: env }); m.userData = { m: 0.35 }; if (kind === 'thin') seeThrough(m, 'cloth'); }
      else m = new THREE.MeshStandardMaterial({ color, roughness: kind === 'electronics' ? 0.42 : 0.48, metalness: 0, envMapIntensity: env, map: o.map || null });
      if (kind !== 'glass') grounded(m);
      if (quality !== 'low' && !o.map && WORN[kind]) m.defines = { ...m.defines, WEAR: WORN[kind] };
    }
    mats.set(key, m); return m;
  };

  // room surfaces: photo textures when realistic, flat colours when stylized
  S.surface = (sname, rx = 1, ry = 1, tint) => {
    const s = SURF[sname], key = `surf|${sname}|${rx}|${ry}|${tint}`;
    if (mats.has(key)) return mats.get(key);
    if (!realistic) { const m = new THREE.MeshToonMaterial({ color: tint ?? s.color, gradientMap: grad }); mats.set(key, m); return m; }
    const t = k => { if (!s.gen) return tex(s.id, k, 1, 1); return generate(s.gen)[k]; };
    const m = grounded(new THREE.MeshStandardMaterial({ color: lift(tint ?? 0xffffff, s.lift || 1), map: t('diff'), normalMap: t('nor'), roughnessMap: t('rough'), metalness: s.metal || 0, envMapIntensity: S.envI }));
    m.userData.m = s.m; m.userData.grain = s.grain; m.userData.rep = [rx, ry];
    mats.set(key, m); return m;
  };

  S.lit = m => realistic ? lit(m) : m;
  S.wettable = (m, shine, pool) => realistic ? wettable(m, shine, pool) : m;
  S.mirror = { on: false, y: 0, hide: [], far: 80 }; // main.js says when something shiny could be in view
  S.outline = (obj, k = 1.05) => {
    if (realistic) return obj;
    const list = []; obj.traverse(m => { if (m.isMesh && !m.userData.ol && !m.userData.noOutline) list.push(m); });
    for (const m of list) { const o = new THREE.Mesh(m.geometry, OUTLINE); o.userData.ol = true; o.scale.setScalar(k); o.castShadow = false; m.add(o); }
    return obj;
  };

  S.setup = (scene, camera, sceneDef) => {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = realistic && quality !== 'low' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    renderer.toneMapping = realistic ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    S.mood = sceneDef.exposure ?? 1; S.look = LOOK[sceneDef.id] || LOOK.classic; renderer.toneMappingExposure = 1;
    if (realistic) {
      if (!envTex) { const pm = new THREE.PMREMGenerator(renderer); envTex = pm.fromScene(new RoomEnvironment(renderer), 0.04).texture; pm.dispose(); }
      if (!darkEnv) { const pm = new THREE.PMREMGenerator(renderer); darkEnv = pm.fromScene(new THREE.Scene()).texture; pm.dispose(); }
      S.open = !!sceneDef.open; scene.environment = S.open ? envTex : darkEnv; // rooms get their own light bounced back at them, see S.bake
    }
    S.setQuality(quality, scene, camera);
  };

  // Light bouncing round the room: photograph the room from its middle in every direction and light everything with that,
  // a few times over, so each picture has the bounces before it. Then set the exposure the way an eye would adapt.
  S.bake = (scene, at, hide = [], twice = true) => {
    if (!realistic || !scene.environment || S.open) return; noMirror();
    const seen = hide.filter(o => o && o.visible); seen.forEach(o => { o.visible = false; });
    const pm = new THREE.PMREMGenerator(renderer), holder = new THREE.Scene(), old = S.baked, tm = renderer.toneMapping;
    holder.position.set(-at.x, -at.y, -at.z); // the generator looks out from the origin, so move the room round it
    const kids = scene.children.slice(); holder.background = scene.background; holder.fog = scene.fog; kids.forEach(k => holder.add(k));
    let rt = null; for (let i = 0; i < (twice ? 3 : 1); i++) { holder.environment = rt ? rt.texture : scene.environment; const next = pm.fromScene(holder, 0, 0.1, 100); rt?.dispose(); rt = next; }
    kids.forEach(k => scene.add(k)); pm.dispose(); renderer.toneMapping = tm;
    scene.environment = rt.texture; S.baked = rt; old?.dispose(); seen.forEach(o => { o.visible = true; });
  };
  // outdoors the light comes from the sky itself: photograph it, in full brightness range, and light everything with that
  S.skyLight = (scene, dome) => {
    if (!realistic || !scene.environment) return; noMirror(); // no environment at all = blackout
    const pm = new THREE.PMREMGenerator(renderer), tm = renderer.toneMapping, rt = pm.fromScene(dome, 0.02, 0.1, 5000); pm.dispose(); renderer.toneMapping = tm; const old = S.baked; scene.environment = rt.texture; S.baked = rt; old?.dispose();
  };
  const HALF = THREE.DataUtils, GLINT = 5;
  S.expose = (scene, at, yaw = 0) => {
    noMirror();
    if (!realistic || S.open) { if (realistic) { S.exposure = S.mood; renderer.toneMappingExposure = S.mood; } return; }
    const w = 40, h = 24, rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }), cam = new THREE.PerspectiveCamera(75, w / h, 0.1, 100), px = new Uint16Array(w * h * 4), tone = [0, 0, 0]; let sum = 0, n = 0; cam.rotation.order = 'YXZ'; cam.position.set(at.x, 1.6, at.z);
    for (let k = 0; k < 4; k++) { cam.rotation.set(-0.12, yaw + k * Math.PI / 2, 0); renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); const wt = k ? 1 : 3;
      for (let i = 0; i < px.length; i += 4) { const c = [0, 1, 2].map(j => HALF.fromHalfFloat(px[i + j])), l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; if (l < 1.5) c.forEach((v, j) => { tone[j] += v; }); sum += Math.log(0.003 + Math.min(4, l)) * wt; n += wt; } }
    renderer.setRenderTarget(null); rt.dispose(); const avg = Math.exp(sum / n); S.avg = avg;
    S.exposure = S.mood * Math.min(3.2, Math.max(0.45, Math.pow(0.17 / avg, 0.62))); renderer.toneMappingExposure = S.exposure;
    const gr = (tone[0] + tone[1] + tone[2]) / 3 || 1; S.balance = tone.map(v => Math.min(1.3, Math.max(0.8, Math.pow(gr / Math.max(v, 1e-4), 0.42)))); S.grainPass?.uniforms.balance.value.set(...S.balance); // eyes get used to the colour of the light, partly
    const sc = Math.pow(S.exposure, -0.8); scene.traverse(o => { const m = o.material; if (m?.isMeshBasicMaterial && m.map && !m.userData.sc) { m.userData.sc = sc; m.color.multiplyScalar(sc); } }); // screens and signs keep their own brightness
    if (S.bloom) S.bloom.threshold = GLINT / S.exposure;
  };

  S.setQuality = (q, scene, camera, k = 1, half = false) => { // k: share of the sharpness, half: shadows every other frame
    const type = realistic && q !== 'low' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; if (renderer.shadowMap.type !== type) { renderer.shadowMap.type = type; scene.traverse(o => { for (const m of [o.material].flat()) if (m) m.needsUpdate = true; }); }
    S.half = half; nth = 0; renderer.shadowMap.autoUpdate = true;
    S.quality = q; S.Q = QUALITY[q]; const L = S.look, tint = document.getElementById('grade');
    tint.style.background = realistic && !S.Q.post ? `linear-gradient(rgb(${L.hi.map(v => v * 128 | 0)}),rgb(${L.sh.map(v => v * 128 | 0)}))` : ''; // no effects pass at this quality: a plain tint over the picture instead
    renderer.setPixelRatio(Math.min(devicePixelRatio, realistic ? S.Q.pr : 2) * k);
    scene.traverse(o => { if (o.isLight && o.castShadow) { o.shadow.mapSize.set(S.Q.shadow, S.Q.shadow); o.shadow.map?.dispose(); o.shadow.map = null; } });
    if (S.composer) { S.composer.passes.forEach(p => p.dispose?.()); S.composer.dispose(); S.composer = null; }
    if (realistic && S.Q.post) {
      const w = innerWidth, h = innerHeight, pr = renderer.getPixelRatio(), c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w * pr, h * pr, THREE.UnsignedIntType) })); c.setPixelRatio(pr); // samples: smooth edges
      c.addPass(new RenderPass(scene, camera));
      const mb = S.blurPass = new ShaderPass(BLUR), draw = mb.render; mb.enabled = false; mb.render = (R, w2, r2) => { mb.uniforms.tDepth.value = r2.depthTexture; draw.call(mb, R, w2, r2); }; c.addPass(mb); last = null;
      if (S.Q.ssao) { const ao = new SSAOPass(scene, camera, w, h); ao.kernelRadius = 0.6; ao.minDistance = 0.002; ao.maxDistance = 0.06; const hide = ao.overrideVisibility; ao.overrideVisibility = () => { hide.call(ao); ao.scene.traverse(o => { if (o.isSprite || o.isMesh && o.material.isShaderMaterial) o.visible = false; }); }; c.addPass(ao); // beams of light and puffs of dust cast no shade
      }
      c.addPass(S.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.42, 0.6, GLINT / S.exposure)); S.bloom.materialHighPassFilter.fragmentShader = GLOW_PICK;
      c.addPass(new OutputPass());
      S.grainPass = new ShaderPass({
        uniforms: { tDiffuse: { value: null }, time: { value: 0 }, balance: { value: new THREE.Vector3(...(S.balance || [1, 1, 1])) }, sh: { value: new THREE.Vector3(...L.sh) }, hi: { value: new THREE.Vector3(...L.hi) }, sc: { value: new THREE.Vector2(L.sat, L.con) } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `uniform sampler2D tDiffuse; uniform float time; uniform vec3 balance, sh, hi; uniform vec2 sc; varying vec2 vUv;
          void main(){ vec4 c=texture2D(tDiffuse,vUv); float hl=max(c.r,max(c.g,c.b)); c.rgb*=mix(pow(balance,vec3(.4545)),vec3(1.0),hl*hl*hl); float n=fract(sin(dot(floor(vUv*vec2(1100.,620.))+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453), l=dot(c.rgb,vec3(.3,.6,.1));
          c.rgb*=mix(sh,hi,smoothstep(0.08,0.8,l)); c.rgb=mix(vec3(l),c.rgb,sc.x); c.rgb=mix(c.rgb,c.rgb*c.rgb*(3.0-2.0*c.rgb),(sc.y-1.0)*4.0); c.rgb+=(n-0.5)*0.022*(1.0-l*0.7); float v=smoothstep(0.95,0.35,distance(vUv,vec2(0.5))); c.rgb*=mix(0.74,1.0,v); gl_FragColor=vec4(c.rgb,1.0); }` });
      c.addPass(S.grainPass); // after tone mapping: a breath of film grain and darker corners
      c.setSize(w, h); S.composer = c;
    }
  };
  // how far the view moved since the last frame; nothing to do (and no cost) while you stand still
  let last = null, nth = 0; const vp = new THREE.Matrix4(), was = new THREE.Matrix4(), dirA = new THREE.Vector3(), posA = new THREE.Vector3();
  function smear(cam) {
    const u = S.blurPass.uniforms, now = performance.now(), sw = S.swing; cam.updateMatrixWorld(); vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const dir = cam.getWorldDirection(dirA), pos = posA.setFromMatrixPosition(cam.matrixWorld);
    const turn = last && last.cam === cam ? last.dir.angleTo(dir) : 9, step = last ? last.pos.distanceTo(pos) : 9, dt = last ? Math.max(4, now - last.at) : 16, ok = S.blur && turn < 0.7 && step < 1.5; // a bigger jump is a cut, not a move
    const moving = ok && (turn > 0.004 || step > 0.03), k = Math.min(0.6, 9 / dt), swing = S.blur && sw && sw.v.length() * k > 0.004; // the shutter stays open for 9 ms, however slow the frames come
    S.blurPass.enabled = !!(moving || swing);
    if (S.blurPass.enabled) { u.uPrev.value.multiplyMatrices(last ? last.vp : vp, was.copy(vp).invert()); u.uK.value = moving ? k : 0; u.uRange.value.set(cam.near, cam.far); u.uNear.value = S.near || 1.2; if (swing) { u.uGrip.value.copy(sw.grip); u.uTip.value.copy(sw.tip); u.uSwing.value.copy(sw.v).multiplyScalar(k).clampLength(0, 0.12); } else u.uSwing.value.set(0, 0); }
    last ||= { vp: new THREE.Matrix4(), dir: new THREE.Vector3(), pos: new THREE.Vector3() }; last.vp.copy(vp); last.dir.copy(dir); last.pos.copy(pos); last.at = now; last.cam = cam;
  }
  S.resize = (w, h) => S.composer && S.composer.setSize(w, h);
  S.render = (scene, camera, t) => {
    if (S.half) renderer.shadowMap.autoUpdate = !(nth++ % 2);
    scene.updateMatrixWorld(); scene.matrixWorldAutoUpdate = false; // once is enough for the mirror, the picture and the shading pass
    WET.uTime.value = t % 1000; FIRE_EV.value = Math.pow(S.exposure, 0.8); if (S.composer && S.mirror.on) drawMirror(renderer, scene, camera, { ...S.mirror, scale: S.Q.ssao ? 0.6 : 0.4, every: (S.Q.ssao ? 1 : 2) + (S.mirror.far < 80 ? 1 : 0) }); else if (WET.uMirK.value) noMirror();
    if (S.composer) { for (const p of S.composer.passes) if ('camera' in p) { p.camera = camera; if ('scene' in p) p.scene = scene; } S.grainPass.uniforms.time.value = t % 10; smear(camera); S.composer.render(); } else renderer.render(scene, camera); scene.matrixWorldAutoUpdate = true; // the camera can change (third person, driving)
  };
  return S;
}

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.userData.redraw = () => { draw(c.getContext('2d'), w, h); t.needsUpdate = true; };
  return t;
}
