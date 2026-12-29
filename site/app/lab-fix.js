// lab-fix.js (Team Lab): what would make a party safer, tried out before it is suggested: other turns, sturdier gear, another leader, one other
// unit. Every fix is played with real gear and the same search for turns as the results card, so its price is known. Nothing here draws.
import { load } from './core.js';
import { worth } from './lab-sim.js';
import { kitsOf, unitIndex, unitMoves } from './lab-units.js';
import { crew } from './lab-deep.js';
import { strength, sameUnit } from './lab-team.js';
import { scoreParty, verdict, FRAGILE } from './lab-score.js';

const NEED = { p: 'p', m: 'm', heal: 'h', rev: 'r', weak: 'b', again: 'a' }; // report line -> what the search is asked for (lab-sim.js)
const SCAN = 40, OUTS = 2, NEAR = 6, LAST = 2, TIME = { scan: 120, near: 800 };
const names = l => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
// can these effects help with that need?
const gives = (n, fx) => fx.some(([k, tg, , v, x]) => (k === 'later' ? gives(n, x) : k === '96' ? (n === 'p' && v[8] !== '2') || (n === 'm' && v[8] !== '1') : n === 'b' ? k === '24' && tg === '1' && +v[0] && +v[2] : tg === '2' && ({ p: ['18', '101'], m: ['19', '101'], h: ['2', '16', '8'], r: ['27'], a: ['125'] })[n]?.includes(k)));
const helps = (U, need) => { const all = [U.pre, U.lb, ...Object.values(U.moves).flatMap(m => [m.fx, ...Object.values(m.after || {})])]; return need.filter(n => all.some(fx => gives(n, fx))).length; };
// a plan without one unit
const drop = (plan, out, rest) => Object.fromEntries(Object.entries(plan).map(([t, a]) => [t, Object.fromEntries(rest.map(w => [w, Array.isArray(a[w]) ? a[w].filter(m => !m.endsWith(`>${out}`)) : a[w]]))]));

/** what a fix changes. -> { better: [[name, was, is]], worse: the same, pts (over 0: worth showing), burst: part of the burst gained or lost } */
export function change(a, b, hpMin = 0) {
  const at = k => b.report.find(x => x.k === k), l = a.report.map(x => [x, at(x.k)]).filter(([, y]) => y), va = verdict(a, hpMin), vb = verdict(b, hpMin), row = ([x, y]) => [x.name, x.ok, y.ok];
  const cut = b.cut - a.cut, frail = va.frail - vb.frail;
  return { better: l.filter(([x, y]) => y.ok > x.ok).map(row), worse: l.filter(([x, y]) => y.ok < x.ok).map(row), frail: [va.frail, vb.frail], cut: [a.cut, b.cut], hp: [a.low.hp, b.low.hp], burst: a.burst ? b.burst / a.burst - 1 : 0,
    pts: b.weak.length > a.weak.length ? -1 : l.reduce((n, [x, y]) => n + y.ok - x.ok, 0) + frail + (cut > .1 ? .5 : cut < -.1 ? -.5 : 0) };
}
/** can anything here be worked on? */
export const fixable = (s, hpMin = 0) => verdict(s, hpMin).ok < 2;

/** p: { list, lead }; s: its results; fight: as scoreParty's; may(uid): who may join; make(uid, old): a new member in old's place;
 *  dress(list, { lead, only: [members], hpMin }) -> the same list with new gear on those; found(fix) is called as each one is ready
 *  -> { fixes: [{ kind, title, text, list, lead, s, c }] best first, notes } or null when stopped */
