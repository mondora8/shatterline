// Low-poly snowboarder with IK legs bound to the board, pose blending,
// a kinematic (never jittering) scarf, shatter shards and a carve trail.
import * as THREE from 'three';
import { centerX, centerSlope, baseY } from './course.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const PALETTES = [
  { jacket: 0x3457e8, pants: 0x1c2145, scarf: 0xff7a1a, board: 0x3df2ff, helmet: 0xf2f4ff },
  { jacket: 0xc22fd6, pants: 0x231641, scarf: 0xb6ff3d, board: 0xff4fc3, helmet: 0x2b2f45 },
  { jacket: 0x19a866, pants: 0x0f2f2a, scarf: 0xffe23d, board: 0x3dff9a, helmet: 0x16302b },
  { jacket: 0xe0483a, pants: 0x35141c, scarf: 0xffffff, board: 0xffb02e, helmet: 0xffd9b0 },
  { jacket: 0xdfe6ff, pants: 0x3a4170, scarf: 0xff4466, board: 0xa98bff, helmet: 0x5a3fd0 },
];

function ik(root, target, l1, l2, pole, outJoint, outEnd) {
  const dir = target.clone().sub(root);
  let dist = dir.length();
  dir.normalize();
  dist = clamp(dist, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.001);
  const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  outJoint.copy(root).addScaledVector(dir, a).addScaledVector(side, h);
  outEnd.copy(root).addScaledVector(dir, dist);
}

const mat = (color, glow = 0.16) => new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow, flatShading: true });

function limb(material, r0, r1) {
  const g = new THREE.CylinderGeometry(r1, r0, 1, 6, 1);
  return new THREE.Mesh(g, material);
}
function place(mesh, a, b) {
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  const d = b.clone().sub(a);
  const len = d.length();
  mesh.quaternion.setFromUnitVectors(UP, d.divideScalar(len || 1));
  mesh.scale.set(1, len, 1);
}

const basePose = () => ({
  hipX: 0, hipY: 0.72, hipZ: 0, leanX: 0.2, leanZ: 0, twist: 0.5,
  hfx: 0.22, hfy: 0.98, hfz: -0.66, hbx: 0.16, hby: 0.92, hbz: 0.56,
  yaw: 0, roll: 0, pitch: 0, look: 0,
});

