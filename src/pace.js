// Keeps the game smooth: watches the real frame rate and moves down a list of ever lighter settings, one step at a time.
// Some phones hold the screen at 30 frames to save battery. Lowering the picture gains nothing there, so after two steps without a gain it goes back.
export function makePace(count, target, at = 0) {
  let t = 0, n = 0, slow = 0, before = 0, wait = 2, duds = 0, good = at;
  const P = { at, done: count < 2, tick(dt) { // seconds since the last frame; true when P.at has changed
    if (P.done || dt > 0.5) return false; // a gap that long is a pause, not a slow frame
    if (wait > 0) { wait -= dt; return false; }
    t += dt; n++; if (t < 2) return false;
    const fps = n / t; t = n = 0;
    if (before) { if (fps > before * 1.08) { good = P.at; duds = 0; } else duds++; before = 0; }
    if (fps >= target) { slow = 0; if (duds) good = P.at; duds = 0; return false; }
    if (duds > 1 || P.at >= count - 1) { P.done = true; const back = P.at !== good; P.at = good; return back; }
    if (++slow < 2) return false; // one slow moment is not a slow phone
    before = fps; P.at++; wait = 1; return true;
  } };
  return P;
}
