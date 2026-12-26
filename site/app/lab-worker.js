// lab-worker.js (Team Lab): the turn search, away from the page so it stays usable while it works.
import { findTurns, worth } from './lab-sim.js';
onmessage = async ({ data: { K, order, gear, race, lead, was, o } }) => {
  try { postMessage({ worth: was ? worth(K, order, was, gear, race, lead, o.goal).v : 0, done: await findTurns(K, order, gear, race, lead, { ...o, step: (p, v) => postMessage({ p, v }) }) }); }
  catch (e) { postMessage({ error: String(e?.message || e) }); }
};
