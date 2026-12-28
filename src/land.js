// The real-world look: baked surfaces and skies, and the materials that use them.
import * as THREE from 'three';
import * as pictures from './land/pictures.js';

const coarse = matchMedia('(pointer: coarse)').matches;
const image = url => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
export const clock = { value: 0 }; // seconds, shared by everything that flows

// ---- surfaces ---------------------------------------------------------------
// A picture holds height above brightness. In memory: bumps in red and green, brightness in blue, height in alpha.
function surface(url, depth) {
  const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  t.ready = image(url).then(im => {
    const n = im.width, c = document.createElement('canvas'); c.width = n; c.height = n * 2;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
    const src = g.getImageData(0, 0, n, n * 2).data, out = new Uint8Array(n * n * 4), m = n - 1, k = depth * n / 512;
    const h = (x, y) => src[(((y & m) * n) + (x & m)) * 4];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      const dx = (h(x - 1, y) - h(x + 1, y)) * 2 + h(x - 1, y - 1) - h(x + 1, y - 1) + h(x - 1, y + 1) - h(x + 1, y + 1);
      const dy = (h(x, y - 1) - h(x, y + 1)) * 2 + h(x - 1, y - 1) - h(x - 1, y + 1) + h(x + 1, y - 1) - h(x + 1, y + 1);
      const a = dx * k / 255, b = dy * k / 255, l = 1 / Math.sqrt(a * a + b * b + 1);
      out[i] = 127.5 + a * l * 127; out[i + 1] = 127.5 + b * l * 127; out[i + 2] = src[i + n * n * 4]; out[i + 3] = src[i];
    }
    t.dispose(); t.image = { data: out, width: n, height: n }; t.anisotropy = coarse ? 2 : 6; t.needsUpdate = true;
  });
  return t;
}
function picture(url, srgb = true) {
  const t = new THREE.Texture(); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.ready = image(url).then(im => { t.image = im; t.anisotropy = coarse ? 1 : 4; t.needsUpdate = true; });
  return t;
}
export const TEX = {
  rock: surface(pictures.rock, 2.6), snow: surface(pictures.snow, 0.9), ice: surface(pictures.ice, 1.5), bark: surface(pictures.bark, 1.6), lava: surface(pictures.lava, 1.2),
  bough: picture(pictures.bough), puffs: picture(pictures.puffs, false), fronts: picture(pictures.fronts, false),
};
TEX.fronts.wrapS = TEX.fronts.wrapT = THREE.RepeatWrapping;
export const ready = Promise.all(Object.values(TEX).map(t => t.ready)).catch(() => {});

// ---- materials --------------------------------------------------------------
// Every solid thing uses one of these: a standard material whose colour, bumps, gloss and
// inner light come from the snippet below. Position and direction are the mesh's own, so a
// texture stays put on something that moves.
function solid(body, { uniforms = {}, pars = '', attributes = '', extra = false, uv = false, ...options } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, ...options });
  const shared = { time: clock, ...uniforms };
  m.usesUv = uv; m.shared = shared;
  if (uv) m.defines = { ...m.defines, USE_UV: '' };
  const link = `varying vec3 vP; varying vec3 vN; varying vec3 vGlow; ${extra ? 'varying vec4 vExtra;' : ''}`;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 glow; ${extra ? 'attribute vec4 extra;' : ''} ${link} ${attributes}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvP = position; vN = normal; vGlow = glow; ${extra ? 'vExtra = extra;' : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${link} uniform float time; uniform mat3 normalMatrix;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      // sample a surface from three sides; out.xyz is the bump in the mesh's space, w unused
      vec4 around(sampler2D t, vec3 p, vec3 n, float k, out vec3 bump){
        vec3 w = pow(abs(n), vec3(5.)); w /= w.x + w.y + w.z;
        vec4 a = texture2D(t, p.zy * k), b = texture2D(t, p.xz * k), c = texture2D(t, p.xy * k);
        vec2 u = a.xy * 2. - 1., v = b.xy * 2. - 1., q = c.xy * 2. - 1.;
        bump = vec3(0., u.y, u.x) * w.x + vec3(v.x, 0., v.y) * w.y + vec3(q.x, q.y, 0.) * w.z;
        return a * w.x + b * w.y + c * w.z; }
      ${pars}`)
      .replace('#include <color_fragment>', `vec3 tint = vColor.rgb, bump = vec3(0.), light = vec3(0.), n0 = normalize(vN); float gloss = 1.; float dist = length(vViewPosition);\n${body}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gloss;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + normalMatrix * bump);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += light;');
  };
  m.customProgramCacheKey = () => body + pars + extra + uv;
  return m;
}
const GLINT = `float spark = dist < 26. ? step(.9975, h21(floor(vP.xz * 34.) + floor(vViewPosition.xy * 1.7))) * (1. - dist / 26.) : 0.;`;

