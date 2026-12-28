import { Color } from 'three';
// How each track looks and sounds. Physics never reads this.
// land: linear colours. haze matches the lower edge of the baked sky, sun is where its light comes from
// (steeper than in the sky, so shadows fall where a rider will land). light: sun colour and strength,
// then the sky and ground fill and its strength.
export const THEMES = {
  glacier: {
    land: { haze: [0.17, 0.22, 0.42], sun: [0.50, 0.78, -0.46], snow: [0.80, 0.87, 0.97], wall: 'ice', cover: 0.60, tint: [0.13, 0.33, 0.50], tint2: [0.07, 0.19, 0.36], ice: [0.10, 0.36, 0.55], iceLight: 0.62, glint: 1.1, env: 1.15, exposure: 1.02 },
    aurora: [[0.05, 0.75, 0.42], [0.42, 0.10, 0.70]], light: [0xffc9b0, 1.55, 0x7fa4e8, 0x5a4a86, 0.55],
    density: 0.0052,
    neon: [[0x19e3ff, 0x7a5cff], [0x19e3ff, 0xff3df0], [0x7a5cff, 0x19e3ff], [0x21ffc0, 0x2f7bff], [0xff3df0, 0x7a5cff], [0x19e3ff, 0x21ffc0]],
    weather: { color: 0xc0d8ff, fall: 2, wind: 0, size: 1, amount: 0.6 },
    chase: { lit: [0.86, 0.84, 0.98], dark: [0.17, 0.23, 0.44], chunk: [0.62, 0.72, 0.88] },
    wind: 1, drone: null,
  },
  forest: {
    land: { haze: [0.13, 0.20, 0.255], sun: [-0.42, 0.80, -0.50], snow: [0.76, 0.84, 0.90], wall: 'rock', cover: 0.40, tint: [0.17, 0.17, 0.17], tint2: [0.10, 0.105, 0.11], ice: [0.035, 0.13, 0.17], glint: 0.9, env: 1.25, exposure: 1.12 },
    light: [0xcfe4ff, 1.7, 0x86b4c8, 0x40505c, 0.55],
    density: 0.0088, fogZones: [[760, 1060, 0.0055], [1900, 2300, 0.0125]],
    neon: [[0x3dffb0, 0x58a8ff], [0x7dffcf, 0x3dffb0], [0x58c8ff, 0x58c8ff], [0xffc36b, 0xffc36b], [0x8fb0ff, 0x3dffb0], [0x3dffb0, 0x58a8ff]],
    weather: { color: 0xdfeee8, fall: 3.2, wind: 5, size: 1.15, amount: 1 },
    chase: { lit: [0.62, 0.74, 0.80], dark: [0.10, 0.16, 0.20], chunk: [0.52, 0.62, 0.68] },
    wind: 1.5, drone: { type: 'howl', freq: 420 },
  },
  inferno: {
    land: { haze: [0.30, 0.115, 0.075], sun: [-0.50, 0.72, -0.48], snow: [0.34, 0.325, 0.34], wall: 'rock', cover: 0.80, tint: [0.105, 0.088, 0.088], tint2: [0.055, 0.046, 0.048], ice: [0.16, 0.22, 0.28], glint: 0.1, bare: 0.36, bareCol: [0.085, 0.076, 0.078], env: 0.85, exposure: 1.18 },
    light: [0xffc09a, 2.2, 0x9a90a8, 0xb05a3a, 0.75],
    density: 0.0068, fogZones: [[1500, 1920, 0.0105]],
    neon: [[0xff7a1a, 0xc83dff], [0xff4a10, 0xff7a1a], [0xc83dff, 0xff7a1a], [0xff5a10, 0xff2a2a], [0xff3020, 0xff9a20], [0xff7a1a, 0xc83dff]],
    weather: { color: 0xff8a30, fall: -1.6, wind: 1.5, size: 0.9, amount: 0.55, glow: true },
    chase: { lit: [0.34, 0.22, 0.19], dark: [0.045, 0.032, 0.034], chunk: [0.07, 0.05, 0.05], under: [2.4, 0.55, 0.07], hot: true },
    wind: 0.6, drone: { type: 'lava', freq: 70 },
  },
  city: {
    land: { haze: [0.11, 0.075, 0.16], sun: [0.42, 0.85, -0.30], snow: [0.68, 0.72, 0.88], wall: 'rock', cover: 0.55, tint: [0.20, 0.20, 0.23], tint2: [0.12, 0.12, 0.15], ice: [0.06, 0.16, 0.26], glint: 0.9, bare: 0.20, bareCol: [0.050, 0.052, 0.062], road: true, env: 1.5, exposure: 1.18 },
    light: [0xc8d4ff, 1.15, 0x9aa0ff, 0x9a4a90, 0.62],
    density: 0.0058,
    neon: [[0x19e3ff, 0xff3df0], [0xff3df0, 0x19e3ff], [0x9a5cff, 0xff3df0], [0x19e3ff, 0x9a5cff], [0xffd23d, 0x19e3ff], [0xff3df0, 0x19e3ff]],
    weather: { color: 0xd8d0ff, fall: 2.6, wind: 2, size: 0.85, amount: 0.7 },
    chase: { lit: [0.52, 0.52, 0.72], dark: [0.10, 0.09, 0.19], chunk: [0.50, 0.53, 0.66], under: [0.9, 0.34, 0.12], machine: true },
    wind: 0.7, drone: { type: 'hum', freq: 55 },
  },
  apocalypse: {
    land: { haze: [0.46, 0.57, 0.72], sun: [0.48, 0.74, -0.48], snow: [0.84, 0.88, 0.94], wall: 'rock', cover: 0.44, tint: [0.23, 0.225, 0.235], tint2: [0.15, 0.15, 0.16], ice: [0.16, 0.36, 0.50], iceLight: 0.35, glint: 1, env: 0.72, exposure: 0.98 },
    light: [0xffeed6, 3.5, 0x9cc0f0, 0x7a88a4, 0.35],
    density: 0.005, fogZones: [[1340, 1660, 0.024, [0.56, 0.64, 0.74]]],
    neon: [[0xbfe4ff, 0x5a8cff], [0x5a8cff, 0xbfe4ff], [0xbfe4ff, 0x5a8cff], [0x7ab8ff, 0x7ab8ff], [0xe8f4ff, 0x9ac8ff], [0x5a8cff, 0xe8f4ff], [0xbfe4ff, 0x5a8cff]],
    weather: { color: 0xffffff, fall: 4.5, wind: 13, size: 1.2, amount: 1 },
    chase: { lit: [1.10, 1.08, 1.05], dark: [0.34, 0.42, 0.56], chunk: [0.86, 0.90, 0.96], giant: true },
    wind: 2.2, drone: { type: 'howl', freq: 620 },
  },
};
// some stretches close in: thicker fog, and a different colour in a whiteout
const near = (s, a, b) => Math.max(0, Math.min(1, (s - a + 40) / 80, (b + 40 - s) / 80));
export function setFog(fog, theme, s) {
  fog.density = theme.density;
  fog.color.setRGB(...theme.land.haze);
  for (const [a, b, density, color] of theme.fogZones || []) {
    const k = near(s, a, b);
    fog.density += (density - fog.density) * k;
    if (color) fog.color.lerp(whiteout.setRGB(...color), k);
  }
}
const whiteout = new Color();
