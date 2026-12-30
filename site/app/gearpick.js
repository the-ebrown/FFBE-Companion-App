// gearpick.js: the best equipment, materia, esper and vision card for a unit and its job, out of what you own or out of
// everything in the game (owner, 2026-12-17). The search itself: no page, so tools can test it. team.js calls it, gearview.js
// shows what it chose. Its stat maths is stats.js compute() in short form (tools/check-gear.mjs holds the two together).
// How a build is scored, by the job it is for:
//   P physical damage: ATK² × killers × the fight's weaknesses × weapon variance. Two weapons hit once each, each without
//     the other one's ATK (FFBE Wiki, Mechanics), except when the unit's damage is its Limit Burst, which hits once.
//   Team Lab (2026-12-24): P and M also count the chain cap (4x, +2x from passives, more where a passive ignores the limit), the
//     weapon-type debuffs and the ATK, MAG and LB buffs the party brings, and the average roll of both weapons.
//   M magic damage: total MAG² × killers (no weapon variance: FFBE Wiki, Mechanics).   H healing: SPR ½ + MAG ⅒.   T / W a tank for physical / magic hits: HP × DEF or
//     HP × SPR, and resistance to the elements the boss uses.   S support: HP, DEF, SPR and MP, to keep standing.
// Every job also counts a little HP, DEF and SPR, so equal damage goes to the sturdier build.
import { readFx, condTest, whoFits, STAT6 } from './fx.js';

const CAP_ONE = 400, CAP_TWO = 400, CAP_KILL = 300, CAP_KILL_OVER = 50, CAP_LB = 300, CAP_ESPER = 300, CAP_MP_COST = 80; // as stats.js; the passives' cap is the unit's (U.cap)
const KEY_AILS = ['confuse', 'petrify', 'paralyze', 'sleep'], CAST_AILS = [...KEY_AILS, 'silence'];
const HP = 0, MP = 1, ATK = 2, DEF = 3, MAG = 4, SPR = 5;
export const JOBS = { P: 'Physical damage', M: 'Magic damage', T: 'Physical tank', W: 'Magic tank', H: 'Healing', S: 'Support' };
const SLOT = { w1: 0, w2: 1, head: 2, body: 3, a1: 4, a2: 5, vc: 6, es: 7, mat: 8 };
const HEAD = new Set(['Hat', 'Helm']), BODY = new Set(['Cloth Armor', 'Light Armor', 'Heavy Armor', 'Robe']), SHIELD = new Set(['Light Shield', 'Heavy Shield']);

/* ---------- the pool: every piece as the search reads it ---------- */
// fx: data/gear-fx.json, gear: data/gear.json, items: data/items.json, vcs: data/visioncards.json, espers: [file]
export function readPool({ fx, gear, items, vcs, espers }) {
  const L = fx.L.map(readFx), only = new Map(), at = x => { if (!Array.isArray(x)) return L[x]; const k = x.join(); if (!only.has(k)) only.set(k, { ...L[x[0]], req: fx.R[x[1]] }); return only.get(k); }, nameOf = k => items.rows[k]?.[0] || '';
  const out = { e: [], m: [], x: [], v: [], s: [] }, EX = new Set(fx.X || []);
  for (const [id, [type, lines, el, vr, how]] of Object.entries(fx.e)) {
    const g = gear.e[id]; if (!g) continue;
    const N = fx.N?.['e' + id]; // Team Lab: the lines of a passive that counts once
    out.e.push({ k: 'e', id, type, ns: N ? lines.map((_, i) => N[i] || null) : null, ten: /Celestite .* of Will\+?$/.test(nameOf('e' + id)), name: nameOf('e' + id), th: !!g[6], req: g[7], st: g.slice(0, 6), fx: lines.map(at), el: el ? el.split(',') : [], vr: vr || 1, how,
      at: SHIELD.has(type) ? 'shield' : HEAD.has(type) ? 'head' : BODY.has(type) ? 'body' : type === 'Accessory' ? 'acc' : 'weapon' });
  }
  for (const [id, [lines, how, lim]] of Object.entries(fx.m)) {
    const g = gear.m[id]; if (!g || !lines.length) continue; // a materia that only grants an ability is the player's call
    (EX.has(id) ? out.x : out.m).push({ k: 'm', id, at: 'mat', type: 'Materia', ns: fx.N?.['m' + id] ? lines.map((_, i) => fx.N['m' + id][i] || null) : null, name: nameOf('m' + id), req: g[1], uq: g[0] || lim ? (lim ? `g${lim}` : id) : null, st: null, fx: lines.map(at), el: [], how });
  }
  for (const [id, [st, lines, how]] of Object.entries(fx.v)) out.v.push({ k: 'v', id, at: 'vc', type: 'Vision card', name: vcs.rows[id]?.[0] || '', st, vfx: lines.map(([i, w]) => [L[i], w < 0 ? null : fx.W[w]]), el: [], how });
  for (const e of espers) out.s.push(e);
  return out;
}

