// The course engine. All distances are metres along the run (s) and metres
// left(-)/right(+) of the centre line (d). Each track is data in ./tracks; setTrack()
// swaps every export below, so the game, bots and solver always read the same course.
import glacier from './tracks/glacier.js';
import forest from './tracks/forest.js';
import inferno from './tracks/inferno.js';
import city from './tracks/city.js';
import apocalypse from './tracks/apocalypse.js';

export const LENGTH = 2300;
export const TRACK_LIST = [glacier, forest, inferno, city, apocalypse];

const smooth = t => t * t * (3 - 2 * t);
const clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);

export let TRACK, DROPS, HAZARDS, HAZARD_FIRST, GAPS, RAILS, KICKERS, PADS, SIGNS, WALLS, VENTS,
  WINDS, ICE, TUNNELS, OPEN, PLATFORMS, BRIDGES, ROUTES, CHECKPOINTS, SECTIONS, TIPS;

// ---- shape of the run -------------------------------------------------------
let bend = [], curveZero = 0, widths = [], heights = new Float64Array(0);
const curve = s => { let x = 0; for (const [a, p, f] of bend) x += a * Math.sin(s / p + f); return x; };
export const centerX = s => curve(s) - curveZero;
export const centerSlope = s => (centerX(s + 0.5) - centerX(s - 0.5));

const Y0 = -100, Y1 = LENGTH + 400;
export function baseY(s) {
  const at = Math.max(Y0, Math.min(Y1 - 1, s)) - Y0, i = Math.floor(at);
  let y = heights[i] + (heights[i + 1] - heights[i]) * (at - i);
  for (const dr of DROPS) if (s > dr.s) y -= dr.h * clamp01((s - dr.s) / 2);
  return y;
}
function buildHeights(slopes) { // [[s, downhill gradient]], eased over 40 m
  const grade = s => {
    let g = slopes[0][1];
    for (let i = 1; i < slopes.length; i++) g += (slopes[i][1] - slopes[i - 1][1]) * smooth(clamp01((s - slopes[i][0] + 20) / 40));
    return g;
  };
  heights = new Float64Array(Y1 - Y0 + 1);
  for (let i = 1; i < heights.length; i++) heights[i] = heights[i - 1] - grade(Y0 + i - 0.5);
  const zero = heights[-Y0];
  for (let i = 0; i < heights.length; i++) heights[i] -= zero;
}

export function halfWidth(s) {
  if (s <= widths[0][0]) return widths[0][1];
  for (let i = 1; i < widths.length; i++) {
    const [s1, w1] = widths[i];
    if (s <= s1) {
      const [s0, w0] = widths[i - 1];
      return w0 + (w1 - w0) * smooth((s - s0) / (s1 - s0));
    }
  }
  return widths[widths.length - 1][1];
}

// ---- things that move -------------------------------------------------------
// Everything that moves is a function of the rider's own race clock, so it is the
// same every run and both split-screen players see it where they will hit it.
const TAU = Math.PI * 2;
export const moveD = (o, t) => (o.amp ? o.d + o.amp * Math.sin(TAU * t / o.period + o.phase) : o.d);
export const beat = (o, t) => (((t / o.period + o.phase) % 1) + 1) % 1; // 0..1 through its cycle
export const isLive = (h, t) => !h.duty || beat(h, t) < h.duty;
export function windAt(s, t) {
  let f = 0;
  for (const w of WINDS) if (s >= w.s0 && s < w.s1) f += w.force * Math.min(1, (s - w.s0) / 25, (w.s1 - s) / 25) * (0.7 + 0.3 * Math.sin(t * 1.7 + w.s0));
  return f;
}
export const onIce = s => ICE.some(i => s >= i.s0 && s < i.s1);

// Height of the snow at (s,d), or null over a chasm.
export function groundY(s, d, t = 0) {
  for (const g of GAPS) if (s >= g.s0 && s < g.s1 && d > g.d0 && d < g.d1) {
    const p = PLATFORMS.find(p => s >= p.s0 && s < p.s1 && Math.abs(d - moveD(p, t)) < p.w);
    return p ? baseY(s) : null;
  }
  let y = baseY(s);
  for (const k of KICKERS) if (s >= k.s0 && s < k.s1) y += k.h * (s - k.s0) / (k.s1 - k.s0);
  return y;
}

