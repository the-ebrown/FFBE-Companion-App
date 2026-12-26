// lab-best.js (Team Lab): who fits a party best. Tries every Neo Vision+ unit in the free place, in the real turn plan: a quick look at all,
// a longer one at the best, then real gear and a proper search for the last few. The page shows the list; nothing here draws.
import { simulate, worth, shielded } from './lab-sim.js';

export const KINDS = [['', 'Best fit', 'Any unit: the one that does the most for this party'], ['A', 'Attacker', 'Has to join the burst'], ['S', 'Support', 'Buffs the party. Its own burst is a bonus'], ['T', 'Tank', 'Covers the party'], ['H', 'Healer', 'Heals the party']];
const ROUNDS = [[220, 40], [700, 14], [2200, 5]], LAST = 7000; // milliseconds each unit gets, and how many stay

// a few searches at a time, each away from the page
export function crew(n = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2))) {
  const free = Array.from({ length: n }, () => new Worker(new URL('./lab-worker.js', import.meta.url), { type: 'module' })), queue = [], all = [...free]; let over = false;
  const next = () => { while (!over && free.length && queue.length) { const w = free.pop(), { msg, ok, no } = queue.shift(); w.onerror = () => no(new Error('The search could not run in this browser.')); w.onmessage = ({ data }) => { if (data.p != null) return; free.push(w); if (data.error) no(new Error(data.error)); else ok(data.done); next(); }; w.postMessage(msg); } };
  return { do: msg => new Promise((ok, no) => { queue.push({ msg, ok, no }); next(); }), end() { over = true; for (const w of all) w.terminate(); } };
}
// what a unit can be asked to do, from its moves
const does = (U, test) => [...Object.values(U.moves).flatMap(m => m.fx), ...U.lb, ...U.pre].some(test);
export function jobsFor(U, x, kind) {
  if (kind === 'A') return U.mod ? [''] : [];
  if (kind === 'S') return x.p ? ['S'] : [];
  if (kind === 'H') return x.h ? ['H'] : [];
  if (kind === 'T') return x.c ? [['T', '1'], ['W', '2']].filter(([, n]) => does(U, f => f[0] === '96' && (f[3][8] === n || !['1', '2'].includes(f[3][8])))).map(j => j[0]) : [];
  return ['S']; // looked at without having to burst; what it turns out to do is its job
}
/** K, five: the units that stay; jobs: theirs; cands: [{ u, job }]; gear5, quick(u): gear for the first rounds; leads(order) -> { lead, by };
 *  gearFor(order, jobs, lead) -> gear or null; start: the plan now; keep: a unit that always reaches the last round
 *  -> { base, list: [{ u, job, order, jobs, lead, gear, plan, tot, log, v }] } or null when stopped */
export async function bestUnits({ K, five, jobs, kind, cands, gear5, quick, leads, gearFor, race, turns, burst, start, keep = null, step, hold }) {
  const pool = crew(); let gone = false; hold(() => { gone = true; pool.end(); });
  const pack = (order, gear, by, js, ms, plan, seed = 7) => pool.do({ K: { units: Object.fromEntries(order.map(u => [u, K.units[u]])), races: K.races, tap: K.tap }, order, gear, race, lead: by, was: null, o: { goal: { burst, jobs: js }, turns, ms, seed, start: plan, shore: ms === LAST } });
  const five5 = p => Object.fromEntries(Object.entries(p || {}).map(([t, x]) => [t, Object.fromEntries(five.map(u => [u, x[u]]).filter(e => e[1] != null))])), plan5 = five5(start);
  // everyone is compared the same way: nobody new is forced to burst, unless that was asked for
  const mark = (x, plan, gear, job) => {
    const w = worth(K, x.order, plan, gear, race, x.by, { burst, jobs: { ...jobs, [x.u]: job } }); if (kind !== 'T' && kind !== 'H') return w.v;
    // a tank or healer that was asked for is judged on doing that job turn after turn, not only on the burst
    const on = w.log.filter(l => (job === 'H' ? l.heal : l.cov[job === 'T' ? 'p' : 'm']?.u === x.u)).length / w.log.length; return w.v * (.4 + .6 * on);
  };
  const neutral = kind === 'T' || kind === 'H' ? null : kind === 'A' ? '' : 'S';
  try {
    let left = cands.map(({ u, job }) => { const order = [...five, u], { lead, by } = leads(order); return { u, job, order, lead, by, plan: start, gear: { ...gear5, [u]: quick(u) } }; }).filter(x => x.gear[x.u]);
    const total = left.length; let done = 0; const cost = [left.length * .4, 40 * .8, 14 * 2.3, 60], sum = cost.reduce((a, b) => a + b), say = (i, f, text) => step((cost.slice(0, i).reduce((a, b) => a + b, 0) + cost[i] * f) / sum, text);
    for (const [i, [ms, n]] of ROUNDS.entries()) {
      const now = left.length; done = 0;
      await Promise.all(left.map(async x => { const r = await pack(x.order, x.gear, x.by, { ...jobs, ...(x.job ? { [x.u]: x.job } : {}) }, ms, x.plan); x.plan = r.plan; x.v = mark(x, r.plan, x.gear, neutral ?? x.job); done++; if (!gone) say(i, done / now, i ? `A closer look at the best ${now}` : `Trying ${total} units`); }));
      if (gone) return null;
      left.sort((a, b) => b.v - a.v); const had = left.find(x => x.u === keep); left = left.slice(0, n); if (had && !left.includes(had)) left.push(had);
    }
    const last = [], base5 = leads(five);
    for (const [i, x] of left.entries()) {
      say(3, i / left.length * .6, `Choosing gear for ${K.units[x.u].name}`);
      // it bursts with the others, or it is there to help
      if (!kind) { const o = simulate(K, x.order, x.plan, x.gear, race, x.by), h = o.log[burst - 1].hits[x.u]; x.job = h && h.d > o.tot[burst - 1] * .06 ? '' : 'S'; }
      x.jobs = { ...jobs, ...(x.job ? { [x.u]: x.job } : {}) }; const g = await gearFor(x.order, x.jobs, x.lead, gear5); if (gone) return null; if (g) { x.gear = g; last.push(x); }
    }
    done = 0; const tick = () => { done++; if (!gone) say(3, .6 + .4 * done / (last.length + 1), 'Working out the turns for the last few'); };
    // one short search can land far below what a party can do, which would make every newcomer look better than it is. So the five get
    // a search from their own turns and one from each finalist's, and each finalist gets two
    const top = (a, b) => (!a || b.v > a.v ? b : a), less = (x, p) => Object.fromEntries(Object.entries(p).map(([t, a]) => [t, Object.fromEntries(five.map(u => [u, Array.isArray(a[u]) ? a[u].filter(m => !m.endsWith(`>${x.u}`)) : a[u]]))])), ran = last.map(x => less(x, x.plan));
    const [base] = await Promise.all([Promise.all([plan5, ...ran].map((p, i) => pack(five, gear5, base5.by, jobs, LAST, Object.keys(p).length ? p : null, 7 + i))).then(l => (tick(), l.reduce(top, null))), ...last.map(async x => { const r = (await Promise.all([7, 19].map(s => pack(x.order, x.gear, x.by, x.jobs, LAST, x.plan, s)))).reduce(top, null); Object.assign(x, { plan: r.plan, tot: r.tot, log: r.log, bad: r.bad }); x.v = mark(x, r.plan, x.gear, neutral ?? x.job); tick(); })]);
    if (gone) return null;
    // attackers and "best fit" are listed by the burst, the number the page shows; other jobs by how well they do them
    const by = !kind || kind === 'A' ? x => x.tot[burst - 1] : x => x.v;
    return { base, list: last.filter(x => !x.bad.length).sort((a, b) => by(b) - by(a)) };
  } catch (e) { if (gone) return null; throw e; } finally { pool.end(); }
}