/* ---------- the score of a set of gear ---------- */
// U: { B: [6 own stats], fx: [unit's passives], job, dw2: its damage comes from abilities, so a second weapon hits too,
//      els: its ability's elements, imp: { element: imperil % the party brings }, boss: { res: {el: %}, races: [], els: [] }, res: {el: %} }
export function evalGear(U, sel, out) {
  const w1 = sel[0], w2 = sel[1], weapons = [], items = [];
  if (w1) { weapons.push(WEAR(w1)); items.push(w1); }
  if (w2) { if (w2.at === 'shield') { if (w1?.th) return -1e9; } else weapons.push(WEAR(w2)); items.push(w2); }
  for (let i = 2; i < 6; i++) if (sel[i]) items.push(sel[i]);
  const facts = { weapons, shield: w2?.at === 'shield', items };
  const pct = [0, 0, 0, 0, 0, 0], one = [0, 0, 0, 0, 0, 0], two = [0, 0, 0, 0, 0, 0], flat = [0, 0, 0, 0, 0, 0], E = [0, 0, 0, 0, 0, 0], races = U.boss.races, kp = {}, km = {}, kpo = {}, kmo = {}, res = {}, ail = {};
  let chain = 0, chainX = 0;
  let lb = 0, evade = 0, taunt = 0, dw = null, more = 0, mpCost = 0, mpTurn = 0;
  const add = f => {
    if (!f || (f.req && !mayU(U, f.req)) || (f.cond && condTest(f.cond)(facts) !== true)) return;
    if (f.pct) for (let i = 0; i < 6; i++) pct[i] += f.pct[i];
    if (f.boost) { const b = f.two ? two : one; for (let i = 0; i < 6; i++) b[i] += f.boost[i]; }
    if (f.flat) for (let i = 0; i < 6; i++) flat[i] += f.flat[i];
    if (f.kp) { const t = f.over ? kpo : kp; for (const r of races) if (f.kp[r]) t[r] = (t[r] || 0) + f.kp[r]; }
    if (f.km) { const t = f.over ? kmo : km; for (const r of races) if (f.km[r]) t[r] = (t[r] || 0) + f.km[r]; }
    if (f.res) for (const e in f.res) res[e] = (res[e] || 0) + f.res[e];
    if (f.ail) for (const a in f.ail) ail[a] = (ail[a] || 0) + f.ail[a];
    if (f.lb) lb += f.lb;
    if (f.chain) chain += f.chain;
    if (f.chainX) chainX += f.chainX;
    if (f.evade) evade += f.evade;
    if (f.taunt) taunt += f.taunt;
    if (f.mpCost) mpCost += f.mpCost;
    if (f.mpTurn) mpTurn += f.mpTurn;
    if (f.dw) dw = dw ? [...dw, ...f.dw] : f.dw;
    if (f.esper && sel[7] && (!f.esper[0] || f.esper[0].toLowerCase() === sel[7].name.toLowerCase())) more += f.esper[1];
  };
  for (const f of U.fx) add(f);
  if (U.gate && sel.some(x => x && U.gate.keys.has(x.k + x.id))) for (const f of U.gate.fx) add(f);
  const tens = new Set(); let once = null; // one of each Tenet counts, and one of each passive the game marks as not stacking
  const dupe = (x, i) => { const n = x.ns?.[i]; if (!n) return false; const k = `${n}#${i}`; if ((once ??= new Map()).has(n) && once.get(n) !== x) return true; if (once.get(n) === x && (once.get(k) || 0) >= 1) return true; once.set(n, x); once.set(k, 1); return false; };
  for (const x of items) { for (let i = 0; i < 6; i++) E[i] += x.st[i]; for (let j = 0; j < x.fx.length; j++) { const f = x.fx[j]; if (x.ten) { if (tens.has(f)) continue; tens.add(f); } if (x.ns && dupe(x, j)) continue; add(f); } }
  for (let i = 8; i < sel.length; i++) if (sel[i]) for (let j = 0; j < sel[i].fx.length; j++) if (!(sel[i].ns && dupe(sel[i], j))) add(sel[i].fx[j]);
  const v = sel[6], s = sel[7];
  if (v) for (const [f, w] of v.vfx) if (!w || whoFitsU(U, w)) add(f);
  if (s) for (const f of s.fx) add(f);
  if (weapons.length === 2 && (w1.th || w2.th || !dw || !(dw.includes('any') || (dw.includes(w1.type.toLowerCase()) && dw.includes(w2.type.toLowerCase()))))) return -1e9;
  const T = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 6; i++) T[i] = Math.max(1, (U.B[i] + (v ? v.st[i] : 0)) * (1 + Math.min(U.cap || 400, pct[i]) / 100) + E[i] * (1 + (Math.min(CAP_ONE, one[i]) + Math.min(CAP_TWO, two[i])) / 100) + flat[i] + (s ? Math.floor(s.st[i] * (100 + Math.min(CAP_ESPER, more)) / 10000) : 0));
  const cap = 4 + Math.min(200, chain) / 100 + chainX / 100, pb = U.pb || {}, wimp = weapons.length && U.wimp ? 1 + weapons.reduce((n, w) => n + (U.wimp[w.type.toLowerCase()] || 0), 0) / weapons.length / 100 : 1;
  const lbx = (U.dw2 ? 0.15 : 1) * (Math.min(CAP_LB, lb) + (pb.lb || 0)) / 100, vr = weapons.length === 2 ? (w1.vr + w2.vr) / 2 : w1 ? w1.vr : 1;
  if (out) { out.chain = cap; out.wimp = wimp; out.vr = vr; out.T = T; out.pct = pct; out.kp = kp; out.km = km; out.lb = lb; out.evade = evade; out.taunt = taunt; out.ail = ail; out.mpCost = mpCost; out.mpTurn = mpTurn; }
  const ln = Math.log, kill = (k, ko) => (races.length ? 1 + races.reduce((n, r) => n + Math.min(CAP_KILL, k[r] || 0) + Math.min(CAP_KILL_OVER, ko[r] || 0), 0) / races.length / 100 : 1);
  const elMod = els => { if (!els.size) return 1; let n = 0; for (const e of els) n += Math.min(100, U.boss.res[e] || 0) - (U.imp[e] || 0); return Math.max(0.05, 1 - n / els.size / 100); };
  const ailScore = (baseAils, w) => { const list = U.boss.ails?.length ? U.boss.ails : baseAils; if (!list.length) return 0; const wt = U.boss.ails?.length ? Math.max(w, 0.75) : w; let s = 0, full = 0; for (const a of list) { const v = Math.min(100, (U.ail?.[a] || 0) + (ail[a] || 0)); s += v / 100; if (v >= 100) full++; } return wt * (s / list.length + 0.2 * (full / list.length)); };
  const mpEff = -ln(1 - Math.min(CAP_MP_COST, mpCost) / 100) * 0.25 + ln(1 + mpTurn / 10) * 0.15;
  // Team Lab: the least HP asked for. Every step below it costs far more than damage can win back, so a set only stays under it when nothing reaches it
  const low = U.hpMin && T[HP] < U.hpMin ? 8 * ln(U.hpMin / T[HP]) : 0;
  const sturdy = 0.1 * ln(T[HP]) + 0.05 * ln(T[DEF]) + 0.05 * ln(T[SPR]);
  // Team Lab, prepared sets: the turn simulator's own formula, with the buffs up when the unit fires (tools/lab-sets.mjs)
  if (U.goal) {
    const g = U.goal, i = U.job === 'M' ? MAG : ATK, k = U.job === 'M' ? km : kp, ko = U.job === 'M' ? kmo : kpo, imp = weapons.length ? weapons.reduce((n, w) => n + (g.imp[w.type.toLowerCase()] || 0), 0) / weapons.length : 0;
    const cc = Math.min(8, Math.max(4, cap)) - 4, ci = Math.min(3, Math.floor(cc)), ch = g.at[ci] + (g.at[ci + 1] - g.at[ci]) * (cc - ci); // the chain this cap really reaches
    const statAdd = g.statPct != null ? U.B[i] * g.statPct / 100 : g.stat;
    const d = (T[i] + statAdd) ** 2 * vr * ch * (1 + (Math.min(CAP_LB, lb) + g.lb) / 100) * (1 + imp / 100) * races.reduce((n, r) => n + 1 + (Math.min(CAP_KILL, k[r] || 0) + Math.min(CAP_KILL_OVER, ko[r] || 0) + (g.kill[r] || 0)) / 100, 0) / Math.max(1, races.length);
    if (out) out.dmg = d;
    return ln(d) + 0.1 * sturdy + 0.01 * ln(T[MP]) - low;
  }
  switch (U.job) {
    case 'P': {
      const els = new Set(U.els); for (const x of [w1, w2]) if (x) for (const e of x.el) els.add(e);
      const f = elMod(els);
      const A = T[ATK] + U.B[ATK] * (pb.atk || 0) / 100;
      let a = A * A;
      if (weapons.length === 2 && U.dw2) { const b = 1 + (Math.min(CAP_ONE, one[ATK]) + Math.min(CAP_TWO, two[ATK])) / 100; a = (A - w2.st[ATK] * b) ** 2 + (A - w1.st[ATK] * b) ** 2; }
      const d = a * kill(kp, kpo) * f * vr * cap * wimp * (1 + lbx);
      if (out) out.dmg = d;
      return ln(d) + sturdy - low;
    }
    case 'M': { const f = elMod(new Set(U.els)), d = (T[MAG] + U.B[MAG] * (pb.mag || 0) / 100) ** 2 * kill(km, kmo) * f * cap * wimp * (1 + lbx); if (out) out.dmg = d; return ln(d) + sturdy + 0.03 * ln(T[MP]) - low; }
    case 'H': return 1.2 * ln(T[SPR] * 0.5 + T[MAG] * 0.1) + 0.45 * ln(T[HP]) + 0.2 * ln(T[DEF]) + 0.15 * ln(T[MP]) + mpEff + ailScore(CAST_AILS, 0.4) - low;
    case 'T': case 'W': {
      const main = U.job === 'T' ? DEF : SPR, off = U.job === 'T' ? SPR : DEF;
      let r = 0; for (const e of U.boss.els) r += 1 - Math.min(90, (U.res[e] || 0) + (res[e] || 0)) / 100;
      const ev = U.job === 'T' ? 0.4 * Math.min(100, evade) / 100 + (evade >= 100 ? 0.5 : 0) : 0.1 * Math.min(100, evade) / 100;
      const dr = (U.job === 'T' ? 0.2 : 0.15) * Math.min(100, Math.max(0, taunt)) / 100 + (taunt >= 100 ? (U.job === 'T' ? 0.3 : 0.2) : 0);
      return ln(T[HP]) + ln(T[main]) + 0.3 * ln(T[off]) - (U.boss.els.length ? 0.6 * ln(Math.max(0.1, r / U.boss.els.length)) : 0) + ev + dr + ailScore(KEY_AILS, 0.35) + 0.3 * mpEff - low;
    }
    default: return ln(T[HP]) + 0.5 * ln(T[DEF]) + 0.5 * ln(T[SPR]) + 0.3 * ln(T[MP]) + mpEff + ailScore(CAST_AILS, 0.35) - low;
  }
}
const noOff = s => { const x = s.slice(); x[1] = null; return x; };
const WEAR = x => x.facts ??= { type: x.type, twoHanded: x.th, el: x.el };
// a bonus only some units get (U.may: partyrules.js reqOk for this unit)
const mayU = (U, r) => { const m = (U.mayOf ??= new Map()); if (!m.has(r)) m.set(r, U.may ? U.may(r) === true : false); return m.get(r); };
const whoFitsU = (U, w) => { const m = (U.who ??= new Map()); if (!m.has(w)) m.set(w, whoFits(w, U.u, U.cats)); return m.get(w); };

