// lab-node.mjs: loads the app's modules in Node (no page), for the Team Lab's tools and tests. The same stand-ins as check-gear.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
export const ROOT = path.resolve(import.meta.dirname, '..'), GAME = path.join(ROOT, 'site', 'games', 'ffbe');
const el = () => ({ style: {}, dataset: {}, classList: { add() {}, toggle() {} }, setAttribute() {}, append() {}, addEventListener() {} });
const mem = new Map();
Object.assign(globalThis, { window: globalThis, document: { ...el(), documentElement: el(), head: el(), body: el(), createElement: el, querySelector: () => null, querySelectorAll: () => [], baseURI: 'http://x/' },
  localStorage: { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) }, location: { hash: '', href: 'http://x/', protocol: 'http:' }, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) });
globalThis.fetch = async u => { const p = decodeURIComponent(String(u).replace(/^https?:\/\/[^/]+\//, '').replace(/\?.*$/, '')), f = [path.join(GAME, p.replace(/^games\/ffbe\//, '')), path.join(ROOT, 'site', p)].find(x => fs.existsSync(x)); return f ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 }); };
export const app = f => import(pathToFileURL(path.join(ROOT, 'site', 'app', f)));
const { G, load } = await app('core.js');
G.cfg = JSON.parse(fs.readFileSync(path.join(GAME, 'game.json'), 'utf8')); G.id = 'ffbe'; G.base ||= 'games/ffbe/';
await (await app('core.js')).labGates();
export { G, load };
const ui = await load('data/units.json'), tu = await load('data/team-units.json');
const at = k => ui.fields.indexOf(k), list = s => (s || '').split(',').filter(Boolean);
const kv = s => Object.fromEntries(list(s).map(x => { const [k, v] = x.split(':'); return [k, +v]; }));
export const member = id => { const r = ui.rows[id], p = tu.rows[id]?.at(-1); if (!r || !p) return null; const lv = {}; tu.families.forEach((f, i) => (lv[f] = +p[1][i] || 0));
  return { id, name: r[at('name')], tier: p[0].split(' ').at(-1), u: { role: r[at('role')], maxRarity: r[at('maxRarity')] }, p: { lv, powP: p[2], powM: p[3], els: list(p[4]), elsP: list(p[11]), elsM: list(p[12]), own: list(p[8]), imp: kv(p[5]) } }; };
export const ctx = { weak: new Set(), resist: new Set(), races: [], bonus: new Map() }, NOFIGHT = { res: {}, els: [], races: [] };
