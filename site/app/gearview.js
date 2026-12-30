// gearview.js: the gear auto-picker in the Team Builder (owner, 2026-12-17): the best equipment, materia, esper and vision card
// for each party member's job, from what you own or from everything in the game, and where to get what you don't own.
// The search is gearpick.js; a result is an ordinary build named "Auto-pick" beside the unit's own, which stay as they are.
import { G, load, h, img, fmt, put, STATS, unitFile, once } from './core.js';
import { compute, loadBuild, unitLines, unitCats, passiveCap } from './stats.js';
import { readFx, RACES } from './fx.js';
import { readPool, bestGear, toBuild, evalGear, leftHandWhy, JOBS } from './gearpick.js';
import { nodesOn, boardGives, esperStat } from './esperboard.js';
import { ownedCounts } from './copies.js';
import { isOffline } from './offline.js';
import { dmgOf } from './teamscore.js';
import { reqOk } from './partyrules.js';
import { nm } from './i18n.js';
import { partyBrings } from './lab-party.js';

export { JOBS };
export const BUILD = 'Auto-pick';

/* ---------- what there is to choose from ---------- */
const base = once(() => Promise.all(['gear-fx', 'gear', 'items', 'visioncards', 'espers'].map(f => load(`data/${f}.json`))).then(async ([fx, gear, items, vcs, es]) => {
  const files = (await Promise.all(Object.keys(es.rows).map(id => load(`data/espers/${id}.json`).catch(() => null)))).filter(Boolean);
  const sv = vcs.fields.indexOf('server'), eoVc = new Set(Object.keys(vcs.rows).filter(id => vcs.rows[id][sv] === 'EO')); // cards only Exvius Offline has
  return { C: fx.C || {}, pool: readPool({ fx, gear, items, vcs, espers: [] }), files, eoVc };
}));
function esperPiece(d, r, lv, board) {
  const R = d.ranks[r - 1], nodes = nodesOn(d, board, r), gives = boardGives(nodes);
  return { k: 's', id: String(d.id), at: 'es', type: 'Esper', name: d.name, r, lv, board, how: 4, el: [], st: ['HP', 'MP', 'ATK', 'DEF', 'MAG', 'SPR'].map(k => esperStat(R, k, Math.min(R.levels || 1, lv || R.levels || 1)) + (gives.stats[k] || 0)),
    fx: nodes.filter(n => n.kind === 'passive').flatMap(n => n.skill?.effects || []).map(readFx).filter(Boolean) };
}
// Team Lab: does getting this piece take a pull: a trust reward, or crafted from one, with no other source in the offline game
export const needsPull = (x, C) => (x.how & 64) > 0 || (!(x.how & 8) && ((x.how & 3) > 0 || !!C?.[x.k + x.id]));
// mode 'own' | 'all' | 'cow' | 'free' (no trust rewards but those in ownTrust); cap: release.js capAt (only what was out that day); banVc: vision cards the quest bars
export async function poolOf(mode, { cap = null, banVc = [], ownTrust = null } = {}) {
  const B = await base(), own = ownedCounts(), bar = new Set(banVc), off = isOffline();
  // Team Lab: Clash of Wills gear only when asked for ('cow'), on either side
  const known = x => (/Celestite .* of Will\+*$/.test(x.name) ? mode === 'cow' : mode === 'free' && needsPull(x, B.C) && !ownTrust?.has(x.k + x.id) && !ownTrust?.has(B.C[x.k + x.id]) ? 0 : off ? x.how & 27 : x.how); // with a way to get it on this side: a trust reward, or a source in the offline app
  const mine = k => x => (own?.[k].get(x.id) || 0) > 0;
  const take = (l, k) => l.filter(x => (mode === 'own' ? mine(k)(x) : known(x) || (k === 'v' && x.how) || mine(k)(x)) && (!cap || (k === 'v' ? cap.vc(x.id) : cap.item(k, x.id))) && !(k === 'v' && (bar.has(x.id) || (!off && B.eoVc.has(x.id)))));
  const es = B.files.map(d => {
    const o = own?.es.get(String(d.id)), most = Math.min(d.ranks?.length || 0, cap ? cap.esper(String(d.id)) : 9);
    if (mode === 'own') return o && most ? esperPiece(d, Math.min(most, o.rank || 1), o.rank <= most ? o.level : null, o.board ? 'save' : undefined) : null;
    return most ? esperPiece(d, most, null, true) : null;
  }).filter(Boolean);
  // how many there are: what the save holds; in "everything", a trust reward, what is crafted from one, Celestite gear or a vision card can be had again and again, other pieces count once (and with no pulls, every piece but a card)
  const count = x => (x.k === 's' ? 1 : x.id === '1500000277' && mode !== 'own' ? 9 : // Eye of the Storm: one for each unit
     mode === 'own' ? own?.[x.k].get(x.id) || 0 : Math.max(own?.[x.k].get(x.id) || 0, x.k === 'v' || (x.how & 35 && mode !== 'free') ? 9 : 1));
  return { e: take(B.pool.e, 'e'), C: B.C, m: take(B.pool.m, 'm'), x: B.pool.x.filter(x => (mode === 'own' ? mine('m')(x) : x.how || x.id === '1500000277' || mine('m')(x))), v: take(B.pool.v, 'v'), s: es, count, own };
}

