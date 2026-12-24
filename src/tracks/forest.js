// TRACK 2: a moonlit frozen forest with fallen giants, a frozen lake and an empty village.
export default {
  id: 'forest', name: 'SHADOWPINE FOREST', subtitle: 'THE DARK WOODS', difficulty: 'HARD+', stars: 3,
  weather: 'Moonlit snowstorm, drifting fog',
  hazardText: 'Falling trees, rolling logs, low branches, hidden rocks, stumps and narrow wooden bridges.',
  special: 'Gaps in the tree line hide shortcuts that save seconds.',
  chase: { kind: 'storm', label: 'SNOWSTORM', base: 30.8, ramp: 3, lateFrom: 1800, late: 4 },
  rail: { catch: 1.05, boost: 7 },
  bend: [[22, 140, 0], [8, 61, 2.1]],
  slopes: [[-100, 0.15], [380, 0.17], [760, 0.07], [1100, 0.14], [1480, 0.22], [1900, 0.2]],
  widths: [[0, 11], [240, 9], [380, 9.5], [740, 9.5], [800, 13], [1060, 13], [1120, 6.5], [1440, 6.5], [1500, 8], [1880, 8], [1940, 9], [2250, 9], [2300, 13]],
  checkpoints: [[0, 0], [372, 0], [752, 0], [1090, 0], [1300, 0], [1470, 0], [1900, 0]],
  sections: [[0, 'FOREST ENTRANCE'], [372, 'FALLEN GIANTS'], [752, 'FROZEN LAKE'], [1090, 'ABANDONED VILLAGE'], [1470, 'WOLF RIDGE'], [1900, 'FINAL ESCAPE']],
  tips: [[30, 100, 'The woods hide <b>shortcuts</b>. Look behind the fence lines'], [770, 830, '<b class="cy">Black ice</b>: steer early, you will slide']],
  fill: { every: 70 }, size: 1,
  build(b) {
    const { crystal: tree, rock, log, arch, gap, rail, kicker, pad, sign, drop, pool: stump } = b;
    // Forest Entrance: winding trail between trunks
    for (const [s, d] of [[62, -4], [62, 6], [90, 2], [112, -6], [112, 7.5], [138, 0], [160, -5], [160, 5], [204, 3], [204, -7], [232, -2], [232, 7], [318, 0], [340, -6], [340, 6]]) tree(s, d);
    rock(184, -1); stump(262, 3, 1.3, 2); arch(286); rock(300, -4);
    // shortcut 1: a fenced lane on the right
    b.wall(168, 272, 4.4); pad(190, 6.8); pad(222, 6.8); pad(252, 6.8);
    b.route('Fence lane, Forest Entrance', 172, 266, 5.2, 8.4, true);
    b.signs(40); 
    // Fallen Giants
    log(420, -10, 10); tree(446, -3); tree(446, 5); b.roller(472, 0, 2, 5, 3.0);
    b.signs(408, 'jump'); b.fallLog(506, -10, 1); tree(506, 5.5); b.fallLog(538, -1, 10); tree(538, -5.5);
    arch(566); b.roller(596, 0, 2.2, 5.5, 2.6, 0.5); rock(618, -5); rock(618, 5);
    kicker(652); gap(652, 17); b.signs(628, 'jump');
    tree(690, 0); tree(690, -6); log(716, -10, 10); b.faller(736, 4);
    rail(560, 640, -7.4, -7.4, 1.4); b.route('Trunk rail', 566, 634, -9, -6, true);
    // Frozen Lake: wide, slippery, rocks and ice stumps
    b.ice(780, 1060);
    for (const [s, d] of [[800, -5], [800, 6], [836, 0], [868, -9], [868, 8], [900, 3], [932, -4], [962, 7], [962, -10], [994, 0], [1026, -6], [1026, 6]]) rock(s, d, 1.4);
    pad(852, -2); pad(948, 1); rail(876, 940, -5.5, -5.5, 1.0); gap(1006, 14, -13, -2); gap(1044, 14, 2, 13); b.signs(1030, 'left');
    // Abandoned Village: narrow streets and plank bridges
    b.signs(1112, 'ahead');
    tree(1130, -3.5); b.wall(1140, 1180, 0.5); rock(1170, 4, 1.1);
    b.route('Left street', 1140, 1180, -5.5, -0.5); b.route('Right street', 1140, 1160, 1.5, 5.5);
    b.bridge(1208, 34, -1.5, 2.1); b.signs(1190, 'left');
    log(1262, -7, 7); b.roller(1324, 0, 1.6, 3.5, 2.4); arch(1346);
    b.bridge(1368, 34, 2, 2.0); b.signs(1352, 'right');
    tree(1424, -2); stump(1448, 2, 1.5, 3); b.fallLog(1464, -7, 0);
    // Wolf Ridge: steep cliffs, the left side is a sheer drop
    b.open(1480, 1890, -1);
    drop(1556, 9); drop(1760, 12);
    tree(1508, -2); tree(1508, 5); rock(1532, 2); b.signs(1540, 'slam');
    tree(1614, -4); tree(1614, 4); b.faller(1640, 0, 1.4); tree(1666, 2.5); tree(1666, -6);
    kicker(1704); gap(1704, 19); b.signs(1684, 'jump');
    b.faller(1796, -3); tree(1822, 3); tree(1844, -3); b.roller(1868, 0, 1.6, 4, 2.2, 0.25);
    rail(1588, 1690, 6.6, 6.6, 1.3); b.route('Ridge rail', 1594, 1684, 5, 8, true);
    // Final Escape
    pad(1922, 0); b.fallLog(1960, -9, 0); b.fallLog(1996, 0, 9); tree(2022, 0); tree(2022, -6.5);
    b.roller(2048, 0, 2, 5.5, 2.4); arch(2074); tree(2098, 3); tree(2098, -3); log(2130, -10, 10);
    kicker(2174); gap(2174, 20); b.signs(2156, 'jump');
    tree(2222, -2); rock(2222, 5); b.faller(2246, 2); tree(2268, -5); log(2284, -13, 13);
    // shortcut 2: a fenced lane on the left
    b.wall(2030, 2140, -4.8); pad(2052, -7); pad(2090, -7);
    b.route('Fence lane, Final Escape', 2036, 2120, -8.6, -5.6, true);
  },
};
