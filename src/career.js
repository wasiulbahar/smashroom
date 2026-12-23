// The career: ten paid jobs, each with three goals (a star each), and upgrades to spend the money on.
// Only rules and data in here, no graphics, so test/check.mjs can run it on its own.
const is = (...keys) => d => keys.includes(d.key), brk = (text, need, test) => ({ text, ev: 'break', need, test });
const any = n => brk(`Smash ${n} things`, n), combo = n => ({ text: `Get a combo of ${n}`, ev: 'combo', need: n, max: true });
const spare = (text, test) => ({ text, ev: 'break', avoid: true, test }); // passes at the end if it never happened

// the first goal is the job itself: without it you don't get paid. weapon: what you are made to use. dark: lights out, torch only
export const JOBS = [
  { id: 'shift', name: 'First shift', client: 'Rosa, who runs the place', scene: 'classic', time: 90, pay: 60, brief: "New here? Gloves on. Clear me a decent pile and I'll put you on the books.",
    goals: [any(20), combo(8), { text: 'Break 3 things with throws', ev: 'break', need: 3, test: d => d.thrown }] },
  { id: 'flat', name: 'Moving out', client: 'Dev, flat 4B', scene: 'apartment', time: 110, pay: 80, brief: "The new tenants want it empty. Take the sofa and the bed apart. The teddy is my daughter's, so leave it alone.",
    goals: [{ text: 'Take apart 2 pieces of furniture', ev: 'collapse', need: 2 }, spare("Don't break the teddy bear", is('teddy')), any(25)] },
  { id: 'exit', name: 'Exit interview', client: 'Someone in accounts', scene: 'office', time: 100, pay: 100, brief: 'They gave me a cardboard box and ten minutes. Make sure nobody works on Monday.',
    goals: [brk('Smash 6 electronics', 6, d => d.kind === 'electronics'), brk('Send 3 stacks of paper flying', 3, is('papers')), combo(12)], stock: { papers: 5, monitor: 4 } },
  { id: 'plates', name: 'Never washing up', client: 'Chef Amara', scene: 'kitchen', time: 90, pay: 120, weapon: 'pan', brief: "Twenty years of plates. Use my old pan, it's earned it.",
    goals: [brk('Break 14 ceramic things', 14, d => d.kind === 'ceramic'), brk('Smash 3 plate stacks', 3, is('platestack')), any(45)], stock: { platestack: 4 } },
  { id: 'stock', name: 'Dead stock', client: 'Night shift, unit 9', scene: 'warehouse', time: 110, pay: 150, brief: 'Insurance came through on the whole lot. Boxes first, then the racking.',
    goals: [brk('Smash 14 cardboard boxes', 14, is('cardbox')), { text: 'Bring down 2 racks or tables', ev: 'collapse', need: 2 }, any(35)] },
  { id: 'house', name: 'Lights out', client: 'Withheld', scene: 'haunted', time: 110, pay: 180, dark: true, brief: "The power's been off since the last one left. Break every doll you see. Don't look at them first.",
    goals: [brk('Smash 5 cursed dolls', 5, is('doll')), any(30), combo(12)] },
  { id: 'sale', name: 'Everything must go', client: 'The night manager', scene: 'supermarket', time: 100, pay: 210, brief: "Head office is closing us. Everything on the shelves. The tills aren't ours, so don't touch them.",
    goals: [any(45), spare("Don't break a till", is('till')), combo(18)] },
  { id: 'fake', name: 'The forgeries', client: 'A nervous curator', scene: 'museum', time: 100, pay: 240, weapon: 'hammer', brief: 'The busts are fakes and the inspector comes at nine. Leave the jewel. The jewel is real.',
    goals: [brk('Break 5 busts', 5, is('bust')), spare("Don't break the jewel", is('gem')), any(40)], stock: { bust: 6 } },
  { id: 'alibi', name: 'A loud alibi', client: 'Unknown number', scene: 'downtown', time: 100, pay: 280, brief: 'I need every eye in town on that street for two minutes. Be loud, but be gone before they arrive.',
    goals: [{ text: 'Reach 3 stars of heat', ev: 'heat', need: 3, max: true }, brk('Smash 12 car windows', 12, is('carglass')), any(50)] },
  { id: 'top', name: 'The top floor', client: 'Everyone in the building', scene: 'penthouse', time: 130, pay: 400, stars: 14, brief: 'He put the rent up four times this year. He is away until Sunday. All of it.',
    goals: [{ text: 'Take apart 4 pieces of furniture', ev: 'collapse', need: 4 }, any(70), combo(25)] },
];

export const UPGRADES = [
  { id: 'arms', name: 'Stronger arms', desc: 'Every hit does more damage.', cost: [150, 350, 700] },
  { id: 'hands', name: 'Quicker hands', desc: 'Swing 8% faster per level.', cost: [150, 350, 700] },
  { id: 'time', name: 'Overtime', desc: '10 more seconds on every job per level.', cost: [120, 300, 600] },
  { id: 'rage', name: 'Short fuse', desc: 'Rage mode lasts 2 seconds longer per level.', cost: [120, 300, 600] },
  { id: 'tips', name: 'Good name', desc: 'Clients tip 50% more per level.', cost: [100, 250, 500] },
];

export const fresh = () => ({ cash: 0, stars: {}, up: {} });
export const totalStars = c => JOBS.reduce((n, j) => n + (c.stars[j.id] || 0), 0);
// a job opens once the one before it is done, and the last also wants enough stars
export function lockOf(c, job) {
  const i = JOBS.indexOf(job), before = JOBS[i - 1];
  if (before && !c.stars[before.id]) return `Finish "${before.name}" first`;
  if (job.stars && totalStars(c) < job.stars) return `Needs ${job.stars} stars, you have ${totalStars(c)}`;
  return null;
}
export const nextJob = c => JOBS.find(j => !c.stars[j.id] && !lockOf(c, j)) || null;
// goals: [{ done, failed, avoid }] in the job's order
export const starsOf = goals => goals[0].done ? goals.filter(g => g.avoid ? !g.failed : g.done).length : 0;
// each star pays once; every finished job also earns a tip for the score, so replaying is never for nothing
export function settle(c, job, goals, score) {
  const stars = starsOf(goals), had = c.stars[job.id] || 0, tip = stars ? Math.round(Math.max(0, score) / 40 * (1 + 0.5 * (c.up.tips || 0))) : 0, wage = Math.max(0, stars - had) * job.pay;
  c.stars[job.id] = Math.max(had, stars); c.cash += wage + tip; return { stars, wage, tip, better: stars > had };
}
export const priceOf = (c, u) => u.cost[c.up[u.id] || 0] ?? null; // null: fully upgraded
export function buy(c, id) { const u = UPGRADES.find(q => q.id === id), p = u ? priceOf(c, u) : null; if (p == null || c.cash < p) return false; c.cash -= p; c.up[id] = (c.up[id] || 0) + 1; return true; }
