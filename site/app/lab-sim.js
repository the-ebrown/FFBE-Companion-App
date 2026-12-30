// lab-sim.js (Team Lab): plays a party's turns. LB gauge, MP, cooldowns, once-per-battle moves, buffs, debuffs, fields, and the damage
// of every limit burst. Plain functions, no page: the turn planner, its search worker and the tests all use it.
// Data: data/lab/kits.json, whose effects are the game's own effect rows: [type, target 1 enemy | 2 allies | 3 self | other, scope, values, more].
// A turn's limit bursts are tapped together: they share one chain, built hit by hit from the game's own hit frames, and a limit burst's
// debuffs only help its own damage that turn. K.classic: the older rules (every burst at its full chain cap, tapped one after another),
// kept for the reference check. A second copy of a unit is "Daisy#2".
// Buffs of one kind don't stack: the strongest live one counts. Damage of moves other than limit bursts is not counted.
export const ELS = ['Fire', 'Ice', 'Lightning', 'Water', 'Wind', 'Earth', 'Light', 'Dark'];
const FULL = 6000, LBTURN = 400, ATTACK = 600, BASE = 1007;
const COUNTED = new Set(['1', '3', '120', '149', '92', '93', '171', '95', '33', '24', '163', '160', '125', '17', '64', '18', '19', '101', '27', 'solo', 'later', '100', '96', '2', '16', '8']);
export const partlyCounted = mv => mv.fx.some(f => !COUNTED.has(f[0]));

const put = (d, k, v, a, n) => { const l = d.get(k); if (l) l.push(v, a, a + n - 1); else d.set(k, [v, a, a + n - 1]); };
const live = (d, k, t) => { const l = d.get(k); let m = 0; if (l) for (let i = 0; i < l.length; i += 3) if (l[i + 1] <= t && t <= l[i + 2] && l[i] > m) m = l[i]; return m; };
const nums = v => v.map(Number);

function apply(s, u, fx, t, ally) {
  for (const [k, tg, sc, v, x] of fx) {
    const who = tg === '1' ? [] : tg === '2' ? (sc !== '1' ? s.o : [ally || u]) : tg === '3' ? [u] : sc === '1' && ally ? [ally] : s.o.filter(w => w !== u);
    switch (k) {
      case '3': for (const w of who) { put(s.b[w], 'ATK', +v[0], t, +v[4]); put(s.b[w], 'MAG', +v[2], t, +v[4]); } break;
      case '120': for (const w of who) put(s.b[w], 'LB', +v[0], t, +v[1]); break;
      case '149': { const m = v[0] === '0' ? 'P' : 'M', a = v[1].split('&'); for (const w of who) a.forEach((n, e) => { if (+n) put(s.b[w], `amp${m}${e}`, +n, t, +v[3]); }); break; }
      case '92': case '93': { const m = k === '92' ? 'P' : 'M'; for (const w of who) for (const q of v.slice(0, 8)) if (q.includes('&')) { const [r, n] = q.split('&'); put(s.b[w], `kill${m}${r}`, +n, t, +v[8]); } break; }
      case '171': for (const w of who) { const m = v[1] === '2' ? 'M' : 'P', key = `mod${m}${v[5]}`; s.mods[w][m].add(key); put(s.b[w], key, +v[3] / 100, t, Math.min(99, +v[4])); } break;
      case '95': for (const w of who) for (let e = 0; e < 8; e++) if (+v[e]) put(s.b[w], `imb${e}`, 1, t, +v[8]); break;
      case '33': if (tg === '1') for (let e = 0; e < 8; e++) if (+v[e] < 0) put(s.en, `res${e}`, -v[e], t, +v[9]); break;
      case '24': if (tg === '1') ['ATK', 'DEF', 'MAG', 'SPR'].forEach((n, i) => { if (!s.boss?.brk?.[i]) put(s.en, n, -v[i], t, +v[4]); }); break; // none of those the boss is immune to
      case '163': for (const w of v[0].split('&')) put(s.en, `wt${w}`, +v[1], t, +v[4]); break;
      case '160': for (const [q, L] of x) { if (q === '2') s.fe = { v: L.map(n => -n), end: t + v[0] - 1 }; if (q === '10') s.fa = { v: L, end: t + v[0] - 1 }; } break;
      case '125': for (const w of who) s.lb[w] = Math.min(FULL, s.lb[w] + +v[0]); break;
      case '17': for (const w of who) s.mp[w] = Math.min(s.M[w], s.mp[w] + +v[0]); break;
      case '64': for (const w of who) s.mp[w] = Math.min(s.M[w], s.mp[w] + Math.floor(s.M[w] * v[1] / 100)); break;
      case '18': case '19': for (const w of who) put(s.b[w], `mit${k}`, +v[0], t, +v[1]); break;
      case '101': for (const w of who) put(s.b[w], 'mitg', +v[0], t, +v[1]); break;
      case '96': for (const w of who) for (const q of v[8] === '1' ? ['covP'] : v[8] === '2' ? ['covM'] : ['covP', 'covM']) put(s.b[w], q, +v[2], t, +v[6]); break; // covers the party, and takes that much less
      case '2': case '16': for (const w of who) put(s.b[w], 'heal', 1, t, 1); break;
      case '8': for (const w of who) put(s.b[w], 'heal', 1, t, +v[3] || 1); break;
      case '27': for (const w of who) put(s.b[w], 'rev', 1, t, +v[1]); break;
      case 'solo': for (const w of who) put(s.b[w], 'solo', 1, t, +v[0]); break;
      case '100': for (const w of who) put(s.b[w], `on${v[0]}`, 1, t, +v[1]); break; // a move that is only there for a while
      case 'later': s.late.push([t + v[0], u, x]); break;
    }
  }
}

