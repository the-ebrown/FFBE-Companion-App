// lab-gearof.js (Team Lab): a worn build as the turn simulator reads it. The page and tools/lab-sets.mjs both use it, so a prepared set and
// the same set in the Team Builder give the same numbers.
import { load } from './core.js';
import { compute, loadBuild, unitCats } from './stats.js';
import { formOf, levelCap } from './boxunit.js';

const TYPES = ['Short Sword', 'Sword', 'Great Sword', 'Katana', 'Staff', 'Rod', 'Bow', 'Axe', 'Hammer', 'Spear', 'Instrument', 'Whip', 'Throwing Weapon', 'Gun', 'Mace', 'Fist Weapon'];
// a Team Builder member's build as the simulator wants it
// full: also which of its bonuses with a condition work here, and what goes over a limit
export async function gearOf(L, mag, full = false) {
  const b = L.builds?.[L.b || 0]; if (!b || !Object.keys(b.eq || {}).length) return null;
  const u = await load(`data/units/${L.id}.json`), copy = L.cp || { f: 'NV+', lv: 130, ex: 3, full: 1 }, [B, cats, up] = await Promise.all([loadBuild(b), unitCats(), load('data/save-map.json').catch(() => null)]);
  const r = compute({ u, f: formOf(u, copy), copy, build: b, cap: levelCap(copy.f), items: B.items, esper: B.esper, vc: B.vc, cats: cats(L.id), rules: B.rules, enh: B.enh, upMap: up?.up || null });
  const w = ['1', '2'].map(s => B.items.get(`e${b.eq[s]}`)).filter(i => i?.category === 'Weapon'), RN = ['Beasts', 'Avians', 'Aquatics', 'Demons', 'Humans', 'Machinas', 'Dragons', 'Fairies', 'Insects', 'Stones', 'Plants', 'Reapers'];
  const kill = Object.fromEntries((r.more.kill || []).map(k => [k.race.toLowerCase(), k[mag ? 'm' : 'p'].use]));
  const names = [...Object.keys(b.eq).sort().map(s => B.items.get(`e${b.eq[s]}`)?.name), ...(b.mat || []).filter(Boolean).map(id => B.items.get(`m${id}`)?.name), B.vc?.name, B.esper?.name].filter(Boolean);
  const main = r.stats[mag ? 'MAG' : 'ATK'], base = main.base + main.pot + main.door + main.ex;
  return { e: [main.total, r.more.lbDmg.total, w.length ? w.reduce((n, x) => n + (x.equip.variance ? (x.equip.variance[0] + x.equip.variance[1]) / 2 : 1), 0) / w.length : 1, 4 + Math.min(200, r.more.chain.total) / 100 + r.more.chainX.total / 100, RN.map(k => kill[k.toLowerCase()] || 0)],
    base, mpmax: r.stats.MP.total, wt: [...new Set(w.map(x => TYPES.indexOf(x.equip.type) + 1))], i: names, nw: w.length, st: ['HP', 'DEF', 'SPR'].map(k => r.stats[k].total), b, ...(full ? { why: { conds: r.conds, stat: main, lb: r.more.lbDmg } } : {}) };
}

