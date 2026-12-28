// The course mesh for whichever track is loaded: snow, chasms, rails, gates and signs,
// plus that track's scenery and obstacles. dispose() removes it all again.
import * as THREE from 'three';
import {
  LENGTH, TRACK, GAPS, RAILS, PADS, SIGNS, KICKERS, CHECKPOINTS, SECTIONS, ICE, OPEN, TUNNELS,
  centerX, baseY, halfWidth, groundY, railD, railY,
} from './course.js';
import { THEMES } from './themes.js';
import { createScenery } from './scenery.js';
import { createHazards } from './hazards.js';
import { createMaterials, boulder } from './land.js';

import { toWorld, C, hash, V, M, Builder, noise, textTexture } from './kit.js';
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

const KEYS = ['rock', 'stone', 'ice', 'wood', 'metal', 'front', 'lava', 'glow', 'add', 'shade'];
export function createWorld(scene, renderer, shadows) {
  const theme = THEMES[TRACK.id], land = theme.land;
  const root = new THREE.Group();
  scene.add(root);
  const materials = createMaterials(land);
  const CH = 100;
  const chunks = [];
  for (let i = -1; i <= Math.ceil((LENGTH + 250) / CH); i++) {
    const g = new THREE.Group(); g.matrixAutoUpdate = false; root.add(g);
    chunks[i + 1] = { group: g, s: i * CH, ...Object.fromEntries(KEYS.map(k => [k, new Builder()])) };
  }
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
  const roofed = s => TUNNELS.some(t => s >= t.s0 && s < t.s1);

  // ---- the piste ----------------------------------------------------------
  // corners are shared by position, so the light runs smoothly over them
  const gapAt = s => GAPS.filter(g => s >= g.s0 && s < g.s1);
  const EDGE = 1.6, STEP = 2;
  const heightAt = ss => { // height at a row end, ignoring chasms
    let y = baseY(ss);
    for (const k of KICKERS) if (ss > k.s0 && ss <= k.s1) y += k.h * (ss - k.s0) / (k.s1 - k.s0);
    return y;
  };
  const NIGHT = { glacier: 0.30, forest: 0.16, inferno: 0.34, city: 0.55, apocalypse: 0.05 }[TRACK.id];
  const pistes = chunks.map(() => ({ p: [], n: [], c: [], g: [], e: [], i: [] }));
  const white = C(0xffffff);
  for (let s = -60; s < LENGTH + 220; s += STEP) {
    const s1 = s + STEP, mid = s + 1;
    const hw = halfWidth(mid), hw0 = halfWidth(s), hw1 = halfWidth(s1);
    const gs = gapAt(mid);
    const marks = [-1, 1];
    for (const g of gs) for (const e of [g.d0, g.d1]) if (Math.abs(e) < hw) marks.push(e / hw);
    marks.sort((a, b) => a - b);
    const b = pistes[Math.max(0, Math.min(chunks.length - 1, Math.floor(mid / CH) + 1))];
    const kick = KICKERS.some(k => mid >= k.s0 && mid < k.s1), y0 = heightAt(s + 0.001), y1 = heightAt(s1), grade = (y0 - y1) / STEP;
    const ice = ICE.some(i => mid >= i.s0 && mid < i.s1) ? 1 : 0;
    const corner = (ss, u, half, y) => {
      const d = u * (half + (Math.abs(u) === 1 ? EDGE : 0)), x = centerX(ss) + d, edge = half + EDGE - Math.abs(d);
      b.p.push(x, y, -ss);
      const f = d / half * 0.10; // the snow banks up a touch at the sides
      const l = 1 / Math.hypot(f, 1, grade); b.n.push(-f * l, l, -grade * l);
      const wear = 0.93 + noise(x / 7, 0, ss / 19) * 0.07, wall = openAt(ss, d < 0 ? -1 : 1) ? 1 : 0.72 + 0.28 * Math.min(1, edge / 3), roof = roofed(ss) ? 0.42 : 1;
      const c = wear * wall * roof;
      b.c.push(c, c, c);
      const nc = neonAt(ss, d < 0 ? 0 : 1), k = Math.exp(-edge / 2.1) * NIGHT + (roof < 1 ? 0.05 : 0);
      b.g.push(nc.r * k, nc.g * k, nc.b * k);
      b.e.push(d, edge, ice, kick ? -0.6 : 0);
      return b.p.length / 3 - 1;
    };
    for (let m = 0; m < marks.length - 1; m++) {
      const a = marks[m], z = marks[m + 1];
      const n = Math.max(1, Math.ceil((z - a) * hw / 2.2));
      for (let i = 0; i < n; i++) {
        const u0 = a + (z - a) * i / n, u1 = a + (z - a) * (i + 1) / n;
        const dm = (u0 + u1) / 2 * hw;
        if (gs.some(g => dm > g.d0 && dm < g.d1)) continue;
        const p0 = corner(s, u0, hw0, y0), p1 = corner(s, u1, hw0, y0), p2 = corner(s1, u1, hw1, y1), p3 = corner(s1, u0, hw1, y1);
        b.i.push(p0, p1, p2, p0, p2, p3);
      }
    }
    // lane markings on the buried streets
    if (TRACK.id === 'city' && Math.floor(s / 6) % 2 === 0 && !gs.length) for (const e of [-1, 1]) {
      const d = e * hw / 3, k = 0.09;
      at(mid).add.quad(P(s, d - k, y0 + 0.02), P(s, d + k, y0 + 0.02), P(s1, d + k, y1 + 0.02), P(s1, d - k, y1 + 0.02), C(0x3c3420));
    }
    // cliff faces and kicker lips
    const top = heightAt(s1);
    let next = baseY(s1 + 0.01);
    for (const k of KICKERS) if (s1 >= k.s0 && s1 < k.s1) next += k.h * (s1 - k.s0) / (k.s1 - k.s0);
    if (top - next > 0.6 && !gs.length) at(mid)[TRACK.id === 'glacier' || TRACK.id === 'apocalypse' ? 'ice' : 'rock'].quad(P(s1, -hw1 - EDGE, top), P(s1, hw1 + EDGE, top), P(s1, hw1 + EDGE, next), P(s1, -hw1 - EDGE, next), rockTint());

    // a rope of light on stakes along both edges
    if (s % 6 === 0) for (const side of [-1, 1]) {
      const nc = neonAt(s, side < 0 ? 0 : 1);
      const gb = at(s + 3), open = openAt(s, side);
      const strip = ss => P(ss, side * (halfWidth(ss) + EDGE + 0.05), baseY(ss) + (open ? 0.15 : 1.0));
      const a = strip(s), z = strip(s + 6);
      const up = (p, h) => V(p.x, p.y + h, p.z);
      const hot = nc.clone().multiplyScalar(2.6);
      gb.glow.quad(up(a, -0.035), up(z, -0.035), up(z, 0.035), up(a, 0.035), hot);
      const soft = nc.clone().multiplyScalar(0.16), none = C(0x000000);
      gb.add.quad(up(a, 0.03), up(z, 0.03), up(z, 0.5), up(a, 0.5), soft, soft, none, none);
      gb.add.quad(up(a, -0.5), up(z, -0.5), up(z, -0.03), up(a, -0.03), none, none, soft, soft);
      if (!open) gb.metal.geo(new THREE.CylinderGeometry(0.035, 0.04, 1.35, 5), M(a.x, a.y - 0.55, a.z), C(0x30343c));
    }
  }
  pistes.forEach((b, i) => {
    if (!b.p.length) return;
    const g = new THREE.BufferGeometry();
    for (const [k, a, n] of [['position', b.p, 3], ['normal', b.n, 3], ['color', b.c, 3], ['glow', b.g, 3], ['extra', b.e, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    g.setIndex(b.i); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, materials.floor); m.receiveShadow = true; m.matrixAutoUpdate = false; chunks[i].group.add(m);
  });
  function rockTint() { return new THREE.Color(...land.tint); }

  // ---- chasms: broken lips and depths ---------------------------------------
  const deepKey = TRACK.id === 'glacier' || TRACK.id === 'apocalypse' ? 'ice' : 'rock';
  const rim = rockTint(), pit = rockTint().multiplyScalar(0.10);
  const warn = C(0xff6200).multiplyScalar(1.9), black = C(0x000000), deep = new THREE.Color(...{ glacier: [0.015, 0.05, 0.16], forest: [0.004, 0.012, 0.016], inferno: [1.1, 0.16, 0.01], city: [0.02, 0.015, 0.05], apocalypse: [0.03, 0.06, 0.12] }[TRACK.id]);
  // a cliff between two points of the rim, rough and stepping inwards as it drops
  const face = (b, s0, d0, y0, s1, d1, y1, ins, ind) => {
    const n = Math.max(1, Math.round(Math.hypot(centerX(s1) + d1 - centerX(s0) - d0, s1 - s0) / 2.2)), DEEP = [0, 1.2, 3.4, 7, 13, 26];
    const pt = (i, k) => {
      const t = i / n, s = s0 + (s1 - s0) * t, d = d0 + (d1 - d0) * t, h = DEEP[k], out = k ? 0.25 + noise(s * 0.9 + d * 0.7, h * 0.4, 3) * Math.min(1.5, 0.3 + h * 0.12) + h * 0.05 : 0;
      return P(s - ins * out, d - ind * out, y0 + (y1 - y0) * t - h);
    };
    const shadeOf = k => rim.clone().lerp(pit, Math.min(1, DEEP[k] / 15));
    for (let i = 0; i < n; i++) for (let k = 0; k < DEEP.length - 1; k++) b[deepKey].quad(pt(i, k), pt(i + 1, k), pt(i + 1, k + 1), pt(i, k + 1), shadeOf(k), shadeOf(k), shadeOf(k + 1), shadeOf(k + 1));
  };
  for (const g of GAPS) {
    const d0 = Math.max(g.d0, -halfWidth(g.s0) - 1.6), d1 = Math.min(g.d1, halfWidth(g.s0) + 1.6);
    const e0 = Math.max(g.d0, -halfWidth(g.s1) - 1.6), e1 = Math.min(g.d1, halfWidth(g.s1) + 1.6);
    const lip = KICKERS.find(k => Math.abs(k.s1 - g.s0) < 0.1)?.h || 0;
    for (const [s, a, z, off, h] of [[g.s0, d0, d1, -0.22, lip], [g.s1, e0, e1, 0.22, 0]]) {
      const y = baseY(s) + h + 0.04;
      const b = at(s);
      b.glow.quad(P(s + off, a, y), P(s + off, z, y), P(s, z, y), P(s, a, y), warn);
      if (s === g.s0) face(b, s, a, y - 0.05, s, z, y - 0.05, 1, 0); else face(b, s, z, y - 0.05, s, a, y - 0.05, -1, 0);
      b.add.quad(P(s - off * 0.1, a, y), P(s - off * 0.1, z, y), P(s - off * 0.1, z, y + 0.9), P(s - off * 0.1, a, y + 0.9),
        C(0x401c06), C(0x401c06), black, black);
    }
    // side walls of partial chasms
    for (const [d, ok] of [[d0, g.d0 > -30], [d1, g.d1 < 30]]) {
      if (!ok) continue;
      for (let s = g.s0; s < g.s1; s += 2) {
        const b = at(s);
        if (d === d0) face(b, s + 2, d, baseY(s + 2), s, d, baseY(s), 0, 1); else face(b, s, d, baseY(s), s + 2, d, baseY(s + 2), 0, -1);
        const inward = d === d0 ? -0.16 : 0.16;
        b.glow.quad(P(s, d + inward, baseY(s) + 0.05), P(s + 2, d + inward, baseY(s + 2) + 0.05), P(s + 2, d, baseY(s + 2) + 0.05), P(s, d, baseY(s) + 0.05), warn);
      }
    }
    for (let s = g.s0; s < g.s1; s += 4) {
      const s1 = Math.min(g.s1, s + 4);
      at(s)[TRACK.id === 'inferno' ? 'lava' : 'glow'].quad(P(s, d0 - 3, baseY(s) - 24), P(s, d1 + 3, baseY(s) - 24), P(s1, d1 + 3, baseY(s1) - 24), P(s1, d0 - 3, baseY(s1) - 24), TRACK.id === 'inferno' ? white : deep);
    }
  }

  // ---- rails ----------------------------------------------------------------
  const railHot = C(0x3df2ff).multiplyScalar(2.4), railSoft = C(0x0a3c44), steel = C(0x9aa6b4);
  for (const r of RAILS) {
    for (let s = r.s0; s < r.s1; s += 4) {
      const e = Math.min(r.s1, s + 4);
      const a = P(s, railD(r, s), railY(r, s) - 0.04), z = P(e, railD(r, e), railY(r, e) - 0.04);
      const b = at(s);
      const o = (p, x, y) => V(p.x + x, p.y + y, p.z);
      // a steel box rail with a light set in each side
      b.metal.quad(o(a, -0.12, 0), o(a, 0.12, 0), o(z, 0.12, 0), o(z, -0.12, 0), steel);
      b.metal.quad(o(a, 0.12, 0), o(a, 0.12, -0.2), o(z, 0.12, -0.2), o(z, 0.12, 0), steel); b.metal.quad(o(a, -0.12, -0.2), o(a, -0.12, 0), o(z, -0.12, 0), o(z, -0.12, -0.2), steel);
      for (const x of [-0.125, 0.125]) { b.glow.quad(o(a, x, -0.05), o(z, x, -0.05), o(z, x, -0.12), o(a, x, -0.12), railHot); b.glow.quad(o(a, x * 0.94, 0.012), o(z, x * 0.94, 0.012), o(z, x * 0.6, 0.012), o(a, x * 0.6, 0.012), railHot); }
      b.add.quad(o(a, -0.6, -0.05), o(a, 0.6, -0.05), o(z, 0.6, -0.05), o(z, -0.6, -0.05), railSoft);
      const g = groundY(s, railD(r, s));
      if (g !== null) {
        const h = railY(r, s) - g;
        if (h > 0.2) b.metal.geo(new THREE.BoxGeometry(0.12, h, 0.12), M(a.x, g + h / 2 - 0.12, a.z), C(0x59626e));
      }
    }
    // entry hoop so the rail reads from far away
    const p = P(r.s0, r.d0, railY(r, r.s0));
    at(r.s0).glow.geo(new THREE.TorusGeometry(1.15, 0.05, 5, 16, Math.PI), M(p.x, p.y, p.z), railHot);
  }

  const kit = { root, theme, chunks, at, P, neonAt, openAt, roofed, materials, renderer, shadows, CH, EDGE };
  const scenery = createScenery(kit);
  const obstacles = createHazards(kit);

  // ---- checkpoint, start and finish gates -----------------------------------
  const gate = (s, color, big) => {
    const b = at(s), w = halfWidth(s) + 1.1, y = baseY(s), cx = centerX(s), h = big ? 7 : 4.6;
    b.metal.spill = v => { const k = 0.25; return [color.r * k, color.g * k, color.b * k]; };
    for (const sd of [-1, 1]) {
      b.metal.geo(new THREE.CylinderGeometry(0.16, 0.2, h, 10), M(cx + sd * w, y + h / 2, -s), C(0x4a525e));
      b.glow.geo(new THREE.BoxGeometry(0.07, h - 0.4, 0.07), M(cx + sd * (w - 0.19), y + h / 2, -s + 0.12), color);
      b.stone.geo(boulder(sd + 2), M(cx + sd * (w + 0.2), y + 0.15, -s, 0, s, 0, 0.85, 0.6, 0.85), rockTint());
    }
    if (big) {
      for (const [yy, t] of [[h, 0.12], [h - 1.9, 0.1]]) b.metal.geo(new THREE.BoxGeometry(w * 2, t * 2, t * 2), M(cx, y + yy, -s), C(0x4a525e));
      for (let i = -w; i < w - 0.5; i += 1.9) b.metal.geo(new THREE.BoxGeometry(0.09, 2.65, 0.09), M(cx + i + 0.95, y + h - 0.95, -s, 0, 0, Math.floor(i) % 2 ? 0.78 : -0.78), C(0x4a525e));
      b.glow.geo(new THREE.BoxGeometry(w * 2, 0.1, 0.1), M(cx, y + h - 0.16, -s + 0.14), color);
    } else for (const sd of [-1, 1]) { b.metal.geo(new THREE.BoxGeometry(2.4, 0.16, 0.16), M(cx + sd * (w - 1.2), y + h, -s), C(0x4a525e)); b.glow.geo(new THREE.BoxGeometry(2.4, 0.06, 0.06), M(cx + sd * (w - 1.2), y + h - 0.12, -s + 0.05), color); }
    b.metal.spill = null;
  };
  for (let i = 1; i < CHECKPOINTS.length; i++) gate(CHECKPOINTS[i].s, C(0x3dff9a).multiplyScalar(2), false);
  gate(8, C(0x3df2ff).multiplyScalar(2), true);
  gate(LENGTH, C(0xffd23d).multiplyScalar(2.4), true);

  for (const ch of chunks) {
    for (const key of KEYS) {
      const full = !['glow', 'add', 'shade'].includes(key), m = ch[key].build(materials[key], full);
      if (!m) continue;
      m.matrixAutoUpdate = false; m.receiveShadow = full; m.castShadow = shadows && full && key !== 'lava'; if (key === 'shade') m.renderOrder = 1;
      ch.group.add(m); ch[key] = null;
    }
  }

  // ---- signs ----------------------------------------------------------------
  const texCache = {}, postGeo = new THREE.CylinderGeometry(0.06, 0.07, 3.6, 6), post0 = new Float32Array(postGeo.getAttribute('position').count * 3);
  postGeo.setAttribute('color', new THREE.BufferAttribute(post0.slice().fill(0.12), 3)); postGeo.setAttribute('glow', new THREE.BufferAttribute(post0, 3));
  const signMat = k => texCache[k] ||= new THREE.MeshBasicMaterial({ map: signTexture(k), color: new THREE.Color(1.1, 1.1, 1.1) });
  for (const sg of SIGNS) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2), signMat(sg.kind));
    m.position.copy(toWorld(sg.s, sg.side * (halfWidth(sg.s) - 0.1), baseY(sg.s) + 3.2));
    m.rotation.y = -sg.side * 0.28;
    root.add(m);
    const post = new THREE.Mesh(postGeo, materials.metal); post.position.copy(m.position); post.position.y -= 1.9; post.position.z -= 0.08; root.add(post);
  }
  const banner = (s, text, color) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(10, 2), new THREE.MeshBasicMaterial({
      map: textTexture((g, w, h) => {
        g.fillStyle = '#070b1e'; g.fillRect(0, 0, w, h); g.fillStyle = color;
        g.font = 'bold 74px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4);
      }, 512, 102),
    }));
    m.position.copy(toWorld(s, 0, baseY(s) + 6.05)); m.position.z += 0.16;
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

  // shadow the course, not just the riders, but never the far ones
  const REACH = Math.min(620, 2.45 / theme.density);
  let materialList = [];
  root.traverse(o => { if (o.material) materialList.push(...[].concat(o.material)); });
  return {
    theme, ready: scenery.ready, get environment() { return scenery.environment; },
    update(t) { padTex.offset.y = -t * 1.6; scenery.update(t); },
    // moving obstacles depend on who is looking: call before drawing each view.
    // back: looking up the hill, as the mirror does
    animate(viewerS, t, back = false) {
      const lo = back ? viewerS - 210 : viewerS - 70, hi = back ? viewerS + 30 : viewerS + REACH;
      for (const c of chunks) c.group.visible = c.s + CH > lo && c.s < hi;
      scenery.look(viewerS, lo, hi, back);
      if (!back) obstacles.animate(viewerS, t);
    },
    follow(camera) { scenery.follow(camera); },
    dispose() {
      scene.remove(root); scenery.dispose();
      root.traverse(o => { if (!o.geometry?.shared) o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); });
      for (const m of new Set([...materialList, ...Object.values(materials)])) if (!m.userData.keep) { m.map?.dispose(); m.dispose(); }
    },
  };
}
