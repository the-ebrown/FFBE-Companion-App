// lab-team.js (Team Lab): builds a whole party. It starts from many different parties (each leader with the strongest units its skill reaches),
// plays the best of them, then keeps replacing the member that matters least while the party gets better. The last few get real gear and a long
// search. It tries far fewer parties than there are, so the result is the best one found, not a proof. Nothing here draws.
import { worth } from './lab-sim.js';

export const NEEDS = [['T', 'Physical cover', 'Someone covers physical hits, on as many turns as possible'], ['W', 'Magic cover', 'Someone covers magic hits, on as many turns as possible'], ['H', 'Healing', 'The party is healed, on as many turns as possible']];
// both Brave Shift forms of a unit, and a second copy, are one unit
export const sameUnit = (K, u) => String(K.units[u].uid).slice(0, -2);
const TIME = { look: 200, scan: 110, close: 700, duel: 1600, last: 8000 }; // milliseconds a party gets
const KEEPS = { looks: 60, starts: 3, close: 8, final: 2, again: 50 }; // again: who is still tried after a party's first full round

// a unit's burst with everything usual up: only to choose who is tried first
export function strength(U, g, lead) {
  if (!U.mod || !g) return 0; const e = g.e, kill = 1 + e[4].reduce((a, b) => a + b, 0) / 1200;
  return (e[0] + (g.base || 1007) * (lead + 1000) / 100) ** 2 * U.mod * e[2] * Math.min(8, e[3]) * (1 + e[1] / 100) * kill;
}
// how many turns each asked-for job is done: { T: 7, ... }
export const doneOn = log => ({ T: log.filter(l => l.cov.p).length, W: log.filter(l => l.cov.m).length, H: log.filter(l => l.heal).length });

/** K: kits with every unit; units: who may join; quick(u): gear for the search; size: 5 or 6; need: ['T', 'W', 'H']; mine: the party now, or null, with its turns and jobs, so it is compared at its best;
 *  leads(order) -> { lead, by: { unit: % } }; gearFor(order, jobs, lead) -> real gear or null; keep: who has to stay; ok(order): may this party go; arrange(order, lead) -> the same units in the order they will act; pool: { do(msg), end() }; fast: one party to work on, and one that gets real gear; hold(f): f stops it
 *  -> { list: [{ order, jobs, lead, by, gear, plan, tot, log, v, mine }], tried } best first, or null when stopped */
