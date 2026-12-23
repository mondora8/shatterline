import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const url = 'file://' + new URL('../dist/index.html', import.meta.url).pathname;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const G = 'window.__shatterline';
for (const [name, opts] of [['phone', { viewport: { width: 740, height: 340 }, hasTouch: true, isMobile: true }], ['desk', { viewport: { width: 740, height: 340 } }]]) {
  const page = await (await b.newContext(opts)).newPage();
  page.on('pageerror', e => console.log(e.message));
  page.on('console', m => /error|warn/i.test(m.type()) && !m.text().includes('ReadPixels') && console.log(m.text().slice(0, 300)));
  await page.goto(url); await page.waitForTimeout(1200);
  await page.evaluate(`${G}.start(true); ${G}.freeze(); ${G}.advance(3)`);
  await page.waitForTimeout(600); await page.screenshot({ path: `${out}/${name}-a.png` });
  await page.waitForTimeout(1500); await page.screenshot({ path: `${out}/${name}-b.png` });
  console.log(name, await page.evaluate(`JSON.stringify(${G}.players.map(p=>[p.cam.position.toArray().map(v=>+v.toFixed(1)),+p.cam.fov.toFixed(1),+p.cam.aspect.toFixed(2)]))`));
  // finish: put player 2 just short of the line
  await page.evaluate(`(()=>{const g=${G},r=g.players[1].sim;Object.assign(r,{s:2290,d:1,y:-0.16*2290-34,vs:32,cp:6,aS:2240});g.advance(3.5)})()`);
  await page.waitForTimeout(600); await page.screenshot({ path: `${out}/${name}-c.png` });
  console.log(await page.evaluate(`${G}.mode + ' | ' + document.getElementById('resTitle').textContent + ' | ' + document.getElementById('resBody').innerText.replace(/\\n+/g,' ')`));
}
await b.close();
