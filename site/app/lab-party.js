// lab-party.js (Team Lab): what a party brings to a hit, read from the units' own skill text: weapon-type debuffs, and the ATK, MAG
// and LB damage buffs each member ends up with. The same kind of buff doesn't stack: the strongest one counts.
const lines = u => {
  const out = [];
  for (const s of u.skills || []) out.push(...(s.effects || []));
  for (const e of u.enhancements || []) out.push(...(e.steps?.at(-1)?.effects || []));
  const l = Object.values(u.lbs || {}).at(-1) || u.lb; out.push(...(l?.max || []));
  return out;
};
const WTYPE = { swords: 'sword', 'great swords': 'great sword', katanas: 'katana', 'short swords': 'short sword', daggers: 'short sword', axes: 'axe', hammers: 'hammer', maces: 'mace', spears: 'spear', bows: 'bow', guns: 'gun', rods: 'rod', staves: 'staff', staffs: 'staff', fists: 'fist weapon', 'fist weapons': 'fist weapon', whips: 'whip', instruments: 'instrument', 'throwing weapons': 'throwing weapon' };
// members: [{ u: unit file, id }], lead: the leader's id, catsOf: id -> Set of category names -> { of(id): { wimp: { type: % }, pb: { atk, mag, lb } } }
export function partyBrings(members, lead, catsOf = null) {
  const wimp = {}, all = { atk: 0, mag: 0, lb: 0 }, own = new Map(), up = (o, k, v) => { if (v > (o[k] || 0)) o[k] = v; };
  for (const { u, id } of members) {
    const me = { atk: 0, mag: 0, lb: 0 }; own.set(id, me);
    for (const t of lines(u)) {
      let m = /increase damage received from (.+?) by (\d+)% to (?:one enemy|all enemies)/i.exec(t);
      if (m) { for (const w of m[1].split(/, | and /)) if (WTYPE[w]) up(wimp, WTYPE[w], +m[2]); continue; }
      const who = /to all allies/.test(t) ? all : /to caster/.test(t) ? me : null; if (!who || /for the next skill|additional/.test(t)) continue;
      if ((m = /increase LB damage by (\d+)%/i.exec(t))) up(who, 'lb', +m[1]);
      else if ((m = /increase ((?:ATK|DEF|MAG|SPR)(?:(?:, | and )(?:ATK|DEF|MAG|SPR))*) by (\d+)% (?:for|to)/i.exec(t))) { if (/ATK/.test(m[1])) up(who, 'atk', +m[2]); if (/MAG/.test(m[1])) up(who, 'mag', +m[2]); }
    }
  }
  // the leader skill comes on top of the buffs, only for units whose category matches
  const L = members.find(m => m.id === lead) || members.find(m => m.u.leader?.effects?.length), lsLines = [];
  const strip = s => String(s || '').trim().toLowerCase().replace(/^the /, '');
  for (const t of L?.u.leader?.effects || []) {
    const n = Math.max(0, ...[...t.matchAll(/(\d+)%/g)].map(x => +x[1]));
    if (!n || !/ATK|MAG/.test(t)) continue;
    const wm = /to all (?:(.+?) )?allies/i.exec(t);
    lsLines.push({ who: wm?.[1] ? strip(wm[1]) : '*', atk: /ATK/.test(t) ? n : 0, mag: /MAG/.test(t) ? n : 0 });
  }
  const lsFor = id => {
    const ls = { atk: 0, mag: 0 }, c = catsOf ? [...(catsOf(id) || [])].map(strip) : null;
    for (const x of lsLines) if (x.who === '*' || !c || c.includes(x.who)) { up(ls, 'atk', x.atk); up(ls, 'mag', x.mag); }
    return ls;
  };
  return { wimp, all, of: id => { const me = own.get(id) || {}, ls = lsFor(id); return { wimp, pb: { atk: Math.max(all.atk, me.atk || 0) + ls.atk, mag: Math.max(all.mag, me.mag || 0) + ls.mag, lb: Math.max(all.lb, me.lb || 0) } }; } };
}
