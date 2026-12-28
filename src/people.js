// Realistic riders: skinned human bodies posed directly from joint positions.
import * as THREE from 'three';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import kai from './people/kai.bin'; import zola from './people/zola.bin'; import freya from './people/freya.bin'; import mateo from './people/mateo.bin';
import thabo from './people/thabo.bin'; import mei from './people/mei.bin'; import viktor from './people/viktor.bin'; import leila from './people/leila.bin';
import * as pictures from './people/pictures.js';

const MESHES = { kai, zola, freya, mateo, thabo, mei, viktor, leila };
const BONES = ['pelvis', 'spine', 'chest', 'neck', 'head', 'uarmL', 'farmL', 'handL', 'thighL', 'shinL', 'footL', 'uarmR', 'farmR', 'handR', 'thighR', 'shinR', 'footR'];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Y = V(0, 1, 0);

function decode(bytes) {
  const raw = unzlibSync(bytes), len = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + len)));
  let at = 4 + len;
  // every component was stored on its own, as differences from the one before
  const plane = (Type, size, count) => {
    const out = new Type(size * count), wide = out.BYTES_PER_ELEMENT === 2;
    for (let k = 0; k < size; k++) {
      let last = 0;
      for (let i = 0; i < count; i++) {
        if (wide) { const z = raw[at + i] | raw[at + count + i] << 8; last = (last + (z >>> 1 ^ -(z & 1))) & 0xffff; } else last = (last + raw[at + i]) & 0xff;
        out[i * size + k] = last;
      }
      at += count * (wide ? 2 : 1);
    }
    return out;
  };
  const parts = {};
  for (const [name, [count, near, far, x, y, z, span]] of Object.entries(meta.parts)) {
    const p = plane(Uint16Array, 3, count), pos = new Float32Array(p.length), lo = [x, y, z];
    for (let i = 0; i < p.length; i++) pos[i] = lo[i % 3] + p[i] / 65535 * span;
    const shared = {
      position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(new Int8Array(plane(Uint8Array, 3, count).buffer), 3, true),
      uv: new THREE.BufferAttribute(plane(Uint16Array, 2, count), 2, true), skinIndex: new THREE.BufferAttribute(plane(Uint8Array, 4, count), 4), skinWeight: new THREE.BufferAttribute(plane(Uint8Array, 4, count), 4, true),
    };
    parts[name] = [near, far].map(n => {
      const g = new THREE.BufferGeometry();
      for (const k in shared) g.setAttribute(k, shared[k]);
      g.setIndex(new THREE.BufferAttribute(plane(Uint16Array, 1, n), 1));
      return g;
    });
  }
  const rig = {};
  for (const k in meta.rig) rig[k] = V(...meta.rig[k]);
  return { parts, rig };
}

const loaded = new Map();
const picture = (url, color) => {
  const img = new Image(); img.src = url;
  const t = new THREE.Texture(img); t.flipY = false; t.anisotropy = 4;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return img.decode().then(() => { t.needsUpdate = true; return t; });
};

// mesh, textures and materials for one rider, made once and shared
function load(id) {
  let d = loaded.get(id);
  if (d) return d;
  d = { ...decode(MESHES[id]), mats: null, textures: [] };
  loaded.set(id, d);
  d.ready = Promise.all([picture(pictures[`${id}Outfit`], true), picture(pictures[`${id}Folds`]), picture(pictures[`${id}Skin`], true), picture(pictures[`${id}Hair`], true)]).then(([outfit, folds, skin, hair]) => {
    d.textures = [outfit, folds, skin, hair];
    // a little of their own colour, so nobody turns to a silhouette on the darker mountains
    const own = (map, k, o) => new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: k, ...o });
    d.mats = {
      outfit: own(outfit, 0.1, { normalMap: folds, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.78 }),
      skin: own(skin, 0.07, { roughness: 0.56 }),
      hair: own(hair, 0.07, { roughness: 0.6, alphaTest: 0.42, side: THREE.DoubleSide }),
    };
  });
  return d;
}
// free the graphics memory of riders who are not in this race (they reload by themselves)
export function keepOnly(ids) { for (const [id, d] of loaded) if (!ids.includes(id)) for (const t of d.textures) t.dispose(); }

const basisOf = (a, b, c) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b, c));
// a frame from a limb's direction and the side its joint bends towards
const frame = (dir, side) => {
  const y = dir.clone().normalize(), z = side.clone().addScaledVector(y, -side.dot(y)).normalize();
  return basisOf(y.clone().cross(z), y, z);
};
// facing `fwd`, with `up` as the spine
export const facing = (up, fwd) => {
  const y = up.clone().normalize(), z = fwd.clone().addScaledVector(y, -fwd.dot(y)).normalize();
  return basisOf(y.clone().cross(z), y, z);
};
const flat = v => V(v.x, 0, v.z).normalize();

