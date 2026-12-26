// lab-team.mjs (Team Lab): the Turn planner's "Build me a team", without the page: the same search, to check what it finds.
//   node tools/lab-team.mjs [size 5|6] [need, e.g. T,H or -] [race 0-12] [time x, e.g. 0.3 for a quick run] [mine|none]
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
if (!isMainThread) {
  const { findTurns, worth } = await import('../site/app/lab-sim.js'), { shore } = await import('../site/app/lab-why.js');
  parentPort.on('message', async ({ K, order, gear, race, lead, o }) => { try { let r = await findTurns(K, order, gear, race, lead, o); if (o.shore && !r.bad.length) { const plan = shore(K, order, r.plan, gear, race, lead, o.goal).plan; r = { plan, ...worth(K, order, plan, gear, race, lead, o.goal) }; } parentPort.postMessage({ done: r }); } catch (e) { parentPort.postMessage({ error: String(e?.stack || e) }); } });
} else {
  const [size = '5', need = '-', race = '0', time = '1', from = 'mine'] = process.argv.slice(2);
  const { app, load } = await import('./lab-node.mjs'); (await app('core.js')).store.set('source', 'offline');
  const { bestTeams, leadsBy, doneOn } = await app('lab-team.js'), { leadOf, simulate } = await app('lab-sim.js'), { pickFor } = await app('lab-units.js'), { unitCats } = await app('stats.js');
  const K = await load('data/lab/kits.json'), P = await load('data/lab/presets.json'), IX = await load('data/lab/units-index.json'), fit = await load('data/lab/units-gear.json'), cats = await unitCats(), six = K.order.slice(), catOf = {};
  for (const i in IX) if (!IX[i].k) { K.units[i] = await load(`data/lab/units/${i}.json`); K.units[i].name = IX[i].n; }
  for (const u in K.units) catOf[u] = [...(cats(K.units[u].uid) || [])];
  const nm = u => K.units[u].name, rk = +race ? K.races[race - 1] : 'any', leads = leadsBy(K, (l, o) => leadOf(K, l, o, catOf));
  const crew = n => { const all = Array.from({ length: n }, () => new Worker(new URL(import.meta.url))), free = [...all], q = []; const next = () => { while (free.length && q.length) { const w = free.pop(), { msg, ok, no } = q.shift(); w.once('message', d => { free.push(w); d.error ? no(new Error(d.error)) : ok(d.done); next(); }); w.postMessage(msg); } }; return { do: msg => new Promise((ok, no) => { q.push({ msg, ok, no }); next(); }), end() { all.forEach(w => w.terminate()); } }; };
  const t0 = Date.now(); let said = '';
  const r = await bestTeams({ K, units: Object.keys(K.units), quick: u => P.gear.sig.any[u] || fit[u], size: +size, need: need === '-' ? [] : need.split(','), mine: from === 'mine' ? (+size === 6 ? six : ['R&L', 'Daisy', 'Rhus', 'Taivas', 'Lasswell']) : null, minePlan: from === 'mine' ? P.plans[+size === 6 ? 'six' : 'core'].sig[rk] : null, leads, pool: crew(6), race: +race, time: +time,
    step: (p, t) => { if (t !== said) console.log(`${Math.round((Date.now() - t0) / 1000)}s  ${said = t}`); },
    gearFor: async (order, jobs, lead) => { const got = {}; for (const u of order) if (P.gear.sig[rk][u] && !jobs[u]) got[u] = P.gear.sig[rk][u]; const rest = order.filter(u => !got[u]); return rest.length ? { ...got, ...await pickFor(K, order, rest, { set: 'sig', race: +race, leads: leadOf(K, lead, order, catOf), jobs, worn: got }) } : got; } });
  console.log(`\n${Math.round((Date.now() - t0) / 1000)}s, ${r.tried} parties and plans tried`);
  for (const x of r.list) { const d = doneOn(x.log); console.log(`\n${x.mine ? 'STARTING PARTY  ' : ''}burst ${(x.tot[2] / 1e15).toFixed(0)} Qa · 8 turns ${(x.tot.reduce((a, b) => a + b) / 1e15).toFixed(0)} Qa · worth ${(x.v / 1e15).toFixed(0)} · leader ${nm(x.lead)} · cover p ${d.T}/8 m ${d.W}/8 · heal ${d.H}/8`); for (const u of x.order) console.log(`   ${String(Math.round((x.log[2].hits[u]?.d || 0) / x.tot[2] * 100)).padStart(3)}%  ${nm(u)}${x.jobs[u] ? ' (supports)' : ''}`); }
  process.exit();
}
