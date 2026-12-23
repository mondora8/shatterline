// Static low-poly course, sky, backdrop and the avalanche.
import * as THREE from 'three';
import {
  LENGTH, HAZARDS, GAPS, RAILS, PADS, SIGNS, KICKERS, CHECKPOINTS, SECTIONS,
  centerX, baseY, halfWidth, groundY, railD, railY,
} from './course.js';

export const toWorld = (s, d, y, out = new THREE.Vector3()) => out.set(centerX(s) + d, y, -s);

const C = h => new THREE.Color(h);
const hash = (a, b = 0) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

// neon pair per course section
const NEON = [
  [0x19e3ff, 0x7a5cff], [0x19e3ff, 0xff3df0], [0x7a5cff, 0x19e3ff], [0x21ffc0, 0x2f7bff],
  [0xff3df0, 0x7a5cff], [0x19e3ff, 0x21ffc0], [0x7a5cff, 0xff3df0], [0xff3df0, 0x19e3ff], [0x19e3ff, 0xff3df0],
].map(p => p.map(C));
function neonAt(s, side) {
  let i = 0;
  while (i + 1 < SECTIONS.length && s >= SECTIONS[i + 1][0]) i++;
  const c = NEON[i][side].clone();
  const next = SECTIONS[i + 1];
  if (next && next[0] - s < 30) c.lerp(NEON[i + 1][side], 1 - (next[0] - s) / 30);
  return c;
}

class Builder {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, ca, cb = ca, cc = ca) {
    this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    this.c.push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b, cc.r, cc.g, cc.b);
  }
  quad(a, b, c, d, ca, cb = ca, cc = ca, cd = ca) { this.tri(a, b, c, ca, cb, cc); this.tri(a, c, d, ca, cc, cd); }
  geo(g, matrix, color, jitter = 0) {
    const src = g.index ? g.toNonIndexed() : g;
    const pos = src.getAttribute('position');
    const v = new THREE.Vector3(), col = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      this.p.push(v.x, v.y, v.z);
      col.copy(color).multiplyScalar(1 + (hash(Math.floor(i / 3), v.x) - 0.5) * jitter);
      this.c.push(col.r, col.g, col.b);
    }
  }
  build(material, normals) {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (normals) g.computeVertexNormals();
    g.computeBoundingSphere();
    return new THREE.Mesh(g, material);
  }
}

