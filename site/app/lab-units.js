// lab-units.js (Team Lab): the Turn planner's other units. Moves come from data/lab/units/<id>.json (tools/lab-export/units.py), gear is
// picked for the party when it is asked for, with the companion's own picker.
import { load } from './core.js';
import { unitCats } from './stats.js';
import { leadOf } from './lab-sim.js';
import { leadsBy } from './lab-team.js';

export const JOB = { '': 'Attacks', S: 'Supports', T: 'Tanks physical', W: 'Tanks magic', H: 'Heals' };
const RN = ['Beasts', 'Avians', 'Aquatics', 'Demons', 'Humans', 'Machinas', 'Dragons', 'Fairies', 'Insects', 'Stones', 'Plants', 'Reapers'];
const TY = ['short sword', 'sword', 'great sword', 'katana', 'staff', 'rod', 'bow', 'axe', 'hammer', 'spear', 'instrument', 'whip', 'throwing weapon', 'gun', 'mace', 'fist weapon'];
const MODE = { sig: 'all', free: 'free', best: 'cow' }, list = s => (s || '').split(',').filter(Boolean);
export const unitIndex = () => load('data/lab/units-index.json').catch(() => null);
export const unitMoves = uid => load(`data/lab/units/${uid}.json`).catch(() => null);

// a unit as the gear picker wants it
async function memberOf(id) {
  const [ui, tu] = await Promise.all([load('data/units.json'), load('data/team-units.json')]), at = k => ui.fields.indexOf(k), r = ui.rows[id], p = tu.rows[id]?.at(-1); if (!r || !p) return null;
  const lv = {}; tu.families.forEach((f, i) => { lv[f] = +p[1][i] || 0; });
  return { id, name: r[at('name')], tier: p[0].split(' ').at(-1), u: { role: r[at('role')], maxRarity: r[at('maxRarity')] }, p: { lv, powP: p[2], powM: p[3], els: list(p[4]), elsP: list(p[11]), elsM: list(p[12]), own: list(p[8]), imp: Object.fromEntries(list(p[5]).map(x => { const [k, v] = x.split(':'); return [k, +v]; })) } };
}
// what the party can put up when this unit bursts: the strongest of each buff and debuff in its moves
export function goalOf(K, order, u, lead) {
  const g = { atk: 0, lb: 0, imp: {}, kill: {} }, mag = K.units[u].mag, up = (o, k, v) => { if (v > (o[k] || 0)) o[k] = v; };
  for (const w of order) {
    const see = fx => { for (const [k, tg, , v, x] of fx) { if (k === 'later') { see(x); continue; } if (k === '163' && tg === '1') { for (const t of v[0].split('&')) if (TY[t - 1]) up(g.imp, TY[t - 1], +v[1]); continue; } if (tg !== '2' && !(tg === '3' && w === u)) continue;
      if (k === '3') up(g, 'atk', +v[mag ? 2 : 0]); else if (k === '120') up(g, 'lb', +v[0]); else if (k === (mag ? '93' : '92')) for (const q of v.slice(0, 8)) if (q.includes('&')) { const [r, n] = q.split('&'); for (const i of r === '0' ? RN.keys() : [r - 1]) up(g.kill, RN[i], +n); } } };
    const U = K.units[w]; see(U.pre); see(U.lb); for (const m of Object.values(U.moves)) { see(m.fx); for (const a of Object.values(m.after || {})) see(a); }
  }
  // killers rarely are all up at once: count half when the race isn't known
  return { at: [3.9, 4.8, 5.7, 6.5, 7.3], stat: 1007 * (lead + g.atk) / 100, statPct: lead + g.atk, lb: g.lb, kill: g.kill, imp: g.imp };
}
// gear for members one at a time, so each has its own goal: attackers first, the hardest hitter in front. taken: what others wear.
// Both the Deep search and "Equip this party" choose gear here, so the same party gets the same gear. -> Map member -> what pickGear gave
async function oneByOne(K, order, mem, { mode, leads, jobs = {}, taken, hpMin = 0, ev, copyOf, cap = null, rule = null, ctx = null, step = null, stopped = () => false }) {
  const { pickGear } = await import('./gearview.js'), out = new Map(), party = order.map(u => String(K.units[u].uid));
  mem.sort((a, b) => !!jobs[a.unit] - !!jobs[b.unit] || (K.units[b.unit].mod || 0) - (K.units[a.unit].mod || 0));
  for (const [i, x] of mem.entries()) {
    if (stopped()) return null; step?.(i, mem.length, x);
    const u = x.unit, hits = !jobs[u] && K.units[u].mod, got = await pickGear([x], { mode, cap, rule, party, ctx: ctx || { weak: new Set(), resist: new Set(), races: [], bonus: new Map() }, taken, hpMin, friend: null, goal: hits ? { [x.id]: goalOf(K, order, u, leads[u] || 0) } : null, ev, copyOf });
    const g = got.get(x); if (!g) continue;
    for (const p of g.sel) if (p) taken.set(p.k + p.id, (taken.get(p.k + p.id) || 0) + 1);
    out.set(x, g);
  }
  return out;
}
const wornBy = (taken, b) => { const add = (k, id) => { if (id) taken.set(k + id, (taken.get(k + id) || 0) + 1); }; if (!b) return; for (const i of Object.values(b.eq || {})) add('e', i); for (const i of b.mat || []) add('m', i); add('v', b.vc); add('s', b.es?.id); };
/** picks gear for `who` (keys of K.units), given what the others wear. hpMin: the least HP each should have. -> { key: gear as the simulator reads it } */
export async function pickFor(K, order, who, { set, race, ev = null, leads, jobs = {}, worn = {}, hpMin = 0, step = null, stopped = () => false }) {
  const { gearOf } = await import('./lab-gearof.js'), taken = new Map(), out = {}; for (const g of Object.values(worn)) wornBy(taken, g?.b);
  const mem = (await Promise.all(who.map(async u => { const m = await memberOf(K.units[u].uid); return m && Object.assign(m, { unit: u, job: jobs[u] || (K.units[u].mag ? 'M' : 'P') }); }))).filter(Boolean);
  const got = await oneByOne(K, order, mem, { mode: MODE[set], leads, jobs, taken, hpMin, ev: { res: ev?.res || {}, els: ev?.els || [], races: race ? [RN[race - 1]] : ev?.races || [] }, copyOf: () => ({ f: 'NV+', lv: 130, ex: 3, full: 1 }), step, stopped }); if (!got) return null;
  for (const [m, g] of got) { const { n, ...b } = g.build; out[m.unit] = await gearOf({ id: m.id, builds: [b], b: 0 }, !!K.units[m.unit].mag); out[m.unit].job = m.job; }
  return out;
}
/** a Team Builder party as the simulator knows it. lead: the chosen leader, or null for the best one -> { K, of: Map member -> key, order: [keys], by: { key: leader boost % }, leader: key } */
export async function kitsOf(list, lead = null) {
  const [K0, cats] = await Promise.all([load('data/lab/kits.json'), unitCats()]), byUid = Object.fromEntries(Object.entries(K0.units).map(([k, U]) => [String(U.uid), k])), K = { ...K0, units: {} }, of = new Map(), IX = await unitIndex() || {};
  for (const m of list) { const k = byUid[m.id], U = k ? K0.units[k] : /^NV/.test(m.tier) && IX[m.id] ? await unitMoves(m.id) : null; if (!U) continue; let key = k || m.id; while (K.units[key]) key += '#2'; K.units[key] = U; of.set(m, key); }
  const order = [...of.values()], plain = s => s.toLowerCase().replace(/^the /, ''), catOf = {}, KL = { units: {} };
  for (const u of order) { const U = K.units[u]; catOf[u] = [...(cats(U.uid) || [])].map(plain); KL.units[u] = { lead: U.lead.map(([n, w]) => [n, plain(w)]) }; }
  const boost = (l, o) => leadOf(KL, l, o, catOf), best = !order.length ? { lead: null, by: {} } : of.has(lead) ? { lead: of.get(lead), by: boost(of.get(lead), order) } : leadsBy(K, boost)(order);
  return { K, of, order, by: best.by, leader: best.lead };
}
/** "Equip this party" in the Team Builder. list: its members, all of them (their moves decide what the others need); keep(m): this one's gear stays;
 *  lead: the leader, or null for the best one; opt: as pickGear's, with hpMin. Units the Turn planner doesn't know are geared for their job, after the others. -> Map member -> { build, job } or null when stopped */