// Each mountain's own set. L: the theme's land settings, linear colours.
export function createMaterials(L) {
  const u = v => ({ value: Array.isArray(v) ? new THREE.Vector3(...v) : v });
  const snowU = { snowTex: u(TEX.snow), snowCol: u(L.snow) };
  const capped = (tex, scale, amount, body, more = {}) => solid(`
      vec3 bs; vec4 t = around(surf, vP, n0, ${scale}, bs);
      float big = texture2D(surf, vP.xz * .021 + vP.y * .013).b;
      ${body}
            float up = n0.y + bs.y * .35 + (t.a - .5) * .42 + (big - .5) * .5, on = smoothstep(${amount} - .07, ${amount} + .07, up);
      vec4 sn = texture2D(snowTex, vP.xz * .31); vec3 cap = vec3(sn.x * 2. - 1., 0., sn.y * 2. - 1.);
      diffuseColor.rgb = mix(diffuseColor.rgb, snowCol * sn.b * 1.12, on); gloss = mix(gloss, .86, on); bump = mix(bump, cap * .35, on);
      light = mix(light, vec3(0.), on) + vGlow * (.35 + t.b * 1.1);`, { uniforms: { surf: u(tex), ...snowU }, pars: 'uniform sampler2D surf, snowTex; uniform vec3 snowCol;', ...more });
  const ROCK = `diffuseColor.rgb = tint * (.35 + t.b * 1.25) * (.62 + big * .8) * (.55 + .7 * smoothstep(.1, .62, t.a)); bump = bs * 1.15; gloss = .93 - t.b * .18;`;
  // ice glows a little from within, bluer where it is thick, and picks up the sky at an angle
  const ICE = `float rimmed = pow(1. - abs(dot(normalize(vViewPosition), normalize(normalMatrix * n0))), 2.);
      diffuseColor.rgb = tint * (.40 + t.b * 1.35); bump = bs * .55; gloss = .16 + t.b * .34;
      light = tint * (.05 + t.b * t.b * .55 + rimmed * .28) * ${(L.iceLight ?? 0.5).toFixed(2)};`;
  const amount = L.cover ?? 0.62;
  const rock = capped(TEX.rock, '.115', amount.toFixed(2), ROCK), ice = capped(TEX.ice, '.13', '.80', ICE);
  return {
    wall: L.wall === 'ice' ? capped(TEX.ice, '.062', amount.toFixed(2), ICE) : rock,
    rock, ice,
    // boulders near the line keep more of their face bare, so they stand out from the snow
    stone: capped(TEX.rock, '.34', (amount + 0.16).toFixed(2), ROCK),
    // the piste. extra: metres across, distance to the edge, black ice, loose snow
    floor: solid(`
      vec2 q = vP.xz; vec4 a = texture2D(snowTex, q * vec2(.23, .19)), b = texture2D(snowTex, q * .043 + .3), r = texture2D(rockTex, q * .09);
      float across = vExtra.x, edge = vExtra.y, loose = clamp(smoothstep(1.7, .3, edge + (b.a - .5) * 2.) + vExtra.w, 0., 1.);
      float comb = across * 34., soft = clamp(1.3 - fwidth(comb) * .42, 0., 1.) * (1. - loose) * smoothstep(.25, .55, b.a + .22);
      bump = vec3((a.x - .5) * .9 + (b.x - .5) * .7 + cos(comb) * .20 * soft, 0., (a.y - .5) * .9 + (b.y - .5) * .7);
      // lines other boards have carved
      float cut = 0., side = 0.;
      if (dist < 70.) for (int i = 0; i < 4; i++) { float f = float(i), w = across - (sin(vP.z * (.021 + f * .006) + f * 2.4) * (2.2 + f * 1.1) + sin(vP.z * .071 + f) * .7 + (f - 1.5) * 1.6), e = exp(-w * w * 90.) * smoothstep(.25, .6, textureLod(snowTex, vec2(f * .37, vP.z * .011), 2.).a); cut += e; side += e * w * 16.; }
      bump.x += side * .8 * (1. - loose);
      diffuseColor.rgb = tint * snowCol * (a.b * .80 + b.b * .34) * (1. - cut * .13) * (.90 + .16 * b.a);
      gloss = .80 - cut * .2;
      float bare = ${(L.bare ?? 0).toFixed(2)};
      if (bare > 0.) { // rock or road showing through where the cover is thin
        float thin = smoothstep(.02, .30, bare + (r.a - .5) * .55 + (b.a - .5) * .9 - loose * .5 ${L.road ? '+ exp(-pow((abs(across) - 2.6) * 1.4, 2.)) * .42' : ''} - .30);
        diffuseColor.rgb = mix(diffuseColor.rgb, bareCol * (.45 + r.b * 1.2), thin); gloss = mix(gloss, ${L.road ? '.24 + r.b * .3' : '.9'}, thin); bump = mix(bump, vec3(r.x - .5, 0., r.y - .5) * ${L.road ? '.5' : '1.8'}, thin);
      }
      if (vExtra.z > .01) { // frozen water
        vec4 c = texture2D(iceTex, q * .085), d = texture2D(iceTex, q * .021 + .4); float k = smoothstep(.25, .6, vExtra.z + (b.a - .5) * .5);
        diffuseColor.rgb = mix(diffuseColor.rgb, iceCol * (.25 + c.b * 1.3 + d.b * .5), k); gloss = mix(gloss, .07 + c.b * .22, k); bump = mix(bump, vec3(c.x - .5, 0., c.y - .5) * .5, k); light += iceCol * c.b * c.b * .30 * k;
      }
      ${GLINT}
      light += vGlow * (.45 + a.b * .8) + snowCol * spark * ${(L.glint ?? 0.8).toFixed(2)};`,
      { extra: true, uniforms: { ...snowU, rockTex: u(TEX.rock), iceTex: u(TEX.ice), iceCol: u(L.ice), bareCol: u(L.bareCol || [0.1, 0.1, 0.1]) }, pars: 'uniform sampler2D snowTex, rockTex, iceTex; uniform vec3 snowCol, iceCol, bareCol;' }),
    // trunks, logs and planks, by texture coordinates: around, then along
    wood: solid(`vec4 t = texture2D(surf, vUv); diffuseColor.rgb = tint * (.30 + t.b * 1.5); gloss = .92;
      vec3 e1 = normalize(dFdx(vP)), side = normalize(cross(n0, abs(n0.y) > .9 ? vec3(1.,0.,0.) : vec3(0.,1.,0.))); bump = (side * (t.x - .5) + cross(side, n0) * (t.y - .5)) * 1.5;
      float on = smoothstep(.52, .72, n0.y + (t.a - .5) * .5 + (texture2D(snowTex, vP.xz * .3).a - .5) * .6); diffuseColor.rgb = mix(diffuseColor.rgb, snowCol * .9, on); bump *= 1. - on * .8; light += vGlow * (.3 + t.b);`,
      { uv: true, uniforms: { surf: u(TEX.bark), ...snowU }, pars: 'uniform sampler2D surf, snowTex; uniform vec3 snowCol;' }),
    // painted and bare metal, concrete: scuffed, with snow settled on top
    metal: solid(`vec3 bs; vec4 t = around(surf, vP, n0, .42, bs); float worn = smoothstep(.42, .7, t.b); diffuseColor.rgb = tint * (.62 + t.b * .7); bump = bs * .16; gloss = .38 + worn * .4;
      float on = smoothstep(.72, .9, n0.y + (texture2D(snowTex, vP.xz * .5).a - .5) * .7); diffuseColor.rgb = mix(diffuseColor.rgb, snowCol * .9, on); gloss = mix(gloss, .85, on); light += vGlow * (.4 + t.b);`,
      { metalness: 0.35, uniforms: { surf: u(TEX.rock), ...snowU }, pars: 'uniform sampler2D surf, snowTex; uniform vec3 snowCol;' }),
    // building fronts. uv counts windows; tint.r picks the pair of fronts, tint.g how many lights are on, tint.b is a seed
    front: solid(`vec2 w = vUv; float kind = step(.5, tint.r); vec2 id = floor(w); vec3 f = texture2D(surf, vec2((fract(w.x / 8.) + kind) * .5, w.y / 8.)).rgb;
      float seed = floor(tint.b * 97. + .5); float r = h21(id + seed * 1.37), lit = step(1. - tint.g, r), warm = h21(id.yx + seed * 2.11); vec3 lamp = warm > .3 ? vec3(1., .62, .30) : warm > .1 ? vec3(.62, .82, 1.) : vec3(1., .35, .75);
      vec3 wall = mix(vec3(.20, .18, .19), vec3(.13, .15, .20), fract(seed * .173)); diffuseColor.rgb = mix(wall * f.r * 1.7, vec3(.012, .016, .026), f.g); gloss = mix(.9, .08, f.g);
      light = lamp * f.b * lit * (.35 + .9 * h21(id + 3.)) * f.g + vGlow * (.3 + f.r);
      float on = smoothstep(.5, .8, n0.y); diffuseColor.rgb = mix(diffuseColor.rgb, snowCol * .85, on); gloss = mix(gloss, .85, on); light *= 1. - on;`,
      { uv: true, uniforms: { surf: u(TEX.fronts), snowCol: snowU.snowCol }, pars: 'uniform sampler2D surf; uniform vec3 snowCol;' }),
    lava: solid(`vec2 q = vP.xz * .085 + vec2(sin(vP.z * .03) * .3, time * .012); vec4 a = texture2D(surf, q), b = texture2D(surf, q * .43 - time * .006); float heat = clamp(a.b * 1.1 + b.b * .8 - .32 + .16 * sin(time * .9 + b.a * 9.), 0., 1.6);
      diffuseColor.rgb = vec3(.022, .016, .015) * (.5 + a.a); gloss = .8; bump = vec3(a.x - .5, 0., a.y - .5) * 1.6; light = tint * (vec3(2.6, .42, .03) * heat + vec3(1.6, 1.1, .3) * pow(heat, 5.) * .5);`,
      { uniforms: { surf: u(TEX.lava) }, pars: 'uniform sampler2D surf;' }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    add: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    // soft contact shadows: white leaves the snow alone, darker colours shade it
    shade: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
  };
}

// ---- shapes -----------------------------------------------------------------
const seeded = seed => { let s = Math.floor(seed * 2147483) % 2147483646 + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
// a boulder of radius 1: a ball with slabs split off it
const boulders = new Map();
export function boulder(kind) {
  if (boulders.has(kind)) return boulders.get(kind);
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.getAttribute('position'), v = new THREE.Vector3(), r = seeded(0.137 + kind * 0.071);
  const cuts = Array.from({ length: 19 }, () => [new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), 0.46 + r() * 0.36]);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const [n, k] of cuts) { const over = v.dot(n) - k; if (over > 0) v.addScaledVector(n, -over * 0.93); }
    v.multiplyScalar(1.30); p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); g.deleteAttribute('uv'); boulders.set(kind, g);
  return g;
}
// an ice spire of radius 1 and height 1, standing on the origin
const spires = new Map();
export function spire(kind) {
  if (spires.has(kind)) return spires.get(kind);
  const r = seeded(0.31 + kind * 0.053), n = 6, P = [], ring = (y, k, dx, dz) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2 + kind, q = k * (0.82 + (Math.sin(i * 2.7 + kind * 5) * 0.5 + 0.5) * 0.3); return new THREE.Vector3(Math.cos(a) * q + dx, y + (i % 2 ? 0.035 : -0.035) * (y > 0), Math.sin(a) * q + dz); });
  const lean = r() * 0.4 - 0.2, rings = [ring(-0.05, 0.92, 0, 0), ring(0.28, 1.0, 0, 0), ring(0.66, 0.66, lean * 0.6, r() * 0.2), ring(0.86, 0.36, lean, 0.1)], tip = new THREE.Vector3(lean * 1.4, 1, 0.12);
  const tri = (a, b, c) => P.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = rings[k], B = rings[k + 1]; tri(A[i], B[i], A[j]); tri(A[j], B[i], B[j]); }
  for (let i = 0; i < n; i++) tri(rings[3][i], tip, rings[3][(i + 1) % n]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); spires.set(kind, g);
  return g;
}

