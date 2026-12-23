// Drives the built game in headless Chromium: replays the solver's run and
// takes screenshots along the way. usage: node tools/shots.mjs <outdir> [set]
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const out = process.argv[2];
const set = process.argv[3] || 'desk';
mkdirSync(out, { recursive: true });
const run = JSON.parse(readFileSync(new URL('./run.json', import.meta.url)));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const phone = set === 'phone';
const ctx = await browser.newContext(phone
  ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }
  : { viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', m => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
await page.goto('file://' + new URL('../dist/index.html', import.meta.url).pathname);
await page.waitForTimeout(2500);
const shot = async name => { await page.waitForTimeout(350); await page.screenshot({ path: `${out}/${name}.png` }); };
const G = 'window.__shatterline';
// freeze the real-time loop's clock so only advance() moves the game
const advance = s => page.evaluate(`${G}.advance(${s})`);
const freeze = () => page.evaluate(`${G}.freeze()`);
const rideTo = async (s, player = 0) => {
  for (let i = 0; i < 4000; i++) {
    const at = await page.evaluate(`(()=>{const g=${G};for(let k=0;k<6;k++){if(g.players[${player}].sim.s>=${s}||g.mode==='results')break;g.advance(1/60)}return [g.players[${player}].sim.s,g.mode]})()`);
    if (at[0] >= s || at[1] === 'results') return at;
  }
};

if (set === 'desk' || set === 'phone') {
  await shot('01-title');
  if (phone) await page.tap('#bSolo'); else await page.keyboard.press('Enter');
  await shot('02-howto');
  if (phone) await page.tap('#howtoGo'); else await page.keyboard.press('Enter');
  await freeze();
  await page.evaluate(`${G}.setReplay(${JSON.stringify(run)})`);
  await advance(1.9);
  const stops = phone ? [30, 600, 1262] : [40, 150, 390, 540, 556, 668, 800, 1012, 1262, 1520, 1700, 2030, 2180];
  for (const s of stops) { await rideTo(s); await shot(`s${String(s).padStart(4, '0')}`); }
  await rideTo(2400);
  await advance(3);
  await shot('90-results');
  console.log('final', await page.evaluate(`JSON.stringify({mode:${G}.mode,deaths:${G}.players[0].sim.deaths,time:${G}.players[0].sim.finishTime})`));
} else if (set === 'extra') {
  await page.evaluate(`${G}.start(false)`);
  await freeze();
  await advance(1.9);
  // hold right, then left, to look at both carves
  await page.keyboard.down('KeyD'); await advance(0.45); await shot('turn-right');
  console.log('d after D', await page.evaluate(`${G}.players[0].sim.d`));
  await page.keyboard.up('KeyD'); await page.keyboard.down('KeyA'); await advance(0.7); await shot('turn-left');
  await page.keyboard.up('KeyA'); await page.keyboard.down('KeyS'); await advance(0.5); await shot('brake');
  await page.keyboard.up('KeyS'); await page.keyboard.down('Space'); await advance(0.45); await shot('jump');
  await page.keyboard.up('Space'); await advance(1.2);
  for (let i = 0; i < 600; i++) { if (await page.evaluate(`${G}.players[0].sim.dead`)) break; await advance(1 / 30); }
  await advance(0.25); await shot('shatter');
  await advance(1.2); await shot('respawn');
  await page.keyboard.press('Escape'); await shot('pause');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await shot('settings');
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  console.log('mode after esc esc', await page.evaluate(`${G}.mode`));
  await advance(6); await shot('avalanche-close');
  await page.evaluate(`${G}.start(true)`); await advance(1.9);
  await page.keyboard.down('ArrowRight'); await page.keyboard.down('KeyA'); await advance(0.35);
  console.log('versus d', await page.evaluate(`${G}.players.map(p=>p.sim.d.toFixed(2)).join()`));
  await page.keyboard.up('ArrowRight'); await page.keyboard.up('KeyA'); await advance(0.9); await shot('versus');
}
console.log(errors.slice(0, 10).join('\n') || 'no console errors');
await browser.close();
