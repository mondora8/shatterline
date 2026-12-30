// Deterministic rider + avalanche simulation in track space. No rendering here,
// so the same code is used by the game and by the passability solver.
import {
  LENGTH, TRACK, HAZARDS, HAZARD_FIRST, RAILS, DROPS, PADS, CHECKPOINTS, WALLS, VENTS, groundY, baseY, halfWidth, railD, railY,
  moveD, isLive, windAt, onIce,
} from './course.js';

export const STEP = 1 / 120;
const GRAVITY = 28;
const CRUISE = 36;
const JUMP_V = 9.6;
const HOLD_TIME = 0.32;
const NITRO = 12; // less than a perfect run of pads and slams can reach

export function createRider(cpIndex = 0) {
  const r = { time: 0, deaths: 0, finished: false, finishTime: 0, cp: cpIndex, slams: 0, grinds: 0, topSpeed: 0 };
  spawn(r);
  if (cpIndex === 0) { r.vs = 18; r.aS = -48; r.aHold = 1.6; }
  return r;
}

function spawn(r) {
  const c = CHECKPOINTS[r.cp];
  Object.assign(r, {
    s: c.s, d: c.d, y: baseY(c.s), vs: 24, vd: 0, vy: -3.8, boost: 0,
    grounded: true, rail: -1, air: 0, coyote: 0, jumpBuf: 0, holdT: 9,
    slamming: false, takeoff: c.s, peakY: -1e9, dead: false, deadT: 0, braking: false,
    aS: c.s - 40, aHold: 1.0, prevJump: true, prevSlam: true, padCool: -1, railCool: 0,
    cause: '', slip: 0,
    // boosters: seconds of nitro and of a frozen slide, an ice shield, and a moment untouchable as it breaks
    nitro: 0, freeze: 0, shield: false, guard: 0, loose: false,
  });
}

function kill(r, cause, ev) {
  r.dead = true; r.deadT = 0; r.deaths++; r.cause = cause;
  ev && ev.push({ type: 'shatter', cause });
}

// Hitting something. An ice shield takes one knock for you, but it cannot carry you over a
// chasm or dig you out of the avalanche. Says whether the rider is gone.
function crash(r, cause, ev) {
  if (r.guard > 0) return false;
  if (!r.shield) { kill(r, cause, ev); return true; }
  r.shield = false; r.guard = 1.1; r.nitro = 0; r.boost = 0; r.vs = Math.min(r.vs, 26);
  ev && ev.push({ type: 'shield', cause });
  return false;
}

// what chases you differs from track to track
export function avalancheSpeed(r) {
  const c = TRACK.chase;
  let v = c.base + c.ramp * Math.min(1, r.s / LENGTH);
  if (r.aS > c.lateFrom) v += Math.min(c.late, (r.aS - c.lateFrom) * 0.018);
  const gap = r.s - r.aS;
  if (gap > 28) v += (gap - 28) * 0.9;
  return v;
}