export async function bestTeams({ K, units, quick, size = 5, need = [], mine = null, minePlan = null, mineJobs = null, leads, gearFor, pool, keep = [], ok = () => true, arrange = o => o, race = 0, turns = 8, burst = 3, time = 1, fast = false, step = () => {}, hold = () => {} }) {
  let gone = false, tried = 0; hold(() => { gone = true; pool.end(); });
  const KEEP = fast ? { ...KEEPS, starts: 1, final: 1 } : KEEPS, id = u => sameUnit(K, u), key = o => [...o].sort().join('+'), G = Object.fromEntries(units.map(u => [u, quick(u)])), all = units.filter(u => G[u]);
  const play = async (order, plan, ms, { jobs = {}, gear = G, by = leads(order).by, rough = true } = {}) => {
    tried++; const goal = { burst, jobs, need };
    const r = await pool.do({ K: { units: Object.fromEntries(order.map(u => [u, K.units[u]])), races: K.races, tap: K.tap }, order, gear: Object.fromEntries(order.map(u => [u, gear[u]])), race, lead: by, was: null, o: { goal, turns, ms: ms * time, seed: 7, start: plan, rough, shore: !rough } });
    return { order, plan: r.plan, tot: r.tot, log: r.log, bad: r.bad, v: r.v, jobs };
  };
  // who hardly hits is there to help, so the plan isn't judged on that unit's burst
  const jobsOf = x => { const o = x.log[burst - 1], j = {}; for (const u of x.order) if (!((o.hits[u]?.d || 0) > o.d * .06)) j[u] = 'S'; return Object.keys(j).length === x.order.length ? {} : j; };
  const settle = x => { x.jobs = jobsOf(x); x.v = worth(K, x.order, x.plan, G, race, leads(x.order).by, { burst, jobs: x.jobs, need }).v; return x; };
  try {
    /* ---------- where to start ---------- */
    const seen = new Set(), looks = [], add = o => { const k = key(o); if (o.length === size && new Set(o.map(id)).size === size && keep.every(u => o.includes(u)) && ok(o) && !seen.has(k)) { seen.add(k); looks.push(o); } };
    const own = mine?.filter((u, i, l) => G[u] && l.findIndex(w => id(w) === id(u)) === i); let first = null;
    if (own?.length === size) { add(own); first = key(own); }
    const fill = (o, by) => { for (const u of all.filter(u => !o.includes(u)).map(u => [u, strength(K.units[u], G[u], by[u] || 0)]).sort((a, b) => b[1] - a[1]).map(x => x[0])) { if (o.length >= size) break; if (!o.some(w => id(w) === id(u)) && ok([...o, u])) o.push(u); } return o; };
    if (keep.length) { const by = leads(keep).by; if (keep.length < size) add(fill(keep.slice(), by)); }
    if (own?.length && own.length < size) add(fill(own.slice(), leads(own).by));
    const byLead = all.filter(u => K.units[u].lead.length).map(l => { const by = leads([...all], l).by, o = fill([...keep.filter(u => u !== l), l].slice(0, size), by); return [o, o.reduce((n, u) => n + strength(K.units[u], G[u], by[u] || 0), 0)]; }).sort((a, b) => b[1] - a[1]);
    for (const [o] of byLead) { if (looks.length >= KEEP.looks) break; add(o); }
    if (!looks.length) return { list: [], tried };
    let n = 0; const first1 = await Promise.all(looks.map(async o => { const x = settle(await play(o, null, TIME.look)); if (!gone) step(.12 * ++n / looks.length, `Trying ${looks.length} different parties`); return x; })); if (gone) return null;
    first1.sort((a, b) => b.v - a.v);
    // parties to work on: the best ones that differ by at least two units, and the one on the page
    const starts = []; for (const x of first1) { if (starts.length >= KEEP.starts) break; if (starts.every(y => x.order.filter(u => !y.order.includes(u)).length >= 2)) starts.push(x); }
    const me = fast ? null : first1.find(x => key(x.order) === first); if (me && !starts.includes(me)) starts.push(me);
    const mineAt = me ? await play(me.order, me.plan, TIME.duel).then(settle) : null; if (gone) return null;

    /* ---------- replace the member that matters least, while that helps ---------- */
    const ended = new Map(), LIMIT = fast ? size + 1 : size + 3;
    for (const [s, x0] of starts.entries()) {
      let x = settle(await play(x0.order, x0.plan, TIME.duel)), stuck = new Set(keep), rounds = 0, pool2 = null; if (gone) return null;
      while (stuck.size < size && rounds < LIMIT) {
        const say = f => step(.12 + .6 * (s + Math.min(1, (rounds + f) / LIMIT)) / starts.length, `Party ${s + 1} of ${starts.length}: looking for better members`); rounds++; say(0);
        // what is left without each of them
        const by = leads(x.order).by, out = x.order.filter(u => !stuck.has(u)).map(u => { const o = x.order.filter(w => w !== u), p = Object.fromEntries(Object.entries(x.plan).map(([t, a]) => [t, Object.fromEntries(o.map(w => [w, Array.isArray(a[w]) ? a[w].filter(m => !m.endsWith(`>${u}`)) : a[w]]))])); return [u, worth(K, o, p, G, race, leads(o).by, { burst, jobs: x.jobs, need }).v]; }).sort((a, b) => b[1] - a[1])[0][0];
        const rest = x.order.filter(u => u !== out), cands = (pool2 || all).filter(u => u !== out && !rest.some(w => id(w) === id(u)) && ok([...rest, u])), jobs = Object.fromEntries(rest.filter(u => x.jobs[u]).map(u => [u, x.jobs[u]]));
        const swap = u => x.order.map(w => (w === out ? u : w)), start = Object.fromEntries(Object.entries(x.plan).map(([t, a]) => [t, Object.fromEntries(rest.map(w => [w, Array.isArray(a[w]) ? a[w].filter(m => !m.endsWith(`>${out}`)) : a[w]]))]));
        let k = 0; const scan = await Promise.all(cands.map(async u => { const r = await play(swap(u), start, TIME.scan, { jobs: { ...jobs, [u]: 'S' } }); if (!gone) say(.6 * ++k / cands.length); return r; })); if (gone) return null;
        scan.sort((a, b) => b.v - a.v); pool2 ??= scan.slice(0, KEEP.again).map(r => r.order.find(u => !rest.includes(u)));
        const near = await Promise.all(scan.slice(0, KEEP.close).map(r => play(r.order, r.plan, TIME.close, { jobs: r.jobs }))); if (gone) return null; say(.8);
        near.forEach(settle); near.sort((a, b) => b.v - a.v);
        // the last two against the one that is there, all with the same time
        const duel = (await Promise.all([x, ...near.slice(0, 2)].map(r => play(r.order, r.plan, TIME.duel, { jobs: r.jobs })))).map(settle); if (gone) return null;
        const [now, ...others] = duel, win = others.sort((a, b) => b.v - a.v)[0];
        if (win && win.v > now.v * 1.01) { x = win; stuck = new Set(keep); } else { x = now.v > x.v ? now : x; stuck.add(out); }
        const same = ended.get(key(x.order)); if (same && same.v >= x.v) break; // another start came by here already
      }
      const k = key(x.order); if (!ended.has(k) || ended.get(k).v < x.v) ended.set(k, x);
    }

    /* ---------- real gear, and a long search, for the last few ---------- */
    const last = [...ended.values()].sort((a, b) => b.v - a.v).slice(0, KEEP.final); if (mineAt && !last.some(x => key(x.order) === first)) last.push(mineAt);
    for (const x of last) if (key(x.order) === first && minePlan) { x.order = own.slice(); x.plan = minePlan; x.jobs = { ...mineJobs }; }
    const done = [];
    for (const [i, x] of last.entries()) {
      step(.72 + .18 * i / last.length, `Choosing real gear for party ${i + 1} of ${last.length}`);
      if (key(x.order) !== first) x.order = arrange(x.order, leads(x.order).lead);
      const l = leads(x.order), gear = await gearFor(x.order, x.jobs, l.lead); if (gone) return null;
      if (gear) done.push({ ...x, lead: l.lead, by: l.by, gear });
    }
    let m = 0; const list = await Promise.all(done.map(async x => { const r = await play(x.order, x.plan, TIME.last, { jobs: x.jobs, gear: x.gear, by: x.by, rough: false }); if (!gone) step(.9 + .1 * ++m / done.length, 'Working out the turns for the last few'); return { ...x, ...r, mine: key(x.order) === first }; })); if (gone) return null;
    // by the burst, the number the page shows; with jobs asked for, by the burst and how often those are done
    const rank = need.length ? x => x.v : x => x.tot[burst - 1];
    return { list: list.filter(x => !x.bad.length).sort((a, b) => rank(b) - rank(a)), tried };
  } catch (e) { if (gone) return null; throw e; } finally { pool.end(); }
}
/** the leader that adds the most to a party. boost(leader, order) -> { unit: % }; only: a leader to use whatever the rest */
export const leadsBy = (K, boost) => (order, only = null) => { let best = null; for (const l of only ? [only] : order) { if (!only && !K.units[l].lead.length) continue; const by = boost(l, order), n = Object.values(by).reduce((a, b) => a + b, 0); if (!best || n > best.n) best = { lead: l, by, n }; } return best || { lead: order[0], by: {}, n: 0 }; };