// one limit burst: { d, and each thing that went into it }
const leadFor = (s, u) => (typeof s.lead === 'number' ? s.lead : s.lead?.[u] || 0);
function hit(s, K, u, t, own = null) {
  const en = k => Math.max(live(s.en, k, t), own ? live(own, k, t) : 0);
  const g = s.g[u], e = g.e, U = K.units[u], m = U.mag ? 'M' : 'P', b = s.b[u], race = s.race;
  const baseStat = !s.classic && g.base ? g.base : BASE;
  const buff = live(b, U.mag ? 'MAG' : 'ATK', t), stat = e[0] + baseStat * (leadFor(s, u) + buff) / 100;
  let mod = U.mod; for (const k of s.mods[u][m]) mod += live(b, k, t);
  const els = []; if (Array.isArray(U.el)) els.push(...U.el); else if (U.el >= 0) els.push(U.el); else for (let i = 0; i < 8; i++) if (live(b, `imb${i}`, t)) els.push(i);
  let amp = 0, res = 0;
  for (const i of els) { amp += live(b, `amp${m}${i}`, t) + (s.fa && s.fa.end >= t ? s.fa.v[i] : 0); res += en(`res${i}`) + (s.fe && s.fe.end >= t ? s.fe.v[i] : 0); }
  if (els.length) { amp /= els.length; res /= els.length; }
  if (s.boss) res = Math.max(-95, res - (els.length ? els.reduce((n, i) => n + (s.boss.res[i] || 0), 0) / els.length : s.boss.ne || 0)); // the boss's own resistance, or weakness
  const lb = Math.min(300, e[1]) + live(b, 'LB', t);
  const imp = !g.wt.length ? 0 : s.classic ? Math.min(...g.wt.map(w => en(`wt${w}`))) : g.wt.reduce((n, w) => n + en(`wt${w}`), 0) / g.wt.length;
  const brk = s.classic ? 0 : Math.min(99, en(U.mag ? 'SPR' : 'DEF'));
  const all = live(b, `kill${m}0`, t); let kill = 0;
  if (race.length) { for (const r of race) kill += 1 + (e[4][r - 1] + Math.max(live(b, `kill${m}${r}`, t), all)) / 100; kill /= race.length; }
  else { for (let r = 1; r < 13; r++) kill += 1 + (e[4][r - 1] + Math.max(live(b, `kill${m}${r}`, t), all)) / 100; kill /= 12; }
  const d = stat * stat * 2.3 * .925 * mod * e[2] * (s.classic ? e[3] : 1) * (1 + lb / 100) * (1 + imp / 100) * (1 + amp / 100) * (1 + res / 100) * kill / (1 - brk / 100);
  return { d, buff, mod, lb, imp, amp, res, kill, els, lead: leadFor(s, u), brk };
}
// One chain from everyone's hits: a hit carries on when another unit (or a unit that can chain alone) hit at most 20 frames before. +10%, or
// +40% on the same frame, and +20% for each element it shares with the hit before; some units add twice that. A solo chain counts as two
// units sparking: +25% a hit. Each unit's damage stops at its own cap. -> { unit: [average chain at a cap of 4x, 5x, 6x, 7x, 8x] }
const CAPS = [4, 5, 6, 7, 8];
function chainOf(list) { // [{ u, U, els, solo }], in party order
  const isFin = x => x.U.fr.length <= 4 && !x.solo, chainers = list.filter(x => !isFin(x));
  let peakF = null, lastF = null;
  if (list.some(isFin) && (chainers.length > 1 || (chainers.length === 1 && chainers[0].solo))) {
    const ch = chainers.flatMap((x, i) => x.U.fr.map(f => ({ f, i, x }))).sort((a, b) => a.f - b.f || a.i - b.i);
    let m = 1, p = null, bestM = 1;
    for (const h of ch) {
      if (p && h.f - p.f <= 20 && (h.i !== p.i || h.x.solo)) { const el = h.x.els.filter(e => p.x.els.includes(e)).length; m += ((h.i === p.i ? .25 : h.f === p.f ? .4 : .1) + .2 * el) * h.x.U.spd; } else m = 1;
      const cm = Math.min(8, m); if (cm > bestM) { bestM = cm; peakF = h.f; }
      p = h;
    }
    lastF = ch.at(-1).f;
  }
  const all = list.flatMap((x, i) => {
    const dt = isFin(x) && peakF != null ? Math.min(peakF, lastF - (x.U.fr.at(-1) - x.U.fr[0])) - x.U.fr[0] : 0;
    return x.U.fr.map((f, j) => ({ f: f + dt, i, x, w: x.U.fw[j] }));
  }).sort((a, b) => a.f - b.f || a.i - b.i);
  const out = Object.fromEntries(list.map(x => [x.u, CAPS.map(() => 0)]));
  let m = 1, p = null;
  for (const h of all) {
    if (p && h.f - p.f <= 20 && (h.i !== p.i || h.x.solo)) { const el = h.x.els.filter(e => p.x.els.includes(e)).length; m += ((h.i === p.i ? .25 : h.f === p.f ? .4 : .1) + .2 * el) * h.x.U.spd; } else m = 1;
    CAPS.forEach((c, k) => { out[h.x.u][k] += Math.min(c, m) * h.w / 100; }); p = h;
  }
  return out;
}
export const atCap = (l, cap) => { const c = Math.min(8, Math.max(4, cap)) - 4, i = Math.min(3, Math.floor(c)); return l[i] + (l[i + 1] - l[i]) * (c - i); };

