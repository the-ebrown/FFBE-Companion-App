// lab-card.js (Team Lab): the Team Builder's results card, and two parties side by side. The numbers come from lab-score.js.
import { h, put, fmt, img, toast } from './core.js';
import { findFixes, fixable } from './lab-fix.js';
import { scoreParty, verdict, weigh, differ, FRAGILE, TIE } from './lab-score.js';

const qa = d => (d >= 1e16 ? `${fmt.num(Math.round(d / 1e15))} Qa` : d > 0 ? `${(d / 1e15).toFixed(1)} Qa` : 'none'), pc = x => `${Math.round(x * 100)}%`;
const MARK = [['✕', 'Weak'], ['△', 'Partly'], ['✓', 'Good']];
const mark = ok => h('span.lab-mk', { title: MARK[ok][1], 'aria-label': MARK[ok][1] }, MARK[ok][0]);

/** el: where it draws. now() -> { name, list, lead, note }; fight() -> { boss, race, raceAsked, title }; others() -> [{ id, name, make() -> { list, lead }, use() }]; hpMin() -> number; group: the page's own frame; fixer: { may, make, dress, use } for lab-fix.js; plan(): opens the Turn planner */
export function partyCard(el, { now, fight, others, hpMin, group, plan, fixer }) {
  let sig = null, n = 0, halt = null, mine = null, busy = '', vs = null; // vs: { id, name, s, diff }
  let fix = null; // the fixes found: { sig: the party they are for, rows, notes, on: the one that is in, sigOn, undo }
  const signOf = (p, f) => JSON.stringify([p.list.map(m => [m.id, m.cp, m.builds?.[m.b || 0]]), p.list.indexOf(p.lead), f.boss?.key, f.boss?.d, f.raceAsked, f.race]);
  const stop = () => { n++; halt?.(); halt = null; busy = ''; };
  async function draw() {
    const p = now(), s = signOf(p, fight()); if (s === sig) { show(); return; }
    stop(); sig = s; mine = null; if (fix?.put) { fix.sigOn = s; fix.put = false; } else if (fix && !(fix.on && s === fix.sigOn) && !(!fix.on && s === fix.sig)) fix = null; const other = vs?.id; vs = null; await work(false); if (other && sig === s && mine?.who) await against(other, false);
  }
  // one party's results; find as in scoreParty
  async function score(p, find, need = null) { return scoreParty(p.list, { ...fight(), lead: p.lead, find, need, hold: f => { halt = f; } }); }
  async function work(find, need = null) {
    const me = ++n, p = now(); if (find) { busy = 'Working out this party\'s turns. About 20 seconds…'; show(); }
    try { const r = await score(p, find, need); if (me !== n) return; busy = ''; if (r) mine = r; if (need && r?.keep) r.keep(); }
    catch (e) { console.error(e); if (me !== n) return; busy = ''; mine = { problem: 'The results could not be worked out. Try again.' }; }
    show();
  }
  async function against(id, find = true) {
    const o = others().find(x => x.id === id); if (!o) { vs = null; show(); return; }
    const me = ++n; vs = { id, name: o.name }; if (find) { busy = `Playing ${o.name}. About 20 seconds the first time…`; show(); }
    try { const s = await score(o.make(), find); if (me !== n) return; busy = ''; if (s?.who) { const diff = await differ(mine, s); if (me !== n) return; vs = { ...vs, s, diff }; } else vs = { ...vs, ask: !!s?.ask, problem: s?.problem }; }
    catch (e) { console.error(e); if (me !== n) return; busy = ''; vs = null; toast('The parties could not be compared.'); }
    show();
  }
  async function lookFixes() {
    const me = ++n, p = now(), s = mine; vs = null; fix = { sig, rows: [], notes: [] }; const f = fix, say = t => { if (me !== n) return; busy = `${t}…`; show(); }; say('Starting');
    try {
      const r = await findFixes({ p, s, fight: fight(), hpMin: hpMin(), may: fixer.may(), make: fixer.make, dress: fixer.dress, step: say, hold: x => { halt = x; }, found: l => { if (me === n) { f.rows = [...l]; show(); } } });
      if (me !== n || !r) return; f.rows = r.fixes; f.notes = r.notes; f.done = true;
    } catch (e) { console.error(e); if (me !== n) return; toast('The fixes could not be tried.'); f.done = true; }
    busy = ''; halt = null; show();
  }
  // puts a fix in the party, with the turns it was tried on; undo puts both back
  function tryFix(x) {
    stop(); const back = x.s.keep(); fix.on = x; fix.put = true; const undo = fixer.use(now().list, x.list, x.lead);
    fix.undo = () => { stop(); back(); const f = fix; f.on = null; f.sigOn = null; sig = null; undo(); draw(); }; sig = null; draw();
  }
  const btn = (t, fn, cls = '') => h(`button.btn.sm${cls}`, { type: 'button', onclick: fn }, t);
  const tile = (label, big, small, ok = null) => h('li', { 'data-ok': ok == null ? null : String(ok) }, h('span.dim', label), h('b', big), small ? h('span.small.dim', small) : null);
  function show() {
    const p = now(), min = hpMin(), line = min || FRAGILE; if (!p.list.length) { put(el); return; }
    const wait = busy ? h('div.lab-go', btn('Stop', () => { stop(); if (vs && !vs.s) vs = null; if (fix && !fix.on && !fix.done) { if (fix.rows.length) { fix.done = true; fix.notes = ['Stopped before everything was tried.']; } else fix = null; } show(); }), h('span.lab-live.small', { role: 'status' }, busy), fix && !fix.on && !fix.done ? h('span.small.dim', 'A minute or two in all. Fixes appear as they are found.') : null) : null;
    if (!mine?.who) { put(el, group('Results', 'gold', null, null, wait || (mine?.ask ? h('div.lab-go', btn('Check this party', () => work(true), '.gold'), h('span.small.dim', 'Finds its best turns with this gear. About 20 seconds.')) : h('p.dim', mine?.problem || 'Reading the party…')))); return; }
    const s = mine, v = verdict(s, min), f = fight();
    put(el, group('Results', 'gold', null, null,
      h('p.small.dim', `Played ${f.title}, over ${s.turns} turns.`),
      h('p.lab-verdict', { 'data-ok': String(v.ok), role: 'status' }, v.text),
      h('ul.lab-tiles', tile(`Burst, turn ${s.at}`, qa(s.burst), 'before the boss\'s DEF or SPR'), tile('Next full burst', s.again ? `Turn ${s.again.t}` : 'None', s.again ? qa(s.again.d) : `within ${s.turns} turns`, s.again ? null : 0),
        tile('Lowest HP', fmt.num(s.low.hp), s.low.name, s.low.hp < line ? 1 : 2), tile('Worst turn', `${pc(s.cut)} less damage`, 'taken by everyone', s.cut < .5 ? 0 : s.cut < .7 ? 1 : 2)),
      h('ul.lab-who', s.who.map(m => h('li', m.icon ? img(m.icon, '', { w: 32, h: 22, cls: 'uic' }) : null, h('b', m.name), h('span.dim', [`${pc(m.share)} of the burst`, `${fmt.num(m.hp)} HP`, m.lead ? 'leader' : null, m.friend ? 'friend' : null].filter(Boolean).join(' · '))))),
      h('p', h('b', 'Missing on the burst turn: '), s.gaps.length ? s.gaps.map(([t, w]) => `${t} (${w})`).join('; ') : 'nothing. Every buff and debuff it counts is up.'),
      s.wall ? h('p.small', `By the damage formula, this takes the boss's ${fmt.compact(s.wall.hp)} HP by turn ${s.at} unless its DEF or SPR, after breaks, is over ${fmt.compact(Math.floor(s.wall.def))}. The real value isn't in the data.`) : null,
      p.note ? h('p.small.dim', p.note) : null,
      h('details.lab-all', h('summary', 'Everything checked'), h('ul.lab-ready', s.report.map(x => h('li', { 'data-ok': String(x.ok) }, mark(x.ok), h('span', h('b', x.name), h('span.dim', x.text)))))),
      fixes(s, min),
      wait || h('div.lab-go', !fix && fixable(s, min) ? btn('How to fix this', lookFixes, '.gold') : null, compareWith(), btn('Look for better turns', () => { vs = null; if (!fix?.on) fix = null; work('more'); }, '.ghost'), btn('See the turns', plan, '.ghost')),
      vs ? versus(p, s, min) : null));
  }
  function fixes(s, min) {
    if (!fix) return null; const word = ['weak', 'partly', 'good'], x = fix.on;
    if (x) return h('div.lab-fixed', { role: 'status' }, h('p', h('b', 'Fix in place: '), `${x.title}. Save the party to keep it.`), h('div.lab-go', btn('Undo this fix', fix.undo), !busy && fixable(s, min) ? btn('Look for more fixes', lookFixes, '.ghost') : null));
    const price = d => (Math.abs(d) <= TIE ? `About the same burst (${d < 0 ? '−' : '+'}${pc(Math.abs(d))})` : d < 0 ? `${pc(-d)} less burst` : `${pc(d)} more burst`);
    const row = (x, i) => h('li', h('div.lab-ph', h('b', x.title), h('b.lab-pg', qa(x.s.burst))), h('ul',
      h('li.lab-ok', x.c.better.map(([n, a, b]) => `${n}: ${word[a]} → ${word[b]}`).concat(x.c.frail[1] < x.c.frail[0] ? [`fragile units: ${x.c.frail[0]} → ${x.c.frail[1]}`] : [], Math.abs(x.c.cut[1] - x.c.cut[0]) > .05 ? [`worst turn: ${pc(x.c.cut[0])} → ${pc(x.c.cut[1])} less damage`] : []).join('; ')),
      x.c.worse.length ? h('li.lab-wk', x.c.worse.map(([n, a, b]) => `${n}: ${word[a]} → ${word[b]}`).join('; ')) : null,
      h('li', `${price(x.c.burst)}. Lowest HP ${fmt.num(x.c.hp[1])}${x.c.hp[1] === x.c.hp[0] ? ', as now' : `, was ${fmt.num(x.c.hp[0])}`}.`), h('li.dim', x.text)), btn('Try it', () => tryFix(x), i || busy ? '' : '.gold'));
    return h('section.lab-find', { 'aria-label': 'How to fix this' }, h('h3', 'How to fix this'), fix.rows.length ? [h('p.small.dim', 'Each one was played on its own in this fight. Best trade first.'), h('ol.lab-pull', fix.rows.map(row))] : fix.done ? h('p', 'Nothing tried here made this party safer.') : null,
      fix.done ? [fix.notes.map(t => h('p.small.dim', t)), h('div.lab-go', btn('Close the fixes', () => { fix = null; show(); }, '.ghost'))] : null);
  }
  function compareWith() {
    const l = others(); if (!l.length) return h('span.small.dim', 'Save another party or team to compare it with this one.');
    return h('label.lab-cmp', h('span', 'Compare with'), h('select', { onchange(e) { if (e.target.value) against(e.target.value); else { vs = null; show(); } } }, h('option', { value: '' }, 'Choose a party'), l.map(o => h('option', { value: o.id, selected: vs?.id === o.id || null }, o.name))));
  }
  function versus(p, s, min) {
    if (busy) return null; if (vs.problem) return h('p.lab-warn', `${vs.name}: ${vs.problem}`);
    if (!vs.s) return vs.ask ? h('div.lab-go', btn(`Compare with ${vs.name} again`, () => against(vs.id)), h('span.small.dim', 'Its turns have to be worked out for this fight.')) : null;
    const o = vs.s, d = vs.diff, w = weigh({ name: 'This party', s }, { name: vs.name, s: o }, min), use = others().find(x => x.id === vs.id)?.use;
    const row = (t, a, b, best = 0) => h('tr', h('th', { scope: 'row' }, t), h('td', { class: best > 0 ? 'best' : null }, a), h('td', { class: best < 0 ? 'best' : null }, b)), tie = (a, b) => (Math.abs(a - b) <= TIE * Math.max(a, b) ? 0 : a - b);
    const at = (r, k) => r.report.find(x => x.k === k), cell = x => h('span', { 'data-ok': String(x.ok) }, mark(x.ok), ' ', x.text), list = l => (l.length ? l.join(', ') : '–');
    return h('section.lab-vs', { 'aria-label': `This party and ${vs.name}` },
      h('p.lab-verdict', { 'data-ok': w.win == null ? '1' : '2', role: 'status' }, w.text),
      h('div.tbl-wrap', h('table.tbl', h('thead', h('tr', h('th', { scope: 'col' }, ''), h('th', { scope: 'col' }, 'This party (on screen)'), h('th', { scope: 'col' }, vs.name))),
        h('tbody', row(`Burst, turn ${s.at}`, qa(s.burst), qa(o.burst), tie(s.burst, o.burst)), row(`All ${s.turns} turns`, qa(s.all), qa(o.all), tie(s.all, o.all)), row('Lowest HP', `${fmt.num(s.low.hp)} (${s.low.name})`, `${fmt.num(o.low.hp)} (${o.low.name})`, tie(s.low.hp, o.low.hp)), row('Worst turn', `${pc(s.cut)} less damage`, `${pc(o.cut)} less damage`, tie(s.cut, o.cut)), row('Leader', s.leader, o.leader),
          s.report.filter(x => x.k !== 'burst').map(x => { const y = at(o, x.k); return row(x.name, cell(x), cell(y), x.ok - y.ok); }), row('Missing on the burst', list(s.gaps.map(g => `${g[0]} (${g[1]})`)), list(o.gaps.map(g => `${g[0]} (${g[1]})`)))))),
      h('p', h('b', 'Units: '), d.a.length || d.b.length ? `only in this party: ${list(d.a)}. Only in ${vs.name}: ${list(d.b)}.` : 'the same in both.'),
      d.gear.length ? h('details.lab-all', { open: d.gear.length < 4 || null }, h('summary', `Different gear on ${d.gear.length} shared unit${d.gear.length > 1 ? 's' : ''}`), h('div.tbl-wrap', h('table.tbl', h('thead', h('tr', h('th', { scope: 'col' }, 'Unit'), h('th', { scope: 'col' }, 'This party'), h('th', { scope: 'col' }, vs.name))),
        h('tbody', d.gear.map(g => row(g.name, h('ul', h('li.dim', `${fmt.num(g.hp[0])} HP`), g.a.map(x => h('li', x))), h('ul', h('li.dim', `${fmt.num(g.hp[1])} HP`), g.b.map(x => h('li', x))))))))) : h('p.dim', 'Units in both parties wear the same gear.'),
      h('p.fine', `Both are played against the same fight, with the same search for turns. A burst within ${pc(TIE)} counts as the same, because the search for turns can differ by that much.`),
      h('div.lab-go', use ? btn(`Switch to ${vs.name}`, () => { vs = null; use(); }) : null, btn('Close the comparison', () => { vs = null; show(); }, '.ghost')));
  }
  return { draw, results: () => (mine?.who ? mine : null), check: need => work(true, need) }; // check: as the button does, with what the turns must look after
}
