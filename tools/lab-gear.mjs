// lab-gear.mjs (Team Lab): adds to data/gear-fx.json what the original builder left out, without rebuilding it (its own cache isn't in
// the repository): chain cap lines, and X, the materia that only fit the EX Ability slot (tools/lab-ex-abilities.json, from the game's
// materia table). Safe to run again, also after taking a newer gear-fx.json from upstream.   node tools/lab-gear.mjs
import fs from 'node:fs';
import path from 'node:path';
import { GAME } from './lab-node.mjs';
import { chainLine, readFx, vcParts } from '../site/app/fx.js';
const D = path.join(GAME, 'data'), F = path.join(D, 'gear-fx.json'), fx = JSON.parse(fs.readFileSync(F, 'utf8')), read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const add = (l, v) => { if (!l.has(v)) l.set(v, l.size); return l.get(v); }, L = new Map(fx.L.map((t, i) => [t, i])), R = new Map(fx.R.map((t, i) => [t, i])), W = new Map(fx.W.map((t, i) => [t, i]));
const req = r => { if (!r) return ''; const [k, v] = Array.isArray(r) ? r : [r]; return `${k === 'UNIT_ID' ? 'u' : k === 'SEX' ? 'g' : 'r'}:${[].concat(v).join('|')}`; };
const want = t => { if (chainLine(t)) return true; const f = readFx(t); return !!(f && (f.ail || f.mpCost || f.mpTurn)); };
const cap1 = s => s[0].toUpperCase() + s.slice(1).toLowerCase();
let n = 0;
for (const k of ['e', 'm']) for (const [id, x] of Object.entries(fx[k])) {
  const f = path.join(D, 'items', `${k}${id}.json`); if (!fs.existsSync(f)) continue;
  const d = read(f), at = k === 'e' ? 1 : 0, has = new Set(x[at].map(String));
  const put = (t, r) => { if (!want(t)) return; const i = add(L, t), v = r ? [i, add(R, typeof r === 'string' ? r : req(r))] : i; if (!has.has(String(v))) { x[at].push(v); has.add(String(v)); n++; } };
  for (const t of d.effects || []) put(t);
  for (const g of d.grants || []) if (g.type === 'Passive') for (const t of g.effects || []) put(t, g.req);
  for (const [el, v] of Object.entries(d.equip?.stats?.status_resist || {})) if (+v > 0) put(`Increase resistance to ${cap1(el)} by ${+v}%`);
}
for (const [id, x] of Object.entries(fx.v)) {
  const f = path.join(D, 'visioncards', `${id}.json`); if (!fs.existsSync(f)) continue;
  const has = new Set(x[1].map(String));
  for (const l of (read(f).skills || []).flatMap(s => s.effects || []).flatMap(t => vcParts(t))) if (want(l.t)) { const v = [add(L, l.t), l.who ? add(W, l.who) : -1]; if (!has.has(String(v))) { x[1].push(v); has.add(String(v)); n++; } }
}
fx.L = [...L.keys()]; fx.R = [...R.keys()]; fx.W = [...W.keys()]; fx.X = read(path.join(import.meta.dirname, 'lab-ex-abilities.json'));
// how, more: 1 and 2 also from the game's unit table (data/lab/ways.json); 16 crafted, from something Exvius Offline is known to give or a
// Celestite recipe; 32 can be made again and again; 64 only from summoning (Summon Coins, step-up bonuses), so it still costs pulls. C: { crafted piece: the trust reward it is made from }
{
  const src = read(path.join(D, 'offline', 'item-sources.json')), ways = read(path.join(D, 'lab', 'ways.json')), mem = new Map(), n2 = { craft: 0, trust: 0 };
  const it = k => { if (!mem.has(k)) { const f = path.join(D, 'items', `${k}.json`); mem.set(k, fs.existsSync(f) ? read(f) : null); } return mem.get(k); }, fam = s => s.replace(/(\s*\(?10★\)?)?\+*\d*$/, '');
  const trusty = k => (it(k)?.get?.trust || []).length > 0 || (ways[k] || []).some(w => /Trust Master reward/.test(w[0]));
  const viaPull = k => { const s = src[k]; if (!s) return false; const l = [...(s.more || []).map(x => !(/Summon bonus/.test(x[0]) || /Summon Coin/.test(`${x[1]} ${x[2]}`))), ...(s.shops || []).map(x => !/Summon Coin/.test(`${x.shop} ${x.currencyName}`))]; return !l.some(Boolean); };
  fx.C = {};
  for (const [p, ix] of [['e', 4], ['m', 1]]) for (const [id, x] of Object.entries(fx[p])) {
    const k = p + id, d = it(k); if (!d) continue;
    let how = x[ix] & 15;
    for (const w of ways[k] || []) if (/^Super Trust Master reward/.test(w[0])) how |= 2; else if (/^Trust Master reward/.test(w[0])) how |= 1;
    if (how !== (x[ix] & 15)) n2.trust++;
    if (d.get?.recipes?.length) {
      const seen = new Set([k]); let at = d;
      for (;;) { const m = (at.get.recipes || []).flatMap(r => r.mats || []).find(m => /^[em]/.test(m.key) && !seen.has(m.key) && it(m.key) && fam(it(m.key).name) === fam(d.name)); if (!m) break; seen.add(m.key); at = it(m.key); }
      const cel = /Celestite/.test(d.name), t = at !== d && trusty(at.key);
      if (cel || t || src[at.key]) { how |= 16; n2.craft++; if (!cel && at !== d && viaPull(at.key) && !(src[k] && !viaPull(k))) how |= 64; }
      if (cel || t) how |= 32;
      if (t) fx.C[k] = at.key;
    }
    if (viaPull(k)) how |= 64;
    x[ix] = how;
  }
  console.log(`sources: ${n2.craft} crafted pieces, ${n2.trust} more trust rewards`);
}
// N: { item key: { line place: passive name } }, the lines of a passive that counts once however many copies are worn (data/lab/nostack.json)
fx.N = {}; let lost = 0;
for (const [key, names] of Object.entries(read(path.join(D, 'lab', 'nostack.json')))) {
  const k = key[0], x = fx[k]?.[key.slice(1)], f = path.join(D, 'items', `${key}.json`); if (!x || !fs.existsSync(f)) continue;
  const l = x[k === 'e' ? 1 : 0], free = new Set((read(f).grants || []).filter(g => g.type === 'Passive' && !names.includes(g.name)).flatMap(g => g.effects || [])), o = {};
  for (const g of read(f).grants || []) if (names.includes(g.name)) for (const t of g.effects || []) { const i = l.findIndex(v => fx.L[Array.isArray(v) ? v[0] : v] === t); if (i >= 0 && !free.has(t)) o[i] = g.name; else if (i >= 0) lost++; }
  if (Object.keys(o).length) fx.N[key] = o;
}
fs.writeFileSync(F, JSON.stringify(fx));
console.log(`gear-fx.json: ${n} chain cap lines added, ${fx.X.length} EX Abilities marked, ${Object.keys(fx.N).length} pieces with a passive that counts once (${lost} lines unclear)`);