const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function textTexture(draw, w = 256, h = 160) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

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
  const lit = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const add = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const CH = 100;
  const chunks = [];
  for (let i = -1; i <= Math.ceil((LENGTH + 250) / CH); i++) chunks[i + 1] = { lit: new Builder(), glow: new Builder(), add: new Builder() };
  const at = s => chunks[Math.max(0, Math.min(chunks.length - 1, Math.floor(s / CH) + 1))];
  const P = (s, d, y) => toWorld(s, d, y);

  // ---- snow floor ---------------------------------------------------------
  const snowA = C(0x8fb4e8), snowB = C(0x6d92d0), groove = C(0x5576b8);
  const floorColor = (s, d, hw, k) => {
    const col = snowA.clone().lerp(snowB, hash(s, d) * 0.9);
    if (k) col.lerp(C(0xd4e8ff), 0.6);
    const edge = Math.max(0, (Math.abs(d) - (hw - 3.5)) / 4.5);
    col.lerp(neonAt(s, d < 0 ? 0 : 1), Math.min(0.62, edge * 0.55));
    if (Math.floor(s / 12) % 2 === 0) col.lerp(groove, 0.14);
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
      if (top - next > 0.6 && !gs.length) b.quad(P(ss, -hwx - edgeW, top), P(ss, hwx + edgeW, top), P(ss, hwx + edgeW, next), P(ss, -hwx - edgeW, next), C(0x25407a));
    }

    // ---- walls
    for (const side of [-1, 1]) {
      const prof = (ss, h) => {
        const k = Math.round(ss);
        const j = i => hash(k * 0.37, i * 3 + side);
        const e = h + edgeW;
        const gapHere = GAPS.some(g => ss > g.s0 - 3 && ss < g.s1 + 3);
        const y = baseY(ss);
        return [
          [e, y - (gapHere ? 30 : 0.2)], [e + 0.2 + j(1) * 0.5, y + 1.6 + j(2)],
          [e + 1.2 + j(3) * 2.4, y + 5 + j(4) * 3], [e + 0.8 + j(5) * 3, y + 9 + j(6) * 5],
          [e + 6 + j(7) * 5, y + 13 + j(8) * 7],
        ].map(([d, yy]) => P(ss, side * d, yy));
      };
      if (s % 6 !== 0) continue;
      const A = prof(s, halfWidth(s)), B = prof(s + 6, halfWidth(s + 6));
      const nc = neonAt(s, side < 0 ? 0 : 1);
      const cols = [
        C(0x2b5a9e).lerp(nc, 0.55), C(0x21457f).lerp(nc, 0.28), C(0x17295c).lerp(nc, 0.1), C(0x101a40),
      ];
      const wb = at(s + 3).lit;
      for (let i = 0; i < 4; i++) {
        const c1 = cols[i].clone().multiplyScalar(0.75 + hash(s, i + side) * 0.55);
        const c2 = cols[i].clone().multiplyScalar(0.75 + hash(s + 1, i - side) * 0.55);
        if (side > 0) { wb.tri(A[i], A[i + 1], B[i], c1); wb.tri(B[i], A[i + 1], B[i + 1], c2); }
        else { wb.tri(A[i], B[i], A[i + 1], c1); wb.tri(B[i], B[i + 1], A[i + 1], c2); }
      }
      // embedded ice shards
      if (hash(s, side * 9) > 0.72) {
        const h = 2 + hash(s, 4) * 5;
        wb.geo(new THREE.ConeGeometry(0.9, h, 4), M(centerX(s) + side * (halfWidth(s) + edgeW + 1.4), baseY(s) + h * 0.3, -s, hash(s, 5) * 0.4 - 0.2, hash(s, 6) * 3, -side * 0.45),
          C(0x3a74bd).lerp(nc, 0.4), 0.35);
      }
      // neon strip with halo
      const gb = at(s + 3);
      const strip = (ss) => P(ss, side * (halfWidth(ss) + edgeW + 0.1), baseY(ss) + 1.05);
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
  const warn = C(0xff6200).multiplyScalar(1.9), deep = C(0x3a1a8a), black = C(0x000000);
  for (const g of GAPS) {
    const d0 = Math.max(g.d0, -halfWidth(g.s0) - 1.6), d1 = Math.min(g.d1, halfWidth(g.s0) + 1.6);
    const e0 = Math.max(g.d0, -halfWidth(g.s1) - 1.6), e1 = Math.min(g.d1, halfWidth(g.s1) + 1.6);
    const lip = KICKERS.find(k => Math.abs(k.s1 - g.s0) < 0.1)?.h || 0;
    for (const [s, a, z, off, h] of [[g.s0, d0, d1, -0.5, lip], [g.s1, e0, e1, 0.5, 0]]) {
      const y = baseY(s) + h + 0.04;
      const b = at(s);
      b.glow.quad(P(s + off, a, y), P(s + off, z, y), P(s, z, y), P(s, a, y), warn);
      // face of the chasm
      b.lit.quad(P(s, a, y - 0.05), P(s, z, y - 0.05), P(s, z, y - 26), P(s, a, y - 26), C(0x2c4a8c), C(0x2c4a8c), C(0x090b24), C(0x090b24));
      b.add.quad(P(s - off * 0.1, a, y), P(s - off * 0.1, z, y), P(s - off * 0.1, z, y + 1.5), P(s - off * 0.1, a, y + 1.5),
        C(0x66300a), C(0x66300a), black, black);
    }
    // side walls of partial chasms
    for (const [d, ok] of [[d0, g.d0 > -30], [d1, g.d1 < 30]]) {
      if (!ok) continue;
      for (let s = g.s0; s < g.s1; s += 2) {
        const b = at(s);
        b.lit.quad(P(s, d, baseY(s)), P(s + 2, d, baseY(s + 2)), P(s + 2, d, baseY(s + 2) - 24), P(s, d, baseY(s) - 24), C(0x223c78), C(0x223c78), C(0x090b24), C(0x090b24));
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

  // ---- hazards --------------------------------------------------------------
  const red = C(0xff2255), hotRed = C(0xff2255).multiplyScalar(2.2);
  const disc = (b, s, d, r) => {
    const y = baseY(s) + 0.06, n = 10;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, z = (i + 1) / n * Math.PI * 2;
      b.add.tri(P(s, d, y), P(s - Math.sin(a) * r, d + Math.cos(a) * r, y), P(s - Math.sin(z) * r, d + Math.cos(z) * r, y),
        C(0xaa1540), black, black);
    }
  };
  for (const h of HAZARDS) {
    const b = at(h.s), y = baseY(h.s), x = centerX(h.s) + h.d, z = -h.s;
    if (h.type === 'crystal') {
      disc(b, h.s, h.d, h.r * 2.2);
      const n = 5;
      for (let i = 0; i < n; i++) {
        const main = i === 0;
        const hh = main ? 3.4 : 1.3 + hash(h.s, i) * 1.5;
        const a = i * 1.7;
        const ox = main ? 0 : Math.cos(a) * h.r * 0.55, oz = main ? 0 : Math.sin(a) * 0.55;
        const rad = main ? h.r * 0.55 : h.r * 0.32;
        const m = M(x + ox, y + hh / 2 - 0.15, z + oz, oz * 0.5, hash(i, h.s) * 3, -ox * 0.45);
        b.glow.geo(new THREE.ConeGeometry(rad, hh, 5), m, C(0xd81e62), 1.1);
        b.glow.geo(new THREE.ConeGeometry(rad * 0.3, hh * 0.4, 5), m.clone().multiply(M(0, hh * 0.34, 0)), hotRed);
      }
    } else if (h.type === 'rock') {
      disc(b, h.s, h.d, h.r * 2);
      b.lit.geo(new THREE.DodecahedronGeometry(h.r, 0), M(x, y + 0.45, z, hash(h.s), hash(h.s, 2) * 3, 0, 1, 0.85, 0.8), C(0x3b3f63), 0.5);
      b.glow.geo(new THREE.TorusGeometry(h.r * 0.93, 0.08, 4, 8), M(x, y + 0.5, z, Math.PI / 2 - 0.25, 0, 0, 1, 0.82, 1), hotRed);
    } else if (h.type === 'log') {
      const w = h.r * 2;
      b.lit.geo(new THREE.CylinderGeometry(0.42, 0.48, w, 6), M(x, y + 0.4, z, 0, 0, Math.PI / 2), C(0x6b86c4), 0.35);
      b.glow.geo(new THREE.BoxGeometry(w, 0.13, 0.13), M(x, y + 0.82, z + 0.12), hotRed);
      b.glow.geo(new THREE.BoxGeometry(w, 0.08, 0.1), M(x, y + 0.34, z + 0.47), hotRed);
      b.add.quad(V(x - h.r, y + 0.07, z + 2.4), V(x + h.r, y + 0.07, z + 2.4), V(x + h.r, y + 0.07, z), V(x - h.r, y + 0.07, z), black, black, C(0x99102f), C(0x99102f));
    } else if (h.type === 'arch') {
      const w = halfWidth(h.s) + 1.6, cx = centerX(h.s);
      for (const sd of [-1, 1]) b.lit.geo(new THREE.CylinderGeometry(0.5, 0.9, 5, 5), M(cx + sd * w, y + 2.3, z), C(0x4a66a8), 0.3);
      b.lit.geo(new THREE.BoxGeometry(w * 2, 1.5, 0.8), M(cx, y + 3.1, z), C(0x2a3766), 0.3);
      b.glow.geo(new THREE.BoxGeometry(w * 2, 0.16, 0.9), M(cx, y + 2.28, z), hotRed);
      for (let i = -w + 1; i < w - 0.5; i += 1.2) b.glow.geo(new THREE.ConeGeometry(0.2, 0.5, 4), M(cx + i, y + 2.02, z, Math.PI), red, 0.6);
      b.add.quad(V(cx - w, y + 2.2, z), V(cx + w, y + 2.2, z), V(cx + w, y + 1.4, z), V(cx - w, y + 1.4, z), C(0x551025), C(0x551025), black, black);
    }
  }

  // ---- checkpoint, start and finish gates -----------------------------------
  const gate = (s, color, big) => {
    const b = at(s), w = halfWidth(s) + 1.1, y = baseY(s), cx = centerX(s), h = big ? 7 : 4.6;
    for (const sd of [-1, 1]) {
      b.glow.geo(new THREE.BoxGeometry(0.22, h, 0.22), M(cx + sd * w, y + h / 2, -s), color);
      b.lit.geo(new THREE.ConeGeometry(0.8, 1.2, 5), M(cx + sd * w, y + 0.5, -s), C(0x4a66a8));
    }
    if (big) b.glow.geo(new THREE.BoxGeometry(w * 2, 0.3, 0.3), M(cx, y + h, -s), color);
    else for (const sd of [-1, 1]) b.glow.geo(new THREE.BoxGeometry(2.4, 0.16, 0.16), M(cx + sd * (w - 1.2), y + h, -s), color);
  };
  for (let i = 1; i < CHECKPOINTS.length; i++) gate(CHECKPOINTS[i].s, C(0x3dff9a).multiplyScalar(2), false);
  gate(8, C(0x3df2ff).multiplyScalar(2), true);
  gate(LENGTH, C(0xffd23d).multiplyScalar(2.4), true);

  for (const ch of chunks) {
    for (const [key, mat] of [['lit', lit], ['glow', glow], ['add', add]]) {
      const m = ch[key].build(mat, key === 'lit');
      if (m) { m.matrixAutoUpdate = false; scene.add(m); }
    }
  }

  // ---- signs ----------------------------------------------------------------
  const texCache = {};
  const signMat = k => texCache[k] ||= new THREE.MeshBasicMaterial({ map: signTexture(k), color: new THREE.Color(1.25, 1.25, 1.25) });
  for (const sg of SIGNS) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2), signMat(sg.kind));
    m.position.copy(toWorld(sg.s, sg.side * (halfWidth(sg.s) - 0.1), baseY(sg.s) + 3.2));
    m.rotation.y = -sg.side * 0.28;
    scene.add(m);
  }
  const banner = (s, text, color) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(10, 2), new THREE.MeshBasicMaterial({
      map: textTexture((g, w, h) => {
        g.fillStyle = '#070b1e'; g.fillRect(0, 0, w, h); g.fillStyle = color;
        g.font = 'bold 74px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 4);
      }, 512, 102),
    }));
    m.position.copy(toWorld(s, 0, baseY(s) + 6));
    scene.add(m);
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
    scene.add(m);
  }

  const sky = createSky(); scene.add(sky);
  const peaks = createPeaks(); scene.add(peaks);

  return {
    sky, peaks,
    update(t) { padTex.offset.y = -t * 1.6; sky.material.uniforms.time.value = t; },
    follow(camera) {
      sky.position.copy(camera.position);
      peaks.position.set(camera.position.x, camera.position.y - 30, camera.position.z);
    },
  };
}

