// Obstacles for every track. Still ones are baked into the course chunks; anything that
// moves, falls, switches or collapses is its own mesh, posed for whoever is looking.
// Danger always glows red/orange, whatever the track.
import * as THREE from 'three';
import { TRACK, HAZARDS, VENTS, WALLS, PLATFORMS, BRIDGES, centerX, baseY, halfWidth, moveD, isLive, beat } from './course.js';
import { C, hash, V, M, Builder } from './kit.js';

export function createHazards({ root, theme, at, P, materials }) {
  const id = TRACK.id;
  const red = C(0xff2255), hot = C(0xff2255).multiplyScalar(2.2), fire = C(0xff6a10).multiplyScalar(2.4);
  const black = C(0x000000);
  const disc = (b, s, d, r, color = C(0xaa1540)) => {
    const y = baseY(s) + 0.06, n = 10;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, z = (i + 1) / n * Math.PI * 2;
      b.add.tri(P(s, d, y), P(s - Math.sin(a) * r, d + Math.cos(a) * r, y), P(s - Math.sin(z) * r, d + Math.cos(z) * r, y), color, black, black);
    }
  };
  const box = (b, w, h, d, m, color, jitter) => b.geo(new THREE.BoxGeometry(w, h, d), m, color, jitter);
  const cone = (b, r, h, n, m, color, jitter) => b.geo(new THREE.ConeGeometry(r, h, n), m, color, jitter);
  const cyl = (b, r0, r1, h, n, m, color, jitter) => b.geo(new THREE.CylinderGeometry(r0, r1, h, n), m, color, jitter);

  // ---- shapes, drawn around the origin into { lit, glow }
  const spike = (b, h, x, y, z) => {
    if (id === 'forest') { // a pine right on the trail
      cyl(b.lit, 0.3, 0.4, 1.4, 5, M(x, y + 0.6, z), C(0x4a3426), 0.3);
      for (let i = 0; i < 3; i++) cone(b.lit, h.r * (1.15 - i * 0.27), 1.7, 6, M(x, y + 1.5 + i * 0.95, z, 0, i, 0), C(0x1f5a48), 0.5);
      b.glow.geo(new THREE.TorusGeometry(h.r * 0.75, 0.07, 4, 8), M(x, y + 0.35, z, Math.PI / 2), hot);
    } else if (id === 'city') { // a steel pylon with a warning beacon
      box(b.lit, h.r * 0.7, 3.2, h.r * 0.7, M(x, y + 1.6, z), C(0x39406c), 0.3);
      for (let i = 0; i < 3; i++) box(b.glow, h.r * 0.75, 0.22, h.r * 0.75, M(x, y + 0.7 + i * 0.9, z), hot);
      cone(b.glow, 0.28, 0.5, 4, M(x, y + 3.45, z), hot);
    } else {
      const look = { glacier: [0xd81e62, 0xff2255], inferno: [0x35202a, 0xff5a10], apocalypse: [0xb0c8f0, 0xff2255] }[id];
      const body = C(look[0]), tip = C(look[1]).multiplyScalar(2.2);
      const sink = id === 'glacier' ? b.glow : b.lit;
      for (let i = 0; i < 5; i++) {
        const main = i === 0, hh = main ? 3.4 : 1.3 + hash(h.s, i) * 1.5, a = i * 1.7;
        const ox = main ? 0 : Math.cos(a) * h.r * 0.55, oz = main ? 0 : Math.sin(a) * 0.55;
        const m = M(x + ox, y + hh / 2 - 0.15, z + oz, oz * 0.5, hash(i, h.s) * 3, -ox * 0.45);
        cone(sink, main ? h.r * 0.55 : h.r * 0.32, hh, 5, m, body, id === 'glacier' ? 1.1 : 0.4);
        cone(b.glow, (main ? h.r * 0.55 : h.r * 0.32) * 0.34, hh * 0.4, 5, m.clone().multiply(M(0, hh * 0.34, 0)), tip);
      }
      if (id !== 'glacier') b.glow.geo(new THREE.TorusGeometry(h.r * 0.8, 0.08, 4, 8), M(x, y + 0.2, z, Math.PI / 2), tip);
    }
  };
  const rock = (b, h, x, y, z) => {
    if (id === 'city') { // a stalled vehicle / traffic barrier
      box(b.lit, h.r * 1.8, 0.75, 1.5, M(x, y + 0.45, z), C(0x2e3a70), 0.3);
      box(b.lit, h.r * 1.2, 0.55, 1.0, M(x, y + 1.05, z), C(0x555f9c), 0.3);
      for (const sx of [-1, 1]) box(b.glow, 0.32, 0.18, 0.1, M(x + sx * h.r * 0.65, y + 0.55, z + 0.78), hot);
      box(b.glow, h.r * 1.85, 0.1, 1.55, M(x, y + 0.82, z), hot);
      return;
    }
    const body = { glacier: 0x3b3f63, forest: 0x46525a, inferno: 0x241a1e, apocalypse: 0x465472 }[id] || 0x3b3f63;
    b.lit.geo(new THREE.DodecahedronGeometry(h.r, 0), M(x, y + 0.45, z, hash(h.s), hash(h.s, 2) * 3, 0, 1, 0.85, 0.8), C(body), 0.5);
    if (id === 'forest' || id === 'apocalypse') b.lit.geo(new THREE.DodecahedronGeometry(h.r * 0.62, 0), M(x, y + 0.45 + h.r * 0.45, z, 0.3, 1, 0, 1, 0.45, 0.8), C(0xc8dcea), 0.2);
    b.glow.geo(new THREE.TorusGeometry(h.r * 0.93, 0.08, 4, 8), M(x, y + 0.5, z, Math.PI / 2 - 0.25, 0, 0, 1, 0.82, 1), id === 'inferno' ? fire : hot);
  };
  const beam = (b, h, x, y, z) => { // lies across the snow: jump it
    const w = h.r * 2;
    const body = { glacier: 0x6b86c4, forest: 0x5a3e2a, inferno: 0x2a1c22, city: 0xd8d8f0, apocalypse: 0x7f9cd0 }[id];
    if (id === 'city') {
      box(b.lit, w, 0.5, 0.4, M(x, y + 0.55, z), C(body));
      for (let i = -h.r + 0.6; i < h.r; i += 1.4) box(b.glow, 0.5, 0.52, 0.43, M(x + i, y + 0.55, z, 0, 0, 0.5), hot);
      for (const sx of [-1, 1]) box(b.lit, 0.2, 0.6, 0.6, M(x + sx * (h.r - 0.2), y + 0.2, z), C(0x39406c));
    } else {
      cyl(b.lit, 0.42, 0.48, w, 6, M(x, y + 0.4, z, 0, 0, Math.PI / 2), C(body), 0.35);
      if (id === 'forest') for (let i = 0; i < 5; i++) cyl(b.lit, 0.05, 0.14, 0.7, 4, M(x - h.r + w * (i + 0.5) / 5, y + 0.8, z, 0.6 - hash(i, h.s), 0, 0.5), C(0x4a3426));
    }
    box(b.glow, w, 0.13, 0.13, M(x, y + 0.84, z + 0.12), id === 'inferno' ? fire : hot);
    box(b.glow, w, 0.08, 0.1, M(x, y + 0.34, z + 0.47), id === 'inferno' ? fire : hot);
  };
  const block = (b, h, x, y, z) => {
    const body = id === 'city' ? 0x454d80 : 0x88b8e8;
    box(b.lit, h.r * 1.9, 1.7, 1.4, M(x, y + 0.85, z), C(body), 0.25);
    for (const dy of [0.12, 1.62]) box(b.glow, h.r * 1.95, 0.12, 1.45, M(x, y + dy, z), hot);
    if (id === 'city') for (let i = -1; i <= 1; i++) box(b.glow, 0.25, 1.4, 1.46, M(x + i * h.r * 0.6, y + 0.85, z, 0, 0, 0.5), hot);
  };
  const pool = (b, h, x, y, z) => {
    if (id === 'forest') { // tree stump
      cyl(b.lit, h.r * 0.55, h.r * 0.75, 0.3, 7, M(x, y + 0.14, z), C(0x5a3e2a), 0.4);
      cyl(b.lit, h.r * 0.56, h.r * 0.56, 0.08, 7, M(x, y + 0.32, z), C(0xdcecf0), 0.2);
      b.glow.geo(new THREE.TorusGeometry(h.r * 0.8, 0.09, 4, 9), M(x, y + 0.1, z, Math.PI / 2), hot);
      return;
    }
    const molten = id === 'inferno';
    const surface = C(molten ? 0xff5206 : id === 'glacier' ? 0x0a1440 : 0x2a3a66).multiplyScalar(molten ? 1.7 : 1);
    const n = 12, rim = molten ? fire : hot;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, e = (i + 1) / n * Math.PI * 2;
      const pt = (t, k) => V(x + Math.cos(t) * h.r * k, y + 0.07, z + Math.sin(t) * h.len / 2 * k);
      (molten ? b.glow : b.lit).tri(V(x, y + 0.07, z), pt(a, 1), pt(e, 1), molten ? surface.clone().multiplyScalar(0.7 + hash(h.s, i) * 0.8) : surface);
      b.glow.quad(pt(a, 1), pt(e, 1), pt(e, 1.14), pt(a, 1.14), rim);
    }
  };
  const roller = (b, h) => {
    cyl(b.lit, 0.45, 0.45, h.r * 2, 7, M(0, 0, 0, 0, 0, Math.PI / 2), C(id === 'city' ? 0x555f9c : 0x5a3e2a), 0.5);
    for (const sx of [-0.9, 0, 0.9]) b.glow.geo(new THREE.TorusGeometry(0.47, 0.07, 4, 8), M(sx * h.r, 0, 0, 0, Math.PI / 2), hot);
  };
  const arch = (b, h, x, y, z) => {
    const w = halfWidth(h.s) + 1.6, cx = centerX(h.s);
    const post = { glacier: 0x4a66a8, forest: 0x4a3426, inferno: 0x241a1e, city: 0x39406c, apocalypse: 0x5a70a0 }[id];
    for (const sd of [-1, 1]) cyl(b.lit, 0.5, 0.9, 5, 5, M(cx + sd * w, y + 2.3, z), C(post), 0.3);
    box(b.lit, w * 2, id === 'city' ? 1.9 : 1.5, 0.8, M(cx, y + 3.2, z), C(post).multiplyScalar(0.7), 0.3);
    box(b.glow, w * 2, 0.16, 0.9, M(cx, y + 2.28, z), hot);
    for (let i = -w + 1; i < w - 0.5; i += 1.2) {
      if (id === 'forest') cyl(b.lit, 0.03, 0.12, 0.6, 4, M(cx + i, y + 2.2, z, Math.PI, 0, hash(i, h.s) - 0.5), C(0x35261c));
      else if (id !== 'city') cone(b.glow, 0.2, 0.5, 4, M(cx + i, y + 2.02, z, Math.PI), red, 0.6);
    }
    b.glow.geo(new THREE.ConeGeometry(0.5, 0.5, 3), M(cx, y + 3.3, z + 0.45, Math.PI / 2), hot);
    b.add.quad(V(cx - w, y + 2.2, z), V(cx + w, y + 2.2, z), V(cx + w, y + 1.4, z), V(cx - w, y + 1.4, z), C(0x551025), C(0x551025), black, black);
  };
  const DRAW = { spike, rock, log: beam, block, pool, arch };

  // ---- place everything
  const dynamic = [];
  const own = (build, shadow) => {
    const b = { lit: new Builder(), glow: new Builder(), add: new Builder() };
    build(b);
    const g = new THREE.Group();
    for (const [key, mat] of [['lit', materials.prop], ['glow', materials.glow], ['add', materials.add]]) {
      const m = b[key].build(mat, key === 'lit');
      if (m) g.add(m);
    }
    root.add(g);
    return g;
  };
  for (const h of HAZARDS) {
    const b = at(h.s), y = baseY(h.s), x = centerX(h.s) + h.d, z = -h.s;
    const moving = h.amp || h.fall || h.duty;
    if (h.type === 'spike') disc(b, h.s, h.d, h.r * 2.2);
    if (h.type === 'rock' && !h.fall) disc(b, h.s, h.d, h.r * 2);
    if (h.type === 'log') b.add.quad(V(x - h.r, y + 0.07, z + 2.4), V(x + h.r, y + 0.07, z + 2.4), V(x + h.r, y + 0.07, z), V(x - h.r, y + 0.07, z), black, black, C(0x99102f), C(0x99102f));
    if (h.fall) { // where it will land, visible long before it does
      if (h.type === 'log') b.glow.geo(new THREE.BoxGeometry(h.r * 2, 0.04, 0.25), M(x, y + 0.08, z), hot);
      else { disc(b, h.s, h.d, h.r * 1.8, C(0xff3060)); b.glow.geo(new THREE.TorusGeometry(h.r, 0.08, 4, 14), M(x, y + 0.1, z, Math.PI / 2), hot); }
    }
    if (!moving) { DRAW[h.type](b, h, x, y, z); continue; }
    if (h.amp) { // show the track it slides along
      for (const e of [-1, 1]) b.glow.geo(new THREE.BoxGeometry(0.3, 0.05, 0.9), M(x + e * h.amp, y + 0.08, z), hot);
      b.glow.geo(new THREE.BoxGeometry(h.amp * 2, 0.04, 0.09), M(x, y + 0.07, z), red);
    }
    let obj, pose;
    if (h.type === 'roller') {
      obj = own(o => roller(o, h));
      pose = (s, t) => { const d = moveD(h, t); obj.position.set(centerX(h.s) + d, y + 0.45, z); obj.rotation.x = t * 7; };
    } else if (h.type === 'block') {
      obj = own(o => block(o, h, 0, 0, 0));
      pose = (s, t) => obj.position.set(centerX(h.s) + moveD(h, t), y, z);
    } else if (h.type === 'burst') {
      const molten = id === 'inferno';
      b.lit.geo(new THREE.TorusGeometry(h.r, 0.22, 4, 9), M(x, y + 0.08, z, Math.PI / 2), C(0x2a1c22));
      b.glow.geo(new THREE.TorusGeometry(h.r * 0.55, 0.1, 4, 9), M(x, y + 0.1, z, Math.PI / 2), fire);
      obj = own(o => {
        for (let i = 0; i < 5; i++) cone(o.glow, h.r * (0.75 - i * 0.1), 3.6 - i * 0.35, 6, M(Math.cos(i * 2.4) * h.r * 0.35, 1.6, Math.sin(i * 2.4) * 0.4), i % 2 ? fire : C(molten ? 0xffd23d : 0xe0f0ff).multiplyScalar(1.6), 0.4);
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
        b.lit.geo(new THREE.BoxGeometry(0.35, 1.4, 0.35), M(x + e * h.r, y + 0.7, z), C(0x39406c));
        b.glow.geo(new THREE.BoxGeometry(0.4, 0.2, 0.4), M(x + e * h.r, y + 1.45, z), hot);
      }
      b.glow.geo(new THREE.BoxGeometry(h.r * 2, 0.04, 0.12), M(x, y + 0.07, z), red);
      obj = own(o => {
        for (const yy of [0.4, 0.82]) {
          box(o.glow, h.r * 2, 0.11, 0.11, M(0, yy, 0), hot);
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
    b.lit.geo(new THREE.TorusGeometry(v.r, 0.25, 4, 10), M(x, y + 0.08, -v.s, Math.PI / 2), C(0x2a1c22));
    for (let i = 0; i < 3; i++) b.glow.geo(new THREE.BoxGeometry(v.r * 1.5, 0.05, 0.18), M(x, y + 0.09, -v.s - 0.6 + i * 0.6), C(0x3df2ff).multiplyScalar(2));
    const obj = own(o => {
      for (let i = 0; i < 4; i++) o.add.quad(V(-v.r * 0.7, 0, i * 0.3 - 0.45), V(v.r * 0.7, 0, i * 0.3 - 0.45), V(v.r * 0.3, 5, i * 0.3 - 0.45), V(-v.r * 0.3, 5, i * 0.3 - 0.45), C(0x567090), C(0x567090), black, black);
    });
    obj.position.set(x, y, -v.s);
    dynamic.push({ s: v.s, obj, pose: (s, t) => { obj.scale.y = 0.8 + Math.sin(t * 9 + v.s) * 0.2; obj.rotation.y = Math.sin(t * 2 + v.s) * 0.4; } });
  }

  // ---- shortcut walls: a fence, a barrier line or a ridge of rock
  for (const w of WALLS) for (let s = w.s0; s < w.s1; s += 4) {
    const b = at(s), e = Math.min(w.s1, s + 4), x = centerX(s + 2) + w.d, y = baseY(s + 2), z = -(s + 2), len = e - s;
    const lean = Math.atan2(centerX(e) - centerX(s), len);
    if (id === 'forest') {
      b.lit.geo(new THREE.CylinderGeometry(0.16, 0.2, 1.7, 5), M(centerX(s) + w.d, baseY(s) + 0.8, -s), C(0x5a3e2a), 0.3);
      for (const h of [0.55, 1.25]) b.lit.geo(new THREE.BoxGeometry(0.14, 0.16, len), M(x, y + h, z, -0.15, -lean), C(0x6a4a32), 0.3);
    } else b.lit.geo(new THREE.BoxGeometry(0.55, 1.3, len * 0.94), M(x, y + 0.6, z, -0.15, -lean), C(id === 'city' ? 0x39406c : 0x241a1e), 0.4);
    b.glow.geo(new THREE.BoxGeometry(0.2, 0.12, len * 0.94), M(x, y + 1.5, z, -0.15, -lean), id === 'inferno' ? fire : hot);
    if (s === w.s0) b.glow.geo(new THREE.ConeGeometry(0.45, 1, 5), M(centerX(s) + w.d, baseY(s) + 2.1, -s, Math.PI), hot);
  }

  // ---- sliding slabs over chasms
  for (const p of PLATFORMS) {
    const len = p.s1 - p.s0, mid = p.s0 + len / 2;
    const obj = own(o => {
      box(o.lit, p.w * 2, 1.2, len, M(0, -0.62, 0), C(id === 'city' ? 0x555f9c : 0x88b8e8), 0.3);
      for (const e of [-1, 1]) box(o.glow, 0.2, 0.14, len, M(e * p.w, 0.02, 0), C(0x3df2ff).multiplyScalar(2.2));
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
        box(o.lit, br.w * 2, wood ? 0.35 : 0.8, len * (wood ? 0.86 : 0.98), M(0, wood ? -0.2 : -0.42, 0), C({ forest: 0x6a4a32, city: 0x555f9c, inferno: 0x3a2a32 }[id] || 0xa8d0f8), 0.35);
        for (const e of [-1, 1]) box(o.glow, 0.14, 0.12, len, M(e * br.w, 0.03, 0), C(0xff6200).multiplyScalar(1.9));
        if (!wood) box(o.glow, br.w * 1.6, 0.02, 0.06, M((hash(s) - 0.5) * 0.4, 0.015, 0, 0, hash(s, 2) - 0.5), C(0x3a1a8a));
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