/** what the unit changes, against the same party without it, as short lines */
export function whyOf(x, base, five, burst, qa) {
  const a = base.log[burst - 1], b = x.log[burst - 1], out = [], mean = (l, f) => { const v = five.map(u => l.hits[u]).filter(Boolean).map(f); return v.length ? v.reduce((p, c) => p + c, 0) / v.length : 0; }, own = b.hits[x.u]?.d || 0, rest = l => five.reduce((n, u) => n + (l.hits[u]?.d || 0), 0), r0 = rest(a), r1 = rest(b);
  if (own) out.push(`Its own limit burst: ${qa(own)}`);
  if (r0 && Math.abs(r1 / r0 - 1) > .03) out.push(`The others hit for ${qa(r1)} instead of ${qa(r0)}`);
  const parts = [['ATK/MAG buff', h => h.buff, h => (3390 + h.buff) ** 2, '%'], ['LB damage', h => h.lb, h => 1 + h.lb / 100, '%'], ['boss resistance', h => -h.res, h => 1 + h.res / 100, '%'], ['element boost', h => h.amp, h => 1 + h.amp / 100, '%'], ['weapon debuff', h => h.imp, h => 1 + h.imp / 100, '%'], ['killer', h => h.kill, h => h.kill, 'x'], ['chain', h => h.chain, h => h.chain, 'x']]
    .map(([n, show, w, unit]) => ({ n, unit, p: mean(a, show), q: mean(b, show), r: mean(b, w) / (mean(a, w) || 1) })).filter(z => z.r > 1.03).sort((p, q) => q.r - p.r).slice(0, 3), num = (v, unit) => (unit === 'x' ? `${v.toFixed(1)}x` : `${Math.round(v)}%`);
  if (parts.length) out.push(`For the others: ${parts.map(z => `${z.n} ${num(z.p, z.unit)} → ${num(z.q, z.unit)}`).join(', ')}`);
  const safe = r => r.log.reduce((n, l) => n + shielded(l), 0) / r.log.length, s0 = safe(base), s1 = safe(x); if (Math.abs(s1 - s0) > .04) out.push(`Damage taken: ${Math.round(s1 * 100)}% less on average, ${s1 > s0 ? 'up' : 'down'} from ${Math.round(s0 * 100)}%`);
  for (const [k, n] of [['p', 'physical'], ['m', 'magic']]) { const c = x.log.filter(l => l.cov[k]?.u === x.u).length; if (c) out.push(`Covers ${n} hits on ${c} of ${x.log.length} turns`); }
  const h0 = base.log.filter(l => l.heal).length, h1 = x.log.filter(l => l.heal).length; if (h1 > h0) out.push(`The party is healed on ${h1} of ${x.log.length} turns, up from ${h0}`);
  return out;
}
