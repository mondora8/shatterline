// Snowboarder: a human body with feet bound to the board, pose blending,
// a kinematic (never jittering) scarf, shatter shards and a carve trail.
import * as THREE from 'three';
import { centerX, centerSlope, baseY } from './course.js';
import { createBody, facing } from './people.js';
import { createDeck, STANCE } from './deck.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// a board on its tail with the base to the viewer: nose up, topsheet away
const LEANT = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, -1, 0));
const basePose = () => ({
  hipX: 0, hipY: 0.72, hipZ: 0, leanX: 0.2, leanZ: 0, twist: 0.5,
  hfx: 0.22, hfy: 0.98, hfz: -0.66, hbx: 0.16, hby: 0.92, hbz: 0.56,
  yaw: 0, roll: 0, pitch: 0, look: 0,
});

let disc = null;
function softDisc() {
  if (disc) return disc;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(0.45, 'rgba(255,255,255,.72)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return disc = new THREE.CanvasTexture(c);
}
const BUBBLE = new THREE.SphereGeometry(1.18, 28, 18);
const ICE = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: 'varying vec3 n, v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
  fragmentShader: 'varying vec3 n, v; void main(){ float rim = pow(1. - abs(dot(normalize(n), normalize(v))), 2.4); gl_FragColor = vec4(vec3(.16, .62, 1.) * (rim * .8 + .02), 1.); }',
});

