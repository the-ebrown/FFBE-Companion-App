// lab-mp.mjs (Team Lab): the exported gear sets counted MP from the base stat only. This adds the MP of EX+3, pots and doors, as ATK already had.
// Run once after tools/lab-export makes a new presets.json (it marks the file, so a second run does nothing).
import fs from 'node:fs';
import path from 'node:path';
const D = path.resolve(import.meta.dirname, '../site/games/ffbe/data'), F = path.join(D, 'lab/presets.json'), P = JSON.parse(fs.readFileSync(F)), K = JSON.parse(fs.readFileSync(path.join(D, 'lab/kits.json')));
if (P.mp) { console.log('already done'); process.exit(); }
for (const u of K.order) {
  const x = JSON.parse(fs.readFileSync(path.join(D, `units/${K.units[u].uid}.json`))), f = x.forms.find(y => y.label === 'NV+'), base = f.stats.MP.at?.(-1) ?? f.stats.MP, ex = f.ex.slice(0, 3).reduce((n, s) => n + (+s.MP || 0), 0), pot = x.pots.MP * 1.5;
  console.log(u, base, '+', ex, '+', pot);
  for (const m in P.gear) for (const r in P.gear[m]) P.gear[m][r][u].mpmax = Math.round(P.gear[m][r][u].mpmax * (base + ex + pot) / base);
}
P.mp = 1; fs.writeFileSync(F, JSON.stringify(P));
