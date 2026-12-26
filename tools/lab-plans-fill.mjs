// lab-plans-fill.mjs (Team Lab): fills the slots still empty in presets.json, where a legal move fits, and lists what can't be.
import fs from 'node:fs';
import path from 'node:path';
import { tidy, worth, slotsIn } from '../site/app/lab-sim.js';
const F = path.resolve(import.meta.dirname, '../site/games/ffbe/data/lab/presets.json'), K = JSON.parse(fs.readFileSync(path.join(path.dirname(F), 'kits.json'))), P = JSON.parse(fs.readFileSync(F)), sum = l => l.reduce((a, b) => a + b, 0) / 1e15;
const ORDER = { six: K.order, core: ['R&L', 'Daisy', 'Rhus', 'Taivas', 'Lasswell'], swing: ['R&L', 'Daisy', 'Rhus', 'Lasswell', 'Fina'] }, gaps = (p, o) => Object.keys(p).flatMap(t => o.filter(u => Array.isArray(p[t][u]) && p[t][u].length < slotsIn(K, u, p, +t)).map(u => `${u} T${t} (${p[t][u].length})`));
let a = 0, b = 0, worst = 0; const left = {};
for (const t in ORDER) for (const m of ['best', 'sig', 'free']) for (const r of ['any', ...K.races]) {
  const o = ORDER[t], g = P.gear[m][r], race = r === 'any' ? 0 : K.races.indexOf(r) + 1, p = P.plans[t][m][r], was = worth(K, o, p, g, race, 2000), x = tidy(K, o, p, g, race, 2000), g0 = gaps(p, o), g1 = gaps(x.plan, o); a += g0.length;
  const loss = 1 - sum(x.tot) / sum(was.tot); if (!x.bad.length && g1.length <= g0.length && loss < .02) { P.plans[t][m][r] = x.plan; b += g1.length; worst = Math.max(worst, loss); if (g1.length) left[`${t} ${m} ${r}`] = g1; } else { b += g0.length; left[`${t} ${m} ${r}`] = g0; }
}
fs.writeFileSync(F, JSON.stringify(P)); console.log(`empty slots ${a} -> ${b}; most damage given up ${(worst * 100).toFixed(2)}%`); console.log(JSON.stringify(left));
