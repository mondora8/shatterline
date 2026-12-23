// Seconds of no input after each respawn before death, and how much braking is survivable.
import { createRider, stepRider } from '../src/sim.js';
import { CHECKPOINTS } from '../src/course.js';
const idle = [];
for (let i = 0; i < CHECKPOINTS.length; i++) {
  const r = createRider(i); let t = 0;
  while (!r.dead && t < 20) { stepRider(r, { steer: 0 }, null); t += 1 / 120; }
  idle.push(`cp${i} ${t.toFixed(2)}s ${r.cause}`);
}
console.log(idle.join(' | '));
// braking with hazards ignored: hold the rider on an empty line by reviving position only
const r = createRider(0); r.aS = r.s - 36; r.aHold = 0; r.vs = 36; let t = 0;
while (t < 10) { r.d = 0; stepRider(r, { steer: 0, brake: true }, null); t += 1 / 120; if (r.dead) break; }
console.log('braking from a 36 m lead: dead after', t.toFixed(2), 's by', r.cause);