/* ---------- the job a member's gear is for ---------- */
export function jobOf(m, c) {
  const r = String(m.u.role || ''), v = dmgOf(m, c), side = dmgOf({ ...m, p: { ...m.p, powM: 0 } }, c) >= dmgOf({ ...m, p: { ...m.p, powP: 0 } }, c) ? 'P' : 'M';
  if (/tank/i.test(r)) return /magic/i.test(r) ? 'W' : 'T';
  if (/healer/i.test(r)) return 'H';
  if (/attacker/i.test(r) || v >= 70) return side;
  if ((m.p.lv.ptank || 0) >= 3) return 'T';
  if ((m.p.lv.mtank || 0) >= 3) return 'W';
  return 'S';
}

/* ---------- picking for the party ---------- */
/**
 * members: [member] (team.js), opt: { mode, cap, rule, ctx, ev: the fight { res, els, races }, copyOf(m, u), onStep(i, n) }
 * Damage dealers choose first, then tanks, healers and support, and a piece one member wears is gone for the next.
 * -> Map member -> { build, job } ; members without a unit file are left out
 */
export async function pickGear(members, opt) {
  // Team Lab: no known race means any race: killers count at their average over all twelve, instead of not at all
  const evRaces = (opt.ev?.races || []).filter(r => RACES.includes(r)), boss = { ...opt.ev, races: evRaces.length ? evRaces : RACES };
  const ownTrust = opt.mode === 'free' ? new Set((await Promise.all((opt.party || members.map(m => m.id)).map(id => load(unitFile(id)).catch(() => null)))).flatMap(u => (u?.trust || []).map(t => t.key))) : null;
  const P = await poolOf(opt.mode, { cap: opt.cap, banVc: opt.rule?.banVc, ownTrust }), gear = await load('data/gear.json'), { canWear, levelCap, formOf, gearRules } = await import('./boxunit.js'), RU = await gearRules();
  const cats = await unitCats(), upMap = (await load('data/save-map.json').catch(() => null))?.up || null, used = new Map(opt.taken || []), out = new Map();
  const left = x => P.count(x) - (used.get(x.k + x.id) || 0);
  const FIRST = { P: 0, M: 0, T: 1, W: 1, H: 2, S: 3 };
  const imp = {}; for (const m of [...members, ...(opt.friend ? [opt.friend] : [])]) for (const [e, p] of Object.entries(m.p.imp)) imp[e] = Math.max(imp[e] || 0, p);
  const jobs = new Map(members.map(m => [m, m.job || jobOf(m, opt.ctx)]));
  const files = await Promise.all(members.map(m => load(unitFile(m.id)).catch(() => null))), brings = partyBrings(files.map((u, i) => (u ? { u, id: members[i].id } : null)).filter(Boolean), opt.lead, cats);
  const queue = [...members].sort((a, b) => FIRST[jobs.get(a)] - FIRST[jobs.get(b)] || dmgOf(b, opt.ctx) - dmgOf(a, opt.ctx));
  for (const [i, m] of queue.entries()) {
    opt.onStep?.(i, queue.length, m);
    await new Promise(r => setTimeout(r)); // the page stays alive between units
    const u = await load(unitFile(m.id)); if (!u) continue;
    const copy = opt.copyOf(m, u), f = formOf(u, copy), capL = levelCap(copy.f), job = jobs.get(m), can = new Set(u.equip || []);
    const bare = compute({ u, f, copy, build: {}, cap: capL, items: new Map(), upMap });
    const notes = await load(`data/team/${m.id}.json`).catch(() => null), note = notes && notes[Object.keys(notes).find(k => k.split(' ').includes(m.tier))];
    const own = unitLines(u, copy, capL, upMap), U = { u, cap: passiveCap(copy.f), may: r => reqOk(RU, r, u), cats: cats(m.id), job, shields: [...can].some(t => /shield/i.test(t)), B: STATS.map(k => { const s = bare.stats[k]; return s.base + s.pot + s.door + s.ex; }), ex: copy.f === 'NV+', fx: own.filter(l => !l.gate).map(l => readFx(l.t)).filter(Boolean), gate: own.some(l => l.gate) ? { keys: new Set(own.find(l => l.gate).gate), fx: own.filter(l => l.gate).map(l => readFx(l.t)).filter(Boolean) } : null,
      goal: opt.goal?.[m.id], hpMin: opt.hpMin || 0, dw2: opt.lb === false || !/^NV/.test(copy.f) ? !/^LB /.test((job === 'M' ? note?.mdps : note?.pdps) || '') : false, // Team Lab: a Neo Vision unit is geared for its limit burst
      ...brings.of(m.id), els: job === 'M' ? m.p.elsM : m.p.elsP, imp, boss, res: Object.fromEntries(Object.entries(bare.res).map(([e, x]) => [e.toLowerCase(), x.parts.filter(p => p.kind === 'base').reduce((n, p) => n + p.v, 0)])),
      ail: Object.fromEntries(Object.entries(bare.ail || {}).map(([a, x]) => [a.toLowerCase(), x.parts.filter(p => p.src === 'The unit').reduce((n, p) => n + p.v, 0)])) };
    const wear = P.e.filter(x => can.has(x.type) && canWear(gear.e[x.id], u)), by = k => wear.filter(x => x.at === k);
    const lists = { weapon: by('weapon'), shield: by('shield'), head: by('head'), body: by('body'), acc: by('acc'), mat: P.m.filter(x => canWear(gear.m[x.id], u)), ex: P.x.filter(x => canWear(gear.m[x.id], u)), vc: P.v, es: P.s };
    const r = await bestGear(U, lists, left, f?.slots || 0);
    const hand = leftHandWhy(U, r.sel, lists, left, opt.mode === 'own'), build = toBuild(r.sel, job, BUILD);
    if (r.weapons) build.lab = { w: r.weapons.map(x => [x.names.join(' + '), Math.round(x.d)]), alts: Object.fromEntries(Object.entries(r.alts).map(([i, l]) => [r.sel[i].k + r.sel[i].id, l.map(x => [x.name, Math.round(x.d)])])) };
    if (hand) build.hand = hand;
    for (const x of r.sel) if (x) used.set(x.k + x.id, (used.get(x.k + x.id) || 0) + 1);
    out.set(m, { build, job, sel: r.sel, U, r });
  }
  return out;
}
// the fight's numbers as the search wants them, from a Team Builder event group
export function fightOf(g) {
  const res = {}, n = {}, els = new Set(), races = new Set(), ails = new Set();
  for (const b of g?.bosses || []) {
    for (const [e, v] of Object.entries(b.res || {})) { res[e] = (res[e] || 0) + (v === 'null' ? 100 : v); n[e] = (n[e] || 0) + 1; }
    for (const e of Object.keys(b.abil?.els || {})) els.add(e);
    for (const r of b.races || []) races.add(r);
    for (const a of b.abil?.ails || []) ails.add(String(a).toLowerCase());
    if (b.abil?.death) ails.add('death');
  }
  for (const e of Object.keys(res)) res[e] /= Math.max(n[e], (g.bosses || []).length);
  return { res, els: [...els], races: [...races], ails: [...ails] };
}
export { evalGear };

