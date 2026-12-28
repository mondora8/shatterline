// Plays every track in the real game by replaying the solver's inputs, and takes
// pictures on the way: node tools/tracks.mjs <outdir> [track]
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2], only = process.argv[3];
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const G = 'window.__shatterline', errors = [];
const ids = ['glacier', 'forest', 'inferno', 'city', 'apocalypse'].filter(t => !only || t === only);
const SHOTS = { glacier: [120, 640, 850, 1240], forest: [200, 860, 1190, 1650], inferno: [100, 440, 1180, 2190], city: [100, 810, 1200, 1560], apocalypse: [230, 440, 1160, 1420] };
const shoot = async (p, o) => { await p.evaluate(`${G}.still()`); await p.screenshot(o); await p.evaluate(`${G}.still(false);${G}.freeze()`); };
for (const id of ids) {
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }); await p.addInitScript(() => { window.SHATTERLINE_DRAWS = 0.5; });
  p.on('pageerror', e => errors.push(`${id}: ${e.message}`));
  p.on('console', m => m.type() === 'error' && errors.push(`${id}: ${m.text()}`));
  await p.addInitScript(() => localStorage.setItem('shatterline.v1', JSON.stringify({ seen: true, course: 4, unlockAll: true })));
  await p.goto('file://' + new URL('../dist/index.html', import.meta.url).pathname);
  await p.waitForTimeout(800);
  const t0 = Date.now();
  await p.evaluate(`${G}.freeze(); ${G}.openTracks('solo'); ${G}.showTrack(${['glacier', 'forest', 'inferno', 'city', 'apocalypse'].indexOf(id)})`);
  const load = Date.now() - t0;
  await shoot(p, { path: `${out}/${id}-0select.png` });
  const run = JSON.parse(readFileSync(new URL(`./runs/${id}.json`, import.meta.url)));
  await p.evaluate(`${G}.start('solo', null, '${id}'); ${G}.setReplay(${JSON.stringify(run)})`);
  let n = 1, lastCp = 0, cps = 0;
  for (const at of [...SHOTS[id], 2400]) {
    for (let i = 0; i < 2000; i++) {
      const [s, mode, cp] = await p.evaluate(`(()=>{const g=${G};for(let k=0;k<150;k++){if(g.players[0].sim.s>=${at}||g.mode==='results')break;g.advance(1/60)}return [g.players[0].sim.s,g.mode,g.players[0].sim.cp]})()`);
      cps = Math.max(cps, cp);
      if (s >= at || mode === 'results') break;
    }
    if (at < 2400) { await shoot(p, { path: `${out}/${id}-${n++}.png` }); }
  }
  for (let i = 0; i < 40 && await p.evaluate(`${G}.mode`) !== 'results'; i++) await p.evaluate(`${G}.advance(0.25)`);
  const r = await p.evaluate(`(()=>{const a=${G}.players[0].sim;return {finished:a.finished,time:+a.finishTime.toFixed(2),deaths:a.deaths,cp:a.cp,grinds:a.grinds}})()`);
  await shoot(p, { path: `${out}/${id}-9results.png` });
  console.log(id.padEnd(11), JSON.stringify(r), `switch ${load} ms`);
  await p.close();
}
console.log(errors.slice(0, 12).join('\n') || 'no errors');
await b.close();
