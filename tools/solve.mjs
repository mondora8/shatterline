// Beam search over the real simulation. Proves each checkpoint-to-checkpoint leg,
// and the whole run, can be ridden. `hold` = how long each input is held (seconds);
// larger values mean the line needs less precise timing.
import { writeFileSync } from 'node:fs';
import { createRider, stepRider } from '../src/sim.js';
import { CHECKPOINTS, LENGTH } from '../src/course.js';

const ACTIONS = [];
for (const steer of [0, -1, 1]) for (const jump of [false, true]) for (const slam of [false, true])
  ACTIONS.push({ steer, jump, slam, brake: false });
ACTIONS.push({ steer: 0, jump: false, slam: false, brake: true });

export function solve(startCp, goalS, hold, width) {
  const n = Math.round(hold / (1 / 120));
  let beam = [{ r: createRider(startCp), path: null }];
  let best = 0;
  for (let it = 0; it < 4000 / Math.max(1, n / 6); it++) {
    const seen = new Map();
    for (const node of beam) {
      for (let a = 0; a < ACTIONS.length; a++) {
        const r = { ...node.r };
        for (let i = 0; i < n && !r.dead && !r.finished; i++) stepRider(r, ACTIONS[a], null);
        if (r.dead) continue;
        best = Math.max(best, r.s);
        const child = { r, path: { a, prev: node.path } };
        if (r.s >= goalS || r.finished) return { ok: true, node: child, n };
        const key = `${Math.round(r.d)},${Math.round(r.y * 1.5)},${Math.round(r.vd / 5)},${+r.grounded},${r.rail},${+r.slamming},${+r.prevJump},${+r.prevSlam},${Math.round(r.s / 2)}`;
        const score = r.s + (r.s - r.aS) * 0.2 - Math.abs(r.d) * 0.15 - (r.prevJump ? 0.3 : 0) - (r.prevSlam ? 0.3 : 0);
        const old = seen.get(key);
        if (!old || old.score < score) { child.score = score; seen.set(key, child); }
      }
    }
    if (!seen.size) return { ok: false, best };
    beam = [...seen.values()].sort((x, y) => y.score - x.score).slice(0, width);
  }
  return { ok: false, best };
}

export function inputsOf(res) {
  const out = [];
  for (let p = res.node.path; p; p = p.prev) out.push(p.a);
  return { n: res.n, actions: out.reverse().map(a => ACTIONS[a]) };
}

const mode = process.argv[2] || 'legs';
if (mode === 'legs') {
  let all = true;
  for (const hold of [0.1, 0.2]) {
    for (let i = 0; i < CHECKPOINTS.length; i++) {
      const goal = i + 1 < CHECKPOINTS.length ? CHECKPOINTS[i + 1].s + 30 : LENGTH;
      const res = solve(i, goal, hold, 250);
      console.log(`hold ${hold}s leg ${i} (${CHECKPOINTS[i].s}-${goal}):`, res.ok ? 'PASS' : `FAIL at s=${res.best.toFixed(1)}`);
      all &&= res.ok;
    }
  }
  process.exit(all ? 0 : 1);
} else {
  const res = solve(0, LENGTH, 0.1, 300);
  if (!res.ok) { console.log('full run FAIL at', res.best); process.exit(1); }
  console.log('full run PASS time', res.node.r.time.toFixed(2), 'deaths', res.node.r.deaths);
  writeFileSync(new URL('./run.json', import.meta.url), JSON.stringify(inputsOf(res)));
}