export async function gearParty(list, { lead = null, keep = () => false, jobOf, onStep = null, stopped = () => false, ...opt }) {
  const { K, of, order, by: leads } = await kitsOf(list, lead), jobs = {}, taken = new Map(), out = new Map();
  const mem = [], rest = [];
  for (const m of list) {
    if (keep(m)) { wornBy(taken, m.builds?.[m.b || 0]); continue; }
    const u = of.get(m), side = u && K.units[u].mag ? 'M' : 'P', set = m.job || m.builds?.[m.b || 0]?.job; let job = set || jobOf(m); if (!set && u && 'PM'.includes(job)) job = side;
    if (!u) { rest.push(m); continue; } if (job !== side) jobs[u] = job;
    mem.push(Object.assign(Object.create(m), { unit: u, job, of: m }));
  }
  const all = mem.length + rest.length, a = await oneByOne(K, order, mem, { ...opt, leads, jobs, taken, step: (i, n, x) => onStep?.(i, all, x), stopped }); if (!a) return null;
  for (const [x, g] of a) out.set(x.of, g);
  if (rest.length) { const { pickGear } = await import('./gearview.js'); for (const [m, g] of await pickGear(rest, { ...opt, lead: lead?.id, taken, party: list.map(m => m.id), onStep: (i, n, m) => onStep?.(mem.length + i, all, m) })) out.set(m, g); if (stopped()) return null; }
  return out;
}