export function createRiderModel(scene, castShadow) {
  const root = new THREE.Group();
  const board = new THREE.Group();
  board.rotation.order = 'YXZ';
  root.add(board);
  scene.add(root);
  let who = null, body = null, deck = null;

  // scarf ribbon
  const SEG = 20;
  const scarfGeo = new THREE.BufferGeometry();
  const scarfPos = new Float32Array((SEG + 1) * 2 * 3);
  scarfGeo.setAttribute('position', new THREE.BufferAttribute(scarfPos, 3));
  const idx = [];
  for (let i = 0; i < SEG; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  scarfGeo.setIndex(idx);
  const scarf = new THREE.Mesh(scarfGeo, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.95 }));
  scarf.frustumCulled = false;
  scene.add(scarf);

  // soft shadow to judge height over the snow
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: softDisc(), color: 0x02030c, transparent: true, opacity: castShadow ? 0.32 : 0.55, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2 - Math.atan(0.16);
  scene.add(shadow);

  const shards = createShards(scene);
  const trail = createTrail(scene);

  const pose = basePose();
  let landSpring = 0, landVel = 0, scarfVd = 0, scarfVy = 0, popT = 9, phase = 0, wasDead = false;

  const neck = V(), tmp = V();
  // an ice shield, clear in the middle and bright at the rim
  const bubble = new THREE.Mesh(BUBBLE, ICE); bubble.position.y = 0.95; bubble.visible = false; bubble.renderOrder = 3;
  root.add(bubble);

  return {
    root, neck,
    get who() { return who; },
    // become another rider: body, clothes, board and colours
    wear(next) {
      if (who === next) return;
      body?.dispose(); if (deck) { deck.removeFromParent(); deck.userData.dispose(); }
      who = next;
      body = createBody(who.id, castShadow); deck = createDeck(who);
      if (castShadow) deck.traverse(o => { o.castShadow = !!o.isMesh; });
      board.add(body.group, deck);
      scarf.material.color.setHex(who.scarf); scarf.material.emissive.setHex(who.scarf); scarf.material.emissiveIntensity = 0.3;
      shards.tint([...who.shard, who.tag, 0xbfe9ff, 0xffffff]);
    },
    get ready() { return body.ready; },
    get rig() { return body.rig; },
    setFar(on) { body?.setFar(on); },

    // on show in the rider select: off the board, standing it up beside them
    stand(at, turn, time) {
      root.visible = shadow.visible = true; scarf.visible = bubble.visible = false;
      root.position.copy(at); root.rotation.set(0, turn, 0); board.rotation.set(0, 0, 0);
      deck.position.set(0.1, 0.78, -0.56); deck.quaternion.setFromRotationMatrix(LEANT);
      const breath = Math.sin(time * 1.5), sway = Math.sin(time * 0.55);
      const up = V(-0.02 + breath * 0.004, 1, 0.03 + sway * 0.012);
      const chest = facing(up, V(1, 0, -0.10 + sway * 0.03));
      const toe = [V(1, 0, -0.3).normalize(), V(1, 0, 0.42).normalize()];
      body.pose({
        hips: V(0, body.legs + body.ankle - 0.012 - Math.abs(sway) * 0.002, -0.022 + sway * 0.006),
        pelvis: facing(V(0, 1, -0.045), V(1, 0, -0.04)), chest,
        head: facing(V(0, 1, 0.02 * sway), V(1, 0.02 + breath * 0.008, -0.06 + Math.sin(time * 0.42) * 0.16)),
        sides: [
          { ankle: V(0.02, body.ankle, -0.135), toe: toe[0], knee: V(1, 0, -0.1), hand: V(0.13, 1.10 * body.legs / 0.82, -0.45), elbow: V(-0.5, -0.8, -0.5) },
          { ankle: V(-0.03, body.ankle, 0.15), toe: toe[1], knee: V(1, 0, 0.35), hand: V(0.09 + breath * 0.004, body.legs * 0.96, 0.33), elbow: V(-0.6, 0, 0.6) },
        ],
      });
      shadow.position.copy(at).y += 0.03; shadow.scale.set(1, 1.2, 1);
    },
    event(e, r) {
      if (e.type === 'land') { landVel -= clamp(e.impact * 0.16, 0.5, 3.2); popT = 9; }
      if (e.type === 'jump') popT = 0;
      if (e.type === 'railOn') landVel -= 1.4;
      if (e.type === 'shatter' || e.type === 'shield') {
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
      bubble.visible = !!r.shield; bubble.rotation.y = time * 0.7;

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
          t.hipX = 0.04 * k; t.hipY = 0.72 - 0.13 * k; t.leanX = 0.2 - 0.34 * k; t.twist = 0.5 + 0.15 * k;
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
      const fwd = V(Math.cos(pose.twist), 0, -Math.sin(pose.twist));
      fwd.addScaledVector(spine, -fwd.dot(spine)).normalize();
      deck.position.set(0, 0, 0); deck.quaternion.identity();
      // the hips open less than the shoulders
      const hipFwd = V(Math.cos(pose.twist * 0.45), 0, -Math.sin(pose.twist * 0.45));
      const joint = body.pose({
        hips: hips.addScaledVector(UP, -0.04), pelvis: facing(UP.clone().lerp(spine, 0.6), hipFwd), chest: facing(spine, fwd),
        head: facing(V(pose.leanX * 0.25, 1, 0), V(0, -0.05, -1).applyAxisAngle(UP, -pose.yaw * 0.85 + pose.look * 0.4)),
        sides: [-1, 1].map((e, i) => { // 0 front, 1 back
          const hand = i === 0 ? V(pose.hfx, pose.hfy, pose.hfz) : V(pose.hbx, pose.hby, pose.hbz);
          hand.y += landSpring * 0.35 + Math.sin(time * 8 + i * 2) * 0.014;
          const toe = V(1, 0, 0).applyAxisAngle(UP, STANCE[i].turn);
          return { ankle: V(-0.035, body.ankle + 0.05, STANCE[i].z), toe, knee: V(1, 0.1, e * 0.45), hand, elbow: V(-0.35, -0.45, e * 0.8) };
        }),
      });

      // ---- scarf: rebuilt from the neck every frame, so it cannot jitter
      root.updateMatrixWorld(true);
      neck.copy(joint.neck).applyMatrix4(board.matrixWorld);
      scarfVd = damp(scarfVd, r.vd, 6, dt);
      scarfVy = damp(scarfVy, r.grounded ? 0 : r.vy, 5, dt);
      phase += dt * (7 + r.vs * 0.22);
      const droop = clamp(1 - r.vs / 26, 0, 1);
      const bx = -Math.atan(slope);
      for (let i = 0; i <= SEG; i++) {
        const u = i / SEG, dist = u * 1.5;
        const wave = Math.sin(phase - i * 0.55) * 0.13 * u;
        const px = neck.x + Math.sin(bx) * dist - scarfVd * 0.075 * u * u * 2 + wave;
        const py = neck.y - droop * u * u * 1.1 - clamp(scarfVy * 0.05, -0.8, 0.8) * u * u + Math.sin(phase * 1.3 - i * 0.7) * 0.085 * u + dist * 0.14;
        const pz = neck.z + Math.cos(bx) * dist * 0.95;
        const w = 0.048 * (1 - u * 0.4);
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

function createShards(scene) {
  const N = 90;
  const mesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.2),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), N);
  mesh.frustumCulled = false; mesh.visible = false;
  const col = new THREE.Color();
  for (let i = 0; i < N; i++) mesh.setColorAt(i, col.setHex(0xffffff));
  scene.add(mesh);
  const parts = Array.from({ length: N }, () => ({ p: V(), v: V(), r: V(), w: V(), s: 1 }));
  const dummy = new THREE.Object3D();
  let life = 0, floor = 0;
  return {
    tint(cols) { for (let i = 0; i < N; i++) mesh.setColorAt(i, col.setHex(cols[i % cols.length]).multiplyScalar(1.3)); mesh.instanceColor.needsUpdate = true; },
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

function createTrail(scene) {
  const N = 90;
  const pos = new Float32Array(N * 2 * 3), col = new Float32Array(N * 2 * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, fog: false, depthWrite: false, side: THREE.DoubleSide }));
  mesh.frustumCulled = false;
  scene.add(mesh);
  const pts = [];
  let broken = true;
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
        const r = 1 - a * 1.5, g = 1 - a * 1.25, b = 1 - a; // a groove pressed into the snow
        col.set([r, g, b, r, g, b], i * 6);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
}
