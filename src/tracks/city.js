// TRACK 4: a neon metropolis buried in snow.
export default {
  id: 'city', name: 'ARCTIC NEON CITY', subtitle: 'FROZEN METROPOLIS', difficulty: 'EXPERT', stars: 4,
  weather: 'Urban whiteout flurries, neon haze',
  hazardText: 'Sliding traffic barriers, falling signs, moving platforms, collapsing rooftops and laser gates.',
  special: 'Magnetic rails catch from further out. Hop between them.',
  chase: { kind: 'machine', label: 'SNOW PLOW', base: 32.6, ramp: 3.4, lateFrom: 1750, late: 4.5 },
  rail: { catch: 1.9, boost: 8 },
  bend: [[10, 210, 0], [5, 77, 2.6]],
  slopes: [[-100, 0.15], [360, 0.17], [760, 0.12], [1150, 0.14], [1520, 0.18], [1900, 0.17]],
  widths: [[0, 11], [330, 10], [400, 8], [720, 8], [780, 7.5], [1120, 7.5], [1180, 8], [1500, 8], [1560, 5.5], [1860, 5.5], [1930, 8], [2250, 8], [2300, 13]],
  checkpoints: [[0, 0], [356, 0], [748, -2], [1128, 0], [1320, 0], [1512, 0], [1896, 0]],
  sections: [[0, 'CITY ENTRANCE'], [356, 'NEON HIGHWAY'], [748, 'ROOFTOP RUSH'], [1128, 'SKY RAIL DISTRICT'], [1512, 'FROZEN METRO'], [1896, 'SKYLINE FINALE']],
  tips: [[1140, 1180, '<b class="cy">Magnetic rails</b>: jump between them']],
  fill: { every: 34 },
  size: 1.15,
  build(b) {
    const { crystal: post, rock: car, log: barrier, arch, gap, rail, kicker, pad, sign, drop, block, laser, faller, fallLog } = b;
    // City Entrance
    car(66, -4); car(66, 6); car(98, 1.5); post(126, -6); post(126, 7); block(156, 0, 1.6, 6, 3.6);
    car(188, -3); car(188, 8); fallLog(216, -11, 0); post(216, 6); barrier(246, 0, 11); block(276, 0, 1.6, 6, 3.0, 0.5);
    faller(302, -5); faller(302, 5); car(330, 0);
    rail(92, 150, 8.6, 8.6, 1.2); b.route('Kerb rail', 98, 144, 6.8, 10.4, true);
    // Neon Highway: fast, pads, lasers
    pad(384, 0); post(410, -4); post(410, 4); pad(432, -2);
    laser(462, -8, 1, 2.6, 0.5); laser(496, -1, 8, 2.6, 0.5, 0.5); car(524, -4);
    b.wall(550, 640, 0); block(582, -4, 1.3, 2.4, 2.6); car(606, 4.5); pad(628, -4);
    b.route('Outer lane', 550, 620, -7, -1); b.route('Inner lane', 550, 590, 1, 7);
    fallLog(668, -8, 2); post(668, 5); laser(694, -8, 8, 2.2, 0.45); block(722, 0, 1.6, 4.5, 2.4);
    // Rooftop Rush: tower to tower
    b.open(770, 1110, -1); b.open(770, 1110, 1);
    kicker(788); gap(788, 19); b.signs(768, 'jump');
    post(826, -3); car(826, 4); kicker(862); gap(862, 21); b.signs(844, 'jump');
    faller(906, -2); b.platform(936, 18, 0, 3.0, 3, 3.0); b.signs(918, 'jump');
    post(980, 2); post(980, -5); drop(1004, 10); b.signs(990, 'slam');
    b.bridge(1064, 30, -1, 2.4); b.signs(1048, 'left'); post(1112, 3);
    // Sky Rail District: the street is gone, only rails cross
    rail(1168, 1236, -3, -3, 1.0); gap(1180, 46); b.signs(1154, 'rail');
    car(1262, 0); car(1262, 6); post(1290, -4);
    rail(1352, 1400, 2.5, 2.5, 1.0); rail(1392, 1448, -1.5, -1.5, 1.3); rail(1440, 1490, 2, 2, 1.0); gap(1362, 116); b.signs(1336, 'rail');
    b.route('Sky rail transfer', 1400, 1430, -4, 1);
    // Frozen Metro
    b.tunnel(1520, 1880);
    car(1544, -2.5); post(1570, 2.5); laser(1598, -6, 1, 2.4, 0.5); laser(1622, -1, 6, 2.4, 0.5, 0.5);
    b.roller(1648, 0, 1.5, 3.2, 2.2); arch(1672); b.wall(1694, 1760, 0); car(1720, -3.4, 1.1); post(1740, 3);
    b.route('Left platform', 1694, 1710, -5.2, -0.9); b.route('Right platform', 1694, 1760, 0.9, 5.2);
    b.ice(1762, 1860); barrier(1788, -6, 6); post(1814, -2.5); post(1840, 2.5); laser(1862, -6, 6, 2.0, 0.45);
    // Skyline Finale
    pad(1920, 0); fallLog(1944, -9, 0); post(1944, 4.5); block(1970, 0, 1.5, 4.5, 2.4);
    kicker(2006); gap(2006, 20); b.signs(1988, 'jump'); laser(2046, -8, 8, 2.0, 0.42);
    faller(2064, -3); faller(2064, 4); drop(2092, 12); b.signs(2080, 'slam');
    b.open(2130, 2250, -1); b.open(2130, 2250, 1);
    post(2150, -3.5); car(2150, 3.5); kicker(2192, 10, 2.0); gap(2192, 24); b.signs(2170, 'jump');
    rail(2232, 2286, -4, -4, 1.0); block(2262, 2, 1.5, 4, 2.0);
    rail(1920, 1990, -6.5, -6.5, 1.3); b.route('Billboard rail', 1926, 1984, -8, -4.8, true);
  },
};
