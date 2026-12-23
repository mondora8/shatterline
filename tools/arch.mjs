// Screenshots as the camera passes under every overhead beam.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const run = JSON.parse(readFileSync(new URL('./run.json', import.meta.url)));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await b.newPage({ viewport: { width: 640, height: 360 } });
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto('file://' + new URL('../dist/index.html', import.meta.url).pathname); await page.waitForTimeout(1200);
const G = 'window.__shatterline';
await page.evaluate(`${G}.freeze(); ${G}.start('bots'); ${G}.setReplay(${JSON.stringify(run)}); ${G}.advance(1.9)`);
for (const s of [794, 899, 2027, 2107]) {
  await page.evaluate(`(()=>{const g=${G};for(let i=0;i<9000&&g.players[0].sim.s<${s};i++)g.advance(1/120)})()`);
  await page.waitForTimeout(500); await page.screenshot({ path: `${out}/arch${s}.png` });
}
console.log(errors.join('\n') || 'no errors');
await b.close();
