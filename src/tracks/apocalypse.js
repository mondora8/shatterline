// TRACK 5: the summit at the end of the world. The hardest run.
export default {
  id: 'apocalypse', name: 'APOCALYPSE SUMMIT', subtitle: 'THE FINAL RUN', difficulty: 'EXTREME', stars: 5,
  weather: 'Violent blizzard, crosswinds, poor visibility',
  hazardText: 'Collapsing bridges, huge falling boulders, deep gaps, crosswinds, moving ice, snow slides and cliff turns.',
  special: 'The wind pushes your board, hardest in mid-air.',
  chase: { kind: 'titan', label: 'AVALANCHE', base: 33.2, ramp: 4.8, lateFrom: 1500, late: 6 },
  rail: { catch: 1.15, boost: 8 },
  bend: [[20, 150, 0], [10, 67, 0.9]],
  slopes: [[-100, 0.19], [320, 0.17], [660, 0.2], [1000, 0.16], [1330, 0.19], [1670, 0.24], [2150, 0.2]],
  widths: [[0, 10], [280, 8], [340, 5.2], [630, 5.2], [690, 8], [960, 8], [1020, 9], [1300, 8], [1360, 8.5], [1640, 8.5], [1700, 7], [2080, 7], [2140, 8], [2250, 8], [2300, 13]],
  checkpoints: [[0, 0], [318, 0], [656, 0], [990, 0], [1330, 0], [1668, 0], [1990, 0]],
  sections: [[0, "WORLD'S EDGE"], [318, 'DEATH RIDGE'], [656, 'BROKEN SUMMIT'], [990, 'THE ABYSS'], [1330, 'BLIZZARD ZONE'], [1668, 'APOCALYPSE DESCENT'], [1990, 'FINAL LEAP']],
  tips: [[50, 120, 'The <b class="cy">wind</b> pushes you, most of all in the air']],
  fill: { every: 15, apart: 7 }, size: 1.22,
  build(b) {
    const { crystal: shard, rock, log, arch, gap, rail, kicker, pad, sign, drop, faller, block, pool: drift } = b;
    // World's Edge
    // cliffside almost all the way: rock on one hand, nothing on the other
    b.open(20, 310, 1); b.open(1340, 1660, -1); b.open(1680, 1990, 1); b.open(2010, 2180, -1); b.open(2185, 2290, -1); b.open(2185, 2290, 1);
    b.wind(60, 300, 3);
    shard(60, -4); shard(60, 5); rock(86, 0.5); shard(112, -6); shard(112, 3); log(138, -10, 10);
    faller(166, -3, 1.6); shard(166, 6); kicker(204); gap(204, 18); b.signs(184, 'jump');
    shard(246, -3); shard(246, 4); faller(270, 1, 1.6); rock(296, -4);
    // Death Ridge: a ledge with the void on the right
    b.open(330, 650, 1); b.wind(380, 640, 2.6);
    shard(372, 2); rock(398, -2.6, 1.1); shard(424, 1.6); faller(450, -2, 1.1);
    drift(478, 1.5, 1.8, 4); shard(504, -2.4); log(530, -6, 6); shard(556, 2.2); faller(580, -1.6, 1.1); shard(604, 2.4); shard(628, -2.8);
    rail(390, 500, -4, -4, 1.3); b.route('Cliff face rail', 396, 494, -5.6, -2.8, true);
    // Broken Summit: collapsing paths
    b.open(690, 960, -1);
    b.bridge(694, 26, 2, 2.3); b.signs(678, 'right'); shard(744, -2); shard(744, 5);
    b.bridge(772, 28, -3, 2.2); b.signs(756, 'left'); faller(826, 2, 1.5);
    kicker(862); gap(862, 21); b.signs(842, 'jump'); shard(904, -3); shard(904, 3.5);
    b.bridge(930, 28, 0.5, 2.0); b.signs(914, 'jump');
    // The Abyss: platforms and rails over nothing
    b.open(1000, 1320, -1); b.open(1000, 1320, 1);
    b.platform(1028, 19, 0, 3.0, 4, 3.0); b.signs(1008, 'jump'); shard(1078, -3); shard(1078, 4);
    kicker(1108); gap(1108, 23); b.signs(1090, 'jump'); faller(1154, 0, 1.6);
    rail(1186, 1262, 2, -2, 1.0); gap(1194, 60); b.signs(1172, 'rail');
    b.platform(1294, 17, 0, 3.2, 3.5, 2.6, 0.5); b.signs(1276, 'jump');
    // Blizzard Zone: blind, strong wind
    b.wind(1350, 1500, -5); b.wind(1500, 1660, 5.5);
    shard(1358, 3); shard(1382, -3); block(1410, 0, 1.4, 4.5, 2.6); shard(1436, 5); shard(1436, -5);
    rock(1462, -1); log(1488, -9, 9); faller(1512, 4, 1.5); shard(1536, -3); shard(1536, 1.5);
    block(1564, 0, 1.4, 5, 2.4, 0.3); kicker(1600); gap(1600, 18); b.signs(1580, 'jump'); shard(1642, 4); shard(1642, -4);
    // Apocalypse Descent: maximum speed
    b.wind(1700, 1960, -3);
    // the path splits round a spine of rock: both ways go
    b.wall(1704, 1756, 0);
    b.route('Left of the spine', 1704, 1750, -6.5, -0.8); b.route('Right of the spine', 1704, 1724, 0.8, 6.5);
    pad(1686, 0); shard(1712, -3); shard(1738, 2.5); drift(1764, -2, 2, 5); drop(1784, 11); b.signs(1772, 'slam');
    faller(1850, 0, 1.7); shard(1872, -4); shard(1872, 4); pad(1892, -2); log(1916, -8, 8);
    faller(1940, 3, 1.5); faller(1962, -3, 1.5);
    rail(1800, 1868, 5.2, 5.2, 1.3); b.route('Ice fall rail', 1806, 1862, 3.8, 6.8, true);
    // Final Leap
    b.wind(2030, 2180, 4);
    rail(2086, 2146, -5.8, -5.8, 1.2); b.route('Last rail', 2092, 2140, -7.2, -4.4, true);
    shard(2024, 3); shard(2024, -3.5); b.bridge(2054, 24, -1.5, 2.3); b.signs(2038, 'left');
    block(2102, 0, 1.4, 4.2, 2.2); faller(2126, -4); faller(2126, 4.5); shard(2150, 0);
    pad(2176, 0); kicker(2214, 12, 2.6); gap(2214, 27); b.signs(2184, 'jump'); drop(2228, 10);
    faller(2272, -4); faller(2272, 4);
  },
};
