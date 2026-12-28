// Small helpers for building the course's meshes.
import * as THREE from 'three';
import { centerX } from './course.js';

export const toWorld = (s, d, y, out = new THREE.Vector3()) => out.set(centerX(s) + d, y, -s);
export const C = h => new THREE.Color(h);
export const hash = (a, b = 0) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const M = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

// smooth noise in three dimensions, -1..1
const lattice = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
export function noise(x, y = 0, z = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k;
  u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
  const row = (b, c) => { const p = lattice(i, b, c); return p + (lattice(i + 1, b, c) - p) * u; };
  const a = row(j, k), b = row(j, k + 1);
  const p = a + (row(j + 1, k) - a) * v, q = b + (row(j + 1, k + 1) - b) * v;
  return p + (q - p) * w;
}
export function fbm(x, y, z, octaves = 3) {
  let r = 0, a = 0.55;
  for (let i = 0; i < octaves; i++) { r += a * noise(x, y, z); x = x * 2.03 + 17; y = y * 2.03 + 5; z = z * 2.03 + 9; a *= 0.5; }
  return r;
}

const E1 = new THREE.Vector3(), E2 = new THREE.Vector3();
export class Builder {
  // spill: optional (vertex) => [r, g, b], light falling on the surface from something glowing close by
  constructor() { this.p = []; this.c = []; this.n = []; this.uv = []; this.g = []; this.spill = null; }
  push(v, c, n, u = 0, w = 0) {
    this.p.push(v.x, v.y, v.z); this.c.push(c.r, c.g, c.b); this.n.push(n.x, n.y, n.z); this.uv.push(u, w);
    if (this.spill) this.g.push(...this.spill(v)); else this.g.push(0, 0, 0);
  }
  tri(a, b, c, ca, cb = ca, cc = ca, ta, tb, tc) {
    const n = E1.subVectors(b, a).cross(E2.subVectors(c, a)).normalize();
    this.push(a, ca, n, ta?.[0], ta?.[1]); this.push(b, cb, n, tb?.[0], tb?.[1]); this.push(c, cc, n, tc?.[0], tc?.[1]);
  }
  quad(a, b, c, d, ca, cb = ca, cc = ca, cd = ca, t = []) { this.tri(a, b, c, ca, cb, cc, t[0], t[1], t[2]); this.tri(a, c, d, ca, cc, cd, t[0], t[2], t[3]); }
  // uv: how many times the surface repeats around and along the shape
  geo(g, matrix, color, jitter = 0, uv = null) {
    const src = g.index ? g.toNonIndexed() : g;
    const pos = src.getAttribute('position'), nor = src.getAttribute('normal'), tex = src.getAttribute('uv');
    const v = new THREE.Vector3(), n = new THREE.Vector3(), col = new THREE.Color(), nm = new THREE.Matrix3().getNormalMatrix(matrix);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      col.copy(color); if (jitter) col.multiplyScalar(1 + (hash(Math.floor(i / 3), matrix.elements[14]) - 0.5) * jitter);
      this.push(v, col, n, uv && tex ? tex.getX(i) * uv[0] : 0, uv && tex ? tex.getY(i) * uv[1] : 0);
    }
  }
  build(material, full) {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    const set = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    set('position', this.p, 3); set('color', this.c, 3);
    if (full) { set('normal', this.n, 3); set('glow', this.g, 3); if (material.usesUv) set('uv', this.uv, 2); }
    g.computeBoundingSphere();
    return new THREE.Mesh(g, material);
  }
}

// A sheet of terrain: rows along the run, columns across it. at(row, col) gives a point, and
// optionally its colour and the light spilling on it. Returns one mesh per stretch of rows.
export function sheet(rows, cols, at, flip, material, cut, extra) {
  const n = rows * cols, p = new Float32Array(n * 3), c = new Float32Array(n * 3), g = new Float32Array(n * 3), nor = new Float32Array(n * 3), x = extra ? new Float32Array(n * 4) : null;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const i = (r * cols + k) * 3, o = at(r, k);
    p[i] = o.x; p[i + 1] = o.y; p[i + 2] = o.z;
    c[i] = o.c.r; c[i + 1] = o.c.g; c[i + 2] = o.c.b;
    if (o.g) { g[i] = o.g[0]; g[i + 1] = o.g[1]; g[i + 2] = o.g[2]; }
    if (x) x.set(o.e, (r * cols + k) * 4);
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), sign = flip ? -1 : 1;
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const q = (rr, kk) => (Math.max(0, Math.min(rows - 1, rr)) * cols + Math.max(0, Math.min(cols - 1, kk))) * 3;
    const e = q(r, k + 1), w = q(r, k - 1), f = q(r + 1, k), h = q(r - 1, k);
    a.set(p[e] - p[w], p[e + 1] - p[w + 1], p[e + 2] - p[w + 2]).cross(b.set(p[f] - p[h], p[f + 1] - p[h + 1], p[f + 2] - p[h + 2])).normalize().multiplyScalar(sign);
    nor.set([a.x, a.y, a.z], (r * cols + k) * 3);
  }
  const out = [];
  for (let r0 = 0; r0 < rows - 1; r0 += cut) {
    const r1 = Math.min(rows - 1, r0 + cut), from = r0 * cols, to = (r1 + 1) * cols, index = [];
    for (let r = 0; r < r1 - r0; r++) for (let k = 0; k < cols - 1; k++) {
      const i = r * cols + k, j = i + cols;
      if (flip) index.push(i, j, i + 1, i + 1, j, j + 1); else index.push(i, i + 1, j, i + 1, j + 1, j);
    }
    const geo = new THREE.BufferGeometry();
    const set = (key, arr, size) => geo.setAttribute(key, new THREE.BufferAttribute(arr.slice(from * size, to * size), size));
    set('position', p, 3); set('color', c, 3); set('glow', g, 3); set('normal', nor, 3); if (x) set('extra', x, 4);
    geo.setIndex(index); geo.computeBoundingSphere();
    out.push(Object.assign(new THREE.Mesh(geo, material), { row: r0 }));
  }
  return out;
}

export function textTexture(draw, w = 256, h = 160) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