/** K: kits.json; order: units in casting order; plan: { turn: { unit: 'LB' | 'ATK' | ['Move' or 'Move>Ally'] } }
 *  gear: { unit: { e: [stat, LB %, variance, chain, [12 killers]], mpmax, wt } }; race: 0 any, 1-12, or a boss { r: [races], res: [8 resistances], ne: to non-elemental hits, brk: [immune to ATK, DEF, MAG, SPR breaks] }; lead: leader's ATK and MAG %, one number or { unit: % }
 *  -> { tot: [damage a turn], bad: [{ t, u, m, why, ... }], log: [{ t, lb0, mp0, lb1, mp1, d, hits, mit, rev, brk }] } */
export const racesOf = race => (race && typeof race === 'object' ? race.r : race ? [race] : []);
export function simulate(K, order, plan, gear, race = 0, lead = 2000, tap = null) {
  const s = { classic: !!K.classic, o: order, g: gear, race: racesOf(race), boss: race && typeof race === 'object' ? race : null, lead, b: {}, mods: {}, en: new Map(), fa: null, fe: null, lb: {}, late: [], M: {}, mp: {} };
  for (const u of order) { s.b[u] = new Map(); s.mods[u] = { P: new Set(), M: new Set() }; s.lb[u] = FULL; s.M[u] = gear[u].mpmax; s.mp[u] = gear[u].mpmax; }
  for (const u of order) apply(s, u, K.units[u].pre, 1);
  const bad = [], used = {}, count = {}, lbu = {}, role = {}, tot = [], log = [], T = Object.keys(plan).map(Number).sort((a, b) => a - b), TAP = (tap || K.tap).filter(u => order.includes(u));
  for (const t of T) {
    if (t > 1) for (const u of order) { s.mp[u] = Math.min(s.M[u], s.mp[u] + Math.floor(s.M[u] * K.units[u].mpr)); s.lb[u] = Math.min(FULL, s.lb[u] + LBTURN); }
    const now = s.late.filter(x => x[0] === t); s.late = s.late.filter(x => x[0] !== t);
    for (const [, u, fx] of now) apply(s, u, fx, t);
    const lb0 = { ...s.lb }, mp0 = { ...s.mp };
    for (const u of order) {
      const A = plan[t][u] ?? [], U = K.units[u]; if (A === 'LB') continue;
      if (A === 'ATK') { s.lb[u] = Math.min(FULL, s.lb[u] + ATTACK); continue; }
      const n = slotsOf(U, role[u], t); if (A.length > n) bad.push({ t, u, why: 'slots', n });
      const names = A.map(x => x.split('>')[0]); if (new Set(names).size < names.length) bad.push({ t, u, why: 'dup' });
      const lone = names.length > 1 && names.find(m => U.moves[m]?.alone); if (lone) bad.push({ t, u, m: lone, why: 'alone' });
      let prev = null;
      for (const a of A) {
        const [m, ally] = a.split('>'), q = U.moves[m], k = `${u} ${m}`; if (!q) { bad.push({ t, u, m, why: 'unknown' }); continue; }
        let ok = true; const no = (why, x) => { bad.push({ t, u, m, why, ...x }); ok = false; };
        if (q.once && k in used) no('once', { at: used[k] });
        if (q.uses && (count[k] || 0) >= q.uses) no('uses', { n: q.uses });
        if (q.lock && !live(s.b[u], `on${m}`, t)) no('lock');
        if (t < q.first) no('first', { at: q.first });
        if (q.cd && k in used && t - used[k] <= q.cd) no('cd', { at: used[k] + q.cd + 1 });
        if (q.needLB && lbu[u] !== t - 1) no('needLB');
        if (s.mp[u] < q.mp) no('mp', { have: s.mp[u], need: q.mp });
        if (!ok) continue; // an illegal move does nothing
        used[k] = t; count[k] = (count[k] || 0) + 1; s.mp[u] -= q.mp;
        apply(s, u, q.after?.[prev] || q.fx, t, ally && order.includes(ally) ? ally : null);
        if (U.slots4 === m) role[u] = t;
        prev = m;
      }
    }
    let d = 0; const hits = {};
    if (!K.classic) {
      const all = order.filter(u => plan[t][u] === 'LB' && (s.lb[u] >= FULL || (bad.push({ t, u, why: 'gauge', have: s.lb[u] }), false))), go = all.filter(u => K.units[u].mod), list = [];
      for (const u of all) if (!go.includes(u)) { s.lb[u] = 0; lbu[u] = t; } // a limit burst without damage: a healer's or a tank's
      for (const u of go) { const own = { ...s, en: new Map(), b: s.b }; s.lb[u] = 0; lbu[u] = t; apply(own, u, K.units[u].lb.filter(f => ['33', '163', '24'].includes(f[0])), t); hits[u] = hit(s, K, u, t, own.en); list.push({ u, U: K.units[u], els: hits[u].els, solo: K.units[u].solo || live(s.b[u], 'solo', t) > 0 }); }
      if (go.length) { const c = chainOf(list); for (const u of go) { const h = hits[u]; h.at = c[u]; h.cap = gear[u].e[3]; h.chain = atCap(c[u], h.cap); h.d *= h.chain; d += h.d; } }
      for (const u of all) apply(s, u, K.units[u].lb.filter(f => f[0] !== '125'), t);
    } else for (const u of TAP) if (plan[t][u] === 'LB') {
      if (s.lb[u] < FULL) { bad.push({ t, u, why: 'gauge', have: s.lb[u] }); continue; }
      s.lb[u] = 0; lbu[u] = t;
      const pre = K.units[u].lb.filter(f => f[0] === '33' || f[0] === '163' || f[0] === '24');
      apply(s, u, pre, t); const h = hit(s, K, u, t); hits[u] = h; d += h.d;
      apply(s, u, K.units[u].lb.filter(f => !pre.includes(f) && f[0] !== '125'), t);
    }
    tot.push(d);
    const low = k => Math.min(...order.map(u => live(s.b[u], k, t)));
    // someone covering takes the hits for everyone: what counts then is what that unit takes
    const cov = (k, mit) => { let c = null; for (const u of order) { const n = live(s.b[u], k, t); if (n) { const r = 1 - (1 - n / 100) * (1 - live(s.b[u], mit, t) / 100) * (1 - live(s.b[u], 'mitg', t) / 100); if (!c || r > c.r) c = { u, r }; } } return c; };
    log.push({ t, cov: { p: cov('covP', 'mit18'), m: cov('covM', 'mit19') }, heal: low('heal'), lb0, mp0, lb1: { ...s.lb }, mp1: { ...s.mp }, d, hits, mit: { p: low('mit18'), m: low('mit19'), g: low('mitg') }, rev: low('rev'), brk: [live(s.en, 'DEF', t), live(s.en, 'SPR', t)], weak: [live(s.en, 'ATK', t), live(s.en, 'MAG', t)] });
  }
  return { tot, bad, log, once: Object.keys(used).filter(k => { const i = k.lastIndexOf(' '); return K.units[k.slice(0, i)].moves[k.slice(i + 1)].once; }).length };
}
// moves in one turn: more for Daisy while her role is up
export const slotsOf = (U, roleAt, t) => (U.slots4 && roleAt != null && roleAt <= t - 1 && t <= roleAt + 4 ? 4 : U.slots);
export function slotsIn(K, u, plan, t) { const U = K.units[u]; let r = null; for (const x of Object.keys(plan).map(Number).sort((a, b) => a - b)) { if (x >= t) break; const A = plan[x][u]; if (Array.isArray(A) && A.includes(U.slots4)) r = x; } return slotsOf(U, r, t); }

