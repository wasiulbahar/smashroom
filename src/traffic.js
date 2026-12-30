// How the city's traffic thinks. No drawing in here, so node can run hours of it: test/check.mjs does.
// A driver keeps a gap to whatever is ahead, waits for green, gives way at crossings, goes round what stays in the road, and hurries off when scared.
// Roads: a 5x5 grid of crossings, 50 m apart, driving on the right. A trip is a crossing `n`, a direction `d` and the metres `s` driven toward the next one.
export const GRID = [-100, -50, 0, 50, 100], ROAD = 50, LANE = 1.8, BOX = 7, STOP = 10; // turns start and end BOX metres from the middle; the front bumper waits STOP metres before it
const rnd = (a, b) => a + Math.random() * (b - a), right = d => ({ x: -d.z, z: d.x }), dot = (a, b) => a.x * b.x + a.z * b.z, same = (a, b) => dot(a, b) > 0.9;
const at = (n, d, s, off = LANE) => { const r = right(d); return { x: n.x + d.x * s + r.x * off, z: n.z + d.z * s + r.z * off }; };
const inside = p => Math.abs(p.x) < 101 && Math.abs(p.z) < 101, lit = p => Math.abs(p.x) < 99 && Math.abs(p.z) < 99;

export function makeTraffic(light = () => 'green') { // light('ns' | 'ew') -> 'green' | 'yellow' | 'red'
  const T = { cars: [] }, taken = new Map(); // crossing -> the cars that are promised a way across
  const ahead = c => at(c.n, c.d, ROAD, 0), key = p => p.x + ',' + p.z;
  const choose = c => { const e = ahead(c), r = right(c.d), l = { x: -r.x, z: -r.z }, o = [c.d, r, l].filter(d => inside(at(e, d, ROAD, 0))); c.next = o[0] === c.d && Math.random() < 0.55 ? c.d : o[Math.floor(Math.random() * o.length)]; };
  const way = c => same(c.next, c.d) ? 0 : same(c.next, right(c.d)) ? 1 : -1; // straight, right, left
  const clash = (a, b) => { // would these two ways across meet?
    if (same(a.from, b.from)) return false; if (same(a.to, b.to)) return true;
    if (dot(a.from, b.from) < -0.9) return a.way < 0 || b.way < 0; // facing each other: a left turn cuts across
    return a.way < 1 && b.way < 1; // from the side: right turns stay out of the way
  };
  T.add = (o = {}) => { // a car somewhere on the grid with room around it; null when it finds none
    for (let k = 0; k < 60; k++) {
      const d = [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }][Math.floor(Math.random() * 4)], n = { x: GRID[Math.floor(Math.random() * 5)], z: GRID[Math.floor(Math.random() * 5)] }, s = rnd(BOX + 4, ROAD - STOP - 8), p = at(n, d, s);
      if (!inside(at(n, d, ROAD, 0)) || T.cars.some(c => Math.hypot(c.x - p.x, c.z - p.z) < 14) || o.avoid && Math.hypot(o.avoid.x - p.x, o.avoid.z - p.z) < (o.far || 25)) continue;
      const c = Object.assign(o.car || { len: o.len || 4.3, wide: o.wide || 2 }, { ...p, n, d, s, dir: d, turn: null, v: 6, a: 0, bend: 0, off: 0, offTo: 0, wait: 0, hold: null, scare: 0, honk: 0, blink: 0, want: rnd(8, 12), nerve: rnd(0.8, 1.25) });
      if (!T.cars.includes(c)) T.cars.push(c); choose(c); return c;
    }
    return null;
  };
  const leave = c => { if (c.hold) { taken.get(c.hold)?.delete(c); c.hold = null; } };
  T.move = (c, avoid) => { leave(c); return T.add({ car: c, avoid, far: 60 }); }; // start again somewhere else
  T.remove = c => { leave(c); T.cars = T.cars.filter(o => o !== c); };
  const long = (o, d) => Math.abs(d.x) * o.hx + Math.abs(d.z) * o.hz, side = (o, d) => Math.abs(d.z) * o.hx + Math.abs(d.x) * o.hz;
  T.scare = (p, r = 35) => { for (const c of T.cars) if (Math.hypot(c.x - p.x, c.z - p.z) < r) c.scare = rnd(5, 9); };
  const oncoming = c => { const e = ahead(c), r = { x: -c.d.x, z: -c.d.z }; return T.cars.some(o => o !== c && (!o.turn && same(o.d, r) && o.n.x === e.x && o.n.z === e.z && o.s < ROAD - c.s + 6 || o.hold === key(e) && same(o.next, r))); }; // anyone in the other lane, or about to turn into it
  const ask = c => { // may I cross? A yes is kept until the car is through
    const e = ahead(c), k = key(e), axis = c.d.x ? 'ew' : 'ns', me = { from: c.d, to: c.next, way: way(c) };
    if (lit(e) && !(c.scare > 0) && light(axis) !== 'green') return false;
    const f = at(e, c.next, ROAD, 0); if (T.cars.some(o => o.offTo && o.n.x === f.x && o.n.z === f.z && dot(o.d, c.next) < -0.9)) return false; // someone is overtaking a wreck in that lane
    const set = taken.get(k) || taken.set(k, new Map()).get(k); for (const [o, m] of set) if (o !== c && clash(me, m)) return false;
    if (T.cars.some(o => o !== c && !o.turn && o.n.x === e.x && o.n.z === e.z && same(o.d, c.next) && o.s - o.len / 2 < BOX + c.len + 2.5 && o.v < 3)) return false; // no room on the far side: don't block the box
    set.set(c, me); c.hold = k; return true;
  };
  T.step = (dt, things = []) => { // things: { x, z, hx, hz, vx, vz, pad } that don't drive here: people, loose and wrecked cars. hx, hz: half their size along x and z
    for (const c of T.cars) {
      c.scare = Math.max(0, c.scare - dt); c.honk = Math.max(0, c.honk - dt);
      const left = ROAD - c.s, nose = c.len / 2, top = c.turn ? (c.turn.way ? (c.len > 6 ? 4 : 5.5) : c.want) : c.want, want = c.scare ? top * 1.5 : top;
      let gap = 99, lead = 0, thing = null;
      const see = (o, r, v, wide, isThing) => { const dx = o.x - c.x, dz = o.z - c.z, f = dx * c.dir.x + dz * c.dir.z, sd = dx * -c.dir.z + dz * c.dir.x, shift = isThing && !c.turn ? c.offTo - c.off : 0;
        if (f <= 0 || f > 40 || Math.abs(sd - shift) > wide) return; const g = f - nose - r; if (g < gap) { gap = g; lead = v; thing = isThing ? o : null; } };
      for (const o of T.cars) { if (o === c || Math.abs(o.x - c.x) + Math.abs(o.z - c.z) > 45) continue; const k = dot(o.dir, c.dir);
        if (c.turn && o.turn && same(o.d, c.d) && same(o.next, c.next) && o.n.x === c.n.x && o.n.z === c.n.z) { const g = (o.turn.k - c.turn.k) * c.turn.len - nose - o.len / 2; if (o.turn.k > c.turn.k && g < gap) { gap = g; lead = o.v; thing = null; } } // following round the same bend
        else if (!c.turn || k > -0.3) see(o, o.len / 2, o.v * Math.max(0, k), 1.7, k < -0.5); }
      for (const o of things) see(o, long(o, c.dir), Math.max(0, (o.vx || 0) * c.dir.x + (o.vz || 0) * c.dir.z), side(o, c.dir) + c.wide * 0.45 + (o.pad || 0), true);
      if (!c.turn && !c.hold) { const line = left - STOP - nose; if (line < 3 + c.v * c.v / 5 && !ask(c) && line < gap) { gap = Math.max(line, 0.01) + 2; lead = 0; thing = null; } }
      // the intelligent-driver rule: speed up toward your own pace, ease off as the gap closes
      const sStar = 2 + Math.max(0, c.v * 1.1 / c.nerve + c.v * (c.v - lead) / 6.4), hard = gap < 90 ? (sStar / Math.max(gap, 0.3)) ** 2 : 0;
      c.a = Math.max(-9, Math.min(3, 2.6 * c.nerve * (c.scare ? 1.6 : 1) * (1 - (c.v / want) ** 4 - hard)));
      c.v = Math.max(0, c.v + c.a * dt); if (gap < 0.6) c.v = 0;
      // something is in the road and stays there: sound the horn, then go round it when the other lane is free
      c.wait = thing && c.v < 0.6 ? c.wait + dt : c.v > 2 ? 0 : c.wait; c.beep = false;
      if (thing && c.wait > 1.5 && !c.honk) { c.beep = true; c.honk = rnd(4, 9); }
      if (thing && c.wait > 3 && !c.offTo && !c.turn && left > STOP + nose + 9 && !oncoming(c)) c.offTo = -3.3;
      if (c.offTo && (left < STOP + nose + 2 || !things.some(o => { const dx = o.x - c.x, dz = o.z - c.z, f = dx * c.d.x + dz * c.d.z; return f > -nose - long(o, c.d) - 1.5 && f < 14 && Math.abs(dx * -c.d.z + dz * c.d.x + c.off) < side(o, c.d) + c.wide * 0.45 + 0.2; }))) c.offTo = 0; // passed it
      const go = c.v * dt, old = c.dir; c.off += Math.max(-go * 0.45, Math.min(go * 0.45, c.offTo - c.off));
      if (c.turn) { const t = c.turn; t.k += go / t.len; if (t.k >= 1) { c.n = ahead(c); c.d = c.next; c.s = BOX; c.turn = null; leave(c); choose(c); } }
      else { c.s += go; if (c.s >= ROAD - BOX) { const e = ahead(c), a = at(c.n, c.d, ROAD - BOX, LANE + c.off), b = at(e, c.next, BOX), w = way(c), r = right(c.d), q = right(c.next), m = w ? { x: e.x + (r.x + q.x) * LANE, z: e.z + (r.z + q.z) * LANE } : { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        c.turn = { a, m, b, k: 0, way: w, len: (Math.hypot(m.x - a.x, m.z - a.z) + Math.hypot(b.x - m.x, b.z - m.z)) * (w ? 0.87 : 1) }; c.off = c.offTo = 0; if (!c.hold) ask(c); } }
      if (c.turn) { const { a, m, b, k } = c.turn, i = 1 - k; c.x = i * i * a.x + 2 * i * k * m.x + k * k * b.x; c.z = i * i * a.z + 2 * i * k * m.z + k * k * b.z; const x = i * (m.x - a.x) + k * (b.x - m.x), z = i * (m.z - a.z) + k * (b.z - m.z), l = Math.hypot(x, z) || 1; c.dir = { x: x / l, z: z / l }; }
      else { Object.assign(c, at(c.n, c.d, c.s, LANE + c.off)); const lean = Math.max(-0.35, Math.min(0.35, (c.offTo - c.off) * 0.3)) * Math.min(1, c.v / 2), r = right(c.d), l = Math.hypot(1, lean); c.dir = { x: (c.d.x + r.x * lean) / l, z: (c.d.z + r.z * lean) / l }; }
      c.bend = (old.x * c.dir.z - old.z * c.dir.x) / dt; // how fast it is turning, + = right
      c.blink = c.offTo ? -1 : (c.turn || left < 28) ? (c.turn ? c.turn.way : way(c)) : 0;
    }
  };
  return T;
}
