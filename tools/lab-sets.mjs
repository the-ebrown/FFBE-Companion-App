// lab-sets.mjs (Team Lab): the Turn planner's prepared gear sets and pull list, chosen from the whole game, never from a save.
//   node tools/lab-sets.mjs [processes] [only this set]   then lab-plans.mjs and lab-plans-share.mjs for the turns
// Sets (data/lab/presets.json, gear): sig = everything with a known source but Celestite gear, free = no trust rewards but the party's own,
// best = with Celestite gear. pulls.json: { race: { any|race: { order, each: [{ id, g: % more damage in the first full burst, put: [[item, TMR|STMR, crafted, who, instead of, % for them]] }] } }, units: { id: { n, b: [[banner, name, share %, cost]], s } } }
import fs from 'node:fs';
import path from 'node:path';
import { fork } from 'node:child_process';
import { load, app, member, ctx, GAME } from './lab-node.mjs';
const D = path.join(GAME, 'data', 'lab'), read = f => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8')), K = read('kits.json');
const RN = ['Beasts', 'Avians', 'Aquatics', 'Demons', 'Humans', 'Machinas', 'Dragons', 'Fairies', 'Insects', 'Stones', 'Plants', 'Reapers'], MODE = { sig: 'all', free: 'free', best: 'cow' };
const { store } = await app('core.js'); store.set('source', 'offline');
const { pickGear, poolOf, needsPull } = await app('gearview.js'), { evalGear } = await app('gearpick.js'), { gearOf } = await app('lab-gearof.js'), { canWear } = await app('boxunit.js');
const TY = ['Short Sword', 'Sword', 'Great Sword', 'Katana', 'Staff', 'Rod', 'Bow', 'Axe', 'Hammer', 'Spear', 'Instrument', 'Whip', 'Throwing Weapon', 'Gun', 'Mace', 'Fist Weapon'];
// what is up when each unit fires: averages over its hits, weighted by damage; probed with the simulator, so it can't drift from it
const { simulate } = await app('lab-sim.js');
function goals(plan, gear, races) {
  const go = {}, run = (r, wt) => simulate(K, K.order, plan, wt ? Object.fromEntries(K.order.map(u => [u, { ...gear[u], wt: [wt] }])) : gear, r, 2000).log, avg = (log, u, f) => { let n = 0, w = 0; for (const l of log) { const h = l.hits[u]; if (h?.d) { n += f(h) * h.d; w += h.d; } } return w ? n / w : 0; };
  const base = run(races[0]), byR = races.map(r => run(r)), byW = TY.map((_, i) => run(races[0], i + 1));
  for (const u of K.order) { const e = gear[u].e; go[K.units[u].uid] = { at: [0, 1, 2, 3, 4].map(i => avg(base, u, h => h.at[i])), stat: 1007 * (2000 + avg(base, u, h => h.buff)) / 100, lb: 100 + avg(base, u, h => h.lb) - Math.min(300, e[1]) - 100, kill: Object.fromEntries(races.map((r, i) => [RN[r - 1], avg(byR[i], u, h => (h.kill - 1) * 100) - e[4][r - 1]])), imp: Object.fromEntries(TY.map((t, i) => [t.toLowerCase(), avg(byW[i], u, h => h.imp)])) }; }
  return go;
}
// The units worth pulling, best first: each brings one TMR and one STMR (and what is crafted from them); every reward goes to whoever gains
// most by wearing it in place of one piece, and the next unit is measured with the ones before it already in hand.
async function pullOrder(got, sets, r, ri, plan) {
  const all = await poolOf('all'), gear = await load('data/gear.json'), ub = await load('data/offline/unit-banners.json'), us = await load('data/offline/unit-sources.json'), W = read('ways.json');
  const reach = id => (id.startsWith('eo-') ? id.slice(3) : id), can = id => { const i = reach(id), f = i.slice(0, -2); return !!(ub[i] || us[i] || [3, 4, 5, 7].some(n => ub[`${f}0${n}`] || us[`${f}0${n}`])); };
  const units = new Map(), here = new Set(K.order.map(u => K.units[u].uid.slice(0, -2)));
  for (const it of [...all.e, ...all.m]) { if (!needsPull(it, all.C)) continue; const k = it.k + it.id, from = all.C[k] && !(it.how & 3) ? all.C[k] : k, d = await load(`data/items/${from}.json`); let t = (d?.get?.trust || []).map(x => [String(x.uid), x.unit, /super/i.test(x.kind) ? 'STMR' : 'TMR']);
    if (!t.length) t = (W[from] || []).filter(q => /Trust Master reward of/.test(q[0])).map(q => [q[1].split('/').pop(), q[0].replace(/^.* reward of /, ''), /^Super/.test(q[0]) ? 'STMR' : 'TMR']);
    for (const [uid, name, kind] of t) { if (here.has(uid.slice(0, -2)) || !can(uid)) continue; const f = uid.slice(0, -2), x = units.get(f) || { uid, name, items: [] }; if (+uid.slice(-2) > +x.uid.slice(-2)) { x.uid = uid; x.name = name; } x.items.push([it, kind, from === k ? 0 : 1]); units.set(f, x); } }
  // shares of the first full burst
  const log = simulate(K, K.order, plan, sets, ri, 2000).log, by = {}; for (const l of log.filter(l => l.t === 3)) for (const u in l.hits) by[u] = (by[u] || 0) + l.hits[u].d; const tot = Object.values(by).reduce((a, b) => a + b, 0);
  const team = [...got].map(([x, g]) => { const o = {}; evalGear(g.U, g.sel, o); return { u: x.unit, U: g.U, sel: g.sel.slice(), d0: o.dmg, d: o.dmg, w: (by[x.unit] || 0) / tot, id: x.id }; });
  for (const m of team) { m.f = await load(`data/units/${m.id}.json`); m.can = new Set(m.f.equip || []); m.ok = new Map(); }
  const o = {}, wears = (m, it) => { const k = it.k + it.id; if (!m.ok.has(k)) m.ok.set(k, (it.k === 'm' || m.can.has(it.type)) && canWear(gear[it.k][it.id], m.f)); return m.ok.get(k); };
  // the wearer's other pieces may change with it, among the 24 best free ones for each place that nobody else wears; pulled pieces stay on
  const free = await poolOf('free', { ownTrust: new Set(team.flatMap(m => (m.f.trust || []).map(t => t.key))) }), PL = [0, 1, 2, 3, 4, 5, 8, 9, 10, 11];
  for (const m of team) { const by2 = i => (i > 7 ? free.m : free.e.filter(x => (i < 2 ? x.at === 'weapon' : i === 2 ? x.at === 'head' : i === 3 ? x.at === 'body' : x.at === 'acc'))).filter(x => wears(m, x)); m.list = Object.fromEntries(PL.map(i => [i, by2(i).map(x => { const s = m.sel.slice(); s[i] = x; if (i === 0 && x.th) s[1] = null; return [evalGear(m.U, s), x]; }).filter(x => x[0] > -1e8).sort((a, b) => b[0] - a[0]).slice(0, 24).map(x => x[1])])); }
  const clash = (s, i, x) => s.some((q, j) => q && j !== i && ((x.uq && q.uq === x.uq) || (q.k === x.k && q.id === x.id)));
  const settle = (state, mi, t, lock) => { const m = state[mi], taken = new Set(state.flatMap((q, j) => (j === mi ? [] : q.sel.filter(x => x && 'em'.includes(x.k)).map(x => x.k + x.id)))); let v = evalGear(m.U, t), s = t;
    for (let n = 0; n < 3; n++) { let moved = false; for (const i of PL) { if (!s[i] || lock.has(s[i])) continue; for (const x of m.list[i]) { if (x === s[i] || taken.has(x.k + x.id) || clash(s, i, x) || (i < 2 && s[1] && x.th)) continue; const q = s.slice(); q[i] = x; const w = evalGear(m.U, q); if (w > v + 1e-9) { v = w; s = q; moved = true; } } } if (!moved) break; } return s; };
  const place = (state, it) => { let win = null; state.forEach((m, mi) => { if (!wears(m, it)) return; const at = it.k === 'm' ? [8, 9, 10, 11] : it.at === 'weapon' ? [0, 1] : it.at === 'shield' ? [1] : it.at === 'head' ? [2] : it.at === 'body' ? [3] : [4, 5];
    for (const i of at) { const s = m.sel.slice(); if (s.some((q, j) => q && j !== i && ((it.uq && q.uq === it.uq) || (it.k === 'm' && q.k === 'm' && q.id === it.id)))) continue; const old = s[i]; s[i] = it;
      for (const t of i === 0 && s[1] ? [s, s.map((q, j) => (j === 1 ? null : q))] : [s]) { if (!(evalGear(m.U, t, o) > -1e8)) continue; if (o.dmg / m.d < .93) continue; const lock = new Set([...(m.lock || []), it]), f = settle(state, mi, t, lock); evalGear(m.U, f, o); const g = m.w * (o.dmg - m.d) / m.d0; if (g > 0.0005 && (!win || g > win.g)) win = { g, mi, t: f, d: o.dmg, old, lock, p: o.dmg / m.d - 1 }; } } }); return win; };
  // one unit's rewards, in the better of the two orders (a crafted form and the reward it uses up count as one)
  const add = (state, x) => { let best = null; for (const l of [x.items, x.items.slice().reverse()]) { let st = state.slice(), g = 0; const used = new Set(), put = []; for (const kind of [...new Set(l.map(i => i[1]))]) { let win = null; for (const [it, kd, c] of l) if (kd === kind && !used.has(it)) { const w = place(st, it); if (w && (!win || w.g > win.g)) win = { ...w, it, kd, c }; } if (!win) continue; st[win.mi] = { ...st[win.mi], sel: win.t, d: win.d, lock: win.lock }; g += win.g; used.add(win.it); put.push([win.it.k + win.it.id, win.kd, win.c, st[win.mi].u, win.old ? win.old.k + win.old.id : null, +(win.p * 100).toFixed(1)]); } if (g && (!best || g > best.g)) best = { g, st, put }; } return best; };
  const each = [...units.values()].map(x => ({ x, b: add(team, x) })).filter(y => y.b).sort((a, b) => b.b.g - a.b.g), order = []; let state = team, left = each.slice(0, 60).map(y => y.x);
  for (let n = 0; n < 10; n++) { let best = null; for (const x of left) { const b = add(state, x); if (b && (!best || b.g > best.b.g)) best = { x, b }; } if (!best || best.b.g < .002) break; state = best.b.st; left = left.filter(x => x !== best.x); order.push({ id: best.x.uid, g: +(best.b.g * 100).toFixed(1), put: best.b.put }); }
  return { order, each: each.slice(0, 30).map(y => ({ id: y.x.uid, g: +(y.b.g * 100).toFixed(1), put: y.b.put })), names: Object.fromEntries([...units.values()].map(x => [x.uid, x.name])) };
}
if (process.send) {
  const P0 = read('presets.json');
  const gear = await load('data/gear.json');
  process.on('message', async ({ m, r }) => {
    const ri = r === 'any' ? 0 : K.races.indexOf(r) + 1, list = K.order.map(u => Object.assign(member(K.units[u].uid), { job: K.units[u].mag ? 'M' : 'P', unit: u }));
    const opt = { mode: MODE[m], lead: K.units.Rhus.uid, ctx, goal: goals(P0.plans.six[m === 'free' && !P0.plans.six.free ? 'sig' : m][r], P0.gear[m][r], ri ? [ri] : RN.map((_, i) => i + 1)), ev: { res: {}, els: [], races: ri ? [RN[ri - 1]] : [] }, friend: null, copyOf: () => ({ f: 'NV+', lv: 130, ex: 3, full: 1 }) }, got = await pickGear(list, opt);
    // a second copy of each unit (Daisy#2) chooses from what the six left
    const taken = new Map(); for (const [, g] of got) for (const x of g.sel) if (x) taken.set(x.k + x.id, (taken.get(x.k + x.id) || 0) + 1);
    const got2 = await pickGear(K.order.map(u => Object.assign(member(K.units[u].uid), { job: K.units[u].mag ? 'M' : 'P', unit: `${u}#2` })), { ...opt, taken });
    const out = {}; for (const [x, g] of [...got, ...got2]) { const { n, ...b } = g.build; out[x.unit] = await gearOf({ id: x.id, builds: [b], b: 0 }, !!K.units[x.unit.split('#')[0]].mag); }
    process.send({ m, r, out, pulls: m === 'free' ? await pullOrder(got, out, r, ri, P0.plans.six.free?.[r] || P0.plans.six.sig[r]) : null });
  });
  process.send('ready');
} else {
  const only = process.argv[3], races = ['any', ...K.races], jobs = Object.keys(MODE).filter(m => !only || m === only).flatMap(m => races.map(r => ({ m, r }))), P = read('presets.json'), gear = { sig: {}, free: {}, best: {}, ...(only ? P.gear : {}) }, pull = {}, total = jobs.length; let done = 0;
  await new Promise(end => { const n = Math.min(+process.argv[2] || 9, total); let live = n; for (let i = 0; i < n; i++) { const c = fork(import.meta.filename, []); c.on('exit', code => { if (code) { console.error('a set could not be made'); process.exit(1); } }); const next = () => { const j = jobs.shift(); if (j) c.send(j); else { c.kill(); if (!--live) end(); } };
    c.on('message', x => { if (x !== 'ready') { gear[x.m][x.r] = x.out; if (x.m === 'free') pull[x.r] = x.pulls; console.log(`${++done}/${total} ${x.m} ${x.r}: ${Object.entries(x.out).map(([u, g]) => `${u} ${g.e[0]}`).join(', ')}`); } next(); }); } });
  // where each of those units can be had: the banners with the best share, and the first other source
  const ub = await load('data/offline/unit-banners.json'), us = await load('data/offline/unit-sources.json'), bi = (await load('data/offline/banners-index.json')).rows, units = {};
  for (const r in pull) for (const x of [...pull[r].order, ...pull[r].each]) if (!units[x.id]) { const ids = [x.id, ...[3, 4, 5, 7].map(n => `${x.id.slice(0, -2)}0${n}`)]; units[x.id] = { n: pull[r].names[x.id], b: ids.flatMap(i => ub[i] || []).filter(b => bi[b[0]]).sort((a, b) => b[1] - a[1]).filter((b, i, l) => l.findIndex(c => c[0] === b[0]) === i).filter((b, i, l) => l.findIndex(c => /Lapis/.test(bi[c[0]][6]) === /Lapis/.test(bi[b[0]][6])) === i).map(b => [b[0], bi[b[0]][0], +(b[1] * 100).toFixed(1), bi[b[0]][6]]), s: ids.flatMap(i => us[i] || []).slice(0, 2).map(q => `${q[1]}: ${q[2]}`) }; }
  P.gear = Object.fromEntries(Object.entries(gear).map(([m, g]) => [m, Object.fromEntries(races.map(r => [r, Object.fromEntries([...K.order, ...K.order.map(u => `${u}#2`)].map(u => [u, g[r][u]]))]))])); P.mp = 1;
  for (const t in P.plans) P.plans[t].free ??= JSON.parse(JSON.stringify(P.plans[t].sig));
  fs.writeFileSync(path.join(D, 'presets.json'), JSON.stringify(P)); fs.writeFileSync(path.join(D, 'pulls.json'), JSON.stringify({ race: Object.fromEntries(races.map(r => [r, { order: pull[r].order, each: pull[r].each }])), units }));
  console.log('sizes', fs.statSync(path.join(D, 'presets.json')).size, fs.statSync(path.join(D, 'pulls.json')).size);
}