// the leader skill: each unit gets the best line that names a group it is in. -> { unit: ATK and MAG % }
export function leadOf(K, leader, order, cats) {
  const strip = x => x.toLowerCase().replace(/^the /, ''), L = K.units[leader]?.lead || [];
  return Object.fromEntries(order.map(u => [u, Math.max(0, ...L.filter(([, who]) => who === '*' || (cats[u] || []).some(c => strip(c) === strip(who))).map(([n]) => n))]));
}

/* ---------- the search ---------- */
// What a plan is worth. goal: { burst: the turn of the first full burst, jobs: { unit: 'S' supports | 'T' 'W' tanks | 'H' heals } for units that need not burst }
// First that burst, with every attacker's limit burst in it; then how strong the next full bursts are and how soon they come; damage outside
// them hardly counts, so the turns before are free for protection, buffs and debuffs. A turn the party isn't protected costs up to a fifth.
export const shielded = l => Math.min(...['p', 'm'].map(k => Math.max(1 - (1 - l.mit.g / 100) * (1 - l.mit[k] / 100), l.cov?.[k]?.r || 0))); // part of the damage taken off on everyone
const half = f => log => .4 + .6 * Math.min(1, log.filter(f).length / (log.length / 2)), cut70 = k => log => (log.reduce((n, l) => n + Math.min(1, Math.max(1 - (1 - l.mit.g / 100) * (1 - l.mit[k] / 100), l.cov[k]?.r || 0) / .7), 0) / log.length) ** 3;
const ASK = { p: cut70('p'), m: cut70('m'), h: half(l => l.heal), r: half(l => l.rev), b: half(l => l.weak[0] >= 50 && l.weak[1] >= 50), a: (log, T0, A) => { const l = log.find(l => l.t > T0 && A.every(u => l.hits[u])); return !l ? .7 : l.t - T0 <= 3 ? 1 : .85; } };
export const hittersOf = (order, goal, K = null) => { const h = K ? order.filter(u => K.units[u].mod) : order, a = h.filter(u => !goal?.jobs?.[u]); return a.length ? a : h.length ? h : order; };
export function worth(K, order, plan, gear, race, lead, goal = null) {
  const { tot, bad, log, once } = simulate(K, order, plan, gear, race, lead), A = hittersOf(order, goal, K), T0 = goal?.burst || 3; let v = 0, safe = 1; const next = [], tank = {}; for (const u of order) if (goal?.jobs?.[u]) tank[goal.jobs[u]] = 1;
  log.forEach((l, i) => {
    const f = A.filter(u => l.hits[u]).length / A.length; v += tot[i] * .01;
    if (l.t === T0) v += tot[i] * f ** 3; else if (l.t > T0) next.push(tot[i] * f ** 4 * .96 ** (l.t - T0));
    safe *= .8 + .2 * Math.min(1, shielded(l) / .5);
    // a tank should be the one taking the hits, and a healer should heal, on the turns they aren't bursting
    if (tank.T && !l.cov.p) safe *= .97; if (tank.W && !l.cov.m) safe *= .97; if (tank.H && !l.heal) safe *= .985;
  });
  // jobs the party has to have done, whoever does them: 40% for never, all of it for every turn. Small letters: as strict as the report's own grades (lab-why.js)
  for (const n of goal?.need || []) if (n in ASK) safe *= ASK[n](log, T0, A); else safe *= .4 + .6 * log.filter(l => (n === 'H' ? l.heal : n === 'R' ? l.rev : l.cov[n === 'T' ? 'p' : 'm'])).length / log.length;
  next.sort((a, b) => b - a).slice(0, 3).forEach((x, i) => { v += x * [.5, .25, .12][i]; });
  // a once-per-battle move has to earn its place: spent for nothing, it is missing later
  return { v: v * safe * .9985 ** once * .97 ** Math.min(bad.length, 40), tot, bad, log };
}
export function movesFor(K, u, order) { return Object.entries(K.units[u].moves).flatMap(([k, m]) => (m.ally ? order.filter(w => w !== u).map(w => `${k}>${w}`) : [k])); }
export const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const copyPlan = p => Object.fromEntries(Object.entries(p).map(([t, x]) => [t, Object.fromEntries(Object.entries(x).map(([u, a]) => [u, Array.isArray(a) ? a.slice() : a]))]));
const base = m => m.split('>')[0];