export function createRiderModel(scene, palette) {
  const root = new THREE.Group();
  const board = new THREE.Group();
  board.rotation.order = 'YXZ';
  root.add(board);
  scene.add(root);

  const mJacket = mat(palette.jacket, 0.25), mPants = mat(palette.pants), mBoot = mat(0x11142a, 0.05);
  const mSkin = mat(0xe8b08a), mHelmet = mat(palette.helmet, 0.2), mGlove = mat(0x0f1230);
  const mBoard = new THREE.MeshBasicMaterial({ color: new THREE.Color(palette.board).multiplyScalar(1.3) });

  // board deck with upturned nose and tail
  const deck = new THREE.Group();
  const mid = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.05, 1.22), mat(0x1a1f3d));
  mid.position.y = 0.03;
  deck.add(mid);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.02, 1.2), mBoard);
  stripe.position.y = 0.012;
  deck.add(stripe);
  for (const e of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.045, 8, 1, false, e < 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI), mBoard);
    tip.scale.z = 1.3;
    tip.rotation.x = e < 0 ? 0.35 : -0.35;
    tip.position.set(0, 0.065, e * 0.67);
    deck.add(tip);
  }
  board.add(deck);

  const boots = [-1, 1].map(e => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.17, 0.17), mBoot);
    b.position.set(0.01, 0.14, e * 0.29);
    b.rotation.y = -e * 0.2;
    board.add(b);
    return b;
  });

  const thighs = [0, 1].map(() => limb(mPants, 0.125, 0.09));
  const shins = [0, 1].map(() => limb(mPants, 0.095, 0.078));
  const uppers = [0, 1].map(() => limb(mJacket, 0.09, 0.07));
  const fores = [0, 1].map(() => limb(mJacket, 0.072, 0.062));
  const hands = [0, 1].map(() => new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 0), mGlove));
  const knees = [0, 1].map(() => new THREE.Mesh(new THREE.IcosahedronGeometry(0.095, 0), mPants));
  const elbows = [0, 1].map(() => new THREE.Mesh(new THREE.IcosahedronGeometry(0.072, 0), mJacket));
  board.add(...thighs, ...shins, ...uppers, ...fores, ...hands, ...knees, ...elbows);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.56, 6), mJacket);
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.15, 0.2, 6), mPants);
  const head = new THREE.Group();
  head.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.155, 0), mSkin));
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.175, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.58), mHelmet);
  helmet.position.y = 0.025;
  const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.075, 0.08), mBoard);
  goggles.position.set(0, 0.02, -0.13);
  head.add(helmet, goggles);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.055, 4, 7), mat(palette.scarf, 0.7));
  collar.rotation.x = Math.PI / 2;
  board.add(torso, pelvis, head, collar);

  // scarf ribbon
  const SEG = 20;
  const scarfGeo = new THREE.BufferGeometry();
  const scarfPos = new Float32Array((SEG + 1) * 2 * 3);
  scarfGeo.setAttribute('position', new THREE.BufferAttribute(scarfPos, 3));
  const idx = [];
  for (let i = 0; i < SEG; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  scarfGeo.setIndex(idx);
  const scarf = new THREE.Mesh(scarfGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(palette.scarf).multiplyScalar(1.35), side: THREE.DoubleSide }));
  scarf.frustumCulled = false;
  scene.add(scarf);

  // soft shadow to judge height over the snow
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 10), new THREE.MeshBasicMaterial({ color: 0x02030c, transparent: true, opacity: 0.4, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2 - Math.atan(0.16);
  scene.add(shadow);

  const shards = createShards(scene, palette);
  const trail = createTrail(scene, palette);

  const pose = basePose();
  let landSpring = 0, landVel = 0, scarfVd = 0, scarfVy = 0, popT = 9, phase = 0, wasDead = false;

  const neck = V(), tmp = V();

  return {
    root, neck,
    event(e, r) {
      if (e.type === 'land') { landVel -= clamp(e.impact * 0.16, 0.5, 3.2); popT = 9; }
      if (e.type === 'jump') popT = 0;
      if (e.type === 'railOn') landVel -= 1.4;
      if (e.type === 'shatter') {
        toPos(r, tmp);
        shards.burst(tmp.add(V(0, 0.8, 0)), r.vs, r.vd, e.cause);
      }
      if (e.type === 'respawn') { trail.clear(); Object.assign(pose, basePose()); }
    },
    reset() { trail.clear(); shards.clear(); Object.assign(pose, basePose()); wasDead = false; popT = 9; landSpring = landVel = 0; },

    // v: interpolated view of the sim state
    update(v, dt, time, input, groundHeight) {
      const r = v.r;
      const hidden = r.dead;
      root.visible = scarf.visible = !hidden;
      shadow.visible = !hidden && groundHeight !== null;
      shards.update(dt);
      if (r.dead) { wasDead = true; trail.update(); return; }
      if (wasDead) { wasDead = false; }
      popT += dt;

      const t = basePose();
      const slope = centerSlope(v.s);
      const turn = clamp(r.vd / 12.5, -1, 1);
      const air = !r.grounded && r.rail < 0;
      const height = groundHeight === null ? 8 : v.y - groundHeight;

      if (r.rail >= 0) {
        // boardslide: board across the rail, knees soft, arms wide
        Object.assign(t, { yaw: 1.05, hipY: 0.64, leanX: 0.22, twist: 0.15, hfx: 0.12, hfy: 1.14, hfz: -0.86, hbx: 0.05, hby: 1.08, hbz: 0.84, look: 0.5 });
        t.roll = Math.sin(time * 7) * 0.04;
        t.hipX = Math.sin(time * 5.3) * 0.035;
      } else if (r.slamming) {
        Object.assign(t, { hipY: 0.47, leanX: 0.34, pitch: -0.34, twist: 0.7, hfx: 0.3, hfy: 0.52, hfz: -0.62, hbx: -0.05, hby: 1.3, hbz: 0.5 });
      } else if (air) {
        const falling = r.vy < -5 && height < 2.2;
        if (falling) Object.assign(t, { hipY: 0.77, leanX: 0.14, hfx: 0.18, hfy: 1.08, hfz: -0.82, hbx: 0.08, hby: 1.02, hbz: 0.76 });
        else if (r.air > 0.2 && height > 1.7) {
          // tucked with an indy grab
          Object.assign(t, { hipY: 0.5, leanX: 0.42, twist: 0.5, hbx: 0.2, hby: 0.11, hbz: 0.03, hfx: 0.0, hfy: 1.28, hfz: -0.75, pitch: 0.08 });
          t.yaw = -turn * 0.45;
          t.roll = -turn * 0.18;
        } else Object.assign(t, { hipY: 0.57, leanX: 0.24, hfy: 1.12, hby: 1.02, hfz: -0.72, hbz: 0.66 });
        if (popT < 0.16) Object.assign(t, { hipY: 0.82, pitch: 0.38, leanZ: 0.14, hfy: 1.2 });
        t.yaw += -turn * 0.2;
      } else if (r.braking) {
        // heel-side speed check: board across the hill, sitting back against the edge
        Object.assign(t, { yaw: 1.3 - turn * 0.25, roll: 0.44, hipX: -0.22, hipY: 0.55, leanX: 0.3, twist: 0.1, hfx: 0.5, hfy: 0.94, hfz: -0.55, hbx: 0.46, hby: 0.9, hbz: 0.5 });
      } else {
        const k = Math.abs(turn);
        t.yaw = -Math.atan2(r.vd, r.vs) * 1.35;
        if (turn > 0.02) { // toe side: hips driven over the toes, knees to the snow
          t.roll = -0.6 * k;
          t.hipX = 0.11 * k; t.hipY = 0.72 - 0.15 * k; t.leanX = 0.2 + 0.08 * k; t.twist = 0.5 + 0.15 * k;
          t.hfx = 0.3; t.hfy = 0.98 - 0.16 * k; t.hfz = -0.7; t.hbx = 0.22; t.hby = 0.92 - 0.2 * k; t.hbz = 0.62;
        } else if (turn < -0.02) { // heel side: sit back over the heels, chest up, hands forward
          t.roll = 0.6 * k;
          t.hipX = -0.2 * k; t.hipY = 0.72 - 0.19 * k; t.leanX = 0.2 + 0.26 * k; t.twist = 0.5 - 0.15 * k;
          t.hfx = 0.22 + 0.34 * k; t.hfy = 0.98 - 0.06 * k; t.hfz = -0.62; t.hbx = 0.16 + 0.3 * k; t.hby = 0.92; t.hbz = 0.5;
        } else {
          t.hipY = 0.71 + Math.sin(time * 9) * 0.012;
        }
      }
      // skidding on a banana: the board whips side to side
      if (r.slip > 0) { t.yaw += Math.sin(r.slip * 13) * 1.3; t.roll = Math.sin(r.slip * 17) * 0.4; }
      // landing compression spring
      landVel += (-landSpring * 190 - landVel * 17) * dt;
      landSpring += landVel * dt;

      const rate = popT < 0.2 ? 22 : 11;
      for (const key in t) pose[key] = damp(pose[key], t[key], rate, dt);

      // ---- place root
      root.position.set(centerX(v.s) + v.d, v.y, -v.s);
      root.rotation.set(0, -Math.atan(slope), 0);
      const pitchSlope = r.grounded ? Math.atan2(r.vy, r.vs) : clamp(Math.atan2(r.vy, r.vs) * 0.45, -0.3, 0.3);
      board.rotation.set(pitchSlope + pose.pitch, pose.yaw, pose.roll);

      // ---- skeleton (board space: +x toes, -z nose)
      const hipY = clamp(pose.hipY + landSpring * 0.6, 0.38, 0.86);
      // upright-ish body even when the board is on edge
      const hips = V(pose.hipX + Math.sin(pose.roll) * hipY * 0.25, hipY + 0.1, pose.hipZ);
      const spine = V(pose.leanX - landSpring * 0.5, 1, pose.leanZ).normalize();
      const chest = hips.clone().addScaledVector(spine, 0.44);
      const fwd = V(Math.cos(pose.twist), 0, -Math.sin(pose.twist));
      fwd.addScaledVector(spine, -fwd.dot(spine)).normalize();
      const noseSide = spine.clone().cross(fwd).normalize();
      if (noseSide.z > 0) noseSide.negate();

      pelvis.position.copy(hips);
      torso.position.copy(hips).addScaledVector(spine, 0.3);
      const basis = new THREE.Matrix4().makeBasis(noseSide, spine, fwd);
      const q = new THREE.Quaternion().setFromRotationMatrix(basis);
      torso.quaternion.copy(q); pelvis.quaternion.copy(q);
      torso.scale.set(1.05, 1, 0.72);

      const headPos = chest.clone().addScaledVector(spine, 0.27);
      head.position.copy(headPos);
      head.rotation.set(0, -pose.yaw * 0.85 + pose.look * 0.4, 0);
      collar.position.copy(chest).addScaledVector(spine, 0.14);

      const joint = V(), end = V();
      [-1, 1].forEach((e, i) => { // 0 front, 1 back
        const hipJ = hips.clone().add(V(0, -0.02, e * 0.11));
        const ankle = V(0, 0.2, e * 0.29);
        ik(hipJ, ankle, 0.42, 0.42, V(1, 0.1, e * 0.45), joint, end);
        place(thighs[i], hipJ, joint); place(shins[i], joint, end);
        knees[i].position.copy(joint);
        boots[i].position.y = 0.14;

        const shoulder = chest.clone().addScaledVector(noseSide, -e * 0.23).addScaledVector(spine, 0.04);
        const hand = i === 0 ? V(pose.hfx, pose.hfy, pose.hfz) : V(pose.hbx, pose.hby, pose.hbz);
        hand.y += landSpring * 0.35 + Math.sin(time * 8 + i * 2) * 0.014;
        ik(shoulder, hand, 0.33, 0.33, V(-0.35, -0.45, e * 0.8), joint, end);
        place(uppers[i], shoulder, joint); place(fores[i], joint, end);
        elbows[i].position.copy(joint);
        hands[i].position.copy(end);
      });

      // ---- scarf: rebuilt from the neck every frame, so it cannot jitter
      root.updateMatrixWorld(true);
      neck.copy(collar.position).applyMatrix4(board.matrixWorld);
      scarfVd = damp(scarfVd, r.vd, 6, dt);
      scarfVy = damp(scarfVy, r.grounded ? 0 : r.vy, 5, dt);
      phase += dt * (7 + r.vs * 0.22);
      const droop = clamp(1 - r.vs / 26, 0, 1);
      const bx = -Math.atan(slope);
      for (let i = 0; i <= SEG; i++) {
        const u = i / SEG, dist = u * 2.1;
        const wave = Math.sin(phase - i * 0.55) * 0.13 * u;
        const px = neck.x + Math.sin(bx) * dist - scarfVd * 0.075 * u * u * 2 + wave;
        const py = neck.y - droop * u * u * 1.1 - clamp(scarfVy * 0.05, -0.8, 0.8) * u * u + Math.sin(phase * 1.3 - i * 0.7) * 0.085 * u + dist * 0.14;
        const pz = neck.z + Math.cos(bx) * dist * 0.95;
        const w = 0.085 * (1 - u * 0.45);
        const tw = Math.sin(phase * 0.6 - i * 0.35) * 0.5 + 0.6;
        scarfPos.set([px - Math.cos(tw) * w, py - Math.sin(tw) * w, pz, px + Math.cos(tw) * w, py + Math.sin(tw) * w, pz], i * 6);
      }
      scarfGeo.attributes.position.needsUpdate = true;

      if (groundHeight !== null) {
        shadow.position.set(root.position.x, groundHeight + 0.045, root.position.z);
        const k = clamp(1 - height / 14, 0.35, 1);
        shadow.scale.set(k, k * 1.3, 1);
      }

      // carve trail
      if (r.grounded) trail.push(root.position, board.rotation.y - Math.atan(slope), r.braking);
      else trail.gap();
      trail.update();
    },
    setVisible(v) { root.visible = scarf.visible = v; shadow.visible = v; },
    // out of the way for one view only; the returned function puts it back
    veil() {
      const parts = [root, scarf, shadow], was = parts.map(o => o.visible);
      parts.forEach(o => { o.visible = false; });
      return () => parts.forEach((o, i) => { o.visible = was[i]; });
    },
  };

  function toPos(r, out) { return out.set(centerX(r.s) + r.d, Math.max(r.y, baseY(r.s) - 4), -r.s); }
}

function createShards(scene, palette) {
  const N = 90;
  const mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.2),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), N);
  mesh.frustumCulled = false; mesh.visible = false;
  const cols = [palette.jacket, palette.scarf, palette.board, 0xbfe9ff, 0xffffff, palette.pants];
  const col = new THREE.Color();
  for (let i = 0; i < N; i++) mesh.setColorAt(i, col.setHex(cols[i % cols.length]).multiplyScalar(1.3));
  scene.add(mesh);
  const parts = Array.from({ length: N }, () => ({ p: V(), v: V(), r: V(), w: V(), s: 1 }));
  const dummy = new THREE.Object3D();
  let life = 0, floor = 0;
  return {
    burst(at, vs, vd, cause) {
      life = 1.4; mesh.visible = true;
      floor = cause === 'fall' || cause === 'face' ? at.y - 30 : at.y - 0.7;
      for (const q of parts) {
        q.p.copy(at).add(V((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 1.3, (Math.random() - 0.5) * 0.7));
        q.v.set((Math.random() - 0.5) * 13 + vd * 0.3, Math.random() * 11 - 1, -vs * (0.15 + Math.random() * 0.3) + (Math.random() - 0.5) * 8);
        q.r.set(Math.random() * 6, Math.random() * 6, 0);
        q.w.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, 0);
        q.s = 0.4 + Math.random() * 1.1;
      }
    },
    clear() { life = 0; mesh.visible = false; },
    update(dt) {
      if (life <= 0) { mesh.visible = false; return; }
      life -= dt;
      parts.forEach((q, i) => {
        q.v.y -= 22 * dt;
        q.p.addScaledVector(q.v, dt);
        if (q.p.y < floor) { q.p.y = floor; q.v.y *= -0.35; q.v.multiplyScalar(0.8); }
        q.r.addScaledVector(q.w, dt);
        dummy.position.copy(q.p);
        dummy.rotation.set(q.r.x, q.r.y, 0);
        dummy.scale.setScalar(q.s * Math.min(1, life * 2.5));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function createTrail(scene, palette) {
  const N = 90;
  const pos = new Float32Array(N * 2 * 3), col = new Float32Array(N * 2 * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  const pts = [];
  let broken = true;
  const tint = new THREE.Color(palette.board).lerp(new THREE.Color(0xffffff), 0.6);
  return {
    push(p, yaw, wide) {
      const last = pts[0];
      if (last && !broken && last.p.distanceToSquared(p) < 0.35) return;
      pts.unshift({ p: p.clone(), w: wide ? 0.5 : 0.13, start: broken });
      broken = false;
      if (pts.length > N) pts.pop();
    },
    gap() { broken = true; },
    clear() { pts.length = 0; broken = true; this.update(); },
    update() {
      for (let i = 0; i < N; i++) {
        const q = pts[Math.min(i, pts.length - 1)];
        let a = 0;
        if (q && i < pts.length) a = (1 - i / N) ** 2 * 0.2 * (q.start || pts[i - 1]?.start ? 0 : 1);
        const x = q ? q.p.x : 0, y = q ? q.p.y + 0.05 : -999, z = q ? q.p.z : 0, w = q ? q.w : 0;
        pos.set([x - w, y, z, x + w, y, z], i * 6);
        col.set([tint.r * a, tint.g * a, tint.b * a, tint.r * a, tint.g * a, tint.b * a], i * 6);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
}
