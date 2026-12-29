// lab-score.js (Team Lab): one party's results in a few numbers, for the Team Builder's results card and its comparison. It plays the party with the
// gear it wears, on the turns the planner keeps for it (or on turns searched now), and says what is strong, thin or missing. Nothing here draws.
import { load, store, ownScript } from './core.js';
import { simulate, worth, shielded, hittersOf } from './lab-sim.js';
import { kitsOf } from './lab-units.js';
import { planKey } from './lab-deep.js';
import { report } from './lab-why.js';

const TURNS = 8, BURST = 3; // the planner's usual fight
// one search of 8 seconds gave the same party anything from 591 to 902 Qa. Four side by side, then four more from the best two, stay within about 10%
const LOOK = 8000, POLISH = 6000;
export const FRAGILE = 20000; // the HP that counts as low when no minimum is set
const base = m => m.split('>')[0], plans = () => store.get('lab.plans2', {}) || {};
const keepPlan = (k, p) => { const all = plans(); delete all[k]; all[k] = p; const l = Object.keys(all); while (l.length > 40) delete all[l.shift()]; store.set('lab.plans2', all); };
const usable = (K, order, p) => !!p && Object.keys(p).length === TURNS && Object.values(p).every(x => order.every(u => x[u] === 'LB' || x[u] === 'ATK' || (Array.isArray(x[u]) && x[u].every(m => K.units[u].moves[base(m)]))));

// the plans that had that full search, so two parties are only compared after the same effort. A plan changed since then isn't one of them
const mark = p => { let n = 7; for (const c of JSON.stringify(p)) n = Math.imul(n, 31) + c.charCodeAt(0) | 0; return n; };
const isSure = (k, p) => (store.get('lab.sure', {}) || {})[k] === mark(p);
// what a party's turns were asked to look after (lab-fix.js), so a later search doesn't give it up again
const wantsOf = k => (store.get('lab.wants', {}) || {})[k] || [];
const wantIt = (k, l) => { const all = store.get('lab.wants', {}) || {}; delete all[k]; if (l.length) all[k] = l; const n = Object.keys(all); while (n.length > 40) delete all[n.shift()]; store.set('lab.wants', all); };
const makeSure = (k, p) => { const all = store.get('lab.sure', {}) || {}; delete all[k]; all[k] = mark(p); const l = Object.keys(all); while (l.length > 40) delete all[l.shift()]; store.set('lab.sure', all); };

// one search, away from the page
function look(msg, hold) {
  return new Promise((ok, no) => { const w = new Worker(ownScript('app/lab-worker.js'), { type: 'module' }), end = f => x => { w.terminate(); f(x); };
    hold(() => end(ok)(null)); w.onerror = () => end(no)(new Error('The search could not run in this browser.')); w.onmessage = ({ data }) => { if (data.p != null) return; if (data.error) end(no)(new Error(data.error)); else end(ok)(data.done); }; w.postMessage(msg); });
}

/** list: Team Builder members in the order they act; lead: the chosen leader, or null for the one that helps most; boss: from lab-boss.js, or null with race 0-12.
 *  find: false (only turns that are known), true (search when there are none), 'more' (search on from the known ones)
 *  need: what the turns must look after (see worth in lab-sim.js), or null for what they were found with; start: turns to begin from; keep: false leaves the kept turns alone until keep() of the results
 *  -> { problem: words } | { ask: true } when turns have to be searched first | the results | null when stopped */
