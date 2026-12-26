// lab-unit-gear.mjs: what each other NV+ unit can wear at its best (Signature gear, any race), for the Turn planner's first look at who fits a
// party. Only the numbers are kept; the real gear is picked in the page. node tools/lab-unit-gear.mjs [part of parts], then: --join <parts>
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app, load, GAME } from './lab-node.mjs';
const OUT = path.join(GAME, 'data/lab/units-gear.json'), tmp = i => path.join(os.tmpdir(), `lab-unit-gear-${i}.json`), [a, b] = process.argv.slice(2);
if (a === '--join') { const all = {}; for (let i = 0; i < +b; i++) Object.assign(all, JSON.parse(fs.readFileSync(tmp(i), 'utf8'))); fs.writeFileSync(OUT, JSON.stringify(Object.fromEntries(Object.entries(all).sort()))); console.log(Object.keys(all).length, 'units'); process.exit(); }
(await app('core.js')).store.set('source', 'offline');
const { pickFor } = await app('lab-units.js'), K = await load('data/lab/kits.json'), IX = await load('data/lab/units-index.json'), out = {};
for (const i of Object.keys(IX).filter((i, n) => !IX[i].k && n % +(b || 1) === +(a || 0))) {
  K.units[i] = await load(`data/lab/units/${i}.json`); const o = ['R&L', 'Daisy', 'Rhus', 'Lasswell', i];
  const g = (await pickFor(K, o, [i], { set: 'sig', race: 0, leads: Object.fromEntries(o.map(u => [u, 2000])), worn: {} }))[i]; if (!g) { console.log('none for', K.units[i].name); continue; }
  out[i] = { e: g.e, mpmax: g.mpmax, wt: g.wt }; fs.writeFileSync(tmp(a || 0), JSON.stringify(out));
}
console.log(Object.keys(out).length, 'done');
