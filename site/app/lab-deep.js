// lab-deep.js (Team Lab): the Team Builder's deep search: whole parties played turn by turn (lab-team.js), with real gear for the last few.
// The page gives it the units that may join and gets back parties ready to be put in the slots. Nothing here draws.
import { load, store, ownScript } from './core.js';
import { isOffline } from './offline.js';
import { unitCats } from './stats.js';
import { leadOf } from './lab-sim.js';
import { unitIndex, unitMoves, pickFor } from './lab-units.js';
import { bestTeams, leadsBy, sameUnit, doneOn } from './lab-team.js';
import { report } from './lab-why.js';

// a few searches at a time, each away from the page
function crew(n = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2))) {
  const free = Array.from({ length: n }, () => new Worker(ownScript('app/lab-worker.js'), { type: 'module' })), queue = [], all = [...free]; let over = false;
  const next = () => { while (!over && free.length && queue.length) { const w = free.pop(), { msg, ok, no } = queue.shift(); w.onerror = () => no(new Error('The search could not run in this browser.')); w.onmessage = ({ data }) => { if (data.p != null) return; free.push(w); if (data.error) no(new Error(data.error)); else ok(data.done); next(); }; w.postMessage(msg); } };
  return { do: msg => new Promise((ok, no) => { queue.push({ msg, ok, no }); next(); }), end() { over = true; for (const w of all) w.terminate(); } };
}
// where the planner keeps a party's turns
export const planKey = ({ order, race, ev = null, d = 0, gear, turns, burst, jobs = {} }) => `${[...order].sort().join('+')}|${ev ? `${ev}.${d ?? 0}.` : ''}${race}|${gear}|${turns}|b${burst}|${order.filter(u => jobs[u]).sort().map(u => (jobs[u] === 'S' ? u : `${u}:${jobs[u]}`)).join('+')}`;
export const scoped = k => `${isOffline() ? 'offline.' : ''}${k}`;

/** may(uid): from the reader's units; guest: one member (the friend) may come from anywhere; size: 5 or 6; keep, mine: uids; set: 'sig' | 'free' | 'best'; boss: from lab-boss.js, or null with race 0-12
 *  -> { list: [{ order, uids, builds, jobs, lead (its place), tot, done, weak, part, mine, save() }], tried } or null when stopped */
export async function deepTeams({ may, guest, size, keep = [], mine = [], need, set, boss = null, race = 0, raceAsked = null, burst = 3, turns = 8, step, hold }) {
  let gone = false; hold(() => { gone = true; });
  step(0, 'Getting every unit\'s moves');
  const [K0, P, IX, fit, cats] = await Promise.all([load('data/lab/kits.json'), load('data/lab/presets.json'), unitIndex(), load('data/lab/units-gear.json').catch(() => ({})), unitCats()]), K = { ...K0, units: { ...K0.units } };
  await Promise.all(Object.keys(IX).filter(i => !IX[i].k).map(async i => { const U = await unitMoves(i); if (U) { U.name = IX[i].n; K.units[i] = U; } })); if (gone) return null;
  const byUid = Object.fromEntries(Object.entries(K.units).map(([k, U]) => [String(U.uid), k])), plain = s => s.toLowerCase().replace(/^the /, ''), catOf = {}, KL = { units: {} };
  for (const [u, U] of Object.entries(K.units)) { catOf[u] = [...(cats(U.uid) || [])].map(plain); KL.units[u] = { lead: U.lead.map(([n, w]) => [n, plain(w)]) }; }
  const stay = keep.map(i => byUid[i]).filter(Boolean), away = keep.filter(i => !byUid[i]), mineAll = [...new Set(mine.map(i => byUid[i]).filter(Boolean))], out = u => !stay.includes(u) && !may(String(K.units[u].uid));
  if (away.length) return { list: [], tried: 0, away };
  const units = Object.keys(K.units).filter(u => !out(u) || guest), rk = (boss ? boss.race : race) || 0, raceKey = rk ? K.races[rk - 1] : 'any', best = leadsBy(K, (l, o) => leadOf(KL, l, o, catOf)), sim = boss?.sim || race;
  const gearFor = async (order, jobs, lead) => {
    const got = {}; for (const u of order) if (P.gear[set][raceKey][u] && !jobs[u]) got[u] = P.gear[set][raceKey][u];
    const rest = order.filter(u => !got[u]); if (!rest.length) return got;
    const x = await pickFor(K, order, rest, { set, race: rk, ev: boss?.fight, leads: leadOf(KL, lead, order, catOf), jobs, worn: got, stopped: () => gone }); return x && rest.every(u => x[u]) ? { ...got, ...x } : null;
  };
  const r = await bestTeams({ K, units, quick: u => P.gear.sig.any[u] || fit[u], size, need, mine: mineAll.length ? mineAll : null, keep: stay, leads: best, gearFor, pool: crew(), race: sim, turns, burst, step, hold: f => hold(() => { gone = true; f(); }),
    ok: o => !guest || o.filter(out).length <= 1,
    // the last place is the friend's: the one who isn't yours, else the last who is neither the leader nor asked to stay
    arrange: (o, lead) => { if (size < 6) return o; const f = o.find(out) || [...o].reverse().find(u => u !== lead && !stay.includes(u)) || o.at(-1); return [...o.filter(u => u !== f), f]; } });
  if (!r || gone) return null;
  const goal = x => ({ burst, jobs: x.jobs });
  return { tried: r.tried, list: r.list.map(x => { const R = report(K, x.order, x.plan, x.gear, sim, x.by, goal(x), boss), at = { race: rk, ev: boss?.key || null, d: boss?.d ?? 0, gear: 'team', turns, burst, jobs: x.jobs };
    return { order: x.order, uids: x.order.map(u => String(K.units[u].uid)), names: x.order.map(u => K.units[u].name), builds: x.order.map(u => { const b = x.gear[u].b; return { n: 'Deep pick', job: x.jobs[u] || (K.units[u].mag ? 'M' : 'P'), eq: { ...b.eq }, mat: (b.mat || []).slice(), ...(b.vc ? { vc: b.vc } : {}), ...(b.es ? { es: JSON.parse(JSON.stringify(b.es)) } : {}) }; }),
      jobs: x.jobs, lead: x.order.indexOf(x.lead), share: x.order.map(u => (x.log[burst - 1].hits[u]?.d || 0) / (x.tot[burst - 1] || 1)), tot: x.tot, done: doneOn(x.log), weak: R.filter(q => !q.ok).map(q => q.name.toLowerCase()), part: R.filter(q => q.ok === 1).map(q => q.name.toLowerCase()), mine: x.mine,
      // the turns wait in the planner for this party
      save() { const all = store.get('lab.plans2', {}) || {}; all[planKey({ order: x.order, ...at })] = x.plan; const k = Object.keys(all); while (k.length > 40) delete all[k.shift()]; store.set('lab.plans2', all); store.set('lab.last', { ...at, ...(boss ? { race: raceAsked } : {}), order: x.order, lead: x.lead }); } }; }) };
}
export { sameUnit };