export const railD = (r, s) => r.d0 + (r.d1 - r.d0) * clamp01((s - r.s0) / (r.s1 - r.s0));
export const railY = (r, s) => {
  const a = baseY(r.s0) + r.h0, b = baseY(r.s1) + r.h1;
  return a + (b - a) * (s - r.s0) / (r.s1 - r.s0);
};

// ---- the builder a track writes itself with ---------------------------------
function builder() {
  const c = {
    hazards: [], gaps: [], rails: [], kickers: [], pads: [], signs: [], walls: [], vents: [], winds: [],
    ice: [], tunnels: [], open: [], platforms: [], bridges: [], routes: [], drops: [],
  };
  const hz = (type, s, d, r, len, y0, y1, more) => c.hazards.push({ type, s, d, r, len, y0, y1, amp: 0, period: 1, phase: 0, duty: 0, fall: false, ...more });
  const b = {
    c,
    // standing obstacles
    crystal: (s, d, r = 1.0) => hz('spike', s, d, r, 1.4, -1, 3.2),
    rock: (s, d, r = 1.3) => hz('rock', s, d, r, 1.6, -1, 1.3),
    log: (s, d0, d1) => hz('log', s, (d0 + d1) / 2, (d1 - d0) / 2, 0.9, -1, 0.85), // jump it
    arch: s => hz('arch', s, 0, 30, 0.8, 2.0, 4.2), // stay on the snow to pass under
    pool: (s, d, r = 2, len = 4) => hz('pool', s, d, r, len, -1, 0.2), // lava, deep snow: jump it
    // falls into place as you approach: a warning mark shows where
    faller: (s, d, r = 1.2) => hz('rock', s, d, r, 1.6, -1, 1.6, { fall: true }),
    fallLog: (s, d0, d1) => hz('log', s, (d0 + d1) / 2, (d1 - d0) / 2, 0.9, -1, 0.85, { fall: true }),
    // slides or rolls from side to side
    block: (s, d, r, amp, period, phase = 0) => hz('block', s, d, r, 1.6, -1, 1.9, { amp, period, phase: phase * TAU }),
    roller: (s, d, r, amp, period, phase = 0) => hz('roller', s, d, r, 1.0, -1, 0.9, { amp, period, phase: phase * TAU }),
    // switches on and off: ride through while it is quiet
    burst: (s, d, r, period, duty, phase = 0) => hz('burst', s, d, r, 1.8, -1, 4, { period, duty, phase }),
    laser: (s, d0, d1, period, duty, phase = 0) => hz('laser', s, (d0 + d1) / 2, (d1 - d0) / 2, 0.5, -1, 0.95, { period, duty, phase }),
    gap: (s0, len, d0 = -40, d1 = 40) => c.gaps.push({ s0, s1: s0 + len, d0, d1 }),
    // a chasm with one narrow way across, which breaks up behind you
    bridge: (s0, len, d, w = 2) => { b.gap(s0, len, -40, d - w); b.gap(s0, len, d + w, 40); c.bridges.push({ s0, s1: s0 + len, d, w }); },
    // a chasm crossed on a slab that slides from side to side
    platform: (s0, len, d, w, amp, period, phase = 0) => { b.gap(s0, len); c.platforms.push({ s0, s1: s0 + len, d, w, amp, period, phase: phase * TAU }); },
    rail: (s0, s1, d0, d1 = d0, h0 = 0.9, h1 = h0) => c.rails.push({ s0, s1, d0, d1, h0, h1 }),
    kicker: (s1, len = 8, h = 1.2) => c.kickers.push({ s0: s1 - len, s1, h }),
    pad: (s, d) => c.pads.push({ s, d }),
    sign: (s, side, kind = 'ahead') => c.signs.push({ s, side, kind }),
    signs: (s, kind) => { b.sign(s, -1, kind); b.sign(s, 1, kind); },
    wall: (s0, s1, d) => c.walls.push({ s0, s1, d }), // splits the run into two lines
    vent: (s, d, r = 1.8) => c.vents.push({ s, d, r }), // throws you into the air
    wind: (s0, s1, force) => c.winds.push({ s0, s1, force }),
    ice: (s0, s1) => c.ice.push({ s0, s1 }),
    tunnel: (s0, s1) => c.tunnels.push({ s0, s1 }),
    open: (s0, s1, side) => c.open.push({ s0, s1, side }), // no wall on this side: a sheer edge
    drop: (s, h) => c.drops.push({ s, h }),
    // a named line through the course that the tests prove can be ridden
    route: (name, s0, s1, d0, d1, hidden = false) => c.routes.push({ name, s0, s1, d0, d1, hidden }),
  };
  return b;
}