export async function scoreParty(list, { lead = null, boss = null, race = 0, raceAsked = null, find = false, need = null, start = null, keep = true, hold = () => {}, search = look }) {
  if (!list.length) return { problem: 'Add units to see how the party does.' };
  const { K, of, order, by: B0, leader } = await kitsOf(list, lead), out = list.filter(m => !of.has(m)), names = l => l.map(m => m.name).join(', ');
  if (out.length) return { problem: `${names(out)} can't be played here: only Neo Vision+ units have their moves on record.` };
  const { gearOf } = await import('./lab-gearof.js'), gear = {}, jobs = {}, bare = [];
  for (const m of list) { const u = of.get(m), g = await gearOf(m, !!K.units[u].mag); if (!g) { bare.push(m); continue; } gear[u] = g; const j = m.builds[m.b || 0].job; if (j && !'PM'.includes(j)) jobs[u] = j; }
  if (bare.length) return { problem: `${names(bare)} ${bare.length > 1 ? 'have' : 'has'} no gear on. Press "Equip this party" first.` };
  const at = { order, race: boss ? boss.race : race, ev: boss?.key || null, d: boss?.d ?? 0, gear: 'team', turns: TURNS, burst: BURST, jobs }, key = planKey(at), foe = boss?.sim || race, goal = { burst: BURST, jobs, need: [...new Set([...(need || []), ...wantsOf(key)])] }, run = p => simulate(K, order, p, gear, foe, B0);
  let plan = plans()[key]; if (!usable(K, order, plan)) plan = null; if (!usable(K, order, start)) start = null;
  let r = plan && run(plan);
  if (!r || r.bad.length || !isSure(key, plan) || find === 'more') {
    if (!find) return { ask: true };
    const stops = [], more = find === 'more'; hold(() => { for (const f of stops) f(); });
    const go = (start, ms, seed) => search({ K: { units: Object.fromEntries(order.map(u => [u, K.units[u]])), races: K.races, tap: K.tap }, order, gear, race: foe, lead: B0, was: null, o: { goal, turns: TURNS, ms, shore: true, seed, start } }, f => stops.push(f));
    const v = p => worth(K, order, p, gear, foe, B0, goal).v, from = start || (need ? plan : null), all = [plan, start].filter(Boolean).map(p => ({ plan: p, v: v(p) })), add = l => { if (l.some(x => !x)) return false; for (const x of l) all.push({ plan: x.plan, v: v(x.plan) }); all.sort((x, y) => y.v - x.v); return true; };
    const at0 = more ? Math.floor(Math.random() * 1e9) : 1, n = Math.max(2, Math.min(4, (globalThis.navigator?.hardwareConcurrency || 4) - 2)), four = f => Promise.all(Array.from({ length: n }, (_, i) => f(i)));
    if (!add(await four(i => go(i % 2 ? from : null, LOOK, at0 + i)))) return null;
    const best = all.slice(0, 2); if (!add(await four(i => go(best[i % 2].plan, POLISH, at0 + n + i)))) return null;
    plan = all[0].plan; r = run(plan); if (keep) { keepPlan(key, plan); makeSure(key, plan); }
  }
  const b = r.log[BURST - 1], A = hittersOf(order, goal, K), again = r.log.find(l => l.t > BURST && A.every(u => l.hits[u])), nameOf = u => list[order.indexOf(u)].name, R = report(K, order, plan, gear, foe, B0, goal, boss);
  const who = list.map((m, i) => { const u = order[i], g = gear[u]; return { id: m.id, name: m.name, icon: m.u?.icon, friend: !!m.friend, lead: u === leader, job: jobs[u] || '', hp: g.st[0], stat: Math.round(g.e[0]), mag: !!K.units[u].mag, share: b.d ? (b.hits[u]?.d || 0) / b.d : 0, b: g.b }; });
  const put = () => { const was = [plans()[key], (store.get('lab.sure', {}) || {})[key], wantsOf(key)]; keepPlan(key, plan); makeSure(key, plan); wantIt(key, goal.need); return () => { if (was[0]) { keepPlan(key, was[0]); if (was[1] === mark(was[0])) makeSure(key, was[0]); } wantIt(key, was[2]); }; };
  // what the burst turn lacks, and for whom
  const gaps = [], miss = (text, f) => { const l = Object.entries(b.hits).filter(([, x]) => f(x)).map(([u]) => nameOf(u)); if (l.length) gaps.push([text, l.length === Object.keys(b.hits).length && l.length > 1 ? 'everyone' : l.join(', ')]); };
  miss('No ATK or MAG buff', x => !x.buff); miss('No LB damage buff', x => !x.lb); miss('No leader boost', x => !x.lead); miss('No element, so imperils don\'t help', x => !x.els.length); miss('Weak or no imperil', x => x.els.length && x.res < 100); miss('No weapon debuff', x => !x.imp); miss('Chain ends before its cap', x => x.chain < x.cap * .9);
  return { who, leader: nameOf(leader), burst: b.d, all: r.tot.reduce((n, d) => n + d, 0), again: again ? { t: again.t, d: again.d } : null, turns: TURNS, at: BURST, low: [...who].sort((x, y) => x.hp - y.hp)[0], cut: Math.min(...r.log.map(shielded)), report: R, raw: { K, order, plan, gear, foe, by: B0, goal }, keep: put, weak: R.filter(x => !x.ok), part: R.filter(x => x.ok === 1), gaps,
    // the damage formula divides by the boss's DEF or SPR, which isn't in the data: the most it can have for the burst to take all its HP
    wall: boss?.hp && b.d ? { hp: boss.hp, def: r.tot.slice(0, BURST).reduce((n, d) => n + d, 0) / boss.hp } : null,
    // the Turn planner opens on the same leader, jobs and turns
    carry() { keepPlan(key, plan); store.set('lab.last', { ...at, ...(boss ? { race: raceAsked } : {}), lead: leader }); } };
}

