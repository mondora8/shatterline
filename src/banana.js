// Bananas: pick them up on the run, then throw one at the rider ahead, smack the rider
// alongside, or leave a peel behind for whoever is chasing. A hit means a slip.
import * as THREE from 'three';
import { LENGTH, HAZARDS, CHECKPOINTS, GAPS, WALLS, VENTS, centerX, groundY, halfWidth } from './course.js';

const MAX = 3, SLIP = 1.2;

// somewhere it is safe to ride over
export function isClear(at, d) {
  return Math.abs(d) <= halfWidth(at) - 2
    && !GAPS.some(g => at > g.s0 - 10 && at < g.s1 + 10) && !VENTS.some(v => Math.abs(v.s - at) < 8)
    && !WALLS.some(w => at > w.s0 - 4 && at < w.s1 + 4 && Math.abs(w.d - d) < 2)
    && !HAZARDS.some(h => Math.abs(h.s - at) < 14 && Math.abs(h.d - d) < h.r + h.amp + 2)
    && !CHECKPOINTS.some(c => at > c.s - 3 && at < c.s + 6);
}

// one banana every so often
export function findSpots() {
  const spots = [];
  for (let s = 95, k = 0; s < LENGTH - 140; s += 85, k++) {
    search: for (let ds = 0; ds < 60; ds += 3) for (const d of [[0, -3.5, 3.5], [3.5, 0, -3.5], [-3.5, 3.5, 0]][k % 3]) {
      const at = s + ds;
      if (!isClear(at, d)) continue;
      spots.push({ s: at, d });
      break search;
    }
  }
  return spots;
}

