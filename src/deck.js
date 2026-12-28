// Snowboards: one shape and one painted graphic per rider.
import * as THREE from 'three';

const css = (h, a = 1) => `rgba(${h >> 16 & 255},${h >> 8 & 255},${h & 255},${a})`;
const LEN = 1.56, TIP = 0.6, W = 256, H = 1024;

// each graphic paints a 256 x 1024 sheet, nose at the top
const ART = {
  kai(g, [deep, blue, foam, hot]) {
    fill(g, deep);
    for (let i = 0; i < 9; i++) {
      const y0 = 250 + i * 92;
      g.beginPath(); g.moveTo(-10, H + 10);
      for (let x = -10; x <= W + 10; x += 6) g.lineTo(x, y0 + Math.sin(x * 0.03 + i * 1.3) * 34 + Math.sin(x * 0.075 + i) * 9);
      g.lineTo(W + 10, H + 10); g.fillStyle = i % 3 === 1 ? css(foam) : css(blue, 0.45 + (i % 2) * 0.4); g.fill();
    }
    g.fillStyle = css(hot); disc(g, 128, 150, 62); g.fillStyle = css(deep); for (let i = 0; i < 4; i++) g.fillRect(50, 158 + i * 15, 160, 4 + i * 1.6);
  },
  zola(g, [wine, gold, cream, teal]) {
    fill(g, wine);
    const c = [gold, cream, teal, gold];
    for (let r = 0; r < 14; r++) for (let k = 0; k < 4; k++) {
      const x = k * 64, y = r * 74 + 4, up = (r + k) % 2; g.fillStyle = css(c[(r * 3 + k) % 4]);
      if (r % 3 === 2) { g.fillRect(x + 6, y + 8, 52, 12); g.fillRect(x + 18, y + 28, 28, 12); g.fillRect(x + 6, y + 48, 52, 12); } else poly(g, up ? [[x, y + 66], [x + 32, y], [x + 64, y + 66]] : [[x, y], [x + 32, y + 66], [x + 64, y]]);
    }
  },
  freya(g, [cream, teal, red, sun]) {
    fill(g, cream);
    [teal, red, sun].forEach((c, i) => {
      g.strokeStyle = css(c); g.lineWidth = 34; g.beginPath(); g.moveTo(40 + i * 40, H + 20); g.lineTo(40 + i * 40, 470);
      g.arc(128 + (i - 1) * 0, 470, 88 - i * 40, Math.PI, 0); g.lineTo(216 - i * 40, 640 - i * 30); g.stroke();
    });
    g.fillStyle = css(red); disc(g, 128, 190, 74); g.fillStyle = css(teal); poly(g, [[20, 300], [92, 180], [128, 236], [176, 150], [240, 300]]); g.fillStyle = css(cream); poly(g, [[92, 180], [74, 212], [110, 210]]); poly(g, [[176, 150], [152, 192], [198, 194]]);
  },
  mateo(g, [wood, dark, pine, red]) {
    fill(g, wood);
    for (let i = 0; i < 46; i++) { g.strokeStyle = css(dark, 0.16 + (i % 5) * 0.07); g.lineWidth = 1.5 + (i % 3); g.beginPath(); for (let y = 0; y <= H; y += 16) g.lineTo(i * 5.7 + Math.sin(y * 0.008 + i * 0.35) * 9 + 14 * Math.exp(-(((y - 420) / 60) ** 2)) * Math.sign(i - 22), y); g.stroke(); }
    g.fillStyle = css(pine);
    for (const [x, y, s] of [[60, 1020, 1.5], [150, 1010, 1.9], [225, 1030, 1.4], [105, 1030, 1.1]]) for (let k = 0; k < 5; k++) poly(g, [[x - (58 - k * 9) * s, y - k * 42 * s], [x, y - (k * 42 + 74) * s], [x + (58 - k * 9) * s, y - k * 42 * s]]);
    g.fillStyle = css(red); g.fillRect(0, 262, W, 22); g.fillRect(0, 294, W, 8);
  },
  thabo(g, [ink, volt, slate, white]) {
    fill(g, ink);
    for (let y = -40; y < H + 40; y += 44) for (let x = 0; x < W + 40; x += 76) { g.strokeStyle = css(slate); g.lineWidth = 3; hex(g, x + ((y / 44) & 1) * 38, y, 24); }
    g.fillStyle = css(volt); poly(g, [[170, 60], [40, 520], [118, 520], [70, 970], [226, 430], [140, 430], [214, 60]]);
    g.fillStyle = css(white); poly(g, [[222, 70], [196, 210], [206, 210], [236, 70]]);
  },
  mei(g, [lilac, pink, white, rose]) {
    const s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, css(lilac)); s.addColorStop(1, css(pink)); g.fillStyle = s; g.fillRect(0, 0, W, H);
    g.strokeStyle = css(0x6b4a78); g.lineCap = 'round';
    for (const [w, pts] of [[13, [[-10, 900], [80, 760], [120, 600], [210, 470]]], [8, [[120, 600], [70, 480], [96, 340]]], [7, [[80, 760], [190, 720], [250, 640]]]]) { g.lineWidth = w; g.beginPath(); pts.forEach(p => g.lineTo(...p)); g.stroke(); }
    for (let i = 0; i < 44; i++) { const a = i * 2.4, x = (i * 97) % 256, y = 210 + (i * 211) % 780, r = 9 + (i * 7) % 13; for (let k = 0; k < 5; k++) { g.fillStyle = css(i % 3 ? white : rose, 0.92); disc(g, x + Math.cos(a + k * 1.257) * r, y + Math.sin(a + k * 1.257) * r, r * 0.72); } g.fillStyle = css(0xffd76a); disc(g, x, y, r * 0.34); }
  },
  viktor(g, [forest, amber, bone, moss]) {
    fill(g, forest);
    g.lineWidth = 3;
    for (let i = 0; i < 26; i++) { g.strokeStyle = css(i % 5 ? moss : bone, i % 5 ? 0.9 : 0.8); g.beginPath(); for (let a = 0; a <= 6.4; a += 0.1) { const r = 14 + i * 22 + Math.sin(a * 3 + i * 0.2) * (6 + i * 1.4) + Math.sin(a * 5 + 1) * 6; g.lineTo(150 + Math.cos(a) * r * 0.62, 610 + Math.sin(a) * r); } g.stroke(); }
    g.fillStyle = css(amber); g.fillRect(0, 210, W, 58); g.fillStyle = css(bone); poly(g, [[128, 60], [146, 118], [204, 130], [146, 142], [128, 200], [110, 142], [52, 130], [110, 118]]);
  },
  leila(g, [snow, coral, ink, grey]) {
    fill(g, snow);
    g.fillStyle = css(grey); [[[0, 120], [150, 220], [0, 330]], [[256, 260], [90, 420], [256, 520]], [[0, 560], [130, 640], [0, 780]], [[256, 700], [120, 860], [256, 930]]].forEach(p => poly(g, p));
    g.fillStyle = css(ink); [[[0, 330], [110, 262], [180, 380]], [[256, 520], [60, 560], [150, 690]], [[0, 900], [140, 800], [170, 1024], [0, 1024]]].forEach(p => poly(g, p));
    g.fillStyle = css(coral); poly(g, [[200, 0], [256, 0], [60, 1024], [0, 1024]]); g.fillStyle = css(snow); poly(g, [[172, 0], [184, 0], [-16, 1024], [-30, 1024]]);
  },
};
function fill(g, c) { g.fillStyle = css(c); g.fillRect(0, 0, W, H); }
function disc(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
function poly(g, pts) { g.beginPath(); pts.forEach(p => g.lineTo(...p)); g.closePath(); g.fill(); }
function hex(g, x, y, r) { g.beginPath(); for (let i = 0; i < 6; i++) g.lineTo(x + Math.cos(i * 1.0472) * r, y + Math.sin(i * 1.0472) * r); g.closePath(); g.stroke(); }

const cache = new Map();
function paint(who) {
  if (cache.has(who.id)) return cache.get(who.id);
  // left half: top sheet; right half: base, with the name across it
  const c = document.createElement('canvas'); c.width = W * 2; c.height = H;
  const g = c.getContext('2d'), { ink, name } = who.board;
  for (const side of [0, 1]) {
    g.save(); g.beginPath(); g.rect(side * W, 0, W, H); g.clip(); g.translate(side * W, 0);
    ART[who.id](g, ink);
    g.translate(W / 2, side ? 610 : 512); g.rotate(-Math.PI / 2);
    g.font = `italic 700 ${side ? 112 : 46}px 'Chakra Petch','Segoe UI',sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.scale(Math.min(1, 640 / g.measureText(name).width), 1);
    g.lineWidth = side ? 20 : 12; g.strokeStyle = 'rgba(8,9,16,.88)'; g.strokeText(name, 0, 0); g.fillStyle = '#fff'; g.fillText(name, 0, 0);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  cache.set(who.id, t);
  return t;
}

export function createDeck(who) {
  const { nose, tail, wide = 1, slim = 1 } = who.board, k = wide * slim;
  const cols = 9, mid = 9, tip = 8, rows = mid + tip * 2;
  const P = [], UV = [], I = [], EP = [], EI = [];
  const cap = (u, e) => (e === 'swallow' ? (1 - Math.abs(u) ** 7) ** (1 / 7) * (0.52 + 0.48 * Math.min(1, Math.abs(u) * 1.7)) : (1 - Math.abs(u) ** e) ** (1 / e));
  const at = (r, u) => { // r runs from the nose to the tail
    const end = r < tip ? -1 : r >= rows - tip ? 1 : 0;
    const s = end < 0 ? 1 - r / tip : end > 0 ? (r - (rows - tip - 1)) / tip : 0;
    const z = end ? end * (TIP + (LEN / 2 - TIP) * s * cap(u, end < 0 ? nose : tail)) : -TIP + 2 * TIP * (r - tip) / (mid - 1);
    const half = (0.128 + 0.022 * Math.min(1, (z / TIP) ** 2)) * k, up = Math.max(0, Math.abs(z) - 0.56);
    return [u * half, 0.012 + up * up * 2.3 + up * 0.08, z];
  };
  for (const top of [1, 0]) for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const u = 2 * c / (cols - 1) - 1, [x, y, z] = at(r, u);
    P.push(x, y + top * 0.018, z); UV.push(((top ? u : -u) * 0.96 + 1) / 4 + (top ? 0 : 0.5), 0.5 - z / LEN);
    if (r < rows - 1 && c < cols - 1) { const a = (top ? 0 : rows * cols) + r * cols + c, b = a + cols; top ? I.push(a, b, a + 1, a + 1, b, b + 1) : I.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const ring = [];
  for (let r = 0; r < rows; r++) ring.push([r, 0]); for (let c = 1; c < cols; c++) ring.push([rows - 1, c]); for (let r = rows - 2; r >= 0; r--) ring.push([r, cols - 1]); for (let c = cols - 2; c > 0; c--) ring.push([0, c]);
  ring.forEach(([r, c], i) => { const [x, y, z] = at(r, 2 * c / (cols - 1) - 1), a = i * 2, b = (i + 1) % ring.length * 2; EP.push(x * 1.012, y + 0.021, z * 1.002, x * 1.012, y - 0.002, z * 1.002); EI.push(a, a + 1, b, b, a + 1, b + 1); });
  const geo = (p, i, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(i); g.computeVertexNormals(); return g; };
  const map = paint(who), deck = new THREE.Group();
  const sheet = new THREE.Mesh(geo(P, I, UV), new THREE.MeshStandardMaterial({ map, roughness: 0.34, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.1 }));
  const edge = new THREE.Mesh(geo(EP, EI), new THREE.MeshBasicMaterial({ color: new THREE.Color(who.tag).multiplyScalar(1.25), side: THREE.DoubleSide }));
  deck.add(sheet, edge);
  // bindings: plate, highback and two straps, turned with each foot
  const dark = new THREE.MeshStandardMaterial({ color: 0x181b24, roughness: 0.55 }), trim = new THREE.MeshStandardMaterial({ color: who.tag, roughness: 0.5 });
  for (const i of [0, 1]) {
    const b = new THREE.Group(); b.position.set(-0.012, 0.03, STANCE[i].z); b.rotation.y = STANCE[i].turn;
    const add = (g, m, x, y, z, rz = 0) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.rotation.z = rz; b.add(q); };
    add(new THREE.CylinderGeometry(0.062, 0.066, 0.012, 14), dark, 0.02, 0.006, 0);
    add(new THREE.BoxGeometry(0.235, 0.012, 0.118), dark, 0.018, 0.012, 0);
    const back = new THREE.CylinderGeometry(0.069, 0.075, 0.19, 12, 1, true, Math.PI, Math.PI); back.scale(0.95, 1, 0.92);
    add(back, new THREE.MeshStandardMaterial({ color: 0x181b24, roughness: 0.55, side: THREE.DoubleSide }), -0.028, 0.135, 0, 0.12);
    deck.add(b);
    add(new THREE.BoxGeometry(0.034, 0.05, 0.126), trim, 0.10, 0.034, 0); // toe strap
    add(new THREE.BoxGeometry(0.036, 0.085, 0.138), dark, 0.012, 0.075, 0, -0.5); // ankle strap ladder
  }
  deck.userData.dispose = () => deck.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  return deck;
}
// where the feet are fixed: front foot turned towards the nose, back foot a little to the tail
export const STANCE = [{ z: -0.265, turn: 0.3 }, { z: 0.265, turn: -0.12 }];
