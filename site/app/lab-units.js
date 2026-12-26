// lab-units.js (Team Lab): the Turn planner's other units. Moves come from data/lab/units/<id>.json (tools/lab-export/units.py), gear is
// picked for the party when it is asked for, with the companion's own picker.
import { load } from './core.js';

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
  return { at: [3.9, 4.8, 5.7, 6.5, 7.3], stat: 1007 * (lead + g.atk) / 100, lb: g.lb, kill: g.kill, imp: g.imp };
}
/** picks gear for `who` (keys of K.units), given what the others wear. -> { key: gear as the simulator reads it } */
export async function pickFor(K, order, who, { set, race, ev = null, leads, jobs = {}, worn = {}, step = null, stopped = () => false }) {
  const { pickGear } = await import('./gearview.js'), { gearOf } = await import('./lab-gearof.js'), taken = new Map(), add = (k, id) => { if (id) taken.set(k + id, (taken.get(k + id) || 0) + 1); };
  for (const g of Object.values(worn)) { const b = g?.b; if (!b) continue; for (const i of Object.values(b.eq || {})) add('e', i); for (const i of b.mat || []) add('m', i); add('v', b.vc); add('s', b.es?.id); }
  const out = {}, mem = (await Promise.all(who.map(async u => { const m = await memberOf(K.units[u].uid); return m && Object.assign(m, { unit: u, job: jobs[u] || (K.units[u].mag ? 'M' : 'P') }); }))).filter(Boolean);
  // attackers choose first; one at a time, so each has its own goal
  mem.sort((a, b) => !!jobs[a.unit] - !!jobs[b.unit] || K.units[b.unit].mod - K.units[a.unit].mod);
  for (const [i, m] of mem.entries()) {
    if (stopped()) return null; step?.(i, mem.length, m);
    const u = m.unit, hits = !jobs[u] && K.units[u].mod, got = await pickGear([m], { mode: MODE[set], ctx: { weak: new Set(), resist: new Set(), races: [], bonus: new Map() }, taken, friend: null, goal: hits ? { [m.id]: goalOf(K, order, u, leads[u] || 0) } : null, ev: { res: ev?.res || {}, els: ev?.els || [], races: race ? [RN[race - 1]] : ev?.races || [] }, copyOf: () => ({ f: 'NV+', lv: 130, ex: 3, full: 1 }) });
    const g = got.get(m); if (!g) continue;
    for (const x of g.sel) if (x) add(x.k, x.id);
    const { n, ...b } = g.build; out[u] = await gearOf({ id: m.id, builds: [b], b: 0 }, !!K.units[u].mag); out[u].job = m.job;
  }
  return out;
}
