import { Color } from 'three';
// How each track looks and sounds. Physics never reads this.
export const THEMES = {
  glacier: {
    sky: { low: [0.045, 0.045, 0.16], high: [0.004, 0.006, 0.03], a1: [0.02, 0.55, 0.38], a2: [0.33, 0.08, 0.6], aurora: 1, stars: 1, moon: 0 },
    fog: 0x0b0d2c, density: 0.0082, hemi: [0x8fc4ff, 0x4a1f7a, 1.5], sun: [0xcfe0ff, 1.25],
    floor: [0x8fb4e8, 0x6d92d0, 0x5576b8], shine: [0x6c8cff, 60], ice: 0x6fd8ff,
    neon: [[0x19e3ff, 0x7a5cff], [0x19e3ff, 0xff3df0], [0x7a5cff, 0x19e3ff], [0x21ffc0, 0x2f7bff], [0xff3df0, 0x7a5cff], [0x19e3ff, 0x21ffc0]],
    wallTint: [0x2b5a9e, 0x21457f, 0x17295c, 0x101a40], depth: [0x2c4a8c, 0x090b24, 0x3a1a8a],
    weather: { color: 0xc0d8ff, fall: 2, wind: 0, size: 1, amount: 0.6 },
    chase: { rock: 0xdcecff, glow: 0x4a5d94, puff: 0xb9ccf2 },
    wind: 1, drone: null,
  },
  forest: {
    sky: { low: [0.02, 0.09, 0.11], high: [0.003, 0.012, 0.03], a1: [0.03, 0.2, 0.15], a2: [0.03, 0.1, 0.2], aurora: 0.25, stars: 0.6, moon: 1 },
    fog: 0x0a1f26, density: 0.011, fogZones: [[760, 1060, 0.006], [1900, 2300, 0.015]], hemi: [0x86c8c0, 0x0f2a1c, 1.25], sun: [0xbfd8ff, 1.35],
    floor: [0x8fb3bd, 0x6f939f, 0x50727c], shine: [0x406070, 30], ice: 0x1c6a78,
    neon: [[0x3dffb0, 0x58a8ff], [0x7dffcf, 0x3dffb0], [0x58c8ff, 0x58c8ff], [0xffc36b, 0xffc36b], [0x8fb0ff, 0x3dffb0], [0x3dffb0, 0x58a8ff]],
    wallTint: [0x6f97a0, 0x547884, 0x35545c, 0x1d3138], depth: [0x2a4650, 0x03090c, 0x0c2a33],
    weather: { color: 0xdfeee8, fall: 3.2, wind: 5, size: 1.15, amount: 1 },
    chase: { rock: 0xcfe2dc, glow: 0x35584f, puff: 0xaac8c2 },
    wind: 1.5, drone: { type: 'howl', freq: 420 },
  },
  inferno: {
    sky: { low: [0.3, 0.06, 0.015], high: [0.035, 0.005, 0.05], a1: [0.5, 0.1, 0.0], a2: [0.25, 0.02, 0.25], aurora: 0.6, stars: 0.15, moon: 0 },
    fog: 0x2a0d18, density: 0.009, fogZones: [[1500, 1920, 0.013]], hemi: [0xc890b0, 0xff5a1a, 1.2], sun: [0xffb080, 1.2],
    floor: [0x8c8296, 0x5f5668, 0x3b3242], shine: [0x804030, 25], ice: 0x8fb0c8,
    neon: [[0xff7a1a, 0xc83dff], [0xff4a10, 0xff7a1a], [0xc83dff, 0xff7a1a], [0xff5a10, 0xff2a2a], [0xff3020, 0xff9a20], [0xff7a1a, 0xc83dff]],
    wallTint: [0x3a2c34, 0x271d26, 0x180f18, 0x0c070c], depth: [0x3a1408, 0x9a2400, 0xff5a0a],
    weather: { color: 0xff8a30, fall: -1.6, wind: 1.5, size: 0.9, amount: 0.55, glow: true },
    chase: { rock: 0x3a2420, glow: 0x5a1a02, puff: 0x6a4a4a },
    wind: 0.6, drone: { type: 'lava', freq: 70 },
  },
  city: {
    sky: { low: [0.09, 0.02, 0.18], high: [0.008, 0.008, 0.05], a1: [0.0, 0.3, 0.45], a2: [0.45, 0.02, 0.4], aurora: 0.5, stars: 0.3, moon: 0 },
    fog: 0x150b33, density: 0.0075, hemi: [0x80e0ff, 0x7a1a80, 1.35], sun: [0xd0c8ff, 1.0],
    floor: [0x8c96c8, 0x6a72a8, 0x464d80], shine: [0x9040ff, 80], ice: 0x40c8ff,
    neon: [[0x19e3ff, 0xff3df0], [0xff3df0, 0x19e3ff], [0x9a5cff, 0xff3df0], [0x19e3ff, 0x9a5cff], [0xffd23d, 0x19e3ff], [0xff3df0, 0x19e3ff]],
    wallTint: [0x303a70, 0x222a58, 0x161c40, 0x0c1028], depth: [0x1c2450, 0x05060f, 0x1a0c40],
    weather: { color: 0xd8d0ff, fall: 2.6, wind: 2, size: 0.85, amount: 0.7 },
    chase: { rock: 0xc8ccee, glow: 0x3c3c80, puff: 0xa8a0e0, machine: true },
    wind: 0.7, drone: { type: 'hum', freq: 55 },
  },
  apocalypse: {
    sky: { low: [0.16, 0.22, 0.34], high: [0.008, 0.015, 0.06], a1: [0.2, 0.35, 0.6], a2: [0.1, 0.12, 0.35], aurora: 0.35, stars: 0.4, moon: 1 },
    fog: 0x26395e, density: 0.0075, fogZones: [[1340, 1660, 0.03, 0x93a6c8]], hemi: [0xdcecff, 0x101c44, 1.45], sun: [0xf0f6ff, 1.4],
    floor: [0xc0d4f0, 0x98aed4, 0x7088b4], shine: [0xa0c0ff, 45], ice: 0x90d0ff,
    neon: [[0xbfe4ff, 0x5a8cff], [0x5a8cff, 0xbfe4ff], [0xbfe4ff, 0x5a8cff], [0x7ab8ff, 0x7ab8ff], [0xe8f4ff, 0x9ac8ff], [0x5a8cff, 0xe8f4ff], [0xbfe4ff, 0x5a8cff]],
    wallTint: [0x8098c0, 0x506890, 0x2c3c60, 0x141d38], depth: [0x35507c, 0x04060e, 0x101a40],
    weather: { color: 0xffffff, fall: 4.5, wind: 13, size: 1.2, amount: 1 },
    chase: { rock: 0xf4f9ff, glow: 0x6070a0, puff: 0xe0ecff, giant: true },
    wind: 2.2, drone: { type: 'howl', freq: 620 },
  },
};
// some stretches close in: thicker fog, and a different colour in a whiteout
const near = (s, a, b) => Math.max(0, Math.min(1, (s - a + 40) / 80, (b + 40 - s) / 80));
export function setFog(fog, theme, s) {
  fog.density = theme.density;
  fog.color.setHex(theme.fog);
  for (const [a, b, density, color] of theme.fogZones || []) {
    const k = near(s, a, b);
    fog.density += (density - fog.density) * k;
    if (color) fog.color.lerp(whiteout.setHex(color), k);
  }
}
const whiteout = new Color();