// ---- trees ------------------------------------------------------------------
// A pine of height 1: whorls of snowy boughs, darker towards the trunk. Far ones are a picture of it on two crossed cards.
let pineParts = null;
export function pine(renderer) {
  if (pineParts) return pineParts;
  const r = seeded(0.77), P = [], N = [], U = [], K = [], I = [];
  const m = new THREE.Matrix4(), v = new THREE.Vector3(), LAYERS = 17;
  for (let l = 0; l < LAYERS; l++) {
    const t = l / (LAYERS - 1), y = 0.13 + 0.83 * Math.pow(t, 0.92), len = 0.265 * Math.pow(1 - t, 0.82) + 0.022, count = t > 0.85 ? 4 : t > 0.5 ? 5 : 6, turn = l * 2.4;
    for (let i = 0; i < count; i++) {
      const a = turn + (i + r() * 0.4) / count * Math.PI * 2, droop = 0.34 - t * 0.75 + (r() - 0.5) * 0.18, L = len * (0.86 + r() * 0.3), w = L * 0.60;
      m.makeRotationFromEuler(new THREE.Euler(0, a, 0)); const at = P.length / 3;
      for (const [u, s, fall] of [[0, -1, 0], [0, 1, 0], [0.55, -1, 0.42], [0.55, 1, 0.42], [1, -1, 1], [1, 1, 1]]) {
        v.set(u * L * Math.cos(droop), -Math.sin(droop) * L * fall - Math.abs(s) * w * 0.16, s * w * 0.95).applyMatrix4(m);
        P.push(v.x, v.y + y, v.z); U.push(0.01 + u * 0.98, 0.5 + s * 0.46);
        const out = new THREE.Vector3(v.x * 2.4, 0.75, v.z * 2.4).normalize(); N.push(out.x, out.y, out.z);
        const k = (0.30 + 0.70 * Math.min(1, u * 1.15)) * (0.62 + 0.38 * t); K.push(k, k, k);
      }
      for (const k of [0, 2]) I.push(at + k, at + k + 1, at + k + 2, at + k + 1, at + k + 3, at + k + 2);
    }
  }
  const make = (p, n, uv, c, idx) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); return g; };
  const near = make(P, N, U, K, I);
  const trunk = new THREE.CylinderGeometry(0.004, 0.021, 0.96, 7, 1, true); trunk.translate(0, 0.47, 0);
  const needles = new THREE.MeshStandardMaterial({ map: TEX.bough, alphaTest: 0.36, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.95, vertexColors: true });
  // light a bough as if the whole tree were one soft shape, whichever side of the card shows
  needles.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
  const bark = new THREE.MeshStandardMaterial({ color: 0x3a2c22, roughness: 1 });
  const W = 256, H = 512, shot = new THREE.WebGLRenderTarget(W, H, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.NoColorSpace, type: THREE.HalfFloatType });
  const photo = () => { // taken once the bough has loaded
    const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-0.31, 0.31, 1.0, 0, 0.1, 5); cam.position.z = 2;
    s.add(new THREE.Mesh(near, new THREE.MeshBasicMaterial({ map: TEX.bough, alphaTest: 0.35, side: THREE.DoubleSide, vertexColors: true })), new THREE.Mesh(trunk, new THREE.MeshBasicMaterial({ color: 0x1d1510 })));
    const col = new THREE.Color(), a = renderer.getClearAlpha(); renderer.getClearColor(col); renderer.setClearColor(0x0b120e, 0);
    renderer.setRenderTarget(shot); renderer.clear(); renderer.render(s, cam); renderer.setRenderTarget(null); renderer.setClearColor(col, a);
  };
  const fp = [], fn = [], fu = [], fc = [], fi = [];
  for (let k = 0; k < 2; k++) { const c = Math.cos(k * 1.571 + 0.4) * 0.31, s = Math.sin(k * 1.571 + 0.4) * 0.31, at = k * 4; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { fp.push(c * x, y, s * x); const n = new THREE.Vector3(c * x * 2, 0.75, s * x * 2 + 0.2).normalize(); fn.push(n.x, n.y, n.z); fu.push(x * 0.5 + 0.5, y); fc.push(1, 1, 1); } fi.push(at, at + 1, at + 2, at, at + 2, at + 3); }
  const flat = new THREE.MeshStandardMaterial({ map: shot.texture, alphaTest: 0.34, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.95 }); flat.onBeforeCompile = needles.onBeforeCompile;
  for (const m of [needles, bark, flat]) m.userData.keep = true;
  return pineParts = { near, trunk, needles, bark, far: make(fp, fn, fu, fc, fi), flat, photo };
}

