// What surrounds the run: sky, distant backdrop, the sides of the course, tunnels and
// landmarks. Each track gets a world of its own.
import * as THREE from 'three';
import { LENGTH, TRACK, GAPS, TUNNELS, OPEN, SECTIONS, centerX, baseY, halfWidth } from './course.js';
import { C, hash, V, M, Builder } from './kit.js';

export function createScenery(kit) {
  const { root, theme, at, neonAt, openAt, materials } = kit;
  const id = TRACK.id;
  const EDGE = 1.6;
  const black = C(0x000000);
  const inSection = (s, name) => {
    let i = 0;
    while (i + 1 < SECTIONS.length && s >= SECTIONS[i + 1][0]) i++;
    return SECTIONS[i][1] === name;
  };
  const gapNear = s => GAPS.some(g => s > g.s0 - 3 && s < g.s1 + 3);
  const P = kit.P;

  // a wall strip between two cross-section profiles [[distance beyond the edge, height]]
  const strip = (b, side, s0, s1, p0, p1, cols) => {
    const A = p0.map(([d, y]) => P(s0, side * (halfWidth(s0) + d), baseY(s0) + y));
    const B = p1.map(([d, y]) => P(s1, side * (halfWidth(s1) + d), baseY(s1) + y));
    for (let i = 0; i < A.length - 1; i++) {
      const c1 = cols[i].clone().multiplyScalar(0.75 + hash(s0, i + side) * 0.55);
      const c2 = cols[i].clone().multiplyScalar(0.75 + hash(s0 + 1, i - side) * 0.55);
      if (side > 0) { b.tri(A[i], A[i + 1], B[i], c1); b.tri(B[i], A[i + 1], B[i + 1], c2); }
      else { b.tri(A[i], B[i], A[i + 1], c1); b.tri(B[i], B[i + 1], A[i + 1], c2); }
    }
  };
  // the sheer edge of an open side
  const cliff = (s, side) => {
    const b = at(s + 3).lit;
    const col = [C(theme.wallTint[0]), C(theme.wallTint[2]), C(theme.depth[1])];
    strip(b, side, s, s + 6, [[EDGE, -0.05], [EDGE - 0.6, -9], [EDGE + 2, -42]], [[EDGE, -0.05], [EDGE - 0.6, -9], [EDGE + 2, -42]], col);
  };
  const pine = (b, x, y, z, h, seed) => {
    b.geo(new THREE.CylinderGeometry(h * 0.035, h * 0.06, h * 0.3, 5), M(x, y + h * 0.14, z), C(0x2c1f18));
    for (let i = 0; i < 3; i++) {
      const r = h * (0.27 - i * 0.065);
      b.geo(new THREE.ConeGeometry(r, h * 0.36, 6), M(x, y + h * (0.34 + i * 0.22), z, 0, seed * 6, 0), C(0x12382f).lerp(C(0x1f5a5a), hash(seed, 3)), 0.35);
      if (i === 2 || hash(seed, i) > 0.6) b.geo(new THREE.ConeGeometry(r * 0.62, h * 0.17, 6), M(x, y + h * (0.44 + i * 0.22), z, 0, seed * 6, 0), C(0xaac8d8), 0.2);
    }
  };
  const tower = (s, side, out, w, h, seed, base) => {
    const x = centerX(s) + side * (halfWidth(s) + out + w / 2), y = baseY(s) + base;
    const b = at(s);
    b.prop.geo(new THREE.BoxGeometry(w, h, w * 0.85), M(x, y + h / 2, -s), C(0x151c40).lerp(C(0x332258), hash(seed, 2)), 0.25);
    b.prop.geo(new THREE.BoxGeometry(w * 1.04, 0.5, w * 0.89), M(x, y + h + 0.25, -s), C(0xc8d4f0));
    const lit = [C(0x35e8ff), C(0xff4ae8), C(0xffd890), C(0x8a6cff)][Math.floor(hash(seed, 5) * 4)];
    const face = x - side * (w / 2 + 0.05);
    for (let yy = 1.5; yy < h - 1; yy += 2.2) for (let zz = -w * 0.3; zz <= w * 0.31; zz += w * 0.2) {
      if (hash(seed + yy, zz) < 0.55) continue;
      b.glow.geo(new THREE.PlaneGeometry(w * 0.11, 0.8), M(face, y + yy, -s + zz, 0, -side * Math.PI / 2), lit.clone().multiplyScalar(0.5 + hash(seed, yy) * 0.9));
    }
  };
  const BILLS = ['ICE COLA', 'VOLT', 'KOZY', 'NOVA', 'ARCTIC FM', 'SNOWMART'];
  const billboard = (s, side, n) => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    const col = ['#3df2ff', '#ff3df0', '#c2ff3d', '#ffd23d'][n % 4];
    g.fillStyle = '#0a0626'; g.fillRect(0, 0, 256, 128);
    g.strokeStyle = col; g.lineWidth = 10; g.strokeRect(8, 8, 240, 112);
    g.fillStyle = col; g.font = 'italic bold 44px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(BILLS[n % BILLS.length], 128, 66);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.5), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.6, 1.6, 1.6) }));
    m.position.set(centerX(s) + side * (halfWidth(s) + 3.5), baseY(s) + 7 + (n % 3) * 2.5, -s);
    m.rotation.y = -side * 0.55;
    root.add(m);
  };

  // ---- the sides -----------------------------------------------------------
  for (let s = -60; s < LENGTH + 220; s += 6) {
    for (const side of [-1, 1]) {
      const open = openAt(s, side), j = i => hash(Math.round(s) * 0.37, i * 3 + side);
      const jn = i => hash(Math.round(s + 6) * 0.37, i * 3 + side);
      const nc = neonAt(s, side < 0 ? 0 : 1);
      const b = at(s + 3);
      const sunk = gapNear(s) ? -30 : -0.2;
      if (id === 'glacier') {
        const prof = (jj, gapY) => [[EDGE, gapY], [EDGE + 0.2 + jj(1) * 0.5, 1.6 + jj(2)], [EDGE + 1.2 + jj(3) * 2.4, 5 + jj(4) * 3], [EDGE + 0.8 + jj(5) * 3, 9 + jj(6) * 5], [EDGE + 6 + jj(7) * 5, 13 + jj(8) * 7]];
        const [c0, c1, c2, c3] = theme.wallTint.map(C);
        strip(b.lit, side, s, s + 6, prof(j, sunk), prof(jn, gapNear(s + 6) ? -30 : -0.2), [c0.lerp(nc, 0.55), c1.lerp(nc, 0.28), c2.lerp(nc, 0.1), c3]);
        if (hash(s, side * 9) > 0.72) { // embedded ice shards
          const h = 2 + hash(s, 4) * 5;
          b.lit.geo(new THREE.ConeGeometry(0.9, h, 4), M(centerX(s) + side * (halfWidth(s) + EDGE + 1.4), baseY(s) + h * 0.3, -s, hash(s, 5) * 0.4 - 0.2, hash(s, 6) * 3, -side * 0.45), C(0x3a74bd).lerp(nc, 0.4), 0.35);
        }
        if (s % 138 === 0 && side === (s % 276 ? 1 : -1)) { // frozen waterfall
          const w = halfWidth(s) + EDGE + 0.6, top = baseY(s) + 12;
          for (let i = 0; i < 9; i++) {
            const h = 8 + hash(s, i) * 5, ss = s + i * 0.8, xx = side * (w + 0.5 + hash(i, s) * 0.8);
            b.prop.geo(new THREE.ConeGeometry(0.55, h, 5), M(centerX(ss) + xx, top - h / 2, -ss, Math.PI, hash(i) * 3, 0), C(0xbfe8ff), 0.3);
            b.add.quad(P(ss, xx - side * 0.6, top), P(ss + 0.7, xx - side * 0.6, top), P(ss + 0.7, xx - side * 0.6, top - h), P(ss, xx - side * 0.6, top - h), C(0x2a6a9a), C(0x2a6a9a), black, black);
          }
        }
      } else if (open) {
        cliff(s, side);
        if (id === 'city') { // other rooftops far below
          if (s % 18 === 0) tower(s, side, 5 + hash(s, side) * 9, 6 + hash(s, 3) * 5, 14, s + side, -34 + hash(s, 4) * 14);
        } else if (s % 24 === 0) {
          const h = 14 + hash(s, side) * 20;
          b.prop.geo(new THREE.ConeGeometry(6 + hash(s, 2) * 6, h, 5), M(centerX(s) + side * (halfWidth(s) + 16 + hash(s, 7) * 20), baseY(s) - 30 + h / 2 - 8, -s, 0, hash(s, 8) * 3), C(theme.wallTint[id === 'inferno' ? 1 : 2]), 0.6);
        }
      } else if (id === 'forest') {
        const bank = jj => [[EDGE, -0.2], [EDGE + 1.5, 0.7 + jj(1) * 0.7], [EDGE + 6, 1 + jj(2)], [EDGE + 34, 2 + jj(3) * 3]];
        const col = [C(0x7fa8b0), C(0x4a7078), C(0x1c3a40)];
        strip(b.lit, side, s, s + 6, bank(j), bank(jn), col);
        const village = inSection(s, 'ABANDONED VILLAGE');
        const lake = inSection(s, 'FROZEN LAKE');
        for (let k = 0; k < (lake ? 2 : 4); k++) {
          if (village && k < 2) continue;
          const ss = s + hash(s, k + side) * 6, out = EDGE + 1.2 + k * 3.6 + hash(s, k * 7 + side) * 3 + (lake ? 6 : 0);
          pine(b.prop, centerX(ss) + side * (halfWidth(ss) + out), baseY(ss) + 0.5 + Math.min(2, out * 0.08), -ss, 5 + hash(s, k + 9) * 6 + k * 1.2, hash(s, k * 3 + side));
        }
        if (village && s % 18 === 0) { // cabins nobody lives in any more
          const x = centerX(s) + side * (halfWidth(s) + EDGE + 3), y = baseY(s) + 0.6, h = 2.6 + hash(s, side) * 1.6;
          b.prop.geo(new THREE.BoxGeometry(4.2, h, 5), M(x, y + h / 2, -s), C(0x3a281e), 0.45);
          b.prop.geo(new THREE.CylinderGeometry(0.05, 3.6, 2, 4), M(x, y + h + 0.9, -s, 0, Math.PI / 4, hash(s, 2) * 0.18 - 0.09, 1, 1, 1.15), C(0xb8ccd8), 0.3);
          if (hash(s, side * 3) > 0.45) b.glow.geo(new THREE.PlaneGeometry(0.8, 0.9), M(x - side * 2.12, y + 1.3, -s, 0, -side * Math.PI / 2), C(0xffb040).multiplyScalar(1.5));
        }
        if (s % 90 === 0 && side < 0 && inSection(s, 'FALLEN GIANTS')) { // a giant lying right over the trail
          const w = halfWidth(s) + 9;
          b.prop.geo(new THREE.CylinderGeometry(1.1, 1.6, w * 2, 7), M(centerX(s), baseY(s) + 7.5, -s, 0, 0.25, Math.PI / 2 - 0.06), C(0x4a3426), 0.4);
          for (let k = 0; k < 6; k++) b.prop.geo(new THREE.ConeGeometry(0.3, 2.2, 4), M(centerX(s) - w + k * w * 0.4, baseY(s) + 6.4, -s - 0.5, 0, 0, Math.PI + (hash(s, k) - 0.5)), C(0x35261c));
        }
      } else if (id === 'inferno') {
        const prof = (jj, gapY) => [[EDGE, gapY], [EDGE + 0.3 + jj(1), 1.2 + jj(2) * 1.6], [EDGE + 1.5 + jj(3) * 3, 3.5 + jj(4) * 5], [EDGE + 7 + jj(5) * 8, 5 + jj(6) * 9]];
        const col = theme.wallTint.slice(0, 3).map(C);
        strip(b.lit, side, s, s + 6, prof(j, sunk), prof(jn, gapNear(s + 6) ? -30 : -0.2), col);
        // glowing seams and lava running along the foot of the wall
        const run = (ss, dd, yy) => P(ss, side * (halfWidth(ss) + dd), baseY(ss) + yy);
        b.glow.quad(run(s, EDGE - 0.5, 0.05), run(s + 6, EDGE - 0.5, 0.05), run(s + 6, EDGE + 0.25, 0.3), run(s, EDGE + 0.25, 0.3), C(0xff5206).multiplyScalar(1.1 + hash(s, side) * 1.2));
        if (hash(s, side * 5) > 0.55) {
          const yy = 2 + hash(s, 2) * 3;
          b.glow.quad(run(s + 1, EDGE + 1 + j(3) * 2, yy), run(s + 2.2, EDGE + 1 + j(3) * 2, yy), run(s + 4, EDGE + 0.2, 0.3), run(s + 3.2, EDGE + 0.2, 0.3), C(0xff7a14).multiplyScalar(1.8));
        }
        if (s % 42 === 0) b.prop.geo(new THREE.ConeGeometry(1.6, 6 + hash(s, 9) * 8, 5), M(centerX(s) + side * (halfWidth(s) + 9 + hash(s, side) * 8), baseY(s) + 6, -s, 0, hash(s) * 3, (hash(s, 3) - 0.5) * 0.4), C(0x1c1218), 0.5);
      } else if (id === 'city') {
        const kerb = [[EDGE, sunk], [EDGE + 0.1, 0.5], [EDGE + 4, 0.6]];
        strip(b.lit, side, s, s + 6, kerb, kerb, [C(0x2a3266), C(0x8c9ac8)]);
        if (s % 12 === 0) tower(s, side, 3 + hash(s, side) * 5, 6 + hash(s, 3) * 4, 12 + hash(s, side * 7) * 30, s * 3 + side, -1);
        if (s % 36 === 0 && hash(s, side) > 0.35) { // street lamp
          const x = centerX(s) + side * (halfWidth(s) + EDGE + 0.7), y = baseY(s);
          b.prop.geo(new THREE.CylinderGeometry(0.1, 0.14, 4.4, 5), M(x, y + 2.2, -s), C(0x39406c));
          b.glow.geo(new THREE.BoxGeometry(1, 0.14, 0.3), M(x - side * 0.45, y + 4.4, -s), C(0xa8e8ff).multiplyScalar(2));
        }
        if (s % 120 === 0 && side > 0 && s > 0 && !TUNNELS.some(t => s > t.s0 - 20 && s < t.s1 + 20)) billboard(s, (s / 120) % 2 ? 1 : -1, s / 120);
        if (s % 204 === 0 && side < 0 && !TUNNELS.some(t => s > t.s0 - 20 && s < t.s1 + 20)) { // elevated railway crossing overhead
          const w = halfWidth(s) + 10, y = baseY(s) + 10;
          b.prop.geo(new THREE.BoxGeometry(w * 2, 0.8, 3.2), M(centerX(s), y, -s), C(0x222a58));
          for (const e of [-1, 1]) {
            b.prop.geo(new THREE.BoxGeometry(1, 12, 1), M(centerX(s) + e * (halfWidth(s) + 4), y - 6, -s), C(0x303a70));
            b.glow.geo(new THREE.BoxGeometry(w * 2, 0.14, 0.1), M(centerX(s), y + 0.45, -s + e * 1.6), C(0xff3df0).multiplyScalar(2));
          }
          for (let k = -2; k <= 2; k++) b.glow.geo(new THREE.BoxGeometry(1.8, 0.9, 0.1), M(centerX(s) + k * 2.3, y + 1.1, -s), C(0x3df2ff).multiplyScalar(1.2));
        }
      } else { // apocalypse: black rock and hanging ice against the sky
        const prof = (jj, gapY) => [[EDGE, gapY], [EDGE + 0.1 + jj(1), 1.5 + jj(2) * 1.5], [EDGE + 0.5 + jj(3) * 4, 5 + jj(4) * 5], [EDGE + 7 + jj(5) * 8, 8 + jj(6) * 12]];
        const [c0, c1, c2] = theme.wallTint.map(C);
        strip(b.lit, side, s, s + 6, prof(j, sunk), prof(jn, gapNear(s + 6) ? -30 : -0.2), [c1, j(9) > 0.55 ? c0 : c2, c2]);
        if (s % 96 === 0) for (let i = 0; i < 7; i++) { // frozen waterfall
          const ss = s + i, h = 9 + hash(s, i) * 9;
          b.prop.geo(new THREE.ConeGeometry(0.7, h, 5), M(centerX(ss) + side * (halfWidth(ss) + EDGE + 1.2 + hash(i, s)), baseY(ss) + 9 - h / 2, -ss, Math.PI, i, 0), C(0xd8ecff), 0.25);
        }
        if (hash(s, side * 9) > 0.8) b.lit.geo(new THREE.ConeGeometry(1.4, 5 + hash(s, 4) * 6, 4), M(centerX(s) + side * (halfWidth(s) + EDGE + 2), baseY(s) + 2, -s, 0, hash(s, 6) * 3, -side * 0.6), c0, 0.4);
      }
    }
  }

  // ---- tunnels: ribs, a roof and lights overhead ----------------------------
  const roof = { glacier: [0x1a2c66, 0x3df2ff, 'crystal'], inferno: [0x180c10, 0xff6a14, 'lava'], city: [0x141a3c, 0xff3df0, 'metro'] }[id];
  if (roof) for (const t of TUNNELS) {
    const [dark, lightHex, kind] = roof, light = C(lightHex).multiplyScalar(1.8);
    const cross = ss => {
      const w = halfWidth(ss) + EDGE, y = baseY(ss);
      return [[-w - 0.3, 0], [-w, 4.6], [-w * 0.5, 6.8], [0, 7.4], [w * 0.5, 6.8], [w, 4.6], [w + 0.3, 0]].map(([d, yy]) => P(ss, d, y + yy));
    };
    for (let s = t.s0; s < t.s1; s += 6) {
      const e = Math.min(t.s1, s + 6), A = cross(s), B = cross(e), b = at(s + 3);
      for (let i = 0; i < A.length - 1; i++) {
        // leave the occasional slot open to the sky
        if (kind !== 'metro' && (i === 2 || i === 3) && Math.floor(s / 6) % 7 === 3) continue;
        b.prop.quad(A[i], B[i], B[i + 1], A[i + 1], C(dark).multiplyScalar(0.7 + hash(s, i) * 0.8));
      }
      for (const i of [1, 5]) b.glow.geo(new THREE.BoxGeometry(0.18, 0.18, (e - s) * 0.9), M((A[i].x + B[i].x) / 2, (A[i].y + B[i].y) / 2 - 0.1, (A[i].z + B[i].z) / 2), light);
      if (Math.floor(s / 6) % 3 === 0) {
        if (kind === 'crystal') for (let k = 1; k < 6; k += 2) b.glow.geo(new THREE.ConeGeometry(0.3, 1 + hash(s, k), 5), M(A[k].x, A[k].y - 0.7, A[k].z, Math.PI), C(0x35a8e0).multiplyScalar(1.3), 0.6);
        else for (let i = 0; i < A.length - 1; i++) b.glow.quad(A[i], V(A[i].x, A[i].y, A[i].z - 0.3), V(A[i + 1].x, A[i + 1].y, A[i + 1].z - 0.3), A[i + 1], light.clone().multiplyScalar(0.55));
      }
    }
    for (const s of [t.s0, t.s1]) { // the mouth
      const A = cross(s), b = at(s);
      for (let i = 0; i < A.length - 1; i++) {
        const up = p => V(p.x * 1 + (p.x - centerX(s)) * 0.35, p.y + 3, p.z);
        b.prop.quad(A[i], A[i + 1], up(A[i + 1]), up(A[i]), C(dark).multiplyScalar(1.4));
        b.glow.quad(A[i], A[i + 1], V(A[i + 1].x, A[i + 1].y + 0.25, A[i + 1].z), V(A[i].x, A[i].y + 0.25, A[i].z), light);
      }
    }
  }

  // ---- light shafts ----------------------------------------------------------
  if (id === 'forest' || id === 'glacier' || id === 'apocalypse') {
    const tint = C({ forest: 0x10261f, glacier: 0x0c1c34, apocalypse: 0x1c2638 }[id]);
    for (let s = 60; s < LENGTH; s += id === 'forest' ? 44 : 110) {
      if (TUNNELS.some(t => s > t.s0 - 8 && s < t.s1 + 8)) continue;
      const d = (hash(s, 41) - 0.5) * halfWidth(s) * 1.6, w = 1 + hash(s, 42) * 1.8, y = baseY(s);
      const lean = id === 'glacier' ? 3 : -5;
      at(s).add.quad(V(centerX(s) + d - w, y, -s), V(centerX(s) + d + w, y, -s), V(centerX(s) + d + lean + w * 0.4, y + 22, -s), V(centerX(s) + d + lean - w * 0.4, y + 22, -s), tint, tint, black, black);
    }
  }

  // ---- what lies under the run ------------------------------------------------
  let floorPlane = null;
  if (id === 'inferno' || id === 'city' || id === 'apocalypse') {
    const b = new Builder();
    for (let s = -60; s < LENGTH + 200; s += 8) {
      if (!OPEN.some(o => s > o.s0 - 40 && s < o.s1 + 40)) continue;
      const y = ss => baseY(ss) - 34;
      for (let i = -6; i < 6; i++) {
        const d0 = i * 9, d1 = d0 + 9;
        const col = id === 'inferno' ? C(0xff4a04).multiplyScalar(0.35 + hash(Math.floor(s / 8), i) * 1.3)
          : id === 'city' ? (hash(Math.floor(s / 8), i) > 0.86 ? C(0xffb040) : C(0x0a0c22))
            : C(0x2a3c66).multiplyScalar(0.7 + hash(Math.floor(s / 8), i) * 0.6);
        b.quad(P(s, d0, y(s)), P(s, d1, y(s)), P(s + 8, d1, y(s + 8)), P(s + 8, d0, y(s + 8)), col);
      }
    }
    floorPlane = b.build(materials.glow, false);
    if (floorPlane) root.add(floorPlane);
  }

  const sky = createSky(theme.sky); root.add(sky);
  const backdrop = createBackdrop(id, theme); root.add(backdrop);

  return {
    update(t) { sky.material.uniforms.time.value = t; },
    follow(camera) {
      sky.position.copy(camera.position);
      backdrop.position.set(camera.position.x, camera.position.y - 30, camera.position.z);
    },
  };
}

