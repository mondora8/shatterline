// Beam search over the real simulation: proves every checkpoint leg, rail, shortcut,
// alternative route and the whole run of every track can be ridden.
//   node tools/solve.mjs [track] [legs|routes|rails|run|all]
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRider, stepRider } from '../src/sim.js';
import * as course from '../src/course.js';

const ACTIONS = [];
for (const steer of [0, -1, 1]) for (const jump of [false, true]) for (const slam of [false, true])
  ACTIONS.push({ steer, jump, slam, brake: false });
ACTIONS.push({ steer: 0, jump: false, slam: false, brake: true });

// `lane` keeps the line inside [d0,d1] between s0 and s1; `rail` must be ground before the goal
export function solve(startCp, goalS, { hold = 0.1, width = 250, lane = null, rail = -1, chase = true } = {}) {
  const n = Math.round(hold / (1 / 120));
  const first = createRider(startCp); first.noChase = !chase;
  let beam = [{ r: first, path: null, ground: false }];
  let best = 0;
  for (let it = 0; it < 4000 / Math.max(1, n / 6); it++) {
    const seen = new Map();
    for (const node of beam) {
      for (let a = 0; a < ACTIONS.length; a++) {
        const r = { ...node.r };
        let ground = node.ground, out = false;
        for (let i = 0; i < n && !r.dead && !r.finished; i++) {
          stepRider(r, ACTIONS[a], null);
          if (rail >= 0 && r.rail === rail) ground = true;
          if (lane && r.s >= lane.s0 && r.s <= lane.s1 && (r.d < lane.d0 || r.d > lane.d1)) out = true;
        }
        if (r.dead || out) continue;
        if (rail >= 0 && !ground && r.s > course.RAILS[rail].s1) continue;
        best = Math.max(best, r.s);
        const child = { r, path: { a, prev: node.path }, ground };
        if ((r.s >= goalS || r.finished) && (rail < 0 || ground)) return { ok: true, node: child, n };
        const key = `${Math.round(r.d)},${Math.round(r.y * 1.5)},${Math.round(r.vd / 5)},${+r.grounded},${r.rail},${+r.slamming},${+r.prevJump},${+r.prevSlam},${Math.round(r.s / 2)},${+ground}`;
        let score = r.s + (chase ? (r.s - r.aS) * 0.2 : 0) - (r.prevJump ? 0.3 : 0) - (r.prevSlam ? 0.3 : 0) + (ground ? 8 : 0);
        // head for the lane or the rail before it starts
        const aim = lane && r.s > lane.s0 - 60 && r.s < lane.s1 ? (lane.d0 + lane.d1) / 2
          : rail >= 0 && !ground && r.s > course.RAILS[rail].s0 - 60 ? course.RAILS[rail].d0 : 0;
        score -= Math.abs(r.d - aim) * (aim ? 0.8 : 0.15);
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

// the last checkpoint that leaves a run-up to s
const cpBefore = s => course.CHECKPOINTS.reduce((k, c, i) => (c.s <= s - 40 ? i : k), 0);

function check(id, what) {
  course.setTrack(id);
  const { CHECKPOINTS, ROUTES, RAILS, LENGTH } = course;
  let ok = true;
  const say = (label, res) => { if (!res.ok) { ok = false; console.log(`  ${id} ${label}: FAIL at s=${res.best.toFixed(1)}`); } return res.ok; };
  if (what === 'legs' || what === 'all') {
    for (const hold of [0.1, 0.2]) CHECKPOINTS.forEach((c, i) => {
      const goal = i + 1 < CHECKPOINTS.length ? CHECKPOINTS[i + 1].s + 30 : LENGTH;
      say(`leg ${i} (${c.s}-${goal}) hold ${hold}`, solve(i, goal, { hold }));
    });
    console.log(`${id}: ${CHECKPOINTS.length} legs checked at two input speeds`);
  }
  if (what === 'routes' || what === 'all') {
    for (const lane of ROUTES) say(`route "${lane.name}"`, solve(cpBefore(lane.s0), Math.min(LENGTH, lane.s1 + 40), { lane }));
    console.log(`${id}: ${ROUTES.length} routes checked (${ROUTES.filter(r => r.hidden).length} hidden shortcuts)`);
  }
  if (what === 'rails' || what === 'all') {
    RAILS.forEach((r, i) => say(`rail ${i} (${r.s0}-${r.s1})`, solve(cpBefore(r.s0), Math.min(LENGTH, r.s1 + 30), { rail: i })));
    console.log(`${id}: ${RAILS.length} rails checked`);
  }
  if (what === 'run' || what === 'all') {
    const res = solve(0, LENGTH, { width: 300 });
    if (say('full run', res)) {
      console.log(`${id}: full run ${res.node.r.time.toFixed(2)} s, ${res.node.r.deaths} deaths`);
      mkdirSync(new URL('./runs', import.meta.url), { recursive: true });
      writeFileSync(new URL(`./runs/${id}.json`, import.meta.url), JSON.stringify(inputsOf(res)));
    }
  }
  return ok;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [track = 'every', what = 'all'] = process.argv.slice(2);
  let ok = true;
  for (const t of course.TRACK_LIST) if (track === 'every' || track === t.id) ok = check(t.id, what) && ok;
  console.log(ok ? 'ALL PASS' : 'FAILURES above');
  process.exit(ok ? 0 : 1);
}
