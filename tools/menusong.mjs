// The menu song plays on every menu and is silent on every ride: node tools/menusong.mjs
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright'), dist = new URL('../dist/', import.meta.url);
const server = createServer((q, r) => { const f = q.url.split('?')[0] === '/' ? 'index.html' : q.url.slice(1); try { const b = readFileSync(new URL(f, dist)); r.writeHead(200, { 'content-type': f.endsWith('mp3') ? 'audio/mpeg' : 'text/html' }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
await new Promise(ok => server.once('listening', ok));
const G = 'window.__shatterline', errors = []; let bad = 0;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await (await b.newContext({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true })).newPage(); p.on('pageerror', e => errors.push(e.message));
await p.addInitScript(() => {
  window.SHATTERLINE_DRAWS = 0.4; localStorage.setItem('shatterline.v1', JSON.stringify({ seen: true, course: 4, unlockAll: true }));
  // listen to the song's own channel
  const make = AudioContext.prototype.createMediaElementSource, link = AudioNode.prototype.connect;
  AudioContext.prototype.createMediaElementSource = function (e) { const s = make.call(this, e); s.connect = g => { link.call(s, g); const a = this.createAnalyser(); a.fftSize = 32768; link.call(g, a); window.loud = () => { const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((x, y) => x + y * y, 0) / d.length); }; return g; }; return s; };
});
await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.waitForFunction('document.getElementById("boot").hidden', null, { timeout: 40000 });
const check = async (label, on) => { await p.waitForTimeout(1500); if (!on) await p.waitForFunction(`${G}.menuSong.paused`, null, { timeout: 8000 }).catch(() => {}); const s = await p.evaluate(`({mode:${G}.mode,playing:!${G}.menuSong.paused,at:+${G}.menuSong.currentTime.toFixed(1),loud:window.loud?+loud().toFixed(4):0})`), ok = s.playing === on && (on ? s.loud > 0.01 : s.loud < 0.0005); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', label.padEnd(24), JSON.stringify(s)); };
const tap = id => p.locator(id).tap(), race = () => p.waitForFunction(`${G}.mode==='race'`, null, { timeout: 40000 });
await check('before any tap', false);
await p.touchscreen.tap(320, 5); await check('title', true);
await tap('#bSolo'); await check('choosing a rider', true);
await tap('#rGo'); await check('choosing a track', true);
await tap('#tGo'); await check('countdown', false); await race(); await check('riding', false);
await p.evaluate("document.getElementById('pauseBtn').click()"); await check('paused in a ride', false);
await tap('#pQuit'); await check('back on the title', true);
await tap('#bSettings'); await check('settings', true);
await p.evaluate("(()=>{const e=document.getElementById('setMusic');e.value=0;e.dispatchEvent(new Event('input'))})()"); await p.waitForTimeout(1500); const mute = await p.evaluate('loud()'); if (mute > 0.0005) bad++; console.log(mute > 0.0005 ? 'FAIL' : 'ok  ', 'music volume at zero');
await p.evaluate("(()=>{const e=document.getElementById('setMusic');e.value=0.6;e.dispatchEvent(new Event('input'))})()"); await p.evaluate(`${G}.menuSong.currentTime=${G}.menuSong.duration-1`); await p.waitForTimeout(1500); await check('loops at the end', true);
for (const k of ['bots', 'practice']) { await p.evaluate(`${G}.start('${k}','easy','city')`); await check(`${k} race`, false); }
console.log(errors.join('\n') || 'no errors'); console.log(bad ? `${bad} FAILED` : 'all good'); await b.close(); server.close(); process.exit(bad || errors.length ? 1 : 0);
