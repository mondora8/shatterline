// Plays a race against the bots in headless Chromium (player rides the solver's line).
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const url = 'file://' + new URL('../dist/index.html', import.meta.url).pathname;
const run = JSON.parse(readFileSync(new URL('./run.json', import.meta.url)));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const G = 'window.__shatterline';
const errors = [];
const open = async o => {
  const p = await (await b.newContext(o)).newPage();
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await p.goto(url); await p.waitForTimeout(1200);
  return p;
};
const snap = async (p, n) => { await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${n}.png` }); };
const page = await open({ viewport: { width: 1280, height: 720 } });
await snap(page, 'a-title');
await page.evaluate(`${G}.freeze(); ${G}.start('bots'); ${G}.advance(2.3)`);
await snap(page, 'b-start');
// solo start line, so the recorded run stays valid
await page.evaluate(`${G}.start('bots'); ${G}.setReplay(${JSON.stringify(run)}); ${G}.advance(1.9)`);
const ride = s => page.evaluate(`(()=>{const g=${G};for(let i=0;i<9000&&g.players[0].sim.s<${s}&&g.mode!=='results';i++)g.advance(1/60)})()`);
await ride(110); await snap(page, 'c-pack');
await ride(900); await snap(page, 'd-mid');
const t0 = Date.now();
await ride(9999);
await page.evaluate(`${G}.advance(3)`);
console.log('sim of rest of race took', Date.now() - t0, 'ms');
await snap(page, 'e-results');
const table = () => page.evaluate(`document.getElementById('resTitle').textContent+' | '+document.getElementById('resBody').innerText.replace(/\\s+/g,' ')`);
console.log(await table());
await page.evaluate(`${G}.freeze(false)`); await page.evaluate(`${G}.freeze(); ${G}.advance(150)`);
console.log('later:', await table());
await snap(page, 'f-results-final');
// buttons after a race
await page.locator('#rAgain').click(); console.log('again ->', await page.evaluate(`${G}.mode+' '+document.querySelector('.who').textContent`));
const phone = await open({ viewport: { width: 740, height: 340 }, hasTouch: true, isMobile: true });
await snap(phone, 'g-phone-title');
await phone.tap('#bBots'); await phone.tap('#howtoGo');
await phone.evaluate(`${G}.freeze(); ${G}.advance(3.2)`);
await snap(phone, 'h-phone-race');
console.log(errors.join('\n') || 'no errors');
await b.close();