/** one line and a grade: 2 good, 1 something to watch, 0 weak */
export function verdict(s, hpMin = 0) {
  const line = hpMin || FRAGILE, frail = s.who.filter(m => m.hp < line), and = l => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]), lower = l => and(l.map(x => x.name.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()))), n = x => Math.round(x).toLocaleString('en-US');
  const thin = frail.length ? `${and(frail.map(m => `${m.name} (${n(m.hp)} HP)`))} ${frail.length > 1 ? 'are' : 'is'} fragile` : '';
  if (s.weak.length) return { ok: 0, frail: frail.length, text: `Weak spot${s.weak.length > 1 ? 's' : ''}: ${lower(s.weak)}${thin ? `. Also, ${thin}` : ''}` };
  if (thin || s.part.length) return { ok: 1, frail: frail.length, text: `No weak spots, but ${[thin, s.part.length ? `${lower(s.part)} could be better` : ''].filter(Boolean).join('; ')}` };
  return { ok: 2, frail: 0, text: 'No weak spots in anything checked here' };
}
export const TIE = .1; // a closer burst than this can come from the search for turns alone
/** which of two parties, in words. a, b: { name, s: results } -> { win: 0 | 1 | null, text } */
export function weigh(a, b, hpMin = 0) {
  const va = verdict(a.s, hpMin), vb = verdict(b.s, hpMin), d = a.s.burst || b.s.burst ? a.s.burst / Math.max(1, b.s.burst) - 1 : 0, sign = x => (x > 0 ? 1 : x < 0 ? -1 : 0);
  const pts = [Math.abs(a.s.burst - b.s.burst) <= TIE * Math.max(a.s.burst, b.s.burst) ? 0 : sign(d), sign(b.s.weak.length - a.s.weak.length), sign(vb.frail - va.frail)];
  const lead = pts[0] > 0 ? a : b, other = lead === a ? b : a, more = Math.round((lead.s.burst / Math.max(1, other.s.burst) - 1) * 100), hit = pts[0] ? `${lead.name} bursts ${more}% harder` : `The bursts are about the same${more ? ` (${more}% apart)` : ''}`;
  const say = [hit, pts[1] ? `${(pts[1] > 0 ? a : b).name} has fewer weak spots` : a.s.weak.length ? 'both have as many weak spots' : 'neither has a weak spot', pts[2] ? `${(pts[2] > 0 ? a : b).name} has fewer fragile units` : null].filter(Boolean).join('; ');
  const up = pts.some(x => x > 0), down = pts.some(x => x < 0), win = up && !down ? 0 : down && !up ? 1 : null;
  const text = win != null ? `${[a, b][win].name} is the better party. ${say}.` : up ? `It's a trade-off. ${say}.` : `Too close to call. ${say}.`;
  return { win, text: text.replace(/(; )This party/g, '$1this party') };
}
const SLOT = { 1: 'Right hand', 2: 'Left hand', 3: 'Head', 4: 'Body' };
/** units only one party has, and what the shared ones wear differently -> { a: [names], b: [names], gear: [{ name, a: [pieces], b: [pieces] }] } */
export async function differ(a, b) {
  const [items, vcs, es] = await Promise.all(['items', 'visioncards', 'espers'].map(f => load(`data/${f}.json`))), left = b.who.slice(), only = [], gear = [];
  const worn = x => [...Object.entries(x.eq || {}).map(([s, id]) => [items.rows[`e${id}`]?.[0] || `No. ${id}`, SLOT[s] || 'Accessory']), ...(x.mat || []).filter(Boolean).map(id => [items.rows[`m${id}`]?.[0] || `No. ${id}`, 'Materia']), ...(x.es?.id ? [[es.rows[x.es.id]?.[0] || 'Esper', 'Esper']] : []), ...(x.vc ? [[vcs.rows[x.vc]?.[0] || 'Vision card', 'Vision card']] : [])];
  const less = (l, m) => { const r = m.map(x => x[0]); return l.filter(x => { const i = r.indexOf(x[0]); if (i < 0) return true; r.splice(i, 1); return false; }).map(([n, s]) => `${n} (${s.toLowerCase()})`); };
  for (const m of a.who) { const i = left.findIndex(x => x.id === m.id); if (i < 0) { only.push(m.name); continue; } const o = left.splice(i, 1)[0], p = worn(m.b), q = worn(o.b), x = less(p, q), y = less(q, p); if (x.length || y.length) gear.push({ name: m.name, a: x, b: y, hp: [m.hp, o.hp] }); }
  return { a: only, b: left.map(m => m.name), gear };
}
