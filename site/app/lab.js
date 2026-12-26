// lab.js (Team Lab): the Turn planner, #/turns. Pick up to six units, a boss race and gear; it plays the fight turn by turn, shows what
// each limit burst hits for and what is missing, finds a turn order by itself, and lets every move be changed by hand.
import { G, load, store, h, put, img, fmt, toast, closeFromOutside } from './core.js';
import { simulate, slotsIn, leadOf, shielded, hittersOf, partlyCounted, ELS } from './lab-sim.js';
import { unitCats } from './stats.js';
import { gearOf } from './lab-gearof.js';
import { isOffline } from './offline.js';
import { gearPanel, waysTo } from './gearview.js';
import { ownedCounts } from './copies.js';
import { unitIndex, unitMoves, pickFor, JOB } from './lab-units.js';
import { bestUnits, whyOf, jobsFor, KINDS } from './lab-best.js';

const RACES = ['Any race', 'Beasts', 'Birds', 'Aquatics', 'Demons', 'Humans', 'Machines', 'Dragons', 'Fairies', 'Insects', 'Stones', 'Plants', 'Reapers'];
const GEARS = [['sig', 'Signature', 'Everything in the game but Clash of Wills gear: trust rewards, crafted, quest and shop pieces'], ['free', 'No extra pulls', 'Crafted, quest and shop pieces, and one copy of the six units\' own trust rewards'], ['best', 'Clash of Wills', 'The strongest sets, with Celestite gear'], ['team', 'From the Team Builder', 'Whatever each unit wears there']];
const SHORT = { 'R&L': 'Rain & Lasswell', Daisy: 'Daisy', Rhus: 'Rhus', Taivas: 'Taivas', Lasswell: 'Lasswell', Fina: 'Fina' };
const TEAMS = { six: ['R&L', 'Daisy', 'Rhus', 'Taivas', 'Lasswell', 'Fina'], core: ['R&L', 'Daisy', 'Rhus', 'Taivas', 'Lasswell'], swing: ['R&L', 'Daisy', 'Rhus', 'Lasswell', 'Fina'] };
const TEAMN = { six: 'All six', core: 'Core five', swing: 'Fina for Taivas' };
const qa = d => (d >= 1e15 ? `${fmt.num(Math.round(d / 1e15))} Qa` : d >= 1e14 ? `${(d / 1e15).toFixed(1)} Qa` : d > 0 ? '<0.1 Qa' : '–');
const base = m => m.split('>')[0], clone = x => JSON.parse(JSON.stringify(x)), pct = n => `${fmt.num(Math.round(n))}%`;
const scoped = k => `${isOffline() ? 'offline.' : ''}${k}`;