/* ---------- the search: several starts (each kind of weapon, a shield, two weapons), every slot improved in turn ---------- */
// lists: { weapon, shield, head, body, acc, mat, vc, es } of pieces this unit may wear; left(x) -> how many are free
// It gives the page a turn every 40 ms, so a phone stays usable while it works.
export async function bestGear(U, lists, left, nMat) {
  let turn = performance.now();
  const rest = async () => { if (performance.now() - turn > 40) { await new Promise(r => setTimeout(r)); turn = performance.now(); } };
  const n = SLOT.mat + nMat, order = [...Array(n).keys()];
  const listFor = (L, i) => (i === 0 ? L.weapon : i === 1 ? L.off : i === 2 ? L.head : i === 3 ? L.body : i < 6 ? L.acc : i === 6 ? L.vc : i === 7 ? L.es : U.ex && i === n - 1 ? L.ex : L.mat);
  const fits = (sel, i, x) => { let same = 0; for (let j = 0; j < n; j++) { const y = sel[j]; if (j === i || !y) continue; if (y === x) same++; else if (x.uq && y.uq === x.uq) return false; } return !(same && x.uq) && same < left(x); };
  const tryAll = (sel, i, list, v0) => { // the best piece for one slot, all others as they are
    const was = sel[i]; let best = was, bv = v0, drop = false;
    for (const x of list) {
      if (x === was || !fits(sel, i, x)) continue;
      sel[i] = x;
      let v = evalGear(U, sel), d = false;
      if (i === 0 && sel[1]) { const o = sel[1]; sel[1] = null; const v2 = evalGear(U, sel); sel[1] = o; if (v2 > v) { v = v2; d = true; } } // a two-handed weapon instead of two
      if (v > bv + 1e-9) { bv = v; best = x; drop = d; }
    }
    if (i === 1 && was) { sel[1] = null; const v = evalGear(U, sel); if (v > bv + 1e-9) { bv = v; best = null; } }
    sel[i] = best; if (drop) sel[1] = null;
    return bv;
  };
  const climb = (sel, L, passes) => {
    let v = evalGear(U, sel);
    for (let p = 0; p < passes; p++) { const was = v; for (const i of order) v = tryAll(sel, i, listFor(L, i), v); if (v <= was + 1e-9) break; }
    return v;
  };
  const free = Object.fromEntries(Object.entries(lists).map(([k, l]) => [k, l.filter(x => left(x) > 0)]));
  const empty = () => Array(n).fill(null);
  const rank = (sel, i, list, k) => { const was = sel[i], r = []; for (const x of list) { if (!fits(sel, i, x)) continue; sel[i] = x; r.push([evalGear(U, sel), x]); } sel[i] = was; return r.sort((a, b) => b[0] - a[0]).slice(0, k).map(x => x[1]); };
  // the pieces worth looking at, given the weapons held
  const short = (sel, k) => ({ weapon: rank(noOff(sel), 0, free.weapon, k), off: [...rank(sel, 1, free.shield, 6), ...(sel[1] && sel[1].at !== 'shield' ? rank(sel, 1, oneHand, k) : [])],
    head: rank(sel, 2, free.head, k), body: rank(sel, 3, free.body, k), acc: rank(sel, 4, free.acc, k), vc: rank(sel, 6, free.vc, k), es: free.es, ex: free.ex || [], mat: nMat ? rank(sel, 8, free.mat, k) : [] });
  const oneHand = free.weapon.filter(x => !x.th);

  const starts = [];
  const slotOf = x => (x.k === 'm' ? 8 : x.at === 'head' ? 2 : x.at === 'body' ? 3 : 4);
  const start = (w1, w2, extra) => { const s = empty(); s[0] = w1 || null; s[1] = w2 || null; if (extra) s[slotOf(extra)] = extra; if (evalGear(U, s) > -1e8) starts.push(s); };
  const single = rank(empty(), 0, free.weapon, free.weapon.length), types = new Map();
  for (const x of single) { const k = `${x.type}${x.th ? 2 : 1}`; if (!types.has(k)) types.set(k, x); }
  for (const x of types.values()) start(x);
  if (!single.length) start(null);
  const shield = rank(empty(), 1, free.shield, 1)[0], first1 = single.find(x => !x.th);
  if (shield) start(first1, shield);
  // two weapons: with the unit's own dual wield, or with a piece that gives it: an accessory, a materia, a headband, or one of
  // the weapons itself (Excalibur (FF Type-0), Sasuke's Katana: never tried until 2026-12-18). Some only allow two of a kind
  const ones = single.filter(x => !x.th), dwOf = fx => fx.flatMap(f => (f?.dw && (!f.req || mayU(U, f.req)) ? f.dw : [])), may = (dw, x) => dw.includes('any') || dw.includes(x.type.toLowerCase());
  const pairs = (dw, g) => {
    const l = ones.filter(x => may(dw, x)), by = new Map();
    for (const x of l) if ((by.get(x.type)?.length || 0) < 2) (by.get(x.type) || by.set(x.type, []).get(x.type)).push(x);
    if (l[0]) start(l[0], left(l[0]) > 1 ? l[0] : l[1], g);
    for (const t of by.values()) if (t[0] !== l[0]) start(t[0], left(t[0]) > 1 ? t[0] : t[1], g);
  };
  const own = dwOf(U.fx);
  if (own.length) pairs(own, null);
  if (!own.includes('any')) {
    const worth = x => { const s = empty(); s[slotOf(x)] = x; return evalGear(U, s); };
    const givers = [...free.acc, ...free.head, ...free.body, ...(nMat ? free.mat : [])].filter(x => dwOf(x.fx).length).map(x => [worth(x), x]).sort((x, y) => y[0] - x[0]).map(x => x[1]);
    for (const g of [...givers.filter(x => dwOf(x.fx).includes('any')).slice(0, 2), ...givers.filter(x => !dwOf(x.fx).includes('any')).slice(0, 2)]) pairs(dwOf(g.fx), g);
    for (const g of ones.filter(x => dwOf(x.fx).length).slice(0, 4)) { const dw = dwOf(g.fx), o = ones.find(x => may(dw, x) && (x !== g || left(g) > 1)); if (o && may(dw, g)) { start(o, g); start(g, o); } }
  }
  if (!starts.length) starts.push(empty());
  let tried = [];
  for (const s of starts) { tried.push({ s, v: climb(s, short(s, 14), 3) }); await rest(); }
  tried = tried.sort((a, b) => b.v - a.v).slice(0, 3);
  let top = null;
  for (const t of tried) {
    let v = climb(t.s, short(t.s, 45), 4);
    // every piece once more against the finished set, so a piece that only works together with the others isn't missed
    v = climb(t.s, { ...free, off: [...free.shield, ...oneHand] }, 3);
    if (!top || v > top.v) top = { s: t.s, v };
    await rest();
  }
  // two slots at once: some pairs only pay together (a weapon kind and the materia that boosts it), and one at a time never finds
  // them (trying every pair of good pieces found sets up to 9% better, 2026-12-17)
  const PAIR = 36;
  for (let round = 0; round < 3; round++) {
    const s = top.s, was = top.v, near = order.map(i => (i === 7 ? [] : i === 1 ? [null, ...rank(s, 1, [...free.shield, ...oneHand], PAIR)] : rank(s, i, listFor(free, i), PAIR)));
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { await rest(); for (const a of near[i]) for (const b of near[j]) {
      const p = s[i], q = s[j];
      if ((a === p && b === q) || !a) continue;
      s[j] = null; if (!fits(s, i, a)) { s[j] = q; continue; }
      s[i] = a; if (b && !fits(s, j, b)) { s[i] = p; s[j] = q; continue; }
      s[j] = b;
      const v = evalGear(U, s);
      if (v > top.v + 1e-9) top.v = v; else { s[i] = p; s[j] = q; }
    } }
    if (top.v <= was + 1e-9) break;
    top.v = climb(s, { ...free, off: [...free.shield, ...oneHand] }, 2);
  }
  let more = {};
  if (U.job === 'P' || U.job === 'M') { more = await runnersUp(); const w = more.weapons[0]; if (w?.d > .5 && evalGear(U, w.sel) > top.v) { top = { s: w.sel, v: evalGear(U, w.sel) }; more = await runnersUp(); } } // the search missed a better weapon: take it
  return { sel: top.s, score: top.v, ...more };

  // Team Lab: what else would work. weapons: the best set around every other kind of weapon; slots: the next pieces for each slot,
  // the rest as chosen. d: damage against the chosen set, in %
  async function runnersUp() {
    const best = {}; evalGear(U, top.s, best);
    const rel = s => { const o = {}; return evalGear(U, s, o) > -1e8 ? (o.dmg / best.dmg - 1) * 100 : null; };
    const names = s => [s[0], s[1]?.at === 'shield' ? null : s[1]].filter(Boolean), seen = new Set([names(top.s).map(x => x.id).sort().join()]), weapons = [];
    for (const key of new Set(single.map(x => `${x.type}|${x.th ? 2 : 1}`))) {
      const [type, th] = key.split('|'), kind = single.filter(x => x.type === type && (x.th ? '2' : '1') === th).slice(0, 10);
      const from = [top.s.slice()]; // two of the kind if the set can hold two, and one alone
      if (th === '1' && top.s[1] && top.s[1].at !== 'shield') { from[0][0] = kind[0]; from[0][1] = left(kind[0]) > 1 ? kind[0] : kind[1] || null; } else { from[0][0] = kind[0]; from[0][1] = null; }
      if (th === '1' && own.length && !from[0][1]) { const s = top.s.slice(); s[0] = kind[0]; s[1] = left(kind[0]) > 1 ? kind[0] : kind[1] || null; from.push(s); }
      let win = null;
      for (const s of from) {
        if (!(evalGear(U, s) > -1e8)) continue;
        const two = s[1] && s[1].at !== 'shield', L = { ...short(s, 14), weapon: kind, off: two ? kind : [] };
        const v = climb(s, L, 3); await rest();
        if (!win || v > win.v) win = { s, v };
      }
      if (!win) continue;
      const w = names(win.s), id = w.map(x => x.id).sort().join(); if (seen.has(id)) continue; seen.add(id);
      weapons.push({ w: w.map(x => x.id), names: w.map(x => x.name), type, d: rel(win.s), sel: win.s });
    }
    weapons.sort((a, b) => b.d - a.d);
    const alts = {};
    for (const i of order) { if (!top.s[i] || i === 7) continue;
      alts[i] = rank(top.s, i, i === 1 ? (top.s[1].at === 'shield' ? free.shield : oneHand) : listFor(free, i), 4).filter(x => x !== top.s[i]).slice(0, 2).map(x => { const s = top.s.slice(); s[i] = x; return { k: x.k, id: x.id, name: x.name, d: rel(s) }; }).filter(x => x.d != null); }
    return { weapons: weapons.slice(0, 5), alts, facts: best };
  }
}

