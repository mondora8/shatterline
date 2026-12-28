// node tools/people/pack.mjs <raw dir>   thins the riders out and writes src/people/
import { MeshoptSimplifier as Simp, MeshoptEncoder as Enc } from 'meshoptimizer';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, statSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
const raw = process.argv[2], out = new URL('../../src/people/', import.meta.url).pathname;
const ids = process.argv.slice(3).length ? process.argv.slice(3) : ['kai', 'zola', 'freya', 'mateo', 'thabo', 'mei', 'viktor', 'leila'];
mkdirSync(out, { recursive: true });
await Simp.ready; await Enc.ready;
const NEAR = { outfit: 7400, skin: 3000, hair: 3400 }, FAR = { outfit: 1500, skin: 520, hair: 560 };
const STRIDE = 25;
let total = 0;
for (const id of ids) {
  const head = JSON.parse(readFileSync(`${raw}/${id}.json`)), b = readFileSync(`${raw}/${id}.bin`), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  const chunks = [], meta = { rig: head.rig, parts: {} }; let o = 0, note = '';
  for (const n of ['outfit', 'skin', 'hair']) {
    const { v, t } = head.parts[n];
    const f = new Float32Array(ab, o, v * STRIDE); o += v * STRIDE * 4;
    const idx = new Uint32Array(ab, o, t * 3); o += t * 12;
    const attr = new Float32Array(v * 5);
    for (let i = 0; i < v; i++) attr.set(f.subarray(i * STRIDE + 3, i * STRIDE + 8), i * 5);
    const thin = (from, want) => want * 3 >= from.length ? from : Simp.simplifyWithAttributes(from, f, STRIDE, attr, 5, [0.25, 0.25, 0.25, 0.6, 0.6], null, want * 3, 0.06)[0];
    let near = thin(idx, NEAR[n]), far = thin(near, FAR[n]);
    if (far.length > FAR[n] * 3 * 1.5) far = Simp.simplifySloppy(near, f, STRIDE, null, FAR[n] * 3, 1)[0];
    near = new Uint32Array(near); far = new Uint32Array(far);
    const [map, count] = Enc.reorderMesh(near, true, true);   // new order; rewrites near
    far = far.map(i => map[i]);
    const P = new Uint16Array(count * 3), N = new Int8Array(count * 3), U = new Uint16Array(count * 2), J = new Uint8Array(count * 4), Wt = new Uint8Array(count * 4);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < v; i++) if (map[i] !== 0xffffffff) for (let k = 0; k < 3; k++) { const x = f[i * STRIDE + k]; lo[k] = Math.min(lo[k], x); hi[k] = Math.max(hi[k], x); }
    const span = Math.max(...hi.map((h, k) => h - lo[k]));
    for (let i = 0; i < v; i++) {
      const m = map[i]; if (m === 0xffffffff) continue; const at = i * STRIDE;
      for (let k = 0; k < 3; k++) { P[m * 3 + k] = Math.round((f[at + k] - lo[k]) / span * 65535); N[m * 3 + k] = Math.round(f[at + 3 + k] * 127); }
      for (let k = 0; k < 2; k++) U[m * 2 + k] = Math.round(Math.min(1, Math.max(0, f[at + 6 + k])) * 65535);
      const w = [...f.subarray(at + 8, at + STRIDE)].map((x, j) => [x, j]).sort((a, c) => c[0] - a[0]).slice(0, 4), sum = w.reduce((a, x) => a + x[0], 0);
      let left = 255; w.forEach(([x, j], k) => { const q = k === 3 ? 0 : Math.round(x / sum * 255); J[m * 4 + k] = j; Wt[m * 4 + k] = q; left -= q; }); Wt[m * 4] += left;
      for (let k = 0; k < 4; k++) if (!Wt[m * 4 + k]) J[m * 4 + k] = 0;
    }
    const plane = (a, size) => { // each component on its own, as differences: deflates to about half
      const wide = a.BYTES_PER_ELEMENT === 2, cnt = a.length / size, r = new Uint8Array(a.byteLength);
      let q = 0;
      for (let k = 0; k < size; k++) { let last = 0; for (let i = 0; i < cnt; i++) { let d = a[i * size + k] - last; last = a[i * size + k]; if (wide) { d = (d << 1 ^ d << 16 >> 31) & 0xffff; r[q + i] = d & 255; r[q + cnt + i] = d >> 8; } else r[q + i] = d & 255; } q += cnt * (wide ? 2 : 1); }
      return r;
    };
    chunks.push(plane(P, 3), plane(new Uint8Array(N.buffer), 3), plane(U, 2), plane(J, 4), plane(Wt, 4), plane(Uint16Array.from(near), 1), plane(Uint16Array.from(far), 1));
    meta.parts[n] = [count, near.length, far.length, ...lo.map(x => +x.toFixed(5)), +span.toFixed(5)];
    note += ` ${n} ${near.length / 3}/${far.length / 3}`;
  }
  const h = Buffer.from(JSON.stringify(meta)), len = Buffer.alloc(4); len.writeUInt32LE(h.length);
  const z = deflateSync(Buffer.concat([len, h, ...chunks]), { level: 9 });
  writeFileSync(`${out}${id}.bin`, z); let size = z.length;
  for (const n of ['outfit', 'folds', 'skin', 'hair']) { copyFileSync(`${raw}/${id}-${n}.webp`, `${out}${id}-${n}.webp`); size += statSync(`${out}${id}-${n}.webp`).size; }
  total += size; console.log(id, note, `mesh ${(z.length / 1024) | 0} KB, all ${(size / 1024) | 0} KB`);
}
console.log('total', (total / 1e6).toFixed(2), 'MB');
