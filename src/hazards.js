// Obstacles for every track. Still ones are baked into the course chunks; anything that
// moves, falls, switches or collapses is its own mesh, posed for whoever is looking.
// Danger always glows red/orange, whatever the track.
import * as THREE from 'three';
import { TRACK, HAZARDS, VENTS, WALLS, PLATFORMS, BRIDGES, centerX, baseY, halfWidth, moveD, isLive, beat } from './course.js';
import { C, hash, V, M, Builder, noise } from './kit.js';
import { boulder, spire, pine } from './land.js';

export function createHazards({ root, theme, at, P, materials, shadows }) {
  const id = TRACK.id, land = theme.land;
  const red = C(0xff2255), hot = C(0xff2040).multiplyScalar(2.6), fire = C(0xff6a10).multiplyScalar(2.4);
  const black = C(0x000000), white = C(0xffffff), tone = a => new THREE.Color(...a);
  const mark = id === 'inferno' ? fire : hot;
  const stone = { glacier: C(0x565a68), forest: C(0x62625e), inferno: C(0x4a4040), city: C(0x6a6e78), apocalypse: C(0x6e6c70) }[id];
  const iceTone = tone(land.ice).multiplyScalar(1.25), steel = C(0x7c848f), dark = C(0x24272e), bark = C(0x6a5040);
  // red light from the marker, climbing the thing it warns of
  const lit = (y0, reach = 1.1, power = 1) => { const c = id === 'inferno' ? [1.5, 0.42, 0.05] : [1.35, 0.06, 0.14]; return v => { const k = Math.exp(-Math.max(0, v.y - y0) / reach) * power * (id === 'inferno' ? 0.30 : 0.42); return [c[0] * k, c[1] * k, c[2] * k]; }; };
  const glowing = (b, y0, reach, power, draw) => { const f = lit(y0, reach, power), all = [b.rock, b.stone, b.ice, b.wood, b.metal]; for (const q of all) q.spill = f; draw(); for (const q of all) q.spill = null; };
  const disc = (b, s, d, r, color = C(0x700a26)) => {
    const y = baseY(s) + 0.05, n = 14, shade = C(0x5a5f70);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, z = (i + 1) / n * Math.PI * 2, q = (t, k) => { const ss = s - Math.sin(t) * r * k; return P(ss, d + Math.cos(t) * r * k, baseY(ss) + 0.05); };
      b.shade.tri(P(s, d, y), q(a, 0.72), q(z, 0.72), shade, white, white);
      b.add.tri(P(s, d, y + 0.01), q(a, 1), q(z, 1), color, black, black);
    }
  };
  const ring = (b, x, y, z, r, tube = 0.045, color = mark, squash = 1) => b.glow.geo(new THREE.TorusGeometry(r, tube, 5, 26), M(x, y, z, Math.PI / 2, 0, 0, 1, squash, 1), color);
  const box = (b, w, h, d, m, color, jitter) => b.geo(new THREE.BoxGeometry(w, h, d), m, color, jitter);
  const cyl = (b, r0, r1, h, n, m, color, uv) => b.geo(new THREE.CylinderGeometry(r0, r1, h, n, uv ? 3 : 1), m, color, 0, uv);

  // ---- shapes, drawn around the origin
  const spike = (b, h, x, y, z) => glowing(b, y, 1.0, 1, () => {
    if (id === 'forest') { // a young pine right on the trail: real boughs come from the grove material
      cyl(b.wood, 0.05, 0.17, 4.3, 9, M(x, y + 2.0, z), bark, [1, 3]);
      ring(b, x, y + 0.16, z, h.r * 0.62); ring(b, x, y + 0.75, z, 0.21, 0.05);
      saplings.push({ x, y, z, r: h.r, a: hash(h.s, h.d) * 6.28 });
    } else if (id === 'city') { // a crash bollard with a warning beacon
      cyl(b.metal, h.r * 0.30, h.r * 0.34, 3.1, 14, M(x, y + 1.55, z), C(0xd8a018)); cyl(b.metal, h.r * 0.52, h.r * 0.62, 0.35, 14, M(x, y + 0.15, z), C(0x55585f));
      for (let i = 0; i < 3; i++) { cyl(b.glow, h.r * 0.33, h.r * 0.33, 0.16, 14, M(x, y + 0.8 + i * 0.85, z), hot); cyl(b.metal, h.r * 0.325, h.r * 0.325, 0.26, 14, M(x, y + 1.15 + i * 0.85, z), C(0x111318)); }
      b.glow.geo(new THREE.SphereGeometry(0.24, 12, 8), M(x, y + 3.25, z), hot);
    } else {
      const ice = id !== 'inferno', sink = ice ? b.ice : b.rock, body = ice ? iceTone : C(0x2c2528);
      for (let i = 0; i < 6; i++) {
        const main = i === 0, hh = main ? 3.5 : 1.0 + hash(h.s, i) * 1.6, a = i * 1.35 + hash(h.s, 9) * 6, rr = main ? h.r * 0.46 : h.r * (0.2 + hash(h.s, i + 20) * 0.13);
        const ox = main ? 0 : Math.cos(a) * h.r * 0.5, oz = main ? 0 : Math.sin(a) * h.r * 0.45;
        sink.geo(spire(Math.floor(hash(h.s, i + 3) * 6)), M(x + ox, y - 0.1, z + oz, oz * 0.45, hash(i, h.s) * 6, -ox * 0.5, rr, hh, rr), body, 0.12);
      }
      ring(b, x, y + 0.1, z, h.r * 0.92);
    }
  });
  const rock = (b, h, x, y, z) => glowing(b, y, 0.55, 0.9, () => {
    if (id === 'city') { // a stalled car, hazards blinking red, nose down the hill
      const w = h.r * 1.75, paint = [C(0x7a1c22), C(0x1f4a78), C(0xb4b8c0), C(0x2c2e34)][Math.floor(hash(h.s, 4) * 4)], glass = C(0x0b0d13);
      box(b.metal, w, 0.5, 2.0, M(x, y + 0.52, z), paint); box(b.metal, w * 0.96, 0.22, 1.7, M(x, y + 0.86, z), paint); box(b.metal, w * 0.80, 0.46, 1.05, M(x, y + 1.12, z), glass); box(b.metal, w * 0.76, 0.07, 0.95, M(x, y + 1.38, z), paint);
      b.ice.geo(new THREE.SphereGeometry(1, 14, 7, 0, 6.3, 0, 1.5), M(x, y + 1.38, z, 0, 0, 0, w * 0.40, 0.17, 0.5), C(0xe8f0ff));
      for (const sx of [-1, 1]) { for (const sz of [-0.66, 0.66]) cyl(b.metal, 0.3, 0.3, 0.2, 14, M(x + sx * w * 0.46, y + 0.3, z + sz, 0, 0, Math.PI / 2), C(0x0b0b0d)); box(b.glow, 0.36, 0.14, 0.05, M(x + sx * w * 0.34, y + 0.62, z + 1.01), hot); }
      box(b.glow, w * 0.92, 0.045, 0.05, M(x, y + 0.80, z + 1.0), hot); ring(b, x, y + 0.06, z, h.r * 1.02, 0.04);
      return;
    }
    const k = Math.floor(hash(h.s, h.d) * 6);
    b.stone.geo(boulder(k), M(x, y + 0.42, z, hash(h.s) * 3, hash(h.s, 2) * 6, 0, h.r * 1.0, h.r * 0.95, h.r * 0.88), stone);
    b.stone.geo(boulder((k + 2) % 6), M(x + h.r * 0.72, y + 0.12, z + 0.35, 1, k, 2, h.r * 0.34, h.r * 0.30, h.r * 0.34), stone);
    ring(b, x, y + 0.12, z, h.r * 1.04, 0.05);
  });
  const beam = (b, h, x, y, z) => glowing(b, y, 0.45, 0.7, () => { // lies across the snow: jump it
    const w = h.r * 2, turn = Math.PI / 2;
    if (id === 'city') { // a concrete barrier with chevrons
      const m = M(x, y, z), c = C(0xa2a4a8); box(b.metal, w, 0.28, 0.72, m.clone().multiply(M(0, 0.12, 0)), c); box(b.metal, w, 0.55, 0.34, m.clone().multiply(M(0, 0.5, 0)), c);
      for (let i = -h.r + 0.5; i < h.r - 0.3; i += 1.2) box(b.glow, 0.42, 0.13, 0.02, M(x + i, y + 0.56, z + 0.18, 0, 0, 0.6), hot);
    } else if (id === 'forest') {
      cyl(b.wood, 0.36, 0.46, w, 14, M(x, y + 0.40, z, 0.3, 0, turn), C(0x7a5c46), [3, Math.max(2, w * 0.5)]);
      for (let i = 0; i < Math.max(3, w * 0.7); i++) cyl(b.wood, 0.025, 0.09, 0.55 + hash(i, h.s) * 0.5, 6, M(x - h.r + w * (i + 0.5) / Math.max(3, w * 0.7), y + 0.72, z - 0.1, 0.9 - hash(i, h.s) * 1.8, 0, 0.6), bark, [1, 1]);
    } else {
      const sink = id === 'inferno' ? b.stone : b.ice, c = id === 'inferno' ? stone : iceTone, n = Math.max(2, Math.round(w / 1.15));
      for (let i = 0; i < n; i++) sink.geo(boulder((i + Math.floor(h.s)) % 6), M(x - h.r + w * (i + 0.5) / n, y + 0.36, z, i, i * 2, 0, w / n * 0.66, 0.50, 0.46), c, 0.15);
    }
    box(b.glow, w, 0.06, 0.06, M(x, y + 0.87, z + 0.1), mark);
    box(b.glow, w, 0.05, 0.05, M(x, y + 0.10, z + 0.52), mark);
  });
  const block = (b, h, x, y, z) => glowing(b, y, 0.7, 0.8, () => {
    const w = h.r * 1.9;
    if (id === 'city') { // an armoured barrier on rollers
      box(b.metal, w, 1.45, 1.1, M(x, y + 0.95, z), C(0x8a7a30)); for (let i = 0; i < 5; i++) box(b.metal, 0.12, 1.47, 1.14, M(x + (i / 4 - 0.5) * w * 0.94, y + 0.95, z), C(0x1c1e24)); box(b.metal, w, 0.2, 1.3, M(x, y + 0.2, z), dark);
      for (let i = -1; i <= 1; i++) box(b.glow, 0.16, 1.1, 0.03, M(x + i * w * 0.27, y + 0.95, z + 0.57, 0, 0, 0.55), hot);
    } else { // a sawn slab of glacier ice
      const g = new THREE.BoxGeometry(1, 1, 1, 5, 4, 3), p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i), q = p.getZ(i); p.setXYZ(i, u * w * (1 + noise(u * 3 + h.s, v * 3, q * 3) * 0.05), v * 1.65 + noise(u * 4, v * 3 + 7, q * 3) * 0.07, q * 1.35 * (1 + noise(u * 3, v * 3, q * 3 + h.s) * 0.12)); }
      g.computeVertexNormals(); b.ice.geo(g, M(x, y + 0.82, z), iceTone, 0.1);
    }
    for (const dy of [0.10, 1.66]) for (const e of [-1, 1]) { box(b.glow, w * 1.02, 0.055, 0.05, M(x, y + dy, z + e * 0.71), hot); box(b.glow, 0.05, 0.055, 1.42, M(x + e * w * 0.51, y + dy, z), hot); }
  });
  const pool = (b, h, x, y, z) => glowing(b, y, 0.3, 0.8, () => {
    if (id === 'forest') { // tree stump
      cyl(b.wood, h.r * 0.52, h.r * 0.70, 0.36, 16, M(x, y + 0.14, z), bark, [5, 0.4]);
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + h.s; cyl(b.wood, 0.05, 0.15, h.r * 0.5, 6, M(x + Math.cos(a) * h.r * 0.78, y + 0.06, z + Math.sin(a) * h.r * 0.78, Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3), bark, [1, 1]); }
      ring(b, x, y + 0.08, z, h.r * 0.86, 0.045);
      return;
    }
    const molten = id === 'inferno', n = 22, edge = i => 1 + noise(Math.cos(i / n * 6.2832) * 1.6 + h.s, Math.sin(i / n * 6.2832) * 1.6) * 0.10, body = id === 'glacier' ? C(0x0a2038) : C(0x7a90b0);
    for (let i = 0; i < n; i++) {
      const pt = (j, k, up = 0.06) => V(x + Math.cos(j / n * 6.2832) * h.r * k * edge(j % n), y + up, z + Math.sin(j / n * 6.2832) * h.len / 2 * k * edge(j % n));
      const top = V(x, y + 0.06, z); // wound to face up
      if (molten) b.lava.tri(top, pt(i + 1, 1), pt(i, 1), C(0xffffff).multiplyScalar(1.6)); else b.ice.tri(V(x, y + 0.03, z), pt(i + 1, 1, 0.05), pt(i, 1, 0.05), body);
      b[molten ? 'rock' : 'ice'].quad(pt(i, 1), pt(i + 1, 1), pt(i + 1, 1.12, 0.17), pt(i, 1.12, 0.17), molten ? stone : iceTone); b[molten ? 'rock' : 'ice'].quad(pt(i, 1.12, 0.17), pt(i + 1, 1.12, 0.17), pt(i + 1, 1.3, 0.02), pt(i, 1.3, 0.02), molten ? stone : iceTone);
      b.glow.quad(pt(i, 1.10, 0.19), pt(i + 1, 1.10, 0.19), pt(i + 1, 1.145, 0.19), pt(i, 1.145, 0.19), mark);
    }
  });
  const roller = (b, h) => {
    if (id === 'city') cyl(b.metal, 0.45, 0.45, h.r * 2, 20, M(0, 0, 0, 0, 0, Math.PI / 2), steel); else cyl(b.wood, 0.43, 0.45, h.r * 2, 14, M(0, 0, 0, 0, 0, Math.PI / 2), C(0x7a5c46), [3, h.r]);
    for (const sx of [-0.9, 0, 0.9]) b.glow.geo(new THREE.TorusGeometry(0.46, 0.04, 5, 20), M(sx * h.r, 0, 0, 0, Math.PI / 2), hot);
  };
  const arch = (b, h, x, y, z) => glowing(b, y + 2.3, 0.001, 0, () => {
    const w = halfWidth(h.s) + 1.6, cx = centerX(h.s), under = v => { const k = Math.exp(-Math.abs(v.y - y - 2.3) / 0.7) * 0.6; return id === 'inferno' ? [k * 1.4, k * 0.4, k * 0.05] : [k * 1.3, k * 0.06, k * 0.13]; };
    for (const q of [b.rock, b.stone, b.ice, b.wood, b.metal]) q.spill = under;
    if (id === 'city') { // a sign gantry
      for (const sd of [-1, 1]) { cyl(b.metal, 0.2, 0.26, 5.2, 12, M(cx + sd * w, y + 2.4, z), steel); box(b.metal, 0.9, 0.3, 0.9, M(cx + sd * w, y + 0.1, z), C(0x8a8c90)); }
      for (const yy of [2.55, 4.1]) box(b.metal, w * 2, 0.16, 0.16, M(cx, y + yy, z), steel); for (let i = -w; i < w - 0.4; i += 1.5) box(b.metal, 0.08, 2.1, 0.08, M(cx + i + 0.75, y + 3.32, z, 0, 0, Math.round(i / 1.5) % 2 ? 0.75 : -0.75), steel);
      box(b.metal, w * 1.1, 1.35, 0.14, M(cx, y + 3.35, z + 0.18), C(0x163a2c));
    } else if (id === 'forest') { // a bough brought down across the trail
      for (const sd of [-1, 1]) cyl(b.wood, 0.3, 0.55, 6.4, 12, M(cx + sd * w, y + 2.6, z, 0, sd, sd * 0.05), bark, [3, 4]);
      cyl(b.wood, 0.55, 0.74, w * 2 + 1, 14, M(cx, y + 3.1, z, 0.2, 0, Math.PI / 2), C(0x6e523e), [4, w]);
      for (let i = -w + 1; i < w - 0.5; i += 0.8) { const l = 0.35 + hash(i, h.s) * 0.35; cyl(b.wood, 0.09, 0.015, l, 5, M(cx + i, y + 2.58 - l / 2, z + (hash(i, 3) - 0.5) * 0.5, 0, 0, hash(i, h.s) - 0.5), bark, [1, 1]); }
    } else { // a natural bridge of ice or rock
      const ice = id !== 'inferno', sink = ice ? b.ice : b.rock, c = ice ? iceTone : stone, n = Math.round(w * 1.5);
      for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) sink.geo(boulder((i + sd + 6) % 6), M(cx + sd * (w + 0.25), y + 0.3 + i * 1.05, z, i, i * 2, 0, 1.0 - i * 0.06, 0.9, 0.95), c, 0.1);
      for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * 2 - 1; sink.geo(boulder((i * 5 + Math.floor(h.s)) % 6), M(cx + u * w, y + 3.35 + (1 - u * u) * 0.35, z, 0, i, i, w / n * 1.5, 0.92, 0.75), c, 0.12); }
      for (let i = -w + 1; i < w - 0.5; i += 0.75) { const l = 0.3 + hash(i, h.s) * 0.4; sink.geo(spire(Math.floor(hash(i, 2) * 6)), M(cx + i, y + 2.62, z + (hash(i, 5) - 0.5) * 0.5, Math.PI, i, 0, 0.11, l, 0.11), c, 0); }
    }
    box(b.glow, w * 2, 0.07, 0.07, M(cx, y + 2.28, z + 0.42), mark); box(b.glow, w * 2, 0.07, 0.07, M(cx, y + 2.28, z - 0.42), mark);
    b.glow.geo(new THREE.ConeGeometry(0.34, 0.42, 3), M(cx, y + 3.3, z + 0.95, Math.PI / 2), hot);
    b.add.quad(V(cx - w, y + 2.24, z), V(cx + w, y + 2.24, z), V(cx + w, y + 1.6, z), V(cx - w, y + 1.6, z), C(0x380a18), C(0x380a18), black, black);
  });
  const DRAW = { spike, rock, log: beam, block, pool, arch };
  const saplings = [];

  // ---- place everything
  const dynamic = [];
  const own = build => {
    const b = Object.fromEntries(['rock', 'stone', 'ice', 'wood', 'metal', 'lava', 'glow', 'add', 'shade'].map(k => [k, new Builder()]));
    build(b);
    const g = new THREE.Group();
    for (const key in b) {
      const full = !['glow', 'add', 'shade'].includes(key), m = b[key].build(materials[key], full);
      if (m) { m.castShadow = shadows && full; m.receiveShadow = full; g.add(m); }
    }
    root.add(g);
    return g;
  };
  for (const h of HAZARDS) {
    const b = at(h.s), y = baseY(h.s), x = centerX(h.s) + h.d, z = -h.s;
    const moving = h.amp || h.fall || h.duty;
    if (h.type === 'spike') disc(b, h.s, h.d, h.r * 2.2);
    if (h.type === 'rock' && !h.fall) disc(b, h.s, h.d, h.r * 2);
    if (h.type === 'log') b.add.quad(V(x - h.r, y + 0.07, z + 2.4), V(x + h.r, y + 0.07, z + 2.4), V(x + h.r, y + 0.07, z), V(x - h.r, y + 0.07, z), black, black, C(0x500a1c), C(0x500a1c));
    if (h.fall) { // where it will land, visible long before it does
      if (h.type === 'log') b.glow.geo(new THREE.BoxGeometry(h.r * 2, 0.04, 0.25), M(x, y + 0.08, z), hot);
      else { disc(b, h.s, h.d, h.r * 1.8, C(0xff3060)); ring(b, x, y + 0.08, z, h.r, 0.06, hot); }
    }
    if (!moving) { DRAW[h.type](b, h, x, y, z); continue; }
    if (h.amp) { // show the track it slides along
      for (const e of [-1, 1]) b.glow.geo(new THREE.BoxGeometry(0.16, 0.04, 0.8), M(x + e * h.amp, y + 0.08, z), hot);
      b.glow.geo(new THREE.BoxGeometry(h.amp * 2, 0.03, 0.05), M(x, y + 0.07, z), red);
    }
    let obj, pose;
    if (h.type === 'roller') {
      obj = own(o => roller(o, h));
      pose = (s, t) => { const d = moveD(h, t); obj.position.set(centerX(h.s) + d, y + 0.45, z); obj.rotation.x = t * 7; };
    } else if (h.type === 'block') {
      obj = own(o => block(o, h, 0, 0, 0));
      pose = (s, t) => obj.position.set(centerX(h.s) + moveD(h, t), y, z);
    } else if (h.type === 'burst') {
      const molten = id === 'inferno', n = 9;
      for (let i = 0; i < n; i++) { const a = i / n * 6.2832; b.stone.geo(boulder(i % 6), M(x + Math.cos(a) * h.r, y + 0.05, z + Math.sin(a) * h.r, i, a, 0, h.r * 0.42, 0.28, h.r * 0.30), stone); }
      ring(b, x, y + 0.12, z, h.r * 0.62, 0.07, fire); ring(b, x, y + 0.30, z, h.r * 1.0, 0.03, fire);
      obj = own(o => { // a fountain: many thin streaks, hottest in the core
        for (let i = 0; i < 46; i++) {
          const a = i * 2.4, q = Math.sqrt(hash(i, h.s)) * h.r * 0.62, hh = 3.6 * (1 - q / h.r * 0.75) * (0.55 + hash(i, 4) * 0.5), w = 0.05 + hash(i, 5) * 0.13, lean = 1 + hash(i, 6) * 0.9;
          const x0 = Math.cos(a) * q * 0.45, z0 = Math.sin(a) * q * 0.45, c = molten ? new THREE.Color(3.2, 0.75 + hash(i, 7) * 0.9, 0.06 + hash(i, 8) * 0.2) : new THREE.Color(1.6, 1.8, 2.1);
          const cx = Math.cos(a + 1.57) * w, cz = Math.sin(a + 1.57) * w, p = [0, 0.5, 1].map(t => [x0 * (1 + t * lean * 1.6), hh * (t < 1 ? t * 1.35 : 1.0), z0 * (1 + t * lean * 1.6), 1 - t * 0.75]);
          for (let k = 0; k < 2; k++) { const [A, B] = [p[k], p[k + 1]]; o.glow.quad(V(A[0] - cx * A[3], A[1], A[2] - cz * A[3]), V(A[0] + cx * A[3], A[1], A[2] + cz * A[3]), V(B[0] + cx * B[3], B[1], B[2] + cz * B[3]), V(B[0] - cx * B[3], B[1], B[2] - cz * B[3]), c); }
          o.glow.geo(new THREE.IcosahedronGeometry(0.05 + hash(i, 9) * 0.09, 0), M(p[2][0], p[2][1], p[2][2]), c);
        }
        for (let i = 0; i < 6; i++) { const a = i * 1.05, w = h.r * 0.95, c = Math.cos(a) * w, q = Math.sin(a) * w, k = molten ? C(0x7a1c04) : C(0x506070); o.add.quad(V(-c, 0, -q), V(c, 0, q), V(c * 0.8, 3.6, q * 0.8), V(-c * 0.8, 3.6, -q * 0.8), k, k, black, black); }
      });
      obj.position.set(x, y, z);
      pose = (s, t) => {
        const on = isLive(h, t), u = beat(h, t);
        // it rumbles for a moment before it blows
        const warn = !on && u > 0.82 ? (u - 0.82) / 0.18 : 0;
        obj.scale.set(on ? 1 : 0.5, on ? 0.85 + Math.sin(t * 30) * 0.15 : warn * 0.22, on ? 1 : 0.5);
      };
    } else if (h.type === 'laser') {
      for (const e of [-1, 1]) {
        cyl(b.metal, 0.13, 0.17, 1.4, 12, M(x + e * h.r, y + 0.7, z), steel);
        b.glow.geo(new THREE.SphereGeometry(0.14, 10, 8), M(x + e * h.r, y + 1.46, z), hot);
      }
      b.glow.geo(new THREE.BoxGeometry(h.r * 2, 0.04, 0.12), M(x, y + 0.07, z), red);
      obj = own(o => {
        for (const yy of [0.4, 0.82]) {
          box(o.glow, h.r * 2, 0.05, 0.05, M(0, yy, 0), C(0xff5070).multiplyScalar(4)); box(o.glow, h.r * 2, 0.025, 0.12, M(0, yy, 0), hot);
          o.add.quad(V(-h.r, yy - 0.3, 0), V(h.r, yy - 0.3, 0), V(h.r, yy, 0), V(-h.r, yy, 0), black, black, C(0x801030), C(0x801030));
        }
      });
      obj.position.set(x, y, z);
      pose = (s, t) => { obj.visible = isLive(h, t) || (beat(h, t) > 0.86 && Math.sin(t * 40) > 0.3); };
    } else { // falls from above as you come up on it
      const log = h.type === 'log';
      obj = own(o => DRAW[h.type](o, { ...h, type: h.type }, 0, 0, 0));
      pose = s => {
        const k = Math.max(0, Math.min(1, (52 - (h.s - s)) / 26)), drop = 1 - k * k;
        obj.visible = k > 0;
        if (log && id === 'forest') { // a tree toppling in from the side
          const side = h.d > 0 ? 1 : -1;
          obj.position.set(x + side * drop * h.r, y + drop * h.r * 1.4, z);
          obj.rotation.z = -side * drop * 1.35;
        } else { obj.position.set(x, y + drop * 22, z); obj.rotation.set(drop * 3, 0, drop * 2); }
      };
    }
    dynamic.push({ s: h.s, obj, pose });
  }

  // ---- steam vents
  for (const v of VENTS) {
    const b = at(v.s), y = baseY(v.s), x = centerX(v.s) + v.d;
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832; b.stone.geo(boulder(i % 6), M(x + Math.cos(a) * v.r * 1.05, y + 0.02, -v.s + Math.sin(a) * v.r * 1.05, i, a, 0, v.r * 0.32, 0.22, v.r * 0.24), stone); }
    for (let i = 0; i < 3; i++) b.glow.geo(new THREE.BoxGeometry(v.r * 1.5, 0.05, 0.18), M(x, y + 0.09, -v.s - 0.6 + i * 0.6), C(0x3df2ff).multiplyScalar(2));
    const obj = own(o => {
      for (let i = 0; i < 9; i++) { const a = i * 0.7, w = v.r * (0.25 + hash(i, 2) * 0.4), c = Math.cos(a) * w, q = Math.sin(a) * w, dx = (hash(i, 5) - 0.5) * v.r * 0.7, k = C(0x2c3a48); o.add.quad(V(dx - c * 0.5, 0, -q * 0.5), V(dx + c * 0.5, 0, q * 0.5), V(dx * 2 + c * 1.5, 5.5, q * 1.5), V(dx * 2 - c * 1.5, 5.5, -q * 1.5), k, k, black, black); }
    });
    obj.position.set(x, y, -v.s);
    dynamic.push({ s: v.s, obj, pose: (s, t) => { obj.scale.y = 0.8 + Math.sin(t * 9 + v.s) * 0.2; obj.rotation.y = Math.sin(t * 2 + v.s) * 0.4; } });
  }

  // ---- shortcut walls: a fence, a barrier line or a ridge of rock
  for (const w of WALLS) for (let s = w.s0; s < w.s1; s += 4) {
    const b = at(s), e = Math.min(w.s1, s + 4), x = centerX(s + 2) + w.d, y = baseY(s + 2), z = -(s + 2), len = e - s;
    const lean = Math.atan2(centerX(e) - centerX(s), len);
    if (id === 'forest') {
      cyl(b.wood, 0.13, 0.17, 1.9, 9, M(centerX(s) + w.d, baseY(s) + 0.8, -s), bark, [2, 2]);
      for (const h of [0.55, 1.2]) cyl(b.wood, 0.075, 0.095, len * 1.04, 8, M(x, y + h, z, Math.PI / 2 - 0.15, 0, lean), C(0x7a5c46), [1, 3]);
    } else if (id === 'city') { box(b.metal, 0.62, 0.3, len, M(x, y + 0.13, z, -0.15, -lean), C(0xa2a4a8)); box(b.metal, 0.3, 1.0, len, M(x, y + 0.8, z, -0.15, -lean), C(0xa2a4a8)); }
    else for (let i = 0; i < 4; i++) b.stone.geo(boulder((i + Math.floor(s)) % 6), M(x + (hash(s, i) - 0.5) * 0.25, y + 0.5 + (hash(s, i + 9) - 0.5) * 0.2, z + (i - 1.5) * len / 4, i, s, 0, 0.55, 0.88, len * 0.17), stone);
    b.glow.geo(new THREE.BoxGeometry(0.07, 0.07, len * 0.96), M(x, y + 1.5, z, -0.15, -lean), id === 'inferno' ? fire : hot);
    if (s === w.s0) b.glow.geo(new THREE.ConeGeometry(0.28, 0.7, 12), M(centerX(s) + w.d, baseY(s) + 2.1, -s, Math.PI), hot);
  }

  // ---- sliding slabs over chasms
  for (const p of PLATFORMS) {
    const len = p.s1 - p.s0, mid = p.s0 + len / 2;
    const obj = own(o => {
      if (id === 'city') { box(o.metal, p.w * 2, 0.5, len, M(0, -0.26, 0), C(0x6a707c)); for (let i = -1; i <= 1; i++) box(o.metal, 0.3, 0.7, len * 0.96, M(i * p.w * 0.7, -0.8, 0), dark); } else { box(o.ice, p.w * 2, 0.5, len, M(0, -0.26, 0), iceTone); for (let i = 0; i < 9; i++) o.ice.geo(boulder(i % 6), M((hash(i, 1) - 0.5) * p.w * 1.6, -0.9, (i / 8 - 0.5) * len * 0.9, i, i, 0, p.w * 0.6, 0.9, len * 0.11), iceTone); }
      for (const e of [-1, 1]) box(o.glow, 0.07, 0.07, len, M(e * p.w, 0.02, 0), C(0x3df2ff).multiplyScalar(2.2));
      for (let i = -len / 2 + 2; i < len / 2; i += 3) box(o.glow, p.w, 0.03, 0.3, M(0, 0.02, i), C(0x1493b8));
    });
    obj.rotation.x = -Math.atan((baseY(p.s0) - baseY(p.s1)) / len);
    dynamic.push({ s: mid, range: len, obj, pose: (s, t) => obj.position.set(centerX(mid) + moveD(p, t), baseY(mid), -mid) });
  }

  // ---- bridges: planks that drop away once you have crossed them
  for (const br of BRIDGES) {
    for (let s = br.s0; s < br.s1; s += 3) {
      const len = Math.min(3, br.s1 - s), mid = s + len / 2;
      const obj = own(o => {
        const wood = id === 'forest';
        if (wood) { for (let i = 0; i < 6; i++) box(o.wood, br.w * 2 + (hash(s, i) - 0.5) * 0.3, 0.12, len / 6 * 0.88, M((hash(s, i + 7) - 0.5) * 0.15, -0.09, (i - 2.5) * len / 6, 0, (hash(s, i + 3) - 0.5) * 0.05), C(0x8a6a50).multiplyScalar(0.75 + hash(s, i) * 0.5)); for (const e of [-1, 1]) cyl(o.wood, 0.1, 0.1, len, 8, M(e * br.w * 0.7, -0.26, 0, Math.PI / 2), bark, [1, 2]); }
        else if (id === 'city') box(o.metal, br.w * 2, 0.5, len * 0.98, M(0, -0.27, 0), C(0x6a707c));
        else { const sink = id === 'inferno' ? o.stone : o.ice, c = id === 'inferno' ? stone : iceTone; box(sink, br.w * 2, 0.4, len * 0.985, M(0, -0.21, 0), c); for (let i = 0; i < 4; i++) sink.geo(boulder((i + Math.floor(s)) % 6), M((i - 1.5) * br.w * 0.5, -0.62, 0, i, s, 0, br.w * 0.42, 0.55, len * 0.48), c); }
        for (const e of [-1, 1]) box(o.glow, 0.06, 0.06, len, M(e * br.w, 0.03, 0), C(0xff6200).multiplyScalar(1.9));
        if (!wood) box(o.shade, br.w * 1.7, 0.02, 0.05, M((hash(s) - 0.5) * 0.4, 0.012, 0, 0, hash(s, 2) - 0.5), C(0x404040));
      });
      const y = baseY(mid), pitch = -Math.atan((baseY(s) - baseY(s + len)) / len), x = centerX(mid) + br.d;
      dynamic.push({
        s: mid, obj,
        pose: viewer => {
          const k = Math.max(0, viewer - mid - 4) / 14;
          obj.position.set(x + (hash(s, 3) - 0.5) * k * 3, y - k * k * 26, -mid);
          obj.rotation.set(pitch + k * (hash(s) - 0.5) * 4, 0, k * (hash(s, 1) - 0.5) * 4);
        },
      });
    }
  }

  // ---- pines on the trail share the grove's boughs
  if (saplings.length) {
    const parts = pine(), o = new THREE.Object3D();
    for (let i = 0; i < saplings.length; i += 24) {
      const list = saplings.slice(i, i + 24), m = new THREE.InstancedMesh(parts.near, parts.needles, list.length);
      list.forEach((t, k) => { o.position.set(t.x, t.y - 0.35, t.z); o.rotation.set(0, t.a, 0); o.scale.set(t.r * 4.0, 5.0, t.r * 4.0); o.updateMatrix(); m.setMatrixAt(k, o.matrix); });
      m.computeBoundingSphere(); m.castShadow = shadows; root.add(m);
    }
  }

  return {
    animate(viewerS, t) {
      for (const o of dynamic) {
        const gap = o.s - viewerS, near = gap < 170 + (o.range || 0) && gap > -60 - (o.range || 0);
        o.obj.visible = near;
        if (near) o.pose(viewerS, t);
      }
    },
  };
}
