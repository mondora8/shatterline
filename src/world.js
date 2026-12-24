// The course mesh for whichever track is loaded: snow, chasms, rails, gates and signs,
// plus that track's scenery and obstacles. dispose() removes it all again.
import * as THREE from 'three';
import {
  LENGTH, TRACK, HAZARDS, GAPS, RAILS, PADS, SIGNS, KICKERS, CHECKPOINTS, SECTIONS, WALLS, VENTS, ICE, TUNNELS, OPEN,
  PLATFORMS, BRIDGES, centerX, baseY, halfWidth, groundY, railD, railY, moveD, isLive, beat,
} from './course.js';
import { THEMES } from './themes.js';
import { createScenery } from './scenery.js';
import { createHazards } from './hazards.js';

import { toWorld, C, hash, V, M, Builder, textTexture } from './kit.js';
export { toWorld };

function signTexture(kind) {
  return textTexture((g, w, h) => {
    g.fillStyle = 'rgba(6,10,28,.92)'; g.fillRect(0, 0, w, h);
    const col = { jump: '#ffb02e', low: '#ff4466', slam: '#c2ff3d', rail: '#3df2ff' }[kind] || '#c2ff3d';
    g.strokeStyle = col; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = col; g.lineWidth = 18; g.lineJoin = 'miter';
    const chevron = (x, y, rot, s) => {
      g.save(); g.translate(x, y); g.rotate(rot); g.beginPath();
      g.moveTo(-s, s * 0.5); g.lineTo(0, -s * 0.5); g.lineTo(s, s * 0.5); g.stroke(); g.restore();
    };
    const label = { jump: 'JUMP', low: 'STAY LOW', slam: 'SLAM', rail: 'RAIL' }[kind];
    if (label) {
      g.font = `bold ${label.length > 5 ? 40 : 62}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(label, w / 2, h - 46);
      if (kind === 'low') { g.save(); g.translate(w / 2, 46); g.scale(1, -1); chevron(0, 0, 0, 40); g.restore(); }
      else chevron(w / 2, 52, 0, 40);
    } else {
      const rot = kind === 'left' ? -Math.PI / 2 : kind === 'right' ? Math.PI / 2 : 0;
      for (let i = 0; i < 3; i++) {
        if (kind === 'ahead') chevron(w / 2, 40 + i * 38, 0, 48);
        else chevron(58 + i * 70, h / 2, rot, 44);
      }
    }
  });
}

export function createWorld(scene) {
  const theme = THEMES[TRACK.id];
  const root = new THREE.Group();
  scene.add(root);
  const lit = new THREE.MeshPhongMaterial({ vertexColors: true, flatShading: true, specular: theme.shine[0], shininess: theme.shine[1] });
  const prop = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const add = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const CH = 100;
  const chunks = [];
  for (let i = -1; i <= Math.ceil((LENGTH + 250) / CH); i++) chunks[i + 1] = { lit: new Builder(), prop: new Builder(), glow: new Builder(), add: new Builder() };
  const at = s => chunks[Math.max(0, Math.min(chunks.length - 1, Math.floor(s / CH) + 1))];
  const P = (s, d, y) => toWorld(s, d, y);

  const neon = theme.neon.map(p => p.map(C));
  const neonAt = (s, side) => {
    let i = 0;
    while (i + 1 < SECTIONS.length && s >= SECTIONS[i + 1][0]) i++;
    const c = neon[i % neon.length][side].clone();
    const next = SECTIONS[i + 1];
    if (next && next[0] - s < 30) c.lerp(neon[(i + 1) % neon.length][side], 1 - (next[0] - s) / 30);
    return c;
  };
  const openAt = (s, side) => OPEN.some(o => o.side === side && s >= o.s0 && s < o.s1);
  // ---- snow floor ---------------------------------------------------------
  const [snowA, snowB, groove] = theme.floor.map(C), iceCol = C(theme.ice);
  const floorColor = (s, d, hw, k) => {
    const col = snowA.clone().lerp(snowB, hash(s, d) * 0.9);
    if (k) col.lerp(C(0xd4e8ff), 0.6);
    const edge = Math.max(0, (Math.abs(d) - (hw - 3.5)) / 4.5);
    col.lerp(neonAt(s, d < 0 ? 0 : 1), Math.min(0.62, edge * 0.55));
    if (Math.floor(s / 12) % 2 === 0) col.lerp(groove, 0.14);
    if (ICE.some(i => s >= i.s0 && s < i.s1)) col.lerp(iceCol, 0.7 + hash(Math.floor(s / 4), Math.floor(d / 3)) * 0.3);
    // the city rides on buried streets: lane markings show through
    if (TRACK.id === 'city' && Math.abs(Math.abs(d) - hw / 3) < 0.9 && Math.floor(s / 6) % 2 === 0) col.lerp(C(0xffe9a0), 0.45);
    return col;
  };
  const gapAt = s => GAPS.filter(g => s >= g.s0 && s < g.s1);
  for (let s = -60; s < LENGTH + 220; s += 2) {
    const s1 = s + 2, mid = s + 1;
    const hw = halfWidth(mid), hw0 = halfWidth(s), hw1 = halfWidth(s1);
    const gs = gapAt(mid);
    const marks = [-1, 1];
    for (const g of gs) for (const e of [g.d0, g.d1]) if (Math.abs(e) < hw) marks.push(e / hw);
    marks.sort((a, b) => a - b);
    const b = at(mid).lit;
    const kick = KICKERS.some(k => mid >= k.s0 && mid < k.s1);
    const edgeW = 1.6;
    const Y = (ss, d) => { // height at a row end, ignoring chasms
      let y = baseY(ss);
      for (const k of KICKERS) if (ss > k.s0 && ss <= k.s1) y += k.h * (ss - k.s0) / (k.s1 - k.s0);
      return y;
    };
    for (let m = 0; m < marks.length - 1; m++) {
      const a = marks[m], z = marks[m + 1];
      const n = Math.max(1, Math.ceil((z - a) * hw / 2.6));
      for (let i = 0; i < n; i++) {
        const u0 = a + (z - a) * i / n, u1 = a + (z - a) * (i + 1) / n;
        const dm = (u0 + u1) / 2 * hw;
        if (gs.some(g => dm > g.d0 && dm < g.d1)) continue;
        const col = floorColor(mid, dm, hw, kick);
        const w0 = u => u * (hw0 + (Math.abs(u) === 1 ? edgeW : 0));
        const w1 = u => u * (hw1 + (Math.abs(u) === 1 ? edgeW : 0));
        const p0 = P(s, w0(u0), Y(s, 0)), p1 = P(s, w0(u1), Y(s, 0)), p2 = P(s1, w1(u1), Y(s1, 0)), p3 = P(s1, w1(u0), Y(s1, 0));
        b.tri(p0, p1, p2, col);
        b.tri(p0, p2, p3, col.clone().multiplyScalar(0.94 + hash(s, u0 * 7) * 0.1));
      }
    }
    // cliff faces and kicker lips
    for (const [ss, hwx] of [[s1, hw1]]) {
      const top = Y(ss, 0);
      let next = baseY(ss + 0.01);
      for (const k of KICKERS) if (ss >= k.s0 && ss < k.s1) next += k.h * (ss - k.s0) / (k.s1 - k.s0);
      if (top - next > 0.6 && !gs.length) b.quad(P(ss, -hwx - edgeW, top), P(ss, hwx + edgeW, top), P(ss, hwx + edgeW, next), P(ss, -hwx - edgeW, next), C(theme.depth[0]));
    }

    // neon strip with halo along both edges
    if (s % 6 === 0) for (const side of [-1, 1]) {
      const nc = neonAt(s, side < 0 ? 0 : 1);
      const gb = at(s + 3);
      const strip = ss => P(ss, side * (halfWidth(ss) + edgeW + 0.1), baseY(ss) + (openAt(ss, side) ? 0.15 : 1.05));
      const a = strip(s), z = strip(s + 6);
      const up = (p, h) => V(p.x, p.y + h, p.z);
      const hot = nc.clone().multiplyScalar(2.2);
      gb.glow.quad(up(a, -0.07), up(z, -0.07), up(z, 0.07), up(a, 0.07), hot);
      const soft = nc.clone().multiplyScalar(0.3), none = C(0x000000);
      gb.add.quad(up(a, 0.07), up(z, 0.07), up(z, 1.1), up(a, 1.1), soft, soft, none, none);
      gb.add.quad(up(a, -0.95), up(z, -0.95), up(z, -0.07), up(a, -0.07), none, none, soft, soft);
    }
  }

  // ---- chasms: glowing lips and depths ------------------------------------
  const rim = C(theme.depth[0]), pit = C(theme.depth[1]);
  const warn = C(0xff6200).multiplyScalar(1.9), deep = C(theme.depth[2]), black = C(0x000000);
  for (const g of GAPS) {
    const d0 = Math.max(g.d0, -halfWidth(g.s0) - 1.6), d1 = Math.min(g.d1, halfWidth(g.s0) + 1.6);
    const e0 = Math.max(g.d0, -halfWidth(g.s1) - 1.6), e1 = Math.min(g.d1, halfWidth(g.s1) + 1.6);
    const lip = KICKERS.find(k => Math.abs(k.s1 - g.s0) < 0.1)?.h || 0;
    for (const [s, a, z, off, h] of [[g.s0, d0, d1, -0.5, lip], [g.s1, e0, e1, 0.5, 0]]) {
      const y = baseY(s) + h + 0.04;
      const b = at(s);
      b.glow.quad(P(s + off, a, y), P(s + off, z, y), P(s, z, y), P(s, a, y), warn);
      // face of the chasm
      b.lit.quad(P(s, a, y - 0.05), P(s, z, y - 0.05), P(s, z, y - 26), P(s, a, y - 26), rim, rim, pit, pit);
      b.add.quad(P(s - off * 0.1, a, y), P(s - off * 0.1, z, y), P(s - off * 0.1, z, y + 1.5), P(s - off * 0.1, a, y + 1.5),
        C(0x66300a), C(0x66300a), black, black);
    }
    // side walls of partial chasms
    for (const [d, ok] of [[d0, g.d0 > -30], [d1, g.d1 < 30]]) {
      if (!ok) continue;
      for (let s = g.s0; s < g.s1; s += 2) {
        const b = at(s);
        b.lit.quad(P(s, d, baseY(s)), P(s + 2, d, baseY(s + 2)), P(s + 2, d, baseY(s + 2) - 24), P(s, d, baseY(s) - 24), rim, rim, pit, pit);
        const inward = d === d0 ? -0.35 : 0.35;
        b.glow.quad(P(s, d + inward, baseY(s) + 0.05), P(s + 2, d + inward, baseY(s + 2) + 0.05), P(s + 2, d, baseY(s + 2) + 0.05), P(s, d, baseY(s) + 0.05), warn);
      }
    }
    for (let s = g.s0; s < g.s1; s += 4) {
      const s1 = Math.min(g.s1, s + 4);
      at(s).glow.quad(P(s, d0, baseY(s) - 24), P(s, d1, baseY(s) - 24), P(s1, d1, baseY(s1) - 24), P(s1, d0, baseY(s1) - 24), deep);
    }
  }

  // ---- rails ----------------------------------------------------------------
  const railHot = C(0x3df2ff).multiplyScalar(2.6), railSoft = C(0x0f5a66);
  for (const r of RAILS) {
    for (let s = r.s0; s < r.s1; s += 4) {
      const e = Math.min(r.s1, s + 4);
      const a = P(s, railD(r, s), railY(r, s) - 0.04), z = P(e, railD(r, e), railY(r, e) - 0.04);
      const b = at(s);
      const o = (p, x, y) => V(p.x + x, p.y + y, p.z);
      b.glow.quad(o(a, -0.13, 0), o(a, 0.13, 0), o(z, 0.13, 0), o(z, -0.13, 0), railHot);
      for (const x of [-0.13, 0.13]) b.glow.quad(o(a, x, 0), o(z, x, 0), o(z, x * 0.3, -0.18), o(a, x * 0.3, -0.18), C(0x1493b8));
      b.add.quad(o(a, -0.8, -0.05), o(a, 0.8, -0.05), o(z, 0.8, -0.05), o(z, -0.8, -0.05), railSoft);
      const g = groundY(s, railD(r, s));
      if (g !== null) {
        const h = railY(r, s) - g;
        if (h > 0.2) b.lit.geo(new THREE.BoxGeometry(0.14, h, 0.14), M(a.x, g + h / 2 - 0.1, a.z), C(0x3a4a78));
      }
    }
    // entry chevrons so the rail reads from far away
    const p = P(r.s0, r.d0, railY(r, r.s0));
    at(r.s0).glow.geo(new THREE.TorusGeometry(1.15, 0.07, 4, 6, Math.PI), M(p.x, p.y, p.z), railHot);
  }

  const kit = { root, theme, at, P, neonAt, openAt, materials: { lit, prop, glow, add } };
  const scenery = createScenery(kit);
  const obstacles = createHazards(kit);

  // ---- checkpoint, start and finish gates -----------------------------------
  const gate = (s, color, big) => {
    const b = at(s), w = halfWidth(s) + 1.1, y = baseY(s), cx = centerX(s), h = big ? 7 : 4.6;
    for (const sd of [-1, 1]) {
      b.glow.geo(new THREE.BoxGeometry(0.22, h, 0.22), M(cx + sd * w, y + h / 2, -s), color);
      b.lit.geo(new THREE.ConeGeometry(0.8, 1.2, 5), M(cx + sd * w, y + 0.5, -s), C(theme.wallTint[1]));
    }
    if (big) b.glow.geo(new THREE.BoxGeometry(w * 2, 0.3, 0.3), M(cx, y + h, -s), color);
    else for (const sd of [-1, 1]) b.glow.geo(new THREE.BoxGeometry(2.4, 0.16, 0.16), M(cx + sd * (w - 1.2), y + h, -s), color);
  };
  for (let i = 1; i < CHECKPOINTS.length; i++) gate(CHECKPOINTS[i].s, C(0x3dff9a).multiplyScalar(2), false);
  gate(8, C(0x3df2ff).multiplyScalar(2), true);
  gate(LENGTH, C(0xffd23d).multiplyScalar(2.4), true);

  for (const ch of chunks) {
    for (const [key, mat] of [['lit', lit], ['prop', prop], ['glow', glow], ['add', add]]) {
      const m = ch[key].build(mat, key === 'lit' || key === 'prop');
      if (m) { m.matrixAutoUpdate = false; m.receiveShadow = key === 'lit'; root.add(m); }
    }
  }

  // ---- signs ----------------------------------------------------------------
  const texCache = {};
  const signMat = k => texCache[k] ||= new THREE.MeshBasicMaterial({ map: signTexture(k), color: new THREE.Color(1.25, 1.25, 1.25) });
  for (const sg of SIGNS) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2), signMat(sg.kind));
    m.position.copy(toWorld(sg.s, sg.side * (halfWidth(sg.s) - 0.1), baseY(sg.s) + 3.2));
    m.rotation.y = -sg.side * 0.28;
    root.add(m);
  }
  const banner = (s, text, color) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(10, 2), new THREE.MeshBasicMaterial({
      map: textTexture((g, w, h) => {
        g.fillStyle = '#070b1e'; g.fillRect(0, 0, w, h); g.fillStyle = color;
        g.font = 'bold 74px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4);
      }, 512, 102),
    }));
    m.position.copy(toWorld(s, 0, baseY(s) + 6));
    root.add(m);
  };
  banner(LENGTH, 'FINISH', '#ffd23d');

  // ---- boost pads -----------------------------------------------------------
  const padTex = textTexture((g, w, h) => {
    g.strokeStyle = '#c2ff3d'; g.lineWidth = 16;
    for (let i = 0; i < 3; i++) { const y = 20 + i * 44; g.beginPath(); g.moveTo(16, y + 34); g.lineTo(w / 2, y); g.lineTo(w - 16, y + 34); g.stroke(); }
  }, 128, 160);
  padTex.wrapT = THREE.RepeatWrapping;
  const padMat = new THREE.MeshBasicMaterial({ map: padTex, transparent: true, color: new THREE.Color(2, 2, 2), depthWrite: false });
  for (const p of PADS) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 5), padMat);
    m.rotation.x = -Math.PI / 2 - Math.atan(0.16);
    m.position.copy(toWorld(p.s, p.d, baseY(p.s) + 0.09));
    root.add(m);
  }

  return {
    theme,
    update(t) { padTex.offset.y = -t * 1.6; scenery.update(t); },
    // moving obstacles depend on who is looking: call before drawing each view
    animate(viewerS, t) { obstacles.animate(viewerS, t); },
    follow(camera) { scenery.follow(camera); },
    dispose() {
      scene.remove(root);
      root.traverse(o => {
        o.geometry?.dispose();
        for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); }
      });
    },
  };
}

// ---- avalanche --------------------------------------------------------------
export function createAvalanche(scene) {
  const N = 170, FLUNG = 18;
  const rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshLambertMaterial({ color: 0xdcecff, emissive: 0x4a5d94, flatShading: true }), N + FLUNG);
  rocks.frustumCulled = false;
  scene.add(rocks);
  const puffTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.5, 'rgba(210,225,255,.45)'); gr.addColorStop(1, 'rgba(200,215,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const puffs = [];
  const puffMat = new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0.7, color: 0xb9ccf2 });
  for (let i = 0; i < 34; i++) { const s = new THREE.Sprite(puffMat); puffs.push(s); scene.add(s); }
  const dummy = new THREE.Object3D();
  // the city's pursuer: a driverless plough as wide as the street
  const machine = new THREE.Group();
  const part = (w, h, d, x, y, z, color, basic) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic ? new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2) }) : new THREE.MeshLambertMaterial({ color, emissive: 0x14142c, flatShading: true }));
    m.position.set(x, y, z); machine.add(m); return m;
  };
  part(15, 2.4, 1, 0, 1.3, -1.6, 0xe0a010).rotation.x = -0.35; // blade
  part(15.2, 0.25, 0.3, 0, 2.55, -1.9, 0xff2255, true);
  for (let i = -6; i <= 6; i += 2) part(0.5, 2.5, 0.12, i, 1.3, -2.15, 0x201408).rotation.set(-0.35, 0, 0.5);
  part(10, 3.4, 5, 0, 2.4, 1.8, 0x39406c);
  part(5, 2.2, 3, 0, 5.1, 2.2, 0x555f9c);
  part(4.2, 0.7, 0.2, 0, 5.4, 0.65, 0xff2255, true);
  for (const x of [-4.3, 4.3]) { part(1.1, 0.7, 0.2, x, 3.4, -0.75, 0xfff0c0, true); part(1.6, 1.6, 6.4, x * 1.25, 0.8, 1.8, 0x161a30); }
  const beaconL = part(0.7, 0.5, 0.7, -1.8, 6.5, 2.2, 0xff8a00, true), beaconR = part(0.7, 0.5, 0.7, 1.8, 6.5, 2.2, 0xff2255, true);
  machine.visible = false;
  scene.add(machine);
  let look = {};
  return {
    setTheme(c) {
      look = c;
      rocks.material.color.setHex(c.rock); rocks.material.emissive.setHex(c.glow);
      puffMat.color.setHex(c.puff);
      machine.visible = false;
    },
    update(aS, t, rider) {
      const hw = halfWidth(Math.max(0, aS)) + 2;
      // the last mountain's slide is bigger than the rest, and grows as you near the end
      const grow = look.giant ? 1.2 + Math.max(0, Math.min(1, (aS - 1200) / 900)) * 0.45 : 1;
      machine.visible = !!look.machine && aS > -100;
      if (machine.visible) {
        const y = baseY(aS) + 0.2 + Math.sin(t * 23) * 0.06;
        machine.position.set(centerX(aS), y, -(aS - 3.5));
        machine.rotation.x = -Math.atan((baseY(aS - 4) - baseY(aS + 4)) / 8);
        machine.scale.x = Math.min(1.2, (hw * 2) / 15);
        beaconL.visible = Math.sin(t * 9) > 0; beaconR.visible = !beaconL.visible;
      }
      for (let i = 0; i < N; i++) {
        const back = Math.pow(hash(i, 2), 1.3) * 22 - 1;
        const s = aS - back;
        const lift = Math.max(0, 1 - back / 30);
        const roll = (t * (1.2 + hash(i, 5)) + hash(i, 6) * 6) % (Math.PI * 2);
        const size = (0.45 + hash(i, 4) * 1.5 * (0.5 + lift * 0.5)) * grow * (look.machine && back < 8 ? 0.5 : 1);
        const y = baseY(s) + hash(i, 3) * 6.5 * lift * grow + Math.abs(Math.sin(roll)) * 1.6;
        dummy.position.set(centerX(s) + (hash(i, 1) * 2 - 1) * hw, y, -(s + Math.max(0, Math.cos(roll)) * 1.6));
        dummy.rotation.set(roll, hash(i, 7) * 6, roll * 0.5);
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        rocks.setMatrixAt(i, dummy.matrix);
      }
      // boulders flung ahead of the slide, hugging the walls so they never read as hazards
      const gap = rider ? rider.s - aS : 1e9;
      const near = Math.max(0, Math.min(1, (42 - gap) / 28));
      for (let i = 0; i < FLUNG; i++) {
        const u = (t * (0.75 + hash(i, 21) * 0.5) + hash(i, 22)) % 1;
        const s = aS + u * (gap + 22);
        const side = i % 2 ? 1 : -1;
        const size = i < near * FLUNG ? 0.35 + hash(i, 23) * 0.8 : 0;
        if (size) {
          dummy.position.set(centerX(s) + side * (halfWidth(s) - 1.5 + hash(i, 24) * 2.5),
            baseY(s) + size * 0.6 + Math.abs(Math.sin(u * 9 + i)) * 3.2 * (1 - u * 0.6), -s);
          dummy.rotation.set(t * 6 + i, i, t * 4);
        }
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        rocks.setMatrixAt(N + i, dummy.matrix);
      }
      rocks.instanceMatrix.needsUpdate = true;
      puffs.forEach((p, i) => {
        const back = hash(i, 11) * 16 + 1.5;
        const s = aS - back;
        const wob = Math.sin(t * 2.3 + i) * 0.8;
        p.position.set(centerX(s) + ((i % 9) / 8 * 2 - 1) * hw + wob, baseY(s) + 1.5 + hash(i, 12) * 8 + wob, -s);
        p.scale.setScalar((6 + hash(i, 13) * 6 + wob) * grow);
      });
    },
  };
}
