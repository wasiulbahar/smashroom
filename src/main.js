import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { blobTex, softBox } from './props.js?v=45';
import { JOBS, UPGRADES, fresh as freshCareer, totalStars, lockOf, nextJob, settle as settleJob, priceOf, buy } from './career.js?v=45';
import { planTour } from './tour.js?v=45';
import { makePace } from './pace.js?v=45';
import { makeTraffic } from './traffic.js?v=45';
import { makeStyle, detectGPU, canvasTex, texturesReady, setRoomBox } from './style.js?v=45';
import { buildGear, SCENES } from './scenes.js?v=45';
import { WET, makeFlame } from './firewater.js?v=45';
import { dentMesh, createItems, DEFS } from './items.js?v=45';
import * as A from './audio.js?v=45';
import { preloadItemModels, loading } from './models.js?v=45';
import { createClayFigure, preloadClayBody } from './clay.js?v=45';
import { makeArms, swingPose, turn, windUp, carryArc } from './arms.js?v=45';
import { createReplay } from './replay.js?v=45';
import { clayBody } from './clay.js?v=45';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const isTouch = matchMedia('(pointer:coarse)').matches;
const SESSION = 120;

const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight, false);
const gpu = detectGPU(renderer);

// ---------- saved progress (this browser only)
const SAVE_KEY = 'smashroom.v2';
const save = (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch (e) { return {}; } })();
save.points ??= 0; save.smashed ??= 0; save.best ??= {}; save.vol ??= { master: 1, music: 1, sfx: 1 }; save.vol.amb ??= 1; save.done ??= {}; save.set ??= {}; save.set = { sens: 1, invert: false, fov: 72, shake: true, cine: true, blur: !isTouch, aim: true, btn: 1, ...save.set }; save.career = { ...freshCareer(), ...save.career }; save.stats ??= {}; save.ach ??= {}; save.words ??= ''; save.view ??= 'fp';
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} };

const WEAPONS = {
  hands: { name: 'Bare hands', desc: 'Punch (click), slap (F), kick (Space). Made for the clay figure.', power: 1, reach: 1.6, cone: 0.82, speed: 0.22, knock: 5, hands: true },
  bat: { name: 'Baseball bat', desc: 'Balanced, quick. Sends things flying.', power: 1, reach: 2.2, cone: 0.8, speed: 0.34, knock: 9 },
  hammer: { name: 'Sledgehammer', desc: 'Slow but brutal. Hits everything in front.', power: 2, reach: 2.0, cone: 0.7, speed: 0.6, knock: 7, area: true, heavy: true },
  crowbar: { name: 'Crowbar', desc: 'Fastest swing. Extra damage to electronics.', power: 1, reach: 2.4, cone: 0.86, speed: 0.26, knock: 8, bonus: 'electronics' },
  pan: { name: 'Frying pan', desc: 'Wide swing, loud BONG. Hits a whole row.', power: 1, reach: 1.9, cone: 0.62, speed: 0.3, knock: 10, area: true, unlock: { pts: 1500 } },
  golf: { name: 'Golf club', desc: 'Longest reach. Launches things across the room.', power: 1, reach: 2.7, cone: 0.88, speed: 0.22, knock: 14, unlock: { smashed: 120 } },
  axe: { name: 'Fire axe', desc: 'Splits wood: tables, shelves and chairs give way fast.', power: 2, reach: 2.1, cone: 0.76, speed: 0.45, knock: 8, bonus: 'wood', unlock: { ach: 'collapse' } },
  goldbat: { name: 'Golden bat', desc: 'A bat that pays: every break is worth 25% more.', power: 1, reach: 2.2, cone: 0.8, speed: 0.34, knock: 9, gold: true, unlock: { ach: 'missions' } },
  katana: { name: 'Katana', desc: 'Fast and razor sharp: slices things clean in two along your swing.', power: 3, reach: 2.2, cone: 0.86, speed: 0.24, knock: 3, slice: true },
  wreck: { name: 'Wrecking ball', desc: 'Calls down a crane ball that swings through whatever you point at.', tool: 'wreck', speed: 0.5, power: 0, reach: 1, cone: 1, knock: 0 },
  blower: { name: 'Leaf blower', desc: 'Hold to blast shards, dust and light things across the room.', tool: 'blow', speed: 0.2, power: 0, reach: 6, cone: 1, knock: 0 },
  cannon: { name: 'Ball cannon', desc: 'Fires heavy iron balls that smash through whatever is in the way. Press 8 for a ramp, 9 for a trampoline.', tool: 'cannon', speed: 0.9, power: 0, reach: 1, cone: 1, knock: 0 },
  grav: { name: 'Gravity gun', desc: 'Click to lift anything, even a TV or a car. Click again to fling it.', tool: 'grav', speed: 0.3, power: 0, reach: 15, cone: 1, knock: 0 },
  paintball: { name: 'Paintball gun', desc: 'Splat the room in colour. Pops glass, knocks small things over. Hold to keep firing.', tool: 'paint', speed: 0.14, power: 0, reach: 30, cone: 1, knock: 2 },
  bowling: { name: 'Bowling ball', desc: 'Roll a heavy ball into rows of bottles, stacks and dominoes.', tool: 'bowl', speed: 0.7, power: 0, reach: 1, cone: 1, knock: 0 },
  extinguisher: { name: 'Fire extinguisher', desc: 'Hold to blast foam. Shoves things around and coats everything white.', tool: 'foam', speed: 0.2, power: 0, reach: 4, cone: 1, knock: 0 },
  broom: { name: 'Broom', desc: 'Sweep the mess into a bin. Slow, quiet and oddly satisfying.', tool: 'broom', speed: 0.3, power: 0, reach: 1.6, cone: 1, knock: 0 },
  wrench: { name: 'Pipe wrench', desc: 'Heavy, double damage, still quick.', power: 2, reach: 2.1, cone: 0.8, speed: 0.4, knock: 9, unlock: { pts: 6000 } },
};
const unlocked = k => { const u = WEAPONS[k].unlock; return !u || (u.pts && save.points >= u.pts) || (u.smashed && save.smashed >= u.smashed) || (u.ach && !!save.ach[u.ach]); };
const unlockText = u => u.ach ? `achievement "${ACH.find(a => a.id === u.ach).name}"` : u.pts ? `${save.points.toLocaleString()} / ${u.pts.toLocaleString()} lifetime points` : `${save.smashed} / ${u.smashed} things smashed`;
const NAMES = { beachball: 'beach ball', gem: 'jewel', till: 'till', scrapcube: 'scrap cube', domino: 'domino', leg: 'table leg', plank: 'board', beam: 'wooden beam', coffeetable: 'coffee table', platestack: 'stack of plates', crt: 'old TV', tv: 'TV', beermug: 'beer mug', wineglass: 'wine glass', fishbowl: 'fish bowl', watercooler: 'water cooler', cinder: 'cinder block', fork: 'cutlery', flowerpot: 'plant pot', pillow: 'cushion', teddy: 'teddy bear', cardbox: 'cardboard box', papers: 'stack of paper' };
// what the business end of each weapon is made of: it changes the sound of every hit
const TOOLMAT = { bat: 'wood', goldbat: 'steel', hammer: 'iron', crowbar: 'steel', pan: 'steel', golf: 'steel', axe: 'iron', katana: 'blade', wrench: 'steel' };
const toolMat = () => atk === 'swing' ? TOOLMAT[opts.weapon] : atk === 'held' && held ? { wood: 'wood', metal: 'steel', stone: 'iron' }[held.def.kind] : null;
const nameOf = k => NAMES[k] || k;
const GMODES = {
  classic: { name: 'Classic', desc: 'Two minutes. Score as much as you can.' },
  zen: { name: 'Zen', desc: 'No timer, calm music. Smash at your own pace.' },
  attack: { name: 'Time attack', desc: 'Clear the whole room as fast as you can.' },
  targets: { name: 'Target practice', desc: 'Throw things at targets on the walls. 90 seconds.' },
  build: { name: 'Build & smash', desc: 'No timer. Set up dominoes, towers and pyramids with keys 1 to 7, then knock them down.' },
};
const vibrate = ms => { if (isTouch) try { navigator.vibrate?.(ms); } catch (e) {} };

// ---------- world
let opts = { mode: null, scene: 'classic', weapon: 'bat', quality: 'auto', music: true, gm: 'classic' };
let S, scene, world, camera, I, room, pivot, weaponMesh, photoTex = null, W = WEAPONS.bat, figure = null;
// lighter and lighter settings to fall back on: q = quality, k = share of the picture's sharpness, half = shadows redrawn every other frame
const LADDER = [['high', 1], ['medium', 1], ['medium', 0.8], ['low', 1], ['low', 0.8, true], ['low', 0.65, true]], PLAIN = [1, 0.75, 0.56, 0.42].map((k, i) => ['medium', k, i > 1]);
const paceAt = {}, paceKey = () => opts.mode + opts.scene, steps = () => opts.mode !== 'realistic' ? PLAIN.filter(([, k]) => k === 1 || Math.min(devicePixelRatio, 2) * k >= 0.7) : opts.quality === 'auto' ? LADDER.slice(LADDER.findIndex(([q]) => q === gpu.tier)) : [[opts.quality, 1]];
let pace = null, paceTold = false;
const qualityFor = () => (steps()[paceAt[paceKey()] || 0] || steps()[0])[0]; // a room that ran slow before starts out light
function applyPace() { const [q, k, half] = steps()[pace.at]; S.setQuality(q, scene, camera, k, half); capLights(); }
function capLights() { // light budget: below High quality only the strongest few point and spot lights stay on (each one costs on every pixel)
  const cap = vr.on ? 4 : S.quality === 'high' ? 99 : S.quality === 'medium' ? 8 : 4, ls = []; scene.traverse(o => { if (o.isPointLight || o.isSpotLight) ls.push(o); });
  ls.sort((a, b) => b.intensity - a.intensity).slice(cap).forEach(l => { l.visible = false; }); }

// a phone held upright only shows a narrow slice of the room, so open the view up until it is about as wide as it is comfortable
const viewFov = () => { const a = innerWidth / innerHeight, f = save.set.fov; return a >= 1 ? f : Math.max(f, Math.min(98, Math.atan(Math.tan(f * 0.44 * Math.PI / 180) / a) * 360 / Math.PI)); };
function disposeScene(sc) {
  if (!sc) return;
  const drawn = t => { if (t?.userData?.redraw) t.dispose(); }; drawn(sc.background); // signs, skies and windows drawn for this room; photo textures are shared, so they stay
  sc.traverse(o => { o.geometry?.dispose?.(); if (o.material) [].concat(o.material).forEach(m => { Object.values(m).forEach(drawn); m.dispose?.(); }); });
}
function build() {
  disposeScene(scene); S?.baked?.dispose(); S?.composer?.passes.forEach(p => p.dispose?.()); S?.composer?.dispose();
  scene = new THREE.Scene();
  world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
  world.allowSleep = true; world.broadphase = new CANNON.SAPBroadphase(world);
  world.defaultContactMaterial.friction = 0.45; world.defaultContactMaterial.restitution = 0.12;
  camera = new THREE.PerspectiveCamera(save.set.fov, innerWidth / innerHeight, 0.05, 80); camera.rotation.order = 'YXZ'; scene.add(camera);
  const def = SCENES[opts.scene];
  S = makeStyle(opts.mode, renderer, qualityFor()); S.envI = S.realistic && !def.open ? 1.5 : def.env; setRoomBox([-1e3, 0, -1e3], [1e3, 1e3, 1e3]);
  I = createItems({ scene, world, S, onBreak, onClink });
  I.photo = photoTex; A.setFloor(STEP[opts.scene]); I.onChip = chipFx;
  I.floorAt = p => { const s = room.shell; if (s) { p.x = Math.max(-s.w / 2 + 0.05, Math.min(s.w / 2 - 0.05, p.x)); p.z = Math.max(s.oz - s.d / 2 + 0.05, Math.min(s.oz + s.d / 2 - 0.05, p.z)); } const h = surfaceHit(v4.copy(p).setY(p.y + 0.05).clone(), DOWN, 4); return h && h.normal.y > 0.7 ? h.point.y : 0; }; // where a feather would come to rest
  room = def.build({ scene, world, S, items: I }); room.dress?.(def.trim);
  if (room.shell) { const { w, d, h, oz } = room.shell; setRoomBox([-w / 2, 0, oz - d / 2], [w / 2, h, oz + d / 2]); }
  world.gravity.set(0, room.gravity ?? -9.82, 0); // the space station floats
  capLights(); pace = makePace(steps().length, isTouch ? 40 : 28, Math.min(paceAt[paceKey()] || 0, steps().length - 1));
  figure = room.clay ? createClayFigure({ scene, world, S, items: I, ...room.clay, onLoose: c => I.chunks.push(c) }) : null;
  S.setup(scene, camera, { ...def, id: opts.scene });
  pivot = new THREE.Group(); camera.add(pivot); equip(opts.weapon);
  const sea = season(); if (sea && room.pool.length) room.pool = room.pool.concat(SEASON_ITEMS[sea]); // holiday things mixed into the room
  I.batch(room.pool, room.slots, opts.gm === 'build' ? 10 : batchSize());
  applyWords(); fireworks = []; fwT = 0; room.extra = []; broken = 0; fires = []; wet = 0; WET.uWet.value = WET.uRain.value = 0; fireSnd?.stop(); fireSnd = null; fireLight = null; toys = 0; jumpT = 0; floorHits = []; basement = null; floorY = 0; fall = null; storm = null; hot = []; drawDom = null; if (story) endStory(); stopSprinklers(); cityAlarms.forEach(a => a.sound?.stop()); cityAlarms = [];
  I.silly = !!opts.silly; if (opts.silly) { world.defaultContactMaterial.restitution = 0.72; if (!room.gravity) world.gravity.set(0, -7.5, 0); }
  spawnPet(); setupZen(); vrRig(); rushT = performance.now() + 4000; pressT = 0; pressSnd?.stop(); pressSnd = null; beltT = 0; boss = null; bossAt = performance.now() + 25000; $('boss').classList.add('hidden');
  I.onBossHit = it => { it.pop = 1; A.at(it.body.position, () => A.SFX[it.def.kind]?.(0.5, 0.7)); shake = Math.max(shake, 0.08); };
  if (!room.open && !room.calm && room.pool.length && opts.gm !== 'build' && Math.random() < 0.45) dominoRun();
  if (Math.random() < 0.7) I.pyramid(room.slots);
  spawnPhotos();
  boomLight = new THREE.PointLight(0xffa040, 0, 12, 2); scene.add(boomLight); fx = [];
  applyBlackout();
  held = null; hlTarget = null; hlMeshes = []; charging = false; swingT = -1; marks = []; puffs = []; smokers = []; recoil = 0; swingHold = 0; loose = []; springs = []; wallHits = []; pipes.forEach(P => P.sound?.stop()); pipes = []; resetHeat(); resetTools(); setupOpenWorld(); museumAlarm?.sound?.stop(); museumAlarm = null; breaches.forEach(b => b.sound?.stop()); breaches = [];
}
// once the pictures are in: let the light bounce round the room, then set the exposure to suit
const roomMid = () => { const [a, b, c, d] = room.bounds; return { x: (a + b) / 2, y: 1.5, z: (c + d) / 2 }; };
const relight = (twice = true) => S.bake(scene, roomMid(), [camera, ...I.list.filter(i => !i.def.fixed).map(i => i.mesh)], twice);
async function settleLight() {
  if (!S.realistic || vr.on) return; const sc = scene, light = () => { if (sc !== scene || isDark()) return; scene.updateMatrixWorld(true); relight(); S.expose(scene, room.start); };
  let late = false; const all = texturesReady(6e4).then(() => { if (late) light(); }); // slow connection: start anyway, then light the room again once the pictures are in
  await Promise.race([all, new Promise(r => setTimeout(r, 12000))]); light(); late = true;
}
let shades = null;
const SHADE = new THREE.Object3D();
function updateShades() { // one draw call: a soft dark patch where each thing at rest meets whatever it stands on
  if (!S.realistic || vr.on) return; if (shades?.parent !== scene) { shades = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex(), color: 0, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }), 160); shades.frustumCulled = false; shades.renderOrder = 1; scene.add(shades); }
  let n = 0; for (const it of I.list) { if (n >= 160 || it.fixed || it.dead || it.held || it.body.velocity.lengthSquared() > 0.25) continue; const b = it.body; if (b.aabbNeedsUpdate) b.updateAABB(); const lo = b.aabb.lowerBound, hi = b.aabb.upperBound;
    SHADE.position.set((lo.x + hi.x) / 2, lo.y + 0.006, (lo.z + hi.z) / 2); SHADE.scale.set((hi.x - lo.x) * 1.45, 1, (hi.z - lo.z) * 1.45); SHADE.updateMatrix(); shades.setMatrixAt(n++, SHADE.matrix); }
  shades.count = n; shades.instanceMatrix.needsUpdate = true;
}
const batchSize = () => room.batch ? (S.quality === 'low' ? 40 : room.batch) : Math.min(S.quality === 'low' ? 24 : 36, Math.max(16, Math.ceil(room.slots.length * 0.5))); // bigger rooms hold more
function spawnPhotos() {
  if (!photoTex || !room.photoSpots) return;
  if (I.list.some(i => i.key === 'cutout' && !i.dead)) return;
  for (const [x, z, ry] of room.photoSpots) I.add('cutout', x, 0.75, z, ry);
}

// ---------- weapons
function buildWeapon(key) {
  const g = new THREE.Group(), add = (geo, kind, c, y, x = 0, z = 0) => { const m = new THREE.Mesh(geo, S.mat(kind, c)); m.position.set(x, y, z); g.add(m); return m; };
  const C = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s), B = (w, h, d) => S.realistic ? softBox(w, h, d, 0.005) : new THREE.BoxGeometry(w, h, d);
  if (key === 'bat') { add(new THREE.LatheGeometry([[0, 0], [0.026, 0.002], [0.031, 0.012], [0.03, 0.022], [0.017, 0.036], [0.0145, 0.06], [0.0145, 0.2], [0.017, 0.34], [0.024, 0.48], [0.031, 0.6], [0.0335, 0.7], [0.0335, 0.8], [0.031, 0.835], [0.022, 0.855], [0, 0.862]].map(q => new THREE.Vector2(...q)), 28).translate(0, -0.43, 0), 'wood', 0xffdca8, 0.43); for (let i = 0; i < 15; i++) { const w = add(new THREE.TorusGeometry(0.0152, 0.0034, 6, 16), 'fabric', 0x1c1c20, 0.055 + i * 0.0105); w.rotation.x = Math.PI / 2 + 0.12; } }
  if (key === 'hammer') { add(C(0.016, 0.019, 0.88, 16), 'wood', 0xf0c890, 0.44); for (const [r1, r2, l, x] of [[0.055, 0.055, 0.17, 0], [0.055, 0.045, 0.03, 0.1], [0.045, 0.055, 0.03, -0.1]]) add(C(r1, r2, l, 8), 'metal', 0x6a7078, 0.84, x).rotation.z = Math.PI / 2; add(C(0.021, 0.021, 0.13, 12), 'plastic', 0x26262a, 0.76); add(C(0.021, 0.021, 0.2, 14), 'plastic', 0x1c1c20, 0.1); }
  if (key === 'crowbar') { add(C(0.016, 0.016, 0.78, 8), 'paint', 0xe0342f, 0.39); add(new THREE.TorusGeometry(0.05, 0.016, 8, 12, Math.PI), 'paint', 0xe0342f, 0.78, 0.05); add(B(0.04, 0.05, 0.02), 'metal', 0x59606e, 0); }
  if (key === 'pan') { add(C(0.018, 0.018, 0.4), 'plastic', 0x1a1a1a, 0.2); const p = add(C(0.17, 0.15, 0.04, 24), 'metal', 0x2b2b30, 0.55); p.rotation.x = Math.PI / 2; }
  if (key === 'golf') { add(C(0.008, 0.012, 0.95, 8), 'metal', 0xb8bcc4, 0.47); add(C(0.016, 0.016, 0.24), 'plastic', 0x222222, 0.12); add(B(0.1, 0.04, 0.03), 'metal', 0xd0d4dc, 0.95, 0.04); }
  if (key === 'goldbat') { add(new THREE.LatheGeometry([[0, 0], [0.026, 0.002], [0.031, 0.012], [0.03, 0.022], [0.017, 0.036], [0.0145, 0.06], [0.0145, 0.2], [0.017, 0.34], [0.024, 0.48], [0.031, 0.6], [0.0335, 0.7], [0.0335, 0.8], [0.031, 0.835], [0.022, 0.855], [0, 0.862]].map(q => new THREE.Vector2(...q)), 28).translate(0, -0.43, 0), 'metal', 0xffc93c, 0.43); for (let i = 0; i < 15; i++) { const w = add(new THREE.TorusGeometry(0.0152, 0.0034, 6, 16), 'fabric', 0x1c1c20, 0.055 + i * 0.0105); w.rotation.x = Math.PI / 2 + 0.12; } }
  if (key === 'axe') { add(C(0.02, 0.024, 0.85), 'wood', 0xb07a45, 0.425); { const blade = (pts, d) => { const q = new THREE.Shape(); q.moveTo(-0.03, 0.04); q.lineTo(0.05, 0.045); q.quadraticCurveTo(0.12, 0.06, pts, 0.1); q.quadraticCurveTo(pts + 0.035, 0, pts, -0.1); q.quadraticCurveTo(0.11, -0.05, 0.05, -0.045); q.lineTo(-0.03, -0.04); const g2 = new THREE.ExtrudeGeometry(q, { depth: d, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2 }); g2.translate(0, 0, -d / 2); return g2; }; add(blade(0.15, 0.02), 'paint', 0xb02a20, 0.8); add(blade(0.175, 0.006), 'metal', 0xd8dce2, 0.8); } add(B(0.06, 0.07, 0.035), 'metal', 0x59606e, 0.8, -0.04); }
  if (key === 'katana') { add(C(0.018, 0.018, 0.26, 10), 'fabric', 0x1a1a22, 0.13); add(B(0.1, 0.016, 0.06), 'metal', 0xc8a040, 0.27); add(B(0.032, 0.86, 0.006), 'metal', 0xe8ecf0, 0.71); add(B(0.03, 0.04, 0.006), 'metal', 0xe8ecf0, 1.15); }
  if (key === 'wreck') { add(B(0.09, 0.15, 0.05), 'plastic', 0xf0c020, 0, 0, -0.1); add(B(0.05, 0.025, 0.01), 'plastic', 0xc8202a, 0.04, 0, -0.07); const a = add(C(0.004, 0.004, 0.2, 6), 'metal', 0x2a2a2e, 0.17, 0.03, -0.1); g.userData.pose = 'gun'; }
  if (key === 'blower') { add(B(0.14, 0.16, 0.22), 'plastic', 0xd86a1a, -0.05, 0, 0); const t = add(C(0.04, 0.03, 0.6, 14), 'plastic', 0x2a2a2e, 0, 0, -0.38); t.rotation.x = Math.PI / 2; add(B(0.03, 0.1, 0.03), 'plastic', 0x2a2a2e, 0.09, 0, 0.05); g.userData.pose = 'gun'; }
  if (key === 'cannon') { const b = add(C(0.07, 0.085, 0.5, 18), 'metal', 0x2a2a2e, 0, 0, -0.18); b.rotation.x = Math.PI / 2; add(new THREE.TorusGeometry(0.075, 0.015, 8, 18), 'metal', 0x8a6a2a, 0, 0, -0.43); add(B(0.12, 0.1, 0.16), 'wood', 0x6a4a2a, -0.06, 0, 0.08); add(B(0.04, 0.12, 0.05), 'plastic', 0x1a1a1e, -0.1, 0, 0.12); g.userData.pose = 'gun'; }
  if (key === 'grav') { add(B(0.1, 0.12, 0.34), 'metal', 0x3a3e48, 0, 0, -0.05); for (const s of [-1, 1]) { const p = add(B(0.012, 0.012, 0.2), 'metal', 0xb8bcc4, 0.04 * s, 0.03 * s, -0.3); }
    add(new THREE.SphereGeometry(0.035, 14, 10), 'emissive', 0x6ad8ff, 0, 0, -0.24); add(B(0.04, 0.12, 0.05), 'plastic', 0x1a1a1e, -0.08, 0, 0.06); g.userData.pose = 'gun'; }
  if (key === 'paintball') { const b = add(B(0.07, 0.11, 0.32), 'plastic', 0x1e2a1e, 0, 0, -0.12); add(B(0.05, 0.14, 0.06), 'plastic', 0x1e2a1e, -0.09, 0.04); const br = add(C(0.016, 0.016, 0.34, 10), 'metal', 0x2a2a2e, 0.03, 0, -0.42); br.rotation.x = Math.PI / 2; add(new THREE.SphereGeometry(0.05, 14, 10), 'plastic', 0xf0c020, 0.08, 0, -0.08); g.userData.pose = 'gun'; }
  if (key === 'bowling') { add(new THREE.SphereGeometry(0.11, 24, 18), 'paint', 0x2a3a8a, 0, 0, 0); g.userData.pose = 'ball'; }
  if (key === 'extinguisher') { add(C(0.07, 0.07, 0.4, 18), 'paint', 0xc8202a, -0.16, 0.04, 0.02); add(C(0.03, 0.03, 0.06, 10), 'metal', 0x2a2a2e, 0.07, 0.04, 0.02); add(B(0.03, 0.03, 0.16), 'metal', 0x2a2a2e, 0.09, 0.04, -0.06);
    const n = add(C(0.035, 0.015, 0.14, 12), 'plastic', 0x111111, 0.09, 0.04, -0.2); n.rotation.x = -Math.PI / 2; g.userData.pose = 'ext'; }
  if (key === 'broom') { // handle from the hands down to a head resting on the floor in front
    const a = new THREE.Vector3(0.26, -0.22, -0.3), b = new THREE.Vector3(0.02, -0.5, -1.05), mid = a.clone().add(b).multiplyScalar(0.5), len = a.distanceTo(b);
    const s = add(C(0.015, 0.015, len, 8), 'wood', 0xc8a06a, mid.y, mid.x, mid.z); s.lookAt(a); s.rotateX(Math.PI / 2); // add() takes y before x; the handle points from the head up to the hands
    add(B(0.4, 0.05, 0.08), 'plastic', 0x2a6ad8, b.y, b.x, b.z); add(B(0.38, 0.1, 0.06), 'fabric', 0xd8c080, b.y - 0.07, b.x, b.z - 0.01); g.userData.pose = 'broom'; }
  if (key === 'wrench') { add(B(0.05, 0.6, 0.03), 'metal', 0xc0392b, 0.3); add(B(0.15, 0.12, 0.04), 'metal', 0x8a9099, 0.64); add(B(0.05, 0.08, 0.04), 'metal', 0x8a9099, 0.73, -0.05); }
  if (key === 'hands') {
    const leg = new THREE.Group(), L = (pts, m, y) => { const o = new THREE.Mesh(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(...q)), 22), m); o.position.y = y; leg.add(o); return o; };
    L([[0.055, 0], [0.062, 0.02], [0.068, 0.2], [0.085, 0.42], [0.08, 0.55], [0.1, 0.8]], S.mat('fabric', 0x2a4a7a), -0.68); // shin, calf, knee
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.17, 6, 16).rotateX(Math.PI / 2), S.mat('plastic', 0x2a1e16)); boot.position.set(0, -0.7, -0.08); boot.scale.y = 0.9; leg.add(boot);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.026, 0.3), S.mat('plastic', 0x101012)); sole.position.set(0, -0.752, -0.075); leg.add(sole); L([[0.056, 0], [0.066, 0.02], [0.064, 0.09]], S.mat('plastic', 0x2a1e16), -0.72);
    leg.visible = false; g.add(leg); g.userData = { leg };
  }
  g.traverse(m => { if (m.isMesh) m.castShadow = false; });
  return S.outline(g, key === 'hands' ? 1.04 : 1.08);
}
// ---------- Rewards for clearing rooms and side jobs
const OUTFITS = { classic: ['Classic', 0xffffff, 0], red: ['Red tracksuit', 0xff8a7a, 10], hivis: ['Hi-vis', 0xdfff5a, 25], night: ['Night shift', 0x8a9ad8, 40], gold: ['All gold', 0xffd070, 60] };
const roomsDone = () => Object.keys(save.done || {}).filter(k => SCENES[k]).length;
const goldOk = () => roomsDone() >= 5;
function rewardText() { const r = roomsDone(), j = save.stats.jobs || 0, next = Object.values(OUTFITS).find(o => o[2] > j);
  return `Rooms cleared ${r}/${Object.keys(STORIES).length} · Side jobs ${j}` + (r < 5 ? ` · Gold weapons at 5 rooms` : '') + (next ? ` · Next outfit at ${next[2]} jobs` : ''); }
function goldify(g) { g.traverse(m => { if (m.isMesh && !m.userData.ol && !m.userData.hl) m.material = S.mat('metal', 0xd4a530); }); }
function startDisco() {
  if (!opts.disco || !save.done[opts.scene] || room.open) return; scene.traverse(o => { if (o.isLight && !o.userData.keep) o.intensity *= o.isHemisphereLight ? 0.35 : 0.25; });
  const [x1, x2, z1, z2] = room.bounds, c = new THREE.Vector3((x1 + x2) / 2, 2.8, (z1 + z2) / 2), ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), S.mat('metal', 0xe8e8f0)); ball.position.copy(c); scene.add(ball);
  const spots = [0xff3a8a, 0x3ad8ff, 0xffd03a, 0x8a4aff].map((col, i) => { const L = new THREE.SpotLight(col, S.realistic ? 120 : 45, 20, 0.45, 0.4, 1); L.userData.keep = true; L.position.copy(c); scene.add(L, L.target); return L; });
  disco = { ball, spots, c };
}
let disco = null, arms = null;
function updateDisco(now) { if (!disco) return; disco.ball.rotation.y = now * 0.0006; disco.spots.forEach((L, i) => { const a = now * 0.0009 + i * Math.PI / 2; L.target.position.set(disco.c.x + Math.cos(a) * 3.5, 0, disco.c.z + Math.sin(a * 1.3) * 3.5); }); }
function equip(key) { toolStop(); if (weaponMesh) pivot.remove(weaponMesh); opts.weapon = key; W = WEAPONS[key]; if (up('arms') || up('hands')) W = { ...W, power: W.power * (1 + 0.3 * up('arms')), speed: W.speed * (1 - 0.08 * up('hands')) }; weaponMesh = buildWeapon(key); if (opts.goldSkin && goldOk()) goldify(weaponMesh); pivot.add(weaponMesh);
  if (!arms || arms.parent !== camera || arms.bare !== !!W.hands) { arms?.group.removeFromParent(); const o = OUTFITS[opts.outfit] || OUTFITS.classic; arms = makeArms(S, { bare: !!W.hands, sleeve: o === OUTFITS.classic ? 0x2f3550 : o[1] }); arms.parent = camera; arms.bare = !!W.hands; camera.add(arms.group); } }
// where each hand holds on, in the weapon's own space: a height up the handle, or [point, direction, thickness]
const GRIPS = { bat: { R: 0.185, L: 0.088, r: 0.018 }, goldbat: { R: 0.185, L: 0.088, r: 0.018 }, hammer: { R: 0.3, L: 0.07, r: 0.02, slide: 0.28 }, axe: { R: 0.32, L: 0.08, r: 0.023, slide: 0.24 }, crowbar: { R: 0.2, L: 0.09, r: 0.016 }, golf: { R: 0.165, L: 0.075, r: 0.016 }, katana: { R: 0.205, L: 0.075, r: 0.019 }, pan: { R: 0.15, r: 0.019 }, wrench: { R: 0.13, r: 0.025 },
  wreck: { R: [[0, -0.03, -0.1], [0, 1, 0], 0.036] }, blower: { R: [[0, 0.11, 0.05], [0, 0.3, 1], 0.018], L: [[0, -0.01, -0.3], [0, 0, 1], 0.036] }, cannon: { R: [[0, -0.1, 0.12], [0, 1, 0], 0.024], L: [[0, 0, -0.26], [0, 0, 1], 0.078] }, grav: { R: [[0, -0.09, 0.06], [0, 1, 0], 0.024], L: [[0, -0.01, -0.14], [0, 0, 1], 0.055] },
  paintball: { R: [[0.04, -0.1, 0], [0, 1, 0], 0.028], L: [[0, -0.02, -0.24], [0, 0, 1], 0.045] }, bowling: { R: [[0, 0, 0], [-0.3, 0.2, -1], 0.1] }, extinguisher: { R: [[0.04, 0.09, -0.04], [0, 0, 1], 0.017], L: [[0.04, -0.2, 0.02], [0, 1, 0], 0.068] }, broom: { R: [[0.26, -0.22, -0.3], [0.24, 0.28, 0.75], 0.016], L: [[0.19, -0.3, -0.52], [0.24, 0.28, 0.75], 0.016] } };

// ---------- game state
let state = 'menu', paused = false, timeLeft = SESSION, score = 0, smashed = 0, combo = 0, bestCombo = 0, comboTimer = 0, throws = 0;
let rageMeter = 0, rageUntil = 0, slowUntil = 0, shake = 0, restocking = false, byKind = {}, lastClink = 0;
let freezeUntil = 0, kick = 0, goldenAt = 0, elapsed = 0, figureDowned = false, targetsHit = 0, boomLight = null, fx = [];
const freeze = ms => { freezeUntil = Math.max(freezeUntil, performance.now() + ms); };
const SOOT = new THREE.Color(0x0c0a09);
const GOLD = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
const replay = createReplay($('c'));
const player = { x: 0, z: 2.6, yaw: 0, pitch: -0.18, bob: 0 };
const keys = {}, joy = { x: 0, y: 0 };
let mouseHeld = false, swingT = -1, hitDone = false;
let held = null, charging = false, chargeT = 0, hlTarget = null, hlMeshes = [];
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const HL = new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.BackSide, transparent: true, opacity: 0.85, depthWrite: false });

function onClink(kind, i, pos, size) { if (performance.now() - lastClink > 35) { lastClink = performance.now(); A.at(pos, () => A.SFX.land(kind, i, size)); } }
function chipFx(it, at) { A.at(at, () => A.SFX.strain(it.def.kind, 0.5)); puff(at, DUST[it.def.kind] || 0xbbbbbb, 2, 0.12, 0.1, 0.35); }

// ---------- dust, smoke and liquid
let puffs = [], smokers = [], puffTex = null, smokeT = 0;
function puff(p, color, n = 3, size = 0.25, rise = 0.3, op = 0.5, life = 1, vel = null, hot = false) {
  if (vr.on && puffs.length > 50) return; // VR: keep the smoke light
  puffTex ||= [0, 1, 2].map(() => canvasTex(128, 128, g => { g.clearRect(0, 0, 128, 128); for (let k = 0; k < 42; k++) { const a = rand(0, 6.28), d = Math.sqrt(Math.random()) * 34, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = rand(8, 22), v = Math.max(60, Math.min(255, 185 + (64 - y) * 1.7 + rand(-55, 55))) | 0, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${v},${v},${v},.42)`); q.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } })); // billows, lit from above
  const lit = S.realistic && !hot ? Math.min(1.2, Math.max(0.04, (S.avg ?? 0.2) / 0.22)) : 1; // smoke isn't a lamp: it is only as bright as the room
  for (let i = 0; i < n; i++) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: pick(puffTex), color, transparent: true, opacity: op, depthWrite: false, rotation: rand(0, 6.28) })); m.material.color.multiplyScalar(lit);
    m.position.set(p.x + rand(-0.1, 0.1), p.y + rand(-0.05, 0.1), p.z + rand(-0.1, 0.1)); m.scale.setScalar(size * 0.5); scene.add(m);
    puffs.push({ m, v: vel ? new THREE.Vector3(vel.x + rand(-0.6, 0.6), vel.y + rand(-0.3, 0.5), vel.z + rand(-0.6, 0.6)) : new THREE.Vector3(rand(-0.5, 0.5), rise + rand(0, 0.3), rand(-0.5, 0.5)), life: 0, max: rand(0.7, 1.4) * life, size, op, hot, spin: rand(-0.8, 0.8) });
  }
  while (puffs.length > 170) { const o = puffs.shift(); scene.remove(o.m); o.m.material.dispose(); }
}
const DUST = { glass: 0x9aa4aa, ceramic: 0xe8e2d6, electronics: 0x8a8a92, wood: 0xb89a70, stone: 0xb0aaa2, plastic: 0xd0d0d8, photo: 0xb89a70, explosive: 0x555555, fabric: 0xe8e0d4, paper: 0xc8b090 };
const LIQUID = { bottle: 0x9a6a2a, beermug: 0xd9a22a, wineglass: 0x7a1030, jug: 0x9fd0ff, teapot: 0x8a5a2a, fishbowl: 0x6fc3ff, watercooler: 0x6fc3ff, jar: 0xc9882a };
const DOWN = new THREE.Vector3(0, -1, 0);

// ---------- damage you can see before something breaks
function itemHitPoint(it) {
  const o = camera.getWorldPosition(new THREE.Vector3()), f = camera.getWorldDirection(new THREE.Vector3());
  ray.set(o, f); ray.far = 6;
  const h = ray.intersectObject(it.mesh, true).find(x => x.face && !x.object.userData.ol && !x.object.userData.hl && !x.object.userData.gold);
  if (!h) return null;
  const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.dot(f) > 0) n.negate();
  return { point: h.point.clone(), normal: n };
}
function damageDecal(it, h, type, size, color = 0xffffff) {
  it.decals = (it.decals || 0) + 1; if (it.decals > 6) return;
  const root = it.mesh; root.updateMatrixWorld(true);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: markTex(type), color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, side: THREE.DoubleSide }));
  m.userData.ol = true; // not part of the object: skipped by outlines, highlights and fragments
  const nl = h.normal.clone().applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();
  m.position.copy(root.worldToLocal(h.point.clone())).addScaledVector(nl, 0.006); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nl); m.rotateZ(rand(0, 6.28)); root.add(m); return m;
}
function crackScreen(it) {
  it.mesh.traverse(m => {
    if (!m.isMesh || m.userData.ol || m.userData.cracked || !m.material.isMeshBasicMaterial || !m.material.map) return;
    const src = m.material.map.image; if (!src || !src.width) return;
    const c = document.createElement('canvas'); c.width = 256; c.height = Math.max(48, Math.round(256 * src.height / src.width)); const g = c.getContext('2d'); g.drawImage(src, 0, 0, c.width, c.height);
    const cx = rand(60, 196), cy = rand(c.height * 0.25, c.height * 0.75); g.lineCap = 'round';
    g.fillStyle = 'rgba(5,5,10,.85)'; g.beginPath(); g.arc(cx, cy, rand(10, 18), 0, 7); g.fill();
    for (let k = 0; k < 13; k++) { let a = k / 13 * Math.PI * 2 + rand(-0.2, 0.2), x = cx, y = cy; g.strokeStyle = k % 3 ? 'rgba(10,10,15,.9)' : 'rgba(255,255,255,.8)'; g.lineWidth = rand(0.8, 2.4); g.beginPath(); g.moveTo(x, y);
      for (let d = 0; d < rand(50, 200); d += 14) { a += rand(-0.3, 0.3); x += Math.cos(a) * 14; y += Math.sin(a) * 14; g.lineTo(x, y); } g.stroke(); }
    for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(${k % 2 ? '255,0,160' : '0,220,255'},.5)`; g.fillRect(0, rand(0, c.height), c.width, rand(1, 5)); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; m.material = new THREE.MeshBasicMaterial({ map: t }); m.userData.cracked = true; (it.screens ||= []).push(m);
  });
  if (it.screens) it.flicker = performance.now() + 800;
}
function onBreak(it, fromHit) {
  petScare(it.body.position); if (opts.silly) A.at(it.body.position, sillySound);
  const d = it.def, p = it.body.position;
  const sz = Math.min(1.2, d.size), rate = Math.max(0.7, Math.min(1.15, 1.22 - sz * 0.55)), lv = Math.max(0.85, Math.min(1.25, 0.8 + sz * 0.5));
  const zl = room.zen ? 0.5 : 1; A.at(p, () => { (A.SFX[d.kind] || A.SFX.plastic)(lv * zl, rate * (room.zen ? 0.9 : 1)); if (sz > 0.4) A.SFX.body(lv * zl); }); // zen garden: softer, lower // small things ring high and light, big things low and loud
  const big = d.size > 0.45 || (fromHit && heavyNow);
  puff(p, DUST[d.kind] || 0xbbbbbb, big ? 6 : 3, 0.2 + sz * 0.5, 0.25, d.kind === 'glass' ? 0.25 : 0.5);
  if (d.kind === 'electronics') smokers.push({ p: new THREE.Vector3(p.x, p.y, p.z), until: performance.now() + 2200 });
  if (LIQUID[it.key]) { I.sparks_(p, 34, LIQUID[it.key], 'drop'); const h = surfaceHit(new THREE.Vector3(p.x, p.y, p.z), DOWN, 3); if (h) addMark(h.point, h.normal, 'splat', rand(0.35, 0.6) * (it.key === 'watercooler' ? 2 : 1), LIQUID[it.key]); wallDrips(p, LIQUID[it.key]); }
  shake = Math.max(shake, big ? 0.3 : 0.18);
  if ((fromHit && big) || it.thrown) slowUntil = performance.now() + (it.thrown ? 220 : 170);
  flash(big ? 0.2 : 0.1);
  if (big) freeze(50);
  vibrate(big ? 40 : 15); kick = Math.min(0.08, kick + (big ? 0.03 : 0.012));
  if (d.kind === 'explosive') explode(p, it);
  if (state !== 'play') return; lastP = { x: p.x, y: p.y, z: p.z }; if (finale && !finale.p) watch(lastP);
  if (it.key === 'target') {
    targetsHit++; bumpCombo();
    const dist = Math.hypot(p.x - player.x, p.z - player.z), pts = Math.round(50 * (1 + dist / 4));
    addScore(pts, p, 'big'); popup(dist > 5 ? 'Long shot!' : 'Hit!', { x: p.x, y: p.y + 0.4, z: p.z }, 'small'); A.SFX.coin();
    setTimeout(() => { if (state === 'play') spawnTarget(); }, 600); return;
  }
  smashed++; byKind[d.kind] = (byKind[d.kind] || 0) + 1;
  emit('break', { kind: d.kind, key: it.key, thrown: !!it.thrown, held: !!it.byHeld, size: d.size, it, p: it.body.position });
  afterBreak(it, { x: p.x, y: p.y, z: p.z });
  if (room.museum && !museumAlarm) startMuseumAlarm(p);
  if (room.space && it.key === 'window') hullBreach(it);
  if (room.heat) addHeat(it.group != null ? 5 : it.key === 'window' ? 7 : it.fixed ? 6 : d.size > 0.45 ? 3 : 1.6);
  if (it.group != null) carAlarm(it.group);
  if (it.key === 'hydrant') burstPipe(new THREE.Vector3(p.x, p.y + 0.2, p.z), new THREE.Vector3(0, 1, 0), true);
  if (it.blast) { it.blast.n++; maxStat('chain', it.blast.n); }
  if ((it.key === 'carglass' || it.key === 'carlight') && !I.list.some(i => !i.dead && (i.key === 'carglass' || i.key === 'carlight'))) { addStat('carclear'); banner('Car wrecked!'); }
  bumpCombo();
  const rage = performance.now() < rageUntil, gold = it.golden && performance.now() < it.golden;
  const mult = Math.min(4, 1 + Math.floor(combo / 4) * 0.5) * (rage ? 2 : 1) * (it.thrown ? 1.5 : 1) * (gold ? 10 : 1) * (W.gold ? 1.25 : 1) * (1 + heatStars() * 0.15);
  addScore(Math.round(d.pts * mult), p, d.pts >= 30 || it.thrown || gold ? 'big' : '');
  if (gold) { banner('Golden!'); A.SFX.coin(); A.SFX.golden(); freeze(90); vibrate(80); I.sparks_(p, 30, 0xffd23f); }
  if (it.blasted) popup('Chain!', { x: p.x, y: p.y + 0.35, z: p.z }, 'small');
  if (it.thrown) { popup('Throw!', { x: p.x, y: p.y + 0.35, z: p.z }, 'small'); markNear(p, it.key === 'watercooler' ? 'splat' : 'crack', 0.35, it.key === 'watercooler' ? 0x5aa0d0 : 0xffffff); }
  if (!rage) { rageMeter += 6 + Math.min(combo, 10); if (rageMeter >= 100) startRage(); }
}

const CALLS = { 3: 'Nice!', 5: 'Combo!', 8: 'Rampage!', 12: 'Unstoppable!', 16: 'Godlike!', 22: 'Legendary!' };
function bumpCombo() { combo++; comboTimer = 2.5; bestCombo = Math.max(bestCombo, combo); if (CALLS[combo]) announce(CALLS[combo]); emit('combo', { n: combo }); }
function announce(text) {
  const a = $('announce'); a.textContent = text; a.classList.remove('show'); void a.offsetWidth; a.classList.add('show');
}

// a gas can went off: fireball, knock everything back, break what's close (which can set off more cans)
function explode(p, src) {
  flow?.scare(p);
  if (src?.key === 'pump') { const nx = I.list.filter(i => !i.dead && i.key === 'pump' && i !== src).sort((a, b) => a.body.position.distanceTo(p) - b.body.position.distanceTo(p))[0]; if (nx && nx.body.position.distanceTo(p) < 12) setTimeout(() => { if (!nx.dead) { nx.chain = src.chain; I.shatter(nx, new THREE.Vector3(0, 1, 0), 3, false); } }, 650); } // gas pumps go up one after another
  const P = new THREE.Vector3(p.x, p.y, p.z), R = 2.6, now = performance.now(), blast = { n: 0 }, chain = (src && src.chain) || { n: 0 }; chain.n++;
  if (chain.n >= 2 && state === 'play') { banner('Chain reaction x' + chain.n); addScore(20 * chain.n, P, 'big'); maxStat('chainLen', chain.n); }
  for (const f of room.furniture) { if (f.dead) continue; const c = f.parts[0].position, d = c.distanceTo(P); if (d < R + 0.6) { f.hp -= 7 * (1 - d / (R + 0.6)) + 2; if (f.hp <= 0) collapse(f, c.clone().sub(P).setY(0).normalize()); } }
  for (const L of room.lamps) if (!L.broken && L.pos.distanceTo(P) < R + 0.5) breakLamp(L);
  for (const f of room.furniture) if (!f.dead && f.parts[0].position.distanceTo(P) < R + 0.8) ignite(f, true);
  A.at(P, () => A.SFX.boom()); puff(P, 0x3a3632, 5, 1.2, 1.3, 0.5, 2.4);
  if (Math.hypot(P.x - player.x, P.z - player.z) < 5) { deafUntil = now + 1500; A.SFX.ring(); }
  shake = Math.max(shake, 0.7); flash(0.5); freeze(110); slowUntil = now + 700; vibrate(150); kick = Math.min(0.12, kick + 0.08);
  for (let k = 0; k < 26; k++) { const a = rand(0, 6.28), u = rand(0.2, 1), v = rand(1.5, 6); puff(P, 0xffffff, 1, rand(0.45, 1.05), 0, 0.95, rand(0.7, 1.5), { x: Math.cos(a) * v * (1 - u * 0.5), y: u * v * 0.9 + 0.6, z: Math.sin(a) * v * (1 - u * 0.5) }, true); } // rolling fire that turns to smoke
  if (P.y < 1.4) for (let k = 0; k < 14; k++) { const a = k / 14 * 6.28; puff(new THREE.Vector3(P.x, 0.12, P.z), 0xa89c8c, 1, 0.55, 0.05, 0.4, 0.8, { x: Math.cos(a) * 7, y: 0.1, z: Math.sin(a) * 7 }); } // the shock kicks dust out along the floor
  for (const L of room.lamps) if (!L.broken) { const d = L.pos.distanceTo(P); if (d < 9) swingLamp(L, P, 7 / (1 + d)); }
  boomLight.position.copy(P); boomLight.intensity = S.realistic ? 140 : 40;
  I.sparks_(P, 40, 0xffb347); markNear(P, 'splat', 1.3, 0x161210);
  if (state === 'play') { popup('BOOM!', { x: P.x, y: P.y + 0.5, z: P.z }, 'big'); addScore(25, P, 'small'); }
  for (const it of I.list) {
    if (it.dead || it.held || it === src) continue;
    const q = it.body.position, d = Math.hypot(q.x - P.x, q.y - P.y, q.z - P.z); if (d > R) continue;
    const f = 1 - d / R, dir = new THREE.Vector3(q.x - P.x, q.y - P.y + 0.3, q.z - P.z).normalize();
    if (!it.fixed) { it.body.wakeUp(); it.born = 0; it.body.velocity.set(it.body.velocity.x + dir.x * 14 * f, it.body.velocity.y + dir.y * 10 * f + 4 * f, it.body.velocity.z + dir.z * 14 * f); }
    const lit = it.def.kind === 'explosive' && d < R * 0.8 && !it.chain; if (lit) it.chain = chain; // gas cans nearby go off in turn
    if (burnable(it) && d < R * 1.1) ignite(it);
    if (it.def.hp !== Infinity && (d < R * 0.65 || lit)) { it.blasted = true; it.blast = blast; setTimeout(() => { if (!it.dead) I.shatter(it, dir, 6 * f + 2, false); }, 50 + d * 120); }
  }
  if (P.y < 2) I.wake(P.x, P.z, R * 0.7, 40); I.stir(P.x, P.z, R * 1.3, 4, 3);
  for (const c of I.chunks) { const q = c.body.position, d = Math.hypot(q.x - P.x, q.y - P.y, q.z - P.z); if (d < R) { const f = 1 - d / R; c.body.wakeUp(); c.body.velocity.set((q.x - P.x) / (d || 1) * 12 * f, 3 + 8 * f, (q.z - P.z) / (d || 1) * 12 * f); } }
  if (figure && figure.alive) {
    const fp = figure.root.position, tc = new THREE.Vector3(fp.x, fp.y + 1, fp.z);
    if (tc.distanceTo(P) < R) { const dir = tc.clone().sub(P).normalize(), res = figure.hit(P, dir, R + 1, 'heavy', new THREE.Vector3(1, 0, 0)); if (res) clayHit(res, dir); }
  }
}

// every so often one item turns gold for a few seconds: 10x points
function makeGolden() {
  const list = I.list.filter(i => !i.dead && !i.fixed && !i.held && !i.golden && i.def.hp !== Infinity && i.key !== 'gascan');
  if (!list.length) return;
  const it = list[Math.floor(Math.random() * list.length)]; it.golden = performance.now() + 9000; it.goldMeshes = [];
  const meshes = []; it.mesh.traverse(m => { if (m.isMesh && !m.userData.ol && !m.userData.hl && !m.userData.gold) meshes.push(m); });
  for (const m of meshes) { const g = new THREE.Mesh(m.geometry, GOLD); g.userData.gold = true; g.scale.setScalar(1.12); m.add(g); it.goldMeshes.push(g); }
  A.SFX.golden(); toast(`Golden ${nameOf(it.key)}! 10× points, be quick`);
}
function updateGolden(now, t) {
  GOLD.opacity = 0.35 + Math.sin(t * 8) * 0.2;
  for (const it of I.list) {
    if (!it.golden) continue;
    if (now > it.golden) { it.goldMeshes.forEach(g => g.parent?.remove(g)); it.golden = 0; continue; }
    if (Math.random() < 0.15) I.sparks_(it.body.position, 1, 0xffd23f);
  }
}

// target practice: a bullseye on a random wall, away from where you start
function spawnTarget() {
  for (let tries = 0; tries < 40; tries++) {
    const a = rand(0, Math.PI * 2), y = rand(1, 2.3), h = surfaceHit(new THREE.Vector3(0, y, -0.5), new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), 20);
    if (!h || Math.abs(h.normal.y) > 0.3) continue;
    const pt = h.point.clone().addScaledVector(h.normal, 0.05);
    if (Math.hypot(pt.x - room.start.x, pt.z - room.start.z) < 3) continue;
    if (I.list.some(i => i.key === 'target' && !i.dead && Math.hypot(i.body.position.x - pt.x, i.body.position.y - pt.y, i.body.position.z - pt.z) < 1.2)) continue;
    I.add('target', pt.x, pt.y, pt.z, Math.atan2(h.normal.x, h.normal.z)); return;
  }
}
const remaining = () => I.list.filter(i => !i.dead && !i.debris && i.def.hp !== Infinity && i.key !== 'cutout' && i.key !== 'target').length + (figure && !figureDowned ? 1 : 0);

let atk = 'swing', side = 1, CW = W, atkCount = 0, swingHold = 0, chargeK = 0, heavyNow = false, recoil = 0, deafUntil = 0, lastStep = 0;
const ATTACK = { punch: { speed: 0.22, reach: 1.6, power: 1, knock: 5, cone: 0.82 }, slap: { speed: 0.3, reach: 1.5, power: 1, knock: 3, cone: 0.72 }, kick: { speed: 0.45, reach: 1.9, power: 2, knock: 10, cone: 0.72 } };
// the way you flick the view picks the swing; standing still, they alternate
let swType = 'right', swFrom = null, bounce = 0, jolt = 0, joltT = 1, breathT = 0, grabT = 1, throwT = 1;
const flick = { x: 0, y: 0, yaw: null, pitch: 0 }, bod = { vx: 0, vz: 0, lean: 0, dip: 0, dipV: 0, crouch: 0, effort: 0, air: false, run: 0 };
const pickSwing = () => { const x = Math.abs(flick.x), y = Math.abs(flick.y); if (Math.max(x, y) > 0.045) return y > x ? (flick.y < 0 ? 'over' : 'up') : flick.x < 0 ? 'left' : 'right';
  return W.heavy || opts.weapon === 'axe' ? (swType === 'over' ? 'right' : 'over') : swType === 'right' ? 'left' : 'right'; };
const defaultAttack = () => W.hands ? (isTouch && ++atkCount % 3 === 0 ? 'slap' : 'punch') : 'swing';
// anything you hold is a weapon: heavier things hit harder but swing slower, and breakable things break in your hand
const heldStats = it => { const m = it.def.mass || 1, sz = it.def.size; return { name: nameOf(it.key), power: m >= 3 ? 2 : 1, reach: 1.7 + sz * 0.6, cone: 0.78, speed: Math.min(0.7, 0.26 + m * 0.05), knock: 5 + Math.min(m, 8) * 1.2, area: sz > 0.45, heavy: m >= 4 }; };
function heldImpact(hit) {
  if (!hit || !held) return; const it = held;
  if (it.def.hp === Infinity) { A.at(it.body.position, () => A.SFX.metal(0.7)); return; }
  it.hp -= 1; it.pop = 1;
  if (it.hp <= 0) { held = null; it.held = false; it.body.type = CANNON.Body.DYNAMIC; it.byHeld = true; popup('Broke it!', it.body.position, 'small'); I.shatter(it, camera.getWorldDirection(v2), 3, true); }
}
function startSwing(type = defaultAttack()) {
  if (zen) ringChimes(); if (strikes.length) setTimeout(strikeFixtures, 110);
  if (swingT >= 0 || state !== 'play' || paused || driving) return;
  if (held) { atk = 'held'; CW = heldStats(held); swingT = 0; hitDone = false; swingHold = 0; aimHelp(); A.SFX.whoosh(CW.heavy); return; }
  if (W.tool) { atk = 'tool'; CW = W; swingT = 0; hitDone = true; swingHold = 0; useTool(); return; } // tools fire on the press; foam and broom keep going while held
  if (type !== 'swing' && !W.hands) type = 'swing';
  atk = type; CW = type === 'swing' ? W : { ...W, ...ATTACK[type] }; if (type === 'punch') fistSide = side = -side;
  swFrom = { p: pivot.position.clone(), q: pivot.quaternion.clone() }; swType = pickSwing(); bounce = 0; bod.effort = Math.min(1, bod.effort + (W.heavy ? 0.13 : 0.075));
  swingT = 0; hitDone = false; swingHold = 0; aimHelp(); A.SFX.whoosh(W.heavy || type === 'kick');
}
// touch only: as a swing starts, the view leans towards the thing you were nearly pointing at
let aimAt = null;
function aimHelp() {
  aimAt = null; if (!isTouch || !save.set.aim || figure || vr.on) return; const o = camera.getWorldPosition(v1), f = camera.getWorldDirection(v2); let top = -1;
  for (const it of I.list) { if (it.dead || it.held) continue; v3.copy(it.body.position).sub(o); const d = v3.length(); if (d > CW.reach + it.def.size * 0.5 + 0.3) continue; const dot = v3.normalize().dot(f), s = dot * 3 - d * 0.3; if (dot > 0.86 && s > top) { top = s; aimAt = it; } }
}
function easeAim(dt) {
  if (!aimAt) return; if (swingT < 0 || hitDone || aimAt.dead) { aimAt = null; return; }
  const o = camera.getWorldPosition(v1), p = aimAt.body.position, k = 1 - Math.exp(-12 * dt), turn = Math.atan2(o.x - p.x, o.z - p.z) - player.yaw;
  player.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * k; if (atk !== 'kick') player.pitch += (Math.max(-1.35, Math.min(1.2, Math.atan2(p.y - o.y, Math.hypot(p.x - o.x, p.z - o.z)))) - player.pitch) * k; // a kick goes low by itself
}
function doHit() {
  const origin = camera.getWorldPosition(v1), fwd = camera.getWorldDirection(v2), hits = [];
  chargeK = atk === 'swing' ? Math.max(0, Math.min(1, (swingHold - 0.12) / 0.55)) : 0; heavyNow = atk === 'held' ? !!CW.heavy : (!!W.heavy || chargeK >= 0.6);
  if (chargeK >= 0.6) emit('heavy'); if (atk === 'kick') emit('kick'); if (atk === 'held') emit('heldhit');
  let lampHit = false; // lights overhead: swing up at them
  for (const L of room.lamps) { if (L.broken) continue; v3.subVectors(L.pos, origin); const d = v3.length(); if (d < CW.reach + L.r && v3.normalize().dot(fwd) > 0.86) { breakLamp(L); lampHit = true; } }
  if (chargeK > 0.05) { CW = { ...W, power: W.power + (chargeK >= 0.6 ? 1 : 0), knock: W.knock * (1 + 0.7 * chargeK), area: W.area || chargeK >= 0.9 }; if (chargeK > 0.3) A.SFX.whoosh(true); }
  if (atk === 'kick') { fwd.y -= 0.5; fwd.normalize(); }
  if (figure) {
    const right = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    const res = figure.hit(origin, fwd, CW.reach, atk === 'swing' || atk === 'held' ? (heavyNow ? 'heavy' : 'weapon') : atk, right);
    if (res) { clayHit(res, fwd); if (atk === 'held') heldImpact(true); return; }
  }
  for (const it of I.list) {
    if (it.dead || it.held) continue;
    const p = it.body.position; v3.set(p.x - origin.x, p.y - origin.y, p.z - origin.z);
    const reach = CW.reach + (it.key === 'carbody' ? 1.6 : it.def.size * 0.5), dist = v3.length(); if (dist > reach) continue;
    v3.normalize(); if (v3.dot(fwd) > CW.cone - (dist < 1 ? 0.35 : 0) - (it.key === 'carbody' ? 0.4 : 0)) hits.push({ it, dist: it.key === 'carbody' ? dist + 1 : dist });
  }
  hits.sort((a, b) => a.dist - b.dist);
  const dir = new THREE.Vector3(fwd.x, Math.max(fwd.y, 0) + 0.3, fwd.z);
  if (atk === 'swing' && !vr.on) { const sd = swType === 'right' ? -0.55 : swType === 'left' ? 0.55 : 0; dir.x += Math.cos(player.yaw) * sd; dir.z -= Math.sin(player.yaw) * sd; if (swType === 'over') dir.y = -0.25; if (swType === 'up') dir.y = 1.15; } // things go the way you swung
  dir.normalize();
  for (const { it } of CW.area ? hits.slice(0, 4) : hits.slice(0, 1)) hitItem(it, dir);
  if (atk === 'held') heldImpact(hits.length > 0 || lampHit);
  const rx = origin.x + fwd.x * CW.reach * 0.7, rz = origin.z + fwd.z * CW.reach * 0.7; I.stir(rx, rz, 1.1, 1.1, origin.y + 0.3); if (origin.y + fwd.y * CW.reach < 0.5) I.wake(rx, rz, 0.8, 15);
  for (const c of I.chunks) { const p = c.body.position; v3.set(p.x - origin.x, p.y - origin.y, p.z - origin.z);
    if (v3.length() < CW.reach && v3.normalize().dot(fwd) > CW.cone - 0.15) { c.body.wakeUp(); c.body.velocity.set(dir.x * 6 + rand(-1, 1), 2 + rand(0, 2), dir.z * 6 + rand(-1, 1)); } }
  if (!hits.length && !lampHit && cars.length) { const ch = carRayHit(origin, fwd, CW.reach + 0.4); if (ch) { hitCar(ch.car, ch.point, fwd); return; } }
  if (!hits.length && !lampHit) {
    const h = surfaceHit(origin, fwd, CW.reach + 0.3), f = h && h.object.userData.furn;
    if (f && !f.dead) { hitFurniture(f, h, dir, 1.5 * (CW.power || 1) * (heavyNow ? 2 : 1) * (W.hands && atk !== 'held' ? 0.5 : 1)); if (atk === 'held') heldImpact(true); return; }
    if (h && h.normal.y < 0.7 && (!W.hands || atk === 'held')) damageWall(h);
    if (h && (!W.hands || atk === 'held')) { addMark(h.point, h.normal, 'crack', heavyNow ? 0.55 : 0.34); A.at(h.point, () => A.SFX.thud('wood', 0.8 + chargeK * 0.4, 0.9)); puff(h.point, 0xb0aaa2, 2, 0.2, 0.1, 0.4); I.sparks_(h.point, 9, 0xbbb4aa, 'grit'); if (heavyNow) room.lamps.forEach(L => swingLamp(L, h.point, 0.5)); shake = Math.max(shake, 0.08 + chargeK * 0.1); recoil = 1; freeze(25); }
    else shake = Math.max(shake, 0.02);
  }
}
function clayHit(res, dir) {
  const p = res.point, hard = atk === 'kick' || heavyNow;
  A.at(p, () => { // the clay takes hits like a sandbag: a dull thud, deeper for kicks and heavy swings
    if (atk === 'slap') { A.SFX.slap(0.8); A.SFX.bag(0.5, 1.15); }
    else A.SFX.bag(hard ? 1 : 0.8, atk === 'kick' ? 0.8 : heavyNow ? 0.85 : atk === 'punch' ? 1 : 0.92); });
  shake = Math.max(shake, hard ? 0.16 : 0.07); recoil = 0.6; freeze(hard ? 35 : 20);
  kick = Math.min(0.08, kick + (hard ? 0.03 : 0.015)); vibrate(hard ? 35 : 15);
  bumpCombo(); emit('hit');
  emit('clay', { atk, lost: res.lost.map(q => q.name), collapsed: res.collapsed });
  addScore(atk === 'slap' ? 2 : 3, p, 'small');
  const names = { head: 'Head off!', arm: 'Arm off!', leg: 'Leg off!', torso: 'Smashed!' };
  for (const part of res.lost) {
    smashed++; byKind.clay = (byKind.clay || 0) + 1;
    const mult = Math.min(4, 1 + Math.floor(combo / 4) * 0.5) * (performance.now() < rageUntil ? 2 : 1);
    addScore(Math.round(part.pts * mult), p, 'big'); if (names[part.name]) popup(names[part.name], { x: p.x, y: p.y + 0.4, z: p.z }, 'small');
    if (performance.now() >= rageUntil) { rageMeter += 10; if (rageMeter >= 100) startRage(); }
  }
  if (res.lost.length) { A.at(p, () => { A.SFX.bag(1, 0.72); A.SFX.land('stone', 0.6); }); slowUntil = performance.now() + 200; flash(0.12); freeze(70); vibrate(60); }
  if (res.collapsed) { banner('Sculpture smashed!'); addScore(80, p, 'big'); figureDowned = true; }
}
// send something flying: heavy things barely move, and hitting it off-centre sets it spinning the way it really would
function knock(it, dir, at) {
  const b = it.body, q = b.position, sz = Math.max(0.12, it.def.size), v = CW.knock * Math.min(1.35, 1 / Math.pow(Math.max(0.3, it.def.mass || 1), 0.38)), w = new THREE.Vector3(at.x - q.x, at.y - q.y, at.z - q.z).cross(dir).multiplyScalar(v * 1.6 / (sz * sz + 0.04)).clampLength(0, 16);
  b.wakeUp(); it.born = 0; b.velocity.set(dir.x * v, dir.y * v * 0.5 + (dir.y < 0 ? 0 : Math.min(2, v * 0.3)), dir.z * v); b.angularVelocity.set(w.x + rand(-1.5, 1.5), w.y + rand(-1.5, 1.5), w.z + rand(-1.5, 1.5));
}
function hitItem(it, dir) {
  const rage = performance.now() < rageUntil, p = it.body.position, kind = it.def.kind;
  if (it.key === 'target') { toast('Throw something at it!'); return; }
  if (it.key === 'vending' && Math.random() < 0.7) { const q = it.body.position, n = new THREE.Vector3(0, 0, 1).applyQuaternion(it.mesh.quaternion); const can = I.add('bottle', q.x + n.x * 0.6, 0.05, q.z + n.z * 0.6, rand(0, 6), { color: pick([0xc8202a, 0x2a6ad8, 0x2a9a4a, 0xe8c020]) }); can.body.velocity.set(n.x * 2, 1, n.z * 2); popup('Free drink!', { x: q.x, y: q.y + 1, z: q.z }, 'small'); emit('vend'); } // the vending machine coughs up a can
  if (atk === 'held') it.byHeld = true;
  emit('hit');
  kick = Math.min(0.08, kick + (heavyNow ? 0.03 : 0.015)); vibrate(20); if (opts.goldSkin && goldOk()) I.sparks_(it.body.position, 6, 0xffd060);
  const h = itemHitPoint(it), at = h ? h.point : p, lv = 0.8 + chargeK * 0.5, hw = Math.min(1.2, Math.max(0.15, it.def.size * 1.4 + (CW.power || 1) * 0.12 + (heavyNow ? 0.3 : 0))); // how hard the hit should feel: big things and heavy blows land harder
  const tm = toolMat(); if (tm) A.at(at, () => A.SFX.tool(tm, lv * (kind === 'fabric' || kind === 'paper' ? 0.3 : 1)));
  if (it.def.hp === Infinity) { // metal: it rings, dents and flies, but never breaks
    A.at(at, () => { A.SFX.metal(lv, Math.max(0.7, 1.3 - it.def.size)); if (opts.weapon === 'pan') A.SFX.metal(0.8); });
    if (it.group != null) { carAlarm(it.group); addHeat(2); }
    it.pop = 1; shake = Math.max(shake, 0.12); I.sparks_(at, 8, 0xffd27a); addScore(it.def.pts, p, 'small'); recoil = 1; freeze(14 + 40 * hw);
    if (it.key === 'pan' || it.key === 'saucepan') for (const o of I.list) if (o !== it && !o.dead && !o.fixed && !o.held && o.body.position.distanceTo(it.body.position) < 0.6) { o.body.wakeUp(); o.thrown = true; o.body.velocity.set(rand(-1, 1), 6, rand(-1, 1)); emit('flip'); } // hit a pan and whatever is on it flies
    if (h && !W.hands) I.dent(it, h.point, h.normal.clone().multiplyScalar(-0.75).addScaledVector(dir, 0.25), Math.min(0.42, 0.07 + it.def.size * 0.16) * (heavyNow ? 1.3 : 1), Math.min(0.09, 0.012 + it.def.size * 0.035) * lv * (heavyNow ? 1.5 : 1)); // the metal really caves in
    if (!it.fixed) { if (h) damageDecal(it, h, 'dent', Math.min(0.2, it.def.size * 0.6)); knock(it, dir, at); }
    else { const sh = surfaceHit(camera.getWorldPosition(v1), camera.getWorldDirection(v2), CW.reach + 2.5, it.mesh.children); if (sh) addMark(sh.point, sh.normal, 'dent', heavyNow ? 0.45 : 0.3); }
    return;
  }
  it.maxHp ??= it.hp; it.hp -= CW.power + (CW.bonus === kind ? 1 : 0) + (rage ? 1 : 0);
  if (CW.slice && atk === 'swing') { // the blade passes through: a clean cut along the swing plane
    const fwd = camera.getWorldDirection(new THREE.Vector3()), cut = new THREE.Vector3(0, 1, 0).applyAxisAngle(fwd, vr.on ? rand(-0.8, 0.8) : (swType === 'over' || swType === 'up' ? Math.PI / 2 : swType === 'left' ? -0.18 : 0.18) + rand(-0.12, 0.12)); // along the path the blade took
    recoil = 0.15; freeze(40); slashFx(); A.at(at, () => { A.SFX.metal(0.35, 2.2); A.SFX.whoosh(false); }); addStat('slices');
    return I.shatter(it, dir, 1.2, true, h ? h.point : new THREE.Vector3(p.x, p.y, p.z), false, cut);
  }
  if (it.hp <= 0) { recoil = 0.35; freeze(18 + 70 * hw); shake = Math.max(shake, 0.06 + 0.32 * hw); kick = Math.min(0.12, kick + 0.05 * hw); vibrate(15 + 60 * hw); return I.shatter(it, dir, CW.knock * 0.7, true, h && h.point, opts.weapon === 'hammer' && atk === 'swing'); }
  // still in one piece: leave a crack where it was hit, break the screen, start it smoking
  it.pop = 1; recoil = 1; freeze(14 + 40 * hw);
  const worn = 1 - it.hp / it.maxHp, soft = kind === 'fabric' || kind === 'paper';  // how far gone it is: each blow leaves more behind than the last
  if (h) damageDecal(it, h, kind === 'fabric' ? 'tear' : kind === 'paper' ? 'dent' : 'crack', Math.min(0.55, Math.max(0.1, it.def.size * 0.45) * (0.75 + 0.7 * worn)), kind === 'fabric' && S.realistic ? 0xb4b0aa : 0xffffff);
  if (soft) { I.squash(it, dir, lv); if (kind === 'fabric') I.flutter(it.key === 'pillow' ? 'feather' : 'fluff', at, 7, 0xffffff, 1.2); }
  else if (h && ['electronics', 'plastic', 'explosive', 'metal'].includes(kind)) I.dent(it, h.point, h.normal.clone().multiplyScalar(-1), Math.min(0.3, 0.06 + it.def.size * 0.22), Math.min(0.07, 0.012 + it.def.size * 0.045) * (0.8 + 0.5 * worn) * lv);
  else if (h && (kind === 'wood' || kind === 'stone' || kind === 'ceramic')) I.chip(it, h.point);
  if (kind === 'paper' && h) I.dent(it, h.point, h.normal.clone().multiplyScalar(-1), it.def.size * 0.5, 0.06);
  if (kind === 'electronics') { crackScreen(it); it.smoking = true; I.sparks_(at, 10, 0xffc531); }
  puff(at, DUST[kind] || 0xbbbbbb, 2, 0.18, 0.2, 0.4);
  if (!it.fixed) knock(it, dir, at);
  for (let i = 0; i < (soft ? 0 : 4 + Math.round(worn * 7)); i++) I.shard(kind, Math.min(0.3, it.def.size) * rand(0.06, 0.13), it.color, at, it.fixed ? new CANNON.Vec3() : it.body.velocity, dir, 2, 0.15, I.photo);
  A.at(at, () => { if (W.hands && atk !== 'held') A.SFX[atk === 'slap' ? 'slap' : atk === 'kick' ? 'kick' : 'punch'](0.8); A.SFX.thud(kind, lv, Math.max(0.75, 1.25 - it.def.size * 0.5)); if (kind === 'electronics') A.SFX.plastic(0.5, 1.2); if (kind === 'fabric') A.SFX.fabric(0.35, 1.2); A.SFX.strain(kind, worn, lv); });
  shake = Math.max(shake, 0.05 + 0.18 * hw); flash(0.03 + 0.05 * hw);
  addScore(2, p, 'small');
}

// ---------- grab and throw
function findGrabTarget() {
  const origin = camera.getWorldPosition(v1), fwd = camera.getWorldDirection(v2);
  let best = null, bestScore = -1;
  for (const it of I.list) {
    if (it.dead || it.fixed || it.held) continue;
    const p = it.body.position; v3.set(p.x - origin.x, p.y - origin.y, p.z - origin.z);
    const dist = v3.length(); if (dist > 2.8 + it.def.size * 0.5) continue;
    const dot = v3.normalize().dot(fwd); if (dot < (dist < 1.2 ? 0.55 : 0.84)) continue;
    const s = dot * 3 - dist * 0.4; if (s > bestScore) { bestScore = s; best = it; }
  }
  return best;
}
function setHighlight(it) {
  if (hlTarget === it) return;
  for (const m of hlMeshes) m.parent?.remove(m); hlMeshes = []; hlTarget = it;
  if (!it) return; HL.opacity = S.realistic ? 0.4 : 0.85;
  const list = []; it.mesh.traverse(m => { if (m.isMesh && !m.userData.ol && !m.userData.hl && !m.userData.gold) list.push(m); });
  for (const m of list) { const h = new THREE.Mesh(m.geometry, HL); h.userData.hl = true; h.scale.setScalar(S.realistic ? 1.05 : 1.09); m.add(h); hlMeshes.push(h); }
}
function grab(it) {
  if (!it || held) return;
  setHighlight(null); held = it; it.held = true; it.thrown = false;
  it.body.type = CANNON.Body.KINEMATIC; it.body.velocity.setZero(); it.body.angularVelocity.setZero(); it.body.wakeUp();
  const q = it.mesh.quaternion.clone(); it.mesh.quaternion.identity(); it.mesh.updateMatrixWorld(true); const bx = new THREE.Box3().setFromObject(it.mesh), b = bx.getSize(new THREE.Vector3()); it.mesh.quaternion.copy(q); /* measured the way you will hold it */ it.hy = (bx.max.y + bx.min.y) / 2 - it.body.position.y; it.two = Math.max(b.x, b.y, b.z) > 0.36 || (it.def.mass || 1) > 3; it.hw = Math.max(0.02, (it.two ? b.x : Math.min(b.x, b.z)) / 2); it.hh = b.y / 2; grabT = 0;
  A.SFX.grab(); emit('grab');
}
function throwHeld(power) {
  if (!held) return; const it = held; held = null; charging = false;
  const fwd = camera.getWorldDirection(v2);
  it.body.type = CANNON.Body.DYNAMIC; it.body.wakeUp();
  const speed = (8 + power * 14) / Math.sqrt(Math.max(1, it.def.mass / 1.5));
  it.body.velocity.set(fwd.x * speed, fwd.y * speed + 1.5 + power * 1.5, fwd.z * speed);
  it.body.angularVelocity.set(rand(-8, 8), rand(-8, 8), rand(-8, 8));
  it.held = false; it.thrown = true; it.born = 0; throws++; throwT = 0; bod.effort = Math.min(1, bod.effort + 0.05);
  A.SFX.throw(); shake = Math.max(shake, 0.05 + power * 0.08); emit('throw');
  setTimeout(() => { it.thrown = false; }, 4000);
}
function dropHeld() {
  if (!held) return; const it = held; held = null; charging = false;
  it.body.type = CANNON.Body.DYNAMIC; it.body.wakeUp(); it.held = false; it.body.velocity.set(0, 0.5, 0);
}
const HQ = new CANNON.Quaternion();
function updateHeld(dt) {
  if (!held) return;
  if (held.dead) { held = null; return; }
  const cam = camera.getWorldPosition(v1), fwd = camera.getWorldDirection(v2), right = v3.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const dist = 0.8 + held.def.size * 0.6;
  const on = atk === 'held' && swingT >= 0, k = on ? carryArc(swingT) : 0, u = poundArm(); // swinging it: drawn back, across, and home again
  v4.copy(cam).addScaledVector(fwd, dist + (on ? 0.35 * Math.sin(Math.min(1, swingT) * Math.PI) ** 2 : 0)).addScaledVector(right, 0.22 - 0.55 * k).add({ x: 0, y: -0.18 + 0.12 * Math.abs(k) + 0.3 * u, z: 0 });
  if (charging) { const c = Math.min(1, chargeT / 0.8); v4.addScaledVector(fwd, -0.22 * c).addScaledVector(right, 0.12 * c).y += 0.2 * c; } // drawn back over the shoulder
  v4.y = Math.max(v4.y, Math.max(0.12, held.hh || 0));
  if (grabT < 0.13) { held.body.velocity.set(0, 0, 0); return; } // the hand has to get there first
  const b = held.body.position, f = on ? 44 : 16 / Math.pow(Math.max(1, held.def.mass || 1), 0.25); // heavy things lag behind your view
  held.body.velocity.set((v4.x - b.x) * f, (v4.y - b.y) * f, (v4.z - b.z) * f);
  HQ.setFromEuler(charging ? 0.5 * Math.min(1, chargeT / 0.8) : 0, player.yaw + 1.2 * k, -0.8 * k, 'YXZ'); held.body.quaternion.slerp(HQ, 1 - Math.exp(-(on ? 30 : 12) * dt), held.body.quaternion); // it turns in your hands instead of snapping straight
}


// ---------- damage marks that stay put (walls, tables, the car)
const MARK_TEX = {};
function markTex(type) {
  if (MARK_TEX[type]) return MARK_TEX[type];
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  if (type === 'crack') {
    const r = g.createRadialGradient(64, 64, 2, 64, 64, 34); r.addColorStop(0, 'rgba(15,10,8,.75)'); r.addColorStop(1, 'rgba(15,10,8,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(15,10,8,.9)'; g.lineCap = 'round';
    for (let k = 0; k < 9; k++) { let a = k / 9 * Math.PI * 2 + rand(-0.3, 0.3), x = 64, y = 64, len = rand(28, 60); g.lineWidth = rand(1.2, 3); g.beginPath(); g.moveTo(x, y);
      for (let d = 0; d < len; d += 8) { a += rand(-0.35, 0.35); x += Math.cos(a) * 8; y += Math.sin(a) * 8; g.lineTo(x, y); } g.stroke(); }
  } else if (type === 'hole') { // broken-through patch: dark ragged centre, pale torn rim, cracks running out
    g.lineCap = 'round'; g.strokeStyle = 'rgba(15,10,8,.85)';
    for (let k = 0; k < 12; k++) { let a = k / 12 * Math.PI * 2, x = 64, y = 64; g.lineWidth = rand(1, 2.5); g.beginPath(); g.moveTo(x, y); for (let d = 0; d < 60; d += 7) { a += rand(-0.3, 0.3); x += Math.cos(a) * 7; y += Math.sin(a) * 7; g.lineTo(x, y); } g.stroke(); }
    const pts = []; for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2, r = rand(20, 34); pts.push([64 + Math.cos(a) * r, 64 + Math.sin(a) * r]); }
    g.fillStyle = 'rgba(225,215,195,.9)'; g.beginPath(); pts.forEach(([x, y], i) => { const X = 64 + (x - 64) * 1.18, Y = 64 + (y - 64) * 1.18; i ? g.lineTo(X, Y) : g.moveTo(X, Y); }); g.fill();
    g.fillStyle = '#0b0806'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill();
  } else if (type === 'paint') { // a burst paintball: round core, spikes, a few droplets and a drip
    g.fillStyle = '#fff'; g.beginPath(); for (let k = 0; k < 26; k++) { const a = k / 26 * Math.PI * 2, r = k % 2 ? rand(18, 26) : rand(30, 52); g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.fill();
    for (let k = 0; k < 14; k++) { const a = rand(0, 6.28), r = rand(36, 60); g.beginPath(); g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, rand(1.5, 5), 0, 7); g.fill(); }
    g.fillRect(rand(56, 66), 64, rand(3, 6), rand(28, 58));
  } else if (type === 'foam') { // extinguisher foam: soft lumpy white
    for (let k = 0; k < 18; k++) { const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      const x = 64 + rand(-30, 30), y = 64 + rand(-30, 30), s = rand(14, 34); g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); }
  } else if (type === 'powder') { // fine dust from broken china and plaster
    const lobe = Array.from({ length: 9 }, () => rand(0.45, 1)), edge = a => { const q = a / 6.2832 * 9, i = Math.floor(q) % 9, t = q % 1; return lobe[i] * (1 - t) + lobe[(i + 1) % 9] * t; };
    for (let k = 0; k < 3200; k++) { const a = rand(0, 6.283), r = Math.pow(Math.random(), 0.9) * 62 * edge(a), z = rand(0.4, 1.3); g.fillStyle = `rgba(255,255,255,${rand(0.05, 0.4) * (1.1 - r / 62)})`; g.fillRect(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, z, z); }
  } else if (type === 'puddle') { // a spill: irregular blob with a soft edge
    const pts = []; for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; pts.push([64 + Math.cos(a) * rand(34, 58), 64 + Math.sin(a) * rand(34, 58)]); }
    g.filter = 'blur(3px)'; g.fillStyle = '#fff'; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill(); g.filter = 'none';
  } else if (type === 'tear') { // split cloth: a dark ragged slit with stuffing pushing out
    const E = s => { g.beginPath(); for (let k = 0; k <= 12; k++) { const t = k / 12, y = 18 + t * 92; g.lineTo(64 + Math.sin(t * Math.PI) * 15 * s + rand(-3, 3), y); } for (let k = 12; k >= 0; k--) { const t = k / 12, y = 18 + t * 92; g.lineTo(64 - Math.sin(t * Math.PI) * 15 * s + rand(-3, 3), y); } g.fill(); };
    g.fillStyle = 'rgba(25,18,14,.9)'; E(1.15); for (let k = 0; k < 70; k++) { const t = rand(0.1, 0.9), v = 130 + k * 1.6 | 0, r = rand(2.5, 7), x = 64 + rand(-9, 9) * Math.sin(t * Math.PI), y = 18 + t * 92, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${v},${v - 5},${v - 14},.9)`); q.addColorStop(1, `rgba(${v},${v - 5},${v - 14},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  } else if (type === 'foot') { // the print of a boot: sole and heel with tread bars
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(64, 44, 19, 34, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(64, 104, 15, 17, 0, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; for (let y = 16; y < 120; y += 9) g.fillRect(38, y, 52, 3.2); for (let k = 0; k < 260; k++) g.fillRect(rand(40, 88), rand(8, 122), 2, 2); g.globalCompositeOperation = 'source-over';
  } else if (type === 'drip') { // liquid that ran down a wall: fine at the top, a bead at the bottom
    const q = g.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, 'rgba(255,255,255,.35)'); q.addColorStop(1, '#fff'); g.fillStyle = q; g.beginPath(); g.moveTo(52, 0); g.quadraticCurveTo(58, 70, 48, 112); g.arc(64, 112, 16, Math.PI, 0, true); g.quadraticCurveTo(70, 70, 76, 0); g.fill();
  } else if (type === 'dent') {
    const r = g.createRadialGradient(58, 58, 4, 64, 64, 58); r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(0.6, 'rgba(0,0,0,.25)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 4; g.beginPath(); g.arc(64, 64, 40, 3.6, 5.4); g.stroke();
  } else {
    g.fillStyle = 'rgba(255,255,255,.95)';
    for (let k = 0; k < 14; k++) { g.beginPath(); g.arc(64 + rand(-30, 30) * (k ? 1 : 0), 64 + rand(-30, 30) * (k ? 1 : 0), k ? rand(4, 12) : 34, 0, 7); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (MARK_TEX[type] = t);
}
let marks = [];
function addMark(point, normal, type, size, color = 0xffffff) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new (S.realistic ? THREE.MeshLambertMaterial : THREE.MeshBasicMaterial)({ map: markTex(type), color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); // lit, so a mark in a dark corner stays dark
  m.position.copy(point).addScaledVector(normal, 0.004); m.lookAt(v4.copy(point).add(normal)); m.rotateZ(rand(0, 6.28)); scene.add(m); marks.push(m);
  m.userData.mark = type; if (marks.length > 220) { const o = marks.shift(); scene.remove(o); o.geometry.dispose(); o.material.dispose(); } return m;
}
const ray = new THREE.Raycaster();
function surfaceHit(origin, dir, far, targets = room.statics) {
  ray.set(origin, dir); ray.far = far; const h = ray.intersectObjects(targets, false)[0];
  if (!h || !h.face) return null;
  return { point: h.point.clone(), normal: h.face.normal.clone().transformDirection(h.object.matrixWorld), object: h.object };
}
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 1, 0]].map(a => new THREE.Vector3(...a));
function markNear(p, type, size, color) {
  let best = null; const o = new THREE.Vector3(p.x, p.y, p.z);
  for (const a of AXES) { const h = surfaceHit(o, a, 0.7); if (h && (!best || h.point.distanceTo(o) < best.point.distanceTo(o))) best = h; }
  if (best) addMark(best.point, best.normal, type, size, color);
}

// ---------- scoring helpers
function startRage() { rageMeter = 0; rageUntil = performance.now() + 8000 + 2000 * up('rage'); banner('Rage mode'); A.SFX.rage(); slowUntil = performance.now() + 400; document.body.classList.add('rage'); }
function addScore(n, p, cls) { if (state !== 'play' || room.zen) return; /* the zen garden keeps no score */ if (performance.now() < frenzyUntil) n *= 2; score += n; replay.mark(n); popup('+' + n, p, cls); }
// the game's display: only touch the page when something changed
let shown = 0; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, put = (id, v) => { const e = $(id); if (e.textContent !== String(v)) e.textContent = v; };
function hitMark(big) { if (vr.on) return; const b = $('cross').firstElementChild; b.style.filter = big ? 'sepia(1) saturate(9) hue-rotate(-8deg)' : ''; b.animate([{ opacity: 1, transform: `rotate(45deg) scale(${big ? 1.35 : 1})` }, { opacity: 0, transform: 'rotate(45deg) scale(.75)' }], big ? 340 : 200); } // four ticks round the aim point: white for a hit, gold for a break
function popup(text, p, cls = '') {
  v1.set(p.x, p.y + 0.15, p.z).project(camera); if (v1.z > 1) return;
  const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = text;
  el.style.left = (v1.x * 0.5 + 0.5) * innerWidth + 'px'; el.style.top = (-v1.y * 0.5 + 0.5) * innerHeight + 'px';
  $('pops').appendChild(el); el.addEventListener('animationend', () => el.remove());
}
function banner(text) { if (vr.on) vrBanner(text); const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }
function toast(text) { if (vr.on) vrBanner(text, 2400); const t = $('toast'); t.textContent = text; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); if (innerWidth <= 700 && innerHeight > 500) for (const id of ['jobs', 'mission', 'boss']) $(id).animate([{ opacity: 0 }, { opacity: 0, offset: 0.9 }, { opacity: 1 }], 3000); /* a phone has no room for both */ }
function flash(a) { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = a; requestAnimationFrame(() => { f.style.transition = 'opacity .18s'; f.style.opacity = 0; }); }

// ---------- progress: missions during a round, achievements that last, the first-time tutorial
const ACH = [
  ['first', 'First swing', 'Break anything', 'smashed', 1], ['china', 'Bull in a china shop', 'Break 100 ceramic things', 'ceramic', 100],
  ['glass', 'Glass act', 'Break 100 glass things', 'glass', 100], ['tech', 'Tech support', 'Smash 50 electronics', 'electronics', 50],
  ['throws', 'Quarterback', 'Break 50 things by throwing them', 'throwBreaks', 50], ['improv', 'Improviser', 'Break 25 things with something you are holding', 'improv', 25],
  ['boom', 'Demolition expert', 'Set off 25 gas cans', 'gascans', 25], ['chain', 'Chain reaction', 'Break 3 things with one explosion', 'chain', 3],
  ['statues', 'Sculptor', 'Bring down 10 clay statues', 'statues', 10], ['heads', 'Off with his head', 'Knock off 10 statue heads', 'heads', 10],
  ['collapse', 'Bring the house down', 'Wreck 5 shelves or tables', 'collapses', 5], ['lamps', 'Lights out', 'Smash 10 lights', 'lamps', 10],
  ['holes', 'Wall puncher', 'Smash 5 holes in walls', 'holes', 5], ['car', 'Car wrecker', 'Break every window and light on the car in one round', 'carclear', 1],
  ['combo', 'Unstoppable', 'Reach a 20x combo', 'combo', 20], ['menace', 'Absolute menace', 'Smash 45 things in one round', 'round', 45],
  ['missions', 'Mission ace', 'Complete 20 missions', 'missions', 20], ['wanted', 'Most wanted', 'Reach five stars of heat Downtown', 'stars', 5], ['letgo', 'Let it go', 'Smash 25 things with your own words on them', 'words', 25], ['tidy', 'Spotless', 'Sweep a whole room clean', 'spotless', 1], ['builder', 'Architect', 'Set up 20 builds in Build & smash', 'builds', 20], ['wrecker', 'Demolition derby', 'Wreck 5 cars in the open city', 'wrecks', 5], ['strike', 'Strike!', 'Bowl a strike in the bowling alley', 'strikes', 1], ['ninja', 'Clean cut', 'Slice 30 things in half with the katana', 'slices', 30],
].map(([id, name, desc, stat, need]) => ({ id, name, desc, stat, need }));
const REWARD = { collapse: 'Fire axe', missions: 'Golden bat', lamps: 'Blackout mode (any room, by flashlight)' };
let achQueue = [], achUntil = 0, persistT = 0;
function addStat(k, n = 1) { save.stats[k] = (save.stats[k] || 0) + n; checkAch(); }
function maxStat(k, v) { if (v > (save.stats[k] || 0)) { save.stats[k] = v; checkAch(); } }
function checkAch() {
  for (const a of ACH) if (!save.ach[a.id] && (save.stats[a.stat] || 0) >= a.need) { save.ach[a.id] = Date.now(); achQueue.push(a); }
  clearTimeout(persistT); persistT = setTimeout(persist, 400);
}
function showAch(now) {
  if (!achQueue.length || now < achUntil) return; const a = achQueue.shift(); achUntil = now + 3200;
  const el = $('ach'); el.innerHTML = `<div class="lbl">Achievement unlocked</div><b>${a.name}</b><small>${a.desc}</small>${REWARD[a.id] ? `<small style="color:var(--yellow)">Unlocked: ${REWARD[a.id]}</small>` : ''}`; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); A.SFX.unlock();
}
const hasKey = k => I.list.some(i => !i.dead && i.key === k);
const MISSIONS = [
  { id: 'glass5', text: 'Break 5 glass things', need: 5, time: 18, ev: 'break', test: e => e.kind === 'glass' },
  { id: 'tech3', text: 'Smash 3 electronics', need: 3, time: 20, ev: 'break', test: e => e.kind === 'electronics', req: () => I.list.filter(i => !i.dead && i.def.kind === 'electronics').length >= 3 },
  { id: 'throw3', text: 'Break 3 things by throwing them', need: 3, time: 25, ev: 'break', test: e => e.thrown },
  { id: 'boom2', text: 'Set off 2 gas cans', need: 2, time: 25, ev: 'break', test: e => e.key === 'gascan', req: () => I.list.filter(i => !i.dead && i.key === 'gascan').length >= 2 },
  { id: 'combo8', text: 'Reach an 8x combo', need: 8, time: 18, ev: 'combo', max: true },
  { id: 'improv2', text: 'Break 2 things with something you are holding', need: 2, time: 30, ev: 'break', test: e => e.held },
  { id: 'wreck', text: 'Wreck a shelf or table', need: 1, time: 30, ev: 'collapse', req: () => room.furniture.some(f => !f.dead) },
  { id: 'lights', text: 'Smash 2 lights', need: 2, time: 30, ev: 'lamp', req: () => room.lamps.filter(L => !L.broken).length >= 2 },
  { id: 'head', text: "Knock the statue's head off", need: 1, time: 25, ev: 'clay', test: e => e.lost.includes('head'), req: () => figure && figure.alive },
  { id: 'kick5', text: 'Kick the statue 5 times', need: 5, time: 18, ev: 'clay', test: e => e.atk === 'kick', req: () => figure && figure.alive && W.hands },
  { id: 'car3', text: 'Break 3 car windows or lights', need: 3, time: 25, ev: 'break', test: e => e.key === 'carglass' || e.key === 'carlight', req: () => hasKey('carglass') || hasKey('carlight') },
  { id: 'big3', text: 'Smash 3 big things', need: 3, time: 25, ev: 'break', test: e => e.size > 0.45, req: () => I.list.filter(i => !i.dead && i.def.size > 0.45 && i.def.hp !== Infinity).length >= 3 },
  { id: 'alarm3', text: 'Set off 3 car alarms', need: 3, time: 30, ev: 'alarm', req: () => room.cars && room.cars.length >= 3 && room.cars[0].x != null },
  { id: 'heat3', text: 'Reach 3 stars of heat', need: 3, time: 35, ev: 'heat', max: true, req: () => !!room.heat },
  { id: 'hole', text: 'Smash a hole in a wall', need: 1, time: 25, ev: 'hole', req: () => !W.hands },
];
let mission = null, nextMission = 0, lastMission = '';
function emit(ev, d = {}) {
  if (ev === 'break') { addStat('smashed'); if (['ceramic', 'glass', 'electronics'].includes(d.kind)) addStat(d.kind); if (d.thrown) addStat('throwBreaks'); if (d.held) addStat('improv'); if (d.key === 'gascan') addStat('gascans'); }
  if (ev === 'clay') { if (d.lost.includes('head')) addStat('heads'); if (d.collapsed) addStat('statues'); }
  if (ev === 'combo') maxStat('combo', d.n);
  if (ev === 'collapse') addStat('collapses'); if (ev === 'lamp') addStat('lamps'); if (ev === 'hole') addStat('holes');
  tutEvent(ev); storyEmit(ev, d);
  if (!mission || state !== 'play' || mission.def.ev !== ev || (mission.def.test && !mission.def.test(d))) return;
  mission.count = mission.def.max ? Math.max(mission.count, d.n || 0) : mission.count + 1;
  if (mission.count >= mission.def.need) {
    score += 150; replay.mark(150); announce('Mission complete!'); A.SFX.unlock(); addStat('missions');
    $('missionText').textContent = `${mission.def.text}  ✓  +150`; $('mission').classList.add('done'); setTimeout(() => $('mission').classList.add('hidden'), 1400);
    mission = null; nextMission = performance.now() + rand(7000, 11000);
  }
}
function updateMission(now) {
  if (tut || !['classic', 'zen'].includes(opts.gm)) { $('mission').classList.add('hidden'); return; }
  if (!mission && now > nextMission) {
    const ok = MISSIONS.filter(m => m.id !== lastMission && (!m.req || m.req()));
    if (ok.length) { const def = pick(ok); mission = { def, count: 0, until: now + def.time * 1000 }; lastMission = def.id; $('mission').classList.remove('hidden', 'done', 'fail'); A.SFX.restock(); }
  }
  if (!mission) return;
  if (now > mission.until) { $('mission').classList.add('fail'); toast('Mission failed'); mission = null; nextMission = now + 6000; setTimeout(() => $('mission').classList.add('hidden'), 900); return; }
  $('missionText').textContent = `${mission.def.text}  ${Math.min(mission.count, mission.def.need)}/${mission.def.need}`;
  $('missionFill').style.width = (100 * (mission.until - now) / (mission.def.time * 1000)) + '%';
}

let tut = null, tutAgain = false;
function startTut() {
  tut = { i: 0, dist: 0, yaw: 0, lx: player.x, lz: player.z, ly: player.yaw, steps: [
    { id: 'move', text: isTouch ? 'Drag on the left side of the screen to walk' : 'Walk around with W A S D' },
    { id: 'look', text: isTouch ? 'Drag on the right side to look around' : 'Move the mouse to look around' },
    { id: 'swing', text: isTouch ? 'Tap Smash to hit something' : 'Click to hit something' },
    W.hands ? { id: 'kick', text: isTouch ? 'Tap Kick to kick' : 'Press Space to kick' } : { id: 'heavy', text: isTouch ? 'Hold Smash to wind up a heavy swing, then let go' : 'Hold the click to wind up a heavy swing, then let go' },
    { id: 'grab', text: isTouch ? 'Tap Grab to pick up the highlighted thing' : 'Press E or right-click to grab the highlighted thing' },
    { id: 'heldhit', text: isTouch ? 'Tap Smash to hit with what you are holding' : 'Click to hit things with what you are holding' },
    { id: 'throw', text: isTouch ? 'Tap Throw to throw it (hold it to throw harder)' : 'Press E to throw it' }] };
  showTut();
}
function showTut() { $('tut').classList.remove('hidden'); $('tutStep').textContent = `Tutorial ${tut.i + 1} of ${tut.steps.length}`; $('tutText').textContent = tut.steps[tut.i].text; }
function tutNext() { A.SFX.coin(); tut.i++; tut.dist = 0; tut.yaw = 0; if (tut.i >= tut.steps.length) tutDone(false); else showTut(); }
function tutDone(skipped) { tut = null; save.tut = true; persist(); $('tut').classList.add('hidden'); if (!skipped) { banner("You're ready!"); A.SFX.unlock(); } nextMission = performance.now() + 6000; goldenAt = performance.now() + 9000; }
function tutEvent(ev) { if (!tut) return; const id = tut.steps[tut.i].id; if ((id === 'swing' && (ev === 'hit' || ev === 'break')) || id === ev) tutNext(); }
function updateTut() {
  if (!tut) return; const id = tut.steps[tut.i].id;
  tut.dist += Math.hypot(player.x - tut.lx, player.z - tut.lz); tut.yaw += Math.abs(player.yaw - tut.ly) + Math.abs(player.pitch - (tut.lp ?? player.pitch));
  tut.lx = player.x; tut.lz = player.z; tut.ly = player.yaw; tut.lp = player.pitch;
  if ((id === 'move' && tut.dist > 2) || (id === 'look' && tut.yaw > 1.5)) tutNext();
}

// ---------- wrecking the room: tables and shelves give out, lights pop, walls get holes
let loose = [], wallHits = [];
function hitFurniture(f, h, dir, dmg) {
  f.hp -= dmg * (CW.bonus === 'wood' && atk !== 'held' ? 2.5 : 1); emit('hit');
  if (f.soft) return hitSoft(f, h, dir, dmg); const gone = 1 - Math.max(0, f.hp) / f.maxHp, tm = toolMat();
  addMark(h.point, h.normal, 'crack', (0.2 + 0.08 * dmg) * (0.8 + gone)); for (let i = 0; i < 2 + gone * 5; i++) I.shard('wood', rand(0.02, 0.05), 0xc8a070, h.point, new CANNON.Vec3(), h.normal, 2, 0.1); puff(h.point, 0xb89a70, 2, 0.25, 0.15, 0.45); I.sparks_(h.point, 5, 0xc8a878);
  A.at(h.point, () => { A.SFX.wood(0.9, 0.85); if (f.hp < f.maxHp * 0.6) A.SFX.crack(0.35 + 0.3 * gone, 1.4 - 0.4 * gone); if (tm) A.SFX.tool(tm); }); shake = Math.max(shake, 0.1); recoil = 1; freeze(30); kick = Math.min(0.08, kick + 0.02);
  for (const it of I.list) if (!it.dead && !it.held && it.body.position.distanceTo(new CANNON.Vec3(h.point.x, h.point.y, h.point.z)) < 1.6) { it.body.wakeUp(); it.body.velocity.y += rand(0.3, 1.2); } // things on it jump
  addScore(3, h.point, 'small');
  if (f.hp <= f.maxHp * 0.4 && !f.warned) { f.warned = true; toast(`The ${f.name} is about to give way`); }
  if (f.hp <= 0) collapse(f, dir);
}
// sofas and beds: the hit sinks in, the cover splits and stuffing comes out, a bit more each time
let springs = [];
function hitSoft(f, h, dir, dmg) {
  const m = h.object, gone = 1 - Math.max(0, f.hp) / f.maxHp, tm = toolMat(); dentMesh(m, h.point, h.normal.clone().multiplyScalar(-1), 0.3, 0.05 + 0.03 * Math.min(2, dmg));
  const mk = addMark(h.point.clone().addScaledVector(h.normal, -0.035), h.normal, 'tear', 0.22 + 0.16 * gone); mk.position.addScaledVector(h.normal, 0.012); I.flutter('fluff', h.point, 6 + Math.round(gone * 12), 0xffffff, 1.4, h.normal);
  let s = springs.find(q => q.m === m); if (!s) springs.push(s = { m, x: 0, v: 0, y: m.position.y }); s.v = Math.min(5, s.v + 2.6 * Math.min(1.6, dmg));
  A.at(h.point, () => { A.SFX.thud('fabric', 1.1, 0.95); if (tm) A.SFX.tool(tm, 0.25); if (gone > 0.25) A.SFX.fabric(0.3 + 0.4 * gone, 1.15); }); puff(h.point, 0xd8cfc0, 2, 0.3, 0.15, 0.3); shake = Math.max(shake, 0.06); recoil = 0.5; freeze(20); kick = Math.min(0.08, kick + 0.012);
  for (const it of I.list) if (!it.dead && !it.held && !it.fixed && Math.hypot(it.body.position.x - h.point.x, it.body.position.z - h.point.z) < 0.9 && it.body.position.y > h.point.y - 0.1) { it.body.wakeUp(); it.body.velocity.y += rand(1, 2); } // what's lying on it bounces
  addScore(3, h.point, 'small'); if (f.hp <= f.maxHp * 0.4 && !f.warned) { f.warned = true; toast(`The ${f.name} is coming apart`); } if (f.hp <= 0) collapse(f, dir);
}
function updateSprings(dt) { const h = Math.min(dt, 0.03); springs = springs.filter(s => { s.v += (-380 * s.x - 15 * s.v) * h; s.x = Math.max(-0.12, Math.min(0.3, s.x + s.v * h)); const k = 1 - s.x, H = s.m.userData.size[1]; if (s.m.userData.freed) { s.m.scale.set(1, 1, 1); return false; } s.m.scale.set(1 + s.x * 0.12, k, 1 + s.x * 0.12); s.m.position.y = s.y - H * s.x / 2; if (Math.abs(s.x) + Math.abs(s.v) < 0.004) { s.m.scale.set(1, 1, 1); s.m.position.y = s.y; return false; } return true; }); }
function collapse(f, dir) {
  if (f.dead) return; f.dead = true;
  const oi = room.obstacles.indexOf(f.obstacle); if (oi >= 0) room.obstacles.splice(oi, 1);
  room.statics = room.statics.filter(m => !f.parts.includes(m));
  const cx = f.parts.reduce((t, m) => t + m.position.x, 0) / f.parts.length, cz = f.parts.reduce((t, m) => t + m.position.z, 0) / f.parts.length;
  for (const s of springs) if (f.parts.includes(s.m)) { s.m.position.y = s.y; s.m.userData.freed = true; }
  if (f.soft) for (const m of f.parts) { I.flutter('fluff', m.position, 16, 0xffffff, 2.2); I.flutter('feather', m.position, 22, 0xffffff, 2); }
  for (const m of f.parts) {
    if (m.userData.body) world.removeBody(m.userData.body);
    const [w, h, d] = m.userData.size, body = new CANNON.Body({ mass: Math.max(1.5, Math.min(25, w * h * d * 500)), collisionFilterGroup: 4, collisionFilterMask: 1, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)), position: new CANNON.Vec3(m.position.x, m.position.y, m.position.z) });
    body.quaternion.set(m.quaternion.x, m.quaternion.y, m.quaternion.z, m.quaternion.w);
    // legs and posts get knocked out from under it, so the top really comes down instead of resting on them
    const ox = m.position.x - cx, oz = m.position.z - cz, ol = Math.hypot(ox, oz) || 1, tall = h > Math.max(w, d);
    if (tall) { body.velocity.set(ox / ol * rand(2.5, 4) + dir.x * 1.5, rand(-0.5, 0.5), oz / ol * rand(2.5, 4) + dir.z * 1.5); body.angularVelocity.set(oz / ol * 7, 0, -ox / ol * 7); }
    else { body.velocity.set(dir.x * rand(1, 2.5), rand(-0.5, 0.8), dir.z * rand(1, 2.5)); body.angularVelocity.set(rand(-4, 4), rand(-1, 1), rand(-4, 4)); }
    body.linearDamping = 0.05; body.angularDamping = 0.2; world.addBody(body);
    const len = Math.max(w, h, d); // anything you could pick up becomes a weapon; the top stays a heavy slab
    if (Math.min(w, h, d) < 0.1 && Math.max(w, h, d) / Math.min(w, h, d) > 4 && !(w > 0.5 && d > 0.5)) I.adopt(len > 1.6 ? 'beam' : h >= len ? 'leg' : 'plank', m, body);
    else loose.push({ mesh: m, body });
  }
  for (const it of I.list) if (!it.dead && !it.held) { it.body.wakeUp(); it.born = 0; }
  if (f.blob) f.blob.visible = false;
  const c = f.parts[0].position.clone();
  A.at(c, () => { if (f.soft) { A.SFX.fabric(1, 0.85); A.SFX.thud('fabric', 1.2, 0.8); } A.SFX.crack(0.85, rand(0.85, 1)); A.SFX.crack(0.45, rand(1.1, 1.3)); A.SFX.wood(0.7, 0.7); A.SFX.body(1.2); A.SFX.land('wood', 1); });
  shake = Math.max(shake, 0.4); slowUntil = performance.now() + 500; freeze(80); flash(0.15); vibrate(120); puff(c, 0xb0a090, 8, 0.8, 0.4, 0.5);
  if (state === 'play') { addScore(60, c, 'big'); popup(f.soft ? `${f.name[0].toUpperCase() + f.name.slice(1)} wrecked!` : f.name === 'shelf' ? 'Shelf down!' : 'Table down!', { x: c.x, y: c.y + 0.5, z: c.z }, 'small'); bumpCombo(); }
  emit('collapse');
}
// push a hanging lamp away from a hit or a blast
function swingLamp(L, from, k) { if (!L.piv) return; const dx = L.pos.x - from.x, dz = L.pos.z - from.z, d = Math.hypot(dx, dz) || 1; L.vz += dx / d * k; L.vx -= dz / d * k; }
function breakLamp(L) {
  if (L.broken) return; L.broken = true; L.base = L.light.intensity; L.dying = performance.now() + 450; swingLamp(L, player, 5);
  A.at(L.pos, () => { A.SFX.glass(0.8, 1.2); A.SFX.zap(0.9); }); I.sparks_(L.pos, 18, 0xffe9a0);
  for (let i = 0; i < 6; i++) I.shard('glass', rand(0.01, 0.025), 0xfff6e0, L.pos, new CANNON.Vec3(), new THREE.Vector3(0, -1, 0), 1, 0.1);
  if (state === 'play') { addScore(20, L.pos, 'small'); bumpCombo(); }
  emit('lamp');
}
function updateLamps(now) {
  for (const L of room.lamps) {
    if (L.piv && (L.vx || L.vz || L.piv.rotation.x || L.piv.rotation.z)) { const r = L.piv.rotation, dt = Math.min(0.03, (now - (L.t || now)) / 1000), g = 9.8 / L.len; L.vx -= (g * Math.sin(r.x) + L.vx * 0.5) * dt; L.vz -= (g * Math.sin(r.z) + L.vz * 0.5) * dt; r.x += L.vx * dt; r.z += L.vz * dt; if (Math.abs(r.x) + Math.abs(r.z) + Math.abs(L.vx) + Math.abs(L.vz) < 0.004) L.vx = L.vz = r.x = r.z = 0; }
    L.t = now;
    if (!L.dying) continue;
    if (now > L.dying) { L.dying = 0; L.light.intensity = 0; L.meshes.forEach(m => { m.visible = false; m.userData.broken = true; }); if (!isDark()) relight(false); }
    else { const on = Math.random() < 0.45; L.light.intensity = on ? L.base : 0; L.meshes.forEach(m => { m.visible = on; }); } // sputters, then goes dark
  }
  for (const it of I.list) if (it.thrown && !it.dead) for (const L of room.lamps) if (!L.broken && L.pos.distanceTo(it.mesh.position) < L.r + it.def.size * 0.5) breakLamp(L);
}
function damageWall(h) {
  let w = wallHits.find(q => q.p.distanceTo(h.point) < 0.35); if (!w) wallHits.push(w = { p: h.point.clone(), n: 0, hole: 0 });
  const sledge = opts.weapon === 'hammer' && atk === 'swing'; w.n += sledge ? 3 : heavyNow ? 2 : 1;
  if (w.n >= 16 && w.hole === 2 && breakThrough(h)) { w.hole = 3; return; }
  if ((w.n >= 4 && !w.hole) || (w.n >= 9 && w.hole === 1)) {
    w.hole++; addMark(h.point, h.normal, 'hole', (w.hole === 1 ? 0.5 : 0.85) * (sledge ? 1.4 : 1));
    for (let i = 0; i < (sledge ? 14 : 8); i++) I.shard('stone', sledge ? rand(0.04, 0.09) : rand(0.02, 0.05), 0xb8b0a4, h.point, new CANNON.Vec3(), h.normal.clone().setY(0.3).normalize(), 3, 0.15);
    puff(h.point, 0xc8c0b4, 5, 0.5, 0.2, 0.55); A.at(h.point, () => { A.SFX.stone(1, 0.9); A.SFX.land('stone', 1); }); shake = Math.max(shake, 0.2);
    if (room.pipes && h.point.y > 0.4 && h.point.y < 2.2 && (w.hole === 1 && (!pipes.length || Math.random() < 0.5)) && pipes.length < 3) burstPipe(h.point, h.normal);
    if (w.hole === 1) { addScore(30, h.point, 'big'); popup('Hole!', { x: h.point.x, y: h.point.y + 0.3, z: h.point.z }, 'small'); emit('hole'); }
  }
}

// ---------- burst pipes: water sprays out of a hole in an apartment wall and pools on the floor
let pipes = [];
const DROP = new THREE.SphereGeometry(1, 6, 4);
const water = color => S.wettable(new THREE.MeshStandardMaterial({ color, roughness: 0.06, transparent: true, opacity: 0.45, depthWrite: false, alphaMap: markTex('puddle'), polygonOffset: true, polygonOffsetFactor: -3 }), 1, true);
function burstPipe(p, n, geyser) {
  const mat = S.mat('liquid', 0x9cc8e8), puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 24), S.realistic ? water(0x2a3a44) : S.mat('liquid', 0x7fa8c8));
  puddle.rotation.x = -Math.PI / 2; puddle.position.set(p.x + n.x * 0.6, 0.012, p.z + n.z * 0.6); puddle.scale.setScalar(0.05); scene.add(puddle);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, geyser ? 0.2 : 0.5, 10), S.mat('metal', geyser ? 0x6a6e74 : 0xb87333)); pipe.position.copy(p).addScaledVector(n, geyser ? -0.1 : 0.03); scene.add(pipe); // the copper pipe shows in the hole
  const sound = A.loopAt('spray', p, 0.45);
  A.at(p, () => { A.SFX.splash(1); A.SFX.metal(0.6, 0.8); });
  pipes.push({ p: p.clone(), n: n.clone(), mat, puddle, pipe, sound, drops: [], until: performance.now() + 22000, acc: 0, geyser });
  popup(geyser ? 'Hydrant!' : 'Burst pipe!', { x: p.x, y: p.y + 0.3, z: p.z }, 'small'); addScore(40, p, 'big'); emit('pipe');
}
function updatePipes(dt, now) {
  for (const P of pipes) {
    const on = now < P.until, k = on ? 1 : 0;
    if (!on && P.sound) { P.sound.stop(); P.sound = null; }
    P.acc += dt * (on ? (P.geyser ? 160 : 90) : 4); // drips once it runs dry
    while (P.acc > 1 && P.drops.length < (P.geyser ? 260 : 160)) { P.acc--; const m = new THREE.Mesh(DROP, P.mat); m.scale.setScalar(rand(0.008, 0.02)); m.position.copy(P.p); scene.add(m);
      P.drops.push({ m, v: P.geyser ? new THREE.Vector3(rand(-0.9, 0.9) * k, rand(5, 8.5) * k, rand(-0.9, 0.9) * k) : new THREE.Vector3(P.n.x * rand(1.5, 3.2) * k + rand(-0.4, 0.4) * k, rand(-0.2, 1.2) * k, P.n.z * rand(1.5, 3.2) * k + rand(-0.4, 0.4) * k) }); }
    P.drops = P.drops.filter(d => { d.v.y -= 9.8 * dt; d.m.position.addScaledVector(d.v, dt); if (d.m.position.y > 0.02) return true; scene.remove(d.m); return false; });
    if (on) P.puddle.scale.setScalar(Math.min(1.6, P.puddle.scale.x + dt * 0.07));
  }
}
function clearPipes() { for (const P of pipes) { P.sound?.stop(); P.drops.forEach(d => scene.remove(d.m)); scene.remove(P.puddle, P.pipe); } pipes = []; }

// ---------- heat (Downtown): wreck enough and the cops come. Stars raise the score multiplier; five stars in a timed round ends it: Busted.
let heat = 0, lastHeat = 0, stars = 0, siren = null, bustedAt = 0, busted = false, alarms = [];
const heatStars = () => (room && room.heat ? stars : 0);
function resetHeat() { heat = 0; stars = 0; bustedAt = 0; busted = false; siren?.stop(); siren = null; alarms.forEach(a => a.sound?.stop()); alarms = []; $('heat').classList.add('hidden'); }
function addHeat(n) { if (!room.heat || state !== 'play' || ['targets', 'build', 'clean'].includes(opts.gm)) return; heat = Math.min(100, heat + n); lastHeat = performance.now(); }
function carAlarm(g) {
  if (alarms.some(a => a.g === g && a.until > performance.now())) return;
  const c = room.cars[g], here = room; if (c?.x == null) return; // a late break from the room you just left (the open city lists parking spots, not alarmed cars)
  const pos = { x: c.x, y: 0.9, z: c.z };
  alarms.push({ g, until: performance.now() + 9000, sound: A.loopAt('alarm', pos, 0.55) });
  addHeat(8); popup('Car alarm!', { x: c.x, y: 1.8, z: c.z }, 'small'); emit('alarm');
  room.cars.forEach((o, g2) => { if (g2 !== g && Math.hypot(o.x - c.x, o.z - c.z) < 12) setTimeout(() => state === 'play' && room === here && carAlarm(g2), rand(600, 1500)); }); // the others nearby join in
}
function updateHeat(dt, now) {
  if (!room.heat) return;
  for (const a of alarms) if (a.sound && now > a.until) { a.sound.stop(); a.sound = null; }
  for (const it of I.list) if (it.group != null && it.key === 'carlight' && !it.dead) { const on = alarms.some(a => a.g === it.group && a.sound); it.mesh.visible = !on || Math.floor(now / 350) % 2 === 0; } // hazard lights blink with the alarm
  if (now - lastHeat > 5000 && !bustedAt) heat = Math.max(0, heat - dt * 2.5); // lie low and it cools off
  const s = Math.min(5, Math.floor(heat / 18));
  if (s !== stars) { if (s > stars) { flash(0.08); toast(s >= 5 ? 'Every cop in the city is coming' : s >= 3 ? 'Sirens are getting closer' : 'Someone called the cops'); emit('heat', { n: s }); maxStat('stars', s); } stars = s; }
  const el = $('heat'); el.classList.toggle('hidden', state !== 'play' || stars === 0);
  el.querySelector('.stars').innerHTML = [0, 1, 2, 3, 4].map(i => `<i class="${i < stars ? 'on' : ''}">★</i>`).join('');
  if (stars >= 2 && !siren) siren = A.loopAt('siren', { x: 0, y: 2, z: -24 }, 0);
  if (siren) { if (stars < 2) { siren.stop(); siren = null; } else siren.set(0.08 + 0.09 * stars); }
  const flashOn = stars >= 4 && Math.floor(now / 260) % 2 === 0;
  if (room.copLights) { room.copLights[0].intensity = stars >= 4 ? (flashOn ? S.realistic ? 60 : 30 : 0) : 0; room.copLights[1].intensity = stars >= 4 ? (!flashOn ? S.realistic ? 60 : 30 : 0) : 0; }
  if (stars >= 5 && opts.gm === 'classic' && !bustedAt) { bustedAt = now + 6000; banner('Busted in 6...'); }
  $('heatLbl').textContent = bustedAt ? `Cops arrive in ${Math.max(0, Math.ceil((bustedAt - now) / 1000))}` : `Heat x${(1 + stars * 0.15).toFixed(2)}`;
  if (bustedAt && now > bustedAt && state === 'play') { busted = true; endSession(); }
}

// ---------- smash your stress: your own words, written on things in the room (they never leave this device)
const wordList = () => save.words.split(/[,\n]/).map(w => w.trim()).filter(Boolean).slice(0, 6).map(w => w.slice(0, 22));
let wordIx = 0;
function wordTex(text) {
  return canvasTex(512, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 150; g.font = `800 ${size}px Rubik, Arial, sans-serif`; while (g.measureText(text).width > w * 0.88 && size > 40) { size -= 8; g.font = `800 ${size}px Rubik, Arial, sans-serif`; }
    g.save(); g.translate(w / 2, h / 2); g.rotate(rand(-0.08, 0.08));
    g.lineJoin = 'round'; g.lineWidth = size * 0.16; g.strokeStyle = 'rgba(255,255,255,.85)'; g.strokeText(text, 0, 0); // marker on a paper-white halo so it reads on anything
    g.fillStyle = pick(['#c8101e', '#141418', '#1a3aa8']); g.fillText(text, 0, 0); g.restore();
  });
}
function labelMesh(root, text) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), box = new THREE.Box3();
  root.traverse(o => { if (o.isMesh && !o.userData.ol && !o.userData.hl && o.geometry) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld))); } });
  if (box.isEmpty()) return null;
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), flat = s.y < 0.35 * Math.max(s.x, s.z);
  const w = Math.max(0.16, flat ? Math.min(s.x, s.z) * 0.95 : s.x * 0.98), h = w * 0.55;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: wordTex(text), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, side: THREE.DoubleSide }));
  m.userData.ol = true;
  if (flat) { m.rotation.x = -Math.PI / 2; m.position.set(c.x, box.max.y + 0.004, c.z); } else m.position.set(c.x, c.y + Math.min(s.y * 0.1, 0.05), box.max.z + 0.004);
  root.add(m); return m;
}
function applyWords() {
  const words = wordList(); if (!words.length) return;
  for (const it of I.list) {
    if (it.word || it.dead || it.fixed || it.debris || it.def.hp === Infinity || it.key === 'gascan' || it.key === 'domino' || Math.random() > 0.6) continue;
    const word = words[wordIx++ % words.length]; if (labelMesh(it.mesh, word)) it.word = word;
  }
  if (figure && figure.alive && !figure.word) { const torso = figure.parts.find(q => q.name === 'torso'); if (torso && labelMesh(torso.mesh, words[0])) figure.word = words[0]; }
}

// ---------- what a break leaves behind: settling debris you can hear, spills that spread, dust that hangs in the air
const SPILL = { eggs: [0xf0c020], pumpkin: [0xe8862a], bottle: [0x5a1020, 0xc89030, 0x9cc8e8], beermug: [0xd8a040], wineglass: [0x6a1020], fishbowl: [0x9cc8e8], watercooler: [0x9cc8e8], jug: [0x9cc8e8, 0xf0ece0], mug: [0x4a2a14], cup: [0x9cc8e8, 0x6a3a1a], teapot: [0x8a5a2a], jar: [0xc87a1a, 0x9a2030] };
let spills = [];
function afterBreak(it, p) {
  const d = it.def, k = d.kind === 'explosive' ? 'metal' : d.kind, n = Math.round(2 + Math.min(1, d.size) * 7);
  for (let i = 0; i < n; i++) setTimeout(() => { if (state === 'play') A.at({ x: p.x + rand(-0.7, 0.7), y: 0.05, z: p.z + rand(-0.7, 0.7) }, () => A.SFX.land(k, rand(0.1, 0.32))); }, rand(220, 1800));
  if (['ceramic', 'stone', 'wood', 'electronics', 'explosive'].includes(d.kind)) {
    puff(p, DUST[d.kind] || 0xbbbbbb, 3, 0.7 + d.size, 0.06, S.realistic ? 0.14 : 0.2, 4.5); // a slow cloud that hangs and drifts
    const fl = surfaceHit(new THREE.Vector3(p.x, p.y + 0.1, p.z), new THREE.Vector3(0, -1, 0), 3);
    if (fl && (d.kind === 'ceramic' || d.kind === 'stone')) addMark(fl.point, fl.normal, 'powder', 0.35 + d.size * 0.8, DUST[d.kind]);
  }
  const cols = SPILL[it.key]; if (cols) spill(p, pick(cols), d.size);
  if (it.word) { popup(`${it.word}: smashed`, { x: p.x, y: p.y + 0.5, z: p.z }, 'big'); addStat('words'); }
}
function spill(p, color, size) {
  const fl = surfaceHit(new THREE.Vector3(p.x, p.y + 0.05, p.z), new THREE.Vector3(0, -1, 0), 3); if (!fl || fl.normal.y < 0.7) return;
  const mat = S.realistic ? S.wettable(new THREE.MeshStandardMaterial({ color, alphaMap: markTex('puddle'), transparent: true, opacity: color === 0x9cc8e8 ? 0.26 : 0.72, roughness: 0.16, envMapIntensity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), 1, true)
    : new THREE.MeshBasicMaterial({ color, alphaMap: markTex('puddle'), transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); m.rotation.x = -Math.PI / 2; m.rotation.z = rand(0, 6.28); m.position.copy(fl.point).y += 0.006; m.scale.setScalar(0.05); scene.add(m);
  spills.push({ m, target: 0.35 + size * 1.6, t: 0 }); A.at(fl.point, () => A.SFX.splash(0.25));
  if (spills.length > 16) { const o = spills.shift(); scene.remove(o.m); o.m.material.dispose(); }
}
// boots pick up whatever they walk through and leave it behind, fainter each step
let foot = null, footSide = 1, drips = [];
function footprint() {
  if (floorY !== 0 || room.space) return; const near = (o, r) => Math.hypot(o.position.x - player.x, o.position.z - player.z) < r;
  const wet = spills.find(s => near(s.m, s.m.scale.x * 0.42)), dust = !wet && marks.find(m => (m.userData.mark === 'powder' || m.userData.mark === 'foam') && near(m, m.geometry.parameters.width * 0.4));
  if (wet || dust) { foot = { color: (wet ? wet.m : dust).material.color.getHex(), n: 9 }; return; }
  if (!foot) return; footSide = -footSide; const c = Math.cos(player.yaw), s = Math.sin(player.yaw), h = surfaceHit(new THREE.Vector3(player.x + c * footSide * 0.1, 0.4, player.z - s * footSide * 0.1), DOWN, 0.6); if (!h || h.normal.y < 0.9) return;
  const m = addMark(h.point, h.normal, 'foot', 0.3, foot.color); m.rotation.set(-Math.PI / 2, 0, player.yaw); m.scale.x = 0.62; m.material.opacity = 0.6 * foot.n / 9; if (--foot.n <= 0) foot = null;
}
// a bottle that bursts by a wall leaves a splash there, and it runs
function wallDrips(p, color) {
  let best = null; const o = new THREE.Vector3(p.x, p.y, p.z); for (const a of AXES.slice(0, 4)) { const h = surfaceHit(o, a, 0.8); if (h && Math.abs(h.normal.y) < 0.2 && (!best || h.point.distanceTo(o) < best.point.distanceTo(o))) best = h; } if (!best) return;
  addMark(best.point, best.normal, 'splat', rand(0.35, 0.55), color); const side = new THREE.Vector3(best.normal.z, 0, -best.normal.x);
  for (let i = 0; i < 4; i++) { const q = best.point.clone().addScaledVector(side, rand(-0.15, 0.15)), len = Math.min(q.y, rand(0.25, 0.8)), m = addMark(q, best.normal, 'drip', 1, color); if (len < 0.05) continue; m.geometry.translate(0, -0.5, 0); m.rotation.set(0, Math.atan2(best.normal.x, best.normal.z), 0); m.scale.set(rand(0.025, 0.05), 0.01, 1); drips.push({ m, len, t: 0, d: rand(1.5, 4) }); }
}
function updateSpills(dt) { drips = drips.filter(q => { q.t += dt / q.d; q.m.scale.y = Math.max(0.01, q.len * (1 - Math.pow(1 - Math.min(1, q.t), 2.4))); return q.t < 1; });
  for (const s of spills) if (s.t < 1) { s.t = Math.min(1, s.t + dt / 2.2); const k = 1 - Math.pow(1 - s.t, 3); s.m.scale.setScalar(0.05 + (s.target - 0.05) * k); } }

// ---------- tools: paintball gun, bowling ball, fire extinguisher, broom
let shots = [], balls = [], foamSnd = null, foamT = 0, sweepT = 0, broomPhase = 0, bin = null, swept = 0, cleanPrev = { gm: 'zen', weapon: 'bat' }, spotless = false;
const PAINT = [0xff2a6a, 0x2ad1ff, 0xffd02a, 0x7aff3a, 0xb04aff, 0xff7a1a];
function resetTools() { gravDrop(true); wrecks.forEach(w => killWreck(w)); wrecks = []; shots.forEach(s => scene.remove(s.m)); balls.forEach(b => { world.removeBody(b.body); scene.remove(b.mesh); }); shots = []; balls = []; toolStop(); bin = null; swept = 0; spotless = false; spills = []; drips = []; foot = null; }
function toolStop() { if (foamSnd) { foamSnd.stop(); foamSnd = null; } }
function toolOrigin() { if (vr.on && vr.R) { const f = aimF(); return { o: aimO(), f, r: new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize() }; } const o = camera.getWorldPosition(new THREE.Vector3()), f = camera.getWorldDirection(new THREE.Vector3()), r = new THREE.Vector3().crossVectors(f, camera.up).normalize(); return { o: o.clone().addScaledVector(f, 0.45).addScaledVector(r, 0.16).add({ x: 0, y: -0.14, z: 0 }), f, r }; }
function useTool() {
  const { o, f } = toolOrigin();
  if (W.tool === 'paint') {
    const color = pick(PAINT), m = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), S.mat('paint', color)); m.position.copy(o); scene.add(m);
    const cam = camera.getWorldPosition(new THREE.Vector3()); ray.set(cam, f); ray.far = 30; // fly from the barrel to whatever is under the crosshair
    const aim = ray.intersectObjects(room.statics.concat(I.list.filter(i => !i.dead).map(i => i.mesh)), true).find(x => !x.object.userData.ol && !x.object.userData.hl);
    const dir = (aim ? aim.point.clone() : cam.clone().addScaledVector(f, 20)).sub(o).normalize();
    shots.push({ m, v: dir.multiplyScalar(38).add({ x: rand(-0.7, 0.7), y: rand(-0.3, 0.6), z: rand(-0.7, 0.7) }), color, life: 0 });
    A.SFX.pball(0.8); recoil = 0.5; kick = Math.min(0.05, kick + 0.008);
  }
  if (W.tool === 'bowl') {
    const r = 0.11, body = new CANNON.Body({ mass: 7, shape: new CANNON.Sphere(r), position: new CANNON.Vec3(o.x, Math.max(r + 0.05, o.y - 0.7), o.z) });
    const flat = new THREE.Vector3(f.x, 0, f.z).normalize(); body.velocity.set(flat.x * 9, 0.5, flat.z * 9); body.angularVelocity.set(flat.z * 80, 0, -flat.x * 80); body.linearDamping = 0.01; body.angularDamping = 0.02;
    body.addEventListener('collide', e => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v > 2.5) A.at(body.position, () => A.SFX.thud('stone', Math.min(1, v / 8), 0.7)); });
    world.addBody(body); const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), S.mat('paint', pick([0x2a3a8a, 0x8a1a2a, 0x1a1a1e, 0x1a6a4a]))); mesh.castShadow = true; scene.add(mesh); S.outline(mesh, 1.04);
    balls.push({ body, mesh }); if (balls.length > 4) { const b = balls.shift(); world.removeBody(b.body); scene.remove(b.mesh); }
    A.at(body.position, () => A.SFX.roll(0.9)); weaponMesh.visible = false; setTimeout(() => { if (weaponMesh) weaponMesh.visible = true; }, 600);
  }
  if (W.tool === 'foam' && !foamSnd) foamSnd = A.loopAt('spray', camera.position, 0.5, 1.35);
  if (W.tool === 'blow' && !foamSnd) foamSnd = A.loopAt('engine', null, 0.22, 2.5);
  if (W.tool === 'wreck') wreckingBall();
  if (W.tool === 'cannon') fireCannon();
  if (W.tool === 'grav') gravClick();
}
function updateTools(dt, now) {
  // paintballs fly, then burst on whatever they reach first
  for (const s of shots) {
    s.life += dt; s.v.y -= 9.8 * dt * 0.35; const step = s.v.clone().multiplyScalar(dt), len = step.length();
    const targets = room.statics.concat(I.list.filter(i => !i.dead).map(i => i.mesh));
    ray.set(s.m.position, step.clone().normalize()); ray.far = len + 0.02; const h = ray.intersectObjects(targets, true).find(x => x.face && !x.object.userData.ol && !x.object.userData.hl);
    if (h) {
      s.dead = true; const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
      let it = null; for (let o = h.object; o && !it; o = o.parent) it = I.list.find(i => i.mesh === o) || null;
      if (it) { damageDecal(it, { point: h.point, normal: n }, 'paint', Math.min(0.4, 0.14 + it.def.size * 0.55), s.color);
        if (!it.fixed) { it.body.wakeUp(); it.born = 0; it.body.velocity.x += step.x / len * 1.6 / Math.max(1, it.def.mass); it.body.velocity.z += step.z / len * 1.6 / Math.max(1, it.def.mass); }
        if ((it.def.kind === 'glass' && it.def.size < 0.25) || (it.def.kind === 'ceramic' && it.def.size < 0.16)) I.shatter(it, step.clone().normalize(), 2, true, h.point);
        addScore(1, h.point, 'small'); emit('hit'); }
      else addMark(h.point, n, 'paint', rand(0.45, 0.8), s.color);
      A.at(h.point, () => A.SFX.splat(0.9)); puff(h.point, s.color, 2, 0.12, 0.1, 0.45);
    } else s.m.position.add(step);
    if (s.life > 1.5) s.dead = true;
  }
  shots = shots.filter(s => { if (s.dead) scene.remove(s.m); return !s.dead; });
  for (const b of balls) { b.mesh.position.copy(b.body.interpolatedPosition); b.mesh.quaternion.copy(b.body.interpolatedQuaternion); }
  const on = state === 'play' && !paused && mouseHeld && !held;
  // extinguisher: a cone of foam that shoves things and coats surfaces
  if (W.tool === 'blow') { // leaf blower: a strong cone of air, no foam
    if (!on) toolStop();
    else { const { o, f } = toolOrigin(); foamT += dt; if (foamT > 0.05) { foamT = 0; puff(o.clone().addScaledVector(f, 0.6), 0xc8c0b0, 1, 0.14, 0, 0.25, 0.5, f.clone().multiplyScalar(9)); I.stir(o.x + f.x * 1.6, o.z + f.z * 1.6, 1.8, 1.2, 2); I.wake(o.x + f.x * 2, o.z + f.z * 2, 1, 4); }
      for (const it of I.list) { if (it.dead || it.fixed || it.held) continue; const q = it.body.position, v = new THREE.Vector3(q.x - o.x, q.y - o.y, q.z - o.z), dist = v.length(); if (dist > 6 || v.normalize().dot(f) < 0.88) continue;
        it.body.wakeUp(); it.born = 0; const k = 30 * dt * (1 - dist / 6.5) / Math.max(0.5, it.def.mass); it.body.velocity.x += f.x * k; it.body.velocity.y += 0.3 * k; it.body.velocity.z += f.z * k; }
      for (const c of I.chunks) { const q = c.body.position, v = new THREE.Vector3(q.x - o.x, q.y - o.y, q.z - o.z), dist = v.length(); if (dist > 6 || v.normalize().dot(f) < 0.85) continue; c.body.wakeUp(); c.body.velocity.x += f.x * 26 * dt; c.body.velocity.y += 4 * dt; c.body.velocity.z += f.z * 26 * dt; }
      fanFire(o, f, dt);
      for (const p of puffs) { const v = p.m.position.clone().sub(o); if (v.length() < 6 && v.normalize().dot(f) > 0.8) p.v.addScaledVector(f, 12 * dt); } } }
  updateGrav(dt); updateWreck(dt);
  if (W.tool === 'foam') {
    if (!on) toolStop();
    else {
      const { o, f } = toolOrigin(); foamT += dt; douse(o, f, 4.5);
      puff(o.clone().addScaledVector(f, 0.15), 0xffffff, 2, 0.22, 0, 0.75, 0.8, f.clone().multiplyScalar(7));
      if (foamT > 0.07) { foamT = 0; const d = f.clone().add({ x: rand(-0.14, 0.14), y: rand(-0.14, 0.1), z: rand(-0.14, 0.14) }).normalize(), h = surfaceHit(o, d, 4.5); if (h) addMark(h.point, h.normal, 'foam', rand(0.3, 0.55), 0xffffff); }
      for (const it of I.list) { if (it.dead || it.fixed || it.held) continue; const q = it.body.position, v = new THREE.Vector3(q.x - o.x, q.y - o.y, q.z - o.z), dist = v.length(); if (dist > 4 || v.normalize().dot(f) < 0.86) continue;
        it.body.wakeUp(); it.born = 0; const k = 14 * dt * (1 - dist / 4.5) / Math.sqrt(Math.max(0.3, it.def.mass)); it.body.velocity.x += f.x * k; it.body.velocity.y += 0.15 * k; it.body.velocity.z += f.z * k; }
      for (const c of I.chunks) { const q = c.body.position, v = new THREE.Vector3(q.x - o.x, q.y - o.y, q.z - o.z), dist = v.length(); if (dist > 4 || v.normalize().dot(f) < 0.86) continue; c.body.wakeUp(); c.body.velocity.x += f.x * 10 * dt; c.body.velocity.z += f.z * 10 * dt; }
    }
  }
  // broom: side-to-side strokes push shards along the floor; anything that reaches the bin is gone
  if (W.tool === 'broom') {
    if (on) { broomPhase += dt * 6; sweepT += dt; }
    if (on && sweepT > 0.26) {
      sweepT = 0; const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)), side = new THREE.Vector3(fwd.z, 0, -fwd.x), cx = player.x + fwd.x * 1.0, cz = player.z + fwd.z * 1.0; let moved = 0;
      const push = (body, light) => { const q = body.position, dx = q.x - cx, dz = q.z - cz; if (q.y > 0.6 || dx * dx + dz * dz > 1.7) return; body.wakeUp(); const s = Math.sin(broomPhase) * 0.3, k = light ? rand(2.6, 3.6) : rand(0.5, 0.9);
        let d = fwd; if (bin) { const tb = new THREE.Vector3(bin.x - q.x, 0, bin.z - q.z), L = tb.length(); if (L < 6 && tb.normalize().dot(fwd) > 0) d = fwd.clone().multiplyScalar(0.25).addScaledVector(tb, 0.75).normalize(); } // sweeping toward the bin guides the pile into it
        body.velocity.set(d.x * k + side.x * s, 0.15, d.z * k + side.z * s); moved++; };
      I.wake(cx, cz, 1.25, 24); const fl = I.sweepBits(cx, cz, 0.85); swept += fl; moved += fl; I.stir(cx, cz, 1.4, 0.25, 0.5); // feathers and paper go straight into the dustpan
      for (const c of I.chunks) push(c.body, true);
      for (const it of I.list) if (!it.dead && !it.fixed && !it.held && it.def.size < 0.35) push(it.body, false);
      A.SFX.sweep(0.9, Math.min(1, moved / 8));
    }
    if (bin) {
      for (const c of [...I.chunks]) { const q = c.body.position; const db = Math.hypot(q.x - bin.x, q.z - bin.z);
        if (W.tool === 'broom' && db < 1.1 && db > 0.45 && q.y < 0.5) { c.body.wakeUp(); c.body.velocity.x = (bin.x - q.x) / db * 1.3; c.body.velocity.z = (bin.z - q.z) / db * 1.3; } // the bin's lip catches what lands near it
        if (q.y < 0.7 && db < 0.55) { world.removeBody(c.body); scene.remove(c.mesh); I.chunks.splice(I.chunks.indexOf(c), 1); swept++; if (swept % 3 === 0) A.at({ x: bin.x, y: 0.3, z: bin.z }, () => A.SFX.land(c.kind || 'glass', 0.25)); } }
      if (opts.gm === 'clean') { if (!spotless && swept > 0 && I.messy() === 0) { spotless = true; banner('Spotless!'); A.SFX.unlock(); addStat('spotless'); } }
    }
  }
}
function poseTool(dt) {
  const type = weaponMesh.userData.pose, tall = camera.aspect < 1, w = trail(dt), on = mouseHeld && !held && state === 'play', floor = type === 'broom', u = poundArm(), k = floor ? 0.25 : 1; // the broom's head stays on the floor
  const buzz = on && (W.tool === 'blow' || W.tool === 'foam') ? 0.0035 : 0, back = recoil * (W.tool === 'cannon' ? 2.4 : 1), br = breathe(); // a motor shakes the hands, a cannon throws them back
  pivot.scale.setScalar(tall ? 0.75 : 1);
  if (floor) pivot.position.set(0.04, on ? -0.04 : 0, 0); else if (type === 'gun') pivot.position.set(tall ? 0.16 : 0.3, -0.3, -0.5 + back * 0.06); else pivot.position.set(type === 'ball' ? 0.3 : tall ? 0.2 : 0.4, -0.36, -0.6 + back * 0.04);
  if (type === 'ball') { const s = weaponMesh.visible ? 0 : 1; pivot.position.z -= 0.2 * s; } // the arm follows the ball out
  pivot.rotation.set((sway.y + br + back * 0.22 + u * 0.5) * k + rand(-1, 1) * buzz, sway.x * 0.5 * k + (floor ? Math.sin(broomPhase) * (on ? 0.35 : 0.04) : 0), (sway.x * 0.8 + w * 0.8) * k);
  pivot.position.x += sway.x * 0.12 + w + rand(-1, 1) * buzz; pivot.position.y += (Math.abs(w) * 0.8 + br + u * 0.2) * k - bod.dip * 0.35 * k - low * 0.75 + rand(-1, 1) * buzz;
}
function spawnBin() {
  if (bin) return; const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)), bx = room.bounds;
  const x = Math.max(bx[0] + 0.6, Math.min(bx[1] - 0.6, player.x + 1.4)), z = Math.max(bx[2] + 0.6, Math.min(bx[3] - 0.6, player.z + fwd.z * 1.2));
  const g = new THREE.Group(), mat = S.mat('plastic', 0x2a4a3a); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.6, 24, 1, true), mat); c.material = mat.clone(); c.material.side = THREE.DoubleSide; c.position.y = 0.3;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), S.mat('plastic', 0x1a2a22)); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.02; g.add(c, floor); g.position.set(x, 0, z); scene.add(g); S.outline(c, 1.03);
  bin = { x, z, mesh: g };
}
function cleanUp() {
  tour = finale = null; bail = false; cleanPrev = { gm: opts.gm, weapon: opts.weapon }; opts.gm = 'clean'; equip('broom'); swept = 0; spotless = false;
  state = 'play'; paused = false; timeLeft = Infinity; mission = null;
  $('end').classList.add('hidden'); $('hud').classList.remove('hidden'); if (isTouch) $('touch').classList.remove('hidden');
  spawnBin(); A.setMusicStyle('calm'); A.setMusic(opts.music, true); A.startAmbience(room.amb); banner('Sweep it into the bin'); toast('Hold click to sweep');
  if (!isTouch && !vr.on) lockMouse();
}

// ---------- katana slash, wrecking ball, gravity gun, ground pound
function slashFx() { // a bright arc across the view, gone in a blink
  const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 32, 1, -0.4, 2.2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
  m.position.set(0, -0.1, -0.6); m.rotation.z = rand(-0.8, 0.8); camera.add(m); fx.push({ mesh: m, life: 0, max: 0.18, grow: 0.25, op: 0.7, cam: true });
}
let wrecks = [], wreckT = 0;
function killWreck(w) { world.removeConstraint(w.con); world.removeBody(w.body); world.removeBody(w.anchor); scene.remove(w.mesh, w.chain); }
function wreckingBall() {
  const now = performance.now(); if (now < wreckT) return; wreckT = now + 2200;
  const cam = aimO(), f = aimF();
  let target = cam.clone().addScaledVector(f, 5); const h = surfaceHit(cam, f, 14); if (h) target = h.point.clone().addScaledVector(h.normal, 0.5);
  const R = room.open ? 0.9 : 0.45, back = new THREE.Vector3(-f.x, 0, -f.z).normalize();
  target.y = Math.max(R + 0.05, Math.min(target.y, 2));
  const up = surfaceHit(target, new THREE.Vector3(0, 1, 0), 12), L = up ? Math.max(1.6, up.point.y - 0.15 - target.y) : (room.open ? 9 : 5.5); // hang it from the ceiling indoors
  const anchorP = target.clone().add({ x: 0, y: L, z: 0 }), a = up ? 1.2 : 1.25, start = anchorP.clone().addScaledVector(back, Math.sin(a) * L).add({ x: 0, y: -Math.cos(a) * L, z: 0 });
  const anchor = new CANNON.Body({ mass: 0, position: new CANNON.Vec3(anchorP.x, anchorP.y, anchorP.z) }); world.addBody(anchor);
  const body = new CANNON.Body({ mass: room.open ? 1500 : 300, shape: new CANNON.Sphere(R), position: new CANNON.Vec3(start.x, start.y, start.z), linearDamping: 0.02 }); world.addBody(body);
  const con = new CANNON.DistanceConstraint(body, anchor, L); world.addConstraint(con);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 24, 18), S.mat('metal', 0x2a2a30)); mesh.castShadow = true; scene.add(mesh); S.outline(mesh, 1.03);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), S.mat('metal', 0x5a5a60)); scene.add(chain);
  const w = { body, anchor, con, mesh, chain, until: now + 7000, lastHit: 0, anchorP };
  body.addEventListener('collide', e => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v < 2.5) return; const t = performance.now();
    const f2 = room.furniture.find(q => !q.dead && q.parts.some(m => m.userData.body === e.body)); if (f2) { f2.hp -= v * 0.9; if (f2.hp <= 0) collapse(f2, new THREE.Vector3(body.velocity.x, 0, body.velocity.z).normalize()); }
    const hitIt = I.list.find(i => i.body === e.body && !i.dead && i.def.hp !== Infinity); if (hitIt) { const d = new THREE.Vector3(body.velocity.x, body.velocity.y, body.velocity.z).normalize(); setTimeout(() => !hitIt.dead && I.shatter(hitIt, d, 4, false), 0); }
    if (t - w.lastHit < 250) return; w.lastHit = t; const p = body.position;
    A.at(p, () => { A.SFX.stone(Math.min(1.2, v / 6), 0.7); A.SFX.body(1); A.SFX.metal(0.5, 0.5); }); shake = Math.max(shake, Math.min(0.5, v / 18)); puff(p, 0xb0a898, 4, 0.6, 0.3, 0.5);
    if (!e.body.mass && !f2 && Math.abs(e.contact.ni.y) < 0.5) { const n = new THREE.Vector3(e.contact.ni.x, e.contact.ni.y, e.contact.ni.z); if (e.contact.bi === body) n.negate(); addMark(new THREE.Vector3(p.x, p.y, p.z).addScaledVector(n, -R), n, 'hole', 1.3 * R); } });
  wrecks.push(w); A.SFX.whoosh(true); toast('Here comes the wrecking ball'); emit('wreck');
}
function updateWreck(dt) {
  const now = performance.now();
  wrecks = wrecks.filter(w => { if (now > w.until) { killWreck(w); return false; }
    const p = w.body.position; w.mesh.position.set(p.x, p.y, p.z); const a = w.anchorP, mid = new THREE.Vector3((a.x + p.x) / 2, (a.y + p.y) / 2, (a.z + p.z) / 2), len = a.distanceTo(new THREE.Vector3(p.x, p.y, p.z));
    w.chain.position.copy(mid); w.chain.scale.set(1, len, 1); w.chain.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(a.x - p.x, a.y - p.y, a.z - p.z).normalize()); return true; });
}
let grav = null, gravBeam = null, gravSnd = null;
function gravTarget() {
  const cam = aimO(), f = aimF(); ray.set(cam, f); ray.far = 15;
  const its = I.list.filter(i => !i.dead && !i.fixed && !i.held), objs = its.map(i => i.mesh).concat(cars.filter(c => !c.dead && c !== driving).map(c => c.g));
  const h = ray.intersectObjects(objs, true).find(x => !x.object.userData.ol && !x.object.userData.hl); if (!h) return null;
  for (let o = h.object; o; o = o.parent) { const it = its.find(i => i.mesh === o); if (it) return { body: it.body, it, mass: it.def.mass, size: it.def.size }; const c = cars.find(c => c.g === o); if (c) { if (c.ai) freeTraffic(c); return { body: c.body, car: c, mass: c.type.mass, size: 4.5 }; } }
  return null;
}
function gravClick() {
  if (grav) { // fling it
    const f = aimF(), b = grav.body, sp = grav.car ? 16 : Math.min(30, 34 / Math.sqrt(Math.max(1, grav.mass / 2)));
    b.velocity.set(f.x * sp, f.y * sp + 2, f.z * sp); b.angularVelocity.set(rand(-4, 4), rand(-4, 4), rand(-4, 4));
    if (grav.it) { const it = grav.it; it.thrown = true; it.born = 0; setTimeout(() => { it.thrown = false; }, 4000); } // thrown things break on landing
    A.SFX.zap(0.7); A.SFX.whoosh(true); shake = Math.max(shake, 0.12); emit('throw'); gravDrop(true); return;
  }
  const t = gravTarget(); if (!t) { A.SFX.static(0.6); return; }
  grav = t; t.body.wakeUp(); A.SFX.zap(0.5); gravSnd = A.loopAt('engine', null, 0.12, 3.2);
  gravBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 1, 8), new THREE.MeshBasicMaterial({ color: 0x6ad8ff, transparent: true, opacity: 0.75, depthWrite: false })); scene.add(gravBeam);
}
function gravDrop(quiet) { if (!grav && !gravBeam) return; grav = null; gravBeam && scene.remove(gravBeam); gravBeam = null; gravSnd?.stop(); gravSnd = null; }
function updateGrav(dt) {
  if (!grav) return; if (W.tool !== 'grav' || (grav.it && grav.it.dead) || (grav.car && grav.car.dead)) { gravDrop(true); return; }
  const cam = aimO(), f = aimF(), want = cam.clone().addScaledVector(f, 2.4 + grav.size * 0.9), b = grav.body; want.y = Math.max(want.y, 0.9 + grav.size * 0.5);
  b.wakeUp(); b.velocity.set((want.x - b.position.x) * 9, (want.y - b.position.y) * 9, (want.z - b.position.z) * 9); b.angularVelocity.scale(0.9, b.angularVelocity);
  const { o } = toolOrigin(), to = new THREE.Vector3(b.position.x, b.position.y, b.position.z), len = o.distanceTo(to);
  gravBeam.position.copy(o).lerp(to, 0.5); gravBeam.scale.set(1, len, 1); gravBeam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(o).normalize()); gravBeam.material.opacity = 0.5 + Math.random() * 0.4;
}
let pound = null, poundT = 0;
const poundY = () => { if (!pound) return 0; const t = (performance.now() - pound.t0) / 1000; return t < 0.28 ? Math.sin(t / 0.28 * Math.PI / 2) * 0.55 : Math.max(0, 0.55 * (1 - (t - 0.28) / 0.1)); };
function groundPound() { // jump and slam: a shockwave through everything around you
  const now = performance.now(); if (state !== 'play' || paused || driving || now < poundT) return; poundT = now + 1500; pound = { t0: now }; A.SFX.whoosh(true);
  setTimeout(() => {
    pound = null; if (state !== 'play') return; const P = new THREE.Vector3(player.x, 0.05, player.z), R = 4.5;
    A.at(P, () => { A.SFX.stone(1.3, 0.6); A.SFX.body(1.4); A.SFX.land('stone', 1); }); shake = Math.max(shake, 0.55); kick = Math.min(0.12, kick + 0.06); freeze(70); vibrate(140);
    addMark(P.clone().add({ x: 0, y: 0.03, z: 0 }), new THREE.Vector3(0, 1, 0), 'crack', 2.2); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; puff(P.clone().add({ x: Math.cos(a) * 0.8, y: 0.1, z: Math.sin(a) * 0.8 }), 0xb0a898, 1, 0.6, 0.2, 0.5, 1.2, new THREE.Vector3(Math.cos(a) * 4, 0.6, Math.sin(a) * 4)); }
    for (const it of I.list) { if (it.dead || it.held) continue; const q = it.body.position, d = Math.hypot(q.x - P.x, q.z - P.z); if (d > R) continue; const k = 1 - d / R;
      if (!it.fixed) { it.body.wakeUp(); it.born = 0; it.body.velocity.set(it.body.velocity.x + (q.x - P.x) / (d || 1) * 4 * k, it.body.velocity.y + 6 * k, it.body.velocity.z + (q.z - P.z) / (d || 1) * 4 * k); }
      if (it.def.hp !== Infinity && d < 2.6 && (it.def.size < 0.4 || it.key === 'mini' || it.key === 'minitree')) setTimeout(() => !it.dead && I.shatter(it, new THREE.Vector3(q.x - P.x, 0.6, q.z - P.z).normalize(), 3, false), 40 + d * 60); }
    I.wake(P.x, P.z, R * 0.7, 40); I.stir(P.x, P.z, R, 2.4, 2);
    for (const c of I.chunks) { const q = c.body.position, d = Math.hypot(q.x - P.x, q.z - P.z); if (d < R) { c.body.wakeUp(); c.body.velocity.y += 5 * (1 - d / R); } }
    for (const f of room.furniture) { if (f.dead) continue; const c = f.parts[0].position, d = Math.hypot(c.x - P.x, c.z - P.z); if (d < 2.6) { f.hp -= 4; if (f.hp <= 0) collapse(f, new THREE.Vector3(c.x - P.x, 0, c.z - P.z).normalize()); } }
    if (state === 'play') { addScore(10, P, 'small'); emit('pound'); addStat('pounds'); if (floorY === 0) poundFloor(P); }
  }, 380);
}

// ---------- Build & smash: set-ups placed where you look
const PRESETS = ['Draw dominoes', 'Crate tower', 'Glass pyramid', 'Old TV wall', 'Bottle pins', 'Plate towers', 'Gas can row'];
function placePreset(i) {
  if (state !== 'play' || paused) return; if (i === 0) return toggleDraw();
  if (I.list.filter(x => !x.dead).length > 170) { toast('That is a lot of stuff. Smash some first'); return; }
  const o = camera.getWorldPosition(new THREE.Vector3()), f = camera.getWorldDirection(new THREE.Vector3());
  let h = surfaceHit(o, f, 7); if (!h || h.normal.y < 0.7) h = surfaceHit(o.clone().add(new THREE.Vector3(f.x, 0, f.z).normalize().multiplyScalar(2.2)), new THREE.Vector3(0, -1, 0), 4);
  if (!h) return;
  const yaw = player.yaw, fw = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), rt = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), base = h.point, y0 = base.y;
  const at = (a, b) => ({ x: base.x + fw.x * a + rt.x * b, z: base.z + fw.z * a + rt.z * b });
  const put = (key, a, b, y, o2) => { const q = at(a, b), it = I.add(key, q.x, y, q.z, yaw, o2 || {}); it.body.sleep(); it.born = performance.now(); return it; };
  const stack = (key, a, b, n) => { let y = y0; for (let k = 0; k < n; k++) { const it = put(key, a, b, y); y = it.body.position.y + (it.body.position.y - y) - 0.01; } };
  if (i === 0) for (let k = 0; k < 16; k++) put('domino', 0.3 * k, Math.sin(k * 0.35) * 0.3, y0);
  if (i === 1) for (const b of [-0.5, 0, 0.5]) stack('crate', 0, b, 4);
  if (i === 2) { let y = y0; [4, 3, 2, 1].forEach((n, row) => { let top = y; for (let k = 0; k < n; k++) { const it = put('cup', 0, (k - (n - 1) / 2) * 0.135, y, { color: 0xdff3ff }); top = it.body.position.y + (it.body.position.y - y) - 0.012; } y = top; }); }
  if (i === 3) for (const b of [-0.55, 0.55]) stack('crt', 0, b, 2);
  if (i === 4) { let k = 0; for (let row = 0; row < 4; row++) for (let c = 0; c <= row; c++) { put('bottle', row * 0.2, (c - row / 2) * 0.2, y0); k++; } }
  if (i === 5) for (const b of [-0.4, 0, 0.4]) stack('platestack', 0, b, 3);
  if (i === 6) for (let k = 0; k < 5; k++) put('gascan', k * 0.7, 0, y0);
  applyWords(); A.SFX.grab(); popup(PRESETS[i], { x: base.x, y: base.y + 0.6, z: base.z }, 'small'); addStat('builds');
}

// ---------- open world: drivable cars, first/third person, mini-map
let cars = [], driving = null, view = save.view || 'fp', tpCam = null, avatar = null, mapBg = null, mapT = 0, engine = null, skidT = 0, chase = null, flow = null; // flow: the traffic's brain, traffic.js
const SEDAN = { mass: 900, force: 3300, steer: 0.55, slip: 2.6, half: [0.9, 0.42, 2.1], hy: 0.62, cabin: [0.82, 0.24, 0.9, 1.22, -0.22], r: 0.34, conn: 0.62, pitch: 0.75, ext: [1.0, 2.25],
  wheels: [[0.85, 1.35], [-0.85, 1.35], [0.85, -1.35], [-0.85, -1.35]] };
const CAR_TYPES = {
  sedan: { ...SEDAN, name: 'Sedan' },
  taxi: { ...SEDAN, name: 'Taxi', pitch: 0.8 },
  van: { name: 'Van', mass: 1500, force: 3500, steer: 0.45, slip: 2.1, half: [0.97, 0.9, 2.35], hy: 1.25, cabin: null, r: 0.37, conn: 0.66, pitch: 0.58, ext: [1.07, 2.45],
    wheels: [[0.88, 1.6], [-0.88, 1.6], [0.88, -1.6], [-0.88, -1.6]] },
  sports: { name: 'Sports car', mass: 820, force: 5600, steer: 0.62, slip: 3.4, half: [0.97, 0.3, 2.15], hy: 0.55, cabin: [0.72, 0.19, 0.85, 0.98, -0.25], r: 0.33, conn: 0.58, pitch: 0.98, ext: [1.07, 2.3],
    wheels: [[0.88, 1.38], [-0.88, 1.38], [0.88, -1.38], [-0.88, -1.38]] },
  truck: { name: 'Lorry', hp: 180, mass: 2600, force: 5200, steer: 0.42, slip: 2.0, half: [1.08, 1.2, 3.2], hy: 1.6, cabin: null, r: 0.44, conn: 0.72, pitch: 0.5, ext: [1.14, 3.3], eye: [2.05, 2.5],
    wheels: [[0.95, 2.2], [-0.95, 2.2], [0.95, -2.0], [-0.95, -2.0]] },
  bus: { name: 'Bus', hp: 240, mass: 4200, force: 7600, steer: 0.4, slip: 1.9, half: [1.2, 1.25, 4.5], hy: 1.65, cabin: null, r: 0.46, conn: 0.72, pitch: 0.45, ext: [1.26, 4.6], eye: [2.0, 3.6],
    wheels: [[1.05, 2.9], [-1.05, 2.9], [1.05, -2.6], [-1.05, -2.6]] },
};
const pickType = () => { const r = Math.random(); return r < 0.4 ? 'sedan' : r < 0.55 ? 'taxi' : r < 0.77 ? 'van' : 'sports'; };
const typeColor = t => t === 'taxi' ? 0xf2c21a : pick(t === 'bus' ? [0xb8202a, 0x1f6a4a, 0x2458a8] : t === 'truck' ? [0x2a5ab3, 0xb8402a, 0x3a6a4a, 0xd8d8dc] : t === 'sports' ? [0xd01820, 0x1a5ad8, 0xf0f0f0, 0x101014, 0xf07a10, 0x2ab04a] : t === 'van' ? [0xe8e8ec, 0x8a8f96, 0x2a5ab3, 0x5a3a24, 0x2a6a4a] : [0xb3202a, 0x2a5ab3, 0x2a8a4a, 0xd9a22a, 0x8a8f96, 0x1a1a1e, 0xe8e8ec, 0x6a2a8a]);
function carBody(type, x, z, ry, kin) { // the chassis (and cabin) as boxes; parked cars also rest on four wheel balls
  const T = CAR_TYPES[type], b = new CANNON.Body(kin ? { mass: 0, type: CANNON.Body.KINEMATIC, position: new CANNON.Vec3(x, 0, z) } : { mass: T.mass, position: new CANNON.Vec3(x, 0.02, z), allowSleep: true, sleepSpeedLimit: 0.3, sleepTimeLimit: 0.6 });
  b.carType = T; b.addShape(new CANNON.Box(new CANNON.Vec3(...T.half)), new CANNON.Vec3(0, T.hy, 0));
  if (T.cabin) b.addShape(new CANNON.Box(new CANNON.Vec3(T.cabin[0], T.cabin[1], T.cabin[2])), new CANNON.Vec3(0, T.cabin[3], T.cabin[4]));
  if (!kin) { wheelShapes(b, true); b.angularDamping = 0.5; b.linearDamping = 0.08; }
  b.quaternion.setFromEuler(0, ry, 0); world.addBody(b); return b;
}
function carMesh(color, type = 'sedan') {
  const M = S.mat, g = new THREE.Group(), glass = [], lights = [];
  const merged = parts => { // one mesh per material: a car is a handful of draw calls instead of thirty
    const by = new Map(); parts.updateMatrixWorld(true);
    parts.traverse(m => { if (!m.isMesh) return; const k = m.material.uuid; if (!by.has(k)) by.set(k, { mat: m.material, geos: [] }); const ge = m.geometry.clone().applyMatrix4(m.matrixWorld); for (const a of Object.keys(ge.attributes)) if (!['position', 'normal', 'uv'].includes(a)) ge.deleteAttribute(a); by.get(k).geos.push(ge.index ? ge : ge); });
    return [...by.values()].map(({ mat, geos }) => new THREE.Mesh(mergeGeometries(geos.map(x => x.index ? x.toNonIndexed() : x), false), mat));
  };
  const pane = (w, h, x, y, z, ry, rx) => { const p = DEFS.carglass.make(M, 0x9fb7c4, { w, h }).mesh; p.position.set(x, y, z); p.rotation.set(rx, ry, 0); g.add(p); glass.push(p); };
  const B = new THREE.Group(), paint = M('paint', color), dark = M('plastic', 0x15151a), fine = S.realistic && S.quality !== 'low', box = (w, h, d, mat, x, y, z, rx = 0) => { const m = new THREE.Mesh(fine ? softBox(w, h, d, 0.05) : new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.x = rx; B.add(m); return m; };
  const wheel = (r, wd, x, z) => { if (fine) { // a tyre with round shoulders, a rim and five spokes
      const T = new THREE.Group(), at = (geo, mat, px = 0, py = 0, rz = 0) => { const q = new THREE.Mesh(geo, mat); q.position.set(px, py, 0); q.rotation.z = rz; T.add(q); return q; }, a = wd / 2, alloy = M('metal', 0xb8bcc4);
      at(new THREE.LatheGeometry([[0.62, -a * 0.8], [0.9, -a], [0.97, -a * 0.86], [1, -a * 0.6], [1, a * 0.6], [0.97, a * 0.86], [0.9, a], [0.62, a * 0.8]].map(([q, y]) => new THREE.Vector2(q * r, y)), 20), dark, 0, 0, Math.PI / 2); at(new THREE.CylinderGeometry(r * 0.62, r * 0.62, wd * 0.5, 16), dark, 0, 0, Math.PI / 2);
      for (const s of [-1, 1]) { at(new THREE.TorusGeometry(r * 0.6, r * 0.045, 5, 20), alloy, s * a * 0.82).rotation.set(0, Math.PI / 2, 0); at(new THREE.CylinderGeometry(r * 0.15, r * 0.15, 0.03, 10), alloy, s * a * 0.8, 0, Math.PI / 2); for (let k = 0; k < 5; k++) { const t = k / 5 * 6.283, q = at(new THREE.BoxGeometry(0.025, r * 0.52, r * 0.17), alloy, s * a * 0.72); q.rotation.set(t, 0, 0); q.position.y = Math.cos(t) * r * 0.33; q.position.z = Math.sin(t) * r * 0.33; } }
      T.position.set(x, r, z); B.add(T); return; }
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, wd, 20), dark); m.position.set(x, r, z); m.rotation.z = Math.PI / 2; B.add(m); const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, wd + 0.02, 14), M('metal', 0xb8bcc4)); hub.position.copy(m.position); hub.rotation.z = Math.PI / 2; B.add(hub); };
  const gap = (w, h, d, x, y, z) => { if (fine) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M('plastic', 0x08080a)); m.position.set(x, y, z); B.add(m); } }; // the thin dark line between two panels
  let lightAt;
  if (type === 'van') { // tall box van: big windscreen, sliding-door side, flat back
    box(1.94, 1.8, 4.7, paint, 0, 1.25, 0); box(1.98, 0.24, 0.16, dark, 0, 0.45, 2.38); box(1.98, 0.24, 0.16, dark, 0, 0.45, -2.38); box(1.4, 0.3, 0.04, dark, 0, 0.8, 2.36); box(0.02, 0.06, 1.3, dark, 0.98, 1.2, -0.6); box(0.02, 0.06, 1.3, dark, -0.98, 1.2, -0.6);
    for (const s of [-1, 1]) { for (const z of [0.98, 2.1, 0.16, -1.42]) gap(0.008, 1.62, 0.012, s * 0.971, 1.22, z); gap(0.008, 0.012, 1.58, s * 0.971, 2.03, -0.63); gap(0.008, 0.014, 4.5, s * 0.972, 0.98, 0); gap(0.05, 0.05, 0.16, s * 0.985, 1.2, 1.2); if (fine) box(0.12, 0.26, 0.1, dark, s * 1.05, 1.62, 2.12); } gap(0.012, 1.6, 0.008, 0, 1.25, -2.352);
    for (const [x, z] of CAR_TYPES.van.wheels) wheel(0.37, 0.26, x, z);
    pane(1.72, 0.72, 0, 1.72, 2.37, 0, -0.12); pane(1.5, 0.5, 0, 1.75, -2.37, 0, 0);
    for (const s of [-1, 1]) { pane(0.9, 0.6, s * 0.98, 1.72, 1.55, Math.PI / 2, 0); pane(1.4, 0.45, s * 0.98, 1.78, -0.6, Math.PI / 2, 0); }
    lightAt = { fy: 0.85, fz: 2.37, fx: 0.72, ry: 1.2, rz: -2.37 };
  } else if (type === 'truck') { // a cab in front of a tall box
    const T = CAR_TYPES.truck; box(2.04, 0.3, 6.3, dark, 0, 0.62, 0); box(2.1, 1.5, 1.7, paint, 0, 1.5, 2.3); box(2.24, 2.3, 4.3, M('paint', 0xe4e4e0), 0, 1.98, -1.0); box(2.27, 0.34, 4.32, paint, 0, 1.35, -1.0);
    box(2.1, 0.26, 0.16, dark, 0, 0.6, 3.18); box(1.5, 0.34, 0.04, dark, 0, 1.12, 3.16); box(2.1, 0.12, 0.1, M('metal', 0x9a9ea4), 0, 0.6, -3.2); for (const x of [-0.55, 0, 0.55]) box(0.03, 2.0, 0.03, dark, x, 1.95, -3.16);
    for (const s of [-1, 1]) { for (const z of [1.62, 2.98]) gap(0.008, 1.3, 0.012, s * 1.051, 1.48, z); gap(0.05, 0.05, 0.16, s * 1.06, 1.4, 1.84); for (const z of [-2.4, -1.7, -1, -0.3, 0.4]) gap(0.008, 2.2, 0.02, s * 1.121, 1.98, z); }
    for (const [x, z] of T.wheels) wheel(T.r, 0.3, x, z);
    pane(1.86, 0.74, 0, 1.86, 3.17, 0, 0); for (const s of [-1, 1]) { pane(1.1, 0.62, s * 1.06, 1.9, 2.4, Math.PI / 2, 0); box(0.05, 0.3, 0.18, dark, s * 1.2, 1.9, 3.1); }
    lightAt = { fy: 0.9, fz: 3.17, fx: 0.82, ry: 0.78, rz: -3.19 };
  } else if (type === 'bus') { // a city bus: a dark band of windows, two doors and a route number
    const T = CAR_TYPES.bus, side = canvasTex(1024, 128, (c2, w, h) => { const gr = c2.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#26303a'); gr.addColorStop(1, '#12161c'); c2.fillStyle = gr; c2.fillRect(0, 0, w, h); for (let i = 0; i < 11; i++) { const x = 40 + i * 90; c2.fillStyle = i % 4 === 1 ? '#5a3a34' : '#2a4a6a'; c2.fillRect(x, 74, 44, 54); if (Math.random() < 0.5) { c2.fillStyle = pick(['#0d0f12', '#3a2a22', '#4a4038']); c2.beginPath(); c2.arc(x + 22, 56, 15, 0, 7); c2.fill(); c2.fillRect(x, 70, 44, 40); } } });
    box(2.4, 2.5, 9, paint, 0, 1.7, 0); box(2.42, 0.26, 9.02, M('paint', 0xf0ece0), 0, 1.22, 0); box(2.0, 0.2, 5, M('paint', 0xe8e8e8), 0, 3.02, -0.6); box(2.42, 0.24, 0.12, dark, 0, 0.56, 4.5); box(2.42, 0.24, 0.12, dark, 0, 0.56, -4.5);
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 1), M('photo', 0xffffff, { map: side })); m.position.set(s * 1.212, 2.12, 0); m.rotation.y = s * Math.PI / 2; g.add(m); for (let i = 0; i < 4; i++) pane(2.0, 0.94, s * 1.222, 2.12, -3.2 + i * 2.13, Math.PI / 2, 0); }
    for (const z of [3.3, -0.4]) box(0.02, 1.95, 1.1, dark, -1.21, 1.5, z); // doors on the kerb side
    for (const [x, z] of T.wheels) wheel(T.r, 0.32, x, z);
    box(2.16, 1.2, 0.02, dark, 0, 1.95, 4.5); pane(2.1, 1.14, 0, 1.95, 4.52, 0, 0); box(1.8, 0.7, 0.02, dark, 0, 2.2, -4.5); pane(1.76, 0.66, 0, 2.2, -4.52, 0, 0); for (const s of [-1, 1]) box(0.06, 0.36, 0.2, dark, s * 1.32, 2.2, 4.4);
    const no = pick(['7 HARBOUR', '12 PARK', '24 CENTRE', '31 MARKET', '5 STATION']), t = canvasTex(256, 48, (c2, w, h) => { c2.fillStyle = '#0a0a0a'; c2.fillRect(0, 0, w, h); c2.fillStyle = '#ffb020'; c2.font = '900 34px Rubik, Arial'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText(no, w / 2, h / 2 + 2); });
    const d = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.3), S.lit(new THREE.MeshBasicMaterial({ map: t }))); d.position.set(0, 2.72, 4.515); g.add(d);
    lightAt = { fy: 0.85, fz: 4.51, fx: 0.92, ry: 0.95, rz: -4.51 };
  } else if (type === 'sports') { // low wedge with a small raked cabin and a rear wing
    box(1.94, 0.46, 4.3, paint, 0, 0.53, 0); box(1.8, 0.16, 1.2, paint, 0, 0.82, 1.4, -0.12); box(1.46, 0.34, 1.7, paint, 0, 0.96, -0.3); box(1.6, 0.05, 0.32, dark, 0, 1.02, -2.0); for (const s of [-1, 1]) box(0.05, 0.22, 0.12, dark, s * 0.6, 0.88, -2.0);
    box(1.96, 0.12, 0.14, dark, 0, 0.36, 2.14); box(1.96, 0.12, 0.14, dark, 0, 0.36, -2.14);
    for (const s of [-1, 1]) { for (const z of [0.55, -0.72]) gap(0.008, 0.36, 0.01, s * 0.971, 0.55, z); gap(0.008, 0.01, 1.28, s * 0.971, 0.37, -0.085); gap(0.02, 0.09, 0.34, s * 0.965, 0.6, -1.0); if (fine) box(0.14, 0.09, 0.1, paint, s * 0.93, 0.93, 0.62); } gap(1.5, 0.008, 0.012, 0, 0.768, 0.8);
    for (const [x, z] of CAR_TYPES.sports.wheels) wheel(0.33, 0.3, x, z);
    pane(1.4, 0.48, 0, 1.0, 0.66, 0, -0.95); pane(1.3, 0.36, 0, 1.0, -1.2, 0, 0.8);
    for (const s of [-1, 1]) pane(1.25, 0.3, s * 0.74, 0.98, -0.3, Math.PI / 2, 0);
    lightAt = { fy: 0.62, fz: 2.16, fx: 0.68, ry: 0.66, rz: -2.16 };
  } else { // sedan and taxi
    B.add(DEFS.carbody.make(M, color).mesh);
    pane(1.56, 0.6, 0, 1.15, 0.6, 0, -0.5); pane(1.56, 0.5, 0, 1.15, -1.05, 0, 0.5);
    for (const s of [-1, 1]) for (const z of [0.15, -0.55]) pane(0.62, 0.42, s * 0.84, 1.13, z, Math.PI / 2, 0);
    if (type === 'taxi') { box(0.62, 0.2, 0.3, M('emissive', 0xfff2b0), 0, 1.58, -0.22); box(1.82, 0.08, 0.02, M('plastic', 0x15151a), 0, 0.78, 0); }
    lightAt = { fy: 0.72, fz: 2.12, fx: 0.62, ry: 0.72, rz: -2.12 };
  }
  for (const m of merged(B)) { g.add(m); if (m.material !== undefined && m.material.type !== 'MeshBasicMaterial') S.outline(m, 1.03); }
  if (type === 'taxi') { const t = canvasTex(256, 64, (c2, w, h) => { c2.fillStyle = '#fff2b0'; c2.fillRect(0, 0, w, h); c2.fillStyle = '#15151a'; c2.font = '900 46px Rubik, Arial'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText('TAXI', w / 2, h / 2 + 2); });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.16), new THREE.MeshBasicMaterial({ map: t })); p.position.set(0, 1.58, -0.22 + s * 0.152); p.rotation.y = s > 0 ? 0 : Math.PI; g.add(p); } }
  const lg = new THREE.Group(), L = lightAt;
  for (const s of [-1, 1]) { const f = DEFS.carlight.make(M, 0xfff6d0, { w: 0.34, h: 0.14, glow: true }).mesh; f.position.set(s * L.fx, L.fy, L.fz); lg.add(f);
    const r = DEFS.carlight.make(M, 0xff2a2a, { w: 0.3, h: 0.12, glow: true }).mesh; r.position.set(s * L.fx, L.ry, L.rz); lg.add(r); }
  for (const m of merged(lg)) { g.add(m); lights.push(m); }
  g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  scene.add(g); return { g, glass, lights, at: L };
}
function wheelShapes(body, on) { // parked cars rest on four balls; a driven car rides on raycast wheels instead
  const T = body.carType || SEDAN, base = T.cabin ? 2 : 1;
  if (on) for (const [x, z] of T.wheels) body.addShape(new CANNON.Sphere(T.r), new CANNON.Vec3(x, T.r, z));
  else while (body.shapes.length > base) body.removeShape(body.shapes[body.shapes.length - 1]);
}
function addCar(body, type, color) {
  const car = { body, ...carMesh(color, type), type: CAR_TYPES[type], hp: CAR_TYPES[type].hp || (type === 'van' ? 130 : 100), dead: false, speed: 0, alarm: null, smokeT: 0, color };
  body.addEventListener('collide', e => carImpact(car, e)); cars.push(car); return car;
}
function setupOpenWorld() {
  cars = []; flow = null; driving = null; engine?.stop(); engine = null; chase = null; mapBg = null; human.weapon = null;
  if (avatar) { avatar.removeFromParent(); avatar = null; }
  if (!tpCam) tpCam = new THREE.PerspectiveCamera(viewFov(), innerWidth / innerHeight, 0.05, 900);
  tpCam.far = room.far || 80; tpCam.fov = viewFov(); tpCam.updateProjectionMatrix();
  if (room.far) { camera.far = room.far; camera.updateProjectionMatrix(); }
  $('minimap').classList.toggle('hidden', !room.mapRects);
  for (const [x, z, ry] of room.cityCars || []) {
    const type = pickType(), color = typeColor(type), body = carBody(type, x, z, ry, false); body.sleep(); addCar(body, type, color);
  }
  if (room.signals) spawnTraffic(S.quality === 'low' ? 6 : S.quality === 'high' ? 18 : 12);
  syncCars();
  if (room.open || view === 'tp') loadHuman();
}
const carYaw = car => { const q = car.body.quaternion; return Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x)); };
function syncCars() { for (const c of cars) { const b = c.body, ai = !!c.ai; c.g.position.copy(ai ? b.position : b.interpolatedPosition || b.position); c.g.quaternion.copy(ai ? b.quaternion : b.interpolatedQuaternion || b.quaternion); if (ai) { c.g.rotateX(c.ai.dip || 0); c.g.rotateZ(c.ai.roll || 0); } } } // traffic is placed directly each frame
function nearCar() { let best = null, bd = 3.2; for (const c of cars) { if (c.dead || c.ai) continue; const d = Math.hypot(c.body.position.x - player.x, c.body.position.z - player.z); if (d < bd) { bd = d; best = c; } } return best; }
function carKey() {
  if (!cars.length || state !== 'play' || paused) return false;
  if (driving) { exitCar(); return true; }
  const c = !held && nearCar(); if (!c) return false; enterCar(c); return true;
}
function enterCar(car) {
  const b = car.body; wheelShapes(b, false); b.wakeUp(); b.position.y += 0.15;
  const v = new CANNON.RaycastVehicle({ chassisBody: b, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2 });
  const T = car.type;
  for (const [x, z] of T.wheels)
    v.addWheel({ radius: T.r, directionLocal: new CANNON.Vec3(0, -1, 0), suspensionStiffness: T === CAR_TYPES.van ? 34 : T === CAR_TYPES.sports ? 52 : 40, suspensionRestLength: 0.32, frictionSlip: T.slip, dampingRelaxation: 2.4, dampingCompression: 4.5, maxSuspensionForce: 1e6, rollInfluence: 0.02,
      axleLocal: new CANNON.Vec3(-1, 0, 0), chassisConnectionPointLocal: new CANNON.Vec3(x, T.conn, z), maxSuspensionTravel: 0.3, customSlidingRotationalSpeed: -30, useCustomSlidingRotationalSpeed: true });
  A.play('door', 0.5, 1.15); startGlide(); v.addToWorld(world); car.vehicle = v; driving = car; car.alarm?.stop(); car.alarm = null;
  if (held) dropHeld(); setHighlight(null);
  engine = A.loopAt('engine', null, 0.35, T.pitch); radio(false); toast(isTouch ? `${T.name}: joystick to drive · Grab to get out` : `${T.name}: W/S drive · A/D steer · Space handbrake · R radio · E get out · V camera`);
  emit('drive');
}
const STATIONS = ['SMASH FM', 'Chill Waves', 'Radio off']; let station = 0;
function radio(next) { // in the car the music becomes a radio: R changes station
  if (next) { station = (station + 1) % STATIONS.length; A.SFX.static(); }
  const st = STATIONS[station];
  if (st === 'Radio off') A.setMusic(false, true); else { A.setMusicStyle(st === 'SMASH FM' ? 'heavy' : 'calm'); A.setMusic(true, true); }
  if (next || station !== 2) toast(`Radio: ${st}`);
}
function exitCar(eject) {
  const car = driving; if (!car) return; if (!eject) A.play('door', 0.5, 1.15); startGlide();
  car.vehicle.removeFromWorld(world); car.vehicle = null; wheelShapes(car.body, true); driving = null; engine?.stop(); engine = null;
  A.setMusicStyle(opts.gm === 'zen' || room.calm ? 'calm' : 'heavy'); A.setMusic(opts.music, true); // the radio goes off with the engine
  const yaw = carYaw(car), side = eject ? 2.6 : 1.7, x = car.body.position.x + Math.cos(yaw) * side, z = car.body.position.z - Math.sin(yaw) * side;
  player.x = x; player.z = z; player.yaw = yaw + Math.PI; player.pitch = -0.1; updatePlayer(0);
}
function updateDriving(dt) {
  const car = driving, v = car.vehicle, b = car.body; if (!v) return;
  let thr = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - joy.y;
  let steer = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0) - joy.x;
  thr = Math.max(-1, Math.min(1, thr)); steer = Math.max(-1, Math.min(1, steer));
  const q = b.quaternion, fwd = q.vmult(new CANNON.Vec3(0, 0, 1)), right = q.vmult(new CANNON.Vec3(1, 0, 0)), vf = b.velocity.dot(fwd), vs = b.velocity.dot(right);
  car.speed = b.velocity.length(); car.steer = steer;
  const T = car.type, maxF = car.dead ? 0 : T.force * (car.hp > 30 ? 1 : 0.55), hand = keys.Space;
  let force = 0, brake = 0;
  if (thr > 0) force = vf < -1 ? 0 : maxF * thr; else if (thr < 0) { if (vf > 1.2) brake = 60 * -thr; else force = maxF * 0.55 * thr; } else brake = 2;
  if (thr > 0 && vf < -1) brake = 60;
  for (const i of [2, 3]) { v.applyEngineForce(-force, i); v.setBrake(hand ? 90 : brake, i); }
  for (const i of [0, 1]) { v.setBrake(brake, i); v.setSteeringValue(steer * T.steer * (1 - Math.min(0.65, car.speed / 38)), i); }
  b.velocity.y = Math.min(b.velocity.y, 6);
  player.x = b.position.x; player.z = b.position.z; player.bob += dt * 2;
  if (engine) { engine.rate(T.pitch + Math.min(1.6, Math.abs(vf) / 14) + (thr !== 0 ? 0.15 : 0)); engine.set(0.28 + Math.min(0.25, Math.abs(thr) * 0.15 + car.speed / 120)); }
  skidT -= dt; if ((Math.abs(vs) > 4.5 || (hand && car.speed > 8)) && skidT <= 0) { skidT = 0.45; A.SFX.skid(Math.min(1, Math.abs(vs) / 9 + 0.3)); }
  const [bx1, bx2, bz1, bz2] = room.bounds; if (b.position.x < bx1 - 2 || b.position.x > bx2 + 2 || b.position.z < bz1 - 2 || b.position.z > bz2 + 2) { b.position.set(Math.max(bx1, Math.min(bx2, b.position.x)), 0.6, Math.max(bz1, Math.min(bz2, b.position.z))); b.velocity.setZero(); }
  if (b.quaternion.vmult(new CANNON.Vec3(0, 1, 0)).y < 0.2 && car.speed < 1) { b.quaternion.setFromEuler(0, carYaw(car), 0); b.position.y += 1; } // flipped: put it back on its wheels
}
function carImpact(car, e) {
  const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v < 2.5 || state !== 'play') return;
  if (car.ai && (cars.some(c => c.body === e.body && !c.ai) || v > 6)) freeTraffic(car);
  const other = e.body, it = I.list.find(i => i.body === other && !i.dead), oc = cars.find(c => c.body === other);
  if (it) { if (it.def.hp !== Infinity || it.key === 'hydrant') { const dir = new THREE.Vector3(car.body.velocity.x, 0.4, car.body.velocity.z).normalize(); setTimeout(() => !it.dead && I.shatter(it, dir, Math.min(9, v), true), 0); } else return; }
  if (oc && oc !== car) damageCar(oc, v * 0.8);
  if (it && v < 6) return; // small things don't hurt the car much
  damageCar(car, v);
}
function damageCar(car, v, point) {
  if (car.dead) return; const tnow = performance.now(); if (!point && tnow - (car.lastHit || 0) < 350) return; car.lastHit = tnow; // one crash fires many contacts: count it once
  if (v > 5) flow?.scare(car.body.position, 16);
  car.hp -= Math.max(0, v - 3) * 3.6; if (!car.ai && v > 3) cityAlarm(car);
  const p = car.body.position;
  if (v > 5 || point) breakCarWindow(car, point);
  A.at(p, () => { A.SFX.metal(Math.min(1.2, v / 8), 0.6); if (v > 7) A.SFX.crash?.(Math.min(1, v / 12)) || A.SFX.metal(1, 0.5); });
  if (car === driving) { shake = Math.max(shake, Math.min(0.5, v / 25)); kick = Math.min(0.08, kick + v / 200); vibrate(Math.min(120, v * 8)); }
  else if (!car.alarm && room.heat) { car.alarm = A.loopAt('alarm', { x: p.x, y: 0.9, z: p.z }, 0.5); setTimeout(() => { car.alarm?.stop(); car.alarm = null; }, 9000); emit('alarm'); }
  if (state === 'play') { addScore(Math.round(v * 3), { x: p.x, y: p.y + 1.6, z: p.z }, v > 8 ? 'big' : 'small'); addHeat(2 + v * 0.3); bumpCombo(); }
  if (car.hp <= 0) wreckCar(car);
}
function breakCarWindow(car, point) {
  const live = car.glass.filter(g => g.visible); if (!live.length) return;
  let pane = live[0]; if (point) { let bd = 1e9; for (const g of live) { const d = g.getWorldPosition(v4).distanceTo(point); if (d < bd) { bd = d; pane = g; } } } else pane = pick(live);
  pane.visible = false; const wp = pane.getWorldPosition(new THREE.Vector3());
  for (let i = 0; i < 12; i++) I.shard('glass', rand(0.02, 0.05), 0xcfe0ea, wp, car.body.velocity, new THREE.Vector3(rand(-1, 1), 0.5, rand(-1, 1)).normalize(), 2, 0.5);
  A.at(wp, () => A.SFX.glass(1, 1)); I.sparks_(wp, 10);
}
function hitCar(car, point, dir) {
  if (car.ai) freeTraffic(car);
  damageCar(car, 7 + (CW.power || 1) * 3, point); addMark(point, dir.clone().negate(), 'dent', 0.25);
  if (!car.vehicle) { car.body.wakeUp(); car.body.velocity.x += dir.x * 0.4; car.body.velocity.z += dir.z * 0.4; }
  recoil = 1; freeze(35); shake = Math.max(shake, 0.12); emit('hit');
}
function wreckCar(car) {
  car.dead = true; const p = car.body.position;
  explode({ x: p.x, y: p.y + 0.8, z: p.z });
  const burnt = S.mat('paint', 0x1a1816); car.g.traverse(m => { if (m.isMesh && !m.userData.ol) { if (car.glass.includes(m) || car.lights.includes(m)) m.visible = false; else m.material = burnt; } });
  car.body.velocity.y += 5; car.body.angularVelocity.set(rand(-2, 2), rand(-1, 1), rand(-2, 2));
  if (car === driving) exitCar(true);
  addStat('wrecks'); popup('Wrecked!', { x: p.x, y: p.y + 2, z: p.z }, 'big');
}
// ---------- traffic: traffic.js decides where every car goes, this puts them there and works their lights
let carLamps = null, refill = 0;
function spawnTraffic(n) {
  flow = makeTraffic(axis => room.signals.state(axis)); flow.size = n; for (let i = 0; i < n; i++) addDriver(25);
  const quad = (w, h, mat, k) => { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(w, h), mat, k); m.frustumCulled = false; scene.add(m); return m; };
  carLamps = { stop: quad(0.36, 0.16, S.mat('emissive', 0xff1a10), n * 2), turn: quad(0.2, 0.16, S.mat('emissive', 0xff8a10), n * 2), beam: null };
  if (S.realistic && S.quality !== 'low') { const t = canvasTex(64, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; for (const x of [25, 39]) { g.setTransform(0.27, 0, 0, 1, x, 98); const gr = g.createRadialGradient(0, 0, 2, 0, -24, 72); gr.addColorStop(0, 'rgba(255,240,205,.8)'); gr.addColorStop(0.4, 'rgba(255,232,190,.25)'); gr.addColorStop(1, 'rgba(255,225,180,0)'); g.fillStyle = gr; g.fillRect(-200, -110, 400, 150); } });
    carLamps.beam = quad(6, 12, new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), n + 1); carLamps.beam.geometry.rotateX(-Math.PI / 2).rotateY(Math.PI); } // the pool of light on the road at night
}
function addDriver(far, kind) {
  const r = Math.random(), type = kind || (r < 0.1 ? 'bus' : r < 0.22 ? 'truck' : pickType()), T = CAR_TYPES[type], c = flow.add({ len: T.ext[1] * 2, wide: T.ext[0] * 2, avoid: player, far }); if (!c) return;
  const car = addCar(carBody(type, c.x, c.z, 0, true), type, typeColor(type)); car.ai = c; c.car = car; return car;
}
function freeTraffic(car) {
  const ai = car.ai; if (!ai) return; car.ai = null; flow.remove(ai);
  const b = car.body, v = b.velocity.clone(); b.type = CANNON.Body.DYNAMIC; b.mass = car.type.mass; wheelShapes(b, true); b.updateMassProperties(); b.velocity.copy(v); b.angularDamping = 0.5; b.linearDamping = 0.08; b.wakeUp();
}
const lampM = new THREE.Matrix4(), lampO = new THREE.Matrix4(), NIL = new THREE.Matrix4().makeScale(0, 0, 0);
function updateTraffic(dt, now) {
  if (!flow || dt <= 0) return;
  const things = cars.filter(c => !c.ai).map(c => { const b = c.body, y = carYaw(c), s = Math.abs(Math.sin(y)), k = Math.abs(Math.cos(y)), [w, l] = c.type.ext; return { x: b.position.x, z: b.position.z, hx: k * w + s * l, hz: s * w + k * l, vx: b.velocity.x, vz: b.velocity.z }; });
  if (!driving) things.push({ x: player.x, z: player.z, hx: 0.3, hz: 0.3, pad: 0.6 });
  flow.step(dt, things);
  if ((refill -= dt) <= 0) { refill = 12; if (flow.cars.length < flow.size && cars.length < (room.cityCars || []).length + flow.size + 8) addDriver(70); } // the city doesn't run out of drivers
  const L = carLamps, flash = now % 720 < 380, night = room.day ? room.day.night || 0 : 0;
  flow.cars.forEach((c, i) => {
    const car = c.car, b = car.body, dist = Math.hypot(c.x - player.x, c.z - player.z);
    if (c.wait > 14 && dist > 60) flow.move(c, player); // boxed in for good, and nobody is looking
    if (c.beep && dist < 60) A.at({ x: c.x, y: 1, z: c.z }, () => A.carHorn(car.type.pitch));
    b.velocity.set((c.x - b.position.x) / dt, 0, (c.z - b.position.z) / dt); if (b.velocity.length() > 40) b.velocity.setZero(); b.position.set(c.x, 0, c.z); b.quaternion.setFromEuler(0, Math.atan2(c.dir.x, c.dir.z), 0); car.speed = c.v;
    const ease = Math.min(1, dt * 6); c.dip = (c.dip || 0) + (Math.max(-0.02, Math.min(0.035, -c.a * 0.006)) * (c.v > 0.3 ? 1 : 0) - (c.dip || 0)) * ease; c.roll = (c.roll || 0) + (Math.max(-0.05, Math.min(0.05, -c.bend * c.v * 0.012)) - (c.roll || 0)) * ease; // the nose dips when it brakes, the body leans in bends
    lampM.makeRotationY(Math.atan2(c.dir.x, c.dir.z)).setPosition(c.x, 0, c.z); const P = car.at, put = (m, k, x, y, z, back) => { lampO.makeRotationY(back ? Math.PI : 0).setPosition(x, y, z); m.setMatrixAt(k, lampO.premultiply(lampM)); };
    for (let k = 0; k < 2; k++) { const s = k ? 1 : -1, j = i * 2 + k;
      if (c.a < -0.8 || c.v < 0.3) put(L.stop, j, s * P.fx, P.ry, P.rz - 0.04, true); else L.stop.setMatrixAt(j, NIL);
      if (c.blink && flash) put(L.turn, j, -c.blink * (P.fx + 0.16), k ? P.fy : P.ry, k ? P.fz + 0.04 : P.rz - 0.045, !k); else L.turn.setMatrixAt(j, NIL); }
    if (L.beam) { lampO.makeTranslation(0, 0.035, P.fz + 5.6); L.beam.setMatrixAt(i, lampO.premultiply(lampM)); }
  });
  L.stop.count = L.turn.count = flow.cars.length * 2; L.stop.instanceMatrix.needsUpdate = L.turn.instanceMatrix.needsUpdate = true;
  if (L.beam) { let n = flow.cars.length; if (driving) { lampM.compose(driving.g.position, driving.g.quaternion, v4.set(1, 1, 1)); lampO.makeTranslation(0, 0.035, driving.at.fz + 5.6); L.beam.setMatrixAt(n++, lampO.premultiply(lampM)); } L.beam.count = n; L.beam.visible = night > 0.05; L.beam.material.color.setScalar(night * 0.5); L.beam.instanceMatrix.needsUpdate = true; }
}
let cullT = 0;
function updateCars(dt, now) {
  if (!cars.length) return; updateTraffic(dt, now); syncCars();
  if ((cullT -= dt) <= 0) { cullT = 0.3; const far2 = (S.quality === 'low' ? 70 : 110) ** 2, itemFar2 = (S.quality === 'low' ? 45 : 75) ** 2; // past the fog nothing needs drawing
    for (const c of cars) c.g.visible = c === driving || (c.body.position.x - player.x) ** 2 + (c.body.position.z - player.z) ** 2 < far2;
    if (room.open) for (const it of I.list) if (!it.dead && !it.fixed) it.mesh.visible = (it.body.position.x - player.x) ** 2 + (it.body.position.z - player.z) ** 2 < itemFar2; }
  for (const c of cars) {
    if (c.dead || c.hp > 55) continue; c.smokeT -= dt; if (c.smokeT > 0) continue; c.smokeT = c.hp > 25 ? 0.18 : 0.08;
    const hood = c.g.localToWorld(new THREE.Vector3(0, 1.1, 1.6));
    puff(hood, c.hp > 25 ? 0x6a6a6a : 0x2a2622, 1, 0.5, 0.9, 0.5); if (c.hp <= 25) puff(hood, 0xff7a20, 1, 0.3, 1.2, 0.7);
  }
}
function carRayHit(origin, dir, far) {
  ray.set(origin, dir); ray.far = far; const hit = ray.intersectObjects(cars.map(c => c.g), true).find(h => !h.object.userData.ol);
  if (!hit) return null; let o = hit.object; while (o.parent && !cars.some(c => c.g === o)) o = o.parent; return { car: cars.find(c => c.g === o), point: hit.point };
}
function pushOutOfCars() { // walking into a car stops you at its side
  for (const c of cars) { const yaw = carYaw(c), dx = player.x - c.body.position.x, dz = player.z - c.body.position.z, cs = Math.cos(yaw), sn = Math.sin(yaw);
    let lx = dx * cs - dz * sn, lz = dx * sn + dz * cs; const E = c.type ? c.type.ext : SEDAN.ext, ex = E[0] + 0.3 - Math.abs(lx), ez = E[1] + 0.3 - Math.abs(lz);
    if (ex <= 0 || ez <= 0) continue; if (ex < ez) lx += Math.sign(lx || 1) * ex; else lz += Math.sign(lz || 1) * ez;
    player.x = c.body.position.x + lx * cs + lz * sn; player.z = c.body.position.z - lx * sn + lz * cs; }
}
function cockpitCamera() { // first person in the car: the driver's seat, looking where the car points (mouse looks around)
  if (view !== 'fp') return; const c = driving; c.g.updateMatrixWorld();
  camera.position.copy(c.g.localToWorld(new THREE.Vector3(0.38, c.type.eye ? c.type.eye[0] : c.type === CAR_TYPES.van ? 1.85 : c.type === CAR_TYPES.sports ? 1.0 : 1.28, c.type.eye ? c.type.eye[1] : c.type === CAR_TYPES.van ? 1.4 : 0.05)));
  camera.quaternion.copy(c.g.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(player.pitch * 0.6, Math.PI + (player.yaw - (carYaw(c) + Math.PI)) * 0, 0, 'YXZ')));
}
const human = { src: null, p: null, mixer: null, acts: {}, cur: null, weapon: null };
function loadHuman() { // CC0 animated human by Quaternius; the clay mannequin stands in until it arrives
  return human.p ||= import('three/addons/loaders/FBXLoader.js').then(({ FBXLoader }) => new FBXLoader().loadAsync('assets/models/human/human.fbx')).then(o => {
    const tex = new THREE.TextureLoader().load(`assets/models/human/${pick(['ClothedLightSkin', 'ClothedDarkSkin', 'ClothedLightSkin1', 'ClothedDarkSkin2'])}.png`); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.NearestFilter;
    o.scale.setScalar(0.0033); o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.userData.noOutline = true; m.userData.tex = tex; } });
    human.src = o; human.mixer = new THREE.AnimationMixer(o);
    for (const clip of o.animations) human.acts[clip.name.split('|').pop()] = human.mixer.clipAction(clip);
    if (human.acts.Punch) { human.acts.Punch.setLoop(THREE.LoopOnce); human.acts.Punch.clampWhenFinished = false; }
    if (avatar && avatar !== o) { avatar.removeFromParent(); avatar = null; } return o;
  }).catch(e => { console.warn('character failed to load', e); return null; });
}
function humanPlay(name, fade = 0.2) { const a = human.acts[name]; if (!a || human.cur === a) return; a.reset().play(); if (human.cur) human.cur.crossFadeTo(a, fade, false); human.cur = a; }
function ensureAvatar() {
  if (human.src) { // dress it for this look, hand it the weapon
    if (avatar !== human.src) { avatar?.removeFromParent(); avatar = human.src; scene.add(avatar); avatar.traverse(m => { if (m.isMesh) m.material = S.mat('plastic', (OUTFITS[opts.outfit] || OUTFITS.classic)[1], { map: m.userData.tex }); }); human.weapon = null; }
    if (human.weapon !== opts.weapon) { const hand = avatar.getObjectByName('RightHand'); hand?.children.filter(c => c.userData.held).forEach(c => hand.remove(c));
      if (hand && !W.hands) { avatar.updateMatrixWorld(true); const ws = hand.getWorldScale(new THREE.Vector3()).x || 1; const wm = buildWeapon(opts.weapon); wm.userData.held = true; wm.scale.setScalar(1 / ws); wm.rotation.set(Math.PI / 2, 0, 0); wm.position.set(0, 0.08 / ws, 0.02 / ws); hand.add(wm); } human.weapon = opts.weapon; } // the bones carry their own scale: size the weapon from the hand's real size
    return avatar;
  }
  if (avatar || !clayBody()) return avatar; const B = clayBody(), skin = S.mat('clay', 0xc8906a), shirt = S.mat('fabric', pick([0x2a4a7a, 0x7a2a2a, 0x2a6a4a, 0x3a3a42])), jeans = S.mat('fabric', 0x2a3048);
  avatar = new THREE.Group(); avatar.userData.parts = {};
  for (const [key, mat] of [['head', skin], ['torso', shirt], ['armL', shirt], ['armR', shirt], ['legL', jeans], ['legR', jeans]]) { if (!B[key]) continue; const m = new THREE.Mesh(B[key].geo, mat); m.position.copy(B[key].pivot); m.castShadow = true; avatar.add(m); avatar.userData.parts[key] = m; }
  S.outline(avatar, 1.02); scene.add(avatar); return avatar;
}
function toggleView() { startGlide(); view = view === 'fp' ? 'tp' : 'fp'; if (view === 'tp') loadHuman(); save.view = view; persist(); toast(view === 'tp' ? 'Third person' : 'First person'); }
// legs: they turn the way you walk, step in time with the ground, and each foot finds its own height
const legs = { turn: 0, drop: 0, y: null, off: [0, 0], pace: {}, bones: null }, lq = [0, 1, 2, 3, 4].map(() => new THREE.Quaternion()), lv = [0, 1, 2, 3, 4, 5, 6].map(() => new THREE.Vector3());
function turnBone(b, q) { b.parent.getWorldQuaternion(lq[0]); b.quaternion.premultiply(lq[1].copy(lq[0]).invert().multiply(q).multiply(lq[0])); b.updateWorldMatrix(false, true); } // q: a turn in world space
function reach(up, knee, foot, to) { // two-bone leg: bend at the hip and knee until the ankle is at `to`, the sole keeps its angle
  const [A, B, C, ab, ac, at, ax] = lv, sole = foot.getWorldQuaternion(lq[4]), cos = (a, b, c) => Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - c * c) / (2 * a * b))));
  up.getWorldPosition(A); knee.getWorldPosition(B); foot.getWorldPosition(C); const l1 = A.distanceTo(B), l2 = B.distanceTo(C), d = Math.min(at.copy(to).sub(A).length(), (l1 + l2) * 0.999), d0 = A.distanceTo(C);
  ab.copy(B).sub(A); ac.copy(C).sub(A); ax.crossVectors(ac, ab); if (ax.lengthSq() < 1e-8) return; ax.normalize();
  const hip = cos(l1, d, l2) - cos(l1, d0, l2), bend = cos(l1, l2, d) - cos(l1, l2, d0);
  turnBone(up, lq[2].setFromAxisAngle(ax, hip)); turnBone(knee, lq[2].setFromAxisAngle(ax, bend)); foot.getWorldPosition(C); turnBone(up, lq[2].setFromUnitVectors(ac.copy(C).sub(A).normalize(), at.normalize()));
  foot.parent.getWorldQuaternion(lq[0]); foot.quaternion.copy(lq[0].invert().multiply(sole)); foot.updateWorldMatrix(false, true);
}
function measurePace() { // how fast each walk covers ground: the length of a stride over its time
  const b = n => human.src.getObjectByName(n); legs.bones = { spine: b('Spine'), legs: [['LeftUpLeg', 'LeftLeg', 'LeftFoot'], ['RightUpLeg', 'RightLeg', 'RightFoot']].map(l => l.map(b)) };
  human.src.position.set(0, 0, 0); human.src.rotation.set(0, 0, 0); const mx = human.mixer, p = lv[0];
  for (const n of ['Walk', 'Run']) { const a = human.acts[n]; if (!a) continue; const T = a.getClip().duration; let lo = 9, hi = -9; mx.stopAllAction(); a.reset().play(); for (let i = 0; i < 24; i++) { a.time = i / 24 * T; mx.update(0); human.src.updateMatrixWorld(true); const z = legs.bones.legs[0][2].getWorldPosition(p).z; lo = Math.min(lo, z); hi = Math.max(hi, z); } legs.pace[n] = Math.max(0.3, 2 * (hi - lo) / T); }
  mx.stopAllAction(); human.cur = null; for (const q of [legs.bones.spine, ...legs.bones.legs.flat()]) q.userData.pose = null;
}
function walkBody(a, y0, dt) {
  if (!legs.bones) measurePace(); const s = Math.sin(player.yaw), c = Math.cos(player.yaw), fwd = -bod.vx * s - bod.vz * c, side = bod.vx * c - bod.vz * s, v = Math.hypot(fwd, side), ease = k => Math.min(1, dt * k);
  let t = v > 0.3 ? -Math.atan2(side, fwd) : 0, back = false; if (Math.abs(t) > 1.75) { back = true; t -= Math.sign(t) * Math.PI; } legs.turn += (t * 0.85 - legs.turn) * ease(9);
  const name = swingT >= 0 && human.acts.Punch ? 'Punch' : v > 0.35 ? v > 4.2 && !back ? 'Run' : 'Walk' : 'Idle'; humanPlay(name, name === 'Punch' ? 0.08 : 0.2); if (name === 'Punch') human.cur.setEffectiveTimeScale(human.cur.getClip().duration / Math.max(0.28, CW.speed)); if (legs.pace[name]) human.cur.setEffectiveTimeScale((back ? -1 : 1) * Math.min(2.6, v / legs.pace[name]));
  const mine = [legs.bones.spine, ...legs.bones.legs.flat()]; for (const b of mine) if (b.userData.pose) b.quaternion.copy(b.userData.pose); // the mixer only writes what changed, so give it back its own pose first
  human.mixer.update(dt); for (const b of mine) (b.userData.pose ||= new THREE.Quaternion()).copy(b.quaternion); if (legs.y === null || Math.abs(legs.y - y0) > 0.6) legs.y = y0; legs.y += (y0 - legs.y) * ease(12);
  a.position.set(player.x, legs.y, player.z); a.rotation.y = player.yaw + Math.PI + legs.turn; a.updateMatrixWorld(true); turnBone(legs.bones.spine, lq[2].setFromAxisAngle(UP, -legs.turn * 0.7 + (swingT >= 0 ? windUp(swingT) * 0.55 * (atk !== 'held' && swType === 'left' ? -1 : 1) : 0)));
  const L = legs.bones.legs, want = L.map(([, , f], i) => { const p = f.getWorldPosition(new THREE.Vector3()); let g = y0; if (room.open) { const h = surfaceHit(new THREE.Vector3(p.x, y0 + 0.5, p.z), DOWN, 1); g = h ? Math.max(y0 - 0.32, Math.min(y0 + 0.32, h.point.y)) : y0; } legs.off[i] += (g - legs.y - legs.off[i]) * ease(16); return p; });
  const low = Math.min(0, ...legs.off) - bod.crouch * 0.36; legs.drop += (low - legs.drop) * ease(12); a.position.y += legs.drop; a.updateMatrixWorld(true);
  L.forEach((b, i) => { want[i].y += legs.off[i]; if (Math.abs(legs.off[i] - legs.drop) > 0.004) reach(...b, want[i]); });
}
const groundY = (x, z) => { const h = surfaceHit(new THREE.Vector3(x, 4, z), new THREE.Vector3(0, -1, 0), 6); return h ? h.point.y : 0; };
function viewCamera(dt) {
  const tp = state === 'play' && !finale?.p && ((driving && view !== 'fp') || (!driving && view === 'tp'));
  const a = ensureAvatar(); if (a) a.visible = state === 'play' && !driving && view === 'tp';
  if (!tp) return camera;
  if (driving) { // chase camera behind the car
    const g = driving.g, want = g.localToWorld(new THREE.Vector3(0, 2.9, -7.2)), look = g.localToWorld(new THREE.Vector3(0, 1.1, 3));
    if (!chase) chase = want.clone(); chase.lerp(want, Math.min(1, dt * 5)); chase.y = Math.max(chase.y, 1.2);
    tpCam.position.copy(chase); tpCam.lookAt(look); return tpCam;
  }
  // over the shoulder on foot: the character walks, the weapon swings in front of it
  const y0 = room.open ? groundY(player.x, player.z) : floorY, moving = keys.KeyW || keys.KeyS || keys.KeyA || keys.KeyD || Math.hypot(joy.x, joy.y) > 0.1;
  pivot.visible = false; // the character holds the weapon now
  if (a && a === human.src) walkBody(a, y0, dt);
  else if (a) { a.position.set(player.x, y0, player.z); a.rotation.y = player.yaw + Math.PI; const P = a.userData.parts, sw = moving ? Math.sin(player.bob) * 0.55 : 0;
    if (P.legL) P.legL.rotation.x = sw; if (P.legR) P.legR.rotation.x = -sw; if (P.armL) P.armL.rotation.set(-sw * 0.7, 0, -1.15); if (P.armR) P.armR.rotation.set(swingT >= 0 ? -1.4 + Math.sin(swingT * Math.PI) * 1.2 : sw * 0.7 - 0.25, 0, 1.15); } // the body comes in a T-pose: arms down by the sides
  const head = new THREE.Vector3(player.x, y0 + 1.62, player.z), f = camera.getWorldDirection(new THREE.Vector3()), r = new THREE.Vector3(-f.z, 0, f.x).normalize();
  let want = head.clone().addScaledVector(f, -3.3).addScaledVector(r, 0.55).add({ x: 0, y: 0.35, z: 0 });
  const d = want.clone().sub(head), L = d.length(), h = surfaceHit(head, d.normalize(), L); if (h) want = head.clone().addScaledVector(d, Math.max(0.4, h.point.distanceTo(head) - 0.25));
  tpCam.position.copy(want); tpCam.lookAt(head.clone().addScaledVector(f, 8)); return tpCam;
}
function drawMinimap(now) {
  if (!room.mapRects || now - mapT < 66) return; mapT = now;
  const cv = $('minimap'), g = cv.getContext('2d'), W = cv.width, span = 230, k = W / span, tx = x => W / 2 + x * k, tz = z => W / 2 + z * k;
  if (!mapBg) { mapBg = document.createElement('canvas'); mapBg.width = mapBg.height = W; const b = mapBg.getContext('2d'); b.fillStyle = '#1a1622'; b.fillRect(0, 0, W, W);
    for (const [x1, z1, x2, z2, col] of room.mapRects) { b.fillStyle = col; b.fillRect(tx(x1), tz(z1), (x2 - x1) * k, (z2 - z1) * k); } }
  g.drawImage(mapBg, 0, 0);
  for (const c of cars) { g.fillStyle = c.dead ? '#222' : c === driving ? '#ffc531' : '#6ab8ff'; g.fillRect(tx(c.body.position.x) - 2, tz(c.body.position.z) - 2, 4, 4); }
  g.save(); g.translate(tx(player.x), tz(player.z)); g.rotate(-player.yaw); g.fillStyle = '#ff4f9a'; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 5); g.lineTo(0, 2); g.lineTo(-5, 5); g.closePath(); g.fill(); g.restore();
}

// ---------- the new rooms: museum alarm, hull breaches, bowling scores, trolleys
let museumAlarm = null, breaches = [];
function startMuseumAlarm(p) {
  if (state !== 'play') return; const light = new THREE.PointLight(0xff1a1a, 0, 30); light.position.set(0, 3.8, 1); scene.add(light);
  museumAlarm = { light, sound: A.loopAt('alarm', { x: 0, y: 3.5, z: 1 }, 0.45), until: performance.now() + 20000 };
  banner('ALARM!'); toast('Security is on the way. Smash what you can'); addScore(100, p, 'big'); emit('alarm');
}
function hullBreach(it) { // a broken window drags everything loose toward the hole and out into space
  const p = it.body.position, at = new THREE.Vector3(p.x, p.y, p.z), n = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(it.body.quaternion.x, it.body.quaternion.y, it.body.quaternion.z, it.body.quaternion.w));
  const sound = A.loopAt('spray', at, 0.6, 0.55); breaches.push({ at, n, until: performance.now() + 5000, sound });
  banner('HULL BREACH!'); shake = Math.max(shake, 0.4); A.at(at, () => A.SFX.boom()); emit('breach');
}
function pushTrolleys(dx, dz, len) { // walking into a trolley rolls it ahead of you
  if (len < 0.1) return;
  for (const it of I.list) if (it.key === 'trolley' && !it.dead && !it.held) { const q = it.body.position; if (Math.hypot(q.x - player.x, q.z - player.z) < 0.85) { it.body.wakeUp(); it.body.velocity.x = dx * 4.4 / len; it.body.velocity.z = dz * 4.4 / len; } }
}
// ---------- Holidays: themed things to smash, and fireworks outside at New Year
const SEASON_ITEMS = { halloween: ['pumpkin', 'pumpkin', 'pumpkin', 'pumpkin', 'pumpkin'], christmas: ['bauble', 'bauble', 'bauble', 'gift', 'gift', 'gift'], newyear: ['bottle', 'wineglass', 'wineglass', 'gift', 'bauble'] };
const OUTDOOR = new Set(['city', 'downtown', 'caryard', 'beach', 'tinytown']);
function season() {
  if (opts.season && opts.season !== 'auto') return opts.season === 'off' ? null : opts.season;
  const d = new Date(), m = d.getMonth() + 1, day = d.getDate();
  if ((m === 12 && day === 31) || (m === 1 && day <= 2)) return 'newyear';
  if (m === 10 && day >= 15) return 'halloween'; if (m === 12) return 'christmas'; return null;
}
let fireworks = [], fwT = 0;
function updateFireworks(dt, now) {
  if (season() !== 'newyear' || !OUTDOOR.has(opts.scene)) return;
  if (now > fwT) { fwT = now + rand(700, 2200); // launch one somewhere in front of you, far off
    const a = player.yaw + rand(-0.9, 0.9), d = rand(35, 60), x = player.x - Math.sin(a) * d, z = player.z - Math.cos(a) * d, n = 90, pos = new Float32Array(n * 3), vel = [];
    const col = new THREE.Color().setHSL(Math.random(), 0.9, 0.62), y = rand(22, 34);
    for (let i = 0; i < n; i++) { pos.set([x, y, z], i * 3); const v = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(7, 10)); vel.push(v); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: col, size: 0.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    pts.visible = false; scene.add(pts); fireworks.push({ pts, vel, t: -0.9, flash: col });
    A.at(new THREE.Vector3(x, 1, z), () => A.SFX.whoosh(false)); }
  fireworks = fireworks.filter(f => { f.t += dt;
    if (f.t < 0) return true;
    if (!f.pts.visible) { f.pts.visible = true; const p = f.pts.geometry.attributes.position.array; A.at(new THREE.Vector3(p[0], p[1], p[2]), () => A.SFX.boom()); }
    const a = f.pts.geometry.attributes.position; for (let i = 0; i < f.vel.length; i++) { const v = f.vel[i]; v.y -= 4 * dt; v.multiplyScalar(1 - 1.2 * dt); a.array[i * 3] += v.x * dt; a.array[i * 3 + 1] += v.y * dt; a.array[i * 3 + 2] += v.z * dt; }
    a.needsUpdate = true; f.pts.material.opacity = Math.max(0, 1 - f.t / 2.2);
    if (f.t > 2.2) { scene.remove(f.pts); f.pts.geometry.dispose(); f.pts.material.dispose(); return false; } return true; });
}
// ---------- Scream to rage: opt-in mic level feeds the rage meter. Nothing is recorded or sent.
let mic = null;
async function startMic() {
  if (!opts.mic || mic) return;
  try { const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
    const ctx = new AudioContext(), an = ctx.createAnalyser(); an.fftSize = 1024; ctx.createMediaStreamSource(stream).connect(an);
    mic = { stream, ctx, an, buf: new Float32Array(an.fftSize), lvl: 0 }; $('micLvl').classList.remove('hidden');
  } catch (e) { toast('No microphone, so no scream power this time'); opts.mic = false; $('mic').checked = false; }
}
function stopMic() { if (!mic) return; mic.stream.getTracks().forEach(t => t.stop()); mic.ctx.close(); mic = null; $('micLvl').classList.add('hidden'); }
function updateMic(dt, now) {
  if (!mic) return; mic.an.getFloatTimeDomainData(mic.buf); let sum = 0; for (const v of mic.buf) sum += v * v;
  const rms = Math.sqrt(sum / mic.buf.length); mic.lvl = Math.max(rms, mic.lvl - dt * 0.6); $('micFill').style.width = Math.min(100, mic.lvl * 400) + '%';
  if (rms > 0.12 && now >= rageUntil && state === 'play' && !paused) { rageMeter += rms * 120 * dt; shake = Math.max(shake, Math.min(0.08, rms * 0.2)); if (rageMeter >= 100) { startRage(); emit('scream'); } }
}
// ---------- Bosses: now and then a giant version of something in the room turns up. Many hits to break, big reward
const BOSS_KEYS = ['vase', 'crt', 'tv', 'microwave', 'teapot', 'jug', 'pot', 'flowerpot', 'speaker', 'monitor', 'bust', 'pumpkin', 'kettle', 'mug', 'bottle', 'jar', 'fishbowl'];
let boss = null, bossAt = 0;
function freeSpot(minFromPlayer = 2.5, clear = 0.6) {
  const [x1, x2, z1, z2] = room.bounds;
  for (let i = 0; i < 40; i++) { const x = rand(x1 + 1, x2 - 1), z = rand(z1 + 1, z2 - 1);
    if (Math.hypot(x - player.x, z - player.z) < minFromPlayer || room.obstacles.some(([a, b, c, d]) => x > a - clear && x < b + clear && z > c - clear && z < d + clear)) continue;
    if (I.list.some(i => !i.dead && Math.hypot(i.body.position.x - x, i.body.position.z - z) < clear)) continue; return { x, z }; }
  return null;
}
function spawnBoss() {
  const keys = BOSS_KEYS.filter(k => room.pool.includes(k)); if (!keys.length) return;
  const key = pick(keys), spot = freeSpot(); if (!spot) return; const sc = Math.min(4.5, 1.5 / I.DEFS[key].size);
  const it = I.add(key, spot.x, 0, spot.z, rand(0, 6.28), { scale: sc, mass: 0, fixed: true, hpMul: 1 }); it.boss = true; it.hp = it.maxHp = 10 + Math.round(sc * 1.5);
  boss = it; banner('Boss: giant ' + (NAMES[key] || key)); A.at(it.body.position, () => { A.SFX.land('stone', 1); A.SFX.body(1.3); }); shake = Math.max(shake, 0.3);
  puff(new THREE.Vector3(spot.x, 0.1, spot.z), 0xc8c0b4, 10, 0.8, 0.2, 0.5); $('boss').classList.remove('hidden'); $('bossName').textContent = 'Giant ' + (NAMES[key] || key);
}
function updateBoss(now) {
  if (boss && boss.dead) { const p = boss.body.position; boss = null; bossAt = now + 60000; $('boss').classList.add('hidden');
    if (state === 'play') { banner('Boss down!'); addScore(300, p, 'big'); shake = Math.max(shake, 0.6); flash(0.3); freeze(120); vibrate(200); I.sparks_(p, 40, 0xffd27a); emit('boss'); addStat('bosses'); } }
  if (boss) $('bossFill').style.width = Math.max(0, boss.hp / boss.maxHp * 100) + '%';
  else if (state === 'play' && !paused && !room.open && !room.calm && opts.gm !== 'build' && now > bossAt) { bossAt = now + 20000; spawnBoss(); }
}
// ---------- Room machines: orders on the pass, the scrapyard crusher, conveyor belts
let rushT = 0, pressT = 0, pressSnd = null, pressHit = false, beltT = 0;
function updateMachines(dt, now) {
  const live = state === 'play' && !paused;
  if (room.rush && live && now > rushT) { // order up: a bell, and fresh plates land on the pass
    rushT = now + rand(7000, 10000) * (room.rushFast ? 0.4 : 1); const r = room.rush;
    if (!room.furniture.some(f => f.dead && Math.hypot(f.parts[0].position.x - r.x, f.parts[0].position.z - r.z) < 1)) {
      A.at(r, () => { A.SFX.metal(0.45, 3.2); setTimeout(() => A.SFX.metal(0.3, 3.2), 140); });
      popup('Order up!', { x: r.x, y: r.y + 0.6, z: r.z }, 'small');
      for (let i = 0; i < 3; i++) { const it = I.add(pick(['plate', 'platestack', 'bowl', 'wineglass', 'mug']), r.x + rand(-2.6, 2.6), r.y, r.z + rand(-0.25, 0.25), rand(0, 6)); it.body.sleep(); }
    }
  }
  const P = room.press;
  if (P) { // a 10 s cycle: wait up top, come down hard, hold, go back up
    pressT += dt; const cyc = Math.floor(pressT / 10), t = pressT % 10, top = P.top, low = 0.32;
    const y = t < 5 ? top : t < 6.4 ? top - (top - low) * Math.pow((t - 5) / 1.4, 2) : t < 7.4 ? low : t < 10 ? low + (top - low) * ((t - 7.4) / 2.6) : top;
    P.plate.position.set(P.x, y + 0.2, P.z); P.ram.position.set(P.x, (y + 0.4 + 4.95) / 2, P.z); P.ram.scale.y = Math.max(0.01, 4.95 - y - 0.4);
    const moving = (t > 5 && t < 6.4) || (t > 7.4 && t < 10);
    if (moving && !pressSnd && live) pressSnd = A.loopAt('engine', P.plate.position, 0.35, 0.5); if (!moving && pressSnd) { pressSnd.stop(); pressSnd = null; }
    if (t >= 6.4 && t < 7.4 && !pressHit) { pressHit = true; if (live) makeCube(P); A.at(P.plate.position, () => { A.SFX.metal(1.2, 0.5); A.SFX.stone(1, 0.5); }); if (Math.hypot(player.x - P.x, player.z - P.z) < 9) shake = Math.max(shake, 0.25); }
    if (t < 6.4) pressHit = false;
    if (P.respawn && t < 4.5 && live) { P.respawn = false; room.car(P.x, P.z, pick([0xb3202a, 0x2a5ab3, 0x2a8a4a, 0xd9a22a, 0x8a8f96])); toast('Another one for the crusher'); }
    const inside = q => Math.abs(q.x - P.x) < P.w / 2 + 0.1 && Math.abs(q.z - P.z) < P.d / 2 + 0.1;
    if (y < top - 0.1) {
      for (const it of I.list) { if (it.dead || it.held || !inside(it.body.position)) continue;
        if (it.crushCycle !== cyc) { it.crushCycle = cyc; const b = new THREE.Box3().setFromObject(it.mesh); it.crushTop = b.max.y; it.crushY0 = it.mesh.position.y; }
        if (y > it.crushTop) continue;
        if (it.def.hp !== Infinity) { if (live) { I.shatter(it, new THREE.Vector3(rand(-1, 1), -0.3, rand(-1, 1)).normalize(), 3, false); P.count = (P.count || 0) + 1; } continue; }
        const k = Math.max(0.22, y / it.crushTop); it.mesh.scale.y = Math.min(it.mesh.scale.y, k); // metal folds flat
        if (it.key === 'carbody' && k < 0.5 && !it.crushed && live) { it.crushed = true; P.car = it; banner('Crushed!'); addScore(250, it.body.position, 'big'); emit('crush'); addStat('crushed'); A.at(it.body.position, () => { A.SFX.metal(1.3, 0.6); A.SFX.glass(1, 0.8); }); }
      }
      for (const c of I.chunks) { const q = c.body.position; if (inside(q) && q.y > y - 0.05) { q.y = Math.max(0.03, y - 0.06); c.body.velocity.set(rand(-1, 1), 0, rand(-1, 1)); } }
      if (y < 2.2 && inside(player)) player.x = P.x + Math.sign(player.x - P.x || 1) * (P.w / 2 + 0.6);
    }
  }
  if (room.belts) { // glass rides the belts out of the furnace and drops into the crates at the end
    beltT -= dt;
    for (const it of I.list) { if (it.dead || it.held || it.thrown) continue; const q = it.body.position;
      const b = room.belts.find(b => Math.abs(q.z - b.z) < 0.38 && q.x > b.x1 - 0.2 && q.x < b.x2 + 0.3 && q.y > b.y - 0.05 && q.y < b.y + 0.7); if (!b) continue;
      if (q.x > b.x2) { I.remove(it); continue; }
      if (!room.beltKeys.includes(it.key) && it.def.mass >= 2 && !it.jammed) { it.jammed = true; b.jam = now + 5000; banner('Belt jammed!'); A.at(q, () => A.SFX.metal(0.9, 0.5)); emit('jam'); } // something heavy stops the line
      if (b.jam > now) continue; it.body.wakeUp(); it.body.velocity.x = 0.9 * (room.beltBoost || 1); it.body.velocity.z *= 0.8; }
    if (beltT <= 0 && live) { beltT = 1.1 / (room.beltBoost || 1); for (const b of room.belts) if (!(b.jam > now) && Math.random() < 0.7 && I.list.filter(i => !i.dead && Math.abs(i.body.position.z - b.z) < 0.4 && i.body.position.y > b.y - 0.1).length < 12) { const it = I.add(pick(room.beltKeys), b.x1, b.y, b.z + rand(-0.08, 0.08), rand(0, 6)); it.born = now; } }
  }
}
// ---------- Fire: blasts set wood alight, flames spread to whatever is close, the extinguisher puts them out
let fires = [], fireTex = null, fireSnd = null, fireLight = null, fireT = 0;
const burnable = it => ['wood', 'fabric', 'paper'].includes(it.def.kind) && !it.dead && !it.held;
function flameTex() {
  if (fireTex) return fireTex; const c = document.createElement('canvas'); c.width = 64; c.height = 96; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 70, 2, 32, 58, 34); gr.addColorStop(0, 'rgba(255,214,120,.95)'); gr.addColorStop(0.3, 'rgba(255,130,30,.8)'); gr.addColorStop(0.7, 'rgba(210,50,5,.4)'); gr.addColorStop(1, 'rgba(160,20,0,0)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.bezierCurveTo(58, 40, 62, 92, 32, 94); g.bezierCurveTo(2, 92, 6, 40, 32, 2); g.fill();
  return (fireTex = new THREE.CanvasTexture(c));
}
const volFire = () => S.realistic && !!S.composer && !vr.on; // flames with depth where the graphics card can take it, flat ones elsewhere
function ignite(tg, furn) {
  if (!tg || tg.fire || tg.dead || smoke?.on) return; // nothing catches while the sprinklers run
  const size = furn ? 0.7 : Math.max(0.3, Math.min(0.9, tg.def.size * 1.3)), vol = volFire(), n = vol ? 0 : furn ? 6 : 3, sprites = [];
  const flame = vol ? makeFlame(furn ? 1.5 : size * 1.05, furn ? 1.25 : size * 1.7, furn ? 0.8 : size * 1.05, { steps: S.Q.ssao ? 13 : 9 }) : null; if (flame) { flame.scale.setScalar(0.01); scene.add(flame); }
  for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
    s.userData.o = furn ? new THREE.Vector3(rand(-0.6, 0.6), 0, rand(-0.3, 0.3)) : new THREE.Vector3(rand(-0.1, 0.1), 0, rand(-0.1, 0.1)); s.userData.ph = rand(0, 6); s.scale.set(0.01, 0.01, 1); scene.add(s); sprites.push(s); }
  const f = { tg, furn, sprites, flame, size, size0: size, t: 0, life: furn ? rand(10, 14) : rand(5, 8), smoke: 0 }; tg.fire = f; fires.push(f);
}
const firePos = f => f.furn ? f.tg.parts[0].position : f.tg.mesh.position;
function updateFire(dt, now) {
  if (!fireLight || fireLight.parent !== scene) { fireLight = new THREE.PointLight(0xff8a30, 0, 9, 2); scene.add(fireLight); }
  fires = fires.filter(f => {
    if (f.tg.dead || f.out) { f.sprites.forEach(s => { scene.remove(s); s.material.dispose(); }); f.flame?.userData.flame.dispose(); f.tg.fire = null; return false; }
    f.t += dt; const p = firePos(f), grow = Math.min(1, f.t / 1.2), top = f.furn ? 0.05 : f.tg.def.size * 0.3;
    f.sprites.forEach((s, i) => { const k = grow * f.size * (0.85 + 0.25 * Math.sin(now * 0.018 + s.userData.ph) + 0.1 * Math.sin(now * 0.041 + i)); s.scale.set(k * 0.75, k * 1.3, 1); s.position.copy(p).add(s.userData.o).y += top + k * 0.5; });
    if (f.flame) { const fl = f.flame.userData.flame, v = f.furn ? null : f.tg.body?.velocity; f.flame.position.set(p.x, p.y + (f.furn ? 0 : -f.tg.def.size * 0.35), p.z); fl.size(grow * f.size / f.size0); fl.update(now / 1000, Math.min(1, (f.life - f.t) * 1.5 + 0.35), lens, v ? v.x * 0.12 : 0, v ? v.z * 0.12 : 0); }
    if ((f.smoke -= dt) < 0) { f.smoke = 0.35; puff(new THREE.Vector3(p.x, p.y + top + f.size, p.z), 0x2a2622, 1, 0.35 * f.size + 0.2, 0.9, 0.3, 2.2); }
    if (f.t > f.life) { // burnt through
      if (f.furn) { f.tg.hp = 0; collapse(f.tg, new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)).normalize()); }
      else if (state === 'play') I.shatter(f.tg, new THREE.Vector3(0, 1, 0), 1, false);
      f.out = true; }
    return true; });
  if ((fireT -= dt) < 0 && fires.length) { fireT = 0.8; // spread to wood close by, cook gas cans
    for (const f of fires.slice()) { if (f.t < 1.5) continue; const p = firePos(f), r = f.furn ? 1.4 : 1;
      for (const it of I.list) { if (it.dead || it.fire || it.held) continue; const q = it.body.position, d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); if (d > r) continue;
        if (burnable(it) && Math.random() < 0.4) ignite(it); if (it.def.kind === 'explosive' && (it.cook = (it.cook || 0) + 0.8) > 2.4 && state === 'play') I.shatter(it, new THREE.Vector3(0, 1, 0), 3, false); }
      for (const fu of room.furniture) if (!fu.dead && !fu.fire && fu.parts[0].position.distanceTo(p) < r + 0.4 && Math.random() < 0.3) ignite(fu, true); } }
  const near = fires.reduce((m, f) => Math.min(m, Math.hypot(firePos(f).x - player.x, firePos(f).z - player.z)), 99);
  if (fires.length) { const f0 = fires[0], p = firePos(f0); fireLight.position.set(p.x, p.y + 0.6, p.z); fireLight.intensity = (S.realistic ? 10 : 3) * Math.min(1.6, 0.6 + fires.length * 0.15) * (0.8 + Math.random() * 0.4); }
  else fireLight.intensity = 0;
  const g = fires.length ? Math.min(0.7, 0.18 + fires.length * 0.06) * Math.max(0, 1 - near / 14) : 0;
  if (g > 0.01 && !fireSnd && state === 'play') fireSnd = A.loopAt('fire', null, 0, 1); if (fireSnd) { fireSnd.set(g); if (!fires.length) { fireSnd.stop(); fireSnd = null; } }
}
function douse(o, f, reach) { // foam over a fire puts it out
  for (const fi of fires) { const p = firePos(fi), v = p.clone().sub(o), d = v.length(); if (d > reach || v.normalize().dot(f) < 0.8) continue;
    fi.out = true; puff(p.clone().add({ x: 0, y: 0.3, z: 0 }), 0xe8e8ec, 4, 0.5, 0.8, 0.5, 1.6); if (state === 'play') { popup('Out!', { x: p.x, y: p.y + 0.6, z: p.z }, 'small'); addScore(5, p, 'small'); addStat('fires'); } }
}

// ---------- Toys: a ball cannon, ramps and trampolines (8 and 9 put them where you look)
let toys = 0, jumpT = 0;
function fireCannon() {
  const o = aimO(), f = aimF(), r = 0.14, p = o.clone().addScaledVector(f, 0.9);
  const body = new CANNON.Body({ mass: 14, shape: new CANNON.Sphere(r), position: new CANNON.Vec3(p.x, p.y - 0.1, p.z), linearDamping: 0.01, angularDamping: 0.05 }); body.velocity.set(f.x * 26, f.y * 26 + 1.5, f.z * 26);
  body.addEventListener('collide', e => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v < 4) return;
    const fu = room.furniture.find(q => !q.dead && q.parts.some(m => m.userData.body === e.body)); if (fu) { fu.hp -= v * 0.4; if (fu.hp <= 0) collapse(fu, new THREE.Vector3(body.velocity.x, 0, body.velocity.z).normalize()); }
    A.at(body.position, () => A.SFX.thud('stone', Math.min(1, v / 14), 0.6)); });
  world.addBody(body); const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), S.mat('metal', 0x26262a)); mesh.castShadow = true; scene.add(mesh); S.outline(mesh, 1.04);
  balls.push({ body, mesh }); while (balls.length > 6) { const b = balls.shift(); world.removeBody(b.body); scene.remove(b.mesh); }
  A.at(o, () => { A.SFX.stone(1.1, 0.45); A.SFX.body(1.2); }); puff(p, 0x8a8478, 4, 0.4, 0.3, 0.55, 1.2, f.clone().multiplyScalar(2)); shake = Math.max(shake, 0.25); kick = Math.min(0.12, kick + 0.07); recoil = 1; vibrate(60);
}
function placeToy(kind) {
  if (state !== 'play' || paused || driving || room.open) return; if (toys >= 4) { toast('That is enough toys for one room'); return; }
  const yaw = player.yaw, fw = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), c = new THREE.Vector3(player.x, 0, player.z).addScaledVector(fw, kind === 'ramp' ? 2.6 : 2);
  const [x1, x2, z1, z2] = room.bounds; if (c.x < x1 + 0.6 || c.x > x2 - 0.6 || c.z < z1 + 0.6 || c.z > z2 - 0.6) { toast('Not enough room there'); return; }
  const wood = S.surface('wood', 1, 1), add = (w, h, d, mat, y, rx = 0, phys = true) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(c.x, y, c.z); m.rotation.set(rx, yaw, 0, 'YXZ'); m.castShadow = m.receiveShadow = true; scene.add(m); S.outline(m, 1.02);
    if (!phys) return m; const b = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)), position: new CANNON.Vec3(c.x, y, c.z) }); b.quaternion.setFromEuler(rx, yaw, 0, 'YXZ'); world.addBody(b); room.statics.push(m); m.userData.body = b; return m; };
  if (kind === 'ramp') { // a long board tipped up toward the far end: things rolling up it take off
    const L = 2.6, a = 0.3; add(1.3, 0.08, L, wood, Math.sin(a) * L / 2, a); add(1.2, Math.sin(a) * L - 0.05, 0.08, S.mat('metal', 0x555a60), (Math.sin(a) * L) / 2, 0, false).position.addScaledVector(fw, L / 2 - 0.1);
    room.obstacles.push([c.x - 1.2, c.x + 1.2, c.z - 1.2, c.z + 1.2]); // ponytail: square footprint around the tilted board
    for (let k = 0; k < 3; k++) { const it = I.add(pick(['crate', 'tv', 'microwave', 'cinder']), c.x + fw.x * (L / 2 + 0.8 + k * 0.5), 0, c.z + fw.z * (L / 2 + 0.8 + k * 0.5), yaw); it.body.sleep(); }
  } else { // trampoline: a springy pad on legs. Things bounce, and so do you if you walk onto it
    const R = 0.9, pad = add(R * 2, 0.06, R * 2, S.mat('fabric', 0x1a1a22), 0.5); add(R * 2 + 0.16, 0.1, R * 2 + 0.16, S.mat('paint', 0x2a6ad8), 0.42, 0, false);
    pad.userData.body.addEventListener('collide', e => { const b = e.body; if (!b.mass) return; b.wakeUp(); b.velocity.y = Math.max(6.5, Math.abs(b.velocity.y) * 0.95); A.at(b.position, () => A.SFX.bag?.(0.35)); });
    (room.tramps ??= []).push({ x: c.x, z: c.z, r: R });
  }
  toys++; A.at(c, () => A.SFX.wood(0.6, 0.8)); puff(c.clone().add({ x: 0, y: 0.2, z: 0 }), 0xc8c0b4, 4, 0.5, 0.2, 0.45); emit('toy');
}
const jumpY = () => { const t = (performance.now() - jumpT) / 1000; return t < 0.9 ? Math.sin(t / 0.9 * Math.PI) * 1.5 : 0; };
function updateTramps(now) { if (!room.tramps || now - jumpT < 900) return; for (const T of room.tramps) if (Math.hypot(player.x - T.x, player.z - T.z) < T.r) { jumpT = now; A.SFX.whoosh(false); vibrate(30); emit('bounce'); } }

// ---------- Breakable floors: pound the same spot three times and you go through into a basement
let floorHits = [], basement = null, floorY = 0, fall = null;
function poundFloor(P) {
  let h = floorHits.find(q => Math.hypot(q.x - P.x, q.z - P.z) < 1.5); if (!h) floorHits.push(h = { x: P.x, z: P.z, n: 0 }); h.n++;
  if (h.n === 2) { addMark(new THREE.Vector3(P.x, 0.032, P.z), new THREE.Vector3(0, 1, 0), 'hole', 1.4); toast('The floor is giving way'); }
  if (h.n >= 3 && !basement) breakFloor(P);
}
function breakFloor(P) {
  if (room.open || room.space || room.gravity) return; const hit = surfaceHit(new THREE.Vector3(P.x, 0.5, P.z), new THREE.Vector3(0, -1, 0), 2), fl = hit && hit.object, sz = fl && fl.userData.size;
  if (!sz || sz[1] > 0.3 || sz[0] < 4 || sz[2] < 4 || Math.abs(fl.position.y + 0.1) > 0.05) return;
  const fx = fl.position.x, fz = fl.position.z, W = sz[0], D = sz[2], H = 1, BH = 3, BW = 6, BD = 6;
  const hx = Math.max(fx - W / 2 + H + 0.4, Math.min(fx + W / 2 - H - 0.4, P.x)), hz = Math.max(fz - D / 2 + H + 0.4, Math.min(fz + D / 2 - H - 0.4, P.z));
  world.removeBody(fl.userData.body); scene.remove(fl); room.statics.splice(room.statics.indexOf(fl), 1);
  const mat = fl.material, box = (w, h, d, m, x, y, z) => { if (w > 0.02 && d > 0.02) room.box(w, h, d, m, x, y, z, { cast: false }); };
  const x0 = fx - W / 2, x1 = fx + W / 2, z0 = fz - D / 2, z1 = fz + D / 2;
  box(hx - H - x0, 0.2, D, mat, (x0 + hx - H) / 2, -0.1, fz); box(x1 - hx - H, 0.2, D, mat, (hx + H + x1) / 2, -0.1, fz);
  box(2 * H, 0.2, hz - H - z0, mat, hx, -0.1, (z0 + hz - H) / 2); box(2 * H, 0.2, z1 - hz - H, mat, hx, -0.1, (hz + H + z1) / 2);
  // the basement: bare concrete, one bulb, a ladder back up, and boxes of old stuff
  const conc = S.surface('concreteFloor', 3, 3), wall = S.surface('blockWall', 3, 1.5), by = -BH;
  room.box(BW, 0.2, BD, conc, hx, by - 0.1, hz, { cast: false }); room.box(BW, BH, 0.2, wall, hx, by + BH / 2, hz - BD / 2 - 0.1, { cast: false }); room.box(BW, BH, 0.2, wall, hx, by + BH / 2, hz + BD / 2 + 0.1, { cast: false });
  room.box(0.2, BH, BD, wall, hx - BW / 2 - 0.1, by + BH / 2, hz, { cast: false }); room.box(0.2, BH, BD, wall, hx + BW / 2 + 0.1, by + BH / 2, hz, { cast: false });
  const bulb = new THREE.PointLight(0xffd8a0, S.realistic ? 10 : 3, 8, 2); bulb.position.set(hx + 1.5, by + BH - 0.4, hz + 1.5); scene.add(bulb);
  const rail = S.mat('metal', 0x8a8f96), lad = new THREE.Group(); for (const s of [-0.25, 0.25]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, BH + 0.5, 0.05), rail); r.position.set(s, 0, 0); lad.add(r); }
  for (let k = 0; k < 9; k++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.04), rail); r.position.y = -BH / 2 + 0.3 + k * 0.36; lad.add(r); } lad.position.set(hx, by + (BH + 0.5) / 2, hz - H + 0.12); scene.add(lad);
  const stash = room.pool.filter(k => k !== 'gascan'); for (let i = 0; i < 12; i++) I.add(pick(stash.length ? stash : ['crate']), hx + rand(-BW / 2 + 0.6, BW / 2 - 0.6), by + 0.02, hz + rand(-BD / 2 + 0.8, BD / 2 - 0.6), rand(0, 6));
  for (let i = 0; i < 22; i++) I.shard('stone', rand(0.05, 0.13), 0xb8b0a4, new THREE.Vector3(hx + rand(-0.8, 0.8), 0, hz + rand(-0.8, 0.8)), new CANNON.Vec3(), new THREE.Vector3(0, -1, 0), 2, 0.3);
  for (const m of marks) if (Math.abs(m.position.x - hx) < H + 0.4 && Math.abs(m.position.z - hz) < H + 0.4 && m.position.y < 0.1) m.visible = false;
  basement = { hx, hz, H, by, rect: [hx - BW / 2 + 0.35, hx + BW / 2 - 0.35, hz - BD / 2 + 0.35, hz + BD / 2 - 0.35], ladder: { x: hx, z: hz - H + 0.5 } };
  puff(new THREE.Vector3(hx, 0.1, hz), 0xc8c0b4, 14, 0.9, 0.3, 0.6); A.at(new THREE.Vector3(hx, 0, hz), () => { A.SFX.stone(1.4, 0.5); A.SFX.boom(); }); shake = Math.max(shake, 0.7);
  banner('Through the floor!'); addScore(150, new THREE.Vector3(hx, 0.3, hz), 'big'); emit('floor'); addStat('floors');
}
function updateFloor(dt, now) {
  if (!basement) return; const B = basement, inHole = Math.abs(player.x - B.hx) < B.H - 0.25 && Math.abs(player.z - B.hz) < B.H - 0.25;
  if (fall) { fall.v += 18 * dt * (fall.up ? -1 : 1); floorY += (fall.up ? 1 : -1) * Math.max(2, fall.up ? 3 : fall.v) * dt;
    if (!fall.up && floorY <= B.by) { floorY = B.by; fall = null; shake = Math.max(shake, 0.35); A.SFX.land?.('stone', 1); vibrate(80); }
    else if (fall?.up && floorY >= 0) { floorY = 0; fall = null; player.x = B.ladder.x; player.z = B.hz - B.H - 0.5; } return; }
  if (floorY === 0 && inHole) { fall = { v: 0 }; A.SFX.whoosh(true); }
  if (floorY < -0.5 && Math.hypot(player.x - B.ladder.x, player.z - B.ladder.z) < 0.55 && keys.KeyW) { fall = { v: 0, up: true }; toast('Climbing back up'); }
}
function playerRects() { return floorY < -0.5 && basement ? [basement.rect] : [room.bounds, ...(room.extra || [])]; }

// ---------- Storms indoors: rain, lightning flashes, thunder, and now and then the power goes
let storm = null;
function startStorm() {
  storm = null; if (!opts.storm || room.open || room.calm || OUTDOOR.has(opts.scene) || room.space) return;
  const amb = new THREE.AmbientLight(0xd8e0ff, 0); amb.userData.keep = true; scene.add(amb); storm = { amb, next: performance.now() + rand(4000, 9000), cut: 0, lights: null }; A.storm();
}
function updateStorm(now) {
  if (!storm || state !== 'play') return; const s = storm;
  if (now > s.next) { s.next = now + rand(9000, 20000); const near = Math.random() < 0.4;
    s.flashes = [now, now + 120, now + (near ? 260 : 400)]; flash(near ? 0.35 : 0.18); setTimeout(() => A.thunder(near), near ? 250 : rand(900, 2500));
    if (near && !s.cut && Math.random() < 0.55) setTimeout(() => powerCut(true), 300); }
  s.amb.intensity = (s.flashes || []).some(t => now > t && now < t + 70) ? (S.realistic ? 3 : 1.6) : 0;
  if (s.cut && now > s.cut) { s.cut = 0; powerCut(false); }
}
function powerCut(off) {
  const s = storm; if (!s) return;
  if (off) { s.lights = []; scene.traverse(o => { if (o.isLight && !o.userData.keep && o !== fireLight && o !== boomLight) { s.lights.push([o, o.intensity]); o.intensity *= o.isHemisphereLight ? 0.12 : 0.03; } if (o.isMesh && o.visible && o.material?.isMeshBasicMaterial && o.material.toneMapped === false && !o.material.transparent) { s.glow = s.glow || []; s.glow.push(o); o.visible = false; } }); // light panels and bulbs go dark too
    s.torch = new THREE.SpotLight(0xfff4e0, S.realistic ? 8 : 5, 14, 0.45, 0.5, 1); s.torch.userData.keep = true; s.torch.position.set(-0.1, 0.1, 0.25); s.torch.target.position.set(0, -0.15, -1); camera.add(s.torch, s.torch.target);
    s.cut = performance.now() + rand(7000, 11000); A.SFX.zap(0.8); banner('Power cut!'); emit('powercut'); }
  else { let k = 0; const back = () => { const on = k++ % 2 === 0 || k > 5; s.lights.forEach(([o, i]) => { o.intensity = on ? i : i * 0.03; }); (s.glow || []).forEach(m => { m.visible = on && !m.userData.broken; }); if (k <= 5) setTimeout(back, 90 + Math.random() * 120); else { camera.remove(s.torch, s.torch.target); s.lights = null; s.glow = null; } }; back(); }
}
// ---------- Weapons meet fire: balls that pass through flames catch and carry them, thrown burning things light what they land
// on, and the leaf blower fans a fire along
let hot = [];
function heatBody(body, r) {
  const h = hot.find(q => q.body === body); if (h) { h.until = performance.now() + 8000; return; }
  const s = volFire() ? makeFlame(r * 2.6, r * 4.2, r * 2.6, { steps: 9 }) : new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })); scene.add(s);
  hot.push({ body, r, s, until: performance.now() + 8000 }); A.at(body.position, () => A.SFX.whoosh(false));
}
function updateHot(now) {
  if (fires.length) for (const [b, r] of wrecks.map(w => [w.body, room.open ? 0.9 : 0.45]).concat(balls.map(b => [b.body, b.body.shapes[0].radius || 0.14])))
    for (const f of fires) if (firePos(f).distanceTo(b.position) < r + (f.furn ? 0.9 : 0.5)) { heatBody(b, r); break; }
  hot = hot.filter(h => {
    if (now > h.until || !h.body.world) { scene.remove(h.s); h.s.material.dispose(); return false; }
    const p = h.body.position, k = h.r * 2.4 * (0.85 + 0.2 * Math.sin(now * 0.02)), fl = h.s.userData.flame; if (fl) { const v = h.body.velocity; h.s.position.set(p.x, p.y - h.r * 0.9, p.z); fl.update(now / 1000, 1, lens, v.x * 0.1, v.z * 0.1); } else { h.s.scale.set(k * 0.8, k * 1.3, 1); h.s.position.set(p.x, p.y + h.r * 0.5, p.z); }
    for (const it of I.list) if (!it.fire && burnable(it) && it.body.position.distanceTo(p) < h.r + 0.45) ignite(it);
    for (const fu of room.furniture) if (!fu.dead && !fu.fire && fu.parts[0].position.distanceTo(p) < h.r + 0.9) ignite(fu, true);
    return true; });
  for (const f of fires) if (!f.furn && f.tg.thrown) for (const it of I.list) if (!it.fire && burnable(it) && it.body.position.distanceTo(f.tg.body.position) < 1.1) ignite(it); // a flaming throw lights what it lands in
}
function fanFire(o, f, dt) { // the leaf blower makes flames jump downwind
  for (const fi of fires) { const p = firePos(fi), v = p.clone().sub(o), d = v.length(); if (d > 6 || v.normalize().dot(f) < 0.85) continue;
    fi.size = Math.min(fi.furn ? 1.1 : 1, fi.size * (1 + dt * 0.4));
    if (Math.random() < dt * 2) { const ahead = p.clone().addScaledVector(f, 1.2); for (const it of I.list) if (!it.fire && burnable(it) && it.body.position.distanceTo(ahead) < 1) ignite(it);
      for (const fu of room.furniture) if (!fu.dead && !fu.fire && fu.parts[0].position.distanceTo(ahead) < 1.4) ignite(fu, true); } }
}

// ---------- Build & smash: draw a domino line by looking along the floor (key 1 starts and stops)
let drawDom = null;
function toggleDraw() {
  if (drawDom) { toast(drawDom.n ? `${drawDom.n} dominoes. Knock the first one over` : 'No dominoes laid'); drawDom = null; return; }
  drawDom = { last: null, n: 0 }; toast('Look along the floor to lay dominoes. Press 1 again to finish');
}
function updateDraw() {
  if (!drawDom || state !== 'play' || paused) return;
  const h = surfaceHit(camera.getWorldPosition(new THREE.Vector3()), camera.getWorldDirection(new THREE.Vector3()), 8); if (!h || h.normal.y < 0.8) return;
  const p = h.point, L = drawDom.last; if (!L) { drawDom.last = { x: p.x, y: p.y, z: p.z }; return; }
  const dx = p.x - L.x, dz = p.z - L.z, d = Math.hypot(dx, dz); if (d < 0.3) return; if (d > 1.5) { drawDom.last = { x: p.x, y: p.y, z: p.z }; return; } // jumped: start a new line there
  const a = Math.atan2(dx, dz), steps = Math.floor(d / 0.3);
  for (let k = 1; k <= steps; k++) { const x = L.x + dx / d * 0.3 * k, z = L.z + dz / d * 0.3 * k;
    if (room.obstacles.some(([x1, x2, z1, z2]) => x > x1 && x < x2 && z > z1 && z < z2)) continue;
    const it = I.add('domino', x, p.y, z, a); it.body.sleep(); it.born = performance.now(); drawDom.n++; drawDom.last = { x, y: p.y, z }; }
  A.SFX.wood(0.12, 1.7); if (drawDom.n >= 150) toggleDraw();
}

// ---------- Rooms that react: smoke alarms then sprinklers when a fire takes hold; car alarms set each other off
let smoke = null;
function updateSprinklers(dt, now) {
  if (room.open || OUTDOOR.has(opts.scene) || room.space || room.zen) return;
  if (!smoke && fires.some(f => f.t > 3)) { smoke = { t0: now, beep: 0, on: 0 }; toast('Smoke alarm!'); }
  if (!smoke) return;
  if (now > smoke.beep && !smoke.on) { smoke.beep = now + 1700; A.smokeBeep(); }
  if (!smoke.on && now - smoke.t0 > 6000) { smoke.on = now; banner('Sprinklers!'); smoke.hiss = A.loopAt('rain', null, 0.55, 1.25); emit('sprinkler'); }
  if (smoke.on) {
    if ((smoke.dropT = (smoke.dropT || 0) - dt) < 0) { smoke.dropT = 0.05; const [x1, x2, z1, z2] = room.bounds; for (let i = 0; i < 4; i++) puff(new THREE.Vector3(rand(x1, x2), 2.7, rand(z1, z2)), 0xa8d0f0, 1, 0.05, 0, 0.7, 0.45, new THREE.Vector3(0, -7, 0)); }
    for (const f of fires) if (f.t > 0.5 && Math.random() < dt * 0.9) { f.out = true; puff(firePos(f).clone().add({ x: 0, y: 0.3, z: 0 }), 0xe8e8ec, 3, 0.5, 0.8, 0.5, 1.4); }
    if (now - smoke.on > 12000) stopSprinklers();
  }
}
// how wet the floor is: sprinklers and rain soak it, then it dries. Also decides whether the mirror image is worth drawing
let wet = 0;
function updateWet(dt) {
  if (!S.realistic) return; const rain = room.day ? room.day.rain : smoke?.on ? 1 : 0; wet = Math.max(0, Math.min(1, room.day ? Math.max(rain, wet - dt / 60) : wet + (rain ? dt / 9 : -dt / 45)));
  WET.uWet.value = wet; WET.uRain.value = rain; const M = S.mirror; const close = (m, r) => Math.hypot(m.position.x - player.x, m.position.z - player.z) < r; M.hide = [pivot, arms?.group]; M.far = room.open ? 75 : 80;
  M.on = !vr.on && floorY === 0 && (wet > 0.05 && (room.shine >= 0 || room.day) || room.shine > 0 || !!room.zen || !room.open && (spills.some(p => close(p.m, 3)) || pipes.some(P => close(P.puddle, 6))));
}
function stopSprinklers() { smoke?.hiss?.stop(); smoke = null; }
let cityAlarms = [];
function cityAlarm(c, depth = 0) { // a parked car in the open city starts wailing, and the ones parked nearby join in
  const now = performance.now(); if (c.ai || c === driving || c.dead || (c.alarmUntil || 0) > now) return;
  c.alarmUntil = now + 9000; cityAlarms.push({ c, until: c.alarmUntil, sound: A.loopAt('alarm', c.body.position, 0.45, rand(0.95, 1.08)) }); addHeat(5); emit('alarm');
  if (depth < 2) for (const o of cars) if (o !== c && !o.ai && !o.dead && o !== driving && o.body.position.distanceTo(c.body.position) < 14) setTimeout(() => state === 'play' && cityAlarm(o, depth + 1), rand(500, 1500)); // two rings out, not the whole city
}
function updateCityAlarms(now) { cityAlarms = cityAlarms.filter(a => { if (now > a.until || a.c.dead) { a.sound?.stop(); return false; } return true; }); }

// ---------- Pets: a cat or a dog that wanders, hides from crashes, and likes being petted (E). Nothing can hurt it
let pet = null;
function makePet(kind) {
  const dog = kind === 'dog', fur = S.mat('fabric', dog ? pick([0xc89a5a, 0x3a2a20, 0xe8e0d0, 0x8a6a4a]) : pick([0xe0a050, 0x3a3a3e, 0xd8d4cc, 0x9a7a5a])), dark = S.mat('plastic', 0x15151a), pink = S.mat('plastic', 0xd88a8a);
  const g = new THREE.Group(), s = dog ? 1.45 : 1, ball = (r, mat, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; return o; };
  const body = ball(0.11 * s, fur, 0, 0.2 * s, 0, 1, 0.85, 1.9); g.add(body);
  const head = new THREE.Group(); head.position.set(0, 0.3 * s, 0.2 * s); g.add(head); head.add(ball(0.085 * s, fur, 0, 0, 0));
  if (dog) { head.add(ball(0.05 * s, fur, 0, -0.02 * s, 0.08 * s, 1, 0.8, 1.3)); head.add(ball(0.018 * s, dark, 0, -0.005 * s, 0.14 * s)); for (const x of [-1, 1]) head.add(ball(0.035 * s, fur, x * 0.075 * s, -0.01 * s, -0.01 * s, 0.5, 1.4, 1)); }
  else { head.add(ball(0.012, pink, 0, -0.015, 0.083)); for (const x of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.06, 4), fur); e.position.set(x * 0.045, 0.07, 0); head.add(e); } }
  for (const x of [-1, 1]) head.add(ball(0.013 * s, dark, x * 0.035 * s, 0.02 * s, 0.072 * s));
  const legs = []; for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) { const p = new THREE.Group(); p.position.set(x * 0.06 * s, 0.17 * s, z * 0.13 * s); const l = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * s, 0.02 * s, 0.17 * s, 8), fur); l.position.y = -0.085 * s; l.castShadow = true; p.add(l); g.add(p); legs.push(p); }
  const tail = new THREE.Group(); tail.position.set(0, 0.24 * s, -0.2 * s); const tl = new THREE.Mesh(new THREE.CylinderGeometry(0.015 * s, 0.022 * s, dog ? 0.14 : 0.26, 8), fur); tl.position.y = (dog ? 0.07 : 0.13); tail.add(tl); tail.rotation.x = dog ? -0.6 : -0.3; g.add(tail);
  g.traverse(o => { if (o.isMesh) S.outline(o, 1.06); });
  return { g, head, legs, tail, dog, sp: dog ? 1.3 : 0.9 };
}
function spawnPet() {
  pet = null; if (!opts.pet || opts.pet === 'none' || room.open || room.space || opts.scene === 'tinytown') return;
  const m = makePet(opts.pet), spot = freeSpot(1.5, 0.4) || { x: room.start.x + 1, z: room.start.z - 1 }; m.g.position.set(spot.x, 0, spot.z); scene.add(m.g);
  pet = { ...m, x: spot.x, z: spot.z, yaw: 0, mode: 'idle', until: performance.now() + 1500, tx: spot.x, tz: spot.z, phase: 0, happy: 0, sound: null };
}
const petBlocked = (x, z, hide) => { const [x1, x2, z1, z2] = room.bounds; if (x < x1 || x > x2 || z < z1 || z > z2) return true; return room.obstacles.some(o => o !== hide && x > o[0] - 0.1 && x < o[1] + 0.1 && z > o[2] - 0.1 && z < o[3] + 0.1); };
function petScare(p) {
  if (!pet || pet.mode === 'hide' || floorY < -0.5) return; const d = Math.hypot(p.x - pet.x, p.z - pet.z); if (d > 4.5) return;
  const tables = room.furniture.filter(f => !f.dead && f.name === 'table' && f.obstacle).sort((a, b) => Math.hypot(a.parts[0].position.x - pet.x, a.parts[0].position.z - pet.z) - Math.hypot(b.parts[0].position.x - pet.x, b.parts[0].position.z - pet.z));
  const t = tables[0]; if (t && Math.hypot(t.parts[0].position.x - pet.x, t.parts[0].position.z - pet.z) < 7) { pet.mode = 'run'; pet.hide = t; pet.tx = t.parts[0].position.x; pet.tz = t.parts[0].position.z; }
  else { const a = Math.atan2(pet.x - p.x, pet.z - p.z); pet.mode = 'run'; pet.hide = null; pet.tx = pet.x + Math.sin(a) * 3; pet.tz = pet.z + Math.cos(a) * 3; }
  pet.until = performance.now() + 7000; if (Math.random() < 0.6) A.at(new THREE.Vector3(pet.x, 0.3, pet.z), () => A.play(pet.dog ? 'bark' : 'meow', pet.dog ? 0.6 : 0.5, pet.dog ? 1 : 1.15));
}
function petPet() {
  if (!pet || Math.hypot(player.x - pet.x, player.z - pet.z) > 1.4 || floorY < -0.5) return false;
  pet.happy = performance.now() + 2500; pet.mode = 'idle'; pet.until = pet.happy; popup('♥', { x: pet.x, y: 0.7, z: pet.z }, 'small'); addStat('pets'); emit('pet'); vibrate(20);
  A.at(new THREE.Vector3(pet.x, 0.3, pet.z), () => pet.dog ? A.play('bark', 0.35, 1.2) : (pet.sound = A.loopAt('purr', new THREE.Vector3(pet.x, 0.3, pet.z), 0.5)));
  if (pet.sound) { const s = pet.sound; setTimeout(() => s.stop(), 2200); pet.sound = null; } return true;
}
function updatePet(dt, now) {
  if (!pet) return; const P = pet;
  if (P.mode === 'idle' && now > P.until) { // pick somewhere to go: often toward you, otherwise anywhere free
    let tx, tz; for (let i = 0; i < 12; i++) { if (Math.random() < 0.35) { tx = player.x + rand(-1.2, 1.2); tz = player.z + rand(-1.2, 1.2); } else { const s = freeSpot(0, 0.3); if (!s) continue; tx = s.x; tz = s.z; } if (!petBlocked(tx, tz)) break; }
    if (tx != null) { P.tx = tx; P.tz = tz; P.mode = 'walk'; } P.until = now + 9000; }
  const moving = P.mode === 'walk' || P.mode === 'run';
  if (moving) { const dx = P.tx - P.x, dz = P.tz - P.z, d = Math.hypot(dx, dz), sp = P.sp * (P.mode === 'run' ? 2.4 : 1);
    if (d < 0.15 || now > P.until) { if (P.mode === 'run' && P.hide) { P.mode = 'hide'; P.until = now + rand(4000, 6500); } else { P.mode = 'idle'; P.until = now + rand(1500, 4500); } }
    else { const want = Math.atan2(dx, dz); let da = want - P.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); P.yaw += Math.max(-6 * dt, Math.min(6 * dt, da));
      const nx = P.x + Math.sin(P.yaw) * sp * dt, nz = P.z + Math.cos(P.yaw) * sp * dt;
      if (!petBlocked(nx, nz, P.mode === 'run' ? P.hide?.obstacle : null)) { P.x = nx; P.z = nz; } else { P.mode = 'idle'; P.until = now + 600; } } }
  if (P.mode === 'hide' && now > P.until) { P.mode = 'idle'; P.until = now + 800; }
  const run = P.mode === 'run', near = Math.hypot(player.x - P.x, player.z - P.z) < 3.2, to = (k, v, r) => P[k] = (P[k] || 0) + (v - (P[k] || 0)) * Math.min(1, dt * r);
  if (moving) P.still = now; const gait = to('gait', moving ? run ? 1.5 : 1 : 0, 9), sit = to('sit', P.mode === 'idle' && now - (P.still || 0) > 1100 ? 1 : 0, 5), duck = to('duck', P.mode === 'hide' ? 1 : 0, 8), s = P.dog ? 1.45 : 1; P.phase += dt * (run ? 22 : 11) * Math.min(1, gait * 2);
  P.legs.forEach((l, i) => { l.rotation.x = Math.sin(P.phase + (run ? (i < 2 ? 0 : 2.4) + i * 0.25 : i === 0 || i === 3 ? 0 : Math.PI)) * 0.55 * gait + sit * (i < 2 ? 0.42 : -1.15); }); // a trot in diagonal pairs, a gallop front then back
  const happy = now < P.happy;
  P.g.position.set(P.x, Math.abs(Math.sin(P.phase)) * 0.018 * gait * gait - 0.035 * s * sit, P.z); P.g.rotation.set(-0.42 * sit + (run ? Math.sin(P.phase + 0.8) * 0.1 : 0), P.yaw, 0, 'YXZ'); P.g.scale.y = 1 - 0.4 * duck + Math.sin(now * (run ? 0.012 : 0.004)) * 0.012;
  P.tail.rotation.z = P.dog ? Math.sin(now * (happy ? 0.03 : 0.008)) * (happy ? 0.8 : 0.3) : Math.sin(now * 0.002) * 0.4;
  let look = near && !run ? Math.atan2(player.x - P.x, player.z - P.z) - P.yaw : Math.sin(now * 0.0007) * 0.5 * (moving ? 0.2 : 1); look = Math.atan2(Math.sin(look), Math.cos(look)); P.head.rotation.order = 'YXZ';
  P.head.rotation.y = to('look', Math.abs(look) > 1.9 ? 0 : Math.max(-1.1, Math.min(1.1, look)), 5); P.head.rotation.x = to('nod', P.mode === 'hide' ? 0.4 : (happy ? -0.2 : near ? -0.35 : Math.sin(now * 0.001) * 0.1) + 0.42 * sit, 5); // it looks up at you when you're close
}

// ---------- Silly physics: bouncy everything, big chunks, cartoon noises (lobby toggle)
function sillySound() { const k = pick(['boing', 'boing', 'whistle', 'honk', 'pop']); A.SILLY[k](); }

// ---------- Zen garden: rake the sand with the broom, feed the koi, ring the chimes
let zen = null;
function setupZen() {
  zen = null; if (!room.zen) return; const Z = room.zenParts; if (!Z) return;
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); const tex = new THREE.CanvasTexture(c);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(Z.W, Z.D), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); plane.rotation.x = -Math.PI / 2; plane.position.y = 0.004; scene.add(plane);
  const fish = []; for (let i = 0; i < 5; i++) { const f = new THREE.Group(), col = pick([0xf07a20, 0xf8f4ec, 0xe84a2a, 0xf0c040]); const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), S.mat('paint', col)); b.scale.set(0.6, 0.4, 1.6); f.add(b); const t = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.08, 6), S.mat('paint', col)); t.rotation.x = -Math.PI / 2; t.position.z = -0.12; f.add(t); f.position.y = -0.005; scene.add(f); fish.push({ f, a: rand(0, 6.28), r: rand(0.4, 1.3), sp: rand(0.25, 0.5) * (Math.random() < 0.5 ? -1 : 1), food: null }); }
  zen = { Z, g, tex, plane, fish, last: null, chimeSwing: 0, food: [] };
}
function rakeSand(dt) {
  if (!zen || W.tool !== 'broom' || !mouseHeld || state !== 'play' || paused) { if (zen) zen.last = null; return; }
  const h = surfaceHit(camera.getWorldPosition(new THREE.Vector3()), camera.getWorldDirection(new THREE.Vector3()), 4); if (!h || h.normal.y < 0.8) return;
  const Z = zen.Z, u = (h.point.x + Z.W / 2) / Z.W * 1024, v = (h.point.z + Z.D / 2) / Z.D * 1024, L = zen.last; zen.last = { u, v };
  if (!L || Math.hypot(u - L.u, v - L.v) < 1) return; const g = zen.g, nx = -(v - L.v), ny = u - L.u, n = Math.hypot(nx, ny) || 1;
  g.lineCap = 'round'; for (let k = -2; k <= 2; k++) { const ox = nx / n * k * 7, oy = ny / n * k * 7; g.strokeStyle = 'rgba(110,95,70,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(L.u + ox, L.v + oy); g.lineTo(u + ox, v + oy); g.stroke(); g.strokeStyle = 'rgba(250,244,228,.35)'; g.lineWidth = 2; g.beginPath(); g.moveTo(L.u + ox + 2, L.v + oy + 2); g.lineTo(u + ox + 2, v + oy + 2); g.stroke(); }
  zen.tex.needsUpdate = true; if ((zen.raked = (zen.raked || 0) + Math.hypot(u - L.u, v - L.v)) > 60) { zen.raked = 0; emit('rake'); } if (Math.random() < dt * 6) A.at(h.point, () => A.SFX.sweep?.(0.15));
}
function feedKoi() {
  if (!zen) return false; const P = zen.Z.pond, d = Math.hypot(player.x - P.x, player.z - P.z); if (d > P.r + 1.6) return false;
  for (let i = 0; i < 6; i++) { const a = rand(0, 6.28), r = rand(0, P.r * 0.6), x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r; const m = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), S.mat('paint', 0xc89a5a)); m.position.set(x, 0.015, z); scene.add(m); zen.food.push({ m, t: performance.now() + 8000 }); }
  zen.fish.forEach(f => { f.food = zen.food[Math.floor(Math.random() * zen.food.length)]; });
  popup('Feeding time', { x: P.x, y: 0.6, z: P.z }, 'small'); A.at(new THREE.Vector3(P.x, 0, P.z), () => A.SFX.splash?.(0.2)); emit('koi'); return true;
}
function ringChimes() {
  if (!zen) return; const C = zen.Z.chimes, o = camera.getWorldPosition(new THREE.Vector3()), v = C.pos.clone().sub(o); if (v.length() > 2.6 || v.normalize().dot(camera.getWorldDirection(new THREE.Vector3())) < 0.75) return;
  zen.chimeSwing = 1; for (let k = 0; k < 5; k++) setTimeout(() => A.chime(rand(0.04, 0.08)), k * rand(60, 160)); emit('chimes');
}
function updateZen(dt, now) {
  if (!zen) return; rakeSand(dt); const P = zen.Z.pond;
  zen.food = zen.food.filter(f => { if (now > f.t || f.eaten) { scene.remove(f.m); return false; } return true; });
  for (const F of zen.fish) {
    if (F.food && !F.food.eaten && zen.food.includes(F.food)) { const p = F.food.m.position, dx = p.x - F.f.position.x, dz = p.z - F.f.position.z, d = Math.hypot(dx, dz);
      if (d < 0.06) { F.food.eaten = true; A.at(p, () => A.SFX.splash?.(0.08)); F.food = null; } else { const s = Math.min(d, dt * 0.7); F.f.position.x += dx / d * s; F.f.position.z += dz / d * s; F.f.rotation.y = Math.atan2(dx, dz); } continue; }
    F.a += F.sp * dt / F.r; const x = P.x + Math.cos(F.a) * F.r, z = P.z + Math.sin(F.a) * F.r; F.f.rotation.y = Math.atan2(x - F.f.position.x, z - F.f.position.z) || F.f.rotation.y; F.f.position.set(x, -0.005, z);
    F.f.children[1].rotation.y = Math.sin(now * 0.012 + F.r * 5) * 0.4; }
  const C = zen.Z.chimes; zen.chimeSwing *= Math.pow(0.4, dt); C.tubes.forEach((t, i) => { t.rotation.z = Math.sin(now * 0.004 + i) * (0.05 + zen.chimeSwing * 0.35); });
}

// ---------- Scrapyard: whatever the press flattens comes out as a scrap cube, stacked beside it
function makeCube(P) {
  const n = P.count || 0, car = P.car; P.count = 0; P.car = null; if (!n && !car) return;
  for (let i = I.chunks.length - 1; i >= 0; i--) { const c = I.chunks[i], q = c.body.position; if (Math.abs(q.x - P.x) < P.w / 2 + 0.1 && Math.abs(q.z - P.z) < P.d / 2 + 0.1) { world.removeBody(c.body); scene.remove(c.mesh); I.chunks.splice(i, 1); } }
  if (car) { for (const it of I.list.slice()) if (!it.dead && it.group === car.group) I.remove(it);
    P.respawn = true; } // a fresh car rolls in once the press is back up
  const k = (P.cubes = (P.cubes || 0) + 1) - 1, s = car ? 0.95 : Math.min(0.75, 0.4 + n * 0.05), x = P.x + P.w / 2 + 1.3 + (k % 2) * 1.05, z = P.z - 1.6 + (Math.floor(k / 2) % 4) * 1.05, y = Math.floor(k / 8) * 1.0;
  const cube = I.add('scrapcube', x, y, z, rand(-0.2, 0.2), { s }), pts = 60 + n * 25 + (car ? 200 : 0);
  addScore(pts, cube.body.position, 'big'); popup('Scrap cube!', { x, y: y + 1.2, z }, 'small'); addStat('cubes'); emit('cube');
  A.at(cube.body.position, () => { A.SFX.metal(1, 0.55); A.SFX.metalfall?.(0.6); }); puff(new THREE.Vector3(x, 0.3, z), 0x8a8478, 5, 0.5, 0.2, 0.5);
}
// ---------- Room stories: an intro line, three side jobs, one timed event and one thing only that room has
let story = null, strikes = [], frenzyUntil = 0, dimmed = null;
const fwdP = (d = 1.5) => camera.getWorldPosition(new THREE.Vector3()).addScaledVector(camera.getWorldDirection(new THREE.Vector3()), d);
function wallSpot(len, depth, avoid = []) { // somewhere along a wall with nothing in the way; ry turns a fixture to face the room
  const [x1, x2, z1, z2] = room.bounds, out = [], free = (cx, cz, hw, hd) => cx - hw > x1 - 0.45 && cx + hw < x2 + 0.45 && cz - hd > z1 - 0.45 && cz + hd < z2 + 0.45
    && !room.obstacles.some(([a, b, c, d]) => cx + hw > a && cx - hw < b && cz + hd > c && cz - hd < d) && !avoid.some(p => Math.hypot(p.x - cx, p.z - cz) < 1.5)
    && !I.list.some(i => !i.dead && Math.abs(i.body.position.x - cx) < hw + 0.2 && Math.abs(i.body.position.z - cz) < hd + 0.2) && Math.hypot(cx - room.start.x, cz - room.start.z) > 1.5;
  for (let t = 0.15; t < 0.9; t += 0.07) {
    const zx = z1 + (z2 - z1) * t, xz = x1 + (x2 - x1) * t;
    out.push({ x: x1 - 0.4 + depth / 2, z: zx, ry: Math.PI / 2, hw: depth / 2, hd: len / 2 }, { x: x2 + 0.4 - depth / 2, z: zx, ry: -Math.PI / 2, hw: depth / 2, hd: len / 2 }, { x: xz, z: z1 - 0.4 + depth / 2, ry: 0, hw: len / 2, hd: depth / 2 });
  }
  return out.sort(() => Math.random() - 0.5).find(s => free(s.x, s.z, s.hw, s.hd)) || null;
}
function fixture(w, h, d, color, kind, s, y = h / 2) { // a static box placed at a wall spot, solid to the player
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), S.mat(kind, color)); m.position.set(s.x, y, s.z); m.rotation.y = s.ry; m.castShadow = m.receiveShadow = true; scene.add(m); S.outline(m, 1.02);
  const b = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)), position: new CANNON.Vec3(s.x, y, s.z) }); b.quaternion.setFromEuler(0, s.ry, 0); world.addBody(b); m.userData.body = b;
  room.obstacles.push([s.x - s.hw, s.x + s.hw, s.z - s.hd, s.z + s.hd]); return m;
}
function label(text, w, h, bg, fg) { return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textTex(text, bg, fg), transparent: true })); }
function textTex(text, bg, fg) { const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 256, 96); g.fillStyle = fg; g.font = 'bold 40px Rubik, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 50); return new THREE.CanvasTexture(c); }
function strikeFixtures() { // a swing also lands on room fixtures that aren't items: the punching bag, the piano, the kiln...
  if (!strikes.length || state !== 'play') return; const o = camera.getWorldPosition(new THREE.Vector3()), f = camera.getWorldDirection(new THREE.Vector3()), reach = (CW.reach || 1.4) + 0.5;
  for (const s of strikes) { if (s.off) continue; const v = s.pos.clone().sub(o), d = v.length(); if (d < reach + (s.r || 0.3) && v.normalize().dot(f) > 0.72) { s.hit(f.clone()); vibrate(25); } }
}
function dimLights(k) { if (!dimmed) { dimmed = []; scene.traverse(o => { if (o.isLight && !o.userData.keep) dimmed.push([o, o.intensity]); }); } dimmed.forEach(([o, i]) => { o.intensity = i * k; }); if (k === 1) dimmed = null; }
function alertBar(text, frac) { if (vr.on) vr.alert = text || ''; const a = $('alert'); if (!text) { a.classList.add('hidden'); return; } a.classList.remove('hidden'); $('alertText').textContent = text; $('alertFill').style.width = Math.max(0, Math.min(1, frac)) * 100 + '%'; }
function startStory() {
  story = null; strikes = []; frenzyUntil = 0; dimmed = null; alertBar(null); $('jobs').classList.add('hidden');
  const J = job(), D = J ? { ...STORIES[opts.scene], intro: J.brief, jobs: J.goals } : STORIES[opts.scene]; if (!D) return;
  story = { def: D, jobs: D.jobs.map(j => ({ ...j, n: 0, done: false, failed: false })), evAt: performance.now() + (D.event ? D.event.at * 1000 : Infinity), ev: null, all: false, t0: performance.now(), d: {} };
  try { D.setup?.(story.d); } catch (e) { console.warn('story setup', e); }
  $('introName').textContent = SCENES[opts.scene].name; $('introText').textContent = D.intro; const el = $('intro'); el.classList.remove('hidden', 'fade'); void el.offsetWidth;
  setTimeout(() => el.classList.add('fade'), 4200); if (vr.on) vrBanner(D.intro, 5000); setTimeout(() => el.classList.add('hidden'), 5200); renderJobs();
}
function renderJobs() { if (!story) return; $('jobs').innerHTML = `<div class="lbl">${job() ? 'The job' : 'Side jobs'}</div>` + story.jobs.map(j => `<div class="job${j.done ? ' done' : j.failed ? ' failed' : ''}">${j.done ? '✓' : j.failed ? '✗' : '○'} ${j.text}${j.need > 1 && !j.done && !j.failed ? ` <b>${Math.min(j.n, j.need)}/${j.need}</b>` : ''}</div>`).join(''); $('jobs').classList.remove('hidden'); }
function jobDone(j) { j.done = true; addScore(150, fwdP(), 'big'); banner('Job done!'); A.SFX.unlock(); addStat('jobs'); }
function storyEmit(ev, d) {
  if (!story || state !== 'play') return; let ch = false;
  if (story.ev && !story.ev.over) story.def.event.on?.(ev, d, story.ev);
  for (const j of story.jobs) { if (j.done || j.failed || j.ev !== ev || (j.test && !j.test(d, story.d))) continue; if (j.avoid) { failJob(j); continue; }
    j.n = j.max ? Math.max(j.n, d.n || 0) : j.n + (j.sum ? (d.n || 0) : 1); ch = true; if (j.n >= j.need) jobDone(j); }
  if (ch) checkJobs();
}
function failJob(id) { const j = story?.jobs.find(q => q === id || q.id === id); if (j && !j.done && !j.failed) { j.failed = true; toast('Goal lost: ' + j.text); renderJobs(); } }
function passJob(id) { const j = story?.jobs.find(q => q.id === id); if (j && !j.done && !j.failed) { j.n = j.need; jobDone(j); checkJobs(); } }
function checkJobs() { renderJobs(); if (job()) { if (!story.all && story.jobs.every(j => j.done || j.avoid)) { story.all = true; setTimeout(wrapUp, 60); } return; } if (!story.all && story.jobs.every(j => j.done)) { story.all = true; setTimeout(() => { if (state === 'play') { banner('Room complete!'); addScore(300, fwdP(), 'big'); addStat('roomsDone'); A.SFX.unlock(); if (!save.done[opts.scene]) { save.done[opts.scene] = true; persist(); toast(`Unlocked: the disco version of ${SCENES[opts.scene].name}`); } } }, 1400); } }
function updateStory(dt, now) {
  if (!story || state !== 'play' || paused) return; const D = story.def;
  try { D.update?.(dt, now, story.d); } catch (e) { console.warn('story update', e); }
  if (!D.event) return;
  if (!story.ev && now > story.evAt) { story.ev = { t0: now, d: {} }; D.event.start?.(story.ev); }
  const E = story.ev; if (!E || E.over) return;
  const r = D.event.update?.(dt, now, E); if (r === 'end' || (D.event.dur && now - E.t0 > D.event.dur * 1000)) { E.over = true; D.event.end?.(E); alertBar(null); }
}
function endStory() { if (story?.ev && !story.ev.over) { story.ev.over = true; try { story.def.event.end?.(story.ev, true); } catch (e) {} } story?.def.stop?.(story.d); story = null; strikes = []; alertBar(null); $('jobs').classList.add('hidden'); $('intro').classList.add('hidden'); if (dimmed) dimLights(1); }
const hiddenSpot = () => { const [x1, x2, z1, z2] = room.bounds; for (let i = 0; i < 30; i++) { const x = Math.random() < 0.5 ? x1 + 0.2 : x2 - 0.2, z = rand(z1 + 0.3, z2 - 0.3); if (!room.obstacles.some(([a, b, c, d]) => x > a - 0.3 && x < b + 0.3 && z > c - 0.3 && z < d + 0.3) && Math.hypot(x - room.start.x, z - room.start.z) > 3) return { x, z }; } return freeSpot(2, 0.4); };
function ensure(key, n) { // top a room up so a side job can always be finished
  let have = I.list.filter(i => !i.dead && i.key === key).length; const slots = room.slots.filter(s => s.k === 'table' || s.k === 'shelf').sort(() => Math.random() - 0.5);
  for (const s of slots) { if (have >= n) break; if (I.list.some(i => !i.dead && Math.hypot(i.body.position.x - s.x, i.body.position.z - s.z) < 0.3 && Math.abs(i.body.position.y - s.y) < 0.4)) continue; I.add(key, s.x, s.y, s.z, rand(0, 6)).body.sleep(); have++; }
  while (have < n) { const f = freeSpot(1.5, 0.4); if (!f) break; I.add(key, f.x, 0, f.z, rand(0, 6)).body.sleep(); have++; }
}
const timeLeftIn = (E, secs, now) => Math.max(0, secs - (now - E.t0) / 1000);

const STORIES = {
  classic: {
    intro: 'Two minutes in a room full of things bought to be broken. Nobody is watching. Go.',
    jobs: [{ id: 'high', text: 'Break 6 things up high', ev: 'break', need: 6, test: d => d.p && d.p.y > 1.05 },
      { id: 'combo', text: 'Land a 10-hit combo', ev: 'combo', need: 10, max: true },
      { id: 'throw', text: 'Break 3 things with throws', ev: 'break', need: 3, test: d => d.thrown }],
    setup(d) { // a punching bag on a chain from the ceiling
      const s = freeSpot(2.2, 0.9) || { x: 2.5, z: 5 }, top = 3.5, anchor = new CANNON.Body({ mass: 0, position: new CANNON.Vec3(s.x, top, s.z) }); world.addBody(anchor);
      const body = new CANNON.Body({ mass: 30, shape: new CANNON.Cylinder(0.22, 0.22, 1.1, 10), position: new CANNON.Vec3(s.x, top - 1.6, s.z), angularDamping: 0.6, linearDamping: 0.15 }); world.addBody(body);
      const con = new CANNON.DistanceConstraint(body, anchor, 1.6); world.addConstraint(con);
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 18), S.mat('fabric', 0x8a1a1a)); mesh.castShadow = true; scene.add(mesh); S.outline(mesh, 1.04);
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 5), S.mat('metal', 0x888888)); scene.add(chain);
      d.bag = { body, mesh, chain, top, x: s.x, z: s.z, hits: 0 }; room.obstacles.push([s.x - 0.3, s.x + 0.3, s.z - 0.3, s.z + 0.3]);
      strikes.push({ get pos() { return new THREE.Vector3(body.position.x, body.position.y, body.position.z); }, r: 0.35, hit(f) {
        body.velocity.x += f.x * 3.5 * (CW.power || 1); body.velocity.z += f.z * 3.5 * (CW.power || 1); d.bag.hits++; popup(String(d.bag.hits), { x: body.position.x, y: body.position.y + 0.8, z: body.position.z }, 'small');
        A.at(body.position, () => A.play('bag', 0.9, 0.9)); addScore(3, body.position, 'small'); bumpCombo(); emit('bag', { n: d.bag.hits }); } });
    },
    update(dt, now, d) { const B = d.bag; if (!B) return; const p = B.body.position; B.mesh.position.set(p.x, p.y, p.z); B.mesh.quaternion.set(B.body.quaternion.x, B.body.quaternion.y, B.body.quaternion.z, B.body.quaternion.w);
      const a = new THREE.Vector3(B.x, B.top, B.z), q = new THREE.Vector3(p.x, p.y + 0.55, p.z); B.chain.position.copy(a).lerp(q, 0.5); B.chain.scale.y = a.distanceTo(q); B.chain.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(q).normalize()); },
    event: { at: 45, dur: 24, start(E) { E.d.flick = 1.2; A.SFX.zap(0.6); toast('The lights are going...'); },
      update(dt, now, E) { if (E.d.flick > 0) { E.d.flick -= dt; dimLights(Math.random() < 0.5 ? 0.15 : 1); if (E.d.flick <= 0) { dimLights(1); frenzyUntil = now + 20000; banner('FRENZY! Double points'); A.SFX.rage(); } return; }
        alertBar('Frenzy: double points', (frenzyUntil - now) / 20000); },
      end() { frenzyUntil = 0; dimLights(1); } },
  },
  abandoned: {
    intro: 'An empty block due for demolition next week. Somebody hid their stash in here.',
    jobs: [{ id: 'radios', text: 'Find and smash the 3 hidden radios', ev: 'break', need: 3, test: d => d.it?.tag === 'hidden' },
      { id: 'tvs', text: 'Smash 4 old TVs', ev: 'break', need: 4, test: d => ['tv', 'crt', 'monitor'].includes(d.key) },
      { id: 'hole', text: 'Smash a hole in a wall', ev: 'hole', need: 1 }],
    setup(d) {
      for (let i = 0; i < 3; i++) { const s = hiddenSpot(); if (s) I.add('speaker', s.x, 0, s.z, rand(0, 6), { tag: 'hidden' }).body.sleep(); }
      const s = wallSpot(1.6, 0.3); if (!s) return; const lift = fixture(1.5, 2.4, 0.2, 0x6a6e72, 'metal', s); // a dead lift: force the doors and find what's inside
      const tag = label('OUT OF ORDER', 0.8, 0.3, '#e8d8a0', '#1a1a1a'); tag.position.set(0, 0.5, 0.11); lift.add(tag);
      d.lift = { s, hp: 4 }; strikes.push({ pos: new THREE.Vector3(s.x, 1.2, s.z), r: 0.7, hit() { if (d.lift.hp <= 0) return; d.lift.hp--; A.at(this.pos, () => A.SFX.metal(1, 0.6)); I.sparks_(this.pos, 8, 0xffd27a); shake = Math.max(shake, 0.15);
        if (d.lift.hp <= 0) { lift.scale.x = 0.25; lift.position.x += Math.cos(s.ry) * 0.55; banner('The lift doors give!'); addScore(80, this.pos, 'big'); emit('lift');
          const n = new THREE.Vector3(Math.sin(s.ry), 0, Math.cos(s.ry)); for (let k = 0; k < 6; k++) I.add(pick(['tv', 'crt', 'bottle', 'jar', 'gascan', 'vase']), s.x + n.x * 0.9 + rand(-0.5, 0.5), 0, s.z + n.z * 0.9 + rand(-0.5, 0.5), rand(0, 6)); } } });
    },
    event: { at: 42, dur: 9, start(E) { // the floor creaks under you: get off it
        const P = new THREE.Vector3(player.x, 0.02, player.z); E.d.P = P; const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.25, 40), new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.7, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.copy(P); scene.add(ring); E.d.ring = ring;
        banner('The floor is creaking!'); toast('Get off it before it goes'); A.at(P, () => A.SFX.wood(1, 0.4)); },
      update(dt, now, E) { const left = timeLeftIn(E, 6, now); alertBar('Floor giving way', left / 6); E.d.ring.material.opacity = 0.4 + 0.4 * Math.abs(Math.sin(now * 0.012)); if (Math.random() < dt * 2) A.at(E.d.P, () => A.SFX.wood(0.6, rand(0.35, 0.5)));
        if (left <= 0) { scene.remove(E.d.ring); const near = Math.hypot(player.x - E.d.P.x, player.z - E.d.P.z) < 1.3; if (!near) { addScore(150, E.d.P, 'big'); toast('Close call!'); } breakFloor(E.d.P); return 'end'; } },
      end(E) { E.d.ring && scene.remove(E.d.ring); } },
  },
  haunted: {
    intro: 'The house at the end of the road. They say the dolls move when you look away.',
    jobs: [{ id: 'dolls', text: 'Smash 5 cursed dolls', ev: 'break', need: 5, test: d => d.key === 'doll' },
      { id: 'piano', text: 'Play the piano', ev: 'piano', need: 3 },
      { id: 'clocks', text: 'Stop the clocks: break 2', ev: 'break', need: 2, test: d => d.key === 'clock' }],
    setup(d) {
      ensure('doll', 6);
      ensure('clock', 3);
      const s = wallSpot(1.5, 0.6); if (!s) return; const piano = fixture(1.5, 1.1, 0.6, 0x1a1210, 'wood', s); const keys = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.04, 0.18), S.mat('plastic', 0xf2eee4)); keys.position.set(0, 0.2, 0.36); piano.add(keys);
      const NOTES = [[110, 130.8, 155.6], [116.5, 138.6, 164.8], [103.8, 123.5, 146.8], [98, 116.5, 138.6]]; // minor, unsettling clusters
      strikes.push({ pos: new THREE.Vector3(s.x, 0.9, s.z), r: 0.7, hit() { const ch = pick(NOTES); A.at(this.pos, () => ch.forEach((f, i) => A.tone(f * (CW.power > 2 ? 0.5 : 1), 2.2, 0.08, i * 0.02))); emit('piano'); shake = Math.max(shake, 0.05); } });
    },
    event: { at: 40, dur: 28, start(E) { // a ghost light drifts toward you; swing at it to banish it, or it puts the lights out
        const [x1, x2, z1, z2] = room.bounds, g = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex(), color: 0x9ad8ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
        g.scale.set(0.7, 1, 1); g.position.set(x1 + 0.5, 1.5, z1 + 0.5); const L = new THREE.PointLight(0x9ad8ff, S.realistic ? 6 : 2.5, 6, 2); L.userData.keep = true; g.add(L); scene.add(g); E.d.g = g;
        banner('Something is in the room...'); A.SFX.whoosh(true);
        strikes.push(E.d.st = { get pos() { return g.position.clone(); }, r: 0.5, hit() { if (E.d.gone) return; E.d.gone = true; banner('Banished!'); addScore(200, g.position, 'big'); emit('ghost'); A.SFX.zap(1); } }); },
      update(dt, now, E) { const g = E.d.g; if (E.d.gone) return 'end'; const to = new THREE.Vector3(player.x, 1.5, player.z).sub(g.position), d = to.length(); g.position.addScaledVector(to.normalize(), Math.min(d, dt * 0.7)); g.position.y = 1.4 + Math.sin(now * 0.003) * 0.2;
        g.material.opacity = 0.6 + Math.random() * 0.4; alertBar('Swing at the light to banish it', 1 - (now - E.t0) / 28000);
        if (d < 0.9 && !E.d.dark) { E.d.dark = now; dimLights(0.05); toast('It touched you. The lights died'); A.SFX.zap(0.8); }
        if (E.d.dark && now - E.d.dark > 6000) { dimLights(1); E.d.dark = 0; g.position.set(room.bounds[1] - 0.5, 1.5, room.bounds[3] - 0.5); } },
      end(E) { scene.remove(E.d.g); strikes = strikes.filter(s => s !== E.d.st); if (E.d.dark) dimLights(1); } },
  },
  office: {
    intro: "Friday, 6 pm. You've just been let go. The office is empty, and the printer is still jammed.",
    jobs: [{ id: 'printer', text: 'Destroy the printer', ev: 'break', need: 1, test: d => d.key === 'printer' },
      { id: 'mug', text: "Smash the boss's mug", ev: 'break', need: 1, test: d => d.it?.tag === 'boss' },
      { id: 'screens', text: 'Smash 5 screens or keyboards', ev: 'break', need: 5, test: d => ['monitor', 'keyboard', 'laptop', 'crt'].includes(d.key) }],
    setup(d) {
      const sl = room.slots.filter(s => s.k === 'table'); const t = pick(sl.length ? sl : room.slots);
      if (!I.list.some(i => i.key === 'printer' && !i.dead)) { const s2 = pick(sl); I.add('printer', s2.x, s2.y, s2.z, 0).body.sleep(); }
      if (t) { const mug = I.add('mug', t.x, t.y, t.z, 0, { tag: 'boss', color: 0xf2f0ea }); mug.body.sleep(); const pl = label("BOSS", 0.3, 0.11, '#1a1a1a', '#e8c040'); pl.position.set(t.x, t.y + 0.07, t.z + 0.18); pl.rotation.x = -0.6; scene.add(pl); d.plate = pl; }
      const s = wallSpot(0.6, 0.5); if (!s) return; const cm = fixture(0.5, 1.5, 0.45, 0x2a2a2e, 'metal', s); const sc = label('COFFEE', 0.3, 0.1, '#3a2010', '#f0d8a0'); sc.position.set(0, 0.45, 0.235); cm.add(sc);
      d.cm = 3; strikes.push({ pos: new THREE.Vector3(s.x, 1, s.z), r: 0.4, hit() { const n = new THREE.Vector3(Math.sin(s.ry), 0, Math.cos(s.ry)); puff(this.pos.clone().addScaledVector(n, 0.3), 0x4a2a14, 4, 0.3, -0.2, 0.7, 1, n.clone().multiplyScalar(3));
        A.at(this.pos, () => { A.SFX.metal(0.6, 0.9); A.SFX.splash?.(0.3); }); addMark(new THREE.Vector3(s.x + n.x * 0.7, 0.012, s.z + n.z * 0.7), new THREE.Vector3(0, 1, 0), 'paint', 0.8, 0x3a2010); addScore(15, this.pos, 'small'); if (--d.cm === 0) { toast('No more coffee. Ever.'); emit('coffee'); } } });
    },
    event: { at: 45, dur: 14, start(E) { E.d.caught = false; E.d.steps = 0; banner('Footsteps in the corridor...'); toast("Someone's coming. Freeze, or get caught in the act"); },
      update(dt, now, E) { const t = (now - E.t0) / 1000; alertBar(t < 4 ? 'Someone is coming' : 'Stay still...', 1 - t / 14);
        if ((E.d.steps -= dt) < 0) { E.d.steps = 0.55; A.at(new THREE.Vector3(room.bounds[0], 0, room.bounds[2]), () => A.play('stepwood', Math.min(0.9, 0.2 + t * 0.07), 0.7)); } },
      on(ev, d, E) { if (ev === 'break' && (performance.now() - E.t0) > 4000 && !E.d.caught) { E.d.caught = true; banner('Caught red-handed!'); toast('Worth it'); addScore(250, fwdP(), 'big'); emit('caught'); } },
      end(E, quit) { if (!quit && !E.d.caught) { banner('He walked right past'); addScore(150, fwdP(), 'big'); } } },
  },
  kitchen: {
    intro: 'Your flatmate never washes up. Tonight, nobody washes up.',
    jobs: [{ id: 'stacks', text: 'Smash 2 plate stacks', ev: 'break', need: 2, test: d => d.key === 'platestack' },
      { id: 'micro', text: 'Smash the microwave', ev: 'break', need: 1, test: d => d.key === 'microwave' },
      { id: 'glass', text: 'Break 8 glass things', ev: 'break', need: 8, test: d => d.kind === 'glass' }],
    setup(d) { // a gas hob on the counter: hit it to light it, and whatever sits on it catches fire
      ensure('platestack', 3);
      const sl = room.slots.filter(s => s.k === 'table' && s.y > 0.8 && s.y < 1.0); const s = pick(sl.length ? sl : room.slots); if (!s) return;
      const hob = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.03, 0.45), S.mat('metal', 0x15151a)); hob.position.set(s.x, s.y + 0.015, s.z); scene.add(hob);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 6, 20), S.lit(new THREE.MeshBasicMaterial({ color: 0x4a8aff, transparent: true, opacity: 0, toneMapped: false }))); ring.rotation.x = Math.PI / 2; ring.position.set(s.x, s.y + 0.04, s.z); scene.add(ring);
      d.hob = { s, ring, on: false }; strikes.push({ pos: new THREE.Vector3(s.x, s.y + 0.1, s.z), r: 0.35, hit() { d.hob.on = !d.hob.on; ring.material.opacity = d.hob.on ? 0.85 : 0; A.at(this.pos, () => A.SFX[d.hob.on ? 'zap' : 'metal'](0.4, 1.4)); toast(d.hob.on ? 'Gas on' : 'Gas off'); } });
    },
    update(dt, now, d) { const H = d.hob; if (!H || !H.on) return; H.ring.scale.setScalar(0.9 + Math.random() * 0.2); for (const it of I.list) if (!it.dead && !it.fire && Math.hypot(it.body.position.x - H.s.x, it.body.position.z - H.s.z) < 0.25 && Math.abs(it.body.position.y - H.s.y) < 0.4) ignite(it); },
    event: { at: 40, dur: 26, start(E) { const H = story.d.hob; const at = H ? { x: H.s.x, y: H.s.y, z: H.s.z } : { ...fwdP(2), y: 0 }; E.d.at = at; E.d.pan = I.add('saucepan', at.x, at.y, at.z, 0); E.d.pan.body.sleep(); banner('Something is boiling over!'); toast('Put it out quick (extinguisher), or let it burn'); },
      update(dt, now, E) { const t = (now - E.t0) / 1000, p = E.d.pan.body.position; if (t < 6) { if (Math.random() < dt * 5) puff(new THREE.Vector3(p.x, p.y + 0.3, p.z), 0xe8e8e8, 1, 0.25, 0.8, 0.4, 1.5); alertBar('Pot boiling over', 1 - t / 6); return; }
        if (!E.d.lit) { E.d.lit = now; ignite(E.d.pan); for (const f of room.furniture) if (!f.dead && f.parts[0].position.distanceTo(p) < 1.6) ignite(f, true); }
        alertBar('Fire! Put it out', 1 - (now - E.d.lit) / 20000); if (!fires.length) { banner('Saved dinner'); addScore(150, p, 'big'); emit('saved'); return 'end'; } } },
  },
};

Object.assign(STORIES, {
  caryard: {
    intro: "A scrap dealer's yard at dusk. Every car in here is already written off.",
    jobs: [{ id: 'glass', text: 'Smash 6 car windows', ev: 'break', need: 6, test: d => d.key === 'carglass' },
      { id: 'alarms', text: 'Set off 3 car alarms', ev: 'alarm', need: 3 },
      { id: 'cans', text: 'Blow up 2 gas cans', ev: 'break', need: 2, test: d => d.key === 'gascan' }],
    setup(d) { // a car lift: hit the yellow post, the car goes up, then comes down hard
      const c = room.cars[0]; if (!c) return; const px = c.x + 1.7, pz = c.z + 1.2;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.2, 0.2), S.mat('paint', 0xe0b020)); post.position.set(px, 0.6, pz); post.castShadow = true; scene.add(post); S.outline(post, 1.04);
      const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12), new THREE.MeshBasicMaterial({ color: 0xff2a2a })); btn.position.set(px, 1.22, pz); scene.add(btn); room.obstacles.push([px - 0.2, px + 0.2, pz - 0.2, pz + 0.2]);
      d.lift = { g: 0, t: -1 }; strikes.push({ pos: new THREE.Vector3(px, 1.1, pz), r: 0.3, hit() { if (d.lift.t >= 0) return; d.lift.t = 0; d.lift.items = I.list.filter(i => !i.dead && i.group === 0).map(i => [i, i.body.position.y]); A.at(this.pos, () => A.SFX.zap(0.5)); toast('Going up...'); } });
    },
    update(dt, now, d) { const L = d.lift; if (!L || L.t < 0) return; L.t += dt; const up = L.t < 1.6 ? L.t / 1.6 * 1.7 : L.t < 3.6 ? 1.7 : Math.max(0, 1.7 - (L.t - 3.6) * 7);
      for (const [it, y0] of L.items) if (!it.dead) { it.body.position.y = y0 + up; it.mesh.position.y = y0 + up; }
      if (L.t > 3.6 && up === 0 && !L.dropped) { L.dropped = true; shake = Math.max(shake, 0.5); A.at(room.cars[0], () => { A.SFX.metal(1.3, 0.5); A.SFX.crash?.(1); }); for (const [it] of L.items) if (!it.dead && it.key !== 'carbody') I.shatter(it, new THREE.Vector3(0, -1, 0), 2, false); carAlarm(0); addScore(120, fwdP(), 'big'); emit('drop'); }
      if (L.t > 6) L.t = -1, L.dropped = false; },
    event: { at: 40, dur: 22, start(E) { // a security floodlight sweeps the yard: stay out of the beam
        const [x1, x2, z1, z2] = room.bounds, at = new THREE.Vector3(x2 - 0.5, 5, z1 + 0.5), L = new THREE.SpotLight(0xf4f8ff, S.realistic ? 120 : 40, 30, 0.22, 0.4, 1); L.userData.keep = true; L.position.copy(at); scene.add(L, L.target);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 9, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0xf4f8ff, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide })); scene.add(cone);
        Object.assign(E.d, { L, cone, at, seen: 0 }); banner('Security light!'); toast('Stay out of the beam'); },
      update(dt, now, E) { const t = (now - E.t0) / 1000, [x1, x2, z1, z2] = room.bounds, a = Math.sin(t * 0.55) * 0.5 + 0.5, tx = x1 + (x2 - x1) * a, tz = z1 + (z2 - z1) * (0.3 + 0.5 * Math.abs(Math.sin(t * 0.3)));
        E.d.L.target.position.set(tx, 0, tz); const dir = new THREE.Vector3(tx, 0, tz).sub(E.d.at); E.d.cone.position.copy(E.d.at).addScaledVector(dir, 0.5); E.d.cone.scale.y = dir.length() / 9; E.d.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
        const lit = Math.hypot(player.x - tx, player.z - tz) < 2; E.d.seen = lit ? E.d.seen + dt : Math.max(0, E.d.seen - dt); alertBar(lit ? 'You are in the light!' : 'Stay out of the beam', 1 - t / 22);
        if (E.d.seen > 1) { E.d.caught = true; banner('Spotted!'); addScore(-100, fwdP(), 'big'); A.SFX.buzzer(); return 'end'; } },
      end(E, quit) { scene.remove(E.d.L, E.d.L.target, E.d.cone); if (!quit && !E.d.caught) { banner('Never saw you'); addScore(200, fwdP(), 'big'); emit('ghostly'); } } },
  },
  apartment: {
    intro: 'The landlord kept your deposit. You still have the keys for one more night.',
    jobs: [{ id: 'parcel', text: "Break the neighbour's parcel", ev: 'break', need: 1, test: d => d.it?.tag === 'parcel' },
      { id: 'pipes', text: 'Burst 2 pipes', ev: 'pipe', need: 2 },
      { id: 'tv', text: 'Smash the old TV', ev: 'break', need: 1, test: d => d.key === 'tv' || d.key === 'crt' }],
    setup(d) {
      const s1 = freeSpot(2, 0.5); if (s1) I.add('gift', s1.x, 0, s1.z, rand(0, 6), { tag: 'parcel', color: 0xc8a070 }).body.sleep();
      if (!I.list.some(i => !i.dead && (i.key === 'tv' || i.key === 'crt'))) { const s2 = freeSpot(2, 0.6); if (s2) I.add('crt', s2.x, 0, s2.z, 0).body.sleep(); }
      const s = wallSpot(1.3, 0.12); if (!s) return; // a smart TV on the wall: hit it to change channel, keep going and it breaks
      const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180; const tex = new THREE.CanvasTexture(cv);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.62), S.lit(new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }))); const fr = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.7, 0.05), S.mat('plastic', 0x111114));
      const n = new THREE.Vector3(Math.sin(s.ry), 0, Math.cos(s.ry)); fr.position.set(s.x - n.x * 0.04, 1.6, s.z - n.z * 0.04); fr.rotation.y = s.ry; scr.position.set(s.x + n.x * 0.0, 1.6, s.z + n.z * 0.0); scr.rotation.y = s.ry; scene.add(fr, scr);
      const CH = [['NEWS', '#1a2a6a', '#fff'], ['COOKING', '#e8a040', '#3a1a08'], ['CARTOONS', '#ff4ab0', '#fff8a0'], ['FOOTBALL', '#2a8a3a', '#fff'], ['SHOPPING', '#e83a3a', '#fff']];
      const draw = i => { const g = cv.getContext('2d'); if (i < 0) { for (let k = 0; k < 900; k++) { g.fillStyle = Math.random() < 0.5 ? '#ddd' : '#222'; g.fillRect(Math.random() * 320, Math.random() * 180, 4, 3); } } else { const [t, bg, fg] = CH[i % CH.length]; g.fillStyle = bg; g.fillRect(0, 0, 320, 180); g.fillStyle = fg; g.font = 'bold 44px Rubik, Arial'; g.textAlign = 'center'; g.fillText(t, 160, 100); g.font = '18px Rubik, Arial'; g.fillText('CH ' + (i + 1), 280, 24); } tex.needsUpdate = true; };
      draw(0); d.tv = { ch: 0, hits: 0, draw, broken: false };
      strikes.push({ pos: new THREE.Vector3(s.x, 1.6, s.z), r: 0.5, hit() { const T = d.tv; if (T.broken) return; T.hits++; T.ch++;
        if (T.hits >= 6) { T.broken = true; const g = cv.getContext('2d'); g.fillStyle = '#050505'; g.fillRect(0, 0, 320, 180); g.strokeStyle = '#bbb'; g.lineWidth = 2; for (let k = 0; k < 14; k++) { g.beginPath(); g.moveTo(140, 80); g.lineTo(rand(0, 320), rand(0, 180)); g.stroke(); } tex.needsUpdate = true; A.at(this.pos, () => { A.SFX.glass(1, 1); A.SFX.zap(0.8); }); I.sparks_(this.pos, 16, 0xffe9a0); addScore(120, this.pos, 'big'); emit('smarttv'); return; }
        draw(-1); setTimeout(() => !T.broken && draw(T.ch), 160); A.at(this.pos, () => A.SFX.static?.(0.4)); } });
    },
    event: { at: 45, dur: 16, start(E) { E.d.bangs = 0; E.d.next = performance.now(); },
      update(dt, now, E) { const t = (now - E.t0) / 1000;
        if (t < 4) { if (now > E.d.next && E.d.bangs < 4) { E.d.bangs++; E.d.next = now + 700; shake = Math.max(shake, 0.12); A.at(new THREE.Vector3(room.bounds[0] - 0.4, 1.4, player.z), () => { A.SFX.body(1); A.SFX.wood(0.8, 0.5); }); if (E.d.bangs === 1) banner('BANG BANG BANG'); if (E.d.bangs === 3) toast('"Keep it DOWN in there!"'); } alertBar('The neighbour is banging on the wall', 1); return; }
        if (!E.d.quiet) { E.d.quiet = now; banner('Quiet for 10 seconds!'); } alertBar('Shh... stay quiet', 1 - (now - E.d.quiet) / 10000); if (now - E.d.quiet > 10000) return 'end'; },
      on(ev, d, E) { if (ev === 'break' && E.d.quiet && !E.d.loud) { E.d.loud = true; banner('The landlord is called!'); addScore(-100, fwdP(), 'big'); A.SFX.buzzer(); } },
      end(E, quit) { if (!quit && !E.d.loud) { banner('They gave up'); addScore(150, fwdP(), 'big'); emit('quiet'); } } },
  },
  studio: {
    intro: 'A sculptor walked out on this one halfway through. Finish the job your way.',
    jobs: [{ id: 'head', text: 'Knock the head off', ev: 'clay', need: 1, test: d => d.lost && d.lost.includes('head') },
      { id: 'topple', text: 'Topple the statue', ev: 'clay', need: 1, test: d => d.collapsed },
      { id: 'shelves', text: 'Smash 5 things on the shelves', ev: 'break', need: 5, test: d => d.p && d.p.y > 0.75 }],
    setup(d) { // a pottery wheel with a pot on it, spinning; hit it to fling the pot
      const s = wallSpot(0.9, 0.9); if (!s) return; const n = new THREE.Vector3(Math.sin(s.ry), 0, Math.cos(s.ry)), c = { x: s.x + n.x * 0.1, z: s.z + n.z * 0.1 };
      fixture(0.7, 0.5, 0.7, 0x5a4a3a, 'wood', s, 0.25); const disk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 24), S.mat('stone', 0x8a8680)); disk.position.set(s.x, 0.53, s.z); scene.add(disk);
      const mark = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.052, 0.25), S.mat('paint', 0x5a3a2a)); mark.position.z = 0.1; disk.add(mark);
      const pot = I.add('vase', s.x, 0.56, s.z, 0, { color: 0xb87a50 }); d.wheel = { s, disk, pot, sp: 4 };
      strikes.push({ pos: new THREE.Vector3(s.x, 0.7, s.z), r: 0.4, hit(f) { const W2 = d.wheel; W2.sp = Math.min(30, W2.sp + 8); if (!W2.pot.dead && W2.sp > 18) { W2.pot.body.wakeUp(); W2.pot.thrown = true; W2.pot.body.velocity.set(f.x * 6 + rand(-2, 2), 3, f.z * 6 + rand(-2, 2)); emit('wheel'); toast('Fling!'); } A.at(this.pos, () => A.SFX.wood(0.5, 1.3)); } });
    },
    update(dt, now, d) { const W2 = d.wheel; if (!W2) return; W2.sp = Math.max(4, W2.sp - dt * 3); W2.disk.rotation.y += W2.sp * dt;
      const p = W2.pot; if (!p.dead && !p.held && Math.hypot(p.body.position.x - W2.s.x, p.body.position.z - W2.s.z) < 0.3 && p.body.position.y < 0.9) { p.body.wakeUp(); p.body.angularVelocity.set(0, W2.sp, 0); }
      if (p.dead || p.body.position.y < 0.3) { if (!W2.next) W2.next = now + 5000; if (now > W2.next) { W2.pot = I.add('vase', W2.s.x, 0.56, W2.s.z, 0, { color: pick([0xb87a50, 0xc89a70, 0x8a5a3a]) }); W2.next = 0; } } },
    event: { at: 40, dur: 18, start(E) { const s = wallSpot(1, 1, story.d.wheel ? [story.d.wheel.s] : []) || { x: room.bounds[1] - 0.2, z: room.bounds[2] + 1, ry: -Math.PI / 2, hw: 0.5, hd: 0.5 };
        const k = fixture(1, 1.3, 1, 0x6a6460, 'stone', s, 0.65), glow = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.4), S.lit(new THREE.MeshBasicMaterial({ color: 0xff4010, transparent: true, opacity: 0.2, toneMapped: false }))); glow.position.set(0, 0, 0.51); k.add(glow);
        const L = new THREE.PointLight(0xff5020, 0, 5, 2); L.userData.keep = true; L.position.set(s.x, 1, s.z); scene.add(L); Object.assign(E.d, { s, k, glow, L, hp: 3 }); banner('The kiln is overheating!'); toast('Hit it 3 times to shut it down');
        strikes.push(E.d.st = { pos: new THREE.Vector3(s.x, 0.8, s.z), r: 0.6, hit() { if (E.d.hp <= 0) return; E.d.hp--; A.at(this.pos, () => A.SFX.metal(0.9, 0.6)); I.sparks_(this.pos, 10, 0xff8a30); if (E.d.hp === 0) { E.d.saved = true; } } }); },
      update(dt, now, E) { const t = (now - E.t0) / 1000; E.d.glow.material.opacity = Math.min(1, 0.2 + t / 15); E.d.L.intensity = (S.realistic ? 12 : 4) * t / 15 * (0.8 + Math.random() * 0.4); alertBar(`Kiln heat (${E.d.hp} hits to shut it down)`, t / 15);
        if (Math.random() < dt * (1 + t)) A.at(E.d.st.pos, () => A.SFX.static?.(0.12)); if (E.d.saved) { banner('Kiln shut down'); addScore(150, E.d.st.pos, 'big'); emit('kiln'); return 'end'; }
        if (t > 15) { explode({ x: E.d.s.x, y: 1, z: E.d.s.z }); banner('KILN BLEW!'); return 'end'; } },
      end(E) { strikes = strikes.filter(s => s !== E.d.st); E.d.L && scene.remove(E.d.L); } },
  },
  downtown: {
    intro: 'A dead-end street after closing time. One working camera, and it points the other way.',
    jobs: [{ id: 'glass', text: 'Smash 8 car windows', ev: 'break', need: 8, test: d => d.key === 'carglass' },
      { id: 'shops', text: 'Break 3 shop windows', ev: 'break', need: 3, test: d => d.key === 'window' },
      { id: 'hydrant', text: 'Knock over a hydrant', ev: 'break', need: 1, test: d => d.key === 'hydrant' }],
    event: { at: 40, dur: 26, start(E) { E.d.n = 0; E.d.siren = A.loopAt('siren', null, 0.12, 1); banner('Police on the way!'); toast('Smash 8 things before they get here'); },
      update(dt, now, E) { const left = timeLeftIn(E, 25, now); E.d.siren?.set(0.12 + (1 - left / 25) * 0.4); alertBar(`Smash ${Math.max(0, 8 - E.d.n)} more before they arrive`, left / 25);
        if (E.d.n >= 8) { banner('Gone before they got here'); addScore(250, fwdP(), 'big'); emit('escape'); return 'end'; } if (left <= 0) { banner('Fined!'); addScore(-150, fwdP(), 'big'); addHeat(20); return 'end'; } },
      on(ev, d, E) { if (ev === 'break') E.d.n++; }, end(E) { E.d.siren?.stop(); } },
  },
  city: {
    intro: 'A whole city, no rules. Grab a car: there are deliveries to make, and plenty to wreck on the way.',
    jobs: [{ id: 'deliver', text: 'Make 3 deliveries (drive through the light)', ev: 'delivery', need: 3 },
      { id: 'alarms', text: 'Set off 5 car alarms', ev: 'alarm', need: 5 },
      { id: 'street', text: 'Smash 10 things in the street', ev: 'break', need: 10 }],
    setup(d) { const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 40, 24, 1, true), S.lit(new THREE.MeshBasicMaterial({ color: 0x40ff90, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }))); scene.add(beam); d.beam = beam; d.place = () => {
        const L = [-100, -50, 0, 50, 100]; for (let i = 0; i < 20; i++) { const along = Math.random() < 0.5, x = along ? pick(L) : rand(-95, 95), z = along ? rand(-95, 95) : pick(L); if (Math.hypot(x - player.x, z - player.z) > 60) { beam.position.set(x, 20, z); return; } } }; d.place(); },
    update(dt, now, d) { if (!d.beam) return; d.beam.material.opacity = 0.16 + 0.08 * Math.sin(now * 0.004); const p = driving ? driving.body.position : player; if (Math.hypot(p.x - d.beam.position.x, p.z - d.beam.position.z) < 4) {
        if (!driving) { if (!d.warned) { d.warned = true; toast('Deliveries need a car'); } return; } d.warned = false; banner('Delivered!'); addScore(120, fwdP(), 'big'); A.SFX.unlock(); emit('delivery'); d.place(); } },
    event: { at: 60, dur: 28, start(E) { E.d.fast = 0; E.d.siren = A.loopAt('siren', null, 0.35, 1); banner('Police chase!'); toast('Drive fast to lose them'); },
      update(dt, now, E) { const t = (now - E.t0) / 1000; if (driving && driving.speed > 8) E.d.fast += dt; alertBar(driving ? `Keep moving (${Math.round((driving.speed || 0) * 3.6)} km/h)` : 'Get in a car!', 1 - t / 28); },
      end(E, quit) { E.d.siren?.stop(); if (quit) return; if (E.d.fast > 16) { banner('Lost them!'); addScore(250, fwdP(), 'big'); emit('escape'); } else { banner('Pulled over'); addScore(-100, fwdP(), 'big'); } } },
    stop(d) { d.beam && scene.remove(d.beam); },
  },
});

Object.assign(STORIES, {
  museum: {
    intro: 'Late opening at the museum. The guards are on their break, and the Star of the East sits alone under glass.',
    jobs: [{ id: 'gem', text: 'Smash the jewel', ev: 'break', need: 1, test: d => d.key === 'gem' },
      { id: 'busts', text: 'Break 3 busts', ev: 'break', need: 3, test: d => d.key === 'bust' },
      { id: 'laser', text: 'Trip the laser grid', ev: 'laser', need: 1 }],
    setup(d) { // the jewel on a plinth, ringed by laser beams
      ensure('bust', 5); const s = freeSpot(3, 1.4) || { x: 0, z: 2 }; const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.05, 0.6), S.mat('stone', 0xe8e4dc)); plinth.position.set(s.x, 0.525, s.z); plinth.castShadow = true; scene.add(plinth); S.outline(plinth, 1.02);
      const b = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(0.3, 0.525, 0.3)), position: new CANNON.Vec3(s.x, 0.525, s.z) }); world.addBody(b); room.statics.push(plinth); room.obstacles.push([s.x - 0.35, s.x + 0.35, s.z - 0.35, s.z + 0.35]);
      I.add('gem', s.x, 1.06, s.z, 0).body.sleep(); const red = S.lit(new THREE.MeshBasicMaterial({ color: 0xff1a1a, transparent: true, opacity: 0.75, toneMapped: false })), beams = [];
      for (const y of [0.4, 0.9, 1.4]) for (const [dx, dz, w, dd] of [[0, -1.1, 2.2, 0.03], [0, 1.1, 2.2, 0.03], [-1.1, 0, 0.03, 2.2], [1.1, 0, 0.03, 2.2]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, dd), red); m.position.set(s.x + dx, y, s.z + dz); scene.add(m); beams.push(m); }
      d.grid = { s, beams, tripped: 0 };
    },
    update(dt, now, d) { const G = d.grid; if (!G) return; const on = now > G.tripped + 20000; G.beams.forEach(m => { m.visible = on && Math.random() > 0.03; });
      const inX = Math.abs(player.x - G.s.x), inZ = Math.abs(player.z - G.s.z); if (on && Math.max(inX, inZ) < 1.12 && Math.max(inX, inZ) > 0.95) { G.tripped = now; startMuseumAlarm(new THREE.Vector3(player.x, 1.2, player.z)); emit('laser'); } },
    event: { at: 45, dur: 20, start(E) { const c = new THREE.Vector3((room.bounds[0] + room.bounds[1]) / 2, 0, (room.bounds[2] + room.bounds[3]) / 2), L = Math.max(room.bounds[1] - room.bounds[0], room.bounds[3] - room.bounds[2]);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(L, 0.03, 0.03), S.lit(new THREE.MeshBasicMaterial({ color: 0xff1a1a, toneMapped: false }))); arm.geometry.translate(L / 2 + 0.9, 0, 0); arm.position.set(c.x, 1.0, c.z); scene.add(arm);
        Object.assign(E.d, { c, arm, a: rand(0, 6.28) }); banner('Security sweep!'); toast('Keep ahead of the red beam, or hug the middle'); },
      update(dt, now, E) { E.d.a += dt * 0.75; E.d.arm.rotation.y = -E.d.a; const t = (now - E.t0) / 1000; alertBar('Laser sweep', 1 - t / 20);
        const pa = Math.atan2(player.z - E.d.c.z, player.x - E.d.c.x), r = Math.hypot(player.x - E.d.c.x, player.z - E.d.c.z), da = Math.abs(Math.atan2(Math.sin(pa - E.d.a), Math.cos(pa - E.d.a)));
        if (r > 0.9 && da < 0.06) { E.d.hit = true; startMuseumAlarm(new THREE.Vector3(player.x, 1.2, player.z)); addScore(-100, fwdP(), 'big'); banner('Caught in the beam!'); return 'end'; } },
      end(E, quit) { scene.remove(E.d.arm); if (!quit && !E.d.hit) { banner('Slipped past security'); addScore(200, fwdP(), 'big'); emit('sweep'); } } },
  },
  supermarket: {
    intro: 'Ten minutes to closing. The night manager is in the back counting the till, and aisle 3 is full of eggs.',
    jobs: [{ id: 'eggs', text: 'Clean-up on aisle 3: smash 6 egg boxes', ev: 'break', need: 6, test: d => d.key === 'eggs' },
      { id: 'bottles', text: 'Break 10 bottles', ev: 'break', need: 10, test: d => d.key === 'bottle' },
      { id: 'till', text: 'Smash a till', ev: 'break', need: 1, test: d => d.key === 'till' }],
    setup(d) { ensure('bottle', 14); for (const x of [-4, 0, 4]) I.add('till', x - 0.4, 0.9, 9.2, Math.PI).body.sleep();
      for (const t of I.list.filter(i => i.key === 'trolley' && !i.dead)) t.body.addEventListener('collide', e => { const v = t.body.velocity.length(); if (v < 2.2) return; const it = I.list.find(o => o.body === e.body && !o.dead && o.def.hp !== Infinity); if (it) { setTimeout(() => !it.dead && I.shatter(it, new THREE.Vector3(t.body.velocity.x, 0.3, t.body.velocity.z).normalize(), 3, false), 0); emit('ram'); } }); },
    event: { at: 45, dur: 22, start(E) { banner('"Staff to the tills. We are closing."'); frenzyUntil = performance.now() + 20000; A.SFX.unlock(); toast('Closing-time rush: double points');
        const [x1, x2, , z2] = room.bounds, sh = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1 + 1, 3.6), S.mat('metal', 0x8a8f96)); sh.position.set((x1 + x2) / 2, 5.6, z2 + 0.38); sh.rotation.y = Math.PI; scene.add(sh); E.d.sh = sh; },
      update(dt, now, E) { const t = (now - E.t0) / 1000; E.d.sh.position.y = Math.max(1.8, 5.6 - t * 0.19); alertBar('Closing time: double points', 1 - t / 20); if (Math.random() < dt) A.at(E.d.sh.position, () => A.SFX.metalfall?.(0.15)); },
      end(E) { frenzyUntil = 0; } },
  },
  restaurant: {
    intro: 'Saturday night, two hundred covers, and the head chef just quit. The orders keep coming anyway.',
    jobs: [{ id: 'serve', text: 'Serve 3 plates: throw them at the pass', ev: 'break', need: 3, test: d => d.thrown && ['plate', 'platestack', 'bowl'].includes(d.key) && room.rush && Math.hypot(d.p.x - room.rush.x, d.p.z - room.rush.z) < 3.2 },
      { id: 'special', text: "Smash the chef's special", ev: 'break', need: 1, test: d => d.it?.tag === 'special' },
      { id: 'wine', text: 'Break 4 wine glasses', ev: 'break', need: 4, test: d => d.key === 'wineglass' }],
    setup(d) { const r = room.rush; if (!r) return; I.add('teapot', r.x + 1.2, r.y, r.z, 0, { tag: 'special', color: 0xc8a020 }).body.sleep(); const pl = label("CHEF'S SPECIAL", 0.5, 0.15, '#1a1a1a', '#f0c040'); pl.position.set(r.x + 1.2, r.y + 0.03, r.z + 0.35); pl.rotation.x = -Math.PI / 2; scene.add(pl);
      for (let i = 0; i < 3; i++) I.add('wineglass', r.x - 1 + i * 0.3, r.y, r.z - 0.2, 0).body.sleep(); },
    event: { at: 40, dur: 18, start(E) { room.rushFast = true; banner('PLATES UP!'); toast('Plates score extra for 18 seconds'); A.SFX.metal(0.5, 3.2); },
      update(dt, now, E) { alertBar('Plates up: every plate +40', 1 - (now - E.t0) / 18000); },
      on(ev, d, E) { if (ev === 'break' && ['plate', 'platestack', 'bowl'].includes(d.key)) addScore(40, d.p, 'small'); }, end() { room.rushFast = false; } },
  },
  scrapyard: {
    intro: "The yard's crusher runs all night. The owner pays by the cube, and he's not here to count.",
    jobs: [{ id: 'crush', text: 'Crush 3 cars', ev: 'crush', need: 3 }, { id: 'cubes', text: 'Make 5 scrap cubes', ev: 'cube', need: 5 }, { id: 'magnet', text: 'Use the magnet crane', ev: 'magnet', need: 1 }],
    setup(d) { // a magnet crane on a high gantry: hit the control box, it fetches the nearest heavy thing and drops it on the crusher
      const P = room.press, home = new THREE.Vector3(P.x + 4.5, 4.6, P.z + 4), mag = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.25, 20), S.mat('metal', 0x2a2a2e)); mag.position.copy(home); mag.castShadow = true; scene.add(mag); S.outline(mag, 1.03);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), S.mat('metal', 0x666666)); scene.add(cable);
      const bx = P.x + 4.5, bz = P.z + 6.5, box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 0.4), S.mat('paint', 0xe0b020)); box.position.set(bx, 0.55, bz); scene.add(box); S.outline(box, 1.03); room.obstacles.push([bx - 0.3, bx + 0.3, bz - 0.25, bz + 0.25]);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: 0x40ff60 })); lamp.position.set(bx, 1.15, bz); scene.add(lamp);
      d.mag = { mag, cable, home, state: 'idle', it: null, lamp };
      strikes.push({ pos: new THREE.Vector3(bx, 0.9, bz), r: 0.35, hit() { const M = d.mag; if (M.state !== 'idle') return; const cand = I.list.filter(i => !i.dead && !i.fixed && !i.held && i.def.mass >= 3 && Math.hypot(i.body.position.x - P.x, i.body.position.z - P.z) > 3.5).sort((a, b) => a.body.position.distanceTo(player) - b.body.position.distanceTo(player))[0];
        if (!cand) { toast('Nothing heavy to pick up'); return; } M.it = cand; M.state = 'go'; lamp.material.color.set(0xff3020); A.at(this.pos, () => A.SFX.zap(0.5)); emit('magnet'); } });
    },
    update(dt, now, d) { const M = d.mag; if (!M) return; const P = room.press, move = (tx, tz, sp) => { const v = new THREE.Vector3(tx - M.mag.position.x, 0, tz - M.mag.position.z), L = v.length(); if (L < 0.08) return true; M.mag.position.addScaledVector(v.normalize(), Math.min(L, sp * dt)); return false; };
      if (M.state === 'go') { if (M.it.dead) { M.state = 'back'; } else if (move(M.it.body.position.x, M.it.body.position.z, 5)) { M.state = 'carry'; A.at(M.mag.position, () => A.SFX.metal(0.8, 0.7)); } }
      else if (M.state === 'carry') { if (M.it.dead) M.state = 'back'; else { const it = M.it; it.body.wakeUp(); it.body.position.set(M.mag.position.x, M.mag.position.y - 0.25 - it.def.size * 0.6, M.mag.position.z); it.body.velocity.set(0, 0, 0); if (move(P.x, P.z, 3.5)) { M.state = 'back'; it.born = 0; toast('Dropped on the bed'); } } }
      else if (M.state === 'back') { if (move(M.home.x, M.home.z, 5)) { M.state = 'idle'; M.lamp.material.color.set(0x40ff60); } }
      const top = new THREE.Vector3(M.mag.position.x, 6, M.mag.position.z); M.cable.position.copy(top).lerp(M.mag.position, 0.5); M.cable.scale.y = top.distanceTo(M.mag.position); },
    event: { at: 50, dur: 14, start(E) { // the crane swings a heavy cube over you and the load starts slipping
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.25, 40), new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.7, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(player.x, 0.03, player.z); scene.add(ring);
        const cube = I.add('scrapcube', player.x, 4, player.z, 0, { s: 0.9 }); cube.body.type = CANNON.Body.KINEMATIC; cube.body.updateMassProperties(); Object.assign(E.d, { ring, cube, at: { x: player.x, z: player.z } }); banner('Load slipping!'); toast('Get out from under it!'); A.at(cube.body.position, () => A.SFX.metal(1, 0.5)); },
      update(dt, now, E) { const t = (now - E.t0) / 1000; alertBar('Get clear!', 1 - t / 4); E.d.ring.material.opacity = 0.4 + 0.4 * Math.abs(Math.sin(now * 0.014)); E.d.cube.body.position.y = 4 + Math.sin(now * 0.02) * 0.05;
        if (t > 4 && !E.d.dropped) { E.d.dropped = true; const c = E.d.cube.body; c.type = CANNON.Body.DYNAMIC; c.mass = 25; c.updateMassProperties(); c.wakeUp(); scene.remove(E.d.ring);
          const near = Math.hypot(player.x - E.d.at.x, player.z - E.d.at.z) < 1.3; if (near) { banner('Too close!'); shake = Math.max(shake, 0.8); } else { banner('Clear!'); addScore(100, fwdP(), 'big'); } }
        if (t > 5.5) return 'end'; },
      end(E) { scene.remove(E.d.ring); } },
  },
  glassworks: {
    intro: 'Night shift at the bottle plant. The line never stops, and nobody checks the rejects.',
    jobs: [{ id: 'glass', text: 'Smash 40 glass things', ev: 'break', need: 40, test: d => d.kind === 'glass' },
      { id: 'jam', text: 'Jam a belt with something heavy', ev: 'jam', need: 1 },
      { id: 'furnace', text: 'Crack the furnace window', ev: 'furnace', need: 1 }],
    setup(d) { d.fhp = 4; for (const z of [-3.6, 0, 3.6]) strikes.push({ pos: new THREE.Vector3(-6.45, 1.15, z), r: 0.7, hit() { if (d.fhp <= 0) return; d.fhp--; I.sparks_(this.pos, 14, 0xff8a30); A.at(this.pos, () => A.SFX.glass(0.6, 0.7)); if (d.fhp === 0) { banner('Furnace window cracked!'); explode({ x: -6.2, y: 1.2, z: this.pos.z }); emit('furnace'); } } });
      const s = wallSpot(0.9, 0.7); if (!s) return; const st = fixture(0.8, 0.9, 0.6, 0x5a5e64, 'metal', s); const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 8), S.mat('metal', 0xb8bcc4)); pipe.rotation.z = Math.PI / 2; pipe.position.set(0, 0.5, 0.1); st.add(pipe);
      const pl = label('BLOW YOUR OWN', 0.6, 0.2, '#e86a20', '#fff'); pl.position.set(0, 0.2, 0.31); st.add(pl); const n = new THREE.Vector3(Math.sin(s.ry), 0, Math.cos(s.ry));
      strikes.push({ pos: new THREE.Vector3(s.x, 0.9, s.z), r: 0.45, hit() { const v = I.add(pick(['vase', 'fishbowl', 'jug']), s.x + n.x * 0.7, 0, s.z + n.z * 0.7, rand(0, 6), { color: pick([0x2a8ad8, 0x2ab08a, 0xd84a8a, 0xe8a020, 0x8a4ad8]) }); v.body.sleep(); A.at(this.pos, () => A.SFX.whoosh(false)); popup('Made a vase', { x: s.x, y: 1.5, z: s.z }, 'small'); emit('blow'); } }); },
    event: { at: 40, dur: 20, start(E) { room.beltBoost = 2.6; banner('LINE SPEEDING UP!'); A.SFX.zap(0.6); }, update(dt, now, E) { alertBar('The line is flying', 1 - (now - E.t0) / 20000); }, end() { room.beltBoost = 1; } },
  },
});

const atP = (m, x, y, z) => { m.position.set(x, y, z); return m; };
function storyUse() { return !!(story && story.def.use && story.def.use(story.d)); } // E does something special in some rooms
Object.assign(STORIES, {
  warehouse: { intro: 'Unit 9, three in the morning. The insurance has paid out. None of this was ever here.',
    jobs: [{ id: 'boxes', text: 'Smash 15 cardboard boxes', ev: 'break', need: 15, test: d => d.key === 'cardbox' }, { id: 'racks', text: 'Bring down 2 racks or tables', ev: 'collapse', need: 2 }, { id: 'lights', text: 'Smash 2 lights', ev: 'lamp', need: 2 }] },
  penthouse: { intro: 'Forty floors up, and the lift only goes down. He is away until Sunday.',
    jobs: [{ id: 'panes', text: 'Smash 4 panes of the glass wall', ev: 'break', need: 4, test: d => d.key === 'window' }, { id: 'wine', text: 'Break 10 bottles or wine glasses', ev: 'break', need: 10, test: d => d.key === 'bottle' || d.key === 'wineglass' }, { id: 'furn', text: 'Take apart 3 pieces of furniture', ev: 'collapse', need: 3 }] },
});
Object.assign(STORIES, {
  tinytown: {
    intro: "You're a giant, and this town has never been ready for you. Leave the church standing, though.",
    jobs: [{ id: 'towers', text: 'Flatten 15 buildings', ev: 'break', need: 15, test: d => d.key === 'mini' },
      { id: 'cars', text: 'Wreck 5 toy cars', ev: 'break', need: 5, test: d => d.key === 'toycar' },
      { id: 'church', text: 'Keep the church standing for 60 s', ev: 'never', need: 1 }],
    setup(d) { const s = freeSpot(3, 0.8) || { x: -3, z: -3 }; d.church = I.add('mini', s.x, 0, s.z, 0, { w: 0.5, h: 1.3, d: 0.8, tag: 'church', color: 0xf2eee4 }); d.church.body.sleep();
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), S.mat('paint', 0xc8a020)); cross.position.y = 0.8; d.church.mesh.add(cross);
      // a toy train running round the outer road; swing at it to derail it
      const cars = []; for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.5), S.mat('paint', i ? pick([0x2a5ab3, 0x2a8a4a, 0xd9a22a]) : 0xc8202a)); c.castShadow = true; scene.add(c); S.outline(c, 1.04); cars.push(c); }
      d.train = { cars, s: 0, on: true };
      strikes.push({ get pos() { return cars[0].position.clone(); }, r: 0.5, hit(f) { if (!d.train.on) return; d.train.on = false; cars.forEach((c, i) => { scene.remove(c); const it = I.add('toycar', c.position.x, 0.05, c.position.z, c.rotation.y); it.body.velocity.set(f.x * 4 + rand(-2, 2), 3, f.z * 4 + rand(-2, 2)); });
        banner('Derailed!'); addScore(100, cars[0].position, 'big'); emit('derail'); A.SFX.metal(0.8, 1.4); setTimeout(() => { if (story?.d === d) { d.train.on = true; cars.forEach(c => scene.add(c)); } }, 15000); } }); },
    update(dt, now, d) {
      if (d.church && !d.churchDone) { if (d.church.dead) { d.churchDone = true; failJob('church'); } else if (now - story.t0 > 60000) { d.churchDone = true; passJob('church'); } }
      const T = d.train; if (!T || !T.on) return; T.s = (T.s + dt * 1.6) % 38.4; const at = s => { s = ((s % 38.4) + 38.4) % 38.4; const e = 4.8, L = 9.6; if (s < L) return [-e + s, e, Math.PI / 2]; if (s < 2 * L) return [e, e - (s - L), Math.PI]; if (s < 3 * L) return [e - (s - 2 * L), -e, -Math.PI / 2]; return [-e, -e + (s - 3 * L), 0]; };
      T.cars.forEach((c, i) => { const [x, z, ry] = at(T.s - i * 0.6); c.position.set(x, 0.12, z); c.rotation.y = ry; });
      const [hx, hz] = at(T.s); for (const it of I.list) if (!it.dead && !it.fixed && it.key !== 'mini' && Math.hypot(it.body.position.x - hx, it.body.position.z - hz) < 0.3) { it.body.wakeUp(); it.body.velocity.y = 2; } },
    event: { at: 40, dur: 26, start(E) { // a toy tank rolls in and takes potshots at you; swing at it to stop it
        const g = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.7), S.mat('paint', 0x4a5a2a)), tur = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.3), S.mat('paint', 0x3a4a22)), gun = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 8), S.mat('metal', 0x2a2a2a));
        body.position.y = 0.1; tur.position.y = 0.24; gun.rotation.x = Math.PI / 2; gun.position.set(0, 0.24, 0.3); g.add(body, tur, gun); g.traverse(o => o.isMesh && S.outline(o, 1.04)); g.position.set(-4.8, 0, -6.5); scene.add(g);
        Object.assign(E.d, { g, next: performance.now() + 1500, shots: [] }); banner('A tank!'); toast('It is shooting at you. Smash it');
        strikes.push(E.d.st = { get pos() { return g.position.clone().add({ x: 0, y: 0.2, z: 0 }); }, r: 0.6, hit() { if (E.d.dead) return; E.d.dead = true; explode({ x: g.position.x, y: 0.3, z: g.position.z }); scene.remove(g); banner('Tank destroyed!'); addScore(200, g.position, 'big'); emit('tank'); } }); },
      update(dt, now, E) { if (E.d.dead) return 'end'; const g = E.d.g, to = new THREE.Vector3(player.x - g.position.x, 0, player.z - g.position.z), d = to.length(); g.rotation.y = Math.atan2(to.x, to.z); if (d > 2.5) g.position.addScaledVector(to.normalize(), dt * 0.6);
        alertBar('Smash the tank', 1 - (now - E.t0) / 26000);
        if (now > E.d.next) { E.d.next = now + 1500; const o = g.position.clone().add({ x: 0, y: 0.25, z: 0 }), dir = new THREE.Vector3(player.x, 1.3, player.z).sub(o).normalize(); const b = new CANNON.Body({ mass: 0.3, shape: new CANNON.Sphere(0.04), position: new CANNON.Vec3(o.x + dir.x * 0.4, o.y + dir.y * 0.4, o.z + dir.z * 0.4) }); b.velocity.set(dir.x * 10, dir.y * 10 + 0.8, dir.z * 10); world.addBody(b);
          const m = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), S.mat('metal', 0x222222)); scene.add(m); E.d.shots.push({ b, m, t: 0 }); A.at(o, () => A.SFX.pball(0.6)); puff(o, 0x8a8478, 2, 0.15, 0.2, 0.5); }
        E.d.shots = E.d.shots.filter(s => { s.t += dt; s.m.position.copy(s.b.position); if (s.b.position.distanceTo(new THREE.Vector3(player.x, 1.4, player.z)) < 0.5 && !s.hitMe) { s.hitMe = true; shake = Math.max(shake, 0.3); flash(0.15); addScore(-20, fwdP(), 'small'); vibrate(60); }
          if (s.t > 3) { world.removeBody(s.b); scene.remove(s.m); return false; } return true; }); },
      end(E) { scene.remove(E.d.g); E.d.shots.forEach(s => { world.removeBody(s.b); scene.remove(s.m); }); strikes = strikes.filter(s => s !== E.d.st); } },
  },
  space: {
    intro: 'Orbital station Kestrel, night cycle. The crew is asleep, and nothing up here is bolted down.',
    jobs: [{ id: 'vent', text: 'Vent 20 things into space', ev: 'vent', need: 20 }, { id: 'panel', text: 'Wreck the control panel', ev: 'panel', need: 1 }, { id: 'seal', text: 'Seal a hull breach', ev: 'seal', need: 1 }],
    setup(d) { const s = wallSpot(1.2, 0.35); if (s) { const p = fixture(1.2, 1.1, 0.3, 0x2a2e36, 'metal', s, 0.9); const sc = label('LIFE SUPPORT', 0.9, 0.3, '#0a2a1a', '#4aff8a'); sc.position.set(0, 0.2, 0.16); p.add(sc); d.php = 4;
        strikes.push({ pos: new THREE.Vector3(s.x, 1.1, s.z), r: 0.5, hit() { if (d.php <= 0) return; d.php--; I.sparks_(this.pos, 14, 0x6ad8ff); A.at(this.pos, () => A.SFX.zap(0.8)); if (d.php === 0) { banner('Control panel fried'); dimLights(0.4); setTimeout(() => dimLights(1), 2500); addScore(150, this.pos, 'big'); emit('panel'); } } }); }
      const a = wallSpot(1.4, 0.2, s ? [s] : []); if (!a) return; const door = fixture(1.3, 2.2, 0.15, 0x8a8f96, 'metal', a); const al = label('AIRLOCK', 0.6, 0.18, '#e8c020', '#1a1a1a'); al.position.set(0, 0.7, 0.08); door.add(al); d.lock = { a, door, open: 0 };
      strikes.push({ pos: new THREE.Vector3(a.x, 1.1, a.z), r: 0.6, hit() { const L = d.lock; if (L.open > performance.now()) return; L.open = performance.now() + 4000; door.visible = false; const n = new THREE.Vector3(Math.sin(a.ry), 0, Math.cos(a.ry)), at = new THREE.Vector3(a.x, 1.1, a.z);
        breaches.push({ at, n: n.clone().negate(), until: L.open, sound: A.loopAt('spray', at, 0.6, 0.55) }); banner('AIRLOCK OPEN!'); emit('airlock'); setTimeout(() => { door.visible = true; }, 4000); } }); },
    event: { at: 45, dur: 22, start(E) { const s = wallSpot(0.8, 0.1) || { x: room.bounds[0] - 0.35, z: 0, ry: Math.PI / 2 }, n = new THREE.Vector3(Math.sin(s.ry), 0, Math.cos(s.ry)), at = new THREE.Vector3(s.x, 1.3, s.z);
        const patch = new THREE.Mesh(new THREE.CircleGeometry(0.35, 20), S.lit(new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.8, toneMapped: false }))); patch.position.copy(at).addScaledVector(n, 0.06); patch.lookAt(at.clone().add(n)); scene.add(patch);
        const B = { at, n: n.clone().negate(), until: performance.now() + 20000, sound: A.loopAt('spray', at, 0.6, 0.55) }; breaches.push(B); Object.assign(E.d, { B, patch, hp: 3 }); A.at(at, () => A.SFX.boom()); shake = Math.max(shake, 0.5); banner('METEOR STRIKE!'); toast('Hit the breach 3 times to seal it');
        strikes.push(E.d.st = { pos: at.clone(), r: 0.5, hit() { if (E.d.hp <= 0) return; E.d.hp--; I.sparks_(this.pos, 10, 0xffd27a); A.at(this.pos, () => A.SFX.metal(1, 0.8)); if (E.d.hp === 0) E.d.sealed = true; } }); },
      update(dt, now, E) { const left = (E.d.B.until - now) / 20000; alertBar(`Hull breach: oxygen ${Math.round(left * 100)}%`, left); E.d.patch.material.opacity = 0.5 + 0.4 * Math.abs(Math.sin(now * 0.01));
        if (E.d.sealed) { E.d.B.until = now; banner('Breach sealed'); addScore(200, E.d.B.at, 'big'); emit('seal'); return 'end'; } if (left <= 0) { banner('Oxygen low!'); addScore(-100, fwdP(), 'big'); rageMeter = 0; return 'end'; } },
      end(E) { scene.remove(E.d.patch); strikes = strikes.filter(s => s !== E.d.st); E.d.B.until = Math.min(E.d.B.until, performance.now()); } },
  },
  bowling: {
    intro: "Ten-pin league night got cancelled. You've got the place, the balls and three lanes to yourself.",
    jobs: [{ id: 'pins', text: 'Knock down 20 pins', ev: 'pins', need: 20, sum: true }, { id: 'strike', text: 'Bowl a strike', ev: 'strike', need: 1 }, { id: 'screen', text: 'Smash the score screen', ev: 'screen', need: 1 }],
    setup(d) { const s = wallSpot(1.4, 0.2); if (s) { const scr = fixture(1.4, 0.8, 0.1, 0x111114, 'plastic', s, 2.2); const t = label('FRAME 1   STRIKE!', 1.2, 0.5, '#0a0a3a', '#ffcf3a'); t.position.set(0, 0, 0.06); scr.add(t); d.shp = 3;
        strikes.push({ pos: new THREE.Vector3(s.x, 2.2, s.z), r: 0.6, hit() { if (d.shp <= 0) return; d.shp--; I.sparks_(this.pos, 10, 0xffe9a0); A.at(this.pos, () => A.SFX.glass(0.7, 1.1)); if (d.shp === 0) { t.visible = false; banner('Game over, scoreboard'); addScore(120, this.pos, 'big'); emit('screen'); } } }); }
      // bumpers: hit the post to raise rails along the gutters
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.1, 0.15), S.mat('paint', 0x2a8ad8)); post.position.set(1.6, 0.55, 6); scene.add(post); room.obstacles.push([1.5, 1.7, 5.9, 6.1]); const bm = S.mat('paint', 0xe8c020), rails = [];
      for (const L of room.lanes || []) for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 17), bm); m.position.set(L.x + sx * 0.52, 0.11, -3); m.visible = false; scene.add(m); const b = new CANNON.Body({ mass: 0, shape: new CANNON.Box(new CANNON.Vec3(0.03, 0.11, 8.5)), position: new CANNON.Vec3(L.x + sx * 0.52, 0.11, -3) }); rails.push({ m, b }); }
      d.bump = { rails, up: false }; strikes.push({ pos: new THREE.Vector3(1.6, 1, 6), r: 0.3, hit() { const B2 = d.bump; B2.up = !B2.up; B2.rails.forEach(r => { r.m.visible = B2.up; B2.up ? world.addBody(r.b) : world.removeBody(r.b); }); toast(B2.up ? 'Bumpers up' : 'Bumpers down'); A.SFX.zap(0.4); } }); },
    event: { at: 45, dur: 22, start(E) { dimLights(0.12); const L = new THREE.PointLight(0x9a4aff, S.realistic ? 30 : 10, 30, 1.5); L.userData.keep = true; L.position.set(0, 3, -6); scene.add(L); E.d.L = L; frenzyUntil = performance.now() + 20000; banner('COSMIC BOWLING!'); toast('Double points in the dark'); A.SFX.rage(); },
      update(dt, now, E) { E.d.L.color.setHSL((now * 0.0002) % 1, 0.8, 0.6); alertBar('Cosmic bowling: double points', 1 - (now - E.t0) / 20000); }, end(E) { scene.remove(E.d.L); dimLights(1); frenzyUntil = 0; } },
  },
  greenhouse: {
    intro: 'A sunny glasshouse on a slow afternoon. Nobody needs anything from you. Water the plants, or don’t.',
    jobs: [{ id: 'pots', text: 'Smash 6 flowerpots', ev: 'break', need: 6, test: d => d.key === 'flowerpot' || d.key === 'pot' }, { id: 'glass', text: 'Break 10 glass things', ev: 'break', need: 10, test: d => d.kind === 'glass' },
      { id: 'water', text: 'Water the plants (extinguisher) for 5 s', ev: 'water', need: 5 }],
    update(dt, now, d) { if (W.tool === 'foam' && mouseHeld) { d.wt = (d.wt || 0) + dt; if (d.wt > 1) { d.wt = 0; emit('water'); } } },
    event: { at: 45, dur: 30, start(E) { A.storm(); dimLights(0.75); banner('A shower rolls in'); }, update(dt, now, E) { if (Math.random() < dt * 25) { const [x1, x2, z1, z2] = room.bounds; puff(new THREE.Vector3(rand(x1, x2), 2.4, rand(z1, z2)), 0xc8e0f0, 1, 0.04, 0, 0.5, 0.35, new THREE.Vector3(0, -6, 0)); } }, end() { dimLights(1); } },
  },
  beach: {
    intro: 'A beach shack at sunset, nobody around for miles. Build a sandcastle. Then stomp it.',
    jobs: [{ id: 'build', text: 'Build a sandcastle (E on the marked sand, 3 times)', ev: 'build', need: 3 }, { id: 'stomp', text: 'Stomp the sandcastle', ev: 'castle', need: 1 }, { id: 'bottles', text: 'Smash 5 bottles', ev: 'break', need: 5, test: d => d.key === 'bottle' }],
    setup(d) { ensure('bottle', 7); const s = freeSpot(2.5, 1) || { x: 1.5, z: 1.5 }; const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.62, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(s.x, 0.02, s.z); scene.add(ring);
      d.castle = { s, stage: 0, parts: [], ring }; const ball = I.add('beachball', s.x + 1.5, 0, s.z + 0.5, 0); ball.body.sleep();
      strikes.push({ pos: new THREE.Vector3(s.x, 0.3, s.z), r: 0.5, hit() { if (d.castle.stage >= 3) stompCastle(d); } }); },
    use(d) { const C = d.castle; if (!C || Math.hypot(player.x - C.s.x, player.z - C.s.z) > 1.6 || C.stage >= 3) return false; const sand = S.mat('stone', 0xe8d4a0);
      if (C.stage === 0) C.parts.push(atP(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 0.3, 16), sand), C.s.x, 0.15, C.s.z));
      if (C.stage === 1) for (const [dx, dz] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) C.parts.push(atP(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.3, 10), sand), C.s.x + dx, 0.45, C.s.z + dz));
      if (C.stage === 2) { C.parts.push(atP(new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.35, 10), sand), C.s.x, 0.48, C.s.z)); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.1), new THREE.MeshBasicMaterial({ color: 0xe82a2a, side: THREE.DoubleSide })); f.position.set(C.s.x + 0.08, 0.85, C.s.z); C.parts.push(f); }
      C.parts.forEach(p => { if (!p.parent) { p.castShadow = true; scene.add(p); } }); C.stage++; A.at(new THREE.Vector3(C.s.x, 0.2, C.s.z), () => A.SFX.sweep?.(0.4)); emit('build'); if (C.stage === 3) { toast('Now stomp it (G) or smash it'); } return true; },
    update(dt, now, d) { const C = d.castle; if (C && C.stage >= 3 && pound === null && C.armed && Math.hypot(player.x - C.s.x, player.z - C.s.z) < 2) stompCastle(d); if (C) C.armed = !!pound; },
    event: { at: 45, dur: 40, start(E) { E.d.sun = []; scene.traverse(o => { if (o.isDirectionalLight || o.isHemisphereLight) E.d.sun.push([o, o.intensity, o.color.clone()]); }); banner('The sun is going down'); },
      update(dt, now, E) { const k = Math.min(1, (now - E.t0) / 35000); E.d.sun.forEach(([o, i, c]) => { o.intensity = i * (1 - 0.65 * k); o.color.copy(c).lerp(new THREE.Color(0xff7a3a), k * 0.8); }); } },
  },
  zengarden: {
    intro: 'Raked sand, soft rain, a wind chime. No score and no clock. Take as long as you like.',
    jobs: [{ id: 'rake', text: 'Rake the sand (broom)', ev: 'rake', need: 30 }, { id: 'koi', text: 'Feed the koi 3 times (E by the pond)', ev: 'koi', need: 3 }, { id: 'chime', text: 'Ring the wind chime 3 times', ev: 'chimes', need: 3 }],
    use(d) { (d.lanterns ??= []).length > 10 && (scene.remove(d.lanterns.shift().s)); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex(), color: 0xffc88a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })); s.scale.set(0.35, 0.45, 1);
      s.position.set(player.x - Math.sin(player.yaw) * 0.8, 1.3, player.z - Math.cos(player.yaw) * 0.8); scene.add(s); d.lanterns.push({ s, ph: rand(0, 6) }); emit('lantern'); toast('A paper lantern drifts up'); return true; },
    update(dt, now, d) { (d.lanterns || []).forEach(L => { L.s.position.y += dt * 0.35; L.s.position.x += Math.sin(now * 0.0007 + L.ph) * dt * 0.15; L.s.material.opacity = Math.max(0, 1 - (L.s.position.y - 1.3) / 14); }); },
    event: { at: 60, dur: 40, start(E) { E.d.lamps = room.lamps.map(L => [L.light, L.light.intensity]); banner('Dusk'); }, update(dt, now, E) { const k = Math.min(1, (now - E.t0) / 20000); dimLights(1 - 0.5 * k); E.d.lamps.forEach(([l, i]) => { l.intensity = i * (1 + 3 * k); }); } },
  },
});
function stompCastle(d) { const C = d.castle; C.parts.forEach(p => scene.remove(p)); C.parts = []; C.stage = 0; puff(new THREE.Vector3(C.s.x, 0.3, C.s.z), 0xe8d4a0, 10, 0.5, 0.2, 0.6); A.at(new THREE.Vector3(C.s.x, 0.2, C.s.z), () => { A.SFX.bag?.(1); A.SFX.sweep?.(0.6); }); banner('Castle stomped!'); addScore(120, new THREE.Vector3(C.s.x, 0.5, C.s.z), 'big'); emit('castle'); }

// ---------- Domino runs: a snaking line across the floor that ends at gas cans
function dominoRun() {
  const [x1, x2, z1, z2] = room.bounds, free = (x, z) => x > x1 && x < x2 && z > z1 && z < z2 && !room.obstacles.some(([a, b, c, d]) => x > a - 0.3 && x < b + 0.3 && z > c - 0.3 && z < d + 0.3) && Math.hypot(x - room.start.x, z - room.start.z) > 1.2;
  for (let tries = 0; tries < 12; tries++) {
    let x = rand(x1 + 1, x2 - 1), z = rand(z1 + 1, z2 - 1), a = rand(0, 6.28); const pts = [];
    while (pts.length < 40 && free(x, z)) { pts.push([x, z, a]); a += Math.sin(pts.length * 0.4) * 0.12; x += Math.sin(a) * 0.3; z += Math.cos(a) * 0.3; }
    if (pts.length < 14) continue;
    for (const [px, pz, pa] of pts) { const it = I.add('domino', px, 0, pz, pa); it.body.sleep(); it.born = performance.now(); }
    const [ex, ez, ea] = pts[pts.length - 1];
    for (let k = 1; k <= 2; k++) { const gx = ex + Math.sin(ea) * 0.35 * k, gz = ez + Math.cos(ea) * 0.35 * k; if (free(gx, gz)) { const g = I.add('gascan', gx, 0, gz, ea); g.body.sleep(); } }
    return true;
  }
  return false;
}
// ---------- Break right through a wall into a hidden room behind it
let broken = 0;
function breakThrough(h) {
  const wall = h.object, sz = wall.userData.size; if (!sz || !wall.userData.body || broken >= 2 || room.open) return false;
  const alongX = sz[2] <= 0.25 && sz[0] > 1; if (!alongX && !(sz[0] <= 0.25 && sz[2] > 1)) return false;
  const L = alongX ? sz[0] : sz[2], H = sz[1], T = 0.2, c = wall.position, cu = alongX ? c.x : c.z, wc = alongX ? c.z : c.x;
  const out = Math.sign(alongX ? c.z - player.z : c.x - player.x), DW = 1.6, DH = Math.min(2.3, H - 0.3), CW = 3.4, CD = 3;
  if (L < CW + 0.6 || H < 2.4) return false;
  const u = Math.max(cu - L / 2 + CW / 2 + 0.2, Math.min(cu + L / 2 - CW / 2 - 0.2, alongX ? h.point.x : h.point.z));
  world.removeBody(wall.userData.body); scene.remove(wall); room.statics.splice(room.statics.indexOf(wall), 1);
  for (const p of scene.children) if (p.userData.prop) { const a = p.geometry.attributes.position; for (let i = 0; i < a.count; i += 3) { const x = (a.getX(i) + a.getX(i + 1) + a.getX(i + 2)) / 3, z = (a.getZ(i) + a.getZ(i + 1) + a.getZ(i + 2)) / 3; if (Math.abs((alongX ? x : z) - u) < DW / 2 + 0.25 && Math.abs((alongX ? z : x) - wc) < 0.4 && a.getY(i) < DH + 0.3) for (let k = 0; k < 3; k++) a.setXYZ(i + k, 0, -9, 0); } a.needsUpdate = true; }
  const mat = wall.material, XZ = (a, b) => alongX ? [a, b] : [b, a];
  const box = (lu, ly, lw, pu, py, pw, m = mat) => { if (lu < 0.02) return; const [sx, sz2] = XZ(lu, lw), [px, pz] = XZ(pu, pw); room.box(sx, ly, sz2, m, px, py, pz, { cast: false }); };
  const a0 = cu - L / 2, a1 = u - DW / 2, b0 = u + DW / 2, b1 = cu + L / 2;
  box(a1 - a0, H, T, (a0 + a1) / 2, H / 2, wc); box(b1 - b0, H, T, (b0 + b1) / 2, H / 2, wc); box(DW, H - DH, T, u, DH + (H - DH) / 2, wc); // the wall, now with a ragged doorway
  const cw = wc + out * (T / 2 + CD / 2), back = wc + out * (T / 2 + CD + T / 2);
  box(CW + 2 * T, 0.2, CD + T, u, -0.1, cw + out * T / 2, S.surface('concreteFloor', 2, 2)); box(CW, H, T, u, H / 2, back);
  box(T, H, CD, u - CW / 2 - T / 2, H / 2, cw); box(T, H, CD, u + CW / 2 + T / 2, H / 2, cw); box(CW + 2 * T, 0.2, CD + T, u, H + 0.1, cw + out * T / 2);
  const [lx, lz] = XZ(u, cw), bulb = new THREE.PointLight(0xffd8a0, S.realistic ? 9 : 3, 6, 2); bulb.position.set(lx, H - 0.4, lz); scene.add(bulb);
  // walkable: the doorway and the room behind
  const rect = (u0, u1, w0, w1) => { const [p0, q0] = XZ(Math.min(u0, u1), Math.min(w0, w1)), [p1, q1] = XZ(Math.max(u0, u1), Math.max(w0, w1)); room.extra.push([p0, p1, q0, q1]); };
  rect(u - DW / 2 + 0.35, u + DW / 2 - 0.35, wc - out * 0.6, cw); rect(u - CW / 2 + 0.35, u + CW / 2 - 0.35, wc + out * (T / 2 + 0.35), back - out * (T / 2 + 0.35));
  // a hidden stash: things to smash, worth extra
  const stash = room.pool.filter(k => k !== 'gascan'); for (let i = 0; i < 9; i++) { const [sx, sz2] = XZ(u + rand(-CW / 2 + 0.5, CW / 2 - 0.5), cw + out * rand(-CD / 2 + 0.5, CD / 2 - 0.5)); I.add(pick(stash), sx, 0.05, sz2, rand(0, 6)); }
  for (const m of marks.filter(m => Math.abs((alongX ? m.position.z : m.position.x) - wc) < 0.3 && Math.abs((alongX ? m.position.x : m.position.z) - u) < DW / 2 + 0.2 && m.position.y < DH + 0.2)) m.visible = false;
  for (let i = 0; i < 26; i++) I.shard('stone', rand(0.05, 0.13), 0xb8b0a4, h.point, new CANNON.Vec3(), h.normal.clone().setY(0.2).normalize(), 4, 0.4);
  puff(h.point, 0xc8c0b4, 14, 0.9, 0.3, 0.6); A.at(h.point, () => { A.SFX.stone(1.4, 0.6); A.SFX.boom(); }); shake = Math.max(shake, 0.6); freeze(90); vibrate(160);
  broken++; banner('Breakthrough!'); addScore(100, h.point, 'big'); emit('breakthrough'); addStat('breakthroughs');
  return true;
}
function stayInside() { // keep the player in the room, or in any space opened up behind a wall
  const rs = playerRects(); if (rs.some(([a, b, c, d]) => player.x >= a && player.x <= b && player.z >= c && player.z <= d)) return;
  let best = null, bd = Infinity; for (const [a, b, c, d] of rs) { const x = Math.max(a, Math.min(b, player.x)), z = Math.max(c, Math.min(d, player.z)), dd = Math.hypot(x - player.x, z - player.z); if (dd < bd) { bd = dd; best = [x, z]; } }
  player.x = best[0]; player.z = best[1];
}
function updateRooms(dt, now) {
  updateBoss(now); updateMachines(dt, now); updateFire(dt, now); updateTramps(now); updateFloor(dt, now); updateStorm(now); updateHot(now); updateDraw(); updateSprinklers(dt, now); updateWet(dt); updateCityAlarms(now); updatePet(dt, now); updateZen(dt, now); updateStory(dt, now); updateDisco(now); updateFireworks(dt, now); updateMic(dt, now);
  if (museumAlarm) { museumAlarm.light.intensity = Math.floor(now / 300) % 2 ? (S.realistic ? 60 : 25) : 0; if (now > museumAlarm.until) { museumAlarm.sound?.stop(); museumAlarm.light.intensity = 0; museumAlarm.done = true; } }
  for (const B of breaches) {
    if (now > B.until) { if (B.sound) { B.sound.stop(); B.sound = null; banner('Breach sealed'); } continue; }
    const pull = (body, k) => { const d = B.at.clone().sub(body.position), L = d.length(); if (L > 9) return; body.wakeUp(); d.normalize().multiplyScalar(k * dt * (1 - L / 10)); body.velocity.x += d.x; body.velocity.y += d.y; body.velocity.z += d.z; };
    for (const it of I.list) if (!it.dead && !it.fixed && !it.held) { pull(it.body, 22 / Math.sqrt(Math.max(0.3, it.def.mass))); if (it.body.position.distanceTo(B.at) < 0.7) { I.shatter(it, B.n.clone().negate(), 4, false); addScore(5, B.at, 'small'); emit('vent'); } }
    for (const c of [...I.chunks]) { pull(c.body, 26); if (c.body.position.distanceTo(B.at) < 0.6) { world.removeBody(c.body); scene.remove(c.mesh); I.chunks.splice(I.chunks.indexOf(c), 1); } }
    puff(B.at.clone().addScaledVector(B.n, 0.4), 0xd8e8ff, 1, 0.3, 0, 0.35, 0.6, B.n.clone().multiplyScalar(-4));
  }
  if (room.bowling && room.lanes) for (const L of room.lanes) { // after a roll, count what is down, then reset the pins
    const ballNear = balls.some(b => Math.abs(b.body.position.x - L.x) < 0.7 && b.body.position.z < -8.5);
    if (ballNear) L.rolled = true;
    if (!L.rolled) continue; L.wait += dt; if (L.wait < 3.2) continue;
    const down = L.pins.filter(p => p.dead || new THREE.Vector3(0, 1, 0).applyQuaternion(p.mesh.quaternion).y < 0.8 || p.body.position.y < -0.2).length;
    const at = { x: L.x, y: 1.2, z: -10.5 };
    if (down === 10) { banner('STRIKE!'); addScore(300, at, 'big'); A.SFX.unlock(); addStat('strikes'); emit('strike'); } else if (down > 0) { popup(`${down} pins`, at, 'big'); addScore(down * 15, at, 'small'); }
    if (down > 0) emit('pins', { n: down });
    room.rack(L); A.at(at, () => A.SFX.wood(0.5, 0.8));
    balls = balls.filter(b => { const gone = Math.abs(b.body.position.x - L.x) < 0.7 && b.body.position.z < -8.5; if (gone) { world.removeBody(b.body); scene.remove(b.mesh); } return !gone; }); // the ball comes back
  }
}

// ---------- blackout: any room in the dark with a flashlight (unlocked by "Lights out")
const isDark = () => opts.dark && (save.ach.lamps || opts.gm === 'job');
function applyBlackout() {
  if (!isDark()) return;
  scene.traverse(o => { if (o.isLight) o.intensity *= o.isHemisphereLight ? 0.08 : 0.04; });
  for (const L of room.lamps) { L.broken = true; L.light.intensity = 0; L.meshes.forEach(m => { m.visible = false; m.userData.broken = true; }); }
  const torch = new THREE.SpotLight(0xfff4e0, S.realistic ? 9 : 6, 14, 0.45, 0.5, 1); torch.position.set(-0.1, 0.1, 0.25); torch.castShadow = true; // decay 1 so the weapon close by isn't blown out
  torch.target.position.set(0, -0.15, -1); camera.add(torch, torch.target);
  scene.environment = null; // no ambient reflections in the dark
  scene.fog && scene.fog.color.setHex(0x050508); scene.background = new THREE.Color(0x050508);
}

// ---------- session flow
let modelsReady = null;
const headReady = preloadClayBody().then(() => { if (state === 'menu' && opts.scene === 'studio') build(); });
// ---------- the way in, the last hit, and the walk back through it
let gear = null, finale = null, tour = null, bail = false, lastP = null;
const cineOk = () => save.set.cine && !vr.on;
function cine(lbl, big, sub = '', hint = '') { $('cine').classList.remove('hidden'); for (const [k, v] of [['cineLbl', lbl], ['cineBig', big], ['cineSub', sub], ['cineHint', hint]]) if ($(k).textContent !== String(v)) $(k).textContent = v; }
const cineOff = () => $('cine').classList.add('hidden');
const fitBox = () => { const s = room.shell; s ? setRoomBox([-s.w / 2, 0, s.oz - s.d / 2], [s.w / 2, s.h, s.oz + s.d / 2]) : setRoomBox([-1e3, 0, -1e3], [1e3, 1e3, 1e3]); };

// gloves on, visor down, weapon off the rack, door up. The real camera, arms and weapon move into the gear room and back out again.
const ease = k => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
async function entrance() {
  const J = job(), list = J?.weapon ? [J.weapon] : opts.scene === 'studio' ? (W.hands ? [] : [opts.weapon]) : Object.keys(WEAPONS).filter(unlocked); // this is where you choose: everything you own is on the rack
  const R = buildGear(S, list.map(k => { if (k === 'hands') return null; const w = buildWeapon(k); if (opts.goldSkin && goldOk()) goldify(w); return w; }), J ? J.name : SCENES[opts.scene].name), expo = renderer.toneMappingExposure, glow = S.bloom?.threshold, t0 = performance.now();
  await texturesReady(3000); if (S.bloom) S.bloom.threshold = 2.2;
  const visor = new THREE.Group(), shell = new THREE.Mesh(new THREE.SphereGeometry(0.17, 40, 20, Math.PI, Math.PI, Math.PI * 0.31, Math.PI * 0.4), new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: S.realistic ? 0.012 : 0.07, side: THREE.DoubleSide, depthWrite: false })); visor.add(shell); // half a clear shell in front of the eyes, with a dark brow band
  for (const [a, r] of [[0.31, 0.007], [0.71, 0.004]]) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.17 * Math.sin(Math.PI * a), r, 8, 40, Math.PI), S.mat('plastic', 0x16161a)); b.rotation.x = -Math.PI / 2; b.position.y = 0.17 * Math.cos(Math.PI * a); visor.add(b); }
  visor.position.y = 0.4; visor.visible = false; camera.add(visor); R.scene.add(camera); R.scene.environment = scene.environment; setRoomBox([-R.size[0] / 2, 0, -R.size[2] / 2], [R.size[0] / 2, R.size[1], R.size[2] / 2]); renderer.toneMappingExposure = 1;
  pivot.visible = false; state = 'gear'; for (const id of ['lobby', 'end', 'career', 'hud', 'touch']) $(id).classList.add('hidden');
  gear = { R, J, list, sel: Math.max(0, list.indexOf(opts.weapon)), visor, beat: 'gloves', t: 0, x: 0.2, z: 1.2, yaw: 0, pitch: -0.2, walked: 0, tick: 0, slide: 0, armed: false, from: 0, roll: 0 }; gear.from = gear.roll = rackFrom(gear);
  await new Promise(done => { gear.done = done; });
  if (list.length && !gear.armed) equip(list[gear.sel]);
  visor.removeFromParent(); scene.add(camera); R.scene.traverse(o => { o.geometry?.dispose(); if (o.isLight) o.shadow?.map?.dispose(); }); fitBox(); renderer.toneMappingExposure = expo; if (S.bloom) S.bloom.threshold = glow; gear = null; cineOff(); flash(1);
  const late = performance.now() - t0; rushT += late; bossAt += late; // nothing in the room was waiting for you
}
const rackFrom = g => Math.max(0, Math.min(g.list.length - 6, Math.max(g.sel - 4, Math.min(g.sel - 1, g.from)))); // six pegs show, the rest roll in from the ends
function gearBeat(b) { gear.beat = b; gear.t = 0; gear.tick = 0; }
function gearNext() { // a click moves things along
  const b = gear.beat; if (b === 'gloves') gearBeat('visor'); else if (b === 'visor') gearBeat(gear.list.length ? 'rack' : 'door'); else if (b === 'rack') { if (gear.list[gear.sel] === 'hands') { equip('hands'); gearBeat('door'); } else gearBeat('take'); } else if (b === 'door') gear.done();
}
function gearPick(d) { if (gear.beat !== 'rack' || gear.list.length < 2) return; const n = Math.max(0, Math.min(gear.list.length - 1, gear.sel + d)); if (n !== gear.sel) { gear.sel = n; gear.from = rackFrom(gear); gear.t = 0; A.play('metalfall', 0.12, 1.6); } }
const armRest = (side, dt) => arms.hold(side, hc.set(side * 0.36, -0.52, -0.42), ha.set(side * -0.35, 0.75, -0.55), 0.034, 'rest', dt);
function gearFrame(dt, now) {
  const g = gear, R = g.R; g.t += dt; const t = g.t, once = (at, fn) => { if (t >= at && g.tick < at) { g.tick = at; fn(); } };
  const tall = camera.aspect < 1, rz = tall && g.list.length ? R.pegs[g.sel].userData.home.z + g.from * R.gap : -0.2; // on a phone held upright the view slides along the rack instead
  const [tx, tz, ty, tp] = { gloves: [0.15, 0.7, 0, -0.4], visor: [0.1, 0.6, 0, 0.02], rack: [tall ? -0.1 : -0.38, rz, Math.PI / 2, -0.22], take: [-0.74, rz, Math.PI / 2, -0.1], door: [0, t < 1.1 ? 0.35 : R.zf - 0.45, 0, -0.02] }[g.beat], k = 1 - Math.exp(-(g.beat === 'door' && t > 1.1 ? 1.9 : 4.5) * dt), ox = g.x, oz = g.z;
  g.x += (tx - g.x) * k; g.z += (tz - g.z) * k; g.yaw += (ty - g.yaw) * k; g.pitch += (tp - g.pitch) * k; g.walked += Math.hypot(g.x - ox, g.z - oz); if (g.walked > 0.62) { g.walked = 0; A.SFX.step('stone', false); }
  breathT += dt * 1.8; player.bob = g.walked * 5; camera.position.set(g.x, 1.65 + Math.sin(g.walked / 0.62 * Math.PI) * 0.018 + breathe() * 0.6, g.z); camera.rotation.set(g.pitch, g.yaw, 0); camera.updateMatrixWorld(true); arms.group.visible = true;
  const brief = g.J ? [`Job ${JOBS.indexOf(g.J) + 1} · ${g.J.client}`, g.J.name, g.J.brief] : ['Get ready', SCENES[opts.scene].name, ''], tap = isTouch ? 'Tap' : 'Click';
  if (g.beat === 'gloves') { // one hand tugs the other's cuff tight, then they swap
    cine(...brief, isTouch ? 'Tap to hurry' : 'Click to hurry · Space to skip'); const half = Math.min(1, Math.floor(t / 1.15)), s = half ? 1 : -1, q = t - half * 1.15, tug = Math.max(0, Math.sin(q / 1.15 * Math.PI * 4)) * 0.045, me = arms.arms[s < 0 ? 0 : 1];
    arms.hold(s, hc.set(s * 0.07, (tall ? -0.04 : -0.13) + breathe(), tall ? -0.62 : -0.5), ha.set(s * -0.5, 1, -0.25), 0.05 - 0.03 * Math.abs(Math.sin(q * 5)), 'glove' + s, dt); hb.subVectors(me.elbow.position, me.wrist.position).normalize(); hc.copy(me.wrist.position).addScaledVector(hb, 0.03 + tug); arms.hold(-s, hc, ha.copy(hb), 0.036, 'tug' + s, dt * 1.3);
    for (const a of [0.12, 0.7, 1.27, 1.85]) once(a, () => A.play('scuff', 0.4, 1.35)); once(2.25, () => A.play('slap', 0.25, 1.1)); if (t > 2.3) gearNext();
  } else if (g.beat === 'visor') {
    cine(...brief, g.J && t > 0.2 && g.J.brief.length > 60 ? `${tap} when you're ready` : ''); g.visor.visible = true; g.visor.position.y = 0.4 * (1 - ease(t / 0.75)); const y = Math.min(0.1, g.visor.position.y), dn = ease((t - 0.85) / 0.4);
    if (dn < 1) for (const side of [-1, 1]) arms.hold(side, hc.set(side * (0.17 + 0.12 * dn), y - 0.5 * dn, -0.32 - 0.06 * dn), ha.set(side * -0.7, 0.2, -0.7), 0.012, 'visor', dt * 1.4); else { armRest(-1, dt); armRest(1, dt); }
    once(0.1, () => A.play('scuff', 0.3, 0.9)); once(0.72, () => { A.play('plastic', 0.3, 1.5); A.play('thud', 0.2, 1.4); }); if (t > (g.J ? 3.4 : 1.35)) gearNext();
  } else if (g.beat === 'rack' || g.beat === 'take') {
    const key = g.list[g.sel], w = WEAPONS[key]; if (g.beat === 'rack') { cine(g.J?.weapon ? 'The client wants this one' : 'Pick your weapon', w.name, w.desc, g.list.length < 2 ? `${tap} to take it` : isTouch ? `◀ ${g.sel + 1} of ${g.list.length} ▶ · Tap the sides to choose, the middle to take it` : `${g.sel + 1} of ${g.list.length} · A and D or the mouse to choose · Click to take it`); if (t > 1.6 && g.list.length < 2) gearNext(); }
    g.roll += (g.from - g.roll) * Math.min(1, dt * 10); R.pegs.forEach((p, i) => { const on = i === g.sel, h = p.userData.home; p.visible = i > g.roll - 0.5 && i < g.roll + 5.5; p.position.z = h.z + g.roll * R.gap; p.position.x += (h.x + (on ? 0.12 : 0) - p.position.x) * Math.min(1, dt * 10); }); R.lamp.target.position.z += (R.pegs[g.sel].position.z - R.lamp.target.position.z) * Math.min(1, dt * 8);
    armRest(-1, dt); const peg = R.pegs[g.sel]; if (g.beat === 'rack') armRest(1, dt); else { camera.worldToLocal(hc.copy(peg.position)); hc.y -= 0.12; arms.hold(1, hc, ha.set(0, 1, 0), 0.024, 'reach', dt);
      if (g.t > 0.3) { equip(key); peg.visible = false; peg.updateMatrixWorld(true); g.m0 = camera.matrixWorld.clone().invert().multiply(peg.matrixWorld); g.p0 = new THREE.Vector3(); g.q0 = new THREE.Quaternion(); g.m0.decompose(g.p0, g.q0, hb); g.p0.y -= 0.4 * hb.y; g.armed = true; g.slide = 0; swingT = -1; A.play('keys', 0.35, 0.9); setTimeout(() => A.play('wood', 0.25, 1.2), 100); arms.group.visible = true; gearBeat('door'); } }
  } else { // the door rattles up, light pours in, and you walk out into it
    cine(...brief); const up = ease((t - 0.35) / 1.5); R.door.position.y = up * R.doorH * 0.985; R.day.intensity = R.dayMax * up; if (!g.armed) { for (const side of [-1, 1]) arms.hold(side, hc.set(side * (0.2 - 0.12 * ease(Math.sin(Math.min(1, t / 0.9) * Math.PI))), -0.22 + breathe(), -0.44), ha.set(-side * 0.35, 0.9, -0.35), 0.009, 'fist', dt, hb.set(side * 0.18, -0.55, 1)); once(0.45, () => A.play('punch', 0.3, 1.3)); } // bare hands: knuckles together
    once(0.3, () => A.play('shutter', 0.6)); if (t > 3.1 || g.z < R.zf + 0.15) g.done();
  }
  if (g.armed) { pivot.visible = true; W.hands ? poseHands() : poseWeapon(dt); g.slide = Math.min(1, g.slide + dt / 0.55); if (g.slide < 1) { const q = ease(g.slide); pivot.position.lerpVectors(g.p0, hc.copy(pivot.position), q); pivot.quaternion.copy(g.q0.clone().slerp(pivot.quaternion, q)); } updateArms(dt); }
  S.render(R.scene, camera, now / 1000);
}

// time's up: the world slows down and you get one more. If it lands, the camera swings round to watch it
function callTime(rdt, now) {
  if (bail || !cineOk() || room.zen || driving) return endSession();
  if (!finale) { finale = { t: 0 }; banner('Last hit!'); A.SFX.body(1.2); A.SFX.whoosh(true); return; }
  finale.t += rdt; slowUntil = now + 60; if (finale.t > 2.6) endSession();
}
function wrapUp() { if (finale || state !== 'play') return; if (bail || !cineOk() || !lastP || driving) endSession(); else watch(lastP); }
function watch(p) { finale = { t: 0, p, from: camera.position.clone(), q: camera.quaternion.clone(), a: Math.atan2(camera.position.z - p.z, camera.position.x - p.x), r: Math.min(2.1, Math.max(1.25, Math.hypot(camera.position.x - p.x, camera.position.z - p.z))) }; setHighlight(null); mouseHeld = false; $('hud').classList.add('hidden'); $('touch').classList.add('hidden'); A.SFX.body(1.4); }
function watchCamera() {
  const F = finale, k = ease(F.t / 1.7), [x1, x2, z1, z2] = room.bounds, a = F.a + 0.85 * k * (F.side ||= Math.random() < 0.5 ? -1 : 1), r = F.r * (1 - 0.18 * k), n = ease(F.t / 0.4);
  hc.set(Math.max(x1, Math.min(x2, F.p.x + Math.cos(a) * r)), Math.max(floorY + 0.35, F.p.y + 0.42 - 0.2 * k), Math.max(z1, Math.min(z2, F.p.z + Math.sin(a) * r))); camera.position.copy(hc); camera.lookAt(F.p.x, F.p.y + 0.05, F.p.z); camera.position.lerpVectors(F.from, hc, n); camera.quaternion.copy(F.q.clone().slerp(camera.quaternion, n));
  const fov = viewFov() - 16 * n; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); } pivot.visible = false;
}

// then a slow walk through what you did, with the numbers coming up one at a time
function startTour(rating) {
  if (!cineOk() || !smashed || bail && isFinite(timeLeft) && !['zen', 'build'].includes(opts.gm) || opts.gm === 'clean') { tour = null; return Promise.resolve(); }
  const all = I.mess(), every = Math.ceil(all.length / 260), mess = all.filter((_, i) => i % every === 0).concat(loose.map(l => [l.body.position.x, l.body.position.z, 5])), top = Object.entries(byKind).sort((a, b) => b[1] - a[1])[0];
  const lines = [[smashed, smashed === 1 ? 'thing smashed' : 'things smashed']]; if (top && top[1] > 1 && top[1] < smashed) lines.push([top[1], `of them ${{ glass: 'glass', ceramic: 'china', electronics: 'electronics', wood: 'wooden', stone: 'stone', plastic: 'plastic', fabric: 'soft', paper: 'paper' }[top[0]] || top[0]}`]); if (!room.zen) { if (bestCombo > 2) lines.push([bestCombo, 'hits in your best combo']); lines.push([score, rating]); }
  tour = { path: planTour({ bounds: room.bounds, obstacles: room.obstacles, mess, start: player }), i: 0, x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch, v: 0, t: 0, li: -1, lines, bob: 0 };
  if (camera.fov !== viewFov()) { camera.fov = viewFov(); camera.updateProjectionMatrix(); } cine('', '', '', isTouch ? 'Tap to skip' : 'Click to skip'); return new Promise(done => { tour.done = done; });
}
function endTour() { if (!tour?.done) return; cineOff(); const d = tour.done; tour.done = null; d(); }
function tourFrame(dt) { // keeps strolling quietly behind the score panel once the numbers are done
  const T = tour, P = T.path; T.t += dt; const to = P[Math.min(T.i + 1, P.length - 1)], dx = to.x - T.x, dz = to.z - T.z, d = Math.hypot(dx, dz), last = T.i + 1 >= P.length - 1; if (d < 0.15 && !last) T.i++;
  T.v += ((d > 0.1 ? Math.min(1.05, last ? d * 1.2 : 1.05) : 0) - T.v) * Math.min(1, dt * 2.5); if (d > 0.02) { T.x += dx / d * Math.min(d, T.v * dt); T.z += dz / d * Math.min(d, T.v * dt); }
  const was = Math.floor(T.bob); T.bob += T.v * dt / 0.68; if (Math.floor(T.bob) !== was && T.done) A.SFX.step(STEP[opts.scene] || 'stone', ['glass', 'ceramic'].includes(I.near(T.x, T.z, 0.45)));
  const L = to.look, yaw = L ? Math.atan2(T.x - L.x, T.z - L.z) : T.yaw + 0.25, pit = L ? Math.max(-0.75, -Math.atan2(1.25, Math.hypot(L.x - T.x, L.z - T.z))) : -0.2, k = 1 - Math.exp(-1.7 * dt); T.yaw += Math.atan2(Math.sin(yaw - T.yaw), Math.cos(yaw - T.yaw)) * k; T.pitch += (pit - T.pitch) * k;
  camera.position.set(T.x, 1.55 + floorY + Math.sin(T.bob * Math.PI * 2) * 0.014, T.z); camera.rotation.set(T.pitch, T.yaw, Math.sin(T.bob * Math.PI) * 0.004);
  if (!T.done) return; const li = Math.floor((T.t - 0.5) / 2); if (li >= T.lines.length) return endTour(); if (li < 0) return;
  const [n, text] = T.lines[li], q = (T.t - 0.5) - li * 2; cine('', Math.round(n * (1 - Math.pow(1 - Math.min(1, q / 0.8), 3))).toLocaleString(), text, isTouch ? 'Tap to skip' : 'Click to skip'); if (q > 0.8 && T.li !== li) { T.li = li; A.play('thud', 0.35, 0.8); }
}
addEventListener('pointerdown', e => { if (gear) { const x = e.clientX / innerWidth; isTouch && gear.beat === 'rack' && (x < 0.33 || x > 0.67) ? gearPick(x < 0.33 ? -1 : 1) : gearNext(); } else if (tour?.done && tour.t > 0.4) endTour(); });
addEventListener('keydown', e => { if (e.repeat) return; if (gear) { if (e.code === 'KeyA' || e.code === 'ArrowLeft') gearPick(-1); else if (e.code === 'KeyD' || e.code === 'ArrowRight') gearPick(1); else if (e.code === 'Space') { e.preventDefault(); gear.done(); } else if (e.code === 'Enter' || e.code === 'KeyE') gearNext(); } else if (tour?.done && ['Space', 'Enter', 'Escape'].includes(e.code)) { e.preventDefault(); endTour(); } });
document.addEventListener('mousemove', e => { if (gear?.beat !== 'rack') return; gear.drag = (gear.drag || 0) + e.movementX; if (Math.abs(gear.drag) > 90) { gearPick(Math.sign(gear.drag)); gear.drag = 0; } });

// ---------- the career: paid jobs, stars, upgrades
let beforeJob = null, jobRes = null;
const job = () => opts.gm === 'job' ? JOBS.find(j => j.id === opts.job) : null, up = id => job() ? save.career.up[id] || 0 : 0; // upgrades only count on jobs, so free-play scores stay fair
const starText = n => '★'.repeat(n) + '☆'.repeat(3 - n);
function startJob(j) { if (lockOf(save.career, j)) return; beforeJob ||= { gm: opts.gm, scene: opts.scene, weapon: opts.weapon, dark: opts.dark }; const w = j.weapon || (beforeJob.weapon === 'broom' ? 'bat' : beforeJob.weapon); Object.assign(opts, { gm: 'job', job: j.id, scene: j.scene, weapon: w, dark: !!j.dark }); startSession(true); }
function leaveJob() { if (beforeJob) Object.assign(opts, beforeJob); beforeJob = null; }
function renderCareer() {
  const c = save.career, next = nextJob(c); $('careerCash').textContent = `$${c.cash.toLocaleString()} · ${totalStars(c)} of ${JOBS.length * 3} stars`;
  $('jobList').innerHTML = JOBS.map((j, i) => { const lock = lockOf(c, j); return card(j === next, `<b>${lock ? '🔒 ' : ''}${i + 1}. ${j.name}</b><small>${j.client} · ${SCENES[j.scene].name} · ${j.time + 10 * (c.up.time || 0)} seconds</small>${lock ? `<small>${lock}</small>` : `<small>${j.goals.map((g, k) => `${k ? '☆' : '★'} ${g.text}`).join('<br>')}</small>`}<small class="best">${c.stars[j.id] ? starText(c.stars[j.id]) + ' · ' : ''}$${j.pay} a star</small>`, `data-j="${j.id}"`, !!lock); }).join('');
  $('upList').innerHTML = UPGRADES.map(u => { const n = c.up[u.id] || 0, p = priceOf(c, u); return card(false, `<b>${u.name}</b><small>${u.desc}</small><small class="best">Level ${n} of ${u.cost.length} · ${p == null ? 'Complete' : `Buy for $${p}`}</small>`, `data-u="${u.id}"`, p == null || c.cash < p); }).join('');
}
function openCareer() { $('lobby').classList.add('hidden'); renderCareer(); $('career').classList.remove('hidden'); }
$('careerBtn').onclick = openCareer;
$('careerBack').onclick = () => { $('career').classList.add('hidden'); renderLobby(); $('lobby').classList.remove('hidden'); };
$('jobList').onclick = e => { const b = e.target.closest('[data-j]'); if (b && !b.classList.contains('locked')) startJob(JOBS.find(j => j.id === b.dataset.j)); };
$('upList').onclick = e => { const b = e.target.closest('[data-u]'); if (b && buy(save.career, b.dataset.u)) { persist(); A.SFX.coin(); renderCareer(); } };

async function startSession(intro) {
  finale = tour = lastP = jobRes = null; bail = false; cineOff(); if (intro === true && !isTouch && !vr.on) lockMouse(); // ask while the click still counts
  A.initAudio(); A.setVolume(save.vol); A.setRoom(opts.scene);
  if (opts.scene === 'studio') { $('start').textContent = 'Loading…'; await Promise.race([headReady, new Promise(r => setTimeout(r, 20000))]); $('start').textContent = 'Start smashing'; }
  if (opts.mode === 'realistic' && modelsReady) { const say = () => loading.n < loading.of && (['lobby', 'end', 'career'].forEach(id => $(id).classList.add('hidden')), 1) && cine('', `Loading ${Math.round(loading.n / loading.of * 100)}%`, 'Only the first time takes a while'), tick = setInterval(say, 200); say(); await modelsReady; clearInterval(tick); cineOff(); }
  if (job()?.weapon) opts.weapon = job().weapon; build(); if (S.realistic) { $('start').textContent = 'Loading…'; await settleLight(); $('start').textContent = 'Start smashing'; } startMic();
  if (intro === true && cineOk()) await entrance();
  Object.assign(player, { x: room.start.x, z: room.start.z, yaw: 0, pitch: -0.18 });
  timeLeft = room.zen ? Infinity : opts.gm === 'targets' ? 90 : opts.gm === 'classic' ? SESSION : job() ? job().time + 10 * up('time') : Infinity; document.body.classList.toggle('zen', !!room.zen);
  score = 0; smashed = 0; combo = 0; bestCombo = 0; rageMeter = 0; rageUntil = 0; document.body.classList.remove('rage'); byKind = {}; restocking = false; throws = 0;
  keys.KeyC = false; bod.effort = 0;
  elapsed = 0; figureDowned = false; targetsHit = 0; kick = 0; goldenAt = performance.now() + 8000;
  if (opts.gm === 'attack') { I.batch(room.pool, room.slots, 8); I.pyramid(room.slots); }
  if (opts.gm === 'targets') for (let i = 0; i < 4; i++) spawnTarget();
  state = 'play'; paused = false;
  replay.start();
  mission = null; nextMission = performance.now() + 9000; $('mission').classList.add('hidden'); $('tut').classList.add('hidden'); tut = null;
  if (!save.tut || tutAgain) { tutAgain = false; startTut(); }
  for (const id of ['modeScreen', 'lobby', 'end', 'pause', 'achScreen', 'career']) $(id).classList.add('hidden');
  $('hud').classList.remove('hidden'); if (isTouch) $('touch').classList.remove('hidden');
  A.setMusicStyle(opts.gm === 'zen' || room.calm ? 'calm' : 'heavy'); A.setMusic(opts.music, true); A.startAmbience(room.amb); startStorm(); startStory(); for (const [k, n] of Object.entries(job()?.stock || {})) ensure(k, n); disco = null; startDisco();
  banner({ classic: 'Go!', zen: 'Relax', attack: 'Clear the room!', targets: 'Hit the targets!', build: 'Build it, then break it', job: job()?.name }[opts.gm]);
  $('palette').classList.toggle('hidden', opts.gm !== 'build'); if (W.tool === 'broom') spawnBin();
  if (!isTouch && !vr.on && !document.pointerLockElement) lockMouse();
}
function endSession() {
  const J = job(), goals = story?.jobs; finale = null; if (camera.fov !== viewFov() && !vr.on) { camera.fov = viewFov(); camera.updateProjectionMatrix(); }
  if (vr.on) { setTimeout(() => { vrBanner(`Time! Score ${score.toLocaleString()}`, 5000); }, 50); setTimeout(() => { if (vr.on && state === 'end') startSession(); }, 6500); }
  state = 'end'; mouseHeld = false; dropHeld(); endStory(); stopMic(); pressSnd?.stop(); pressSnd = null; fireSnd?.stop(); fireSnd = null; stopSprinklers(); cityAlarms.forEach(a => a.sound?.stop()); cityAlarms = []; setHighlight(null); document.exitPointerLock?.(); A.SFX.buzzer(); A.setMusic(opts.music, false); A.stopAmbience();
  document.body.classList.remove('rage'); $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
  const before = Object.keys(WEAPONS).filter(unlocked);
  save.points += score; save.smashed += smashed; maxStat('round', smashed);
  if (tut) { tut = null; $('tut').classList.add('hidden'); } mission = null; $('mission').classList.add('hidden');
  const attack = opts.gm === 'attack', cleared = attack && remaining() === 0;
  const key = bestKey(opts.scene), list = save.best[key] || [], entry = { score, smashed, w: opts.weapon, d: Date.now(), time: cleared ? Math.round(elapsed * 10) / 10 : null };
  if ((!attack || cleared) && !['build', 'clean', 'job'].includes(opts.gm)) { list.push(entry); list.sort((a, b) => attack ? a.time - b.time : b.score - a.score); save.best[key] = list.slice(0, 5); }
  const opened = J && !save.career.stars[J.id]; if (J) jobRes = settleJob(save.career, J, goals || [{}], score); persist();
  const fresh = Object.keys(WEAPONS).filter(k => unlocked(k) && !before.includes(k));
  if (siren) { siren.stop(); siren = null; } alarms.forEach(a => a.sound?.stop()); toolStop(); if (driving) exitCar(); museumAlarm?.sound?.stop(); breaches.forEach(b => { b.sound?.stop(); b.sound = null; }); cars.forEach(c => { c.alarm?.stop(); c.alarm = null; }); A.setRain(0); $('palette').classList.add('hidden');
  $('cleanBtn').classList.toggle('hidden', opts.gm === 'clean' || I.messy() < 12);
  $('rating').textContent = opts.gm === 'clean' ? (I.messy() === 0 ? 'Spotless. Feel better?' : `Swept ${swept} pieces`) : busted ? 'Busted! The cops got you' : attack ? (cleared ? `Cleared in ${fmtTime(elapsed)}` : 'Room not cleared')
    : opts.gm === 'zen' ? 'Feeling better?' : opts.gm === 'targets' ? `${targetsHit} targets hit`
    : smashed < 10 ? 'Mildly annoyed' : smashed < 25 ? 'Properly cross' : smashed < 45 ? 'Furious' : 'Absolute menace';
  const stat = (l, v) => `<div class="stat"><div class="lbl">${l}</div><div class="val">${v}</div></div>`;
  $('stats').innerHTML = stat('Score', score) + stat('Smashed', smashed) + stat('Best combo', 'x' + bestCombo) + stat('Throws', throws) +
    ['glass', 'ceramic', 'electronics', 'wood', 'stone', 'plastic', 'fabric', 'paper'].filter(k => byKind[k]).map(k => stat(k[0].toUpperCase() + k.slice(1), byKind[k])).join('');
  const rows = save.best[key] || [], rank = rows.indexOf(entry);
  $('scores').innerHTML = `<div class="lbl">Your ${attack ? 'fastest clears' : 'top scores'}: ${SCENES[opts.scene].name}, ${GMODES[opts.gm]?.name || 'Clean-up'} (${opts.mode})</div>` + (rows.length ? rows.map((e, i) =>
    `<div class="score-row${i === rank ? ' me' : ''}"><span>${i + 1}.</span><span>${attack ? fmtTime(e.time) : e.score.toLocaleString()}</span><span>${e.smashed} smashed</span><span>${WEAPONS[e.w]?.name || ''}</span></div>`).join('') : '<div class="score-row"><span></span><span>No clears yet</span></div>');
  if (opts.gm !== 'clean') { $('endTitle').textContent = "Time's up"; $('again').textContent = 'Smash again'; $('changeScene').textContent = 'Change room or weapon'; }
  if (J) { const R = jobRes, C = save.career, all = JOBS.every(j => C.stars[j.id]), nx = R.stars ? nextJob(C) : null; $('endTitle').textContent = R.stars ? 'Job done' : 'Not this time'; $('rating').textContent = R.stars ? `${starText(R.stars)} Paid $${(R.wage + R.tip).toLocaleString()}` : `No pay: ${goals?.[0].text.toLowerCase() || 'the main goal'} was the job`;
    $('scores').innerHTML = `<div class="lbl">${J.name}, for ${J.client}</div>` + (goals || []).map(g => { const ok = g.avoid ? !g.failed : g.done; return `<div class="score-row goal${ok ? ' me' : ''}"><span>${ok ? '★' : '☆'}</span><span>${g.text}</span></div>`; }).join('') + `<div class="score-row goal"><span></span><span>${R.wage ? `$${R.wage} for new stars, ` : ''}$${R.tip} tip. You have $${C.cash.toLocaleString()}${all && opened ? '. That was the whole board. Nobody left to hire you, for now' : ''}</span></div>`;
    $('again').textContent = nx ? 'Next job' : 'Try again'; $('changeScene').textContent = 'Job board'; if (opened && R.stars) for (const s of Object.values(SCENES)) if (s.job === J.id) fresh.push(s); }
  $('replayBox').classList.add('hidden'); const seen = startTour($('rating').textContent); seen.then(() => { if (state === 'end') $('end').classList.remove('hidden'); });
  Promise.all([replay.stop(), seen]).then(() => { if (state === 'end' && replay.best) { $('replayBox').classList.remove('hidden'); playReplay(); } });
  $('unlocks').innerHTML = fresh.map(k => `<div class="unlock">Unlocked: ${k.name ? 'the ' + k.name + ' room, open in free play' : WEAPONS[k].name}</div>`).join('');
  if (fresh.length) setTimeout(() => A.SFX.unlock(), 900);
}
const fmtTime = t => t == null ? '-' : `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const bestKey = sc => opts.gm === 'classic' ? `${opts.mode}:${sc}` : `${opts.mode}:${sc}:${opts.gm}`;
function playReplay() {
  const c = $('replayCanvas'), b = $('saveClip'); c.width = 640; c.height = 360; b.disabled = true; b.textContent = 'Preparing clip…';
  replay.play(c, `+${replay.best.peak} in 1.5 seconds`).then(() => { b.disabled = !replay.clip; b.textContent = replay.clip ? 'Save clip' : 'Clip not available'; });
}
function lockMouse() { try { const r = $('c').requestPointerLock?.(); r && r.catch && r.catch(() => {}); } catch (e) {} }
let pausedAt = 0;
function shiftClocks(dt) { // timed events run on game time: a pause shouldn't eat into a countdown or set one off
  if (frenzyUntil) frenzyUntil += dt; if (!story) return; story.evAt += dt; story.t0 += dt; const E = story.ev; if (!E) return; const t0 = E.t0; E.t0 += dt;
  for (const [k, v] of Object.entries(E.d)) if (typeof v === 'number' && v > t0 - 1000 && v < pausedAt + 120000) E.d[k] = v + dt;
  if (E.d.B?.until) E.d.B.until += dt; }
function setPaused(p) {
  if (state !== 'play') return; if (p && !paused) pausedAt = performance.now(); if (!p && paused && pausedAt) shiftClocks(performance.now() - pausedAt); paused = p; mouseHeld = false; charging = false;
  joyId = lookId = null; joy.x = joy.y = 0; $('joy').classList.add('hidden'); $('knob').style.transform = ''; // the menu swallows the finger lifting off
  $('pause').classList.toggle('hidden', !p); p ? A.suspend() : A.resume();
}
function toLobby() {
  leaveJob(); tour = null; cineOff();
  state = 'menu'; A.stopAmbience(); A.setMusic(opts.music, false);
  for (const id of ['end', 'pause', 'hud', 'touch', 'modeScreen', 'career']) $(id).classList.add('hidden');
  renderLobby(); $('lobby').classList.remove('hidden'); build();
}

// ---------- menus
function renderMode() {
  $('gpuNote').textContent = gpu.name ? `Your graphics: ${gpu.name.replace(/ANGLE \(|\)$/g, '').slice(0, 80)}. Suggested realistic quality: ${gpu.tier}.` : '';
  $('modeScreen').classList.remove('hidden');
}
function card(sel, inner, data, locked) { return `<button class="card${sel ? ' sel' : ''}${locked ? ' locked' : ''}" ${data}>${inner}</button>`; }
function renderLobby() {
  $('modeName').textContent = opts.mode === 'realistic' ? 'Realistic' : 'Stylized';
  $('gmodes').innerHTML = Object.entries(GMODES).map(([k, m]) => card(k === opts.gm, `<b>${m.name}</b><small>${m.desc}</small>`, `data-g="${k}"`)).join('');
  $('scenes').innerHTML = Object.entries(SCENES).map(([k, s]) => { const b = save.best[bestKey(k)]?.[0];
    const best = b ? (opts.gm === 'attack' ? `Best: ${fmtTime(b.time)}` : `Best: ${b.score.toLocaleString()}`) : '';
    const shut = s.job && !save.career.stars[s.job]; return card(k === opts.scene, `<b>${shut ? '🔒 ' : save.done[k] ? '✓ ' : ''}${s.name}</b><small>${s.desc}</small>${best ? `<small class="best">${best}</small>` : ''}`, `data-s="${k}"`, shut); }).join('');
  { const c = save.career, n = nextJob(c); $('careerInfo').textContent = `${JOBS.filter(j => c.stars[j.id]).length} of ${JOBS.length} jobs done · ${totalStars(c)} stars · $${c.cash.toLocaleString()}${n ? ` · Next: ${n.name}` : ''}`; }
  const rack = save.set.cine && opts.scene !== 'studio'; $('weaponLbl').textContent = rack ? 'Weapons and unlocks (you pick one from the rack on your way in)' : 'Pick your weapon'; if (!rack) $('weaponBox').open = true;
  $('weapons').innerHTML = Object.entries(WEAPONS).map(([k, w]) => { const ok = unlocked(k);
    return card(k === opts.weapon, `<b>${ok ? '' : '🔒 '}${w.name}</b><small>${ok ? w.desc : 'Unlock: ' + unlockText(w.unlock)}</small>`, `data-w="${k}"`, !ok); }).join('');
  $('qualityRow').classList.toggle('hidden', opts.mode !== 'realistic');
  $('quality').value = opts.quality;
  $('music').checked = opts.music;
  $('darkTog').classList.toggle('hidden', !save.ach.lamps);
  $('goldTog').classList.toggle('hidden', !goldOk()); $('goldSkin').checked = !!opts.goldSkin;
  const jobs = save.stats.jobs || 0, outs = Object.entries(OUTFITS).filter(([, o]) => jobs >= o[2]); $('outfitTog').classList.toggle('hidden', outs.length < 2);
  $('outfit').innerHTML = outs.map(([k, o]) => `<option value="${k}"${k === opts.outfit ? ' selected' : ''}>${o[0]}</option>`).join('');
  $('discoTog').classList.toggle('hidden', !save.done[opts.scene]); $('disco').checked = !!opts.disco;
  const on = [opts.pet && opts.pet !== 'none' && 'pet', opts.silly && 'silly', opts.storm && 'storm', opts.mic && 'mic', opts.dark && 'blackout', opts.goldSkin && goldOk() && 'gold', opts.disco && save.done[opts.scene] && 'disco'].filter(Boolean); $('extrasOn').textContent = on.length ? '(' + on.join(', ') + ')' : '';
  $('achBtn').textContent = `Achievements ${ACH.filter(a => save.ach[a.id]).length}/${ACH.length}`;
  $('lifetime').textContent = `Lifetime: ${save.points.toLocaleString()} points · ${save.smashed.toLocaleString()} things smashed · ${rewardText()}`;
  $('photoName').textContent = photoTex ? 'Photo added. It shows up on cut-outs and picture frames.' : 'Optional. Stays on your device and is never uploaded.';
  $('photoClear').classList.toggle('hidden', !photoTex);
}
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
  opts.mode = b.dataset.mode; $('modeScreen').classList.add('hidden'); renderLobby(); $('lobby').classList.remove('hidden'); build();
  if (opts.mode === 'realistic') modelsReady = modelsReady || preloadItemModels().then(() => { if (state === 'menu' && opts.mode === 'realistic') build(); });
});
$('scenes').onclick = e => { const b = e.target.closest('.card'); if (!b || b.classList.contains('locked')) return; opts.scene = b.dataset.s; if (opts.scene === 'studio') opts.weapon = 'hands'; if (opts.scene === 'bowling') opts.weapon = 'bowling'; if (opts.scene === 'city' && opts.gm === 'classic') opts.gm = 'zen'; renderLobby(); build(); };
$('weapons').onclick = e => { const b = e.target.closest('.card'); if (!b || b.classList.contains('locked')) return; opts.weapon = b.dataset.w; renderLobby(); equip(opts.weapon); };
$('words').value = save.words;
$('words').oninput = () => { save.words = $('words').value.slice(0, 120); persist(); };
$('palette').onclick = e => { const b = e.target.closest('[data-p]'); if (b) placePreset(+b.dataset.p); };
document.querySelectorAll('.vol').forEach(el => {
  el.value = Math.round(save.vol[el.dataset.v] * 100);
  el.oninput = () => { save.vol[el.dataset.v] = el.value / 100; document.querySelectorAll(`.vol[data-v=${el.dataset.v}]`).forEach(o => { o.value = el.value; }); A.setVolume(save.vol); persist(); };
});
const btnSize = () => $('touch').style.setProperty('--btn', save.set.btn); btnSize();
document.querySelectorAll('.set').forEach(el => {
  const k = el.dataset.k; if (el.type === 'checkbox') el.checked = !!save.set[k]; else el.value = save.set[k];
  el.oninput = el.onchange = () => {
    save.set[k] = el.type === 'checkbox' ? el.checked : +el.value;
    document.querySelectorAll(`.set[data-k=${k}]`).forEach(o => { if (o !== el) { if (o.type === 'checkbox') o.checked = el.checked; else o.value = el.value; } });
    if (k === 'btn') btnSize(); if (k === 'cine') renderLobby(); if (k === 'fov' && camera) { camera.fov = viewFov(); camera.updateProjectionMatrix(); }
    persist();
  };
});
function renderAch() {
  const got = ACH.filter(a => save.ach[a.id]).length; $('achCount').textContent = `${got} of ${ACH.length} unlocked`;
  $('achGrid').innerHTML = ACH.map(a => { const v = Math.min(a.need, save.stats[a.stat] || 0), ok = !!save.ach[a.id];
    const rw = REWARD[a.id];
    return `<div class="card${ok ? ' got' : ''}"><b>${a.name}</b><small>${a.desc}</small>${rw ? `<small class="best">Unlocks: ${rw}</small>` : ''}<div class="bar"><i style="width:${100 * (ok ? 1 : v / a.need)}%"></i></div><small>${ok ? 'Unlocked' : `${v} / ${a.need}`}</small></div>`; }).join('');
}
$('achBtn').onclick = () => { renderAch(); $('achScreen').classList.remove('hidden'); };
$('achClose').onclick = () => $('achScreen').classList.add('hidden');
$('tutBtn').onclick = () => { tutAgain = true; startSession(); };
$('tutSkip').onclick = () => tut && tutDone(true); if (isTouch) $('tutSkip').textContent = 'Skip tutorial';
$('gmodes').onclick = e => { const b = e.target.closest('.card'); if (!b) return; opts.gm = b.dataset.g; renderLobby(); };
$('dark').onchange = e => { opts.dark = e.target.checked; };
$('watchAgain').onclick = () => replay.best && playReplay();
$('saveClip').onclick = () => replay.download();
$('quality').onchange = e => { opts.quality = e.target.value; build(); };
$('mic').onchange = e => { opts.mic = e.target.checked; };
$('storm').onchange = e => { opts.storm = e.target.checked; };
$('silly').onchange = e => { opts.silly = e.target.checked; renderLobby(); };
$('goldSkin').onchange = e => { opts.goldSkin = e.target.checked; equip(opts.weapon); renderLobby(); };
$('outfit').onchange = e => { opts.outfit = e.target.value; };
$('extras').addEventListener('change', () => setTimeout(renderLobby, 0)); // keep the Extras summary line current
$('disco').onchange = e => { opts.disco = e.target.checked; renderLobby(); };
$('pet').onchange = e => { opts.pet = e.target.value; };
$('season').onchange = e => { opts.season = e.target.value; build(); };
$('music').onchange = e => { opts.music = e.target.checked; A.setMusic(opts.music, state === 'play'); };
$('backMode').onclick = () => { $('lobby').classList.add('hidden'); renderMode(); };
$('start').onclick = () => startSession(true);
$('again').onclick = () => { if (opts.gm === 'clean') { opts.gm = cleanPrev.gm; opts.weapon = cleanPrev.weapon; } const n = job() && jobRes?.stars ? nextJob(save.career) : null; n ? startJob(n) : startSession(); };
$('cleanBtn').onclick = () => cleanUp();
$('changeScene').onclick = () => { if (opts.gm === 'clean') { opts.gm = cleanPrev.gm; opts.weapon = cleanPrev.weapon; } const j = job(); toLobby(); if (j) openCareer(); };
$('changeLook').onclick = () => { toLobby(); $('lobby').classList.add('hidden'); renderMode(); };
$('resume').onclick = () => { if (!isTouch) lockMouse(); setPaused(false); };
$('quit').onclick = () => { setPaused(false); bail = true; timeLeft = Math.min(timeLeft, 0); };
$('photoBtn').onclick = () => $('photoInput').click();
$('photoInput').onchange = e => {
  const f = e.target.files[0]; if (!f || !f.type.startsWith('image/')) return;
  const img = new Image(); img.onload = () => {
    const c = document.createElement('canvas'), s = Math.min(1, 1024 / Math.max(img.width, img.height)); c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    photoTex = new THREE.CanvasTexture(c); photoTex.colorSpace = THREE.SRGBColorSpace; URL.revokeObjectURL(img.src); renderLobby(); build();
  };
  img.src = URL.createObjectURL(f); e.target.value = '';
};
$('photoClear').onclick = () => { photoTex = null; renderLobby(); build(); };
if (isTouch) $('keysDesk').textContent = 'Left thumb moves (push all the way to run), right thumb looks. Smash swings, hold it to wind up a heavy hit, and drag from it to aim. Grab picks things up; hold Throw to throw harder. Pound slams the ground. Duck gets you down low to hit things on the floor.';
// installable app: offline play after the first visit
if ('serviceWorker' in navigator && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
let installEvt = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; $('installBtn').classList.remove('hidden'); });
$('installBtn').onclick = async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; $('installBtn').classList.add('hidden'); };
addEventListener('appinstalled', () => $('installBtn').classList.add('hidden'));

// ---------- input
document.addEventListener('pointerlockchange', () => { if (state === 'play' && !isTouch && !vr.on) setPaused(!document.pointerLockElement); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play' && !vr.on) setPaused(true); });
document.addEventListener('mousemove', e => {
  if (state !== 'play' || paused || (document.pointerLockElement !== $('c') && !(e.buttons & 1))) return; // drag-to-look fallback when pointer lock is blocked
  const k = 0.0022 * save.set.sens; player.yaw -= e.movementX * k; player.pitch = Math.max(-1.35, Math.min(1.2, player.pitch - e.movementY * k * (save.set.invert ? -1 : 1)));
});
$('c').addEventListener('contextmenu', e => e.preventDefault());
$('c').addEventListener('mousedown', e => {
  if (state !== 'play' || paused) return; if (!isTouch && !vr.on && !document.pointerLockElement) lockMouse();
  if (e.button === 0) { mouseHeld = true; startSwing(); } // with something in hand, this swings it
  if (e.button === 2) { if (grav) { gravDrop(); return; } if (held) { charging = true; chargeT = 0; } else grab(hlTarget || findGrabTarget()); } // hold right-click to power-throw
});
addEventListener('mouseup', e => { if (e.button === 0) mouseHeld = false; if (e.button === 2) { if (charging && held) throwHeld(Math.min(1, chargeT / 0.8)); charging = false; } });
function grabOrThrow() { if (held) throwHeld(0.65); else grab(hlTarget || findGrabTarget()); }
addEventListener('keydown', e => {
  keys[e.code] = true; if (state !== 'play' || paused || e.repeat) return;
  if (e.code === 'Space') startSwing(W.hands ? 'kick' : 'swing');
  if (e.code === 'KeyF') W.hands ? startSwing('slap') : grabOrThrow();
  if (e.code === 'KeyV') toggleView();
  if (e.code === 'KeyG') groundPound();
  if (e.code === 'KeyR' && driving) radio(true);
  if (e.code === 'KeyE') { if (carKey()) return; if (!held && !hlTarget && (petPet() || feedKoi() || storyUse())) return; grabOrThrow(); }
  if (e.code === 'KeyQ') dropHeld();
  if (opts.gm === 'build' && state === 'play' && /^Digit[1-7]$/.test(e.code)) placePreset(+e.code.slice(5) - 1);
  if (e.code === 'KeyT' && tut) tutDone(true);
  if (e.code === 'Digit8') placeToy('ramp'); if (e.code === 'Digit9') placeToy('tramp');
});
addEventListener('keyup', e => keys[e.code] = false);

let joyId = null, joyO = null, lookId = null, lookLast = null, lookSlack = 0;
// phones: play sideways without touching the phone's own rotation setting. Browsers only allow the turn in full screen, iPhones not at all
const turned = on => document.body.classList.toggle('turned', on);
async function rotateScreen() {
  if (document.body.classList.contains('turned')) { screen.orientation.unlock(); turned(false); if (document.fullscreenElement) document.exitFullscreen(); return; }
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation.lock('landscape'); turned(true); }
  catch (_) { if (document.fullscreenElement) document.exitFullscreen(); toast('Turn your phone sideways, with its rotation lock off'); }
}
$('pauseBtn').onclick = () => setPaused(true);
$('rotBtn').onclick = $('rotLobby').onclick = rotateScreen;
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) turned(false); }); // left with the back gesture
const tl = $('touch');
tl.addEventListener('pointerdown', e => {
  const id = e.target.id; if (id && id.endsWith('Btn')) { vibrate(8); try { e.target.setPointerCapture(e.pointerId); } catch (_) {} } // the finger can slide off and the release still counts
  const look = slack => { if (lookId === null) { lookId = e.pointerId; lookLast = { x: e.clientX, y: e.clientY, t: e.timeStamp }; lookSlack = slack; } };
  if (id === 'smashBtn') { mouseHeld = true; startSwing(); look(10); return; } // the thumb on Smash can aim too: keep it down and drag
  if (id === 'grabBtn') { if (grav) gravDrop(); else if (held) dropHeld(); else if (!carKey() && !(!hlTarget && (petPet() || feedKoi() || storyUse()))) grab(hlTarget || findGrabTarget()); return; }
  if (id === 'throwBtn') { if (held) { charging = true; chargeT = 0; } return; } // hold to throw harder
  if (id === 'kickBtn') { startSwing('kick'); return; }
  if (id === 'poundBtn') { groundPound(); return; }
  if (id === 'crouchBtn') { keys.KeyC = !keys.KeyC; if (keys.KeyC && !save.ducked) { save.ducked = true; persist(); toast('Down low: easier to hit things on the floor. Tap Stand to get up'); } return; }
  if (id === 'viewBtn') { toggleView(); return; }
  if (id === 'rotBtn' || id === 'pauseBtn') return; // these act on click: going full screen needs a finished tap
  if (e.clientX < innerWidth * 0.45 && joyId === null) { joyId = e.pointerId; joyO = { x: e.clientX, y: e.clientY }; const j = $('joy'); j.style.left = e.clientX + 'px'; j.style.top = e.clientY + 'px'; j.classList.remove('hidden'); }
  else look(0);
});
tl.addEventListener('pointermove', e => {
  if (e.pointerId === joyId) { let dx = e.clientX - joyO.x, dy = e.clientY - joyO.y; const d = Math.hypot(dx, dy), over = Math.max(0, 1 - 55 / d);
    if (over) { joyO.x += dx * over; joyO.y += dy * over; dx *= 1 - over; dy *= 1 - over; $('joy').style.left = joyO.x + 'px'; $('joy').style.top = joyO.y + 'px'; } // the stick follows a thumb that wanders off
    joy.x = d < 7 ? 0 : dx / 55; joy.y = d < 7 ? 0 : dy / 55; $('knob').style.transform = `translate(${dx}px,${dy}px)`; }
  if (e.pointerId === lookId) {
    const dx = e.clientX - lookLast.x, dy = e.clientY - lookLast.y; if (lookSlack && Math.hypot(dx, dy) < lookSlack) return; // a shaky tap on Smash is not a drag
    const v = Math.hypot(dx, dy) / Math.max(4, e.timeStamp - lookLast.t); if (lookSlack) lookSlack = 0; else { // slow drags are fine, quick flicks turn further
      const k = 0.006 * save.set.sens * Math.min(1.5, 0.7 + 0.45 * v) * (save.set.aim && hlTarget && !held ? 0.7 : 1); if (v > 0.6) aimAt = null; // and the view is stickier on something you can reach
      player.yaw -= dx * k; player.pitch = Math.max(-1.35, Math.min(1.2, player.pitch - dy * k * (save.set.invert ? -1 : 1))); }
    lookLast = { x: e.clientX, y: e.clientY, t: e.timeStamp }; }
});
const tEnd = e => {
  if (e.target.id === 'smashBtn') mouseHeld = false;
  if (e.target.id === 'throwBtn' && charging && held) { throwHeld(Math.max(0.55, Math.min(1, chargeT / 0.8))); charging = false; }
  if (e.pointerId === joyId) { joyId = null; joy.x = joy.y = 0; $('joy').classList.add('hidden'); $('knob').style.transform = ''; }
  if (e.pointerId === lookId) lookId = null;
};
tl.addEventListener('pointerup', tEnd); tl.addEventListener('pointercancel', tEnd);

// ---------- per-frame
function updatePlayer(dt) {
  let mx = joy.x, mz = joy.y;
  if (keys.KeyW || keys.ArrowUp) mz -= 1; if (keys.KeyS || keys.ArrowDown) mz += 1;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1; if (keys.KeyD || keys.ArrowRight) mx += 1;
  const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
  const s = Math.sin(player.yaw), c = Math.cos(player.yaw), sp = (keys.ShiftLeft || Math.hypot(joy.x, joy.y) > 0.92 ? 5 : 3.6) * (1 - 0.5 * bod.crouch); // push the stick all the way to run
  const grip = 1 - Math.exp(-13 * dt); bod.vx += ((mx * c + mz * s) * sp - bod.vx) * grip; bod.vz += ((-mx * s + mz * c) * sp - bod.vz) * grip; // a moment to get going, a moment to stop
  player.x += bod.vx * dt; player.z += bod.vz * dt; bod.run += ((len > 0.1 && sp > 4 ? 1 : 0) - bod.run) * Math.min(1, dt * 5);
  stayInside();
  const R = 0.3;
  if (floorY > -0.5) for (const [x1, x2, z1, z2] of room.obstacles) {
    if (player.x > x1 - R && player.x < x2 + R && player.z > z1 - R && player.z < z2 + R) {
      const push = [[x1 - R - player.x, 0], [x2 + R - player.x, 0], [0, z1 - R - player.z], [0, z2 + R - player.z]].sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]))[0];
      player.x += push[0]; player.z += push[1];
    }
  }
  pushOutOfCars(); pushTrolleys(mx * c + mz * s, -mx * s + mz * c, len);
  if (len > 0.1) {
    const wx = mx * c + mz * s, wz = -mx * s + mz * c, nudge = (b, m) => { const dx = b.position.x - player.x, dz = b.position.z - player.z, d = Math.hypot(dx, dz); if (d > 0.36 || b.position.y > 0.45 + floorY || dx * wx + dz * wz < 0) return false; const k = 1.9 / Math.max(1, m); b.wakeUp(); b.velocity.x += (wx * 1.1 + dx) * k * 0.5; b.velocity.z += (wz * 1.1 + dz) * k * 0.5; b.velocity.y += 0.25 * k; b.angularVelocity.x += wz * 3 * k; b.angularVelocity.z -= wx * 3 * k; return true; };
    for (const q of I.chunks) if (nudge(q.body, 1) && Math.random() < 0.05) onClink(q.kind, 0.18, q.body.position);
    for (const q of I.list) if (!q.fixed && !q.held && !q.dead && q.def.mass < 6) nudge(q.body, q.def.mass);
    player.bob += dt * (9 + 2.6 * bod.run - 2.5 * bod.crouch);
    const ph = Math.floor(player.bob / Math.PI);
    if (ph !== lastStep) { lastStep = ph; // a footstep; crunch if there's broken glass or china underfoot
      const crunch = I.chunks.some(c => (c.kind === 'glass' || c.kind === 'ceramic') && c.body.position.y < 0.2 && Math.hypot(c.body.position.x - player.x, c.body.position.z - player.z) < 0.45) || ['glass', 'ceramic'].includes(I.near(player.x, player.z, 0.4));
      A.SFX.step(STEP[opts.scene] || 'stone', crunch); I.stir(player.x, player.z, 0.6, 0.45, floorY + 0.4); footprint(); }
  }
}
const STEP = { classic: 'stone', abandoned: 'stone', haunted: 'wood', office: 'carpet', kitchen: 'stone', caryard: 'stone', studio: 'wood' };
const sway = { x: 0, y: 0 }, IDLE = { p: new THREE.Vector3(), q: turn([0.27, 0.95, -0.05], [-0.25, 0, -1]) }, IDLEQ = [IDLE.q, turn([-0.06, 0.93, -0.3], [-0.25, 0, -1])], POSE = { p: new THREE.Vector3(), q: new THREE.Quaternion() }, TWIST = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), wob = new THREE.Quaternion(), wobE = new THREE.Euler();
// where the weapon's grip and tip are on the picture, so the swing can smear along its arc
const lens = new THREE.Vector3(), arc = { grip: new THREE.Vector2(), tip: new THREE.Vector2(), v: new THREE.Vector2(), old: new THREE.Vector2(), on: false };
function swingBlur(cam) {
  S.blur = save.set.blur; S.near = driving ? 9 : room?.open && cam !== camera ? 6 : 1.2;
  if (swingT < 0 || cam !== camera || !pivot.visible || W.hands || W.tool || state !== 'play') { S.swing = null; arc.on = false; return; }
  const at = (y, out) => { v3.set(0, y, 0).applyMatrix4(pivot.matrix).applyMatrix4(camera.projectionMatrix); return out.set(v3.x * 0.5 + 0.5, v3.y * 0.5 + 0.5); }; pivot.updateMatrix();
  arc.old.copy(arc.tip); at(0, arc.grip); at(0.6, arc.tip); arc.v.subVectors(arc.tip, arc.old); S.swing = arc.on && arc.v.length() < 1.2 ? arc : null; arc.on = true;
}
const jab = k => k < 0.45 ? Math.sin(k / 0.45 * Math.PI / 2) : Math.cos((k - 0.45) / 0.55 * Math.PI / 2);
let fistSide = 1;
const breathe = () => Math.sin(breathT) * (0.004 + 0.011 * bod.effort);
function poseHands() {
  const { leg } = weaponMesh.userData, j = swingT >= 0 && atk === 'kick' ? jab(swingT) : 0;
  pivot.position.set(0, 0, 0); pivot.rotation.set(0, 0, 0); pivot.scale.setScalar(1);
  leg.visible = j > 0; leg.position.set(0.1, -0.62 + 0.34 * j, 0.2 - 0.12 * j); leg.rotation.set(1.3 * j, 0, 0);
}
// what you hold drags behind your view, rides your steps and drops out of sight while your hands are full
function trail(dt) {
  const hv = W.heavy || W.tool ? 1.5 : 1, k = Math.pow(0.86, dt * 60);
  const dy = Math.max(-0.2, Math.min(0.2, player.yaw - (sway.yaw ?? player.yaw))), dp = Math.max(-0.2, Math.min(0.2, player.pitch - (sway.pitch ?? player.pitch))); sway.yaw = player.yaw; sway.pitch = player.pitch; sway.x = sway.x * k + dy * 0.5 * hv; sway.y = sway.y * k - dp * 0.4 * hv;
  low += ((held || throwT < 0.3 ? 1 : 0) - low) * (1 - Math.pow(0.78, dt * 60)); return Math.sin(player.bob) * (0.013 + 0.012 * bod.run);
}
// a ground pound: arms go up with the jump (1), slam down with it (-0.6), then settle
const poundArm = () => { const t = (performance.now() - poundT + 1500) / 1000; return t < 0 || t > 0.85 ? 0 : t < 0.26 ? ease(t / 0.26) : t < 0.38 ? 1 - 1.6 * ((t - 0.26) / 0.12) ** 2 : -0.6 * (1 - ease((t - 0.38) / 0.47)); };
function poseWeapon(dt) {
  if (W.tool) return poseTool(dt);
  const tall = camera.aspect < 1, on = swingT >= 0 && atk === 'swing' && swFrom;
  IDLE.q = IDLEQ[+tall]; IDLE.p.set(tall ? 0.09 : Math.min(0.4, camera.aspect * 0.21), -0.49, -0.6);
  if (on) { swingPose(swType, Math.min(1, swingT), swFrom, IDLE, bounce, POSE); if (tall) POSE.p.x *= 0.5; } else { POSE.p.copy(IDLE.p); POSE.q.copy(IDLE.q); }
  if (swingHold > 0.12 && !hitDone) { const k = Math.min(1, (swingHold - 0.12) / 0.55); POSE.p.z += 0.07 * k; POSE.p.x += (swType === 'left' ? -0.04 : 0.04) * k; POSE.p.y += 0.03 * k + rand(-1, 1) * 0.003 * k; } // coiled up, muscles shaking
  const calm = on ? 0.3 : 1, w = trail(dt);
  const J = jolt * Math.exp(-11 * joltT) * Math.sin(joltT * 62 + 0.6); // the shock runs back up the handle
  wob.setFromEuler(wobE.set(sway.y * calm + J * 0.2 + breathe() * calm, sway.x * 0.4 * calm, sway.x * calm + J * 0.13 + w * 0.8 * calm));
  pivot.scale.setScalar(tall ? 0.7 : 1); pivot.quaternion.copy(wob).multiply(POSE.q); if (opts.weapon === 'pan') pivot.quaternion.multiply(TWIST);
  pivot.position.copy(POSE.p); pivot.position.x += sway.x * 0.12 + w * calm; pivot.position.y += (Math.abs(w) * 0.8 + breathe()) * calm - bod.dip * 0.35 - low * 0.75; pivot.position.z += Math.abs(J) * 0.05;
  const u = poundArm(); if (u) { pivot.position.y += u * 0.26; pivot.quaternion.premultiply(wob.setFromEuler(wobE.set(u > 0 ? u * 0.55 : u * 1.5, 0, 0))); }
}
let low = 0;
const hc = new THREE.Vector3(), ha = new THREE.Vector3(), hb = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
// put both hands where they should be: on the handle, on what you carry, or up in a guard
function updateArms(dt) {
  if (!arms) return; const seat = !!driving && view === 'fp' && state === 'play' && !vr.on; if (cab) cab.visible = seat; arms.group.scale.setScalar(seat ? CAB : 1); if (seat) return steerArms(dt);
  arms.group.visible = pivot.visible && (state === 'play' || !!gear); if (!arms.group.visible) return;
  const b = Math.sin(player.bob) * (0.014 + 0.016 * bod.run), br = breathe(), t = swingT < 0 ? 0 : swingT, j = swingT >= 0 && W.hands && !held ? jab(t) : 0, nx = camera.aspect < 1 ? 0.13 : 0.24;
  const rest = side => { // hanging loose at your side, swinging a little as you walk
    const s = swingT >= 0 && atk === 'swing' ? Math.sin(Math.min(1, t) * Math.PI) : 0; hc.set(side * (0.31 + 0.05 * s), -0.36 + br - bod.dip * 0.3 + side * b * 0.6 + 0.06 * s, -0.5 + side * b + 0.08 * s); arms.hold(side, hc, ha.set(side * -0.35, 0.75, -0.55), 0.034, 'rest', dt); };
  if (held && !held.dead) {
    camera.updateMatrixWorld(); hc.set(held.body.position.x, held.body.position.y + (held.hy || 0), held.body.position.z); camera.worldToLocal(hc); const w = Math.min(0.32, held.hw), c = hb.copy(hc);
    const key = 'h' + held.body.id; if (grabT < 0.13) c.z = Math.max(c.z, -1.05); // reach out towards it
    if (held.two) for (const side of [-1, 1]) arms.hold(side, hc.copy(c).add(ha.set(side * (w - 0.1), -0.03, 0.02)), ha.set(side * -0.12, 1, -0.35), 0.1, key, dt);
    else { arms.hold(1, hc.copy(c).add(ha.set(w > 0.09 ? w - 0.09 : 0, 0, 0)), ha.set(-0.1, 1, -0.2), Math.max(0.014, Math.min(0.09, w)), key, dt); rest(-1); }
    return;
  }
  if (throwT < 0.3) { const k = Math.min(1, throwT / 0.1); for (const side of [-1, 1]) if (side > 0 || arms.arms[0].key[0] === 'h' || arms.arms[0].key === 'thrown') arms.hold(side, hc.set(side * 0.16, -0.16 - throwT * 0.5, -0.5 - 0.25 * k), ha.set(side * -0.2, 1, -0.5), 0.14, 'thrown', dt * 1.6); else rest(side); return; } // arms carry on after it leaves
  if (W.hands) {
    for (const side of [-1, 1]) { const me = atk === 'punch' && fistSide === side;
      if (side > 0 && atk === 'slap' && j > 0) { hc.set(0.42 - 0.72 * j, -0.12 + 0.05 * j, -0.5 - 0.14 * j); arms.hold(1, hc, ha.set(-0.5 + 0.5 * j, 0.5, 0.75), 0.16, 'slap', dt * 3, hb.set(0.35, -1, 0.35)); continue; }
      const k = me ? j : 0; hc.set(side * (nx - 0.03 - 0.16 * k), -0.2 + 0.13 * k + poundArm() * 0.24 + br + side * b * 0.7 - bod.dip * 0.3, -0.42 - 0.34 * k + (j && !me ? 0.05 * j : 0)); // guard up; the punching fist turns palm-down as it lands
      arms.hold(side, hc, ha.set(-side * (0.35 + 0.9 * k), 0.9 * (1 - k) + 0.05, -0.35 * (1 - k)), 0.009, 'fist', dt, hb.set(side * 0.18, -0.45 * (1 - k) - 0.1, 1)); }
    return;
  }
  const g = GRIPS[opts.weapon]; if (!g) { rest(-1); rest(1); return; } pivot.updateMatrix();
  for (const side of [-1, 1]) { const q = side > 0 ? g.R : g.L; if (q == null || (side > 0 && !weaponMesh.visible)) { rest(side); continue; }
    if (Array.isArray(q)) { arms.hold(side, hc.set(...q[0]).applyMatrix4(pivot.matrix), ha.set(...q[1]).applyQuaternion(pivot.quaternion), q[2] * pivot.scale.x, opts.weapon, dt); continue; }
    let y = q; if (side > 0 && g.slide && swingT >= 0 && atk === 'swing') y += g.slide * (t < 0.18 ? t / 0.18 : t < 0.4 ? 1 - Math.pow((t - 0.18) / 0.22, 1.5) * 1.35 : t < 0.62 ? -0.35 : -0.35 * (1 - (t - 0.62) / 0.38)); // heavy heads: the top hand chokes up to lift, then slides down into the blow
    arms.hold(side, hc.set(0, y, 0).applyMatrix4(pivot.matrix), ha.copy(UP).applyQuaternion(pivot.quaternion), g.r * pivot.scale.x, opts.weapon, dt); }
}
// behind the wheel: both hands on the rim, turning with it
let cab = null, wheel = null, rim = 0; const CAB = 0.3; // drawn small and close to the eye: it looks the same, but the car's own body never cuts through it
function steerArms(dt) {
  if (cab?.parent !== camera) { const dark = S.mat('plastic', 0x17171b), add = (geo, m) => { const o = new THREE.Mesh(geo, m); wheel.add(o); return o; }; wheel = new THREE.Group(); cab = new THREE.Group(); cab.scale.setScalar(CAB); cab.add(wheel); camera.add(cab);
    const dash = new THREE.Mesh(softBox(2.5, 1.5, 0.5, 0.06), S.mat('plastic', 0x1d1d22)); dash.position.set(0.2, -1.12, -0.96); dash.rotation.x = 0.1; cab.add(dash); const hood = new THREE.Mesh(softBox(0.42, 0.12, 0.3, 0.05), dark); hood.position.set(0, -0.37, -0.85); cab.add(hood);
    add(new THREE.TorusGeometry(0.19, 0.0165, 12, 48), dark); add(new THREE.CylinderGeometry(0.055, 0.065, 0.03, 24).rotateX(Math.PI / 2), dark); for (const a of [0, Math.PI, -Math.PI / 2]) { const b = add(new THREE.BoxGeometry(0.15, 0.028, 0.012), S.mat('metal', 0x8a8f98)); b.position.set(Math.cos(a) * 0.115, Math.sin(a) * 0.115, 0); b.rotation.z = a; } wheel.position.set(0, -0.3, -0.52); }
  rim += ((driving.steer || 0) * 1.25 - rim) * Math.min(1, dt * 7); wheel.rotation.set(-0.42, 0, rim, 'XYZ'); wheel.position.y = -0.3 + rand(-1, 1) * 0.0006 * Math.min(6, driving.speed); wheel.updateMatrix(); arms.group.visible = true; // the road comes up through the rim
  for (const side of [-1, 1]) { const a = side > 0 ? 0.3 : Math.PI - 0.3; hc.set(Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0).applyMatrix4(wheel.matrix); ha.set(-Math.sin(a) * side, Math.cos(a) * side, 0).applyQuaternion(wheel.quaternion); arms.hold(side, hc, ha, 0.0165, 'wheel', dt); }
}
// your own weight: footfalls, leaning into a strafe, knees bending when you land, crouching, getting out of breath
function updateBody(dt) {
  if (flick.yaw != null) { const k = Math.pow(0.0006, dt); flick.x = flick.x * k + (player.yaw - flick.yaw); flick.y = flick.y * k + (player.pitch - flick.pitch); } flick.yaw = player.yaw; flick.pitch = player.pitch;
  joltT += dt; grabT += dt; throwT += dt; bod.crouch += ((keys.KeyC && !driving ? 1 : 0) - bod.crouch) * Math.min(1, dt * 9);
  const side = bod.vx * Math.cos(player.yaw) - bod.vz * Math.sin(player.yaw); bod.lean += (-side * 0.0055 - bod.lean) * Math.min(1, dt * 7);
  const air = jumpY() > 0.02 || poundY() > 0.02; if (bod.air && !air) bod.dipV += 1.7; bod.air = air; bod.dipV += (-190 * bod.dip - 17 * bod.dipV) * dt; bod.dip += bod.dipV * dt;
  bod.effort = Math.max(0, bod.effort - dt * 0.045 + (bod.run > 0.5 ? dt * 0.075 : 0)); if (bod.effort > 1) bod.effort = 1;
  const was = Math.sin(breathT); breathT += dt * (1.5 + 4.2 * bod.effort); const is = Math.sin(breathT); if (bod.effort > 0.5 && !room.zen) { if (was < 0 && is >= 0) A.SFX.breath((bod.effort - 0.4) * 1.3, true); if (was > 0 && is <= 0) A.SFX.breath((bod.effort - 0.4) * 1.3, false); }
}

// getting in and out of a car or changing the view: the camera travels there
const glide = { t: 1, p: new THREE.Vector3(), q: new THREE.Quaternion(), p1: new THREE.Vector3(), q1: new THREE.Quaternion() }; let rush = 0;
const startGlide = () => { if (calm || vr.on || state !== 'play') return; glide.t = 0; glide.p.copy(glide.p1); glide.q.copy(glide.q1); };
function glideView(cam, dt) {
  if (glide.t < 1 && state === 'play' && glide.p.distanceTo(cam.position) < 14) { glide.t = Math.min(1, glide.t + dt / 0.6); const k = ease(glide.t); cam.position.lerpVectors(glide.p, cam.position, k).y += Math.sin(k * Math.PI) * 0.22; cam.quaternion.slerpQuaternions(glide.q, cam.quaternion, k); } else glide.t = 1;
  glide.p1.copy(cam.position); glide.q1.copy(cam.quaternion);
}
let last = performance.now(), orbit = 0;
function frame(now) {
  if (!scene) return;
  const real = (now - last) / 1000, rdt = Math.max(0, Math.min(real, 0.05)); last = now; // never negative, so shake and fades cannot blow up
  if (gear) return gearFrame(rdt, now);
  const dt = now < freezeUntil ? 0 : rdt * (finale?.p ? 0.13 : now < slowUntil ? 0.25 : 1) * (room.zen ? 0.6 : 1), t = now / 1000; // zen: everything falls and breaks slowly
  const playing = state === 'play' && !paused;

  if (playing && finale?.p) { finale.t += rdt; if (finale.t > 1.9) endSession(); }
  else if (playing) {
    if (!tut) timeLeft -= rdt; // the clock waits while you learn
    if (driving) updateDriving(rdt); else if (vr.on) vrUpdate(rdt, now); else { updatePlayer(rdt); easeAim(rdt); }
    updateCars(rdt, now); if (room.follow) { room.follow.x = player.x; room.follow.z = player.z; A.setRain(room.day ? room.day.rain : 0); }
    updateTut(); updateMission(now); updateLamps(now); updatePipes(dt, now); updateHeat(rdt, now); updateTools(rdt, now); updateSpills(rdt); updateSprings(dt); updateRooms(rdt, now);
    if (mouseHeld && swingT < 0) startSwing();
    if (swingT >= 0) {
      // holding the button pauses a weapon swing at the top to wind up a heavy hit
      if (atk === 'swing' && !W.hands && !hitDone && swingT >= 0.16 && mouseHeld && swingHold < 0.75) swingHold += rdt; else swingT += (finale ? rdt * 0.8 : dt) / CW.speed;
      if (!hitDone && swingT >= 0.4) { hitDone = true; recoil = 0; const n0 = smashed; doHit(); if (recoil > 0 || smashed > n0) hitMark(smashed > n0); if (recoil > 0) { bounce = recoil; jolt = recoil * (heavyNow ? 1.3 : 1) * (swType === 'left' ? -1 : 1); joltT = 0; } } if (swingT >= 1) { swingT = -1; swingHold = 0; }
    }
    recoil *= Math.pow(0.0008, rdt);
    for (const it of I.list) { // damaged screens flicker, then dim
      if (it.screens && it.flicker) { const on = now > it.flicker; const c = on ? (it.hp <= 1 ? 0x555555 : 0xffffff) : (Math.random() < 0.5 ? 0x111111 : 0xffffff); it.screens.forEach(m => m.material.color.setHex(c)); if (on) it.flicker = 0; }
    }
    smokeT += rdt; if (smokeT > 0.22) { smokeT = 0;
      for (const it of I.list) if (it.smoking && !it.dead) puff(it.body.position, 0x55555a, 1, 0.3, 0.7, 0.35);
      smokers = smokers.filter(k => { puff(k.p, 0x4a4a50, 1, 0.35, 0.8, 0.4); return now < k.until; }); }
    updateBody(rdt); W.hands ? poseHands() : poseWeapon(rdt);
    const fu = figure && figure.update(dt);
    if (fu) banner(fu === 'boss' ? 'Boss sculpture!' : 'New sculpture');
    if (!tut && now > goldenAt) { goldenAt = now + rand(14000, 22000); makeGolden(); }
    updateGolden(now, t);
    if (opts.gm === 'attack') { elapsed += rdt; if (remaining() === 0) wrapUp(); }
    if (charging) chargeT += rdt;
    setHighlight(vr.on ? vrNearGrab() : held ? null : findGrabTarget());
    if (comboTimer > 0 && (comboTimer -= rdt) <= 0) combo = 0;
    if (rageUntil && now > rageUntil) { rageUntil = 0; document.body.classList.remove('rage'); }
    else if (!rageUntil) rageMeter = Math.max(0, rageMeter - rdt * 3);
    if (!['attack', 'build', 'clean'].includes(opts.gm) && !restocking && I.list.filter(i => !i.dead && !i.fixed).length <= 2) {
      restocking = true; banner('Restock!'); A.SFX.restock();
      setTimeout(() => { if (state === 'play') { if (room.restock) room.restock(); I.batch(room.pool, room.slots, batchSize()); if (Math.random() < 0.5) I.pyramid(room.slots); spawnPhotos(); applyWords(); } restocking = false; }, 700);
    }
    if (state === 'play' && (timeLeft <= 0 || finale && !finale.p)) callTime(rdt, now);
    if (!vr.on && pace.tick(real)) { const down = pace.at > (paceAt[paceKey()] || 0); paceAt[paceKey()] = pace.at; if (down || steps()[pace.at][0] === S.quality) applyPace(); /* going back up a quality rebuilds every material, seconds of freeze: that waits for the next round */ if (down && !paceTold) { paceTold = true; toast('Made the picture a little lighter so the game stays smooth'); } }
  }
  if (!paused) {
    updateHeld(dt);
    world.step(1 / 60, dt, 5);
    I.flush(); I.sync(dt); updateShades();
    for (const l of loose) { l.mesh.position.copy(l.body.interpolatedPosition); l.mesh.quaternion.copy(l.body.interpolatedQuaternion); }
    for (const u of room.updates) u(t, dt, lens);
    fx = fx.filter(f => { f.life += rdt; const k = f.life / f.max; f.mesh.scale.setScalar(f.cam ? 1 + k * 0.4 : 0.2 + f.grow * Math.min(1, k * 1.6)); f.mesh.material.opacity = f.op * (1 - k);
      if (k >= 1) { f.mesh.removeFromParent(); f.mesh.material.dispose(); return false; } return true; });
    puffs = puffs.filter(o => { o.life += dt; const k = o.life / o.max; o.m.position.addScaledVector(o.v, dt); o.v.multiplyScalar(Math.pow(0.2, dt)); o.m.scale.setScalar(o.size * (0.5 + 1.6 * k)); o.m.material.opacity = o.op * (1 - k) * Math.min(1, k * 12); o.m.material.rotation += o.spin * dt; if (o.hot) { const h = S.realistic ? 1.5 : 1, c = o.m.material.color; k < 0.1 ? c.setRGB(h * 3, h * 2.2, h * 1.1) : c.setRGB(h, h * 0.36, h * 0.05).lerp(SOOT, Math.min(1, (k - 0.1) * (1.6 + Math.abs(o.spin) * 3))); } // fire cools from white to orange to soot
      if (k >= 1) { scene.remove(o.m); o.m.material.dispose(); return false; } return true; });
    if (boomLight && boomLight.intensity > 0) boomLight.intensity = Math.max(0, boomLight.intensity * Math.pow(0.002, rdt) - 1);
  }
  if (state === 'play' && finale?.p) watchCamera();
  else if (state === 'play') {
    if (!vr.on) { const m = save.set.shake ? 1 : 0, run = 1 + 0.7 * bod.run, sd = Math.sin(player.bob) * 0.013 * run * m, sw = swingT >= 0 && (atk === 'swing' || atk === 'held') ? windUp(swingT) * m * (W.heavy ? 1.7 : 1.1) : 0, turned = atk === 'held' ? 'right' : swType; // the whole body coils, then goes into the swing
      const hit = swingT >= 0 && W.hands && !held ? jab(Math.min(1, swingT)) * m : 0, fist = atk === 'kick' ? 0 : atk === 'slap' ? 1 : fistSide, lunge = hit * (atk === 'kick' ? -0.05 : 0.06); // a shoulder behind a punch, a lean back for a kick
      camera.position.set(player.x + Math.cos(player.yaw) * sd - Math.sin(player.yaw) * lunge, 1.65 - 0.68 * bod.crouch - bod.dip * m + floorY + (Math.sin(player.bob * 2) * 0.02 * run + breathe() * 0.6) * (m || 0.5) + poundY() + jumpY(), player.z - Math.sin(player.yaw) * sd - Math.cos(player.yaw) * lunge);
      camera.rotation.set(player.pitch + (kick + (turned === 'over' ? -0.02 : turned === 'up' ? 0.02 : 0) * sw) * m + (atk === 'kick' ? 0.045 * hit : 0) + poundArm() * 0.05 * m, player.yaw + (turned === 'right' ? 0.018 : turned === 'left' ? -0.018 : 0) * sw + fist * 0.02 * hit, (bod.lean + Math.sin(player.bob) * 0.003 * run + (turned === 'right' ? 0.02 : turned === 'left' ? -0.02 : 0) * sw) * m + fist * 0.022 * hit);
      rush += ((driving ? Math.min(1, driving.speed / 26) ** 1.5 : 0) - rush) * Math.min(1, rdt * 3); const fov = viewFov() + (4.5 * bod.run * (driving ? 0 : 1) + 13 * rush) * m; if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); } if (tpCam && Math.abs(tpCam.fov - fov) > 0.02) { tpCam.fov = fov; tpCam.updateProjectionMatrix(); } } pivot.visible = !driving && !vr.on;
    if (driving) cockpitCamera();
    kick *= Math.pow(0.0005, rdt);
  } else if (tour) { pivot.visible = false; tourFrame(rdt); } else if (!vr.on) {
    orbit += rdt * 0.1; pivot.visible = false;
    const [bx1, bx2, bz1, bz2] = room.bounds, rx = (bx2 - bx1) * 0.32, rz = (bz2 - bz1) * 0.32;
    camera.position.set(Math.sin(orbit) * rx, 2.1, -1 + Math.cos(orbit) * rz); camera.lookAt(0, 0.9, -1.2);
  }
  shake *= Math.pow(0.002, rdt);
  if (shake > 0.001 && save.set.shake && !vr.on) { camera.position.x += rand(-1, 1) * shake * 0.3; camera.position.y += rand(-1, 1) * shake * 0.3; camera.rotation.z += rand(-1, 1) * shake * 0.08; }

  if (state === 'play') {
    if (opts.gm === 'attack') $('time').textContent = fmtTime(elapsed);
    else if (!isFinite(timeLeft)) $('time').textContent = '∞';
    else { const tl2 = Math.max(0, Math.ceil(timeLeft)); $('time').textContent = Math.floor(tl2 / 60) + ':' + String(tl2 % 60).padStart(2, '0'); }
    $('time').classList.toggle('low', isFinite(timeLeft) && timeLeft <= 10);
    $('extra').textContent = opts.gm === 'attack' ? `${remaining()} left` : opts.gm === 'targets' ? `${targetsHit} targets` : opts.gm === 'clean' ? `Swept ${swept} · ${I.messy()} left` : '';
    if (shown !== score) { if (score > shown) { if (!calm && !$('score').getAnimations().length) $('score').animate([{ transform: 'scale(1.18)', color: '#ffc531' }, { transform: 'none' }], 260); shown += Math.ceil((score - shown) * Math.min(1, rdt * 12)); } else shown = score; } // the score rolls up to its new value
    put('score', shown); put('smashed', smashed); if (combo >= 3) { const c = $('combo'); if (c.dataset.n !== String(combo)) { c.dataset.n = combo; c.innerHTML = `Combo x${combo}<i></i>`; if (!calm) c.animate([{ scale: 1.25 }, { scale: 1 }], 180); } c.lastChild.style.transform = `scaleX(${Math.max(0, comboTimer / 2.5).toFixed(3)})`; } else if ($('combo').dataset.n) { $('combo').textContent = ''; $('combo').dataset.n = ''; } // the bar shows how long the combo still holds
    const rage = now < rageUntil;
    $('rageFill').style.width = (rage ? (rageUntil - now) / 80 : rageMeter) + '%';
    put('rageTxt', rage ? 'Rage mode x2' : 'Rage'); $('rage').classList.toggle('hot', rage || rageMeter > 80); $('cross').classList.toggle('on', !!hlTarget && !held);
    const nc = !driving && !held && cars.length ? nearCar() : null;
    const hint = driving ? (isTouch ? `Grab: get out · ${Math.round(driving.speed * 3.6)} km/h` : `${driving.type.name} · E get out · V camera · Space handbrake · R radio · ${Math.round(driving.speed * 3.6)} km/h`) : nc ? (isTouch ? 'Grab: get in the car' : 'E: get in the car · V: switch camera') : held ? (isTouch ? 'Smash hits with it · Throw throws it' : `Click to hit with the ${nameOf(held.key)} · E throws · hold right-click for a power throw · Q drop`)
      : hlTarget ? (isTouch ? `Grab the ${nameOf(hlTarget.key)}` : `E or right-click: grab the ${nameOf(hlTarget.key)}`)
      : W.hands && !isTouch ? 'Click punch · F slap · Space kick' : '';
    $('kickBtn').classList.toggle('hidden', !W.hands);
    $('hint').textContent = hint;
    const wind = swingHold > 0.12 && !hitDone;
    $('charge').style.opacity = charging || wind ? 1 : 0; $('chargeFill').style.width = Math.min(100, (wind ? (swingHold - 0.12) / 0.55 : chargeT / 0.8) * 100) + '%';
    $('grabBtn').textContent = grav ? 'Drop' : held ? 'Drop' : driving ? 'Exit' : 'Grab'; $('throwBtn').classList.toggle('hidden', !held); $('viewBtn').classList.toggle('hidden', !room.open); $('poundBtn').classList.toggle('hidden', !!driving); $('crouchBtn').classList.toggle('hidden', !!driving); $('crouchBtn').textContent = keys.KeyC ? 'Stand' : 'Duck';
  }
  showAch(now);
  A.listener(camera.getWorldPosition(v4), camera.getWorldDirection(v2)); A.setMuffle(state === 'play' && (now < slowUntil || now < deafUntil));
  const rc = viewCamera(rdt); glideView(rc, rdt); rc.getWorldPosition(lens);
  updateArms(rdt); swingBlur(rc); if (state === 'play') drawMinimap(now);
  if (vr.on) renderer.render(scene, camera); else S.render(scene, rc, t);
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); if (camera) { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); } if (tpCam) { tpCam.aspect = innerWidth / innerHeight; tpCam.updateProjectionMatrix(); } S?.resize(innerWidth, innerHeight); });

// ---------- VR (WebXR, e.g. Meta Quest in its browser): the controllers are your hands
// Right hand holds the weapon and you swing it for real; hits come from how fast the tip is moving. Grip grabs, letting go throws.
// Left stick walks, right stick turns in 45 degree steps. A: next weapon, B: ground pound, X: wrist panel on or off.
const vr = { on: false, rig: null, hands: [], turnLock: false, panel: null, banner: null, bannerUntil: 0, panelT: 0, panelOn: true, alert: '', alertFrac: 0, hitT: new WeakMap() };
const aimO = () => vr.on && vr.R ? vr.R.tip.clone() : camera.getWorldPosition(new THREE.Vector3());
const aimF = () => vr.on && vr.R ? vr.R.fwd.clone() : camera.getWorldDirection(new THREE.Vector3());
const vrHandFor = side => vr.hands.find(h => h.side === side);
for (const i of [0, 1]) { // the controllers live as long as the page; each room just re-parents them
  const grip = renderer.xr.getControllerGrip(i), ctrl = renderer.xr.getController(i), h = { i, grip, ctrl, side: i ? 'left' : 'right', gp: null, tip: new THREE.Vector3(), prev: null, vel: new THREE.Vector3(), palm: new THREE.Vector3(), palmPrev: null, palmVel: new THREE.Vector3(), fwd: new THREE.Vector3(0, 0, -1), speed: 0, item: null, prevB: [], tipLocal: new THREE.Vector3(0, 0, -0.06), surfT: 0 };
  grip.addEventListener('connected', e => { h.gp = e.data.gamepad; h.side = e.data.handedness === 'left' ? 'left' : 'right'; vr.R = vrHandFor('right'); if (vr.on) vrHandModels(); });
  grip.addEventListener('disconnected', () => { h.gp = null; });
  vr.hands.push(h);
}
async function enterVR() {
  if (!navigator.xr) return; let session;
  try { session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] }); } catch (e) { toast('Could not start VR here'); return; }
  renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor'); renderer.xr.setFramebufferScaleFactor(0.85);
  await renderer.xr.setSession(session); try { renderer.xr.setFoveation(1); } catch (e) {}
  vr.on = true; renderer.shadowMap.enabled = false; opts.mode = 'stylized'; if (opts.weapon === 'grav' || !WEAPONS[opts.weapon]) opts.weapon = 'bat';
  session.addEventListener('end', exitVR);
  session.addEventListener('visibilitychange', () => { if (state === 'play') setPaused(session.visibilityState !== 'visible'); });
  for (const id of ['lobby', 'modeScreen', 'end', 'pause']) $(id)?.classList.add('hidden');
  if (opts.scene === 'city') { opts.scene = 'classic'; } // driving and the open city are not in VR yet
  await startSession(); setPaused(false);
}
function exitVR() {
  vr.on = false; renderer.shadowMap.enabled = true; for (const h of vr.hands) { if (h.item) vrRelease(h, true); h.grip.removeFromParent(); h.ctrl.removeFromParent(); }
  if (camera && vr.rig) { scene.add(camera); vr.rig.removeFromParent(); } vr.rig = null; vr.banner = null; vr.panel = null;
  if (state === 'play') setPaused(true);
}
function vrRig() { // called at the end of build(): the camera sits in a rig that walking and turning move
  if (!vr.on) return; vr.rig = new THREE.Group(); scene.add(vr.rig); vr.rig.add(camera); camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0);
  vr.rig.position.set(player.x, floorY, player.z); vr.rig.rotation.y = player.yaw;
  vr.panel = null; vr.banner = null; for (const h of vr.hands) vr.rig.add(h.grip, h.ctrl); vrHandModels(); if (pivot) pivot.visible = false;
  S.Q = { ...S.Q, chunks: Math.min(S.Q.chunks, 90) }; // fewer shards in flight keeps a Quest at 72 fps
}
function vrHandModels() { // gloves, and the weapon in the right hand
  for (const h of vr.hands) {
    for (const c of [...h.grip.children]) h.grip.remove(c); h.weapon = null; h.tipLocal.set(0, 0, -0.06);
    const glove = new THREE.Group(), mat = S.mat('fabric', h.side === 'left' ? 0x2a2a30 : 0x3a2a24); const palm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.05, 0.1), mat); palm.position.z = 0.01; glove.add(palm);
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.05), mat); thumb.position.set(h.side === 'left' ? 0.045 : -0.045, 0.01, -0.01); glove.add(thumb); h.grip.add(glove); h.glove = glove;
    if (h.side === 'right' && !W.hands) { const w = buildWeapon(opts.weapon); if (opts.goldSkin && goldOk()) goldify(w); const gun = w.userData.pose === 'gun';
      if (!gun) { w.rotation.x = -Math.PI / 2 + 0.35; w.position.set(0, -0.01, 0.05); } // the handle in your fist, the head out in front and a little up
      h.grip.add(w); h.weapon = w; w.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(w); const len = gun ? 0.3 : Math.max(0.3, bb.getSize(new THREE.Vector3()).length() * 0.8);
      h.tipLocal.set(0, gun ? 0 : Math.sin(0.35) * len, -Math.cos(0.35) * len + 0.05); h.glove.visible = !gun; }
    if (h.side === 'left') vrPanel(h);
  }
}
function vrPulse(h, s, ms) { try { h.gp?.hapticActuators?.[0]?.pulse?.(Math.min(1, s), ms); } catch (e) {} }
function vrHeadYaw() { const f = camera.getWorldDirection(new THREE.Vector3()); return Math.atan2(-f.x, -f.z); }
function vrSnapTurn(a) { const hp = camera.getWorldPosition(new THREE.Vector3()), off = vr.rig.position.clone().sub(hp).applyAxisAngle(new THREE.Vector3(0, 1, 0), a); vr.rig.rotation.y += a; vr.rig.position.copy(hp).add(off); vr.rig.position.y = floorY; }
function vrUpdate(dt, now) {
  if (!vr.rig) return; const L = vrHandFor('left'), R = vrHandFor('right'), ax = (h, i) => h?.gp?.axes?.[i] || 0;
  const mx = ax(L, 2), mz = ax(L, 3); if (Math.hypot(mx, mz) > 0.15) { const yaw = vrHeadYaw(), s = 2.2 * dt; vr.rig.position.x += (Math.cos(yaw) * mx + -Math.sin(yaw) * mz) * s; vr.rig.position.z += (-Math.sin(yaw) * mx + -Math.cos(yaw) * mz) * s; }
  const tx = ax(R, 2); if (Math.abs(tx) > 0.7 && !vr.turnLock) { vr.turnLock = true; vrSnapTurn(-Math.sign(tx) * Math.PI / 4); } else if (Math.abs(tx) < 0.3) vr.turnLock = false;
  camera.updateMatrixWorld(); const hp = camera.getWorldPosition(new THREE.Vector3()); player.x = hp.x; player.z = hp.z; stayInside();
  if (floorY > -0.5) for (const [x1, x2, z1, z2] of room.obstacles) { const r = 0.22; if (player.x > x1 - r && player.x < x2 + r && player.z > z1 - r && player.z < z2 + r) { const push = [[x1 - r - player.x, 0], [x2 + r - player.x, 0], [0, z1 - r - player.z], [0, z2 + r - player.z]].sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]))[0]; player.x += push[0]; player.z += push[1]; } }
  vr.rig.position.x += player.x - hp.x; vr.rig.position.z += player.z - hp.z; vr.rig.position.y = floorY; player.yaw = vrHeadYaw(); player.pitch = 0;
  mouseHeld = false;
  for (const h of vr.hands) vrHand(h, dt, now);
  vrHud(now);
}
function vrHand(h, dt, now) {
  if (!h.grip.parent) return; h.grip.updateMatrixWorld(true); const tip = h.tipLocal.clone().applyMatrix4(h.grip.matrixWorld), palm = new THREE.Vector3().setFromMatrixPosition(h.grip.matrixWorld);
  const step = Math.max(dt, 1 / 120); if (!h.prev) h.prev = tip.clone(); if (!h.palmPrev) h.palmPrev = palm.clone();
  h.vel.lerp(tip.clone().sub(h.prev).divideScalar(step), 0.6); h.speed = h.vel.length(); h.palmVel.lerp(palm.clone().sub(h.palmPrev).divideScalar(step), 0.5);
  h.ctrl.updateMatrixWorld(true); h.fwd.set(0, 0, -1).transformDirection(h.ctrl.matrixWorld); h.tip.copy(tip); h.palm.copy(palm);
  const b = h.gp?.buttons || [], down = i => !!b[i]?.pressed && !h.prevB[i], up = i => !b[i]?.pressed && h.prevB[i];
  if (h.side === 'right') {
    if (W.tool) { mouseHeld = !!b[0]?.pressed; if (down(0)) startSwing(); }
    if (down(4)) { const keys = Object.keys(WEAPONS).filter(k => unlocked(k) && k !== 'grav'); const k = keys[(keys.indexOf(opts.weapon) + 1) % keys.length]; equip(k); vrHandModels(); vrBanner(WEAPONS[k].name); vrPulse(h, 0.3, 30); }
    if (down(5)) groundPound();
  } else if (down(4)) { vr.panelOn = !vr.panelOn; if (vr.panel) vr.panel.visible = vr.panelOn; }
  if (down(1)) { if (W.tool === 'grav' && grav && h.side === 'right') gravDrop(); else vrGrab(h); } if (up(1)) vrRelease(h);
  if (h.glove) h.glove.scale.setScalar(b[0]?.pressed && !h.weapon ? 0.9 : 1); // a closed fist
  if (h.item) vrCarry(h); else if (!W.tool || h.side === 'left') vrSweep(h, h.prev, tip, now);
  h.prev.copy(tip); h.palmPrev.copy(palm); h.prevB = b.map(x => x.pressed);
}
const segDist = (p, a, b) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq()))); return p.distanceTo(a.clone().addScaledVector(ab, t)); };
function vrSweep(h, a, b, now) {
  const armed = h.weapon && h.side === 'right', thr = armed ? 2.0 : 1.6; if (h.speed < thr) return;
  const len = a.distanceTo(b); if (len < 1e-4) return; const dir = b.clone().sub(a).normalize(), k = Math.min(1.8, h.speed / (armed ? 6 : 5)), rad = armed ? 0.08 : 0.06;
  atk = armed ? 'swing' : 'punch'; CW = armed ? { ...W, power: Math.max(1, Math.round((W.power || 1) * k)), knock: (W.knock || 4) * k } : { ...W, ...ATTACK.punch, power: k > 1.2 ? 2 : 1, knock: 5 * k }; heavyNow = h.speed > 7; chargeK = 0;
  const cool = q => (now - (vr.hitT.get(q) || 0)) > 280, mark = q => vr.hitT.set(q, now); let hits = 0;
  if (figure && cool(figure)) { const res = figure.hit(a.clone().addScaledVector(dir, -0.3), dir, len + 0.45, armed ? (heavyNow ? 'heavy' : 'weapon') : 'punch', new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw))); if (res) { mark(figure); clayHit(res, dir); vrPulse(h, 0.4 + 0.4 * k, 60); hits++; } }
  for (const it of I.list) { if (hits >= 2 || it.dead || it.held || !cool(it)) continue; const p = it.body.position, r = (it.key === 'carbody' ? 0.9 : it.def.size * 0.5) + rad;
    if (segDist(new THREE.Vector3(p.x, p.y, p.z), a, b) > r) continue; mark(it); hits++; hitItem(it, new THREE.Vector3(dir.x, Math.max(dir.y, 0) + 0.2, dir.z).normalize()); vrPulse(h, 0.3 + 0.5 * k, 40 + 60 * k); }
  for (const s of strikes) if (!s.off && cool(s) && segDist(s.pos, a, b) < (s.r || 0.3) + 0.1) { mark(s); s.hit(dir.clone()); vrPulse(h, 0.5, 50); }
  for (const L of room.lamps) if (!L.broken && segDist(L.pos, a, b) < L.r + 0.08) { breakLamp(L); vrPulse(h, 0.4, 40); }
  for (const c of I.chunks) { const p = c.body.position; if (segDist(new THREE.Vector3(p.x, p.y, p.z), a, b) < 0.15) { c.body.wakeUp(); c.body.velocity.set(h.vel.x * 0.8, h.vel.y * 0.8 + 1, h.vel.z * 0.8); } }
  if (!hits && now > h.surfT) { const sh = surfaceHit(a, dir, len + 0.06); if (sh) { h.surfT = now + 300; const f = sh.object.userData.furn; vrPulse(h, 0.6 * k + 0.2, 70);
      if (f && !f.dead) hitFurniture(f, sh, dir, 1.5 * (CW.power || 1) * (heavyNow ? 2 : 1) * (armed ? 1 : 0.5));
      else if (armed) { if (sh.normal.y < 0.7 && h.speed > 3) damageWall(sh); addMark(sh.point, sh.normal, 'crack', heavyNow ? 0.5 : 0.3); A.at(sh.point, () => A.SFX.thud('wood', 0.7 + 0.3 * k, 0.9)); puff(sh.point, 0xb0aaa2, 2, 0.2, 0.1, 0.4); }
      else A.at(sh.point, () => A.SFX.punch?.(0.5)); } }
}
function vrGrab(h) {
  if (h.item) return; let best = null, bd = 0.22;
  for (const it of I.list) { if (it.dead || it.fixed || it.held) continue; const p = it.body.position, d = h.palm.distanceTo(new THREE.Vector3(p.x, p.y, p.z)) - it.def.size * 0.5; if (d < bd) { bd = d; best = it; } }
  if (!best) { vrPulse(h, 0.1, 20); return; }
  h.item = best; best.held = true; best.thrown = false; best.body.type = CANNON.Body.KINEMATIC; best.body.velocity.setZero(); best.body.angularVelocity.setZero(); best.body.wakeUp();
  h.offP = h.grip.worldToLocal(new THREE.Vector3(best.body.position.x, best.body.position.y, best.body.position.z)); const gq = h.grip.getWorldQuaternion(new THREE.Quaternion());
  h.offQ = gq.clone().invert().multiply(new THREE.Quaternion(best.body.quaternion.x, best.body.quaternion.y, best.body.quaternion.z, best.body.quaternion.w));
  if (h.weapon) h.weapon.visible = false; A.SFX.grab(); emit('grab'); vrPulse(h, 0.3, 30);
}
function vrCarry(h) { const it = h.item; if (it.dead) { h.item = null; if (h.weapon) h.weapon.visible = true; return; }
  const p = h.grip.localToWorld(h.offP.clone()), q = h.grip.getWorldQuaternion(new THREE.Quaternion()).multiply(h.offQ);
  it.body.position.set(p.x, p.y, p.z); it.body.quaternion.set(q.x, q.y, q.z, q.w); it.body.velocity.set(h.palmVel.x, h.palmVel.y, h.palmVel.z); }
function vrRelease(h, quiet) {
  const it = h.item; if (!it) return; h.item = null; if (h.weapon) h.weapon.visible = true; if (it.dead) return;
  it.body.type = CANNON.Body.DYNAMIC; it.body.wakeUp(); it.held = false; const v = h.palmVel.clone().multiplyScalar(1.35); it.body.velocity.set(v.x, v.y, v.z); it.body.angularVelocity.set(rand(-4, 4), rand(-4, 4), rand(-4, 4));
  if (!quiet && v.length() > 2.5) { it.thrown = true; it.born = 0; throws++; A.SFX.throw(); emit('throw'); setTimeout(() => { it.thrown = false; }, 4000); }
}
function vrNearGrab() { let best = null, bd = 0.22; for (const h of vr.hands) { if (h.item || !h.grip.parent) continue; for (const it of I.list) { if (it.dead || it.fixed || it.held) continue; const p = it.body.position, d = h.palm.distanceTo(new THREE.Vector3(p.x, p.y, p.z)) - it.def.size * 0.5; if (d < bd) { bd = d; best = it; } } } return best; }
// what you see: a panel on the left wrist, and banners that float in front of you for a moment
function vrPanel(h) { const c = document.createElement('canvas'); c.width = 512; c.height = 320; const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.106), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthTest: false })); m.renderOrder = 999;
  m.position.set(0, 0.045, 0.1); m.rotation.set(-1.1, 0, 0); m.visible = vr.panelOn; h.grip.add(m); vr.panel = m; vr.panelC = c; vr.panelTex = tex; }
function vrHud(now) {
  if (vr.panel && now > vr.panelT) { vr.panelT = now + 250; const g = vr.panelC.getContext('2d'); g.clearRect(0, 0, 512, 320); g.fillStyle = 'rgba(20,13,31,.86)'; g.fillRect(0, 0, 512, 320); g.strokeStyle = '#ffcf3a'; g.lineWidth = 6; g.strokeRect(3, 3, 506, 314);
    g.fillStyle = '#ffcf3a'; g.font = 'bold 54px Rubik, Arial'; g.fillText(String(score), 22, 64); g.fillStyle = '#fff'; g.font = '34px Rubik, Arial'; g.textAlign = 'right';
    g.fillText(isFinite(timeLeft) ? `${Math.floor(Math.max(0, timeLeft) / 60)}:${String(Math.max(0, Math.ceil(timeLeft)) % 60).padStart(2, '0')}` : '∞', 490, 60); g.textAlign = 'left';
    const rage = now < rageUntil; g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(22, 82, 468, 16); g.fillStyle = rage ? '#ff4ab0' : '#ffcf3a'; g.fillRect(22, 82, 468 * Math.min(1, rage ? (rageUntil - now) / 8000 : rageMeter / 100), 16);
    g.font = '26px Rubik, Arial'; let y = 136; if (vr.alert) { g.fillStyle = '#ffb0a0'; g.fillText(vr.alert.slice(0, 34), 22, y); y += 36; }
    for (const j of story?.jobs || []) { g.fillStyle = j.done ? '#7fd88a' : j.failed ? '#e87a7a' : '#e8e0f0'; g.fillText(`${j.done ? '✓' : j.failed ? '✗' : '○'} ${j.text}`.slice(0, 36) + (j.need > 1 && !j.done ? ` ${Math.min(j.n, j.need)}/${j.need}` : ''), 22, y); y += 36; }
    if (combo >= 3) { g.fillStyle = '#ffcf3a'; g.fillText('Combo x' + combo, 22, Math.min(y, 300)); }
    vr.panelTex.needsUpdate = true; }
  if (vr.banner) { const k = (vr.bannerUntil - now) / 1800; vr.banner.material.opacity = Math.max(0, Math.min(1, k * 3)); vr.banner.visible = k > 0; }
}
function vrBanner(text, ms = 1800) {
  if (!vr.on || !scene) return; if (!vr.banner || vr.banner.parent !== scene) { const c = document.createElement('canvas'); c.width = 1024; c.height = 256; vr.bannerC = c; vr.bannerTex = new THREE.CanvasTexture(c);
    vr.banner = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.275), new THREE.MeshBasicMaterial({ map: vr.bannerTex, transparent: true, toneMapped: false, depthTest: false })); vr.banner.renderOrder = 1000; scene.add(vr.banner); }
  const g = vr.bannerC.getContext('2d'); g.clearRect(0, 0, 1024, 256); g.font = 'bold 84px Bungee, Impact, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 14; g.strokeStyle = '#1a1024';
  const t = String(text), lines = []; if (t.length <= 20) lines.push(t); else { g.font = 'bold 44px Rubik, Arial'; let cur = ''; for (const w of t.split(' ')) { if ((cur + ' ' + w).trim().length > 38) { lines.push(cur.trim()); cur = w; } else cur += ' ' + w; } lines.push(cur.trim()); lines.splice(4); }
  lines.forEach((ln, i) => { const y = 128 + (i - (lines.length - 1) / 2) * (lines.length > 1 ? 56 : 0); g.strokeText(ln, 512, y); g.fillStyle = '#ffcf3a'; g.fillText(ln, 512, y); }); vr.bannerTex.needsUpdate = true;
  const hp = camera.getWorldPosition(new THREE.Vector3()), f = camera.getWorldDirection(new THREE.Vector3()); f.y = 0; f.normalize(); vr.banner.position.copy(hp).addScaledVector(f, 1.6).add({ x: 0, y: 0.25, z: 0 }); vr.banner.lookAt(hp.x, vr.banner.position.y, hp.z);
  vr.bannerUntil = performance.now() + ms;
}
navigator.xr?.isSessionSupported?.('immersive-vr').then(ok => { if (ok) $('vrBtn').classList.remove('hidden'); }).catch(() => {});
$('vrBtn').onclick = () => enterVR();

renderMode();
opts.mode = 'stylized'; build(); opts.mode = null; // background behind the first screen
renderer.setAnimationLoop(frame); // the same loop drives the screen and a VR headset
window.__smash = { get pace() { return pace; }, burstPipe, spill, ignite, get fires() { return fires; }, set wet(v) { wet = v; }, get gear() { return gear; }, get finale() { return finale; }, get tour() { return tour; }, set timeLeft(v) { timeLeft = v; }, get story() { return story; }, startJob, openCareer, JOBS, endTour, SCENES, A, get I() { return I; }, get figure() { return figure; }, get W() { return W; }, startSwing, get swingT() { return swingT; }, tick(n = 1, ms = 16) { for (let i = 0; i < n; i++) { last = performance.now() - ms; frame(performance.now()); } }, get state() { return state; }, get S() { return S; }, player, startSession, get camera() { return camera; }, grab, throwHeld, findGrabTarget, opts, get room() { return room; }, get mission() { return mission; }, save, get shots() { return shots; }, get bin() { return bin; }, get swept() { return swept; }, get mouseHeld() { return mouseHeld; }, set mouseHeld(v) { mouseHeld = v; }, get shake() { return shake; }, get kick() { return kick; }, get cars() { return cars; }, get traffic() { return flow ? flow.cars.map(c => c.car) : []; }, get flow() { return flow; }, addDriver, get renderer() { return renderer; }, get driving() { return driving; }, carKey, toggleView, get view() { return view; }, get wrecks() { return wrecks; }, get grav() { return grav; }, get paused() { return paused; }, get boss() { return boss; }, spawnBoss, get elapsed() { return elapsed; }, equip, placeToy, get basement() { return basement; }, get floorY() { return floorY; }, get storm() { return storm; }, get fires() { return fires; }, jumpY, get pet() { return pet; }, get zen() { return zen; }, get smoke() { return smoke; }, get hot() { return hot; }, petPet, feedKoi, petScare, damageCar, get vr() { return vr; }, vrRig, vrBanner, get cityAlarms() { return cityAlarms; }, get story() { return story; }, get strikes() { return strikes; }, strikeFixtures };
