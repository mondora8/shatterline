// What surrounds the run: sky, the walls and slopes beside the course, tunnels, trees,
// buildings and landmarks. Each track gets a world of its own.
import * as THREE from 'three';
import { LENGTH, TRACK, GAPS, TUNNELS, OPEN, SECTIONS, centerX, baseY, halfWidth } from './course.js';
import { C, hash, V, M, Builder, noise, fbm, sheet } from './kit.js';
import { boulder, spire, pine, createSky, reflectSky, clock, ready as surfaces } from './land.js';

const smooth = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const mix = (a, b, k) => a + (b - a) * k;

export function createScenery(kit) {
  const { root, theme, chunks, at, P, neonAt, openAt, materials, renderer, shadows, CH, EDGE } = kit;
  const id = TRACK.id, land = theme.land;
  const black = C(0x000000);
  const inSection = (s, name) => {
    let i = 0;
    while (i + 1 < SECTIONS.length && s >= SECTIONS[i + 1][0]) i++;
    return SECTIONS[i][1] === name;
  };
  const gapNear = s => GAPS.some(g => s > g.s0 - 3 && s < g.s1 + 3);
  const tunnelNear = (s, m) => TUNNELS.some(t => s > t.s0 - m && s < t.s1 + m);
  const tint = new THREE.Color(...land.tint), tint2 = new THREE.Color(...land.tint2);

  // ---- the sides -----------------------------------------------------------
  // How far into an open stretch this is: 0 beside a wall, 1 above a sheer drop
  const opened = (s, side) => { let k = 0; for (const o of OPEN) if (o.side === side) k = Math.max(k, Math.min(smooth(o.s0 - 1.5, o.s0 + 3.5, s), smooth(o.s1 + 1.5, o.s1 - 3.5, s))); return k; };
  // ...and how much of its height a wall has left as it runs out beside one
  const standing = (s, side) => { let k = 1; for (const o of OPEN) if (o.side === side) { const gap = Math.max(o.s0 - s, s - o.s1); k = Math.min(k, 0.05 + 0.95 * smooth(-1, 46 + 12 * noise(s / 9, side), gap + 5 * noise(s / 5, side, 4))); } return k; };
  // Each wall is a list of [metres beyond the edge, height, roughness] from the piste outwards.
  const SHAPES = {
    glacier: (s, side) => {
      const tall = 12 + 7 * fbm(s / 70, side * 9, 2) + 5 * fbm(s / 21, side * 5, 7), lean = 0.10 + 0.14 * noise(s / 40, side * 3), foot = 0.7 + 0.5 * noise(s / 9, side);
      return [[EDGE + 0.15, foot * 0.55, 0], [EDGE + 0.75, foot, 0.15], [EDGE + 1.0, foot + 1.0, 0.5], ...[2.8, 4.6, 6.4, 8.4, 10.6, 13, 15.6].map(h => [EDGE + 1.0 + h * lean, h * tall / 15.6 + foot * 0.4, 1]),
        [EDGE + 4.6, tall + 0.9, 0.7], [EDGE + 9, tall + 2.2, 0.8], [EDGE + 17, tall + 5, 2], [EDGE + 32, tall + 10, 5], [EDGE + 60, tall + 22, 11], [EDGE + 120, tall + 34, 16]];
    },
    forest: (s, side) => {
      const lake = inSection(s, 'FROZEN LAKE'), k = lake ? 0.35 : 1, hill = 1 + 0.5 * noise(s / 60, side);
      return [[EDGE + 0.2, 0.22, 0], [EDGE + 0.9, 0.62, 0.1], [EDGE + 1.7, 0.78, 0.2], [EDGE + 3, 0.95 * k + 0.2, 0.35], [EDGE + 5, 1.3 * k, 0.5], [EDGE + 8, 1.9 * k * hill, 0.6], [EDGE + 13, 3.1 * k * hill, 0.9], [EDGE + 20, 5 * k * hill, 1.3], [EDGE + 32, 9 * k * hill, 2.2], [EDGE + 52, 17 * k * hill, 4], [EDGE + 90, 30 * k * hill, 8], [EDGE + 150, 44 * k * hill, 12]];
    },
    inferno: (s, side) => {
      const tall = 8 + 6 * fbm(s / 55, side * 9, 2) + 3.5 * fbm(s / 16, side * 5, 7);
      return [[EDGE + 0.1, 0.1, 0], [EDGE + 0.9, 0.22, 0], [EDGE + 1.3, 0.9, 0.5], ...[1.9, 3.1, 4.5, 6.1, 8].map(h => [EDGE + 1.4 + h * 0.22, h * tall / 8, 1.1]), [EDGE + 5.5, tall + 0.8, 1.2], [EDGE + 11, tall + 1.4, 2], [EDGE + 22, tall + 3, 3.5], [EDGE + 45, tall + 10, 8], [EDGE + 100, tall + 24, 16]];
    },
    city: () => [[EDGE + 0.05, 0.28, 0], [EDGE + 0.2, 0.42, 0.05], [EDGE + 0.8, 0.50, 0.1], [EDGE + 2, 0.46, 0.08], [EDGE + 4, 0.44, 0.05], [EDGE + 8, 0.4, 0], [EDGE + 20, 0.4, 0]],
    apocalypse: (s, side) => {
      const tall = 13 + 9 * fbm(s / 60, side * 9, 2) + 6 * fbm(s / 18, side * 5, 7), lean = 0.28 + 0.14 * noise(s / 34, side * 3);
      return [[EDGE + 0.15, 0.5, 0], [EDGE + 0.8, 0.95, 0.15], [EDGE + 1.1, 1.9, 0.6], ...[3.4, 5.4, 7.6, 10, 12.6, 15.4, 18].map(h => [EDGE + 1.0 + h * lean, h * tall / 18, 1.35]),
        [EDGE + 8, tall + 1.6, 1.5], [EDGE + 14, tall + 4.5, 2.5], [EDGE + 26, tall + 12, 5], [EDGE + 48, tall + 27, 11], [EDGE + 100, tall + 50, 20]];
    },
  };
  const DROP = [[0, -0.12, 0], [-0.1, -0.9, 0.2], [0.1, -3, 0.9], [0.5, -6, 1.4], [1.0, -10, 1.8], [1.8, -15, 2.2], [3, -21, 2.6], [5, -28, 3], [8, -36, 3], [14, -44, 3], [24, -49, 4], [42, -52, 6], [75, -54, 9], [130, -50, 14], [220, -44, 18]];
  const shape = SHAPES[id], cols = shape(0, 1).length + 1, ROW = 2.5, S0 = -100, rows = Math.floor((LENGTH + 340) / ROW) + 1;
  // a sheet has the same number of columns everywhere, so a drop is resampled to match its wall
  const drop = Array.from({ length: cols - 1 }, (_, i) => { const x = i / (cols - 2) * (DROP.length - 1), a = Math.floor(x), k = x - a, p = DROP[a], q = DROP[Math.min(DROP.length - 1, a + 1)]; return [EDGE + mix(p[0], q[0], k), mix(p[1], q[1], k), mix(p[2], q[2], k)]; });
  const spillK = { glacier: 0.30, forest: 0.10, inferno: 0.12, city: 0.35, apocalypse: 0.06 }[id];
  for (const side of [-1, 1]) {
    let row = -1, prof, k, y0, low, nc, hw;
    const point = (r, c) => {
      const s = S0 + r * ROW;
      if (r !== row) { row = r; prof = shape(s, side); k = opened(s, side); { const up = standing(s, side); if (up < 1) prof = prof.map(([o, h, n], i) => [o, i < 2 ? h : Math.min(h, 0.6 + i * 0.05) + Math.max(0, h - 0.6 - i * 0.05) * up, n * (0.35 + 0.65 * up)]); } y0 = baseY(s); low = Math.min(baseY(s - 2.6), baseY(s + 2.6), y0); nc = neonAt(s, side < 0 ? 0 : 1); hw = halfWidth(s); }
      let o, h, n;
      if (c === 0) { o = EDGE - 0.12; h = low - y0 - (gapNear(s) ? 30 : k > 0 ? 0.3 : 0.7); n = 0; }
      else { const a = prof[c - 1], b = drop[c - 1]; o = mix(a[0], b[0], k); h = mix(a[1], b[1], k); n = mix(a[2], b[2], k); }
      // break the surface up: ledges and buttresses, only ever outwards from the course
      const rough = n ? fbm(s / 7.5, h / 5.5 + side * 20, o / 9, 3) : 0, big = n ? Math.abs(noise(s / 15, h / 26, side * 7)) : 0;
      const steep = o - EDGE < 9; // a cliff moves sideways, a slope up and down
      if (n) { if (steep) o += Math.max(k > 0.5 ? -9 : -0.35 * Math.max(0, o - EDGE - 0.4), (rough * 1.15 + big * 1.5) * n); else { h += (rough * 1.4 + noise(s / 42, o / 30, side) * 1.6) * n; o += rough * n * 0.5; } h += noise(s / 4, o, side * 3) * 0.25 * Math.min(1, n); }
      const p = P(s, side * (hw + o), y0 + h);
      const vein = smooth(-0.35, 0.45, fbm(s / 24, h / 7, side * 11, 2)), hollow = c < 3 ? 1 : Math.max(0.55, Math.min(1.1, 0.86 + rough * 0.6));
      const col = tint2.clone().lerp(tint, vein).multiplyScalar(hollow * (k > 0.5 ? mix(1, 0.35, smooth(-4, -40, h)) : 1));
      const near = Math.max(0, 1 - k) * spillK * Math.exp(-Math.pow((h - 0.9) / (id === 'glacier' ? 2.2 : 1.5), 2)) * Math.exp(-Math.max(0, o - EDGE) / 2.4) * (c ? 1 : 0.4);
      let g = [nc.r * near, nc.g * near, nc.b * near];
      if (id === 'inferno') { const f = Math.exp(-Math.max(0, h) / 0.9) * (1 - k) * 0.42 + (k > 0.5 ? smooth(-20, -44, h) * 0.6 : 0); g = [g[0] * 0.4 + f * 1.1, g[1] * 0.4 + f * 0.20, g[2] * 0.4 + f * 0.015]; }
      return Object.assign(p, { c: col, g });
    };
    for (const m of sheet(rows, cols, point, side < 0, materials.wall, CH / ROW)) {
      m.receiveShadow = true; m.matrixAutoUpdate = false;
      chunks[Math.max(0, Math.min(chunks.length - 1, Math.floor((S0 + m.row * ROW + 1) / CH) + 1))].group.add(m);
    }
  }
  const groundAt = (s, side, o) => { // height of a gentle bank, for standing things on
    const p = shape(s, side); let i = 1; while (i < p.length - 1 && p[i][0] < o) i++;
    return mix(p[i - 1][1], p[i][1], Math.max(0, Math.min(1, (o - p[i - 1][0]) / (p[i][0] - p[i - 1][0]))));
  };
  const blob = (s, d, r, k = 0.45, y = baseY(s) + 0.03) => {
    const b = at(s).shade, dark = new THREE.Color(1 - k, 1 - k * 0.92, 1 - k * 0.8), w = C(0xffffff);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.2832, e = (i + 1) / 9 * 6.2832, q = t => { const ss = s - Math.sin(t) * r; return P(ss, d + Math.cos(t) * r, y + baseY(ss) - baseY(s)); }; b.tri(P(s, d, y), q(a), q(e), dark, w, w); }
  };
  const rocky = (s, d, y, r, seed, key = 'stone', col = tint) => at(s)[key].geo(boulder(Math.floor(seed * 6)), M(centerX(s) + d, y, -s, seed * 6, seed * 17, seed * 3, r, r * (0.7 + seed * 0.3), r * 0.9), col, 0);

  // ---- things standing beside the run ---------------------------------------
  const trees = [];
  const lamp = (s, side, color, h = 5.2) => {
    const b = at(s), x = centerX(s) + side * (halfWidth(s) + EDGE + 0.75), y = baseY(s) + 0.35, dark = C(0x2a2f3a), c = C(color);
    b.metal.geo(new THREE.CylinderGeometry(0.055, 0.1, h, 8), M(x, y + h / 2, -s), dark);
    b.metal.geo(new THREE.BoxGeometry(1.5, 0.07, 0.1), M(x - side * 0.7, y + h, -s, 0, 0, side * 0.06), dark);
    b.metal.geo(new THREE.BoxGeometry(0.62, 0.09, 0.26), M(x - side * 1.3, y + h - 0.03, -s), dark);
    b.glow.geo(new THREE.BoxGeometry(0.52, 0.03, 0.2), M(x - side * 1.3, y + h - 0.09, -s), c.clone().multiplyScalar(5));
    const cx = x - side * 1.3 - centerX(s), pool = c.clone().multiplyScalar(0.17), cone = c.clone().multiplyScalar(0.022);
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, e = (i + 1) / 12 * 6.2832, r = 3.6, q = t => { const ss = s - Math.sin(t) * r; return P(ss, cx + Math.cos(t) * r, baseY(ss) + 0.06); }; b.add.tri(P(s, cx, baseY(s) + 0.06), q(a), q(e), pool, black, black); b.add.tri(V(x - side * 1.3, y + h - 0.1, -s), q(a), q(e), cone, black, black); }
  };
  const front = (b, x, y, z, w, h, d, seed, lit, ry = 0) => { // a block with windows on every side
    const fw = 3.1, fh = 3.3, kind = hash(seed, 2) > 0.5 ? 0.8 : 0.2, c = new THREE.Color(kind, lit, hash(seed, 9)), m = M(x, y, z, 0, ry), q = (a, bb, cc, dd, u, v) => b.front.quad(...[a, bb, cc, dd].map(p => p.applyMatrix4(m)), c, c, c, c, [[0, 0], [u, 0], [u, v], [0, v]]);
    const nx = Math.max(1, Math.round(w / fw)), nz = Math.max(1, Math.round(d / fw)), ny = Math.max(1, Math.round(h / fh)), X = w / 2, Z = d / 2;
    q(V(-X, 0, Z), V(X, 0, Z), V(X, h, Z), V(-X, h, Z), nx, ny); q(V(X, 0, -Z), V(-X, 0, -Z), V(-X, h, -Z), V(X, h, -Z), nx, ny);
    q(V(X, 0, Z), V(X, 0, -Z), V(X, h, -Z), V(X, h, Z), nz, ny); q(V(-X, 0, -Z), V(-X, 0, Z), V(-X, h, Z), V(-X, h, -Z), nz, ny);
    const stone = C(0x3a3d48);
    b.metal.geo(new THREE.BoxGeometry(w + 0.5, 0.5, d + 0.5), m.clone().multiply(M(0, h + 0.1, 0)), stone);
  };
  const tower = (s, side, out, w, h, seed, base) => {
    const b = at(s), d = w * (0.8 + hash(seed, 12) * 0.35), x = centerX(s) + side * (halfWidth(s) + out + w / 2), y = baseY(s) + base;
    const lit = 0.16 + hash(seed, 5) * 0.34, stone = C(0x34363f);
    front(b, x, y, -s, w, h, d, seed, lit);
    if (h > 22 && hash(seed, 6) > 0.4) front(b, x, y + h, -s, w * 0.66, h * 0.4, d * 0.66, seed + 1, lit);
    else { // the clutter of a roof
      b.metal.geo(new THREE.BoxGeometry(w * 0.3, 2.2, d * 0.3), M(x + w * 0.15, y + h + 1.3, -s), stone);
      b.metal.geo(new THREE.CylinderGeometry(0.05, 0.08, 7, 5), M(x - w * 0.25, y + h + 3.6, -s), stone); b.glow.geo(new THREE.SphereGeometry(0.14, 6, 5), M(x - w * 0.25, y + h + 7.1, -s), C(0xff2a2a).multiplyScalar(3));
    }
    if (hash(seed, 3) > 0.52) { // a neon tube down one corner
      const c = [C(0x35e8ff), C(0xff4ae8), C(0xffa040), C(0x8a6cff)][Math.floor(hash(seed, 4) * 4)];
      b.glow.geo(new THREE.BoxGeometry(0.12, h * 0.72, 0.12), M(x - side * (w / 2 + 0.12), y + h * 0.55, -s + d / 2 + 0.1), c.multiplyScalar(2.4));
    }
  };
  const shop = (s, side, out, seed) => { // lit windows at street level
    const b = at(s), x = centerX(s) + side * (halfWidth(s) + out - 0.06), y = baseY(s) + 0.5, c = [C(0xffb060), C(0x8ae0ff), C(0xff86d8), C(0xfff0c8)][Math.floor(hash(seed, 21) * 4)];
    const w = 5, pane = (z, l) => b.glow.quad(V(x, y + 0.5, z), V(x, y + 0.5, z - l), V(x, y + 2.6, z - l), V(x, y + 2.6, z), c.clone().multiplyScalar(0.55), c.clone().multiplyScalar(0.75), c.clone().multiplyScalar(1.3), c.clone().multiplyScalar(1.15));
    for (let i = 0; i < 3; i++) pane(-s + w / 2 - i * 1.7, 1.55);
    b.metal.geo(new THREE.BoxGeometry(1.1, 0.12, w + 0.6), M(x - side * 0.5, y + 2.95, -s, 0, 0, side * 0.18), C(0x4a2230));
    b.add.quad(P(s - w / 2, side * (halfWidth(s) + out - 0.1), y + 0.04), P(s + w / 2, side * (halfWidth(s) + out - 0.1), y + 0.04), P(s + w / 2, side * (halfWidth(s) - 1.6), y - 0.42), P(s - w / 2, side * (halfWidth(s) - 1.6), y - 0.42), c.clone().multiplyScalar(0.24), c.clone().multiplyScalar(0.24), black, black);
  };
  const car = (s, side, seed) => { // parked and snowed in
    const b = at(s), x = centerX(s) + side * (halfWidth(s) + EDGE + 1.5), y = baseY(s) + 0.42, c = [C(0x5a1a1e), C(0x1e3a5a), C(0x2c2e34), C(0x6a6c74)][Math.floor(hash(seed, 1) * 4)], pitch = -Math.atan(baseY(s) - baseY(s + 1));
    const put = (key, g, dx, dy, dz, col) => b[key].geo(g, M(x, y, -s, pitch).multiply(M(dx, dy, dz)), col);
    put('metal', new THREE.BoxGeometry(1.75, 0.62, 4.1), 0, 0.5, 0, c); put('metal', new THREE.BoxGeometry(1.5, 0.55, 2.1), 0, 1.06, 0.15, C(0x0c0e14));
    for (const dx of [-0.8, 0.8]) for (const dz of [-1.3, 1.3]) put('metal', new THREE.CylinderGeometry(0.33, 0.33, 0.22, 12).rotateZ(Math.PI / 2), dx, 0.28, dz, C(0x0a0a0c));
    put('ice', new THREE.SphereGeometry(1, 12, 6, 0, 6.2832, 0, 1.4).scale(0.86, 0.26, 1.15), 0, 1.28, 0.15, C(0xe8f0ff)); put('ice', new THREE.SphereGeometry(1, 10, 5, 0, 6.2832, 0, 1.4).scale(0.8, 0.16, 0.6), 0, 0.78, -1.45, C(0xe8f0ff));
  };
  const BILLS = ['ICE COLA', 'VOLT', 'KOZY', 'NOVA', 'ARCTIC FM', 'SNOWMART'];
  const billboard = (s, side, n) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const g = c.getContext('2d'), col = ['#3df2ff', '#ff3df0', '#c2ff3d', '#ffd23d'][n % 4];
    const bg = g.createLinearGradient(0, 0, 512, 256); bg.addColorStop(0, '#0a0626'); bg.addColorStop(1, ['#0c3a5a', '#4a0a4a', '#1e4a12', '#5a3a08'][n % 4]); g.fillStyle = bg; g.fillRect(0, 0, 512, 256);
    g.shadowColor = col; g.shadowBlur = 26; g.fillStyle = col; g.font = 'italic bold 84px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(BILLS[n % BILLS.length], 256, 118); g.fillRect(96, 186, 320, 6);
    g.shadowBlur = 0; g.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < 256; y += 4) g.fillRect(0, y, 512, 1.4);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.35, 1.35, 1.35) }));
    const x = centerX(s) + side * (halfWidth(s) + 3.8), y = baseY(s) + 7 + (n % 3) * 2.5, turn = -side * 0.55, b = at(s), f = M(x, y, -s, 0, turn);
    m.position.set(x, y, -s); m.rotation.y = turn; at(s).group.add(m);
    b.metal.geo(new THREE.BoxGeometry(9.4, 4.9, 0.4), f.clone().multiply(M(0, 0, -0.24)), C(0x2a2d36));
    for (const e of [-3, 3]) b.metal.geo(new THREE.CylinderGeometry(0.14, 0.18, y - baseY(s) + 1, 8), f.clone().multiply(M(e, -(y - baseY(s)) / 2 - 1, -0.4)), C(0x2a2d36));
  };

  for (let s = -60; s < LENGTH + 220; s += 6) for (const side of [-1, 1]) {
    const open = openAt(s, side) || openAt(s + 6, side), b = at(s);
    const x0 = centerX(s), hw = halfWidth(s), r = i => hash(s * 0.37, i * 3 + side);
    if (id !== 'city' && !open && !gapNear(s) && !tunnelNear(s, 4)) for (let i = 0; i < 2; i++) if (r(20 + i) > 0.52) { // fallen stone along the foot of the slope
      const q = 0.18 + Math.pow(r(24 + i), 3) * 0.95, o = EDGE + 0.55 + q * 0.7 + r(26 + i) * 0.5, ss = s + r(28 + i) * 5; if (openAt(ss, side) || gapNear(ss)) continue;
      rocky(ss, side * (halfWidth(ss) + o), baseY(ss) + 0.35 + q * 0.25, q, r(30 + i), id === 'glacier' && i ? 'ice' : 'stone', id === 'glacier' && i ? tint : id === 'glacier' ? C(0x4a4c58) : tint);
    }
    if (id === 'glacier' || id === 'apocalypse') {
      const each = id === 'glacier' ? 138 : 96;
      if (!open && !tunnelNear(s, 14) && Math.abs(s % each) < 1 && side === (Math.round(s / each) % 2 ? 1 : -1)) { // a frozen waterfall: a wall of organ pipes
        for (let i = 0; i < 26; i++) {
          const ss = s + i * 0.55, h = 7 + r(40 + i) * 6 * Math.sin(Math.PI * (i + 1) / 27) + 2, w = 0.28 + r(70 + i) * 0.42;
          at(ss).ice.geo(new THREE.CylinderGeometry(w, w * 0.45, h, 7, 3), M(centerX(ss) + side * (halfWidth(ss) + EDGE + 1.0 + r(90 + i) * 0.9), baseY(ss) + h / 2 - 0.2 + (r(50 + i) > 0.75 ? 2 : 0), -ss, r(60 + i) * 0.06 - 0.03, i, side * -0.03), new THREE.Color(...land.ice).multiplyScalar(1.3 + r(33 + i) * 0.7), 0);
        }
      } else if (!open && r(9) > 0.80) { const h = 2.4 + r(4) * 4.5; b.ice.geo(spire(Math.floor(r(6) * 6)), M(x0 + side * (hw + EDGE + 1.5), baseY(s) + 0.2, -s, r(5) * 0.4 - 0.2, r(6) * 6, -side * 0.35, h * 0.17, h, h * 0.17), new THREE.Color(...land.ice), 0); }
    } else if (id === 'forest') {
      const village = inSection(s, 'ABANDONED VILLAGE'), lake = inSection(s, 'FROZEN LAKE');
      for (let k = 0; k < 6; k++) {
        if ((village || open) && k < 2) continue;
        const ss = s + hash(s, k + side) * 6, out = open ? 14 + hash(s, k * 7 + side) * 50 : EDGE + 1.6 + (k < 4 ? k * 3.4 : 14 + (k - 4) * 13) + hash(s, k * 7 + side) * (k < 4 ? 3 : 14) + (lake ? 6 : 0), h = 5.5 + hash(s, k + 9) * 6.5 + k * 1.1 + (hash(s, k + 19) > 0.9 ? 6 : 0);
        trees.push({ s: ss, d: side * (halfWidth(ss) + out), y: baseY(ss) + (open ? -52 + out * 0.06 : groundAt(ss, side, out) - 0.25), h, a: hash(s, k * 3 + side) * 6.28, w: 0.9 + hash(s, k + 31) * 0.35, lean: (hash(s, k + 41) - 0.5) * 0.09 });
        if (!open && out < 9) blob(ss, side * (halfWidth(ss) + out), h * 0.24, 0.4, baseY(ss) + groundAt(ss, side, out) + 0.12);
      }
      if (village && s % 18 === 0 && !open) cabin(s, side);
      if (s % 90 === 0 && side < 0 && inSection(s, 'FALLEN GIANTS')) { // a giant lying right over the trail
        const w = hw + 9, m = M(x0, baseY(s) + 7.6, -s, 0, 0.25, Math.PI / 2 - 0.06);
        b.wood.geo(new THREE.CylinderGeometry(0.95, 1.5, w * 2, 16, 8), m, C(0x5a4232), 0, [5, 9]);
        for (let k = 0; k < 9; k++) b.wood.geo(new THREE.CylinderGeometry(0.03, 0.17, 2.6, 6), m.clone().multiply(M(Math.cos(k * 2.1) * 1.6, -w * 0.8 + k * w * 0.19, Math.sin(k * 2.1) * 1.6, Math.sin(k * 2.1) * 1.3, 0, -Math.cos(k * 2.1) * 1.3)), C(0x4a3628), 0, [1, 2]);
      }
    } else if (id === 'inferno') {
      if (!open && !gapNear(s) && !tunnelNear(s, 0)) { // lava running along the foot of the wall
        const run = (ss, dd, yy) => P(ss, side * (halfWidth(ss) + dd), baseY(ss) + yy), w = ss => 0.55 + 0.35 * noise(ss / 5, side), c = C(0xffffff).multiplyScalar(0.7 + r(3) * 0.6);
        const q = [run(s, EDGE - 0.05, 0.13), run(s, EDGE + w(s), 0.30), run(s + 6, EDGE + w(s + 6), 0.30), run(s + 6, EDGE - 0.05, 0.13)]; if (side < 0) b.lava.quad(q[1], q[0], q[3], q[2], c); else b.lava.quad(...q, c);
      }
      if (r(5) > 0.60 && !open) { // a fall of it from a crack
        const yy = 2.6 + r(2) * 3.5, z = s + 1 + r(7) * 3, ww = 0.35 + r(8) * 0.5, q = (ss, o, y) => P(ss, side * (halfWidth(ss) + EDGE + o), baseY(ss) + y), o = 0.75;
        for (let i = 0; i < 8; i++) { const e = t => { const y = yy * (1 - t) + 0.15, wob = noise(t * 5, s, side) * 0.5, half = ww * (0.16 + t * 0.34 + 0.12 * noise(t * 9, s)); return [z + wob - half, z + wob + half, o + 0.95 * (1 - t) - 0.15 + 0.2 * noise(t * 6, s, 8), y]; }, A = e(i / 8), B = e((i + 1) / 8), p = [q(A[0], A[2], A[3]), q(A[1], A[2], A[3]), q(B[1], B[2], B[3]), q(B[0], B[2], B[3])]; if (side < 0) p.reverse(); at(z).lava.quad(...p, C(0xffffff).multiplyScalar(0.95)); }
      }
      if (s % 42 === 0) { const h = 5 + r(9) * 8; b.rock.geo(spire(Math.floor(r(1) * 6)), M(x0 + side * (hw + 9 + r(6) * 8), baseY(s) + (open ? -36 : 5), -s, 0, r(2) * 6, (r(3) - 0.5) * 0.5, h * 0.24, h * (open ? 2.6 : 1), h * 0.24), tint2); }
    } else if (id === 'city') {
      const metro = tunnelNear(s, 0);
      if (open) { if (s % 18 === 0) tower(s, side, 5 + hash(s, side) * 9, 8 + hash(s, 3) * 7, 16 + r(1) * 8, s + side, -38 + hash(s, 4) * 13); }
      else if (!metro) {
        if (s % 12 === 0 && !openAt(s - 8, side) && !openAt(s + 8, side)) { const out = EDGE + 3.4 + r(1) * 1.4; tower(s, side, out, 9 + r(2) * 5, 13 + r(3) * r(4) * 40, s * 3 + side, -0.6); if (r(5) > 0.35) shop(s, side, out, s + side); }
        if (s % 36 === 0) lamp(s, side, hash(s, side) > 0.5 ? 0xffc890 : 0xbfe0ff);
        else if (r(11) > 0.72 && !gapNear(s) && s > 0) car(s, side, s + side);
      }
      if (s % 120 === 0 && side > 0 && s > 0 && !tunnelNear(s, 20)) billboard(s, (s / 120) % 2 ? 1 : -1, s / 120);
      if (s % 204 === 0 && side < 0 && !tunnelNear(s, 20)) { // an elevated railway, with a train crossing
        const w = hw + 14, y = baseY(s) + 10.4, grey = C(0x4a4c56), dark = C(0x2a2c34);
        b.metal.geo(new THREE.BoxGeometry(w * 2, 0.7, 3.6), M(x0, y, -s), grey); for (const e of [-1.7, 1.7]) b.metal.geo(new THREE.BoxGeometry(w * 2, 0.9, 0.16), M(x0, y + 0.7, -s + e), grey);
        for (const e of [-1, 1]) { b.metal.geo(new THREE.CylinderGeometry(0.6, 0.7, 14, 12), M(x0 + e * (hw + 4), y - 7, -s), grey); b.metal.geo(new THREE.BoxGeometry(2.2, 0.9, 3.4), M(x0 + e * (hw + 4), y - 0.7, -s), grey); b.glow.geo(new THREE.BoxGeometry(w * 2, 0.07, 0.05), M(x0, y - 0.2, -s + e * 1.84), C(0xff3df0).multiplyScalar(2)); }
        for (let k = -1; k <= 1; k++) { b.metal.geo(new THREE.BoxGeometry(8.6, 2.5, 2.5), M(x0 + k * 9, y + 2, -s), C(0x9aa2b0)); for (let j = -3; j <= 3; j++) b.glow.geo(new THREE.BoxGeometry(0.85, 0.85, 2.56), M(x0 + k * 9 + j * 1.15, y + 2.25, -s), C(0xffe2b0).multiplyScalar(0.95)); b.metal.geo(new THREE.BoxGeometry(8.4, 0.3, 2.1), M(x0 + k * 9, y + 0.6, -s), dark); }
      }
    }
  }
  function cabin(s, side) { // nobody lives here any more
    const b = at(s), o = EDGE + 3.2, x = centerX(s) + side * (halfWidth(s) + o), y = baseY(s) + 0.6, h = 2.4 + hash(s, side) * 0.9, W = 4.2, D = 5.4, tilt = hash(s, 2) * 0.07 - 0.035, m = M(x, y, -s, 0, (hash(s, 5) - 0.5) * 0.3, tilt), log = C(0x5a4030), put = (key, g, mm, c, uv) => b[key].geo(g, m.clone().multiply(mm), c, 0.12, uv);
    for (let k = 0; k < Math.floor(h / 0.32); k++) { const yy = 0.16 + k * 0.32; for (const e of [-1, 1]) { put('wood', new THREE.CylinderGeometry(0.17, 0.17, D + 0.5, 7), M(e * W / 2, yy, 0, Math.PI / 2), log, [1, 4]); put('wood', new THREE.CylinderGeometry(0.17, 0.17, W + 0.5, 7), M(0, yy + 0.16, e * D / 2, 0, 0, Math.PI / 2), log, [1, 3]); } }
    put('wood', new THREE.BoxGeometry(W - 0.2, h, D - 0.2), M(0, h / 2, 0), C(0x1c1410));
    const slope = 0.78, L = 3.35; // a deep fall of snow on the roof
    for (const e of [-1, 1]) { put('wood', new THREE.BoxGeometry(L, 0.12, D + 1.3), M(e * L * 0.5 * Math.cos(slope) * 0.96, h + 1.18, 0, 0, 0, -e * slope), log, [1, 1]); put('ice', new THREE.SphereGeometry(1, 14, 8).scale(L * 0.54, 0.26, D * 0.62), M(e * L * 0.5 * Math.cos(slope) * 0.96, h + 1.36, 0, 0, 0, -e * slope), C(0xe4ecf6)); }
    for (const e of [-1, 1]) b.wood.tri(...(e > 0 ? [V(-W / 2, h, D / 2), V(W / 2, h, D / 2), V(0, h + 2.2, D / 2)] : [V(W / 2, h, -D / 2), V(-W / 2, h, -D / 2), V(0, h + 2.2, -D / 2)]).map(p => p.applyMatrix4(m)), log, log, log, [0, 0], [2, 0], [1, 1]);
    put('rock', new THREE.BoxGeometry(0.7, 2, 0.7), M(W * 0.25, h + 1.9, D * 0.2), tint);
    const lit = hash(s, side * 3) > 0.4, wx = -side * (W / 2 + 0.2);
    put('glow', new THREE.BoxGeometry(0.04, 0.8, 0.9), M(wx, h * 0.55, 0.9), lit ? C(0xffa040).multiplyScalar(1.7) : C(0x0a0d12)); for (const q of [[0.05, 0.86, 0.06, 0], [0.05, 0.06, 0.96, 0]]) put('wood', new THREE.BoxGeometry(q[0] + 0.05, q[1], q[2]), M(wx, h * 0.55, 0.9), C(0x2c2018));
    if (lit) { const c = C(0x5a3010).multiplyScalar(0.6), at0 = side * (halfWidth(s) + o - W / 2 - 0.3), a = side * (halfWidth(s) - 2.4); b.add.quad(P(s - 1.6, at0, baseY(s) + 0.75), P(s - 0.4, at0, baseY(s) + 0.75), P(s + 0.8, a, baseY(s) + 0.05), P(s - 2.8, a, baseY(s) + 0.05), c, c, black, black); }
    blob(s, side * (halfWidth(s) + o), 4.4, 0.45, y + 0.12);
  }

  // ---- tunnels: a vault of rock, ice or concrete, with lamps -------------------
  const VAULT = { glacier: ['ice', 0x3df2ff, 0.62], inferno: ['rock', 0xff6a14, 0.85], city: ['metal', 0xffe0c0, 0.05] }[id];
  if (VAULT) for (const t of TUNNELS) {
    const [key, lightHex, rough] = VAULT, light = C(lightHex), COLS = 21, R = 2.5, n = Math.ceil((t.s1 - t.s0) / R) + 1;
    const vault = (r, c) => {
      const s = Math.min(t.s1, t.s0 + r * R), a = Math.PI * c / (COLS - 1), w = halfWidth(s) + EDGE + 0.45, y = baseY(s);
      let x = -Math.cos(a), h = Math.sin(a); const sq = key === 'metal' ? 0.55 : 0.8; x = Math.sign(x) * Math.pow(Math.abs(x), sq); h = Math.pow(h, key === 'metal' ? 0.72 : 0.85);
      const bump = (0.5 + 0.5 * fbm(s / 5, a * 3, 4, 3)) * rough * 2.2 + Math.abs(noise(s / 13, a * 2, 9)) * rough * 2, k = 1 + bump * 0.16;
      const p = P(s, x * w * (1 + bump * 0.11), y - 0.35 + h * 7.9 * k), base = (key === 'ice' ? new THREE.Color(...land.ice) : key === 'rock' ? tint.clone() : C(0x6a6e78)), lampAt = Math.exp(-Math.pow((h - 0.62) * 3.2, 2)) * (key === 'metal' ? 0.34 : 0.26) * (0.6 + 0.4 * Math.cos((s - t.s0) / 12 * 6.2832)) + (key === 'rock' ? Math.exp(-h * 5) * 0.4 : 0.02);
      return Object.assign(p, { c: base.multiplyScalar(0.62 + 0.4 * noise(s / 6, a * 2)), g: [light.r * lampAt, light.g * lampAt, light.b * lampAt] });
    };
    for (const m of sheet(n, COLS, vault, true, materials[key === 'ice' ? 'ice' : key], 40)) { m.receiveShadow = false; m.matrixAutoUpdate = false; root.add(m); }
    for (let s = t.s0 + 3; s < t.s1; s += 12) for (const e of [-1, 1]) { // a cage lamp every few metres
      const b = at(s), x = centerX(s) + e * (halfWidth(s) + EDGE - 0.1), y = baseY(s) + 4.6;
      b.metal.geo(new THREE.BoxGeometry(0.3, 0.3, 1.5), M(x + e * 0.12, y, -s), C(0x2a2d34)); b.glow.geo(new THREE.BoxGeometry(0.1, 0.14, 1.3), M(x - e * 0.08, y, -s), light.clone().multiplyScalar(3.4));
    }
    if (key === 'metal') for (let s = t.s0; s < t.s1; s += 6) for (let i = 0; i < COLS - 1; i++) { const p = vault((s - t.s0) / R, i), q = vault((s - t.s0) / R, i + 1), up = v => V(v.x + (centerX(s) - v.x) * 0.03, v.y - 0.16, v.z); at(s).metal.quad(up(p), up(q), V(up(q).x, up(q).y, q.z - 0.5), V(up(p).x, up(p).y, p.z - 0.5), C(0x50545e)); }
    if (key === 'ice') for (let s = t.s0 + 2; s < t.s1; s += 3) { const c = 4 + Math.floor(hash(s, 1) * 13), p = vault((s - t.s0) / R, c), h = 0.7 + hash(s, 2) * 1.5; at(s).ice.geo(spire(Math.floor(hash(s, 3) * 6)), M(p.x, p.y + 0.1, p.z, Math.PI, s, 0, 0.16 + h * 0.06, h, 0.16 + h * 0.06), new THREE.Color(...land.ice).multiplyScalar(1.5)); }
    for (const [s, dir] of [[t.s0, 1], [t.s1, -1]]) { // the mouth, set in a cliff
      const r = dir > 0 ? 0 : n - 1, ringAt = (k, c) => { const p = vault(r, c); if (!k) return p; const x = p.x - centerX(s), y = p.y - baseY(s), g = 1 + k * 0.30; return V(centerX(s) + x * g + noise(c, k, s) * k * 0.4 * rough, baseY(s) + y * g + k * 1.1 + noise(c * 0.8, k + 5, s) * k * 0.9 * rough, p.z + dir * (k * 0.35 - Math.abs(noise(c * 0.7, k, 3)) * k * 0.9 * rough) * (k ? 1 : 0)); };
      const col = key === 'metal' ? C(0x565a64) : key === 'ice' ? new THREE.Color(...land.tint) : tint;
      for (let k = 0; k < 7; k++) for (let c = 0; c < COLS - 1; c++) { const q = [ringAt(k, c), ringAt(k, c + 1), ringAt(k + 1, c + 1), ringAt(k + 1, c)]; if (dir > 0) q.reverse(); at(s)[key].quad(...q, col); }
      for (let c = 1; c < COLS - 2; c++) { const p = ringAt(0, c), q = ringAt(0, c + 1), z = dir * 0.15; at(s).glow.quad(V(p.x, p.y + 0.02, p.z + z), V(q.x, q.y + 0.02, q.z + z), V(q.x, q.y + 0.13, q.z + z), V(p.x, p.y + 0.13, p.z + z), light.clone().multiplyScalar(1.8)); }
    }
  }

  // ---- what lies under the run ------------------------------------------------
  if (id === 'inferno' || id === 'city') for (let s = -60; s < LENGTH + 200; s += 8) {
    if (!OPEN.some(o => s > o.s0 - 40 && s < o.s1 + 40)) continue;
    const y = ss => baseY(ss) - 41, b = at(s), hot = C(0xffffff).multiplyScalar(0.85);
    if (id === 'inferno') b.lava.quad(P(s, -160, y(s)), P(s, 160, y(s)), P(s + 8, 160, y(s + 8)), P(s + 8, -160, y(s + 8)), hot);
    else for (let i = -5; i <= 5; i++) { // traffic far below
      const d = i * 14 + 7; for (let k = 0; k < 2; k++) if (hash(s + k, i) > 0.35) { const c = (k ? C(0xfff0d0) : C(0xff3020)).multiplyScalar(1.1 + hash(s, i)), ss = s + hash(s, i + k) * 7, w = d + (k ? 1.6 : -1.6); b.glow.geo(new THREE.BoxGeometry(1.3, 0.2, 0.3), M(centerX(ss) + w, y(ss) + 0.5, -ss), c); }
      if (hash(s, i + 40) > 0.6) b.glow.geo(new THREE.BoxGeometry(0.5, 0.2, 0.5), M(centerX(s) + d + 5, y(s) + 5, -s), C(0xffb060).multiplyScalar(2));
    }
  }

  // ---- the trees, drawn many at once --------------------------------------------
  const groves = [];
  let parts = null;
  if (trees.length) {
    parts = pine(renderer); for (const g of [parts.near, parts.trunk, parts.far]) g.shared = true;
    const G = 32, by = new Map();
    for (const t of trees) { const k = Math.floor(t.s / G); if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
    const o = new THREE.Object3D();
    for (const [k, list] of by) {
      const make = (geo, mat, cast) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((t, i) => { o.position.set(centerX(t.s) + t.d, t.y, -t.s); o.rotation.set(t.lean, t.a, t.lean); o.scale.set(t.h * t.w, t.h, t.h * t.w); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.computeBoundingSphere(); m.castShadow = cast; m.matrixAutoUpdate = false; m.visible = false; root.add(m); return m; };
      groves.push({ s: (k + 0.5) * G, near: [make(parts.near, parts.needles, shadows), make(parts.trunk, parts.bark, false)], far: make(parts.far, parts.flat, false) });
    }
  }

  const sky = createSky(id, land, theme.aurora); root.add(sky);
  let env = null, gone = false;
  const ready = Promise.all([sky.ready, surfaces]).then(() => { if (gone) return; if (parts) parts.photo(); env = reflectSky(renderer, sky); });

  return {
    ready, get environment() { return env ? env.texture : null; },
    update(t) { clock.value = t; },
    look(viewerS, lo, hi, back) {
      for (const g of groves) {
        const on = g.s + 16 > lo && g.s - 16 < hi, close = on && (back ? g.s > viewerS - 26 : g.s < viewerS + (shadows ? 62 : 44));
        g.near[0].visible = g.near[1].visible = close; g.far.visible = on && !close;
      }
    },
    follow(camera) { sky.position.copy(camera.position); },
    dispose() { gone = true; env?.dispose(); sky.material.uniforms.map.value.dispose(); },
  };
}
