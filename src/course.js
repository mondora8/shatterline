// The hand-built course. All distances are metres along the run (s) and metres
// left(-)/right(+) of the centre line (d).
export const LENGTH = 2300;

const smooth = t => t * t * (3 - 2 * t);
const clamp01 = t => (t < 0 ? 0 : t > 1 ? 1 : t);

// Cliffs: the ground falls by h over two metres.
export const DROPS = [
  { s: 1000, h: 12 },
  { s: 1760, h: 9 },
  { s: 1880, h: 13 },
];

// Canyon centre line and downhill profile.
export const centerX = s => 16 * Math.sin(s / 190) + 7 * Math.sin(s / 83 + 1.3) - 7 * Math.sin(1.3);
export const centerSlope = s => (centerX(s + 0.5) - centerX(s - 0.5));
export function baseY(s) {
  let y = -0.16 * s;
  for (const dr of DROPS) if (s > dr.s) y -= dr.h * clamp01((s - dr.s) / 2);
  return y;
}

// Half width of the rideable snow.
const WIDTHS = [
  [0, 11], [200, 10], [260, 8.5], [470, 8.5], [520, 8], [700, 8], [760, 5.8], [930, 5.8],
  [990, 9.5], [1150, 8.5], [1200, 8], [1430, 8], [1470, 9.5], [1700, 9.5], [1750, 7.5],
  [1990, 7.5], [2040, 8.5], [2250, 8], [2300, 13], [2500, 13],
];
export function halfWidth(s) {
  if (s <= WIDTHS[0][0]) return WIDTHS[0][1];
  for (let i = 1; i < WIDTHS.length; i++) {
    const [s1, w1] = WIDTHS[i];
    if (s <= s1) {
      const [s0, w0] = WIDTHS[i - 1];
      return w0 + (w1 - w0) * smooth((s - s0) / (s1 - s0));
    }
  }
  return 13;
}

export const HAZARDS = [];
export const GAPS = [];
export const RAILS = [];
export const KICKERS = [];
export const PADS = [];
export const SIGNS = [];

// ---- builders -------------------------------------------------------------
const crystal = (s, d, r = 1.0) => HAZARDS.push({ type: 'crystal', s, d, r, len: 1.4, y0: -1, y1: 3.2 });
const rock = (s, d, r = 1.3) => HAZARDS.push({ type: 'rock', s, d, r, len: 1.6, y0: -1, y1: 1.3 });
// A fallen ice pillar lying across [d0,d1]: jump it.
const log = (s, d0, d1) => HAZARDS.push({ type: 'log', s, d: (d0 + d1) / 2, r: (d1 - d0) / 2, len: 0.9, y0: -1, y1: 0.85 });
// An overhead beam: stay on the snow to pass under.
const arch = s => HAZARDS.push({ type: 'arch', s, d: 0, r: 30, len: 0.8, y0: 2.0, y1: 4.2 });
const gap = (s0, len, d0 = -40, d1 = 40) => GAPS.push({ s0, s1: s0 + len, d0, d1 });
const rail = (s0, s1, d0, d1 = d0, h0 = 0.9, h1 = 0.9) => RAILS.push({ s0, s1, d0, d1, h0, h1 });
const kicker = (s1, len = 8, h = 1.2) => KICKERS.push({ s0: s1 - len, s1, h });
const pad = (s, d) => PADS.push({ s, d });
const sign = (s, side, kind = 'ahead') => SIGNS.push({ s, side, kind });

// ---- 1. The Lip (0-230): learn to steer and jump --------------------------
crystal(70, -5); crystal(70, 5.5);
crystal(104, 0.5); crystal(122, -6.5); crystal(122, 7);
log(160, -12, 12);
rock(196, -3.5); crystal(196, 6);
pad(212, 2);
sign(40, 1); sign(40, -1); sign(140, -1, 'jump'); sign(140, 1, 'jump');