/* ---------- where to get a piece: the first one or two ways, on the side the reader is on ---------- */
const slug = n => String(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const CJK = /[぀-ヿ㐀-鿿]/;
export async function waysTo(k, id) { // -> [{ t: words, href }]
  const out = [], add = (t, href) => { if (t && out.length < 3 && !out.some(x => x.t === t)) out.push({ t, href }); };
  if (k === 's') { const d = await load(`data/espers/${id}.json`); add(d?.location ? `Esper: ${[].concat(d.location).join(', ')}` : 'Its page says how to earn it', `#/esper/${id}`); return out; }
  if (k === 'v') {
    const d = await load(`data/visioncards/${id}.json`);
    for (const g of d?.get || []) add(g.kind === 'shop' ? `${g.shopName}${g.price ? ` (${fmt.num(g.price)})` : ''}` : g.kind === 'awaken' ? `Awaken ${g.unit}` : g.kind === 'quest' ? `Quest: ${g.quest}` : null, g.shop ? `#/shop/${g.shop}` : g.uid ? `#/unit/${g.uid}` : `#/vc/${id}`);
    if (d?.acquisition) if (!out.length) add(`Comes from: ${d.acquisition}`, `#/vc/${id}`);
    return out;
  }
  const key = k + id, [d, eo] = await Promise.all([load(`data/items/${key}.json`), isOffline() ? load('data/offline/item-sources.json') : null]), g = d?.get || {};
  for (const t of g.trust || []) add(`${t.kind} of ${t.unit}`, `#/unit/${t.uid}`);
  const s = eo?.[key];
  if (s) {
    for (const x of s.shops || []) add(`${x.shop && !CJK.test(x.shop) ? x.shop : 'Offline shop'}: ${fmt.num(x.price)} ${x.currencyName || 'Lapis'}`, x.shop ? `#/shop/eo-${slug(x.shop)}` : `#/item/${key}`);
    for (const x of s.bundles || []) add(`Bundle "${x.bundle}": ${fmt.num(x.price)} ${x.currency}`, '#/shops');
    for (const [kind, t, cost] of s.more || []) add(`${kind}: ${t}${cost ? ` (${cost})` : ''}`, `#/item/${key}`);
    if (s.banners?.length) add(`Summon: ${s.banners.length} banner${s.banners.length > 1 ? 's' : ''}`, `#/item/${key}`);
  }
  if (!isOffline() || !out.length) {
    for (const x of g.exchange || []) add(`${x.shopName} (${fmt.num(x.price)})`, `#/shop/${x.shop}`);
    for (const x of g.recipes || []) add(`Craft it${x.bookName ? ` (${x.bookName.replace(/^Recipe: /, 'recipe: ')})` : ''}`, `#/item/${key}`);
    for (const x of g.missions || []) add(`${x.how || 'Quest reward'}: ${x.quest}`, `#/item/${key}`);
    for (const x of g.events || []) add(`Event: ${x.title}`, `#/event/${x.ev}`);
    for (const x of g.wiki || []) if (!/trust master/i.test(x.group)) add(x.group === 'Other' ? x.lines[0] : `${x.group}: ${x.lines[0]}`, `#/item/${key}`);
  }
  // Team Lab: a piece crafted from its own weaker version: say where the first one comes from
  if (out.length && !(g.trust || []).length && (g.recipes || []).length && !out.some(x => !/^(Craft it|Recipe)/.test(x.t))) {
    let at = d; const seen = new Set([key]), family = n => String(n).replace(/\++\d*$/, '');
    for (let i = 0; i < 16; i++) { const next = (at?.get?.recipes || []).flatMap(r => r.mats || []).find(m => m.key !== key && !seen.has(m.key) && /^[em]/.test(m.key) && family(m.name) === family(d.name)); if (!next) break; seen.add(next.key); at = await load(`data/items/${next.key}.json`).catch(() => null); }
    if (at && at !== d) { const f = (await waysTo(at.key[0], at.key.slice(1))).filter(x => !/^No |^Its page/.test(x.t))[0]; if (f && !/^(Craft it|Recipe)/.test(f.t)) { out.length = Math.min(out.length, 1); add(`Start from: ${f.t}`, f.href); } }
  }
  if (!out.length) for (const [t, href] of (await load('data/lab/ways.json').catch(() => null))?.[key] || []) add(t, href); // Team Lab: trust rewards the item page lacks
  return out;
}

/* ---------- the panel under the party: what each member was given, and what is still to get ---------- */
// does a build have anything on: equipment, materia, an esper or a vision card (either Brave Shift set)
export const wears = b => !!b && (Object.keys({ ...b.eq, ...b.seq }).length > 0 || [...(b.mat || []), ...(b.smat || [])].some(Boolean) || !!b.es?.id || !!b.vc);
export const hasGear = m => !!m?.builds?.[m.b || 0]?.job;
const SLOTS = [['1', 'Right hand'], ['2', 'Left hand'], ['3', 'Head'], ['4', 'Body'], ['5', 'Accessory'], ['6', 'Accessory']];
// Team Lab: on.plain leaves out the job choice and the buttons (the Turn planner shows the same cards)
// list: [{ m, i }]; on: { job(m, job), open(i), bare(m) (take everything off), stats(m) -> totals }
export async function gearPanel(list, on) {
  const [items, vcs, es, gear] = await Promise.all(['items', 'visioncards', 'espers', 'gear'].map(f => load(`data/${f}.json`))), own = ownedCounts();
  const miss = new Map(); // what isn't owned, over the whole party
  const asked = new Map(); // two members choosing one piece of which there is one
  const piece = (m, k, id, label) => {
    const r = k === 'v' ? vcs.rows[id] : k === 's' ? es.rows[id] : items.rows[k + id], n = own ? (k === 's' ? (own.es.has(String(id)) ? 1 : 0) : own[k].get(String(id)) || 0) : null;
    const nth = (asked.get(k + id) || 0) + 1; asked.set(k + id, nth);
    const have = n != null && nth <= n, icon = k === 'v' || k === 's' ? r?.[2] : r?.[4], href = `#/${k === 'v' ? 'vc' : k === 's' ? 'esper' : 'item'}/${k === 'e' || k === 'm' ? k : ''}${id}`;
    const on1 = have ? (own.on.get(k + id) || []) : [], elsewhere = on1.length >= n && on1.length && !on1.some(o => `s:${o.iid}` === m.ck) ? on1[0] : null;
    const st = k === 'e' ? STATS.map((s, j) => (gear.e[id]?.[j] ? `${s} +${gear.e[id][j]}` : null)).filter(Boolean).join(' · ') : k === 'm' ? gear.m[id]?.[2] : '';
    const where = h('span.gp-how');
    if (!have) { miss.set(k + id, (miss.get(k + id) || 0) + 1); waysTo(k, id).then(w => put(where, w.length ? [h('b', 'Get it: '), w.map((x, j) => [j ? ' · ' : '', h('a', { href: x.href }, x.t)])] : 'No way to get it is known.')); }
    return h('li.gp-i', { 'data-have': have ? '1' : own ? '0' : null }, icon ? img(icon, '', { w: 32, h: 32 }) : h('span.bxu-empty', { 'aria-hidden': 'true' }, '?'),
      h('span.gp-t', h('span.gp-s', label), h('a.gp-n', { href }, r?.[0] || `No. ${id}`), st ? h('span.gp-st', st) : null, where,
        elsewhere ? h('span.gp-how', 'Now worn by one of your other units: take it off there first.') : null),
      own ? h('span.gp-o', have ? 'Owned' : 'Not owned') : null);
  };
  const cards = await Promise.all(list.map(async ({ m, i }) => {
    const b = m.builds[m.b || 0], t = await on.stats(m), main = { P: ['ATK', 'HP'], M: ['MAG', 'HP'], T: ['HP', 'DEF'], W: ['HP', 'SPR'], H: ['SPR', 'HP'], S: ['HP', 'DEF'] }[b.job] || ['HP', 'ATK'];
    const rows = [...SLOTS.filter(([n]) => b.eq?.[n]).map(([n, l]) => ['e', b.eq[n], l]), ...(b.mat || []).filter(Boolean).map((id, j) => ['m', id, j === 4 ? 'EX Ability' : `Materia ${j + 1}`]), ...(b.es ? [['s', b.es.id, 'Esper']] : []), ...(b.vc ? [['v', b.vc, 'Vision card']] : [])];
    return h('article.gp', h('header.gp-h', img(m.u.icon, '', { w: 56, h: 38, cls: 'uic' }), h('div.gp-ht', h('b', nm(m.name)), i === 'f' ? h('span.dim.small', 'Friend') : null, t ? h('span.dim.small', main.map(k => `${k} ${fmt.num(t[k].total)}`).join(' · ')) : null,
        b.n && on.name ? h('span.dim.small', `Wearing: ${on.name(b.n)}`) : null, on.hpMin && t && t.HP.total < on.hpMin ? h('span.small.gp-low', `Under your ${fmt.num(on.hpMin)} HP minimum`) : null),
        on.plain ? null : h('label.gp-job', h('span.sr', `Gear for ${m.name}: which job`), h('select', { onchange(e) { on.job(m, e.target.value); } }, Object.entries(JOBS).map(([k, l]) => h('option', { value: k, selected: k === b.job || null }, l))))),
      h('ul.gp-l', rows.flatMap(r => [piece(m, ...r), r[0] === 'e' && r[2] === 'Right hand' && !b.eq?.[2] && b.hand ? h('li.gp-i.gp-none', h('span.bxu-empty', { 'aria-hidden': 'true' }, '–'), h('span.gp-t', h('span.gp-s', 'Left hand'), h('span.gp-how', b.hand))) : null].filter(Boolean))),
      b.lab ? h('details.gp-lab', { open: true }, h('summary', 'Other weapons, against this set'), b.lab.w.length ? h('ul', b.lab.w.map(([n, d]) => h('li', `${n}: ${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}%`))) : h('p.dim', 'Nothing else comes close.')) : null,
      b.lab ? h('details.gp-lab', h('summary', 'Next best for each piece'), h('ul', rows.map(([k, id]) => [k, id, b.lab.alts[k + id]]).filter(x => x[2]?.length).map(([k, id, l]) => h('li', h('b', (k === 'v' ? vcs.rows[id] : items.rows[k + id])?.[0] || id), ': ', l.map(([n, d]) => `${n} ${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}%`).join(', '))))) : null,
      on.plain ? null : h('div.gp-acts', h('button.btn.sm', { type: 'button', onclick() { on.open(i); } }, 'Change it by hand'), h('button.btn.sm.ghost', { type: 'button', 'aria-label': `Remove ${m.name}'s equipment`, onclick() { on.bare(m); } }, 'Remove equipment')));
  }));
  const n = [...miss.values()].reduce((a, b) => a + b, 0);
  return h('div.gpwrap', h('p.gp-sum', own ? (n ? h('span', h('b', String(n)), ` piece${n > 1 ? 's' : ''} you don't own yet. Each says where to get it.`) : 'You own every piece here.') : 'Every piece says where to get it. Import your Exvius Offline save (My Box) to build from the gear you own.'), h('div.gps', cards));
}
