// lab-why.js (Team Lab): why each move and each piece of gear is there. Takes it out, plays the same fight again, and says what got worse.
// Plain functions, no page.
import { simulate, shielded, hittersOf, slotsIn, movesFor } from './lab-sim.js';

const base = m => m.split('>')[0];
const without = (plan, t, u, i) => ({ ...plan, [t]: { ...plan[t], [u]: plan[t][u].filter((_, j) => j !== i) } });
// what one kind of effect is, in a few words; the kinds the damage and protection numbers know
const KIND = { 3: 'ATK/MAG buff', 120: 'LB damage buff', 149: 'element boost', 92: 'physical killers', 93: 'magic killers', 171: 'LB power', 95: 'weapon element', 33: 'imperil', 24: 'stat break', 163: 'weapon debuff', 160: 'field', 125: 'LB fill', 17: 'MP', 64: 'MP', 18: 'physical protection', 19: 'magic protection', 101: 'general protection', 27: 'auto-revive', 96: 'party cover', 2: 'healing', 16: 'healing', 8: 'healing', solo: 'solo chain' };
export function kindsOf(fx) { const o = new Set(); for (const f of fx) { if (f[0] === 'later') kindsOf(f[4]).forEach(k => o.add(k)); else if (KIND[f[0]]) o.add(KIND[f[0]]); } return [...o]; }

/** every chosen move: -> { 'turn unit index': { burst, later, prot: [turns], cov: [[turn, 'p'|'m']], heal: [turns], rev: [turns], breaks: [{ t, u, why, m }], kinds, use } }
 *  burst, later: how much of the burst (or of the later turns' damage) is lost without it, 0 to 1. use: 'damage' | 'needed' | 'safety' | 'backup' (its effect is up already) | 'unseen' (nothing the planner counts) */
export function whyMoves(K, order, plan, gear, race, lead, goal) {
  const all = simulate(K, order, plan, gear, race, lead), T0 = goal.burst, out = {}, rest = r => r.tot.reduce((n, d, i) => n + (all.log[i].t > T0 ? d : 0), 0), r0 = rest(all), B = r => r.tot[T0 - 1] || 0, bad0 = new Set(all.bad.map(b => `${b.t} ${b.u} ${b.m} ${b.why}`));
  for (const t of Object.keys(plan).map(Number)) for (const u of order) {
    const A = plan[t][u]; if (!Array.isArray(A)) continue;
    A.forEach((m, i) => {
      const mv = K.units[u].moves[base(m)]; if (!mv) return;
      const r = simulate(K, order, without(plan, t, u, i), gear, race, lead), x = { burst: B(all) ? 1 - B(r) / B(all) : 0, later: r0 ? 1 - rest(r) / r0 : 0, prot: [], cov: [], heal: [], rev: [], weak: [], kinds: kindsOf([...mv.fx, ...Object.values(mv.after || {}).flat()]) };
      x.breaks = r.bad.filter(b => !bad0.has(`${b.t} ${b.u} ${b.m} ${b.why}`));
      all.log.forEach((l, j) => { const n = r.log[j]; if (shielded(l) - shielded(n) > .02) x.prot.push([l.t, shielded(l), shielded(n)]); for (const k of ['p', 'm']) if (l.cov[k] && !n.cov[k]) x.cov.push([l.t, k]); if (l.heal && !n.heal) x.heal.push(l.t); if (l.rev && !n.rev) x.rev.push(l.t); if (l.weak[0] - n.weak[0] > 1 || l.weak[1] - n.weak[1] > 1) x.weak.push(l.t); });
      x.use = x.breaks.length ? 'needed' : x.burst > 5e-4 || x.later > 5e-4 ? 'damage' : x.prot.length || x.cov.length || x.heal.length || x.rev.length || x.weak.length ? 'safety' : x.kinds.length ? 'backup' : 'unseen';
      out[`${t} ${u} ${i}`] = x;
    });
  }
  return out;
}

