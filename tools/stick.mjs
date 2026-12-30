// Drives the on-screen joystick with real multi-touch and mouse events: node tools/stick.mjs <outdir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const url = 'file://' + new URL('../dist/index.html', import.meta.url).pathname;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const G = 'window.__shatterline', errors = [];
const open = async o => {
  const c = await b.newContext(o);
  await c.addInitScript(() => localStorage.setItem('shatterline.v1', JSON.stringify({ seen: true, course: 4 })));
  const p = await c.newPage(); await p.addInitScript(() => { window.SHATTERLINE_DRAWS = 0.5; }); p.on('pageerror', e => errors.push(e.message));
  await p.goto(url); await p.waitForTimeout(1200);
  return p;
};
const read = p => p.evaluate(`({steer:+(${G}.players[0].input.steer||0).toFixed(2),jump:!!${G}.players[0].input.jump,d:+${G}.players[0].sim.d.toFixed(1),thumb:document.querySelector('[data-stick="0"] .thumb').style.transform||'centre'})`);
const log = async (p, label) => { await p.waitForTimeout(350); console.log(label.padEnd(26), JSON.stringify(await read(p))); };
const centre = async (p, sel) => { const r = await p.locator(sel).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 }; };

const ph = await open({ viewport: { width: 740, height: 340 }, hasTouch: true, isMobile: true });
await ph.locator('#bSolo').tap(); await ph.locator('#rGo').tap(); await ph.locator('#tGo').tap(); await ph.waitForFunction(`${G}.mode==='race'`, null, { timeout: 60000 }); await ph.waitForTimeout(300);
const cdp = await ph.context().newCDPSession(ph);
const fingers = async (type, list) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: list.map(([id, x, y]) => ({ id, x, y })) });
const s = await centre(ph, '[data-stick="0"] .base'), j = await centre(ph, '[data-t="0:jump"]');
await ph.screenshot({ path: `${out}/1-phone.png` });
await fingers('touchStart', [[1, s.x, s.y]]); await log(ph, 'finger on centre');
await fingers('touchMove', [[1, s.x - s.r * 0.35, s.y]]); await log(ph, 'a little left');
await fingers('touchMove', [[1, s.x - 300, s.y + 10]]); await log(ph, 'far left, past the rim');
await ph.screenshot({ path: `${out}/2-phone-left.png` });
await fingers('touchMove', [[1, s.x + 300, s.y]]); await log(ph, 'far right');
await fingers('touchStart', [[1, s.x + 300, s.y], [2, j.x, j.y]]); await log(ph, 'right + second finger jump');
await fingers('touchEnd', [[1, s.x + 300, s.y]]); await log(ph, 'stick lifted, jump held');
await fingers('touchEnd', []); await log(ph, 'all lifted');
// pausing with the stick held must not leave it stuck
await fingers('touchStart', [[1, s.x + 40, s.y]]); await ph.waitForTimeout(200);
await ph.keyboard.press('Escape'); await ph.waitForTimeout(300); await fingers('touchEnd', []); await ph.locator('#pResume').tap(); await log(ph, 'after pause and resume');
await ph.evaluate(`${G}.start('versus')`); await ph.waitForTimeout(2600); await ph.screenshot({ path: `${out}/3-phone-split.png` }); await ph.close();

const pc = await open({ viewport: { width: 1280, height: 720 } });
await pc.locator('#bSolo').click(); await pc.locator('#rGo').click(); await pc.locator('#tGo').click(); await pc.waitForFunction(`${G}.mode==='race'`, null, { timeout: 60000 }); await pc.waitForTimeout(300);
const m = await centre(pc, '[data-stick="0"] .base');
await pc.mouse.move(m.x, m.y); await pc.mouse.down(); await pc.mouse.move(m.x - 200, m.y); await log(pc, 'mouse drag left');
await pc.screenshot({ path: `${out}/4-desktop.png` });
await pc.mouse.move(m.x + 500, m.y - 300); await log(pc, 'mouse far up-right');
await pc.mouse.up(); await log(pc, 'mouse released');
await pc.keyboard.down('KeyA'); await log(pc, 'keyboard A still works'); await pc.keyboard.up('KeyA');
console.log('desktop action buttons shown:', await pc.locator('[data-t="0:jump"]').isVisible());
console.log(errors.join('\n') || 'no errors');
await b.close();
