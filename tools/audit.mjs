// Checks the track data itself: node tools/audit.mjs
import * as c from '../src/course.js';
let bad = 0;
for (const t of c.TRACK_LIST) {
  c.setTrack(t.id);
  for (const h of c.HAZARDS) if (h.type !== 'arch' && c.groundY(h.s, h.d, 0) === null && !h.amp) { bad++; console.log(`  ${t.id}: ${h.type} at ${h.s},${h.d} hangs over a chasm`); }
  for (const h of c.HAZARDS) if (Math.abs(h.d) - h.r > c.halfWidth(h.s)) { bad++; console.log(`  ${t.id}: ${h.type} at ${h.s} is off the course`); }
  const jumps = c.GAPS.length, lips = c.KICKERS.length;
  console.log(t.id.padEnd(11), `${c.LENGTH} m · ${c.CHECKPOINTS.length - 1} checkpoints · ${c.GAPS.length} chasms (${lips} kickers, ${c.DROPS.length} cliffs) · ${c.RAILS.length} rails · ${c.ROUTES.length} routes (${c.ROUTES.filter(r => r.hidden).length} hidden) · ${c.HAZARDS.length} obstacles · drop ${Math.round(-c.baseY(c.LENGTH))} m`);
}
process.exit(bad ? 1 : 0);
