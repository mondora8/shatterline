import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const G = 'window.__shatterline';
const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto('file://' + new URL('../dist/index.html', import.meta.url).pathname); await page.waitForTimeout(1200);
await page.evaluate(`${G}.freeze(); ${G}.start(false); ${G}.advance(2.6)`);
for (const [n, gap] of [['near', 24], ['on-you', 9]]) {
  await page.evaluate(`(()=>{const g=${G},r=g.players[0].sim;r.aS=r.s-${gap};g.advance(0.25)})()`);
  await page.waitForTimeout(600); await page.screenshot({ path: `${out}/${n}.png` });
}
await page.evaluate(`(()=>{const g=${G},r=g.players[0].sim;Object.assign(r,{s:1208,d:0,y:-0.16*1208-12,vs:34,cp:3,aS:1150,grounded:true});g.advance(0.05)})()`);
await page.waitForTimeout(600); await page.screenshot({ path: `${out}/railyard.png` });
console.log(errors.join('\n') || 'no errors');
const t = await (await b.newContext({ viewport: { width: 740, height: 340 }, hasTouch: true, isMobile: true })).newPage();
await t.goto('file://' + new URL('../dist/index.html', import.meta.url).pathname); await t.waitForTimeout(1200);
await t.tap('#bSolo'); await t.waitForTimeout(600); await t.screenshot({ path: `${out}/touch-howto.png` });
await b.close();
