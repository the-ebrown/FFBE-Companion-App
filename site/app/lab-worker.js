// lab-worker.js (Team Lab): the turn search, away from the page so it stays usable while it works.
import { findTurns, worth } from './lab-sim.js';
import { shore } from './lab-why.js';
const solid = (r, K, order, gear, race, lead, o) => { if (!o.shore || r.bad.length) return r; const plan = shore(K, order, r.plan, gear, race, lead, o.goal).plan; return { plan, ...worth(K, order, plan, gear, race, lead, o.goal) }; };
onmessage = async ({ data: { K, order, gear, race, lead, was, o } }) => {
  try { postMessage({ worth: was ? worth(K, order, was, gear, race, lead, o.goal).v : 0, done: solid(await findTurns(K, order, gear, race, lead, { ...o, step: (p, v) => postMessage({ p, v }) }), K, order, gear, race, lead, o) }); }
  catch (e) { postMessage({ error: String(e?.message || e) }); }
};
