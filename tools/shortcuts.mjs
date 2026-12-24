// Times each hidden shortcut against staying out of it, over the same stretch.
import * as c from '../src/course.js';
import { solve } from './solve.mjs';
for (const t of c.TRACK_LIST.filter(t => !process.argv[2] || t.id === process.argv[2])) {
  c.setTrack(t.id);
  for (const r of c.ROUTES.filter(r => r.hidden)) {
    const cp = c.CHECKPOINTS.reduce((k, p, i) => (p.s <= r.s0 - 40 ? i : k), 0), goal = Math.min(c.LENGTH, r.s1 + 120);
    const via = solve(cp, goal, { lane: r, width: 600 });
    // the open line: anywhere on the other side of the lane
    const mid = (r.d0 + r.d1) / 2, open = solve(cp, goal, { lane: { s0: r.s0, s1: r.s1, d0: mid > 0 ? -20 : r.d1 + 0.6, d1: mid > 0 ? r.d0 - 0.6 : 20 }, width: 600 });
    if (via.ok && open.ok) console.log(`${t.id.padEnd(11)} ${r.name.padEnd(32)} saves ${(open.node.r.time - via.node.r.time).toFixed(2)} s`);
    else console.log(`${t.id} ${r.name}: could not compare`);
  }
}