// ---- 2. Crystal Slalom (230-470) -------------------------------------------
crystal(272, -3, 1.4); crystal(272, -8);
crystal(300, 3.5, 1.4); crystal(300, 8.5);
crystal(328, -3, 1.4); crystal(328, -8);
rock(354, 3, 1.6); crystal(354, 8);
pad(372, -3);
crystal(392, 1, 1.2); crystal(392, -7);
log(418, -11, 1.5); crystal(418, 7.5);
rock(442, 4); rock(442, -5);
sign(250, 1); sign(250, -1); sign(385, -1);

// ---- 3. First Chasm (470-720) ----------------------------------------------
pad(500, 0);
kicker(540); gap(540, 19);
sign(512, -1, 'jump'); sign(512, 1, 'jump');
crystal(596, -4); crystal(596, 4.5);
kicker(650); gap(650, 30);
rail(642, 688, 3.5, 3.5, 2.0, 0.8);
sign(620, 1, 'rail'); sign(600, -1, 'jump');

crystal(566, 0.5); rock(686, -4); crystal(704, 4);

// ---- 4. Blue Throat (720-960): narrow, beams and pillars -------------------
crystal(764, -3.5); crystal(764, 5);
arch(792);
rock(818, -3.2, 1.7); crystal(818, 6);
log(846, -9, 9);
crystal(872, 3, 1.5); crystal(872, -6);
arch(896);
crystal(920, -2.5, 1.4); crystal(920, 6);
sign(776, -1, 'low'); sign(776, 1, 'low'); sign(836, 1, 'jump');

// ---- 5. The Big Drop (960-1180) ---------------------------------------------
pad(980, 0);
sign(975, -1, 'slam'); sign(975, 1, 'slam');
crystal(1066, -5); crystal(1066, 5);
crystal(1090, 0, 1.3); rock(1090, 8);
rock(1114, -5, 1.8); crystal(1114, 3.5);
crystal(1138, -1); crystal(1138, 7);
log(1160, -11, 11);

// ---- 6. Rail Yard (1180-1440) -----------------------------------------------
// These chasms are too long to jump: ride the light.
rail(1224, 1292, -3, -3, 0.9, 0.9);
gap(1232, 52);
sign(1204, -1, 'rail');
crystal(1310, -5); crystal(1310, 1.5);
rail(1336, 1372, 4, 0, 0.9, 1.6);
rail(1378, 1420, -2.5, -2.5, 0.9, 0.9);
gap(1344, 66);
sign(1316, 1, 'rail');

crystal(1430, 5.5); crystal(1455, -5);

// ---- 7. Crevasse Field (1440-1700) ------------------------------------------
crystal(1474, 0, 1.2); rock(1474, -8);
gap(1496, 24, -40, 2);        // open on the right
crystal(1508, 8.5);
gap(1540, 24, -3, 40);        // open on the left
crystal(1550, -8.5);
pad(1576, 0);
gap(1596, 16, -5.5, 5.5);         // open both sides, or jump it
log(1630, -12, 0); log(1644, 0, 12);
crystal(1664, -4, 1.4); crystal(1664, 4, 1.4);
kicker(1686); gap(1686, 22);
sign(1482, 1, 'right'); sign(1528, -1, 'left'); sign(1672, -1, 'jump');

// ---- 8. Double Fall (1700-1940) ---------------------------------------------
crystal(1728, -4.5); crystal(1728, 4.5);
sign(1744, -1, 'slam'); sign(1744, 1, 'slam');
crystal(1822, 0, 1.3); crystal(1822, -7); crystal(1822, 7);
log(1848, -10, 10);
rock(1934, -3.5, 1.6); crystal(1934, 5.5);

crystal(1800, -3.5); rock(1910, 3.5);

// ---- 9. Avalanche Alley (1940-2300) -----------------------------------------
pad(1958, 0);
crystal(1984, 3.5, 1.3); crystal(1984, -6);
pad(2000, -2);
arch(2024);
crystal(2046, -3, 1.4); rock(2046, 6);
log(2070, -11, 3);
pad(2090, 6);
crystal(2130, 1.5, 1.3); crystal(2130, -7.5);
rock(2116, -3.5, 1.2); crystal(2228, 7);
rail(2150, 2206, 0, -3, 0.9, 0.9);
gap(2160, 40);
sign(2136, 1, 'rail');
pad(2216, -3);
crystal(2240, 2.5, 1.3); crystal(2240, -8);
log(2262, -11, 11);
pad(2278, 0);
sign(2108, -1); sign(2108, 1); sign(2250, 1, 'jump');