export async function turnsView(_, q) {
  const [K0, P, PU, ui, cats, IX] = await Promise.all([load('data/lab/kits.json'), load('data/lab/presets.json'), load('data/lab/pulls.json').catch(() => null), load('data/units.json'), unitCats(), unitIndex()]), K = K0 && { ...K0, units: { ...K0.units } };
  if (!K || !P) return h('div.page', h('h1.page-title', 'Turn planner'), h('p', 'Its data is missing (data/lab).'));
  const icon = u => ui.rows[K.units[u].uid]?.[ui.fields.indexOf('icon')], byUid = Object.fromEntries(K.order.map(u => [K.units[u].uid, u]));
  const catOf = {}, KL = { units: {} }; // for the leader skill: each unit's groups, and what each leader names
  const plainName = s => s.toLowerCase().replace(/^the /, '');
  // a second copy of a unit is "Daisy#2": the same moves, its own gear, MP and cooldowns
  const know = (u, U, name) => { for (const k of [u, `${u}#2`]) { K.units[k] = U; SHORT[k] = k === u ? name : `${name} (2nd)`; catOf[k] = [...(cats(U.uid) || [])].map(plainName); KL.units[k] = { lead: U.lead.map(([n, w]) => [n, plainName(w)]) }; } };
  for (const u of K.order) know(u, K.units[u], SHORT[u]);
  // the other Neo Vision+ units: known by their id, read when they join. Some have two forms with one name.
  const twin = {}; for (const i in IX || {}) (twin[IX[i].n] ??= []).push(i);
  const nameOf = i => `${IX[i].n}${twin[IX[i].n].length > 1 && i !== twin[IX[i].n][0] ? ' (shifted)' : ''}`;
  const join = async i => { if (K.units[i]) return true; if (!IX?.[i] || IX[i].k) return false; const U = await unitMoves(i); if (!U) return false; U.name = nameOf(i); know(i, U, U.name); return true; };

  /* ---------- state: address first, then the last visit ---------- */
  const last = store.get('lab.last', {}) || {}, asked = (q?.get('u') || '').split(',').filter(Boolean), want = (asked.length ? asked : last.order || []).map(x => String(x).replace(/#2$/, ''));
  for (const x of new Set(want)) if (!byUid[x]) await join(x);
  const skipped = asked.filter(x => !byUid[x] && !K.units[x]);
  const from = asked.map(x => byUid[x] || (K.units[x] ? x : null)).filter(Boolean).map((u, i, l) => (l.indexOf(u) < i ? `${u}#2` : u)).filter(u => K.units[u]);
  const st = { order: [...new Set(from.length ? from : last.order?.filter(u => K.units[u]) || K.order)].slice(0, 6), lead: null, race: 0, gear: 'sig', turns: 8, burst: 3, jobs: {} };
  st.race = Math.min(12, Math.max(0, +(q?.get('race') ?? last.race ?? 0) || 0));
  st.gear = GEARS.some(g => g[0] === (q?.get('gear') ?? last.gear)) ? q?.get('gear') ?? last.gear : 'sig';
  st.lead = K.units[last.lead] ? last.lead : 'Rhus';
  st.turns = [3, 5, 8].includes(last.turns) ? last.turns : 8;
  st.burst = Math.min(st.turns, [2, 3, 4].includes(last.burst) ? last.burst : 3); st.jobs = Object.fromEntries(Object.entries(last.jobs || {}).filter(([u, j]) => K.units[u] && j && JOB[j]));
  const goal = () => ({ burst: st.burst, jobs: Object.fromEntries(st.order.filter(u => st.jobs[u]).map(u => [u, st.jobs[u]])) }), leads = () => leadOf(KL, lead(), st.order, catOf);
  const GEARV = 1; // goes up when the picker or its data changes, so old picks aren't used again
  let pickN = 0, waiting = false, plan = null, gear = {}, out = null, notes = [], busy = null, undo = [], teamGear = {}, halt = null, found = null, finding = null;
  const leadIn = order => (order.includes(st.lead) ? st.lead : order.find(u => K.units[u].lead.length) || order[0]), lead = () => leadIn(st.order);
  const raceKey = () => (st.race ? K.races[st.race - 1] : 'any');
  const key = () => `${[...st.order].sort().join('+')}|${st.race}|${st.gear}|${st.turns}|b${st.burst}|${st.order.filter(u => st.jobs[u]).sort().map(u => (st.jobs[u] === 'S' ? u : `${u}:${st.jobs[u]}`)).join('+')}`;
  const known = () => Object.keys(TEAMS).find(k => TEAMS[k].length === st.order.length && TEAMS[k].every(u => st.order.includes(u)));
  const setOf = () => (st.gear === 'team' ? 'sig' : st.gear); // the prepared sets and turns this gear choice starts from
  const plans = () => store.get('lab.plans2', {}) || {};
  const keep = () => { const all = plans(); delete all[key()]; all[key()] = plan; const k = Object.keys(all); while (k.length > 40) delete all[k.shift()]; store.set('lab.plans2', all); };
  const stock = () => { const k = st.burst === 3 && !st.order.some(u => st.jobs[u]) && known(), p = k && P.plans[k][setOf()][raceKey()]; if (!p) return null; const o = {}; for (let t = 1; t <= st.turns; t++) o[t] = clone(p[t]); return o; };
  const blank = () => Object.fromEntries(Array.from({ length: st.turns }, (_, i) => [i + 1, Object.fromEntries(st.order.map(u => [u, 'LB']))]));
  const usable = p => p && Object.keys(p).length === st.turns && Object.values(p).every(x => st.order.every(u => x[u] === 'LB' || x[u] === 'ATK' || (Array.isArray(x[u]) && x[u].every(m => K.units[u].moves[base(m)]))));

  const partyEl = h('div'), pickEl = h('div'), setEl = h('div.lab-set'), sumEl = h('div'), goEl = h('div.lab-go'), turnsEl = h('div.lab-turns'), gearEl = h('div.lab-gear'), pullEl = h('div'), live = h('p.lab-live.small', { role: 'status' });

  // gear for a party: the Team Builder's if that was asked for, else the prepared sets, else picked now from what the others leave, and kept.
  // held: gear the others keep, so only the newcomer (the last unit) needs a pick. -> { got, team, none } or null when stopped
  async function gearFor(order, jobs, leader, { go, say = () => {}, held = null }) {
    const g = P.gear[setOf()][raceKey()], got = {}, team = {}, none = []; let tag = '';
    for (const u of order) if (g[u] && !jobs[u]) got[u] = g[u];
    if (st.gear === 'team') {
      const L = (store.get(scoped('team.loadout'), []) || []).filter(Boolean);
      for (const u of order) { const same = L.filter(x => x.id === K.units[u].uid), m = same[u.endsWith('#2') ? 1 : 0], x = m ? await gearOf(m, !!K.units[u].mag).catch(e => { console.error(e); return null; }) : null; if (x) { got[u] = x; team[u] = 1; } else none.push(u); }
      let n = 0; for (const c of JSON.stringify(Object.keys(team).map(u => got[u].b))) n = n * 31 + c.charCodeAt(0) | 0; tag = `|team${n}`;
    }
    const rest = order.filter(u => !got[u]), who = order.at(-1);
    if (rest.length) {
      const id = `${GEARV}|${setOf()}|${st.race}|${[...order].sort().map(u => u + (jobs[u] ? `:${jobs[u]}` : '')).join('+')}|${leader}${tag}`; let mine = (store.get('lab.gear', {}) || {})[id];
      if (!mine || rest.some(u => !mine[u])) {
        const only = held && rest.includes(who) && rest.every(u => u === who || held[u]) ? [who] : rest; if (only !== rest) for (const u of rest) if (u !== who) got[u] = held[u];
        mine = await pickFor(K, order, only, { set: setOf(), race: st.race, leads: leadOf(KL, leader, order, catOf), jobs, worn: got, stopped: () => !go(), step: (i, n, m) => { if (go()) say(m.unit, i, n); } });
        if (!go() || !mine) return null;
        if (only !== rest) mine = { ...Object.fromEntries(rest.filter(u => u !== who).map(u => [u, held[u]])), ...mine };
        const now = store.get('lab.gear', {}) || {}; now[id] = mine; const k = Object.keys(now); while (k.length > 40) delete now[k.shift()]; store.set('lab.gear', now);
      }
      Object.assign(got, mine);
    }
    return { got, team, none };
  }
  async function useGear() {
    notes = []; gear = {}; const me = ++pickN;
    const r = await gearFor(st.order, st.jobs, lead(), { go: () => me === pickN, say: (u, i, n) => { if (!waiting) { waiting = true; draw(); } live.textContent = `Choosing gear for ${SHORT[u]}${n > 1 ? ` (${i + 1} of ${n})` : ''}…`; } });
    if (me !== pickN || !r) return false;
    if (waiting) live.textContent = ''; waiting = false; teamGear = r.team;
    const lack = st.order.filter(u => !r.got[u]); if (lack.length) { notes.push(`No gear could be picked for ${lack.map(u => SHORT[u]).join(', ')}.`); return false; }
    gear = r.got; if (r.none.length) notes.push(`${r.none.map(u => SHORT[u]).join(', ')} ${r.none.length > 1 ? 'have' : 'has'} no gear in the Team Builder yet, so the Signature set is used. Add ${r.none.length > 1 ? 'them' : 'the unit'} there and press "Equip this party".`);
    return true;
  }
  const run = p => simulate(K, st.order, p, gear, st.race, leads());
  async function refresh(replan = true) {
    stop();
    if (!st.order.length) { plan = null; out = null; draw(); return; }
    plan = null; const ready = await useGear().catch(e => { console.error(e); waiting = false; notes.push('The gear could not be picked. Try again.'); return false; }); if (!ready) { if (!waiting) draw(); return; } drawPulls().catch(e => console.error(e));
    if (replan) { undo = []; const p = plans()[key()]; plan = usable(p) ? p : stock() || blank(); }
    save(); draw();
    if (replan && !usable(plans()[key()]) && !stock()) search(false, true); // no prepared plan for this party: look for one
  }
  function save() {
    store.set('lab.last', { order: st.order, lead: st.lead, race: st.race, gear: st.gear, turns: st.turns, burst: st.burst, jobs: st.jobs });
    if (/^#\/turns(\?|$)/.test(location.hash)) history.replaceState(null, '', `#/turns?${new URLSearchParams({ u: st.order.map(u => K.units[u].uid).join(','), race: st.race, gear: st.gear })}`);
  }
  const change = fn => { undo.push(clone(plan)); if (undo.length > 30) undo.shift(); fn(); keep(); draw(); };

  /* ---------- the search ---------- */
  function stop() { pickN++; waiting = false; if (halt) { halt(); halt = null; } finding = null; if (busy) { busy.terminate(); busy = null; } }
  function search(start, first = false) {
    stop(); const w = busy = new Worker(new URL('./lab-worker.js', import.meta.url), { type: 'module' }), was = run(plan), T0 = st.burst, sum = o => o.tot[T0 - 1];
    live.textContent = first ? 'No prepared plan for this party yet, so one is being worked out…' : 'Searching…'; drawGo();
    const end = msg => { if (busy === w) busy = null; w.terminate(); live.textContent = msg; drawGo(); };
    w.onerror = () => end('The search could not run in this browser.');
    w.onmessage = ({ data }) => {
      if (busy !== w) return;
      if (data.error) return end(`The search stopped: ${data.error}`);
      if (data.p != null) { live.textContent = `Searching… ${Math.round(data.p * 100)}%`; return; }
      const r = data.done, now = run(r.plan);
      if (r.bad.length) return end('No plan without problems came out. Try again, or change the team.');
      if (!first && data.worth && r.v <= data.worth * 1.001 && !was.bad.length) return end('Nothing better found this time. The plan is unchanged.');
      const d = sum(was) ? Math.round((sum(now) / sum(was) - 1) * 100) : null;
      end(`Plan found: ${qa(sum(now))} on turn ${T0}${!first && d != null && !was.bad.length ? ` (${d >= 0 ? '+' : ''}${d}% against the one before)` : ''}.`);
      change(() => { plan = r.plan; });
    };
    w.postMessage({ K: { units: Object.fromEntries(st.order.map(u => [u, K.units[u]])), races: K.races, tap: K.tap }, order: st.order, gear, race: st.race, lead: leads(), was: first ? null : plan, o: { goal: goal(), turns: st.turns, ms: start ? 10000 : 18000, seed: Math.floor(Math.random() * 1e9), start: start ? plan : null } });
  }

  /* ---------- the free place: who fits this party best ---------- */
  const sigNow = () => `${st.race}|${st.gear}|${st.turns}|${st.burst}`;
  async function findUnit(kind) {
    const back = { order: st.order.slice(), jobs: { ...st.jobs }, lead: st.lead, plan: clone(plan) }, was = st.order[5] || null, sig = sigNow();
    stop(); found = null; const me = ++pickN, go = () => me === pickN; finding = { p: 0, t: 'Getting every unit\'s moves' }; draw();
    const say = (p, t) => { if (go()) { finding = { p, t }; drawPick(); } };
    try {
      // the sixth goes; if a second copy stays behind, it becomes the first
      let five = st.order.slice(0, 5); const alone = five.find(u => u.endsWith('#2') && !five.includes(u.slice(0, -2))), ren = u => (u === alone ? u.slice(0, -2) : u); five = five.map(ren);
      const jobs = Object.fromEntries(st.order.slice(0, 5).filter(u => st.jobs[u]).map(u => [ren(u), st.jobs[u]])), start = alone ? null : plan;
      const [fit] = await Promise.all([load('data/lab/units-gear.json').catch(() => ({})), Promise.all(Object.keys(IX).filter(i => !IX[i].k).map(join))]);
      const own = await gearFor(five, jobs, leadIn(five), { go, say: u => say(0, `Choosing gear for ${SHORT[u]}`) }); if (!own || !go()) { if (go()) throw new Error('no gear'); return; }
      const row = u => IX[K.units[u].uid] || {}, all = [...K.order, ...Object.keys(IX).filter(i => !IX[i].k && K.units[i])].flatMap(u => (!five.includes(u) ? [u] : five.includes(`${u}#2`) ? [] : [`${u}#2`]));
      const cands = all.flatMap(u => jobsFor(K.units[u], row(u), kind).map(job => ({ u, job }))), boost = (o, l) => { const by = leadOf(KL, l, o, catOf); return { lead: l, by, n: Object.values(by).reduce((a, b) => a + b, 0) }; };
      // the newcomer leads only if that reaches more of the party
      const leads = order => { const a = boost(order, leadIn(order)), b = order.length > five.length ? boost(order, order.at(-1)) : a; return b.n > a.n ? b : a; };
      const r = await bestUnits({ K, five, jobs, kind, cands, gear5: own.got, quick: u => { const b = u.replace(/#2$/, ''); return own.got[b] || P.gear.sig[raceKey()][b] || fit[b]; }, leads, race: st.race, turns: st.turns, burst: st.burst, start, keep: was && ren(was), step: say, hold: f => { halt = f; },
        gearFor: async (o, js, l, held) => { const x = await gearFor(o, js, l, { go, held }); return x && o.every(u => x.got[u]) ? x.got : null; } });
      if (!r || !go()) return; halt = null; finding = null;
      if (!r.list.length) { drawPick(); toast('No unit fits that job here'); return; }
      found = { five, kind, sig, back, was, base: r.base, list: r.list }; useFound(r.list[0]);
    } catch (e) { console.error(e); if (go()) { stop(); draw(); toast('The search for a unit stopped. Try again.'); } }
  }
  function useFound(x) { st.order = x.order.slice(); st.jobs = { ...x.jobs }; st.lead = x.lead; plan = clone(x.plan); keep(); refresh(); }
  function drawPick() {
    if (!IX || !st.order.length) { put(pickEl); return; }
    if (finding) { put(pickEl, h('div.lab-find', h('div.lab-go', h('button.btn.sm', { type: 'button', onclick() { stop(); draw(); if (!usable(plan)) refresh(); } }, 'Stop'), h('span.lab-live.small', { role: 'status' }, `${finding.t}… ${Math.round(finding.p * 100)}%`)), h('progress', { max: 1, value: finding.p, 'aria-label': 'Search for a unit' }))); return; }
    const n = st.order.length, F = found && found.sig === sigNow() && found.five.every((u, i) => st.order[i] === u) && (n === found.five.length || found.list.some(x => x.u === st.order.at(-1))) ? found : null;
    put(pickEl, h('div.lab-f', { role: 'group', 'aria-label': 'Pick a unit for me' }, h('b.lab-l', n > 5 ? 'Find a better sixth unit' : n === 5 ? 'Pick the sixth unit for me' : 'Pick the next unit for me'), h('div.lab-c', KINDS.map(([k, t, title]) => h('button.chip', { type: 'button', title, disabled: !plan || waiting || null, 'aria-pressed': String(F?.kind === k), onclick: () => findUnit(k) }, t)))),
      F ? h('div.lab-find', h('p.small', `Best for this party, tried with gear and turns. Without a ${F.five.length === 5 ? 'sixth' : 'new'} unit the burst is ${qa(F.base.tot[st.burst - 1])}.`), h('ol.lab-pull', F.list.map(x => { const on = st.order.at(-1) === x.u && n > F.five.length, d = x.tot[st.burst - 1], b0 = F.base.tot[st.burst - 1];
        return h('li', { 'data-on': on ? '1' : null }, h('div.lab-ph', img(icon(x.u), '', { w: 42, h: 28, cls: 'uic' }), h('span', h('b', SHORT[x.u]), h('span.dim', ` · ${JOB[x.job]}${x.u === F.was ? ' · had this place before' : ''}`)), h('b.lab-pg', `${qa(d)}${b0 ? ` (${d >= b0 ? '+' : '−'}${Math.abs(Math.round((d / b0 - 1) * 100))}%)` : ''}`)),
          h('ul', whyOf(x, F.base, F.five, st.burst, qa).map(t => h('li', t)), x.lead === x.u ? h('li', 'Leads the party: its leader skill reaches more of these units') : null), on ? h('span.pill', { 'data-tone': 'gold' }, 'In the party') : h('button.btn.xs', { type: 'button', onclick: () => useFound(x) }, 'Use this one')); })),
        h('button.btn.sm.ghost', { type: 'button', onclick() { const b = F.back; found = null; st.order = b.order; st.jobs = b.jobs; st.lead = b.lead; plan = b.plan; keep(); refresh(); } }, 'Put my party back')) : null);
  }

  /* ---------- drawing ---------- */
  const chips = (label, list, now, set) => h('div.lab-f', { role: 'group', 'aria-label': label }, h('b.lab-l', label), h('div.lab-c', list.map(([v, t, title]) => h('button.chip', { type: 'button', title, 'aria-pressed': String(v === now), onclick: () => set(v) }, t))));
  function drawParty() {
    const got = st.order.length ? leads() : {}, covers = u => Object.values(leadOf(KL, u, st.order, catOf)).filter(Boolean).length;
    const move = (i, d) => { const o = st.order; [o[i], o[i + d]] = [o[i + d], o[i]]; keep(); save(); draw(); };
    put(partyEl, h('div.lab-party', st.order.map((u, i) => h('div.lab-u', { 'data-lead': u === lead() ? '1' : null },
      img(icon(u), '', { w: 56, h: 38, cls: 'uic' }), h('a.lab-un', { href: `#/unit/${K.units[u].uid}` }, K.units[u].name),
      h('div.lab-ub', h('button.btn.xs.ghost', { type: 'button', disabled: !i || null, 'aria-label': `${SHORT[u]} acts earlier`, onclick: () => move(i, -1) }, '◀'),
        K.units[u].lead.length ? h('button.btn.xs.ghost', { type: 'button', 'aria-pressed': String(u === lead()), title: 'Party leader. The numbers: how many of this party get the boost', onclick() { st.lead = u; save(); draw(); } }, `${u === lead() ? '★ Leader' : 'Lead'} (${covers(u)}/${st.order.length})`) : null,
        h('button.btn.xs.ghost', { type: 'button', disabled: i === st.order.length - 1 || null, 'aria-label': `${SHORT[u]} acts later`, onclick: () => move(i, 1) }, '▶'),
        h('select.lab-job', { 'aria-label': `What ${SHORT[u]} does`, title: 'An attacker has to join the burst. The others need not, and wear gear for their job.', onchange(e) { if (e.target.value) st.jobs[u] = e.target.value; else delete st.jobs[u]; refresh(); } }, Object.entries(JOB).map(([v, t]) => h('option', { value: v, selected: (st.jobs[u] || '') === v || null }, t))),
        h('button.btn.xs.ghost', { type: 'button', class: 'lab-x', 'aria-label': `Take ${SHORT[u]} out`, onclick() { st.order.splice(i, 1); if (!u.endsWith('#2')) st.order = st.order.map(w => (w === `${u}#2` ? u : w)); refresh(); } }, '✕')),
      h('p.lab-ld', { 'data-on': got[u] ? '1' : '0', title: got[u] ? `${SHORT[lead()]}'s leader skill covers a group this unit is in` : `This unit is in none of the groups ${SHORT[lead()]}'s leader skill names` }, K.units[lead()].lead.length ? (got[u] ? `✓ Leader boost: ATK and MAG +${fmt.num(got[u])}%` : '✕ No leader boost') : '✕ The leader has no leader skill')))),
      h('div.lab-c', (st.order.length < 6 ? K.order.filter(u => !st.order.includes(u)) : []).map(u => h('button.chip', { type: 'button', onclick() { st.order.push(u); refresh(); } }, img(icon(u), '', { w: 20, h: 20 }), `+ ${SHORT[u]}`)),
        IX && st.order.length < 6 ? h('button.chip.lab-any', { type: 'button', onclick: addAny }, '+ Another unit…') : null,
        st.order.length < 6 ? st.order.filter(u => !u.endsWith('#2') && !st.order.includes(`${u}#2`)).map(u => h('button.chip', { type: 'button', title: 'A second copy: it chains with the first', onclick() { st.order.push(`${u}#2`); refresh(); } }, img(icon(u), '', { w: 20, h: 20 }), `+ 2nd ${SHORT[u]}`)) : null,
        Object.keys(TEAMS).filter(k => k !== known()).map(k => h('button.chip.morechip', { type: 'button', onclick() { st.order = TEAMS[k].slice(); refresh(); } }, TEAMN[k]))),
      h('p.fine', 'Units act from left to right, so put a unit that buffs before the ones it helps. A sixth unit is for events that let you bring your own.'));
    const miss = st.order.filter(u => !got[u]), top = st.order.filter(u => !u.endsWith('#2')).map(u => [u, covers(u)]).sort((a, b) => b[1] - a[1])[0];
    if (miss.length) partyEl.append(h('p.lab-warn', `${miss.map(u => SHORT[u]).join(', ')} ${miss.length > 1 ? 'get' : 'gets'} no leader boost.`, top?.[1] > st.order.length - miss.length ? ` ${SHORT[top[0]]} as leader covers ${top[1]} of ${st.order.length}.` : top?.[1] ? '' : ' Nobody here has a leader skill that fits. That costs +2000% ATK and MAG.'));
  }
  function drawSet() {
    put(setEl, chips('Boss race', RACES.map((r, i) => [i, r]), st.race, v => { st.race = v; refresh(); }), chips('Gear', GEARS, st.gear, v => { st.gear = v; refresh(); }), chips('Turns', [[3, '3'], [5, '5'], [8, '8']], st.turns, v => { st.turns = v; st.burst = Math.min(st.burst, v); refresh(); }), chips('First full burst', [2, 3, 4].filter(t => t <= st.turns).map(t => [t, `Turn ${t}`]), st.burst, v => { st.burst = v; refresh(); }),
      notes.map(n => h('p.lab-warn', n)));
  }
  function drawGo() {
    if (waiting) { put(goEl, live); return; }
    put(goEl, busy ? h('button.btn', { type: 'button', onclick() { stop(); live.textContent = 'Stopped. The plan is unchanged.'; drawGo(); } }, 'Stop')
      : [h('button.btn.gold', { type: 'button', onclick: () => search(false) }, 'Find the best turns'), h('button.btn.sm', { type: 'button', onclick: () => search(true) }, 'Improve this plan')],
      h('button.btn.sm.ghost', { type: 'button', disabled: !undo.length || !!busy || null, onclick() { plan = undo.pop(); keep(); draw(); } }, 'Undo'),
      stock() ? h('button.btn.sm.ghost', { type: 'button', disabled: !!busy || null, onclick: () => change(() => { plan = stock(); }) }, 'Prepared plan') : null, live);
  }
  // a turn's part in the fight
  const fullAt = t => hittersOf(st.order, goal(), K).every(u => out.log[t - 1].hits[u]);
  function roleOf(t) {
    const x = plan[t], fills = f => f[0] === '125' || (f[0] === 'later' && f[4].some(fills));
    const l = [t === st.burst || (t > st.burst && fullAt(t)) ? 'Burst' : t < st.burst ? 'Setup' : 'Recover'];
    if (l[0] !== 'Burst' && st.order.some(u => Array.isArray(x[u]) && x[u].some(m => K.units[u].moves[base(m)].fx.some(fills)))) l.push('Fill LB');
    return l;
  }
  const WHY = { slots: b => `more than ${b.n} moves`, dup: () => 'the same move twice', once: b => `was already used on turn ${b.at} (once per battle)`, first: b => `can't be used before turn ${b.at}`, cd: b => `is on cooldown until turn ${b.at}`, alone: () => 'can\'t share a turn with other moves', uses: b => `can only be used ${b.n} times per battle`, lock: () => 'isn\'t ready: another move or its limit burst turns it on', needLB: () => 'only works the turn after a limit burst', mp: b => `needs ${b.need} MP and has ${b.have}`, gauge: b => `LB gauge is at ${Math.floor(b.have / 60)}%`, unknown: () => 'is not known' };
  const badText = b => `${SHORT[b.u]}: ${b.m ? `${K.units[b.u].moves[b.m]?.n || b.m} ` : ''}${WHY[b.why](b)}`;
  function drawSum() {
    if (!out) { put(sumEl); return; }
    const top = Math.max(...out.tot, 1), T0 = st.burst, B = out.log[T0 - 1], hit = Object.entries(B.hits), A = hittersOf(st.order, goal(), K), all = out.tot.reduce((a, b) => a + b, 0), later = out.log.filter(l => l.t > T0 && fullAt(l.t)), weak = [];
    const span = (f, unit = '%') => { const v = hit.map(([, x]) => f(x)), a = Math.min(...v), b = Math.max(...v), n = x => (unit === 'x' ? x.toFixed(1) : fmt.num(Math.round(x))); return n(a) === n(b) ? `${n(a)}${unit}` : `${n(a)} to ${n(b)}${unit}`; };
    const out1 = A.filter(u => !B.hits[u]); if (out1.length) weak.push(['Burst', `${out1.map(u => SHORT[u]).join(', ')} ${out1.length > 1 ? "don't" : "doesn't"} join on turn ${T0}`]);
    const bare = out.log.filter(l => shielded(l) < .5).map(l => l.t); if (bare.length) weak.push(['Protection', `the whole party takes less than 50% off the damage on turn${bare.length > 1 ? 's' : ''} ${bare.join(', ')}`]);
    for (const l of [B, ...later]) { const say = (n, f, t) => { const w = Object.entries(l.hits).filter(([, x]) => f(x)).map(([u]) => SHORT[u]); if (w.length) weak.push([n, `${w.join(', ')} on turn ${l.t}: ${t}`]); };
      say('Imperil', x => x.res < 200 && x.els.length, 'the boss is below −200% resistance'); say('Element', x => !x.els.length, 'no element, so imperils and element boosts do nothing'); say('Weapon debuff', x => !x.imp, 'none on their weapon'); say('Chain', x => x.chain < x.cap * .9, 'the chain ends before their cap'); say('Leader', x => !x.lead, 'no leader boost'); }
    if (!later.length && st.turns > T0 + 1) weak.push(['Next burst', 'no second turn with every attacker']);
    const gaps = out.log.flatMap(l => st.order.filter(u => Array.isArray(plan[l.t][u]) && plan[l.t][u].length < slotsIn(K, u, plan, l.t)).map(u => `${SHORT[u]} on turn ${l.t}`));
    if (gaps.length) weak.push(['Empty move slots', gaps.join(', ')]);
    if (busy && !all) weak.length = 0;
    put(sumEl, h('div.lab-sum', h('div', h('span.lab-big', qa(B.d)), h('span.dim', ` in the turn ${T0} burst, against ${RACES[st.race].toLowerCase()}`)),
        h('p.lab-next', later.length ? `Next full burst${later.length > 1 ? 's' : ''}: ${later.map(l => `turn ${l.t} (${qa(l.d)})`).join(', ')}. ` : '', `All ${st.turns} turns: ${qa(all)}.`),
        h('div.lab-bars', { role: 'img', 'aria-label': `Damage by turn: ${out.tot.map((d, i) => `turn ${i + 1} ${qa(d)}`).join(', ')}` }, out.tot.map((d, i) => h('a.lab-bar', { href: `#t${i + 1}`, 'data-k': roleOf(i + 1)[0], onclick(e) { e.preventDefault(); document.getElementById(`lab-t${i + 1}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, h('span.lab-bv', d ? fmt.num(Math.round(d / 1e15)) : '–'), h('span.lab-bb', { style: { height: `${Math.max(2, d / top * 84)}px` } }), h('span', `T${i + 1}`), h('span.lab-bk', roleOf(i + 1)[0])))),
        hit.length ? h('div', h('b', `What is up on turn ${T0}`), h('ul.lab-up', [['Leader boost', `${hit.filter(([, x]) => x.lead).length} of ${hit.length} units`], ['ATK/MAG buff', span(x => x.buff)], ['LB damage buff', span(x => x.lb)], ['Boss resistance', `−${span(x => x.res)}`], ['Element boost', span(x => x.amp)], ['Weapon debuff', span(x => x.imp)], ['Killer', span(x => x.kill, 'x')], ['Chain', span(x => x.chain, 'x')], ['Damage taken', `−${Math.round(shielded(B) * 100)}%`]].map(([a, b]) => h('li', h('span.dim', a), h('b', b))))) : null,
        h('div.lab-by', hit.sort((a, b) => b[1].d - a[1].d).map(([u, x]) => h('span', img(icon(u), '', { w: 32, h: 22 }), h('b', ` ${Math.round(x.d / B.d * 100)}% `), h('span.dim', SHORT[u]))))),
      out.bad.length ? h('div.lab-bad', { role: 'alert' }, h('b', `${out.bad.length} thing${out.bad.length > 1 ? 's' : ''} in this plan won't work`), h('ul', out.bad.slice(0, 8).map(b => h('li', `Turn ${b.t}. ${badText(b)}`)))) : null,
      h('details.lab-weak', { open: weak.length < 5 || null }, h('summary', weak.length ? `Weak spots (${weak.length})` : 'No weak spots found'), weak.length ? h('ul', weak.map(([a, b]) => h('li', h('b', `${a}: `), b))) : null));
  }
  const elName = e => (e.length ? e.map(i => ELS[i]).join(' + ') : 'none');
  function drawTurns() {
    if (!out) { put(turnsEl); return; }
    put(turnsEl, out.log.map(l => {
      const t = l.t, bad = out.bad.filter(b => b.t === t), hits = st.order.filter(u => l.hits[u]);
      return h('section.lab-t', { id: `lab-t${t}` }, h('header', h('h3', `Turn ${t}`), roleOf(t).map(r => h('span.pill', { 'data-tone': { Setup: 'cyan', Recover: 'steel', 'Fill LB': 'green', Burst: 'gold' }[r] }, r)), h('span.lab-td', l.d ? qa(l.d) : 'no burst')),
        st.order.map(u => { const A = plan[t][u], mine = bad.filter(b => b.u === u), x = l.hits[u];
          return h('div.lab-r', { 'data-bad': mine.length ? '1' : null, 'data-lb': A === 'LB' ? '1' : null }, h('div.lab-who', img(icon(u), '', { w: 42, h: 28, cls: 'uic' }), h('span', h('b', SHORT[u]), h('span.lab-g', { title: 'LB gauge and MP when the turn starts' }, `LB ${Math.floor(l.lb0[u] / 60)}% · ${fmt.num(l.mp0[u])} MP`))),
            h('ol.lab-m', A === 'LB' ? h('li.lab-lb', 'Limit burst', x ? h('span.dim', ` ${qa(x.d)}`) : null) : A === 'ATK' ? h('li', 'Attack') : A.length ? A.map(m => { const q = K.units[u].moves[base(m)], to = m.split('>')[1]; return h('li', { title: q.d }, q.n, to ? h('span.dim', ` on ${SHORT[to]}`) : null); }) : h('li.dim', 'Nothing chosen')),
            h('button.btn.xs.ghost', { type: 'button', 'aria-label': `Change ${SHORT[u]}, turn ${t}`, onclick: () => edit(t, u) }, 'Change'), mine.length ? h('p.lab-why', mine.map(badText).join('. ')) : null); }),
        hits.length ? h('details.lab-calc', h('summary', hits.length > 1 ? `Tap ${hits.length} limit bursts together: what each gets` : 'What the limit burst gets'), h('div.lab-scroll', h('table', h('thead', h('tr', ['Unit', 'Damage', 'Element', 'ATK/MAG buff', 'LB damage', 'LB power', 'Imperil', 'Element boost', 'Weapon debuff', 'Killer', 'Chain (cap)', 'Leader'].map(c => h('th', c)))),
          h('tbody', hits.map(u => { const x = l.hits[u]; return h('tr', [SHORT[u], qa(x.d), elName(x.els), pct(x.buff), pct(x.lb), `${fmt.num(x.mod)}x`, pct(x.res), pct(x.amp), pct(x.imp), `${x.kill.toFixed(1)}x`, `${x.chain.toFixed(1)}x (${x.cap}x)`, x.lead ? pct(x.lead) : 'none'].map((c, i) => h(i ? 'td' : 'th', c))); }))))) : null,
        h('p.lab-end', `The party takes ${Math.round(shielded(l) * 100)}% less damage: general ${l.mit.g}%, physical ${l.mit.p}%, magic ${l.mit.m}%${l.rev ? ' · auto-revive on everyone' : ''}${l.brk[0] || l.brk[1] ? ` · boss DEF −${l.brk[0]}%, SPR −${l.brk[1]}%` : ''}${[['p', 'physical'], ['m', 'magic']].filter(([k]) => l.cov[k]).map(([k, n]) => ` · ${SHORT[l.cov[k].u]} covers ${n} hits, taking ${Math.round(l.cov[k].r * 100)}% less`).join('')}`));
    }));
  }
  /* ---------- the gear: to the Team Builder, as text, and where to get it ---------- */
  const BUILD = 'Turn planner', KEEP = 'lab.teamBefore', SLOT = { 1: 'Right hand', 2: 'Left hand', 3: 'Head', 4: 'Body', 5: 'Accessory', 6: 'Accessory' };
  const buildOf = u => { const g = gear[u]; return teamGear[u] && st.gear === 'team' ? g.b : { n: BUILD, job: st.jobs[u] || (K.units[u].mag ? 'M' : 'P'), eq: { ...g.b.eq }, mat: g.b.mat.slice(), ...(g.b.vc ? { vc: g.b.vc } : {}), ...(g.b.es ? { es: clone(g.b.es) } : {}) }; };
  function toTeam() {
    const now = store.get(scoped('team.loadout'), []) || [], last = store.get(scoped('team.last'), {}) || {};
    if (last.u && !now.some(x => x?.builds?.[x.b || 0]?.n === BUILD)) store.set(scoped(KEEP), { last, loadout: now }); // the team that was there, for "Bring back"
    const one = u => { const old = st.gear === 'team' && teamGear[u] ? now.find(x => x?.id === K.units[u].uid) : null; return old ? clone(old) : { id: K.units[u].uid, cp: { f: 'NV+', lv: 130, ex: 3, full: 1 }, builds: [buildOf(u)], b: 0 }; };
    // the Team Builder has five places; a sixth unit goes in the friend's
    const five = st.order.slice(0, 5), six = st.order[5], L = Array.from({ length: 6 }, (_, i) => (i < 5 ? (five[i] ? one(five[i]) : null) : six ? one(six) : null)), lead5 = five.indexOf(lead());
    store.set(scoped('team.loadout'), L);
    location.hash = `#/team?${new URLSearchParams({ u: five.map(u => `${K.units[u].uid}~NV3`).join(','), ...(six ? { fr: `${K.units[six].uid}~NV3`, fa: '0' } : { ff: '0' }), goal: 'damage', race: st.race, gear: { best: 'cow', free: 'free' }[st.gear] || 'all', ...(last.pool ? { pool: last.pool } : {}), ...(lead5 >= 0 ? { ld: lead5 } : {}) })}`;
  }
  function backTeam() {
    const k = store.get(scoped(KEEP), null); if (!k) return;
    store.set(scoped('team.loadout'), k.loadout); store.set(scoped('team.last'), k.last); store.set(scoped(KEEP), null);
    location.hash = `#/team?${new URLSearchParams(Object.fromEntries(Object.entries(k.last).filter(([, v]) => v !== '' && v != null)))}`;
  }
  // every piece of the party once: { k, id, n: how many, who: [units] }
  const pieces = () => { const all = new Map(); for (const u of st.order) { const b = gear[u].b || {}; for (const [k, id] of [...Object.keys(b.eq || {}).sort().map(s => ['e', b.eq[s]]), ...(b.mat || []).filter(Boolean).map(m => ['m', m]), ...(b.vc ? [['v', b.vc]] : []), ...(b.es?.id ? [['s', b.es.id]] : [])]) { const x = all.get(k + id) || { k, id: String(id), n: 0, who: [] }; x.n++; if (!x.who.includes(u)) x.who.push(u); all.set(k + id, x); } } return [...all.values()]; };
  /* ---------- any other Neo Vision+ unit ---------- */
  function addAny() {
    const F = [['', 'All'], ['P', 'Physical'], ['M', 'Magic'], ['c', 'Can cover'], ['h', 'Can heal'], ['p', 'Buffs the party']]; let f = '';
    const box = h('input.lab-q', { type: 'search', placeholder: 'Unit name', 'aria-label': 'Unit name', oninput: () => show() }), res = h('ul.lab-pick'), chipsEl = h('div.lab-c'), plain = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
    const dlg = h('dialog.lab-dlg', h('header', h('h2', 'Add a unit'), h('button.btn.sm', { type: 'button', onclick: () => dlg.close() }, 'Done')), box, chipsEl, res);
    const all = Object.keys(IX).filter(i => !IX[i].k).sort((a, b) => IX[b].m - IX[a].m || nameOf(a).localeCompare(nameOf(b)));
    function show() {
      const q = plain(box.value), l = all.filter(i => !st.order.includes(i) && (!q || plain(nameOf(i)).includes(q)) && (!f || (f === 'P' || f === 'M' ? IX[i].b === f : IX[i][f])));
      put(chipsEl, F.map(([v, t]) => h('button.chip', { type: 'button', 'aria-pressed': String(v === f), onclick() { f = v; show(); } }, t)));
      put(res, l.length ? l.map(i => { const x = IX[i]; return h('li', h('button.lab-add', { type: 'button', async onclick() { dlg.close(); if (st.order.length < 6 && await join(i)) { st.order.push(i); refresh(); } else toast('That unit could not be added'); } }, img(ui.rows[i]?.[ui.fields.indexOf('icon')], '', { w: 42, h: 28, cls: 'uic' }), h('span', h('b', nameOf(i)), h('span.lab-mp', [x.b ? (x.b === 'E' ? 'Esper limit burst, damage not counted' : `${x.b === 'M' ? 'Magic' : 'Physical'} limit burst, ${fmt.num(x.m)}x`) : 'Limit burst damage not counted', x.c ? 'can cover' : null, x.h ? 'can heal' : null, x.p ? 'buffs the party' : null, x.s ? 'chains alone' : null].filter(Boolean).join(' · '))))); }) : h('li.dim', 'No unit matches.'));
    }
    show(); document.body.append(dlg); dlg.addEventListener('close', () => dlg.remove()); dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); dlg.showModal();
  }
  async function rowsOf() { const [items, vcs, es] = await Promise.all(['items', 'visioncards', 'espers'].map(f => load(`data/${f}.json`))); return (k, id) => (k === 'v' ? vcs.rows[id] : k === 's' ? es.rows[id] : items.rows[k + id])?.[0] || `No. ${id}`; }
  async function copyText() {
    const name = await rowsOf(), out1 = [`${st.order.map(u => SHORT[u]).join(', ')} · leader ${SHORT[lead()]} · ${RACES[st.race]} · ${GEARS.find(g => g[0] === st.gear)[1]} gear`, ''];
    for (const u of st.order) { const b = gear[u].b || {}; out1.push(K.units[u].name, ...Object.keys(b.eq || {}).sort().map(s => `  ${SLOT[s]}: ${name('e', b.eq[s])}`), ...(b.mat || []).filter(Boolean).map((m, i) => `  Materia ${i + 1}: ${name('m', m)}`), ...(b.vc ? [`  Vision card: ${name('v', b.vc)}`] : []), ...(b.es?.id ? [`  Esper: ${name('s', b.es.id)}`] : []), ''); }
    out1.push('Where to get it');
    for (const p of pieces()) { const w = await waysTo(p.k, p.id).catch(() => []); out1.push(`  ${p.n > 1 ? `${p.n}x ` : ''}${name(p.k, p.id)}: ${w.map(x => x.t).join(' / ') || 'no known source'}`); }
    const text = out1.join('\n');
    try { await navigator.clipboard.writeText(text); toast('Party, gear and sources copied'); } catch { const d = h('dialog.lab-dlg', h('header', h('h2', 'Copy this'), h('button.btn.sm', { type: 'button', onclick: () => d.close() }, 'Done')), h('textarea.lab-text', { readonly: true, rows: 18 })); d.querySelector('textarea').value = text; d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); d.querySelector('textarea').select(); }
  }
  /* ---------- what to pull: units whose trust rewards add the most, on top of gear that takes no pulls ---------- */
  async function drawPulls() {
    const R = PU?.race[raceKey()]; if (!R) { put(pullEl); return; }
    const name = await rowsOf(), six = [...TEAMS.six], total = m => { const o = simulate(K, six, P.plans.six[m][raceKey()], P.gear[m][raceKey()], st.race, leadOf(KL, 'Rhus', six, catOf)); return o.tot[2]; };
    const [a, b, c] = ['free', 'sig', 'best'].map(total), up = x => `${x >= a ? '+' : '−'}${Math.abs((x / a - 1) * 100).toFixed(0)}%`, item = k => h('a', { href: `#/item/${k}` }, name(k[0], k.slice(1)));
    const row = x => { const u = PU.units[x.id], ic = ui.rows[x.id]?.[ui.fields.indexOf('icon')];
      return h('li', h('div.lab-ph', ic ? img(ic, '', { w: 42, h: 28, cls: 'uic' }) : null, h('a.lab-un', { href: `#/unit/${x.id}` }, u.n), h('b.lab-pg', `+${x.g}%`)),
        h('ul', x.put.map(([k, kind, made, who, old, p]) => h('li', h('span.pill', { 'data-tone': kind === 'STMR' ? 'gold' : 'cyan' }, kind), ' ', item(k), made ? ' (crafted from it)' : '', ` on ${SHORT[who]}: +${p}%`, old ? h('span.dim', ' in place of ', name(old[0], old.slice(1))) : null))),
        h('p.fine', u.b.length ? ['Summon: ', ...u.b.flatMap(([id, n, pc, cost], i) => [i ? ' · ' : '', h('a', { href: `#/banner/eo-${id}` }, n), ` (${pc}% a draw, ${cost})`])] : '', !u.b.length && u.s.length ? `Shop: ${u.s[0]}` : '')); };
    put(pullEl, h('details.lab-pd', { open: store.get('lab.pullsOpen', false) || null, ontoggle(e) { if (e.target === e.currentTarget) store.set('lab.pullsOpen', e.currentTarget.open); } }, h('summary', R.order.length ? `${R.order.length} units worth pulling, starting with ${PU.units[R.order[0].id].n} (+${R.order[0].g}%)` : 'No single unit adds anything here'), h('p', `Turn 3 burst with all six, against ${RACES[st.race].toLowerCase()}: `, h('b', qa(a)), ' with no extra pulls, ', h('b', `${qa(b)} (${up(b)})`), ' with every trust reward in the game, ', h('b', `${qa(c)} (${up(c)})`), ' with Clash of Wills gear.'),
      R.order.length ? h('ol.lab-pull', R.order.map(row)) : h('p.dim', 'No single unit adds anything here.'),
      h('details.lab-weak', h('summary', `Each unit on its own (top ${R.each.length})`), h('ol.lab-pull', R.each.map(row))),
      h('p.fine', 'The big number is extra damage for the whole party on the burst turn. The list is in order: each unit is measured with the ones above it already pulled, one TMR and one STMR each, and the wearer\'s other gear may change to suit. The six units themselves are taken as pulled.')));
  }
  let gearN = 0, shown = null;
  async function drawGear() {
    const sig = [gear, st.order.join()]; if (shown && shown[0] === gear && shown[1] === sig[1]) return; shown = sig; // a changed move doesn't change the gear
    const me = ++gearN, list = st.order.map((u, i) => ({ i, m: { u: { icon: icon(u) }, name: K.units[u].name, builds: [{ ...gear[u].b, job: st.jobs[u] || (K.units[u].mag ? 'M' : 'P') }], b: 0 } }));
    const el = await gearPanel(list, { plain: true, stats: async () => null }), name = await rowsOf(); if (me !== gearN) return;
    [...el.querySelectorAll('article.gp')].forEach((a, i) => { const u = st.order[i], g = gear[u]; a.querySelector('.gp-ht').append(h('span.dim.small', st.jobs[u] && g.st ? `HP ${fmt.num(g.st[0])} · DEF ${fmt.num(g.st[1])} · SPR ${fmt.num(g.st[2])} · ${fmt.num(g.mpmax)} MP` : `${K.units[u].mag ? 'MAG' : 'ATK'} ${fmt.num(g.e[0])} · LB damage ${Math.min(300, g.e[1])}% · chain cap ${g.e[3]}x · ${fmt.num(g.mpmax)} MP`)); for (const t of g.x || []) a.append(h('span.fine', t)); if (st.gear === 'team' && !teamGear[u]) a.append(h('span.fine', 'Signature set, because the Team Builder has none')); });
    const own = ownedCounts(), many = pieces().filter(p => p.n > 1 && p.id !== '1500000277'), have = p => (own ? (p.k === 's' ? +own.es.has(p.id) : own[p.k].get(p.id) || 0) : null);
    put(gearEl, h('div.lab-go', h('button.btn.gold', { type: 'button', onclick: toTeam }, 'Open this party in the Team Builder'), h('button.btn.sm', { type: 'button', onclick: copyText }, 'Copy as text'), store.get(scoped(KEEP), null) ? h('button.btn.sm.ghost', { type: 'button', onclick: backTeam }, 'Bring back my earlier team') : null),
      many.length ? h('details.lab-weak', { open: true }, h('summary', `You need more than one of ${many.length} piece${many.length > 1 ? 's' : ''}`), h('ul', many.map(p => h('li', h('b', `${p.n}× ${name(p.k, p.id)}`), ` for ${p.who.map(u => SHORT[u]).join(', ')}${own ? ` (you have ${have(p)})` : ''}`)))) : null, el);
  }
  function draw() { out = plan && st.order.length ? run(plan) : null; drawParty(); drawPick(); drawSet(); drawGo(); drawSum(); drawTurns(); if (out) drawGear(); else { shown = null; gearN++; put(gearEl); } goEl.hidden = !out && !waiting; }

  /* ---------- changing one unit's turn ---------- */
  function edit(t, u) {
    const dlg = h('dialog.lab-dlg'), U = K.units[u], cur = () => plan[t][u];
    const set = v => { change(() => { plan[t][u] = v; }); show(); };
    const show = () => {
      const A = cur(), list = Array.isArray(A) ? A : [], n = slotsIn(K, u, plan, t), room = list.length < n, was = out.bad.length, y = dlg.querySelector('.lab-pick')?.scrollTop || 0;
      const row = (m, ally) => {
        const q = U.moves[m], id = ally ? `${m}>${ally}` : m, on = list.some(x => base(x) === m), p = clone(plan); p[t][u] = [...list, id];
        const r = on ? null : run(p), no = r?.bad.find(b => b.u === u && b.t === t && b.m === m), later = r && !no && r.bad.length > was ? r.bad.find(b => !out.bad.some(x => x.t === b.t && x.u === b.u && x.m === b.m && x.why === b.why)) : null, gain = r && !no ? r.tot.reduce((a, b) => a + b, 0) - out.tot.reduce((a, b) => a + b, 0) : 0;
        return h('li', { 'data-no': no || on ? '1' : null }, h('button', { type: 'button', disabled: on || !room || !!no || null, onclick: () => set([...list, id]) }, h('b', q.n, ally ? ` on ${SHORT[ally]}` : ''), h('span.lab-mp', [q.mp ? `${q.mp} MP` : 'No MP', q.cd ? `ready again ${q.cd + 1} turns later` : null, q.once ? 'once per battle' : null].filter(Boolean).join(' · ')), h('span', q.d),
          on ? h('em', 'In this turn') : no ? h('em', WHY[no.why](no)) : later ? h('em', `Then turn ${later.t}: ${badText(later)}`) : Math.abs(gain) > 5e14 && room ? h('em.lab-gain', `${gain > 0 ? '+' : '−'}${qa(Math.abs(gain))} over the fight`) : null, partlyCounted(q) ? h('small', 'Part of this is not in the damage number') : null));
      };
      put(dlg, h('header', img(icon(u), '', { w: 56, h: 38, cls: 'uic' }), h('h2', `${SHORT[u]}, turn ${t}`), h('button.btn.sm', { type: 'button', onclick: () => dlg.close() }, 'Done')),
        h('div.lab-c', h('button.chip', { type: 'button', 'aria-pressed': String(A === 'LB'), onclick: () => set('LB') }, 'Limit burst'), h('button.chip', { type: 'button', 'aria-pressed': String(Array.isArray(A)), onclick: () => { if (!Array.isArray(A)) set([]); } }, `Moves (${list.length} of ${n})`)),
        out.bad.filter(b => b.t === t && b.u === u).map(b => h('p.lab-why', badText(b))),
        list.length ? h('ol.lab-sel', list.map((m, i) => h('li', h('span', U.moves[base(m)].n, m.includes('>') ? ` on ${SHORT[m.split('>')[1]]}` : ''),
          h('button.btn.xs.ghost', { type: 'button', disabled: !i || null, 'aria-label': 'Earlier', onclick() { const l = list.slice(); [l[i - 1], l[i]] = [l[i], l[i - 1]]; set(l); } }, '▲'), h('button.btn.xs.ghost', { type: 'button', 'aria-label': 'Remove', onclick: () => set(list.filter((_, j) => j !== i)) }, '✕')))) : null,
        Array.isArray(A) ? h('ul.lab-pick', Object.keys(U.moves).flatMap(m => (U.moves[m].ally && st.order.length > 1 ? st.order.filter(w => w !== u).map(w => row(m, w)) : [row(m)]))) : h('p.dim', out.log[t - 1].lb0[u] >= 6000 ? 'The gauge is full.' : 'The gauge is not full when the turn starts. Another unit can still fill it first.'));
      const l = dlg.querySelector('.lab-pick'); if (l) l.scrollTop = y;
    };
    show(); document.body.append(dlg); dlg.addEventListener('close', () => dlg.remove()); dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); dlg.showModal();
  }

  await refresh();
  if (skipped.length) { const names = skipped.map(id => ui.rows[id]?.[0] || id); notes.push(`Not in the planner: ${names.join(', ')}. It knows Neo Vision+ units only.`); drawSet(); }
  const sec = (title, tone, ...kids) => h('section.lab-sec', h('h2.sh', { style: { '--tone': `var(--t-${tone})` } }, title), ...kids);
  return h('div.page.labpage', h('h1.page-title', 'Turn planner'), h('p.dim', 'Set up, burst together, recover, burst again. Every unit is taken as NV+, level 130, EX+3, with its LB full on turn 1.'),
    sec('Party', 'gold', partyEl, pickEl, setEl), sec('Damage', 'nv', goEl, sumEl), sec('Turn by turn', 'cyan', turnsEl), PU ? sec('What to pull', 'gold', pullEl) : null, sec('Gear used here', 'steel', gearEl, h('p.fine', 'To change a piece, open the party in the Team Builder, change it there, and press "Plan the turns". A unit can wear two of the same item if you have two. Some passives only count once: those are left out for the second copy.')),
    sec('How it counts', 'steel', h('ul.thow', ['Damage is worked out from the game\'s own skill data, not measured in a battle. Use it to compare plans.', 'A plan is judged by its first full burst: every attacker\'s limit burst in one turn. Then by how soon and how hard the next ones land, and by the party being protected each turn. Damage in between hardly counts.', 'Limit bursts of one turn are tapped together. The chain is built from the game\'s hit frames: +10% a hit, +40% on the same frame, +20% for a shared element, up to each unit\'s cap.', 'What a limit burst does to the boss helps its own damage that turn, and everyone\'s from the next turn.', 'Only limit bursts are counted. Damage from the moves themselves is left out.', 'Buffs of the same kind don\'t stack: the strongest one counts.', 'Rain & Lasswell\'s LB is refilled for the first five turns in the game files. The companion\'s unit page says three. If turn 4 comes up empty, use Fill LB.', 'The boss is taken to have no resistances of its own, and to keep every debuff.'].map(x => h('li', x)))));
}