export function stepRider(r, input, ev, dt = STEP) {
  if (r.finished) {
    r.vs = Math.max(0, r.vs - 22 * dt);
    r.s += r.vs * dt; r.d *= 0.99;
    r.y = baseY(r.s); r.grounded = true; r.rail = -1; r.vd = 0;
    return;
  }
  r.time += dt;
  if (r.dead) {
    r.deadT += dt;
    r.aS = r.noChase ? -400 : r.aS + Math.min(30, avalancheSpeed(r)) * dt;
    if (r.deadT > 1.0) { spawn(r); ev && ev.push({ type: 'respawn' }); }
    return;
  }

  // slipping on a banana: no jumping or braking, loose steering, speed bleeds off
  if (r.slip > 0) r.slip -= dt;
  if (r.nitro > 0) r.nitro -= dt;
  if (r.guard > 0) r.guard -= dt;
  const slipping = r.slip > 0;
  const jumpHit = input.jump && !r.prevJump && !slipping;
  const slamHit = input.slam && !r.prevSlam;
  r.prevJump = input.jump; r.prevSlam = input.slam;
  if (jumpHit) r.jumpBuf = 0.13;
  const onRail = r.rail >= 0;
  r.braking = input.brake && r.grounded && !onRail && !slipping;

  // ---- forward speed
  let target = CRUISE + (r.nitro > 0 ? Math.max(r.boost, NITRO) : r.boost);
  if (r.braking) target = 17;
  if (onRail) target += 8;
  if (slipping) target = 23;
  const ice = r.grounded && !onRail && onIce(r.s);
  if (ice && !r.braking && !slipping) target += 3;
  const up = onRail ? 22 : r.grounded ? (r.nitro > 0 ? 26 : 13) : 3;
  const down = r.braking || slipping ? 27 : r.grounded ? 7 : 2;
  if (r.vs < target) r.vs = Math.min(target, r.vs + up * dt);
  else r.vs = Math.max(target, r.vs - down * dt);
  if (!onRail) r.boost = Math.max(0, r.boost - 3.2 * dt);
  else r.boost = Math.min(14, r.boost + TRACK.rail.boost * dt);
  r.topSpeed = Math.max(r.topSpeed, r.vs);

  // ---- steering
  const maxLat = r.braking ? 15 : 12.5;
  const steer = Math.max(-1, Math.min(1, input.steer || 0));
  const acc = (r.grounded ? (r.braking ? 95 : 72) * (ice ? 0.3 : 1) : 40) * dt;
  const want = slipping ? steer * maxLat * 0.35 + Math.sin(r.time * 9) * 2.5 : steer * maxLat;
  r.vd += Math.max(-acc, Math.min(acc, want - r.vd));

  const prevS = r.s, prevY = r.y;
  r.s += r.vs * dt;
  r.d += r.vd * dt;
  if (!onRail) r.d += windAt(r.s, r.time) * (r.grounded ? 1 : 1.9) * dt;

  // ---- jump
  const canJump = r.grounded || onRail || r.coyote > 0;
  if (r.jumpBuf > 0 && canJump) {
    let slope = 0;
    if (onRail) {
      const rr = RAILS[r.rail];
      slope = (railY(rr, r.s) - railY(rr, prevS)) / dt;
      r.rail = -1; r.railCool = 0.12;
    } else {
      // carry the slope (and kicker lip) into the jump
      slope = Math.max(-9, Math.min(9, r.vy));
    }
    r.vy = slope + JUMP_V; r.takeoff = r.s;
    r.grounded = false; r.coyote = 0; r.jumpBuf = 0; r.holdT = 0; r.air = 0; r.peakY = r.y;
    ev && ev.push({ type: 'jump' });
  }
  r.jumpBuf -= dt;
  r.coyote -= dt;
  r.railCool -= dt;

  if (r.rail >= 0) {
    const rr = RAILS[r.rail];
    if (r.s >= rr.s1) {
      r.rail = -1; r.grounded = false; r.air = 0; r.coyote = 0.1; r.takeoff = r.s; r.peakY = r.y; r.holdT = 9; r.railCool = 0.15;
      ev && ev.push({ type: 'railOff' });
    } else {
      const ny = railY(rr, r.s);
      r.vy = (ny - r.y) / dt; r.y = ny;
      r.d += (railD(rr, r.s) - r.d) * Math.min(1, 18 * dt);
      r.vd = (rr.d1 - rr.d0) / (rr.s1 - rr.s0) * r.vs;
    }
  } else {
    const g = groundY(r.s, r.d, r.time);
    if (r.grounded) {
      const predicted = r.y + r.vy * dt - GRAVITY * dt * dt;
      if (g === null || g < predicted - 0.012) {
        r.grounded = false; r.air = 0; r.coyote = 0.09; r.takeoff = r.s; r.peakY = r.y; r.holdT = 9;
        r.y = r.y + r.vy * dt;
      } else if (g - r.y > 0.7) {
        if (crash(r, 'wall', ev)) return;
        r.vy = 0; r.y = g;
      } else {
        r.vy = (g - r.y) / dt; r.y = g;
      }
    } else {
      r.air += dt;
      let gr = GRAVITY;
      if (input.jump && r.holdT < HOLD_TIME) { gr = 9; r.holdT += dt; } else r.holdT = 9;
      const below = r.y - (g === null ? baseY(r.s) : g);
      if (slamHit && !r.slamming && r.air > 0.06 && below > 0.8) {
        r.slamming = true; r.vy = Math.min(r.vy, -17); r.holdT = 9;
        ev && ev.push({ type: 'slamStart' });
      }
      if (r.slamming) gr = 62;
      r.vy -= gr * dt;
      r.y += r.vy * dt;
      r.peakY = Math.max(r.peakY, r.y);
      if (g !== null && r.y <= g) {
        // Came down from above = landing; otherwise we flew into the chasm's far face.
        const prevG = g - (baseY(r.s) - baseY(prevS));
        if (prevY < prevG - 0.75) return kill(r, 'face', ev);
        const slope = (baseY(r.s + 1) - baseY(r.s)) * r.vs;
        const impact = Math.max(0, slope - r.vy);
        const height = r.peakY - g;
        r.y = g; r.vy = slope; r.grounded = true;
        // only a slam that carries over a cliff pays out
        const big = r.slamming && DROPS.some(c => c.s > r.takeoff - 6 && c.s < r.s);
        if (big) {
          const b = Math.max(4, Math.min(15, 2 + height * 1.2));
          r.boost = Math.min(16, r.boost + b); r.vs = Math.min(48, r.vs + b * 0.6); r.slams++;
        }
        ev && ev.push({ type: 'land', impact, air: r.air, height, slam: r.slamming, big });
        r.slamming = false; r.air = 0;
      } else if (r.y < baseY(r.s) - 6) {
        return kill(r, 'fall', ev);
      }
    }
    // ---- catch a rail from above
    if (r.railCool <= 0 && !r.dead) {
      for (let i = 0; i < RAILS.length; i++) {
        const rr = RAILS[i];
        if (r.s < rr.s0 || r.s > rr.s1 - 1) continue;
        const ry = railY(rr, r.s);
        const prevRy = railY(rr, prevS);
        if (Math.abs(r.d - railD(rr, r.s)) < TRACK.rail.catch && !r.grounded &&
            prevY >= prevRy - 0.45 && r.y <= ry + 0.3 && r.vy <= (ry - prevRy) / dt + 1.5) {
          r.rail = i; r.y = ry; r.grounded = false; r.slamming = false; r.air = 0; r.holdT = 9; r.grinds++;
          ev && ev.push({ type: 'railOn' });
          break;
        }
      }
    }
  }

  // ---- canyon walls
  const hw = halfWidth(r.s);
  if (Math.abs(r.d) > hw + 0.5) {
    if (crash(r, 'wall', ev)) return;
    r.d = Math.sign(r.d) * (hw - 0.6); r.vd = 0;
  }
  if (Math.abs(r.d) > hw - 0.2) r.vs = Math.max(20, r.vs - 14 * dt);

  // ---- shortcut walls
  for (const w of WALLS) if (r.s >= w.s0 && r.s < w.s1 && Math.abs(r.d - w.d) < 0.55 && r.y < baseY(r.s) + 2.2) {
    if (crash(r, 'divider', ev)) return;
    r.d = w.d + (Math.sign(r.d - w.d) || 1) * 0.9; r.vd = 0;
  }

  // ---- hazards
  for (let i = HAZARD_FIRST[Math.max(0, Math.floor(r.s / 10))] || 0; i < HAZARDS.length; i++) {
    const h = HAZARDS[i];
    if (h.s < r.s - 5) continue;
    if (h.s > r.s + 5) break;
    const half = h.len / 2 + 0.25;
    if (h.s + half < prevS || h.s - half > r.s) continue;
    if (!isLive(h, r.time) || Math.abs(r.d - moveD(h, r.time)) > h.r * 0.85 + 0.25) continue;
    const gy = baseY(h.s);
    const head = r.y + 1.45;
    if (head > gy + h.y0 && r.y < gy + h.y1 && crash(r, h.type, ev)) return;
  }

  // ---- steam vents
  if (r.grounded) for (const v of VENTS) if (Math.abs(r.s - v.s) < 1.8 && Math.abs(r.d - v.d) < v.r) {
    r.vy = 15; r.grounded = false; r.air = 0; r.coyote = 0; r.holdT = 9; r.takeoff = r.s; r.peakY = r.y; r.y += 0.05;
    ev && ev.push({ type: 'vent' });
    break;
  }

  // ---- boost pads
  if (r.grounded) {
    for (let i = 0; i < PADS.length; i++) {
      const p = PADS[i];
      if (r.padCool !== i && Math.abs(r.s - p.s) < 2.2 && Math.abs(r.d - p.d) < 2.0) {
        r.padCool = i; r.boost = Math.min(16, r.boost + 10); r.vs = Math.min(48, r.vs + 5);
        ev && ev.push({ type: 'boost' });
      }
    }
  }

  // ---- checkpoints
  const next = CHECKPOINTS[r.cp + 1];
  if (next && r.s >= next.s) { r.cp++; ev && ev.push({ type: 'checkpoint' }); }

  // ---- finish
  if (r.s >= LENGTH) {
    r.finished = true; r.finishTime = r.time;
    ev && ev.push({ type: 'finish' });
    return;
  }

  // ---- avalanche (practice runs have none)
  if (r.noChase) r.aS = -400;
  else if (r.aHold > 0) r.aHold -= dt;
  else if (r.freeze > 0) { r.freeze -= dt; r.loose = true; }
  else {
    r.aS += avalancheSpeed(r) * dt;
    if (r.s - r.aS < 46) r.loose = false;
    else if (!r.loose) r.aS = r.s - 46; // never far behind, but after a freeze it has to run to catch up
  }
  if (r.aS >= r.s - 1.5) kill(r, 'avalanche', ev);
}
