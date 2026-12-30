// What chases you: a rolling front of powder (or ash, or a snow plough's wake) with
// blocks tumbling at its foot. Drawn back to front for anyone looking up the hill at it.
import * as THREE from 'three';
import { baseY, centerX, halfWidth } from './course.js';
import { hash } from './kit.js';
import { TEX, boulder } from './land.js';

export function createAvalanche(scene) {
  const PUFFS = 96, N = 90, FLUNG = 18;
  // ---- the cloud: cards that always face the viewer, lit from above
  const card = new THREE.InstancedBufferGeometry();
  card.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  card.setIndex([0, 1, 2, 0, 2, 3]);
  const place = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4), look4 = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4);
  place.setUsage(THREE.DynamicDrawUsage); look4.setUsage(THREE.DynamicDrawUsage);
  card.setAttribute('place', place); card.setAttribute('look', look4); card.instanceCount = PUFFS;
  const cloud = new THREE.Mesh(card, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { lit: { value: new THREE.Color() }, dark: { value: new THREE.Color() }, under: { value: new THREE.Color() } }]),
    fog: true,
    vertexShader: `attribute vec4 place, look; varying vec2 vUv; varying vec4 vLook; varying float vUp;
      #include <fog_pars_vertex>
      void main(){ vec4 mvPosition = viewMatrix * vec4(place.xyz, 1.); float c = cos(look.x), s = sin(look.x); vec2 p = position.xy;
        mvPosition.xy += vec2(c * p.x - s * p.y, s * p.x + c * p.y) * place.w; gl_Position = projectionMatrix * mvPosition;
        vUv = (p * .5 + .5) * .5 + vec2(mod(look.y, 2.), floor(look.y / 2.)) * .5; vLook = look; vUp = (s * p.x + c * p.y) * .5 + .5;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 lit, dark, under; varying vec2 vUv; varying vec4 vLook; varying float vUp;
      #include <fog_pars_fragment>
      void main(){ vec4 t = texture2D(map, vUv); float a = smoothstep(.02, .75, t.a) * vLook.z; if (a < .01) discard;
        float k = clamp(t.r * 1.0 + (vUp - .5) * .40 + vLook.w * .28 - .02, 0., 1.); gl_FragColor = vec4(mix(dark, lit, k * k * (3. - 2. * k)) + under * pow(1. - t.r, 2.) * clamp(.75 - vLook.w * 2.2, 0., 1.), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }));
  cloud.material.uniforms.map = { value: TEX.puffs };
  cloud.frustumCulled = false; cloud.renderOrder = 4;
  scene.add(cloud);

  // ---- blocks breaking out of the front
  const rockMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const g = boulder(3).clone();
  const rocks = new THREE.InstancedMesh(g, rockMat, N + FLUNG);
  rocks.frustumCulled = false; rocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(rocks);
  const dummy = new THREE.Object3D();

  // ---- the city's pursuer: a driverless plough as wide as the street
  const machine = new THREE.Group();
  const skin = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.4, ...more });
  const add = (geo, mat, x, y, z, rx = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); machine.add(m); return m; };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), lamp = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
  const yellow = skin(0xd89a12), steel = skin(0x8a929c, { metalness: 0.75, roughness: 0.3 }), dark = skin(0x23262e), glass = skin(0x0a0d14, { roughness: 0.08 }), red = lamp(0xff2040, 3);
  { // the blade: a curved mouldboard
    const pts = Array.from({ length: 9 }, (_, i) => { const a = -0.7 + i / 8 * 1.75; return new THREE.Vector2(3 - Math.cos(a) * 1.55, 1.35 + Math.sin(a) * 1.5); }), P = [], I = [];
    for (const x of [-7.5, 7.5]) for (const p of pts) P.push(x, p.y, -p.x + 0.2); for (let i = 0; i < 8; i++) I.push(i, i + 1, i + 9, i + 1, i + 10, i + 9);
    const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); m.setIndex(I); m.computeVertexNormals(); add(m, skin(0xd89a12, { side: THREE.DoubleSide, roughness: 0.35, metalness: 0.55 }), 0, 0, 0);
  }
  add(box(15.2, 0.3, 0.2), steel, 0, 0.18, -2.15); add(box(15.1, 0.09, 0.09), red, 0, 2.72, -2.55);
  for (let i = -6.6; i <= 6.6; i += 2.2) add(box(0.34, 1.7, 0.05), dark, i, 1.35, -1.62, 0, 0.5);
  for (const x of [-5, 0, 5]) add(box(0.4, 0.5, 2.6), steel, x, 1.2, -0.4);
  add(box(9.6, 2.1, 6.2), yellow, 0, 2.7, 2.6); add(box(9.7, 0.5, 6.3), dark, 0, 1.8, 2.6); add(box(5.2, 2.3, 3.2), yellow, 0, 4.8, 2.0); add(box(4.7, 1.15, 0.1), glass, 0, 5.1, 0.36); add(box(5.4, 0.2, 3.5), dark, 0, 6.0, 2.0);
  for (const x of [-3.9, 3.9]) { add(new THREE.CylinderGeometry(0.2, 0.24, 2.6, 12), steel, x, 4.8, 4.6); add(box(1.9, 1.7, 7), dark, x * 1.42, 0.95, 2.4); for (let k = 0; k < 4; k++) add(new THREE.CylinderGeometry(0.7, 0.7, 2, 16), steel, x * 1.42, 0.8, -0.2 + k * 1.75, 0, Math.PI / 2); }
  for (const x of [-4.1, -3.3, 3.3, 4.1]) add(new THREE.CylinderGeometry(0.27, 0.27, 0.12, 16), lamp(0xfff0cc, 6), x, 3.3, -0.55, Math.PI / 2);
  for (const x of [-1.8, -0.6, 0.6, 1.8]) add(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 12), lamp(0xffffff, 5), x, 6.25, 0.5, Math.PI / 2);
  const beaconL = add(new THREE.SphereGeometry(0.28, 12, 8), lamp(0xff8a00, 5), -2.2, 6.35, 2.2), beaconR = add(new THREE.SphereGeometry(0.28, 12, 8), lamp(0xff2040, 5), 2.2, 6.35, 2.2);
  machine.visible = false; scene.add(machine);

  let look = {}, iced = 0;
  const ICE = new THREE.Color(0x4fc3ff), DEEP = new THREE.Color(0x0e4f9c);
  return {
    setTheme(c) {
      look = c; iced = 0;
      const u = cloud.material.uniforms; u.lit.value.setRGB(...c.lit); u.dark.value.setRGB(...c.dark); u.under.value.setRGB(...(c.under || [0, 0, 0]));
      rockMat.color.setRGB(...c.chunk); rockMat.emissive.setRGB(...(c.hot ? [0.5, 0.09, 0.01] : [0.02, 0.025, 0.035]));
      machine.visible = false;
    },
    update(aS, t, rider, frost = 0) {
      if (frost !== iced) { // stopped by a freeze: the whole front turns to ice
        this.setTheme(look); iced = frost;
        const u = cloud.material.uniforms; u.lit.value.lerp(ICE, frost * 0.85); u.dark.value.lerp(DEEP, frost * 0.8); u.under.value.multiplyScalar(1 - frost);
        rockMat.color.lerp(ICE, frost * 0.8); rockMat.emissive.lerp(DEEP, frost * 0.6);
      }
      const on = aS > -150; cloud.visible = rocks.visible = on; machine.visible = !!look.machine && aS > -100;
      if (!on) return;
      const hw = halfWidth(Math.max(0, aS)) + 2;
      // the last mountain's slide is bigger than the rest, and grows as you near the end
      const grow = look.giant ? 1.2 + Math.max(0, Math.min(1, (aS - 1200) / 900)) * 0.45 : 1;
      if (machine.visible) {
        const y = baseY(aS) + 0.2 + Math.sin(t * 23) * 0.04;
        machine.position.set(centerX(aS), y, -(aS - 3.5));
        machine.rotation.x = -Math.atan((baseY(aS - 4) - baseY(aS + 4)) / 8);
        machine.scale.x = Math.min(1.2, (hw * 2) / 15);
        beaconL.visible = Math.sin(t * 9) > 0; beaconR.visible = !beaconL.visible;
      }
      // the furthest puffs first. Each boils up out of the front, rolls over it and falls behind
      for (let i = 0; i < PUFFS; i++) {
        const deep = 1 - i / (PUFFS - 1), plough = look.machine, back = 0.4 + deep * deep * 26 + (plough ? 2 : 0), s = aS - back;
        const life = (t * (0.16 + hash(i, 5) * 0.16) + hash(i, 6)) % 1, rise = Math.sin(Math.min(1, life * 1.15) * Math.PI * 0.62);
        const tall = (plough ? 5.5 : 10.5) * (0.42 + 0.58 * Math.min(1, deep * 2.4 + 0.12)), u = (i * 0.618034) % 1 * 2 - 1, crest = 0.52 + 0.48 * Math.sin(u * 5.1 + t * 0.35) * Math.sin(u * 2.3 - t * 0.21 + 1.2), y = hash(i, 12) * 0.35 + rise * tall * (0.3 + 0.7 * hash(i, 13)) * (0.6 + 0.65 * crest);
        const size = (1.9 + deep * 3.2 + hash(i, 14) * 1.6) * grow * (0.72 + life * 0.6) * (plough ? 0.85 : 1);
        const spread = plough && back < 9 ? Math.sign(u) * (0.78 + Math.abs(u) * 0.5) : u * 1.06;
        place.setXYZW(i, centerX(s) + spread * hw + Math.sin(t * 1.3 + i) * 0.4, baseY(s) + (0.5 + y) * grow, -(s + life * 2.2), size);
        look4.setXYZW(i, (hash(i, 15) - 0.5) * 1.4 + t * (hash(i, 16) - 0.5) * 0.9, i % 4, Math.min(1, life * 6) * Math.min(1, (1 - life) * 3.2) * (0.72 + deep * 0.28), Math.min(1, y / 9) - 0.12);
      }
      place.needsUpdate = look4.needsUpdate = true;
      for (let i = 0; i < N; i++) {
        const back = Math.pow(hash(i, 2), 1.6) * 9 - 1.6, s = aS - back;
        const roll = (t * (1.3 + hash(i, 5)) + hash(i, 6) * 6) % (Math.PI * 2);
        const size = (0.14 + Math.pow(hash(i, 4), 2.6) * 1.05) * grow * (look.machine ? 0.6 : 1);
        dummy.position.set(centerX(s) + (hash(i, 1) * 2 - 1) * hw, baseY(s) + size * 0.5 + Math.abs(Math.sin(roll)) * (0.5 + hash(i, 3) * 2.2) * grow, -(s + Math.max(0, Math.cos(roll)) * 1.6));
        dummy.rotation.set(-roll * 2, hash(i, 7) * 6, roll * 0.5);
        dummy.scale.set(size, size * 0.8, size * 0.9);
        dummy.updateMatrix();
        rocks.setMatrixAt(i, dummy.matrix);
      }
      // blocks flung ahead of the slide, hugging the walls so they never read as hazards
      const gap = rider ? rider.s - aS : 1e9;
      const near = Math.max(0, Math.min(1, (42 - gap) / 28));
      for (let i = 0; i < FLUNG; i++) {
        const u = (t * (0.75 + hash(i, 21) * 0.5) + hash(i, 22)) % 1;
        const s = aS + u * (gap + 22);
        const side = i % 2 ? 1 : -1;
        const size = i < near * FLUNG ? 0.18 + hash(i, 23) * 0.5 : 0;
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
    },
  };
}
