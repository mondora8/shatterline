import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const url = 'file://' + new URL('../dist/index.html', import.meta.url).pathname;
const run = JSON.parse(readFileSync(new URL('./run.json', import.meta.url)));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const G = 'window.__shatterline';
const errors = [];
const open = async opts => {
  const ctx = await b.newContext(opts); const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  return { ctx, page };
};
const snap = async (page, n) => { await page.waitForTimeout(500); await page.screenshot({ path: `${out}/${n}.png` }); };

// phone
{
  const { ctx, page } = await open({ viewport: { width: 740, height: 340 }, hasTouch: true, isMobile: true });
  await page.goto(url); await page.waitForTimeout(1500);
  await snap(page, 'p1-title');
  await page.tap('#bSolo'); await snap(page, 'p2-howto');
  await page.tap('#howtoGo'); await page.evaluate(`${G}.freeze(); ${G}.advance(2.5)`); await snap(page, 'p3-race');
  // real multi-touch on the steer and jump buttons
  const cdp = await ctx.newCDPSession(page);
  const centre = async sel => { const r = await page.locator(sel).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const right = { ...(await centre('[data-stick="0"]')), id: 1 }, jump = { ...(await centre('[data-t="0:jump"]')), id: 2 };
  right.x += 55; // press right of centre for full right steer
  const d0 = await page.evaluate(`${G}.players[0].sim.d`);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [right] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [right, jump] });
  await page.evaluate(`${G}.advance(0.25)`);
  console.log('touch: d', d0, '->', await page.evaluate(`${G}.players[0].sim.d.toFixed(2)`), 'airborne', await page.evaluate(`!${G}.players[0].sim.grounded`));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.tap('#pauseBtn'); await snap(page, 'p4-pause');
  await page.tap('#pSettings'); await snap(page, 'p5-settings');
  await page.tap('#setBack'); await page.tap('#pQuit'); await page.tap('#bSplit');
  await page.evaluate(`${G}.advance(3)`); await snap(page, 'p6-versus'); await page.waitForTimeout(1500); await snap(page, 'p6b-versus'); console.log('p2cam', await page.evaluate(`JSON.stringify([${G}.mode, ${G}.players[1].cam.position.toArray(), ${G}.players[1].cam.quaternion.toArray(), ${G}.players[1].cam.fov])`));
  await page.setViewportSize({ width: 390, height: 844 }); await snap(page, 'p7-portrait');
  console.log('portrait mode', await page.evaluate(`${G}.mode`));
  await ctx.close();
}
// gamepad + versus finish
{
  const { ctx, page } = await open({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => {
    const mk = () => ({ axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) });
    window.__pads = [mk()];
    navigator.getGamepads = () => window.__pads;
    localStorage.setItem('shatterline.v1', JSON.stringify({ seen: true, hinted: true }));
  });
  await page.goto(url); await page.waitForTimeout(1500);
  const press = async i => { await page.evaluate(i => { window.__pads[0].buttons[i].pressed = true; }, i); await page.waitForTimeout(600); await page.evaluate(i => { window.__pads[0].buttons[i].pressed = false; }, i); await page.waitForTimeout(600); };
  await press(13); await press(0); // down, A -> versus
  await page.waitForTimeout(500);
  console.log('pad menu ->', await page.evaluate(`${G}.mode`), 'two panes', await page.locator('.pane').count());
  await page.evaluate(`${G}.freeze(); ${G}.advance(2.2)`);
  await page.evaluate(() => { window.__pads[0].axes[0] = 1; });
  await page.evaluate(`${G}.advance(0.3)`);
  console.log('pad steer: p1 d, p2 d =', await page.evaluate(`${G}.players.map(p=>p.sim.d.toFixed(2)).join()`));
  await page.evaluate(() => { window.__pads[0].axes[0] = 0; });
  await page.evaluate(`${G}.freeze(false)`); await press(9);
  console.log('pad start ->', await page.evaluate(`${G}.mode`));
  await page.evaluate(`${G}.freeze(false)`); await press(9);
  console.log('pad start again ->', await page.evaluate(`${G}.mode`));
  await ctx.close();
}
console.log(errors.join('\n') || 'no errors');
await b.close();