export function createBody(id, castShadow) {
  const data = load(id), { rig } = data;
  const group = new THREE.Group();
  const bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; group.add(b); return b; });
  const rest = Object.fromEntries(BONES.map(n => [n, n === 'pelvis' ? rig.hips : rig[n]]));
  const skeleton = new THREE.Skeleton(bones, BONES.map(n => new THREE.Matrix4().makeTranslation(-rest[n].x, -rest[n].y, -rest[n].z)));
  const meshes = [];
  let far = false, gone = false;
  data.ready.then(() => {
    if (gone) return;
    for (const name of ['outfit', 'skin', 'hair']) {
      const m = new THREE.SkinnedMesh(data.parts[name][+far], data.mats[name]);
      m.frustumCulled = false; m.castShadow = castShadow && name !== 'hair'; m.userData.part = name;
      m.bind(skeleton, new THREE.Matrix4());
      group.add(m); meshes.push(m);
    }
  });

  const at = {}, turn = {};
  const limbs = ['L', 'R'].map(S => {
    const chain = (a, b, c, side) => {
      const p = [rest[a + S], rest[b + S], rest[c + S]];
      const u = p[1].clone().sub(p[0]), l = p[2].clone().sub(p[1]);
      side ||= p[1].clone().sub(p[0].clone().lerp(p[2], u.length() / (u.length() + l.length())));
      return { l1: u.length(), l2: l.length(), q1: frame(u, side).invert(), q2: frame(l, side).invert() };
    };
    const toe = flat(rig['toe' + S].clone().sub(rig['foot' + S]));
    return { S, arm: chain('uarm', 'farm', 'hand'), leg: chain('thigh', 'shin', 'foot', V(0, 0, 1)), foot: facing(Y, toe).invert() };
  });
  const bend = (root, target, l1, l2, pole) => {
    const dir = target.clone().sub(root), dist = Math.max(Math.abs(l1 - l2) + 0.02, Math.min(l1 + l2 - 0.002, dir.length()));
    dir.normalize();
    const a = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    return { side, joint: root.clone().addScaledVector(dir, a).addScaledVector(side, h), end: root.clone().addScaledVector(dir, dist) };
  };
  const hang = (child, parent) => { at[child] = rest[child].clone().sub(rest[parent]).applyQuaternion(turn[parent]).add(at[parent]); };
  const mat = new THREE.Matrix4(), ONE = V(1, 1, 1);

  return {
    group, rig, ankle: rig.footL.y - rig.sole.y, legs: limbs[0].leg.l1 + limbs[0].leg.l2,
    ready: data.ready,
    setFar(on) { if (on !== far) { far = on; for (const m of meshes) m.geometry = data.parts[m.userData.part][+far]; } },
    dispose() { gone = true; group.removeFromParent(); skeleton.dispose(); },
    // hips: point; pelvis, chest, head: rotations; per side: ankle, toe direction, knee pole, hand, elbow pole
    pose(p) {
      at.pelvis = p.hips; turn.pelvis = p.pelvis;
      turn.spine = p.pelvis.clone().slerp(p.chest, 0.55); turn.chest = p.chest;
      turn.head = p.head; turn.neck = p.chest.clone().slerp(p.head, 0.5);
      hang('spine', 'pelvis'); hang('chest', 'spine'); hang('neck', 'chest'); hang('head', 'neck');
      limbs.forEach(({ S, arm, leg, foot }, i) => {
        const side = p.sides[i];
        hang('thigh' + S, 'pelvis'); hang('uarm' + S, 'chest');
        const k = bend(at['thigh' + S], side.ankle, leg.l1, leg.l2, side.knee);
        turn['thigh' + S] = frame(k.joint.clone().sub(at['thigh' + S]), k.side).multiply(leg.q1);
        turn['shin' + S] = frame(k.end.clone().sub(k.joint), k.side).multiply(leg.q2);
        at['shin' + S] = k.joint; at['foot' + S] = k.end;
        turn['foot' + S] = (side.foot || facing(Y, side.toe)).clone().multiply(foot);
        const e = bend(at['uarm' + S], side.hand, arm.l1, arm.l2, side.elbow);
        turn['uarm' + S] = frame(e.joint.clone().sub(at['uarm' + S]), e.side).multiply(arm.q1);
        turn['farm' + S] = frame(e.end.clone().sub(e.joint), e.side).multiply(arm.q2);
        at['farm' + S] = e.joint; at['hand' + S] = e.end; turn['hand' + S] = turn['farm' + S];
      });
      BONES.forEach((n, i) => { bones[i].matrix.compose(at[n], turn[n], ONE); bones[i].matrixWorldNeedsUpdate = true; });
      return at;
    },
  };
}
