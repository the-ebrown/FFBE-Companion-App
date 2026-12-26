// lab-boss.js (Team Lab): a fight from the companion's event data, as the turn planner needs it. No page.
import { load } from './core.js';
import { fightOf } from './gearview.js';
import { ELS } from './lab-sim.js';

const RN = ['Beasts', 'Avians', 'Aquatics', 'Demons', 'Humans', 'Machinas', 'Dragons', 'Fairies', 'Insects', 'Stones', 'Plants', 'Reapers'];
const sum = (l, f) => l.reduce((n, x) => n + (f(x) || 0), 0);
/** ev: an event's key; d: which of its fights. race: 1-12 when the reader chose one, else null
 *  -> { key, d, title, label, names, hp, sim: what simulate() takes as the race, fight: what the gear picker takes, race: 0-12, hits, known, brk, need, watch } or null */
export async function bossOf(ev, d, race = null) {
  if (!ev) return null; const E = await load(`data/team-events/${ev}.json`).catch(() => null), g = E?.groups?.[d ?? 0]; return g?.bosses?.length ? fromFight(E, d ?? 0, race) : null;
}
export function fromFight(E, d, race = null) {
  const g = E.groups[d], B = g.bosses, fight = fightOf(g), races = fight.races.map(r => RN.indexOf(r) + 1).filter(Boolean), r = race ? [race] : race === 0 ? [] : races, all = B.map(b => b.other || '').join(' '), A = B.map(b => b.abil).filter(Boolean);
  // "Immune to DEF/SPR break. Vulnerable to ATK/MAG break."
  const brk = ['ATK', 'DEF', 'MAG', 'SPR'].map(s => B.some(b => b.breakImmune) || [...all.matchAll(/immune to ([A-Z/]+) break/gi)].some(m => m[1].toUpperCase().split('/').includes(s)));
  const ne = +(/\+?(\d+)% non-elemental res/i.exec(all)?.[1] || (/immune to non-elemental/i.test(all) ? 100 : 0)), res = ELS.map(e => fight.res[e.toLowerCase()] || 0), n = k => sum(A, a => a[k]), fam = new Set((g.needs || []).map(x => x.fam)), known = sum(A, a => a.n) > 0, hits = { p: n('phys') + n('hyb') > 0, m: n('mag') + n('hyb') > 0 };
  const ails = [...new Set(A.flatMap(a => a.ails || []))], off = ['ATK', 'DEF', 'MAG', 'SPR'].filter((_, i) => brk[i]), hp = Math.max(...B.map(b => +b.hp || 0)), named = f => res.map((v, i) => (f(v) ? `${ELS[i]} (${v > 0 ? '+' : ''}${Math.round(v)}%)` : null)).filter(Boolean).join(', ');
  const weak = named(v => v < 0), strong = named(v => v >= 50);
  const watch = [weak && `Weak to ${weak}`, strong && `Resists ${strong}`, ne >= 50 && `Resists hits without an element (+${ne}%)`, off.length && `Immune to ${off.join(', ')} breaks. The plan doesn't use them`,
    n('fixed') && 'Has fixed-damage attacks: damage reduction doesn\'t help, HP and healing do', n('nocover') && 'Some attacks can\'t be covered by a tank', n('dispel') && 'Removes buffs: they may need casting again', n('death') && 'Can knock a unit out in one hit: keep auto-revive up', ails.length && `Inflicts ${ails.join(', ')}`,
    !known && 'Its attacks aren\'t in the data, so cover and healing are planned for both kinds of hit'].filter(Boolean);
  return { key: E.key, d, title: E.title, label: E.groups.length > 1 ? g.label : '', names: [...new Set(B.map(b => b.name))], hp, race: r.length === 1 ? r[0] : 0, fight: { ...fight, races: r.map(i => RN[i - 1]) }, sim: { r, res, ne, brk }, hits, known, brk, watch,
    need: [!known || hits.p || fam.has('ptank') ? 'T' : null, !known || hits.m || fam.has('mtank') ? 'W' : null, 'H', 'R'].filter(Boolean) };
}