export async function findFixes({ p, s, fight, hpMin = 0, may, make, dress, step = () => {}, hold = () => {}, found = () => {}, pool = crew(4) }) {
  let gone = false; hold(() => { gone = true; pool.end(); });
  const fixes = [], notes = [], bad = [...s.weak, ...s.part], need = [...new Set(bad.map(x => NEED[x.k]).filter(Boolean))], line = hpMin || FRAGILE, R = s.raw, ask = [...new Set([...need, ...R.goal.need])]; // with what earlier fixes were for
  const play = (list, lead, o = {}) => scoreParty(list, { ...fight, lead, find: 'more', keep: false, search: msg => pool.do(msg), ...o });
  const rank = x => x.c.pts + x.c.burst * 3, add = x => { x.c = change(s, x.s, hpMin); if (!(x.c.pts > 0)) return false; fixes.push(x); fixes.sort((a, b) => rank(b) - rank(a)); found(fixes); return true; };
  try {
    // another leader, when one was chosen and its skill leaves someone out
    if (p.lead && bad.some(x => x.k === 'lead')) {
      step('Trying another leader'); const k = await kitsOf(p.list, null), m = p.list.find(x => k.of.get(x) === k.leader);
      if (m && m !== p.lead) { const r = await play(p.list, null); if (gone) return null; if (r?.who) add({ kind: 'lead', title: `Make ${m.name} the leader`, text: 'The same units and gear.', list: p.list, lead: null, s: r }); }
    }
    // the same party, asked to look after what is thin
    let cured = !need.length;
    if (bad.some(x => x.k !== 'lead')) {
      step('Trying safer turns'); const r = await play(p.list, p.lead, { need: ask }); if (gone) return null;
      if (r?.who && add({ kind: 'turns', title: 'Play safer turns', text: 'The same units and gear. Only the moves change.', list: p.list, lead: p.lead, s: r })) cured = r.report.every(x => !NEED[x.k] || x.ok === 2) && r.burst >= s.burst * .9;
      else notes.push('Other turns alone didn\'t make this party safer.');
    }
    // more HP for the fragile ones
    const frail = p.list.filter((m, i) => s.who[i].hp < line);
    if (frail.length) {
      step('Trying sturdier gear'); const list = await dress(p.list, { lead: p.lead, only: frail, hpMin: line }); if (gone) return null;
      const lead = p.lead && list[p.list.indexOf(p.lead)], r = await play(list, lead); if (gone) return null;
      if (!r?.who || !add({ kind: 'gear', title: `Sturdier gear for ${names(frail.map(m => m.name))}`, text: `Chosen for at least ${line.toLocaleString('en-US')} HP. Everyone else keeps their gear.`, list, lead, s: r })) notes.push(`Sturdier gear for ${names(frail.map(m => m.name))} didn't make the party safer.`);
    }
    // one other unit, when the party can't do it itself
    if (!cured && may) {
      step('Looking for a unit that helps');
      const [P, fit, IX] = await Promise.all([load('data/lab/presets.json'), load('data/lab/units-gear.json').catch(() => ({})), unitIndex()]), here = R.order, id = u => sameUnit(R.K, u);
      const C = {}; await Promise.all(Object.entries(IX || {}).filter(([uid]) => may(uid)).map(async ([uid, x]) => { const U = x.k ? P.gear.sig.any[x.k] && (await load('data/lab/kits.json')).units[x.k] : await unitMoves(uid), g = P.gear.sig.any[x.k] || fit[uid]; if (U && g && !here.some(u => id(u) === uid.slice(0, -2)) && helps(U, need)) C[uid] = { U, g, n: helps(U, need) }; })); if (gone) return null;
      const cands = Object.keys(C).sort((a, b) => C[b].n - C[a].n || strength(C[b].U, C[b].g, 0) - strength(C[a].U, C[a].g, 0)).slice(0, SCAN);
      // whose place: the ones the party misses least, never a locked unit or the chosen leader
      const goal = { ...R.goal, need: ask }, free = p.list.map((m, i) => i).filter(i => !p.list[i].pin && p.list[i] !== p.lead && here.length > 1);
      const outs = free.map(i => { const u = here[i], o = here.filter(w => w !== u); return [i, worth(R.K, o, drop(R.plan, u, o), R.gear, R.foe, R.by, goal).v]; }).sort((a, b) => b[1] - a[1]).slice(0, OUTS).map(x => x[0]);
      const tries = []; for (const i of outs) for (const uid of cands) tries.push({ i, uid });
      const quick = async (x, ms) => {
        const list = p.list.map((m, j) => (j === x.i ? { id: x.uid, tier: 'NV3', name: C[x.uid].U.name } : m)), k = await kitsOf(list, p.lead), out = here[x.i], u = k.order[x.i]; if (k.order.length !== here.length) return { ...x, v: -1 };
        // the others keep their names in the plan unless there are two of one unit; then it starts from nothing
        const rest = k.order.filter(w => w !== u), same = rest.every(w => here.includes(w)), jobs = { ...Object.fromEntries(rest.filter(w => R.goal.jobs[w]).map(w => [w, R.goal.jobs[w]])), [u]: 'S' };
        const r = await pool.do({ K: { units: Object.fromEntries(k.order.map(w => [w, k.K.units[w]])), races: k.K.races, tap: k.K.tap }, order: k.order, gear: Object.fromEntries(k.order.map((w, j) => [w, j === x.i ? C[x.uid].g : R.gear[here[j]]])), race: R.foe, lead: k.by, was: null, o: { goal: { ...R.goal, jobs, need: ask }, turns: s.turns, ms, seed: 7, start: x.plan || (same ? drop(R.plan, out, rest) : null), rough: true, shore: false } });
        const b = r.log[s.at - 1]; return { ...x, plan: r.plan, v: r.v, job: (b.hits[u]?.d || 0) > b.d * .06 ? null : 'S' };
      };
      let n = 0; const scan = await Promise.all(tries.map(async x => { const r = await quick(x, TIME.scan); if (!gone && !(++n % 8)) step(`Looking for a unit that helps: ${n} of ${tries.length} tried`); return r; })); if (gone) return null;
      const near = (await Promise.all(scan.sort((a, b) => b.v - a.v).slice(0, NEAR).map(x => quick(x, TIME.near)))).sort((a, b) => b.v - a.v).filter((x, i, l) => l.findIndex(y => y.uid.slice(0, -2) === x.uid.slice(0, -2)) === i).slice(0, LAST); if (gone) return null;
      let any = false;
      for (const x of near) {
        const old = p.list[x.i], m = make(x.uid, old); if (!m) continue; if (x.job) m.job = x.job; step(`Trying ${m.name} in place of ${old.name}`);
        const list = await dress(p.list.map(w => (w === old ? m : w)), { lead: p.lead, only: [m], hpMin }); if (gone) return null;
        const r = await play(list, p.lead, { need: ask, start: x.plan }); if (gone) return null;
        if (r?.who && add({ kind: 'swap', title: `Bring ${m.name} instead of ${old.name}`, text: `${m.name} gets gear. Everyone else keeps theirs, on new turns.`, list, lead: p.lead, s: r })) any = true;
      }
      if (!any) notes.push(cands.length ? `None of the ${cands.length} units tried in one place made it safer.` : 'None of the units you can pick from help with this.');
    }
    return { fixes, notes };
  } finally { pool.end(); }
}
