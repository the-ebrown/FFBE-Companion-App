// lab-plans.mjs (Team Lab): searches for the plans the turn planner opens with (data/lab/presets.json), for the three known teams, both
// gear sets and every race, starting from what is there and from nothing. A plan is replaced only by a legal one that is worth more.
//   node tools/lab-plans.mjs [seconds a search] [processes]
import fs from 'node:fs';
import path from 'node:path';
import { fork } from 'node:child_process';
import { findTurns, worth, slotsIn } from '../site/app/lab-sim.js';
const D = path.resolve(import.meta.dirname, '../site/games/ffbe/data/lab'), read = f => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'));
const K = read('kits.json'), P = read('presets.json'), ORDER = { six: K.order, core: ['R&L', 'Daisy', 'Rhus', 'Taivas', 'Lasswell'], swing: ['R&L', 'Daisy', 'Rhus', 'Lasswell', 'Fina'] };
const full = (p, o) => Object.keys(p).every(t => o.every(u => !Array.isArray(p[t][u]) || p[t][u].length >= Math.min(3, slotsIn(K, u, p, +t))));
if (process.send) {
  process.on('message', async ({ t, m, r, secs, from }) => {
    const o = ORDER[t], g = P.gear[m][r], race = r === 'any' ? 0 : K.races.indexOf(r) + 1;
    let best = null;
    for (const [i, start] of [from, null, null].entries()) { const x = await findTurns(K, o, g, race, 2000, { turns: 8, ms: secs * 1000, seed: 11 + i * 7, start }); if (!x.bad.length && full(x.plan, o) && (!best || x.v > best.v)) best = x;
      if (best && i === 2) { const y = await findTurns(K, o, g, race, 2000, { turns: 8, ms: secs * 700, seed: 99, start: best.plan }); if (!y.bad.length && full(y.plan, o) && y.v > best.v) best = y; } }
    process.send({ t, m, r, best });
  });
} else {
  const secs = +process.argv[2] || 12, n = +process.argv[3] || 6, races = ['any', ...K.races], jobs = [];
  const anyBest = {};
  for (const r of races) for (const t of process.argv[4] ? [process.argv[4]] : ['core', 'swing', 'six']) for (const m of ['best', 'sig', 'free']) jobs.push({ t, m, r, secs });
  let done = 0, won = 0; const total = jobs.length;
  const next = c => { const j = jobs.shift(); if (!j) return c.kill(); j.from = anyBest[j.t + j.m] && worth(K, ORDER[j.t], anyBest[j.t + j.m], P.gear[j.m][j.r], j.r === 'any' ? 0 : K.races.indexOf(j.r) + 1, 2000).v > worth(K, ORDER[j.t], P.plans[j.t][j.m][j.r], P.gear[j.m][j.r], j.r === 'any' ? 0 : K.races.indexOf(j.r) + 1, 2000).v ? anyBest[j.t + j.m] : P.plans[j.t][j.m][j.r]; c.send(j); };
  for (let i = 0; i < n; i++) { const c = fork(import.meta.filename, [], { execArgv: [] }); c.on('message', ({ t, m, r, best }) => {
    const race = r === 'any' ? 0 : K.races.indexOf(r) + 1, B3 = o => (o.tot[2] / 1e15).toFixed(0), was = worth(K, ORDER[t], P.plans[t][m][r], P.gear[m][r], race, 2000), sum = l => l.reduce((a, b) => a + b, 0) / 1e15;
    if (best && best.v > was.v) { P.plans[t][m][r] = best.plan; won++; if (r === 'any') anyBest[t + m] = best.plan; }
    console.log(`${++done}/${total} ${t} ${m} ${r}: burst ${B3(was)} -> ${best ? B3(best) : '-'} Qa, ${best ? best.tot.map(x => (x / 1e15).toFixed(0)).join(' ') : ''}`);
    fs.writeFileSync(path.join(D, 'presets.new.json'), JSON.stringify(P));
    next(c); }); next(c); }
  process.on('exit', () => console.log(`${won} of ${total} plans improved; written to presets.new.json`));
}
