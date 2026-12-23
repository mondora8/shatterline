// Renders each instrumental to a WAV file and reports its level: node tools/music.mjs <outdir>
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { build } from 'esbuild';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const js = (await build({ entryPoints: [new URL('../src/music.js', import.meta.url).pathname], bundle: true, format: 'iife', globalName: 'M', write: false })).outputFiles[0].text;
const b = await chromium.launch();
const page = await b.newPage();
await page.addScriptTag({ content: js });
for (const track of ['amapiano', 'afrobeats', 'neon']) {
  const r = await page.evaluate(async track => {
    const rate = 32000, bars = 12, len = bars * 16 * 60 / M.TRACKS[track].bpm / 4 + 0.5;
    const ctx = new OfflineAudioContext(1, Math.ceil(rate * len), rate);
    const noise = ctx.createBuffer(1, rate * 2, rate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // same chain and default music volume as the game
    const comp = ctx.createDynamicsCompressor(), gain = ctx.createGain();
    gain.gain.value = 0.3; gain.connect(comp); comp.connect(ctx.destination);
    const music = M.createMusic(ctx, noise, gain);
    let t = 0.05;
    for (let s = 0; s < bars * 16; s++) t = music.step(t, s, track, { intensity: s >= 128 ? 0.8 : 0 });
    const x = (await ctx.startRendering()).getChannelData(0);
    let peak = 0, sum = 0;
    for (const v of x) { peak = Math.max(peak, Math.abs(v)); sum += v * v; }
    const pcm = new Int16Array(x.length);
    // boost the preview so it is comfortable to listen to on its own
    for (let i = 0; i < x.length; i++) pcm[i] = Math.max(-1, Math.min(1, x[i] * 0.9 / peak)) * 32767;
    let s = ''; const u = new Uint8Array(pcm.buffer);
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return { peak, rms: Math.sqrt(sum / x.length), secs: x.length / rate, rate, pcm: btoa(s) };
  }, track);
  const data = Buffer.from(r.pcm, 'base64'), h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(r.rate, 24); h.writeUInt32LE(r.rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  writeFileSync(`${out}/${track}.wav`, Buffer.concat([h, data]));
  console.log(track, `${r.secs.toFixed(1)} s  peak ${r.peak.toFixed(2)}  rms ${r.rms.toFixed(3)}`);
}
await b.close();