/** the party against what a hard fight asks: -> [{ k, name, ok: 2 good | 1 partly | 0 weak, text }]. Worst turn first in every text. */
export function report(K, order, plan, gear, race, lead, goal, boss = null) {
  const r = simulate(K, order, plan, gear, race, lead), n = r.log.length, T0 = goal.burst, A = hittersOf(order, goal, K), out = [], pc = x => `${Math.round(x * 100)}%`, turns = l => `turn${l.length > 1 ? 's' : ''} ${l.join(', ')}`, grade = bad => (!bad ? 2 : bad <= n / 4 ? 1 : 0);
  const joined = A.filter(u => r.log[T0 - 1]?.hits[u]).length, again = r.log.find(l => l.t > T0 && A.every(u => l.hits[u]));
  out.push({ k: 'burst', name: 'Burst', ok: joined === A.length ? 2 : 0, text: `${joined} of ${A.length} attackers burst on turn ${T0}` });
  out.push({ k: 'again', name: 'Next full burst', ok: again ? (again.t - T0 <= 3 ? 2 : 1) : n > T0 + 1 ? 0 : 1, text: again ? `Turn ${again.t}, ${again.t - T0} turn${again.t - T0 > 1 ? 's' : ''} after the first` : `None within ${n} turns` });
  const boosted = order.filter(u => (typeof lead === 'number' ? lead : lead?.[u]) > 0).length; out.push({ k: 'lead', name: 'Leader skill', ok: boosted === order.length ? 2 : boosted >= order.length - 1 ? 1 : 0, text: `Reaches ${boosted} of ${order.length} units` });
  for (const [k, name] of [['p', 'Physical hits'], ['m', 'Magic hits']]) {
    const cut = l => Math.max(1 - (1 - l.mit.g / 100) * (1 - l.mit[k] / 100), l.cov[k]?.r || 0), low = r.log.filter(l => cut(l) < .5).map(l => l.t), mid = r.log.filter(l => cut(l) < .7).length, w = [...r.log].sort((a, b) => cut(a) - cut(b))[0], c = r.log.filter(l => l.cov[k]).length;
    if (boss?.known && !boss.hits[k]) { out.push({ k, name, ok: 2, text: `This fight has no ${k === 'p' ? 'physical' : 'magic'} attacks on record` }); continue; }
    out.push({ k, name, ok: Math.min(grade(low.length), mid ? 1 : 2), text: `At worst ${pc(cut(w))} less damage (turn ${w.t})${low.length && low.length < n ? `. Under 50% on ${turns(low)}` : low.length ? '. Under 50% on every turn' : ''}. Someone covers the party on ${c} of ${n} turns` });
  }
  const dry = r.log.filter(l => !l.heal).map(l => l.t), after = dry.filter(t => t > 1); out.push({ k: 'heal', name: 'Healing', ok: n - dry.length >= n / 2 ? 2 : n - dry.length >= 2 ? 1 : 0, text: `The whole party is healed on ${n - dry.length} of ${n} turns${after.length ? `. Not on ${turns(dry)}` : ''}` });
  const rev = r.log.filter(l => l.rev).length; out.push({ k: 'rev', name: 'Auto-revive', ok: rev >= n / 2 ? 2 : rev ? 1 : 0, text: rev ? `On everyone for ${rev} of ${n} turns` : 'Never on everyone' });
  if (boss?.brk[0] && boss.brk[2]) out.push({ k: 'weak', name: 'Boss ATK and MAG break', ok: 2, text: 'This boss is immune to both, so the plan doesn\'t count on them' });
  else { const wk = r.log.filter(l => l.weak[0] >= 50 && l.weak[1] >= 50).length; out.push({ k: 'weak', name: 'Boss ATK and MAG break', ok: wk >= n / 2 ? 2 : wk ? 1 : 0, text: `Both cut by at least half on ${wk} of ${n} turns, ${boss ? 'as far as this boss allows' : 'on a boss that isn\'t immune to breaks'}` }); }
  out.push({ k: 'legal', name: 'Can be played', ok: r.bad.length ? 0 : 2, text: r.bad.length ? `${r.bad.length} move${r.bad.length > 1 ? 's' : ''} won't work` : 'Every move is ready, paid for and in its limits' });
  return out;
}

/** a move's reason in one line */
export function reasonOf(x, short, turnsWord = l => `turn${l.length > 1 ? 's' : ''} ${l.join(', ')}`) {
  const pc = n => `${n < .01 ? '<1' : Math.round(n * 100)}%`, on = l => turnsWord([...new Set(l)]), out = [];
  if (x.breaks.length) { const g = x.breaks.filter(b => b.why === 'gauge'), o = x.breaks.filter(b => b.why !== 'gauge'); if (g.length) out.push(`fills the LB ${[...new Set(g.map(b => short(b.u)))].join(', ')} need${new Set(g.map(b => b.u)).size > 1 ? '' : 's'} on ${on(g.map(b => b.t))}`); if (o.length) out.push(`a later move needs it (${on(o.map(b => b.t))})`); }
  if (x.burst > 5e-4) out.push(`${pc(x.burst)} of the burst`); if (x.later > 5e-4) out.push(`${pc(x.later)} of the damage after it`);
  for (const [k, n] of [['p', 'physical'], ['m', 'magic']]) { const l = x.cov.filter(c => c[1] === k).map(c => c[0]); if (l.length) out.push(`covers ${n} hits, ${on(l)}`); }
  if (x.prot.length) out.push(`less damage taken, ${on(x.prot.map(p => p[0]))}`); if (x.heal.length) out.push(`healing, ${on(x.heal)}`); if (x.rev.length) out.push(`auto-revive, ${on(x.rev)}`); if (x.weak.length) out.push(`weaker boss attacks, ${on(x.weak)}`);
  if (!out.length) return x.use === 'backup' ? `Spare: ${x.kinds.join(', ')} already covered by another move` : 'Not measured here: the planner doesn\'t count what this does';
  const s = out.join('; '); return s[0].toUpperCase() + s.slice(1);
}