/** start: a plan to improve, or null; ms: time to spend; rough: skip the tidying, for comparing many parties; step(share done, best) is called now and then and may return a promise */
export async function findTurns(K, order, gear, race, lead, { turns = 8, ms = 12000, seed = 1, start = null, step = null, goal = null, rough = false } = {}) {
  const R = rng(seed), pick = l => l[Math.floor(R() * l.length)], C = Object.fromEntries(order.map(u => [u, movesFor(K, u, order)]));
  const some = (u, n) => { const l = C[u].slice(), o = []; while (o.length < n && l.length) { const x = l.splice(Math.floor(R() * l.length), 1)[0]; if (!o.some(y => base(y) === base(x))) o.push(x); } return o; };
  const T = Array.from({ length: turns }, (_, i) => i + 1), max = u => (K.units[u].slots4 ? 4 : K.units[u].slots);
  const W = p => worth(K, order, p, gear, race, lead, goal).v;
  const mutate = p => {
    const q = copyPlan(p);
    for (let c = pick([1, 1, 1, 2, 3]); c > 0; c--) {
      const t = pick(T), u = pick(order), r = R(), A = q[t][u];
      if (r < .12) q[t][u] = A !== 'LB' ? 'LB' : some(u, 3);
      else if (r < .16) for (const w of order) q[t][w] = 'LB';
      else if (r < .26) { const t2 = pick(T); [q[t][u], q[t2][u]] = [q[t2][u], q[t][u]]; }
      else if (r < .32) { const t2 = pick(T); [q[t], q[t2]] = [q[t2], q[t]]; }
      else if (!Array.isArray(A)) { if (r < .45) q[t][u] = some(u, 3); }
      else if (r < .72 && A.length) A[Math.floor(R() * A.length)] = pick(C[u]);
      else if (r < .82) { if (A.length < max(u)) A.push(pick(C[u])); }
      else if (r < .88 && A.length) A.splice(Math.floor(R() * A.length), 1);
      else { const t2 = pick(T), B = q[t2][u]; if (A.length && Array.isArray(B) && t2 !== t) { const m = A.splice(Math.floor(R() * A.length), 1)[0]; if (B.length < max(u)) B.push(m); else { const i = Math.floor(R() * B.length); A.push(B[i]); B[i] = m; } } }
      for (const w of order) for (const x of T) { const a = q[x][w]; if (Array.isArray(a)) q[x][w] = a.filter((m, i) => a.findIndex(y => base(y) === base(m)) === i); }
    }
    return q;
  };
  const T0 = goal?.burst || 3, fresh = () => Object.fromEntries(T.map(t => { const all = t === T0 || (t > T0 && R() < .4); return [t, Object.fromEntries(order.map(u => [u, all ? 'LB' : some(u, 3)]))]; }));
  const fit = p => Object.fromEntries(T.map(t => [t, Object.fromEntries(order.map(u => [u, p?.[t]?.[u] ?? some(u, 3)]))]));
  const runs = start ? 1 : 3, slice = ms * .9 / runs; let top = null, topV = -1;
  for (let run = 0; run < runs; run++) {
    let cur = start ? copyPlan(fit(start)) : fresh(), cv = W(cur), best = cur, bv = cv; const t0 = performance.now(); let beat = t0;
    for (;;) {
      const now = performance.now(), e = (now - t0) / slice; if (e >= 1) break;
      if (now - beat > 120) { beat = now; await step?.((run + e) / runs * .9, Math.max(bv, topV)); }
      const H = (start ? .02 : .08) * (1 - e) ** 2 + 1e-4;
      for (let i = 0; i < 40; i++) { const q = mutate(cur), v = W(q); if (v >= cv || R() < Math.exp((v / cv - 1) / H)) { cur = q; cv = v; } if (v > bv) { best = q; bv = v; } }
    }
    if (bv > topV) { top = best; topV = bv; }
  }
  if (rough) return { plan: top, ...worth(K, order, top, gear, race, lead, goal) }; // a quick look: tidying takes seconds, whatever ms says
  await step?.(.92, topV);
  return tidy(K, order, top, gear, race, lead, C, goal);
}
// takes out what can't be cast, then fills every empty slot with the most useful move that can be, keeping the damage
export function tidy(K, order, plan, gear, race, lead, C = Object.fromEntries(order.map(u => [u, movesFor(K, u, order)])), goal = null) {
  const p = copyPlan(plan), W = q => worth(K, order, q, gear, race, lead, goal);
  for (let i = 0; i < 80; i++) {
    const b = W(p).bad[0]; if (!b) break; const A = p[b.t][b.u];
    if (b.why === 'gauge') p[b.t][b.u] = [];
    else if (b.why === 'slots') A.length = b.n;
    else if (b.why === 'alone') p[b.t][b.u] = A.filter(x => base(x) !== b.m);
    else if (b.why === 'dup') p[b.t][b.u] = A.filter((m, j) => A.findIndex(y => base(y) === base(m)) === j);
    else p[b.t][b.u] = A.filter(x => base(x) !== b.m);
  }
  const SHIELD = new Set(['18', '19', '101', '27', '96', '165', '59', '2', '54', '141', '16', '8', '127', '1018', '118', '7', '89', '153', '154']);
  for (const t of Object.keys(p)) for (const u of order) {
    for (;;) {
      const A = p[t][u]; if (!Array.isArray(A) || A.length >= slotsIn(K, u, p, +t)) break;
      const was = W(p); let win = null;
      for (const floor of [.999, .96]) for (const c of win ? [] : C[u]) {
        const m = K.units[u].moves[base(c)]; if (A.some(x => base(x) === base(c)) || (m.once && floor > .97)) continue;
        for (let pos = A.length; pos >= 0; pos--) {
          A.splice(pos, 0, c); const now = W(p); A.splice(pos, 1);
          if (now.bad.length > was.bad.length || now.v < was.v * floor) continue;
          const v = now.v / was.v + (m.fx.some(f => SHIELD.has(f[0])) ? .004 : 0) - m.mp * 1e-7 - (racesOf(race).length && m.fx.some(f => (f[0] === '92' || f[0] === '93') && !f[3].slice(0, 8).some(q => q.startsWith('0&') || racesOf(race).some(r => q.startsWith(`${r}&`)))) ? .003 : 0); if (!win || v > win.v) win = { v, c, pos };
        }
      }
      if (!win) break; A.splice(win.pos, 0, win.c);
    }
  }
  return { plan: p, ...W(p) };
}
