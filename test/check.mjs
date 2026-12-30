// node test/check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JOBS, UPGRADES, fresh, lockOf, nextJob, starsOf, settle, buy, totalStars } from '../src/career.js';
import { planTour } from '../src/tour.js';
import { makeTraffic } from '../src/traffic.js';
import { makePace } from '../src/pace.js';

const c = fresh(), G = (a, b, d) => [{ done: a }, { avoid: true, failed: !b }, { done: d }];
assert.equal(nextJob(c), JOBS[0]); assert.ok(lockOf(c, JOBS[1]));
assert.equal(starsOf(G(false, true, true)), 0, 'no main goal, no stars'); assert.equal(starsOf(G(true, true, false)), 2);
assert.deepEqual(settle(c, JOBS[0], G(false, true, true), 5000), { stars: 0, wage: 0, tip: 0, better: false }); assert.equal(c.cash, 0); assert.ok(lockOf(c, JOBS[1]));
let r = settle(c, JOBS[0], G(true, false, false), 400); assert.equal(r.stars, 1); assert.equal(c.cash, 60 + 10); assert.equal(lockOf(c, JOBS[1]), null); assert.equal(nextJob(c), JOBS[1]);
r = settle(c, JOBS[0], G(true, true, true), 0); assert.equal(r.wage, 120, 'only the new stars pay'); r = settle(c, JOBS[0], G(true, false, false), 0); assert.equal(r.wage, 0); assert.equal(c.stars.shift, 3, 'a worse replay keeps the best');
assert.equal(buy(c, 'arms'), true); assert.equal(c.cash, 190 - 150); assert.equal(buy(c, 'arms'), false, 'cannot overspend'); assert.equal(buy(c, 'nope'), false);
c.cash = 1e6; for (const u of UPGRADES) { while (buy(c, u.id)); assert.equal(c.up[u.id], u.cost.length); }
for (const j of JOBS.slice(1, 9)) c.stars[j.id] = 1; assert.equal(totalStars(c), 11); assert.ok(lockOf(c, JOBS[9]), 'the last job wants more stars'); c.stars.flat = 3; c.stars.exit = 2; assert.equal(lockOf(c, JOBS[9]), null);
const scenes = readFileSync(new URL('../src/scenes.js', import.meta.url), 'utf8'); for (const j of JOBS) { assert.ok(scenes.includes(`\n  ${j.scene}: {`), `room ${j.scene} exists`); assert.equal(j.goals.length, 3); assert.ok(!j.goals[0].avoid); }

const obstacles = [[-1, 1, -1, 1], [2, 4, -5, 5]], bounds = [-5, 5, -5, 5], inside = (x, z) => obstacles.some(([a, b, d, e]) => x > a && x < b && z > d && z < e);
for (let n = 0; n < 200; n++) { const mess = Array.from({ length: 60 }, () => [Math.random() * 10 - 5, Math.random() * 10 - 5]), p = planTour({ bounds, obstacles, mess, start: { x: 0, z: 3 } }); assert.ok(p.length > 1);
  for (let i = 1; i < p.length; i++) for (let k = 0; k <= 20; k++) { const x = p[i - 1].x + (p[i].x - p[i - 1].x) * k / 20, z = p[i - 1].z + (p[i].z - p[i - 1].z) * k / 20; assert.ok(!inside(x, z) && Math.abs(x) < 5 && Math.abs(z) < 5, 'never walks through furniture'); } }
assert.equal(planTour({ bounds: [0, 1, 0, 1], obstacles: [], mess: [], start: { x: 0.5, z: 0.5 } }).length, 1, 'nowhere to walk: stay put');
// twenty minutes of city traffic, with a wreck in one lane: nobody crashes, nobody is stuck for good
let clock = 0; const T = makeTraffic(a => { const p = clock % 20; return (a === 'ns' ? p < 8 : p >= 10 && p < 18) ? 'green' : (a === 'ns' ? p < 10 : p >= 18) ? 'yellow' : 'red'; }), wreck = [{ x: 51.8, z: 25, hx: 1, hz: 2.2 }], stood = new Map(); for (let i = 0; i < 18; i++) T.add({ len: i % 8 ? 4.3 : 9 });
for (let f = 0; f < 36000; f++) { clock += 1 / 30; T.step(1 / 30, wreck); for (const c of T.cars) { const w = c.v < 0.3 ? (stood.get(c) || 0) + 1 / 30 : 0; stood.set(c, w); assert.ok(w < 90, 'no gridlock'); if (c.wait > 14) T.move(c); }
  if (f % 5 === 0) for (const a of T.cars) for (const b of T.cars) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.4, 'cars never drive through each other'); }
// the picture gets lighter only when that helps
const run = (fpsAt, secs = 60, n = 5) => { const p = makePace(n, 40); for (let q = 0; q < secs;) { const dt = 1 / fpsAt(p.at, q); p.tick(dt); q += dt; } return p.at; };
assert.equal(run(() => 60), 0, 'fast phone: untouched'); assert.equal(run(a => [20, 28, 36, 47, 60][a]), 3, 'stops as soon as it is smooth'); assert.equal(run(() => 30), 0, 'held at 30 by the phone: goes back');
assert.equal(run(a => 12 + a * 3), 4, 'very slow: all the way down'); assert.equal(run((a, q) => q > 10 && q < 11 ? 8 : 60), 0, 'one hiccup changes nothing'); assert.equal(run(a => a ? 34 : 25), 1, 'keeps the step that helped');
console.log('ok');
