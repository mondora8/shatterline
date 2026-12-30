// Checks what each booster does to the ride, on every track: node tools/boosters.mjs
import { createRider, stepRider, STEP } from '../src/sim.js';
import { setTrack, TRACK_LIST, HAZARDS, GAPS, isLive, moveD, baseY, halfWidth } from '../src/course.js';
import { findSpots } from '../src/booster.js';
let bad = 0;
const ok = (name, pass, more = '') => { if (!pass) bad++; console.log(' ', pass ? 'ok  ' : 'FAIL', name, more); };
const at = (s, d, extra) => { const r = createRider(); return Object.assign(r, { s, d, y: baseY(s), vs: 36, aS: s - 40, aHold: 0, prevJump: false }, extra); };
for (const { id } of TRACK_LIST) {
  setTrack(id); console.log(id);
  const spots = findSpots();
  ok('eight pickups, two of them shields', spots.length === 8 && spots.filter(k => k.type === 'shield').length === 2);
  // ride into every obstacle that is there at that moment, with and without a shield
  const tally = { saved: 0, second: 0, bare: 0, tried: 0 }, stuck = [];
  for (const h of HAZARDS) {
    const go = shield => {
      const r = at(h.s - 5, 0, { shield, noChase: true }), ev = [];
      while (r.time < 9 && !isLive(h, r.time + 0.14)) r.time += STEP;
      r.d = moveD(h, r.time + 0.14); if (Math.abs(r.d) > halfWidth(r.s) - 0.5) return null;
      for (let i = 0; i < 60 && !r.dead; i++) stepRider(r, {}, ev);
      return { r, ev };
    };
    const bare = go(false); if (!bare?.r.dead || bare.r.cause !== h.type) continue; tally.tried++;
    const w = go(true); if (!w.r.dead && !w.r.shield && w.ev.some(e => e.type === 'shield')) tally.saved++; else stuck.push(`${h.type}@${Math.round(h.s)}:${w.r.cause}`);
  }
  ok('a shield survives obstacles', tally.tried > 5 && !stuck.length, `${tally.saved}/${tally.tried} ${stuck}`);
  const wall = at(300, 0, { shield: true, noChase: true }); let broke = false;
  for (let i = 0; i < 400 && !broke; i++) { const ev = []; stepRider(wall, { steer: 1 }, ev); broke = ev.some(e => e.type === 'shield' && e.cause === 'wall'); if (wall.dead) break; }
  ok('and the canyon wall, once', broke && !wall.dead && !wall.shield, wall.cause);
  const pits = GAPS.map(g => {
    const drop = shield => {
      const s = (g.s0 + g.s1) / 2, r = at(s, 0, { shield, noChase: true, grounded: false, y: baseY(s) - 0.9, vy: -4, holdT: 9 });
      for (let i = 0; i < 240 && !r.dead; i++) stepRider(r, {}, null);
      return r.dead ? r.cause : 'survived';
    };
    return drop(true) === drop(false) ? drop(true) : 'SAVED';
  });
  ok('but not a chasm', pits.length > 0 && !pits.includes('SAVED') && pits.includes('face'));
  const buried = at(120, 0, { shield: true, aS: 119 }); stepRider(buried, {}, null);
  ok('nor the avalanche', buried.dead && buried.cause === 'avalanche');
  const quick = at(20, 0, { noChase: true }), slow = at(20, 0, { noChase: true }); quick.nitro = 3; let top = 0;
  for (let i = 0; i < 360; i++) { for (const r of [quick, slow]) { r.d = 0; r.guard = 1; stepRider(r, {}, null); } top = Math.max(top, quick.vs); }
  ok('nitro gains ground', quick.s - slow.s > 15 && top <= 52, `${(quick.s - slow.s).toFixed(0)} m, top ${(top * 3.6).toFixed(0)} km/h`);
  // hold the rider at cruising pace; watch only the slide
  const f = at(200, 0, { freeze: 4, aS: 185 }); let still = true, leap = 0, back = 0, close = 99;
  for (let t = 0; t < 12; t += STEP) { const was = f.aS; Object.assign(f, { d: 0, y: baseY(f.s), grounded: true, vy: 0, guard: 1, dead: false }); stepRider(f, {}, null); if (f.dead) { f.dead = false; f.y = baseY(f.s); continue; } if (t < 3.9 && f.aS !== was) still = false; leap = Math.max(leap, f.aS - was); if (t > 4 && !back && f.s - f.aS < 46) back = t; if (t > 4) close = Math.min(close, f.s - f.aS); }
  ok('freeze holds the slide 4 s, then it runs back', still && leap < 1.8 && back > 4 && close > 5, `back at ${back.toFixed(1)} s, never nearer than ${close.toFixed(0)} m`);
}
console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
