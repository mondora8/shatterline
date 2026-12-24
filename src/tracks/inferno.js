// TRACK 3: snow meeting lava on an erupting mountain.
export default {
  id: 'inferno', name: 'INFERNO PEAK', subtitle: 'THE BURNING MOUNTAIN', difficulty: 'VERY HARD', stars: 4,
  weather: 'Ash fall, rising embers, smoke',
  hazardText: 'Falling and exploding rocks, lava pools, collapsing platforms, steam blasts and crumbling bridges.',
  special: 'Steam vents launch you into the air.',
  chase: { kind: 'eruption', label: 'ERUPTION', base: 31.8, ramp: 3.2, lateFrom: 1700, late: 4.5 },
  rail: { catch: 1.05, boost: 7 },
  bend: [[14, 165, 0], [9, 97, 0.6]],
  slopes: [[-100, 0.18], [340, 0.16], [720, 0.19], [1100, 0.15], [1520, 0.2], [1920, 0.23]],
  widths: [[0, 10], [300, 8], [360, 5.5], [680, 5.5], [740, 8.5], [1060, 8.5], [1130, 6], [1480, 6], [1540, 9], [1900, 9], [1960, 8], [2250, 8], [2300, 13]],
  checkpoints: [[0, 0], [340, 0], [716, 0], [1100, 0], [1330, 0], [1516, 0], [1916, 0]],
  sections: [[0, 'ASHEN SUMMIT'], [340, 'LAVA RIDGE'], [716, 'CRACKING GLACIER'], [1100, 'VOLCANIC TUNNELS'], [1516, 'ERUPTION ZONE'], [1916, 'INFERNO DESCENT']],
  tips: [[96, 140, 'Ride over a <b>steam vent</b> to be launched']],
  fill: { every: 26, apart: 8 },
  size: 1.16,
  build(b) {
    const { crystal: shard, rock, log, arch, gap, rail, kicker, pad, sign, drop, pool: lava, vent, burst, faller } = b;
    // Ashen Summit
    rock(64, -4); rock(64, 5); shard(92, 1.5); vent(128, -2); log(146, -10, 10); shard(146, -6);
    lava(180, 3, 2.2, 5); rock(180, -5); faller(208, 0, 1.4); burst(236, -3.5, 1.6, 2.6, 0.45); shard(236, 5);
    lava(268, -1, 2.6, 6); rock(292, 4); faller(314, -3);
    // Lava Ridge: a narrow spine above the lava, both sides sheer
    b.open(350, 690, -1); b.open(350, 690, 1);
    shard(392, -2.5); shard(424, 2.5); lava(452, -1.5, 1.6, 4);
    kicker(496); gap(496, 17); b.signs(476, 'jump');
    burst(538, 1.6, 1.4, 2.4, 0.45, 0.3); shard(562, -2.8); rock(586, 1.8, 1.1);
    vent(616, 0, 1.8); gap(622, 24); b.signs(600, 'ahead');
    faller(668, -2); shard(686, 2.6);
    rail(380, 470, 4.2, 4.2, 1.2); b.route('Ridge rail', 386, 464, 3, 5.4, true);
    // Cracking Glacier: chasms, bridges and sliding platforms
    b.bridge(750, 24, -2.5, 2.4); b.signs(734, 'left');
    lava(804, 2, 2, 4); shard(804, -4);
    b.platform(836, 17, 0, 3.0, 3.5, 3.4); b.signs(818, 'jump');
    shard(880, -3); shard(880, 4); rock(904, 0);
    b.bridge(930, 26, 3, 2.3); b.signs(914, 'right');
    burst(986, -2, 1.8, 2.2, 0.45); burst(1010, 3, 1.8, 2.2, 0.45, 0.5); log(1036, -9, 9);
    kicker(1070); gap(1070, 20); b.signs(1050, 'jump');
    // Volcanic Tunnels
    b.tunnel(1130, 1490);
    lava(1150, -3, 2, 7); shard(1176, 2); shard(1200, -2); lava(1228, 2.8, 2.2, 8); burst(1256, -2.4, 1.6, 2.4, 0.45);
    arch(1280); rock(1304, 2.5); lava(1362, -2.5, 2.4, 8); vent(1390, 2); gap(1396, 20); b.signs(1376, 'right');
    shard(1446, -2); lava(1470, 2, 2, 5);
    rail(1190, 1260, 4.4, 4.4, 1.2); b.route('Tunnel rail', 1196, 1254, 3, 6, true);
    // Eruption Zone
    faller(1544, -4, 1.5); faller(1566, 3, 1.5); burst(1590, -1, 2, 2.4, 0.45); faller(1612, 6); faller(1612, -6.5);
    b.wall(1636, 1706, 0); shard(1660, -5); lava(1672, 4.5, 2.4, 5); pad(1692, -4);
    b.route('Left fissure', 1636, 1700, -8.5, -1); b.route('Right fissure', 1636, 1660, 1, 8.5);
    drop(1740, 11); b.signs(1724, 'slam');
    faller(1806, 0, 1.6); burst(1830, -4, 2, 2.2, 0.45, 0.2); burst(1830, 4, 2, 2.2, 0.45, 0.7);
    b.bridge(1866, 20, 0, 2.6); b.signs(1850, 'jump');
    // Inferno Descent: maximum slope, then the leap over the lava canyon
    pad(1936, 0); faller(1964, -3); lava(1990, 2, 2.4, 6); shard(2016, -2.5); shard(2016, 6);
    burst(2042, 0, 1.8, 2.4, 0.42); log(2072, -8, 8); faller(2098, 3.5);
    rock(2124, -3); pad(2150, 0);
    kicker(2224, 10, 2.2); gap(2224, 25); b.signs(2196, 'jump'); drop(2236, 8);
    faller(2274, -4); faller(2274, 4.5);
    rail(2090, 2160, -6, -6, 1.2); b.route('Cliff rail', 2096, 2154, -7.5, -4.5, true);
  },
};
