// AI riders. A bot reads the same physics the player rides: several times a
// second it tries short input sequences on a copy of itself and keeps the best.
// It can only act through the normal controls, so it cannot cheat.
import { STEP, stepRider } from './sim.js';
import { groundY, halfWidth } from './course.js';

// lapse = chance per second of freezing on the current input (how humans crash)
export const ROSTER = [
  { name: 'VOLT', lane: 0 },
  { name: 'EMBER', lane: -2 },
  { name: 'MOSS', lane: 2 },
  { name: 'PIP', lane: 0.8 },
];

// per difficulty, per rider: how often they freeze up, for how long, how often they rethink,
// and how long they sit on a banana before throwing it
export const LEVELS = {
  easy: { label: 'EASY', lapse: [0.3, 0.38, 0.46, 0.55], lapseTime: 0.44, think: 0.13, aim: [2.5, 6] },
  hard: { label: 'HARD', lapse: [0.04, 0.09, 0.15, 0.23], lapseTime: 0.32, think: 0.11, aim: [1, 3] },
  veryhard: { label: 'VERY HARD', lapse: [0, 0, 0.01, 0.02], lapseTime: 0.24, think: 0.08, aim: [0.3, 1.1] },
};

const act = (steer, jump = false, slam = false, brake = false) => ({ steer, jump, slam, brake });
const ACTIONS = [act(0), act(-1), act(1), act(0, true), act(-1, true), act(1, true), act(0, false, true), act(0, false, false, true)];
const SEG = 12; // steps each tried input is held (0.2 s, at half rate to save time)
const DEPTH = 7; // look-ahead of 1.4 s
const WIDTH = 6;

function score(r, lane, goal) {
  const hw = halfWidth(r.s);
  // speed now is distance later: chase boost pads, rails and cliff slams
  let v = r.s + r.vs * 0.25 + r.boost * 0.45 - Math.max(0, Math.abs(r.d) - (hw - 2)) * 1.6 - (goal === null ? Math.abs(r.d - lane) * 0.08 : Math.abs(r.d - goal) * 0.4);
  if (r.rail >= 0) v += 4;
  else if (!r.grounded && groundY(r.s, r.d, r.time) === null) v -= 5; // still over a chasm
  return v;
}

// `careful` predicts at the full physics rate: twice the cost, used after repeat crashes
// `goal` is where across the track a booster lies just ahead, if there is one worth having
export function plan(rider, lane, careful = false, goal = null) {
  const dt = careful ? STEP : STEP * 2, steps = careful ? SEG * 2 : SEG;
  let beam = [{ r: { ...rider, shield: false }, first: null, v: 0 }];
  for (let depth = 0; depth < DEPTH; depth++) {
    const seen = new Map();
    for (const node of beam) {
      for (const a of ACTIONS) {
        const r = { ...node.r };
        for (let i = 0; i < steps && !r.dead && !r.finished; i++) stepRider(r, a, null, dt);
        if (r.dead) continue;
        const v = score(r, lane, goal) - (a.jump ? 0.35 : 0) - (a.slam ? 0.2 : 0) - (a.brake ? 0.5 : 0);
        const key = `${Math.round(r.d)},${Math.round(r.y * 1.5)},${Math.round(r.vd / 6)},${+r.grounded},${r.rail},${+r.prevJump}`;
        const old = seen.get(key);
        if (!old || old.v < v) seen.set(key, { r, first: node.first || a, v });
      }
    }
    if (!seen.size) break; // every option dies: keep the longest survivor
    beam = [...seen.values()].sort((x, y) => y.v - x.v).slice(0, WIDTH);
  }
  return beam[0].first || ACTIONS[0];
}

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createBot(index, seed, level = 'hard') {
  const lv = LEVELS[level];
  const who = { ...ROSTER[index], lapse: lv.lapse[index], lapseTime: lv.lapseTime, think: lv.think };
  const rnd = random(seed * 31 + index + 1);
  let wait = index * 0.023, frozen = 0, input = ACTIONS[0], crashes = 0, lastCp = 0, wasDead = false;
  let lane = who.lane;
  return {
    name: who.name,
    aimDelay: () => lv.aim[0] + rnd() * (lv.aim[1] - lv.aim[0]),
    // call once per physics step, before stepping the bot's rider
    drive(r, goal = null) {
      if (r.dead || r.finished) {
        if (r.dead && !wasDead) {
          crashes = r.cp === lastCp ? crashes + 1 : 1;
          lastCp = r.cp;
          lane = who.lane + (rnd() - 0.5) * 6; // try another line next time
        }
        wasDead = r.dead; input = ACTIONS[0]; wait = 0; frozen = 0;
        return input;
      }
      wasDead = false;
      wait -= STEP; frozen -= STEP;
      if (wait <= 0 && frozen <= 0) {
        const stuck = r.cp === lastCp && crashes > 1;
        wait = who.think * (stuck ? 0.5 + rnd() * 0.7 : 1); // never retry with the same rhythm
        // a bot stuck on one stretch concentrates harder each time
        const focus = r.cp === lastCp ? Math.max(0, 1 - crashes * 0.22) : 1;
        if (rnd() < who.lapse * who.think * focus) frozen = who.lapseTime * (0.6 + rnd() * 0.8);
        else input = plan(r, lane, stuck, goal);
      }
      return input;
    },
  };
}