/* ---------- an empty left hand, explained (asked 2026-12-18: "is it that I don't have a shield or a weapon for it?") ---------- */
// own: the pool is what the reader owns. -> words, or null when something is in it
export function leftHandWhy(U, sel, lists, left, own) {
  const w = sel[0]; if (sel[1] || !w) return null;
  if (w.th) return `Empty: ${w.name} is two-handed, so it takes both hands.`;
  const worn = [...sel.slice(0, 6), ...sel.slice(8)].filter(Boolean), facts = { weapons: [WEAR(w)], shield: false, items: worn.filter(x => x.k === 'e') }, at = U.job === 'M' ? MAG : U.job === 'H' || U.job === 'W' ? SPR : U.job === 'P' ? ATK : DEF;
  const fx = [...U.fx, ...worn.flatMap(x => x.fx), ...(sel[6]?.vfx || []).filter(([, who]) => !who || whoFitsU(U, who)).map(([f]) => f), ...(sel[7]?.fx || [])];
  const alone = fx.filter(f => f?.boost && (!f.req || mayU(U, f.req)) && /single/.test(f.cond || '') && condTest(f.cond)(facts) === true).reduce((n, f) => n + f.boost[at], 0);
  if (alone > 0) return `Empty on purpose: one weapon with nothing in the other hand gives +${Math.min(CAP_ONE, alone)}% ${STAT6[at]} from equipment, which beats a shield or a second weapon here.`;
  const shields = lists.shield.filter(x => left(x) > 0), can = U.shields, two = [...U.fx, ...[...lists.weapon, ...lists.acc, ...lists.head, ...lists.mat].filter(x => left(x) > 0).flatMap(x => x.fx)].some(f => f?.dw && (!f.req || mayU(U, f.req)));
  const a = !can ? `${U.u.name} can't hold shields` : shields.length ? null : own ? 'you have no shield free for it' : 'no shield fits';
  const b = two ? null : own ? 'nothing you own lets it hold two weapons (Genji Glove or the Dual Wield materia would)' : 'nothing lets it hold two weapons';
  return a && b ? `Empty: ${a}, and ${b}.` : 'Empty: every shield or second weapon it could hold makes the set weaker, because of what it would have to give up.';
}

/* ---------- a chosen set as a build (copies.js: eq, mat, es, vc) ---------- */
export function toBuild(sel, job, name = 'Auto-pick') {
  const b = { n: name, job, eq: {} };
  ['1', '2', '3', '4', '5', '6'].forEach((s, i) => { if (sel[i]) b.eq[s] = sel[i].id; });
  const mat = sel.slice(8).filter(Boolean).map(x => x.id);
  if (mat.length) b.mat = mat;
  if (sel[7]) b.es = { id: sel[7].id, r: sel[7].r, ...(sel[7].lv ? { lv: sel[7].lv } : {}), board: sel[7].board };
  if (sel[6]) { b.vc = sel[6].id; if (sel[6].lv) b.vclv = sel[6].lv; }
  return b;
}
export { STAT6 };