export function createBananas(scene, { onEvent }) {
  const skin = new THREE.MeshBasicMaterial({ color: 0xffe135 });
  const tip = new THREE.MeshBasicMaterial({ color: 0x8a5a14 });
  const body = new THREE.TorusGeometry(0.5, 0.13, 6, 10, Math.PI * 0.85);
  body.rotateZ(Math.PI * 1.075); body.translate(0, 0.35, 0);
  const end = new THREE.SphereGeometry(0.09, 5, 4);
  function mesh() {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(body, skin));
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(end, tip);
      m.position.set(side * 0.5 * Math.cos(Math.PI * 0.075), 0.35 - 0.5 * Math.sin(Math.PI * 0.075), 0);
      g.add(m);
    }
    g.scale.setScalar(1.5);
    g.visible = false;
    scene.add(g);
    return g;
  }
  let pickups = [];
  const place = () => { pickups = findSpots().map(spot => {
    const m = mesh(), y = groundY(spot.s, spot.d);
    m.position.set(centerX(spot.s) + spot.d, y + 0.55, -spot.s);
    return { ...spot, y, m };
  });

  // a ring on the snow marks each pickup from far off
  const ring = new THREE.RingGeometry(0.75, 1, 20); ring.rotateX(-Math.PI / 2);
  const ringSkin = new THREE.MeshBasicMaterial({ color: 0xffd21f, transparent: true, opacity: 0.75, depthWrite: false });
  for (const k of pickups) { k.ring = new THREE.Mesh(ring, ringSkin); k.ring.position.set(centerX(k.s) + k.d, k.y + 0.06, -k.s); k.ring.visible = false; scene.add(k.ring); } };

  let shots = [], peels = [], on = false, nextId = 1;
  const state = p => (p.ban ||= { ammo: 0, taken: new Set(), shield: 0, held: false, wait: null });
  const alive = p => !p.sim.dead && !p.sim.finished;
  const at = p => new THREE.Vector3(centerX(p.sim.s) + p.sim.d, p.sim.y + 0.9, -p.sim.s);

  function reset(riders, enabled) {
    on = enabled;
    for (const s of shots) scene.remove(s.m);
    for (const p of peels) scene.remove(p.m);
    shots = []; peels = [];
    for (const p of riders) p.ban = null;
    for (const k of pickups) k.m.visible = k.ring.visible = enabled;
  }

  // a rider this machine is in charge of gets hit
  function slip(p) {
    const b = state(p);
    if (!alive(p) || p.sim.slip > 0 || b.shield > 0) return false;
    p.sim.slip = SLIP; b.shield = SLIP + 2.5;
    onEvent('slip', p);
    return true;
  }

  function shoot(from, to, whack = false, ghost = false) {
    const m = mesh(); m.visible = true;
    const gap = Math.abs(to.sim.s - from.sim.s);
    const T = whack ? 0.15 : Math.max(0.35, Math.min(0.9, gap / 45));
    shots.push({ m, from: at(from), to, t: 0, T, whack, ghost });
  }

  function addPeel(owner, s, d, id) {
    const y = groundY(s, d);
    if (y === null) return false;
    const m = mesh(); m.visible = true;
    m.position.set(centerX(s) + d, y + 0.1, -s); m.rotation.x = -Math.PI / 2;
    peels.push({ m, s, d, owner, id, age: 0 });
    return true;
  }

  // use one banana: hit someone alongside, else throw ahead, else drop it
  function toss(p, rivals) {
    const b = state(p), r = p.sim;
    if (!on || b.ammo < 1 || !alive(p) || r.slip > 0) return;
    const live = rivals.filter(o => o !== p && alive(o));
    const beside = live.find(o => Math.abs(o.sim.s - r.s) < 3.5 && Math.abs(o.sim.d - r.d) < 3.2);
    const ahead = live.filter(o => o.sim.s - r.s > 0 && o.sim.s - r.s < 80).sort((x, y) => x.sim.s - y.sim.s)[0];
    const target = beside || ahead;
    if (target) {
      b.ammo--;
      shoot(p, target, !!beside);
      onEvent('toss', p, { target, whack: !!beside, T: shots[shots.length - 1].T });
    } else {
      const id = `${p.i}-${nextId++}-${Math.random().toString(36).slice(2, 6)}`;
      if (!addPeel(p, r.s - 2.2, r.d, id)) return;
      b.ammo--;
      onEvent('peel', p, { s: r.s - 2.2, d: r.d, id });
    }
  }

  place();

  return {
    // the course changed: move the pickups with it
    rebuild() {
      for (const k of pickups) scene.remove(k.m, k.ring);
      place();
    },
    reset, toss, slip, shoot, addPeel,
    ammo: p => state(p).ammo,
    removePeel(id) { const i = peels.findIndex(q => q.id === id); if (i >= 0) scene.remove(peels.splice(i, 1)[0].m); },
    // one physics step for a rider this machine drives (humans and bots, not the online rival)
    step(p, rivals, dt) {
      if (!on) return;
      const b = state(p), r = p.sim, prevS = p.prev.s;
      b.shield -= dt;
      const pressed = !!p.input.toss;
      if (p.bot) {
        const worth = b.ammo > 0 && rivals.some(o => o !== p && alive(o) && o.sim.s - r.s > -25 && o.sim.s - r.s < 60);
        if (!worth) b.wait = null;
        else if (b.wait === null) b.wait = p.bot.aimDelay();
        else if ((b.wait -= dt) <= 0) { b.wait = null; toss(p, rivals); }
      } else if (pressed && !b.held) toss(p, rivals);
      b.held = pressed;
      if (!alive(p)) return;
      for (let i = 0; i < pickups.length; i++) {
        const k = pickups[i];
        if (b.ammo < MAX && !b.taken.has(i) && k.s > prevS - 1.2 && k.s < r.s + 1.2 && Math.abs(r.d - k.d) < 1.5 && r.y - k.y < 2.4) {
          b.taken.add(i); b.ammo++;
          onEvent('pickup', p);
        }
      }
      for (let i = peels.length - 1; i >= 0; i--) {
        const q = peels[i];
        if ((q.owner !== p || q.age > 1.5) && r.grounded && q.s > prevS - 0.8 && q.s < r.s + 0.8 && Math.abs(r.d - q.d) < 1.3 && slip(p)) {
          scene.remove(q.m); peels.splice(i, 1);
          onEvent('gone', p, { id: q.id });
        }
      }
    },
    // once per frame: spin, fly, and hide what the watching player has already taken
    update(dt, clock, viewers, isLocal) {
      if (!on) return;
      for (let i = 0; i < pickups.length; i++) {
        const k = pickups[i];
        k.m.visible = k.ring.visible = !viewers.every(p => state(p).taken.has(i));
        k.m.rotation.y = clock * 2.4 + i;
        k.m.position.y = k.y + 0.7 + Math.sin(clock * 3 + i) * 0.12;
      }
      for (const q of peels) q.age += dt;
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.t += dt;
        const a = Math.min(1, s.t / s.T);
        s.m.position.lerpVectors(s.from, at(s.to), a);
        s.m.position.y += Math.sin(a * Math.PI) * (s.whack ? 0.6 : 2.2);
        s.m.rotation.set(s.t * 14, s.t * 9, 0);
        if (a < 1) continue;
        scene.remove(s.m); shots.splice(i, 1);
        if (s.ghost || !isLocal(s.to)) continue;
        // a thrown banana can be jumped; a smack alongside cannot
        if (!s.whack && !s.to.sim.grounded && s.to.sim.rail < 0) onEvent('dodge', s.to);
        else slip(s.to);
      }
    },
  };
}
