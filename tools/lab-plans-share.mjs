// lab-plans-share.mjs (Team Lab): second pass after lab-plans.mjs: tries every race's plan on every other race of the same team, tidied
// and briefly improved, and keeps the best legal one with every slot filled. Writes presets.json.   node tools/lab-plans-share.mjs [seconds]
import fs from 'node:fs';
import path from 'node:path';
import { findTurns, tidy, worth, slotsIn } from '../site/app/lab-sim.js';
const D = path.resolve(import.meta.dirname, '../site/games/ffbe/data/lab'), read = f => JSON.parse(fs.readFileSync(path.join(D, f), 'utf8')), secs = +process.argv[2] || 2;
const K = read('kits.json'), P = read('presets.new.json'), OLD = read('presets.json'), ORDER = { six: K.order, core: ['R&L', 'Daisy', 'Rhus', 'Taivas', 'Lasswell'], swing: ['R&L', 'Daisy', 'Rhus', 'Lasswell', 'Fina'] };
const full = (p, o) => Object.keys(p).every(t => o.every(u => !Array.isArray(p[t][u]) || p[t][u].length >= Math.min(3, slotsIn(K, u, p, +t)))), sum = l => l.reduce((a, b) => a + b, 0) / 1e15;
const N = JSON.parse(JSON.stringify(P)), problems = [];
for (const t of Object.keys(ORDER)) for (const m of ['best', 'sig', 'free']) {
  const all = ['best', 'sig', 'free'].flatMap(g => Object.values(P.plans[t][g])), line = [];
  for (const r of ['any', ...K.races]) {
    const o = ORDER[t], g = P.gear[m][r], race = r === 'any' ? 0 : K.races.indexOf(r) + 1, W = p => worth(K, o, p, g, race, 2000);
    let best = { plan: P.plans[t][m][r], ...W(P.plans[t][m][r]) }; const own = best;
    const take = x => { if (!x.bad.length && full(x.plan, o) && x.v > best.v) best = x; };
    const cand = all.map(p => ({ p, v: W(p).v })).sort((a, b) => b.v - a.v).slice(0, 6); for (const c of cand) take(tidy(K, o, c.p, g, race, 2000));
    for (const seed of [1, 2, 3]) take(await findTurns(K, o, g, race, 2000, { turns: 8, ms: secs * 1000, seed, start: best.plan }));
    N.plans[t][m][r] = best.plan; const now = W(best.plan), was = W(OLD.plans[t][m][r]); if (now.bad.length) problems.push([t, m, r, now.bad]); if (!full(best.plan, o)) problems.push([t, m, r, 'empty slots']);
    line.push(`${r} ${(was.tot[2] / 1e15).toFixed(0)}->${(now.tot[2] / 1e15).toFixed(0)}`);
  }
  console.log(t, m, line.join(', '));
}
console.log('problems', JSON.stringify(problems).slice(0, 800));
fs.writeFileSync(path.join(D, 'presets.json'), JSON.stringify(N)); fs.unlinkSync(path.join(D, 'presets.new.json'));
