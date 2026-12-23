// Plans the walk through the wreckage at the end: a few straight strolls from where you stood, past the biggest mess, never through a wall or a shelf.
export function planTour({ bounds: [x1, x2, z1, z2], obstacles, mess, start, hops = 4, rand = Math.random }) {
  const R = 0.35, free = (x, z) => x > x1 && x < x2 && z > z1 && z < z2 && !obstacles.some(([a, b, c, d]) => x > a - R && x < b + R && z > c - R && z < d + R);
  const clear = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.12); for (let i = 1; i <= n; i++) if (!free(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false; return true; };
  const left = mess.map(([x, z, w = 1]) => ({ x, z, w })), near = p => left.reduce((t, m) => { const d = Math.hypot(m.x - p.x, m.z - p.z); return d > 0.5 && d < 3 ? t + m.w / (0.6 + d) : t; }, 0);
  const lookFrom = p => { let best = null, bv = 0; for (const m of left) { const d = Math.hypot(m.x - p.x, m.z - p.z); if (d < 0.9 || d > 5) continue; const v = left.reduce((t, q) => t + (Math.hypot(q.x - m.x, q.z - m.z) < 0.7 ? q.w : 0), 0) / (1 + d * 0.4); if (v > bv) { bv = v; best = m; } } return best && { x: best.x, z: best.z }; };
  const path = [{ x: start.x, z: start.z, look: lookFrom(start) }];
  for (let h = 0; h < hops; h++) {
    const at = path[path.length - 1]; let best = null, bv = -1;
    for (let k = 0; k < 60; k++) { const a = rand() * Math.PI * 2, d = 1.3 + rand() * 2.6, p = { x: at.x + Math.cos(a) * d, z: at.z + Math.sin(a) * d }; if (!clear(at, p)) continue; const back = path.length > 1 ? Math.min(1, Math.hypot(p.x - path[path.length - 2].x, p.z - path[path.length - 2].z) / 1.5) : 1, v = (0.2 + near(p)) * back; if (v > bv) { bv = v; best = p; } }
    if (!best) break; best.look = lookFrom(best); path.push(best);
    if (best.look) for (let i = left.length - 1; i >= 0; i--) if (Math.hypot(left[i].x - best.look.x, left[i].z - best.look.z) < 1) left.splice(i, 1); // seen it: look at something else next time
  }
  return path;
}