// Extra obstacles for the harder mountains, always the same ones in the same places.
// Never near a chasm, rail, checkpoint, vent or named route, so the track's set
// pieces stay as designed.
function fill(b, { fill: { every, from = 90, apart = 11 }, checkpoints }) {
  const c = b.c;
  const clear = (s, d) =>
    !c.gaps.some(g => s > g.s0 - 32 && s < g.s1 + 36) &&
    !c.rails.some(r => s > r.s0 - 30 && s < r.s1 + 12 && Math.abs(d - (r.d0 + r.d1) / 2) < 3.4 + Math.abs(r.d1 - r.d0) / 2) &&
    !c.routes.some(r => s > r.s0 - 16 && s < r.s1 + 8 && d > r.d0 - 0.8 && d < r.d1 + 0.8) &&
    !c.walls.some(w => s > w.s0 - 20 && s < w.s1 + 10) &&
    !c.vents.some(v => Math.abs(s - v.s - 18) < 34) &&
    !checkpoints.some(([at]) => s > at - 8 && s < at + 48) &&
    !c.hazards.some(h => Math.abs(h.s - s) < apart);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let s = from; s < LENGTH - 30; s += every * (0.8 + rnd() * 0.4)) {
    for (let tries = 0; tries < 8; tries++) {
      const at = Math.round(s + tries * 3), d = Math.round((rnd() - 0.5) * (halfWidth(at) * 2 - 3) * 2) / 2;
      if (!clear(at, d)) continue;
      if (rnd() < 0.6) b.crystal(at, d); else b.rock(at, d, 1.2);
      break;
    }
  }
}

// The only barriers left standing are the ones you clear by jumping. The tracks still list
// the others (things to steer round or duck under): add a type here to bring it back.
const JUMPED = ['log', 'roller', 'laser', 'pool'];

export function setTrack(id) {
  const def = TRACK_LIST.find(t => t.id === id) || TRACK_LIST[0];
  if (TRACK === def) return def;
  TRACK = def;
  bend = def.bend; curveZero = curve(0); widths = def.widths;
  const b = builder();
  def.build(b);
  if (def.thin) { // gentler tracks leave out a share of the standing obstacles
    let n = 0;
    b.c.hazards = b.c.hazards.filter(h => h.amp || h.fall || (h.type !== 'spike' && h.type !== 'rock') || Math.floor(++n * def.thin) === Math.floor((n - 1) * def.thin));
  }
  if (def.fill) fill(b, def);
  b.c.hazards = b.c.hazards.filter(h => JUMPED.includes(h.type));
  b.c.walls = [];
  b.c.signs = b.c.signs.filter(g => g.kind !== 'low');
  // obstacles are slimmer on the first mountains and broader on the last
  for (const h of b.c.hazards) if (['spike', 'rock', 'pool', 'block', 'roller', 'burst'].includes(h.type)) h.r *= def.size || 1;
  const c = b.c;
  DROPS = c.drops.sort((x, y) => x.s - y.s);
  buildHeights(def.slopes);
  HAZARDS = c.hazards.sort((x, y) => x.s - y.s);
  // first hazard to look at for each 10 m of course
  HAZARD_FIRST = Array.from({ length: Math.ceil(LENGTH / 10) + 40 }, (_, k) => {
    const i = HAZARDS.findIndex(h => h.s >= k * 10 - 6);
    return i < 0 ? HAZARDS.length : i;
  });
  GAPS = c.gaps; RAILS = c.rails.sort((x, y) => x.s0 - y.s0); KICKERS = c.kickers; PADS = c.pads; SIGNS = c.signs;
  WALLS = c.walls; VENTS = c.vents; WINDS = c.winds; ICE = c.ice; TUNNELS = c.tunnels; OPEN = c.open;
  PLATFORMS = c.platforms; BRIDGES = c.bridges; ROUTES = c.routes;
  CHECKPOINTS = def.checkpoints.map(([s, d]) => ({ s, d }));
  SECTIONS = def.sections; TIPS = def.tips || [];
  return def;
}
setTrack('glacier');