/* ---------- using the slots that do nothing ---------- */
const cutOf = (l, k) => Math.max(1 - (1 - l.mit.g / 100) * (1 - l.mit[k] / 100), l.cov[k]?.r || 0);
// how safe the party is over the fight: only to compare plans. Breaks count little, because many bosses resist them.
const safety = r => r.log.reduce((n, l) => n + cutOf(l, 'p') + cutOf(l, 'm') + (l.heal ? .2 : 0) + (l.rev ? .2 : 0) + (l.weak[0] + l.weak[1]) / 1000, 0);
const GUARD = new Set(['18', '19', '101', '27', '96', '2', '16', '8', '24']), guards = fx => fx.some(f => GUARD.has(f[0]) || (f[0] === 'later' && guards(f[4])));
/** the same bursts, safer: moves that add nothing make room for protection, healing and breaks where those help; what is left without any
 *  use is taken out, so every move in the plan has a reason. Moves with an effect the planner doesn't count (evasion, barriers, status) stay.
 *  -> { plan, before, after } (safety, for tests) */
export function shore(K, order, plan, gear, race, lead, goal) {
  const run = p => simulate(K, order, p, gear, race, lead), T0 = goal.burst, r0 = run(plan), later = r => r.tot.reduce((n, d, i) => n + (r.log[i].t > T0 ? d : 0), 0), bad0 = r0.bad.length, d0 = r0.tot[T0 - 1], l0 = later(r0);
  const fine = r => r.bad.length <= bad0 && r.tot[T0 - 1] >= d0 * .998 && later(r) >= l0 * .99; let p = JSON.parse(JSON.stringify(plan)), now = r0, s = safety(r0); const before = s;
  const C = Object.fromEntries(order.map(u => [u, movesFor(K, u, order).filter(m => guards([...K.units[u].moves[base(m)].fx]))]));
  for (let pass = 0; pass < 2; pass++) { const was = s;
    for (const t of Object.keys(p).map(Number)) for (const u of order) {
      if (!Array.isArray(p[t][u])) continue;
      for (let i = 0; i < slotsIn(K, u, p, t); i++) {
        const A = p[t][u], rest = A.filter((_, j) => j !== i), put1 = l => ({ ...p, [t]: { ...p[t], [u]: l } }); if (i > A.length) break;
        if (i < A.length && !fine(run(put1(rest)))) continue;
        let win = null; for (const m of C[u]) { if (A.some(x => base(x) === base(m))) continue; const l = rest.slice(); l.splice(i, 0, m); const q = put1(l), r = run(q); if (!fine(r)) continue; const v = safety(r); if (v > s + .02 && (!win || v > win.v)) win = { v, q, r }; }
        if (win) { p = win.q; s = win.v; now = win.r; }
      }
    }
    if (s < was + .02) break;
  }
  // repeats: out, as long as nothing changes AND the turn stays a legal cast count (0, 1 single-cast, or full multicast n)
  for (const t of Object.keys(p).map(Number)) for (const u of order) {
    const A0 = p[t][u]; if (!Array.isArray(A0) || !A0.length) continue;
    const n = slotsIn(K, u, p, t);
    let q = p, rq = now, sq = s;
    for (let i = A0.length - 1; i >= 0; i--) {
      const mv = K.units[u].moves[base(q[t][u][i])], k = kindsOf([...mv.fx, ...Object.values(mv.after || {}).flat()]);
      if (!k.length && !/^(\W*(1|One|All) enem(y|ies): Deal [^;]*;?\s*)+$/i.test(mv.d || '')) continue;
      const cand = without(q, t, u, i), r = run(cand);
      if (r.bad.length <= bad0 && r.tot[T0 - 1] >= rq.tot[T0 - 1] * .9995 && later(r) >= Math.max(later(rq) * .997, l0 * .985) && safety(r) >= sq - .002) { q = cand; rq = r; sq = safety(r); }
    }
    const left = q[t][u].length;
    if (left <= 1 || left >= n) { p = q; now = rq; s = sq; }
  }
  return { plan: p, before, after: s };
}
