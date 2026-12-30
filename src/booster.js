// Boosters: nitro and avalanche freeze are carried, one at a time, and used with a button.
// An ice shield is worn from the moment it is picked up until something breaks it.
// What each one does to the ride is in sim.js; this is where they lie, look and get used.
import * as THREE from 'three';
import { LENGTH, centerX, groundY } from './course.js';
import { isClear, findSpots as bananaSpots } from './banana.js';

export const BOOSTERS = {
  nitro: { name: 'NITRO', icon: '⚡', color: 0xff9a2e, seconds: 3 },
  freeze: { name: 'FREEZE', icon: '❄️', color: 0x6fe6ff, seconds: 4 },
  shield: { name: 'ICE SHIELD', icon: '🛡️', color: 0x9db8ff },
};
// the order they lie in down the mountain: only two shields a run
const ORDER = ['nitro', 'freeze', 'shield', 'nitro', 'freeze', 'nitro', 'shield', 'nitro'];

export function findSpots() {
  const bananas = bananaSpots(), spots = [], gap = (LENGTH - 480) / (ORDER.length - 1);
  ORDER.forEach((type, k) => {
    for (let ds = 0; ds < 110; ds += 3) for (const d of [[4.5, -4.5, 0], [-4.5, 4.5, 0]][k % 2]) {
      const s = 200 + k * gap + ds;
      if (!isClear(s, d) || groundY(s, d) === null || bananas.some(b => Math.abs(b.s - s) < 9 && Math.abs(b.d - d) < 3)) continue;
      spots.push({ s, d, type });
      return;
    }
  });
  return spots;
}

function shapes() {
  const flat = (pts, depth) => {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 });
    g.translate(0, 0, -depth / 2);
    return [g];
  };
  const flake = [];
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI / 3, turn = g => flake.push(g.rotateZ(a));
    turn(new THREE.BoxGeometry(0.1, 1.05, 0.1));
    for (const end of [-1, 1]) for (const side of [-1, 1]) turn(new THREE.BoxGeometry(0.07, 0.26, 0.09).translate(0, 0.13, 0).rotateZ(side * 0.8).translate(0, 0.27, 0).rotateZ(end > 0 ? 0 : Math.PI));
  }
  return {
    nitro: flat([[0.12, 0.6], [-0.34, -0.06], [-0.04, -0.06], [-0.14, -0.6], [0.34, 0.12], [0.03, 0.12]], 0.14),
    freeze: flake,
    shield: flat([[0, 0.55], [0.44, 0.38], [0.4, -0.1], [0.22, -0.4], [0, -0.58], [-0.22, -0.4], [-0.4, -0.1], [-0.44, 0.38]], 0.12),
  };
}

export function createBoosters(scene, { onEvent }) {
  const geo = shapes(), orb = new THREE.SphereGeometry(0.95, 20, 14), ring = new THREE.RingGeometry(0.95, 1.25, 28).rotateX(-Math.PI / 2);
  const skins = Object.fromEntries(Object.entries(BOOSTERS).map(([type, { color }]) => [type, {
    icon: new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.5) }),
    orb: new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false }),
    ring: new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }),
  }]));
  let pickups = [], on = false;
  const place = () => {
    pickups = findSpots().map(spot => {
      const m = new THREE.Group(), icon = new THREE.Group(), y = groundY(spot.s, spot.d), skin = skins[spot.type];
      for (const g of geo[spot.type]) icon.add(new THREE.Mesh(g, skin.icon));
      const ball = new THREE.Group(), base = new THREE.Mesh(ring, skin.ring);
      ball.add(icon, new THREE.Mesh(orb, skin.orb)); base.position.y = 0.06;
      ball.scale.setScalar(1.45); base.scale.setScalar(1.3); m.add(ball, base); m.position.set(centerX(spot.s) + spot.d, y, -spot.s); m.visible = on;
      scene.add(m);
      return { ...spot, y, m, ball, icon };
    });
  };
  const state = p => (p.boost ||= { item: null, taken: new Set(), held: false, wait: null });
  const alive = p => !p.sim.dead && !p.sim.finished;

  function use(p) {
    const b = state(p), r = p.sim;
    if (!on || !b.item || !alive(p)) return;
    const type = b.item;
    b.item = null; b.wait = null;
    r[type] = BOOSTERS[type].seconds;
    onEvent('use', p, type);
  }

  place();
  return {
    rebuild() { for (const k of pickups) scene.remove(k.m); place(); },
    reset(riders, enabled) {
      on = enabled;
      for (const p of riders) p.boost = null;
      for (const k of pickups) k.m.visible = on;
    },
    get on() { return on; },
    get spots() { return pickups.map(({ s, d, type }) => ({ s, d, type })); },
    item: p => state(p).item,
    give(p, type) { state(p).item = type; },
    use,
    // where across the track the next one a bot could take lies, if it is close
    goal(p) {
      if (!on) return null;
      const b = state(p), r = p.sim;
      const k = pickups.find((q, i) => q.s > r.s && q.s < r.s + 55 && !b.taken.has(i) && !(q.type === 'shield' ? r.shield : b.item));
      return k ? k.d : null;
    },
    // one physics step for a rider this machine drives (humans and bots, not the online rival)
    step(p, dt) {
      if (!on) return;
      const b = state(p), r = p.sim, pressed = !!p.input.use;
      if (p.bot) {
        // a freeze is kept for when the slide is close; nitro goes as soon as they think of it
        if (!b.item || (b.item === 'freeze' && r.s - r.aS > 30)) b.wait = null;
        else if (b.wait === null) b.wait = p.bot.aimDelay();
        else if ((b.wait -= dt) <= 0 && r.grounded) use(p);
      } else if (pressed && !b.held) use(p);
      b.held = pressed;
      if (!alive(p)) return;
      pickups.forEach((k, i) => {
        if (b.taken.has(i) || k.s < p.prev.s - 1.3 || k.s > r.s + 1.3 || Math.abs(r.d - k.d) > 1.7 || r.y - k.y > 2.6) return;
        if (k.type === 'shield' ? r.shield : b.item) return; // hands full
        b.taken.add(i);
        if (k.type === 'shield') r.shield = true; else b.item = k.type;
        onEvent('pickup', p, k.type);
      });
    },
    // once per frame: turn, bob, and hide what the watching player has already taken
    update(clock, viewers) {
      if (!on) return;
      pickups.forEach((k, i) => {
        k.m.visible = !viewers.every(p => state(p).taken.has(i));
        k.icon.rotation.y = Math.sin(clock * 1.7 + i) * 0.9; // never edge-on for long
        k.ball.position.y = 1.5 + Math.sin(clock * 2.6 + i) * 0.13;
      });
    },
  };
}