function createSky(p) {
  const v = a => new THREE.Vector3(...a);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { time: { value: 0 }, low: { value: v(p.low) }, high: { value: v(p.high) }, a1: { value: v(p.a1) }, a2: { value: v(p.a2) }, aurora: { value: p.aurora }, stars: { value: p.stars }, moon: { value: p.moon } },
    vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `
      uniform float time, aurora, stars, moon; uniform vec3 low, high, a1, a2; varying vec3 v;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      void main(){
        vec3 n = normalize(v);
        float up = clamp(n.y, -0.2, 1.0);
        vec3 col = mix(low, high, smoothstep(0.0,0.6,up));
        float a = atan(n.x, -n.z);
        for (int i = 0; i < 2; i++) {
          float fi = float(i);
          float band = 0.24 + fi*0.17 + 0.07*sin(a*3.0 + time*0.11 + fi*2.0) + 0.04*sin(a*7.0 - time*0.17);
          float k = exp(-pow((n.y-band)*11.0, 2.0)) * (0.5 + 0.5*sin(a*23.0 + sin(a*5.0+time*0.2)*3.0));
          k *= smoothstep(-0.01, 0.1, n.y - band + 0.08);
          col += mix(a1, a2, fi) * k * 0.55 * aurora;
        }
        vec2 g = floor(vec2(a*140.0, n.y*140.0));
        col += stars * step(0.9965, h(g)) * smoothstep(0.05,0.3,up) * (0.4 + 0.6*sin(time*2.0 + h(g+3.0)*30.0)*0.5);
        float m = distance(n, normalize(vec3(-0.42, 0.38, -0.82)));
        col += moon * (smoothstep(0.052, 0.046, m) * vec3(0.8,0.86,0.92) + vec3(0.14,0.2,0.3) * exp(-m*9.0));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), mat);
  m.renderOrder = -10; m.frustumCulled = false;
  return m;
}

function createBackdrop(id, theme) {
  const b = new Builder();
  const ring = (n, fn) => {
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, r = 250 + hash(i, 1) * 90;
      fn(i, Math.sin(a) * r, -Math.cos(a) * r, a);
    }
  };
  const mountain = (x, z, rad, h, color, cap, i) => {
    b.geo(new THREE.ConeGeometry(rad, h, 5), M(x, h / 2 - 20, z, 0, hash(i, 4) * 3, 0), color, 0.6);
    if (cap) b.geo(new THREE.ConeGeometry(rad * 0.34, h * 0.34, 5), M(x, h * 0.835 - 20, z, 0, hash(i, 4) * 3, 0), cap, 0.3);
  };
  if (id === 'glacier') ring(46, (i, x, z) => mountain(x, z, 30 + hash(i, 3) * 45, 55 + hash(i, 2) * 85, C(0x141c4a), C(0x4a62a8), i));
  else if (id === 'forest') {
    ring(20, (i, x, z) => mountain(x * 1.1, z * 1.1, 55 + hash(i, 3) * 40, 40 + hash(i, 2) * 50, C(0x0a1c26), C(0x1c3c48), i));
    ring(170, (i, x, z) => b.geo(new THREE.ConeGeometry(6 + hash(i, 3) * 6, 22 + hash(i, 2) * 26, 6), M(x * 0.82, 6 + hash(i, 5) * 8, z * 0.82), C(0x06161a), 0.4));
  } else if (id === 'inferno') {
    ring(34, (i, x, z) => mountain(x, z, 34 + hash(i, 3) * 40, 40 + hash(i, 2) * 60, C(0x1c0a12), null, i));
    // the volcano itself, dead ahead
    b.geo(new THREE.CylinderGeometry(20, 130, 150, 9, 1, true), M(40, 50, -300), C(0x2a1016), 0.5);
    b.geo(new THREE.CircleGeometry(20, 9), M(40, 125, -300, -Math.PI / 2), C(0xff7a10));
    for (let i = 0; i < 7; i++) b.geo(new THREE.ConeGeometry(3 + hash(i) * 3, 40 + hash(i, 2) * 40, 3), M(40 + (i - 3) * 9, 90 - hash(i, 3) * 15, -238 - hash(i, 4) * 8, Math.PI - 0.45, 0, (i - 3) * 0.06), C(0xff4a08).multiplyScalar(0.8));
    for (let i = 0; i < 14; i++) b.geo(new THREE.IcosahedronGeometry(14 + i * 2.2, 0), M(40 + Math.sin(i * 2) * 14 + i * 5, 138 + i * 9, -300), C(0x2a1420).lerp(C(0x8a3010), Math.max(0, 1 - i / 4)), 0.4);
  } else if (id === 'city') {
    ring(150, (i, x, z) => {
      const w = 12 + hash(i, 3) * 16, h = 40 + hash(i, 2) * 100;
      const px = x * (0.75 + hash(i, 7) * 0.3), pz = z * (0.75 + hash(i, 7) * 0.3);
      b.geo(new THREE.BoxGeometry(w, h, w), M(px, h / 2 - 25, pz, 0, hash(i, 4), 0), C(0x0e1234).lerp(C(0x241446), hash(i, 6)), 0.25);
      const lit = [C(0x35e8ff), C(0xff4ae8), C(0xffd890)][i % 3];
      for (let k = 0; k < 7; k++) b.geo(new THREE.BoxGeometry(1.6, 1.6, 1.6), M(px - Math.sign(px) * w * 0.55, hash(i, k) * h - 25, pz + (hash(k, i) - 0.5) * w), lit);
      if (i % 9 === 0) b.geo(new THREE.BoxGeometry(1, 26, 1), M(px, h - 12, pz), lit);
    });
  } else {
    ring(52, (i, x, z) => mountain(x, z, 28 + hash(i, 3) * 40, 90 + hash(i, 2) * 130, C(0x1c2a50), C(0x8ca4d0), i));
  }
  const m = b.build(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }), false);
  m.renderOrder = -9; m.frustumCulled = false;
  return m;
}
