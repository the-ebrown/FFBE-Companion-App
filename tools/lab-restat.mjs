// lab-restat.mjs (Team Lab): works out the numbers of the prepared gear sets again (data/lab/presets.json) after the stat maths changed.
// The sets themselves and their turn plans stay as they are.   node tools/lab-restat.mjs
import fs from 'node:fs';
import path from 'node:path';
import { GAME, app } from './lab-node.mjs';
const { gearOf } = await app('lab-gearof.js');
const F = path.join(GAME, 'data/lab/presets.json'), P = JSON.parse(fs.readFileSync(F, 'utf8')), K = JSON.parse(fs.readFileSync(path.join(GAME, 'data/lab/kits.json'), 'utf8'));
let n = 0, less = 0; const up = [];
for (const bySet of Object.values(P.gear)) for (const byRace of Object.values(bySet)) for (const [u, g] of Object.entries(byRace)) {
  if (!g?.b) continue;
  const U = K.units[u.split('#')[0]], now = await gearOf({ id: String(U.uid), builds: [g.b], b: 0 }, !!U.mag);
  up.push(now.e[0] / g.e[0]); if (now.mpmax < g.mpmax) less++;
  for (const k of ['e', 'mpmax', 'st', 'base']) if (now[k] != null) g[k] = now[k];
  n++;
}
fs.writeFileSync(F, JSON.stringify(P));
console.log(`${n} sets: ATK or MAG ×${Math.min(...up).toFixed(3)} to ×${Math.max(...up).toFixed(3)}; ${less} with less MP than before`);