// ---- the hard cut: tighter gates between everything above -------------------
crystal(141, -2.5); crystal(141, 5.5); rock(178, 3.5);
// slalom: close the easy way round each gate
crystal(258, 1.5); crystal(286, -0.5, 1.2); crystal(286, 6); crystal(314, -4); crystal(314, -8.5);
crystal(341, 2.5); rock(341, 7); log(363, -2, 9); crystal(405, -3.5); crystal(405, 5);
rock(430, -1); crystal(455, 4.5);
// first chasm
crystal(490, -4.5); crystal(490, 4.5); rock(526, -5); rock(526, 5); crystal(582, 2); crystal(610, -4.5);
log(626, -9, 0); crystal(718, -3.5); crystal(736, 3);
// blue throat
crystal(778, 0.5, 0.9); rock(805, 2.6, 1.4); crystal(833, -2.5); crystal(859, -3.5); crystal(859, 3.5);
rock(884, -2.8, 1.3); crystal(908, 2.2); log(934, -7, 7); crystal(958, -4.5);
// big drop landing
crystal(1056, 1); crystal(1078, -3.5); crystal(1102, 3.5); crystal(1126, -2); crystal(1126, -7);
rock(1150, 3); crystal(1176, -4); crystal(1176, 4.5);
// rail yard approaches
crystal(1204, 2.5); crystal(1204, -7); crystal(1298, 2); crystal(1298, -6); rock(1324, -1);
crystal(1428, 1); 
// crevasses and the fall
crystal(1464, 4); crystal(1528, -5); crystal(1586, -4); crystal(1586, 5); rock(1620, 4.5);
crystal(1716, 3); log(1747, -8, 8); crystal(1812, -3); crystal(1834, 3.5); rock(1866, -1.5);
crystal(1922, 1.5);
// avalanche alley
crystal(1981, -1); crystal(2012, 3); rock(2036, 0.5); crystal(2058, 4); crystal(2080, -4.5);
arch(2102); crystal(2122, -5.5); crystal(2140, 3.5); crystal(2250, -2); crystal(2284, 4.5); crystal(2284, -5);

HAZARDS.sort((a, b) => a.s - b.s);

export const CHECKPOINTS = [
  { s: 0, d: 0 }, { s: 468, d: 0 }, { s: 944, d: 0 }, { s: 1184, d: -2 },
  { s: 1432, d: -2.5 }, { s: 1708, d: 0 }, { s: 1942, d: 0 },
];

export const SECTIONS = [
  [0, 'THE LIP'], [232, 'CRYSTAL SLALOM'], [468, 'FIRST CHASM'], [718, 'BLUE THROAT'],
  [944, 'THE BIG DROP'], [1184, 'RAIL YARD'], [1432, 'CREVASSE FIELD'],
  [1708, 'DOUBLE FALL'], [1942, 'AVALANCHE ALLEY'],
];

// Height of the snow at (s,d), or null over a chasm.
export function groundY(s, d) {
  for (const g of GAPS) if (s >= g.s0 && s < g.s1 && d > g.d0 && d < g.d1) return null;
  let y = baseY(s);
  for (const k of KICKERS) if (s >= k.s0 && s < k.s1) y += k.h * (s - k.s0) / (k.s1 - k.s0);
  return y;
}

export const railD = (r, s) => r.d0 + (r.d1 - r.d0) * clamp01((s - r.s0) / (r.s1 - r.s0));
export const railY = (r, s) => {
  const a = baseY(r.s0) + r.h0, b = baseY(r.s1) + r.h1;
  return a + (b - a) * (s - r.s0) / (r.s1 - r.s0);
};