// ---- sky --------------------------------------------------------------------
const SKIES = { glacier: pictures.skyGlacier, forest: pictures.skyForest, inferno: pictures.skyInferno, city: pictures.skyCity, apocalypse: pictures.skyApocalypse };
export function createSky(id, L, aurora) {
  const map = picture(SKIES[id]); map.wrapS = THREE.RepeatWrapping; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter;
  const v = a => new THREE.Vector3(...a);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { time: clock, map: { value: map }, on: { value: 0 }, haze: { value: v(L.haze) }, a1: { value: v(aurora?.[0] || [0, 0, 0]) }, a2: { value: v(aurora?.[1] || [0, 0, 0]) }, aurora: { value: aurora ? 1 : 0 } },
    vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `
      uniform float time, aurora, on; uniform vec3 haze, a1, a2; uniform sampler2D map; varying vec3 v;
      float n1(float x){ return sin(x) * .5 + sin(x * 2.17 + 1.3) * .3 + sin(x * 4.9 + .4) * .2; }
      void main(){
        vec3 n = normalize(v); float a = atan(n.x, -n.z), el = asin(clamp(n.y, -1., 1.)) * 57.29578;
        vec3 col = mix(haze, texture2D(map, vec2(a / 6.2831853 + .5, clamp((el + 15.) / 75., .002, .998))).rgb * 2., on * smoothstep(-13., -9., el));
        if (aurora > 0.) for (int i = 0; i < 2; i++) { // hanging curtains, rayed upwards from a sharp lower hem
          float f = float(i), hem = .20 + f * .13 + .075 * n1(a * 1.7 + time * .05 + f * 2.) + .03 * n1(a * 6. - time * .09), up = n.y - hem;
          float rays = .45 + .55 * n1(a * 38. + n1(a * 7. + time * .13) * 3.), k = smoothstep(-.012, .012, up) * exp(-up * (7. + 5. * rays)) * (.35 + .65 * rays) * (.5 + .5 * n1(a * 2.3 + time * .07 + f * 4.));
          col += max(k, 0.) * mix(a1, a2, clamp(up * 4.5 + f * .35, 0., 1.)) * smoothstep(0., .1, n.y); }
        gl_FragColor = vec4(col + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 200., 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), mat);
  m.renderOrder = 10; m.frustumCulled = false;
  m.ready = map.ready.then(() => { mat.uniforms.on.value = 1; });
  return m;
}
// what shiny things reflect, and the soft light from all round
export function reflectSky(renderer, sky) {
  const s = new THREE.Scene(), copy = new THREE.Mesh(sky.geometry, sky.material); s.add(copy);
  const gen = new THREE.PMREMGenerator(renderer), rt = gen.fromScene(s, 0.02, 0.1, 1000); gen.dispose();
  return rt;
}
