// check-lab.mjs (Team Lab): does the turn planner's simulator give the same numbers as the reference one it was ported from
// (tools/lab-export/reference.json: 78 finished plans and 60 random ones), and does its search keep to the rules?   node tools/check-lab.mjs
import fs from 'node:fs';
import path from 'node:path';
import { GAME, ROOT } from './lab-node.mjs';
import { simulate, findTurns, slotsIn } from '../site/app/lab-sim.js';
const read = f => JSON.parse(fs.readFileSync(f, 'utf8')), K = { ...read(path.join(GAME, 'data/lab/kits.json')), classic: 1 }, P = read(path.join(ROOT, 'tools/lab-export/presets-reference.json')), Q = read(path.join(ROOT, 'tools/lab-export/reference.json'));
const RI = r => (r === 'any' ? 0 : K.races.indexOf(r) + 1), ORDER = { six: K.order, core: ['R&L', 'Daisy', 'Rhus', 'Taivas', 'Lasswell'], swing: ['R&L', 'Daisy', 'Rhus', 'Lasswell', 'Fina'] };
let worst = 0, n = 0; const bad = [];
const cmp = (name, a, b, x, y) => { n++; a.forEach((v, i) => { const d = Math.abs(v - b[i]) / Math.max(1e12, b[i]); worst = Math.max(worst, d); if (d > 1e-6) bad.push(`${name} turn ${i + 1}: ${v} here, ${b[i]} in the reference`); }); if (x !== y) bad.push(`${name}: ${x} problems here, ${y} in the reference`); };
for (const [k, r] of Object.entries(Q.ref)) { const [t, m, race] = k.split(' '), o = simulate(K, ORDER[t], P.plans[t][m][race], P.gear[m][race], RI(race)); cmp(k, o.tot, r.tot, o.bad.length, r.bad); }
Q.rnd.forEach((r, i) => { const o = simulate(K, K.order, r.plan, P.gear.best[r.race], RI(r.race)); cmp(`random ${i} ${r.race}`, o.tot, r.tot, o.bad.length, r.bad); });
for (const o of [K.order, ORDER.core, ['Taivas', 'Fina'], ['Rhus']]) {
  const r = await findTurns(K, o, P.gear.sig.any, 0, 2000, { turns: 6, ms: 1500, seed: 3 });
  if (r.bad.length) bad.push(`search ${o}: ${JSON.stringify(r.bad)}`);
  for (const t in r.plan) for (const u of o) { const A = r.plan[t][u]; if (Array.isArray(A) && (A.length > slotsIn(K, u, r.plan, +t))) bad.push(`search ${o}: too many moves`); }
}
if (bad.length) { console.error(bad.slice(0, 20).join('\n')); console.error(`check-lab: ${bad.length} problems`); process.exit(1); }
console.log(`turn planner: ${n} plans match the reference (largest difference ${worst.toExponential(1)}); the search keeps to the rules`);