function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `
      uniform float time; varying vec3 v;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      void main(){
        vec3 n = normalize(v);
        float up = clamp(n.y, -0.2, 1.0);
        vec3 col = mix(vec3(0.045,0.045,0.16), vec3(0.004,0.006,0.03), smoothstep(0.0,0.6,up));
        float a = atan(n.x, -n.z);
        for (int i = 0; i < 2; i++) {
          float fi = float(i);
          float band = 0.24 + fi*0.17 + 0.07*sin(a*3.0 + time*0.11 + fi*2.0) + 0.04*sin(a*7.0 - time*0.17);
          float k = exp(-pow((n.y-band)*11.0, 2.0)) * (0.5 + 0.5*sin(a*23.0 + sin(a*5.0+time*0.2)*3.0));
          k *= smoothstep(-0.01, 0.1, n.y - band + 0.08);
          col += mix(vec3(0.02,0.55,0.38), vec3(0.33,0.08,0.6), fi) * k * 0.55;
        }
        vec2 g = floor(vec2(a*140.0, n.y*140.0));
        col += step(0.9965, h(g)) * smoothstep(0.05,0.3,up) * (0.4 + 0.6*sin(time*2.0 + h(g+3.0)*30.0)*0.5);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 12), mat);
  m.renderOrder = -10; m.frustumCulled = false;
  return m;
}

function createPeaks() {
  const b = new Builder();
  for (let i = 0; i < 46; i++) {
    const a = i / 46 * Math.PI * 2;
    const r = 250 + hash(i, 1) * 90, h = 55 + hash(i, 2) * 85;
    b.geo(new THREE.ConeGeometry(30 + hash(i, 3) * 45, h, 5), M(Math.sin(a) * r, h / 2 - 20, -Math.cos(a) * r, 0, hash(i, 4) * 3, 0), C(0x141c4a), 0.6);
  }
  const m = b.build(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), false);
  m.renderOrder = -9; m.frustumCulled = false;
  return m;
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
  return {
    update(aS, t, rider) {
      const hw = halfWidth(Math.max(0, aS)) + 2;
      for (let i = 0; i < N; i++) {
        const back = Math.pow(hash(i, 2), 1.3) * 22 - 1;
        const s = aS - back;
        const lift = Math.max(0, 1 - back / 30);
        const roll = (t * (1.2 + hash(i, 5)) + hash(i, 6) * 6) % (Math.PI * 2);
        const size = 0.45 + hash(i, 4) * 1.5 * (0.5 + lift * 0.5);
        const y = baseY(s) + hash(i, 3) * 6.5 * lift + Math.abs(Math.sin(roll)) * 1.6;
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
        p.scale.setScalar(6 + hash(i, 13) * 6 + wob);
      });
    },
  };
}
