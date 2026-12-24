// TRACK 1: a frozen canyon of ice walls, glowing crystals and light rails.
export default {
  id: 'glacier', name: 'NEON GLACIER', subtitle: 'FROZEN DESCENT', difficulty: 'HARD', stars: 2,
  weather: 'Clear polar night, light snow, aurora',
  hazardText: 'Falling icicles, cracking ice bridges, snow pits, sliding ice blocks and canyon gaps.',
  special: 'Grinding a neon rail builds extra speed.',
  chase: { kind: 'avalanche', label: 'AVALANCHE', base: 29.5, ramp: 2.5, lateFrom: 1800, late: 3 },
  rail: { catch: 1.6, boost: 7 },
  bend: [[16, 190, 0], [7, 83, 1.3]],
  slopes: [[-100, 0.15], [232, 0.19], [470, 0.16], [720, 0.15], [1180, 0.16], [1940, 0.18]],
  widths: [
    [0, 11], [200, 10], [260, 8.5], [470, 8.5], [520, 8], [700, 8], [760, 5.8], [930, 5.8],
    [990, 9.5], [1150, 8.5], [1200, 8], [1430, 8], [1470, 9.5], [1700, 9.5], [1750, 7.5],
    [1990, 7.5], [2040, 8.5], [2250, 8], [2300, 13], [2500, 13],
  ],
  checkpoints: [[0, 0], [468, 0], [944, 0], [1184, -2], [1432, -2.5], [1708, 0], [1942, 0]],
  sections: [
    [0, 'FROZEN SUMMIT'], [232, 'ICEFALL'], [468, 'NEON CANYON'], [718, 'CRYSTAL CAVERNS'],
    [1184, 'AVALANCHE PASS'], [1942, 'FINAL DESCENT'],
  ],
  tips: [[618, 650, 'Jump onto the <b class="cy">light rail</b> to grind for speed'], [1192, 1232, 'Too wide to jump. <b class="cy">Ride the rail</b>']],
  thin: 0.6, size: 0.7,
  build(b) {
    const { crystal, rock, log, arch, gap, rail, kicker, pad, sign, drop } = b;
    drop(1000, 12); drop(1760, 9); drop(1880, 13);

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
    kicker(540); gap(540, 13);
    sign(512, -1, 'jump'); sign(512, 1, 'jump');
    crystal(596, -4); crystal(596, 4.5);
    kicker(650); gap(650, 21);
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
    gap(1240, 28);
    sign(1204, -1, 'rail');
    crystal(1310, -5); crystal(1310, 1.5);
    rail(1336, 1372, 4, 0, 0.9, 1.6);
    rail(1378, 1420, -2.5, -2.5, 0.9, 0.9);
    gap(1350, 42);
    sign(1316, 1, 'rail');

    crystal(1430, 5.5); crystal(1455, -5);

    // ---- 7. Crevasse Field (1440-1700) ------------------------------------------
    crystal(1474, 0, 1.2); rock(1474, -8);
    gap(1496, 18, -40, 0);        // open on the right
    crystal(1508, 8.5);
    gap(1540, 18, -1, 40);        // open on the left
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

    crystal(1800, -3.5); rock(1918, 3.5);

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
    gap(2166, 30);
    sign(2136, 1, 'rail');
    pad(2216, -3);
    crystal(2240, 2.5, 1.3); crystal(2240, -8);
    log(2262, -11, 11);
    pad(2278, 0);
    sign(2108, -1); sign(2108, 1); sign(2250, 1, 'jump');

    // ---- icicles, pits, sliding blocks and cracking bridges
    b.faller(246, -4.5); b.faller(381, 5.5); b.pool(448, -0.5, 1.6, 3);
    b.tunnel(752, 940);
    b.faller(752, 2.5, 1.0); b.faller(871, -0.5, 0.9);
    b.block(1044, 0, 1.3, 4, 3.2); b.block(1438, 0, 1.2, 3.5, 2.8, 0.4);
    b.pool(1322, 3.5, 1.6, 3); b.faller(1677, -5);
    b.bridge(1900, 14, 0.5, 2.6); b.signs(1886, 'jump');
    b.faller(2108, 3); b.block(2190, 4.5, 1.2, 2.2, 2.4);
    // hidden shortcut: unmarked wall rails that skip the busiest stretches
    rail(248, 320, -7.2, -7.2, 1.3); rail(1590, 1668, 7.6, 7.6, 1.3);
    b.route('Wall rail, Icefall', 250, 316, -8.6, -5.8, true);
    b.route('Wall rail, Avalanche Pass', 1596, 1660, 6.2, 9, true);
    b.route('Icefall right line', 330, 380, 0.5, 8.5);
    b.route('Final pass left line', 2040, 2070, -8, -1);
  },
};
