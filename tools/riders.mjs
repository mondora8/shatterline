// Drives the rider select with keyboard and mouse: node tools/riders.mjs <outdir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2], G = 'window.__shatterline', errors = [];
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 800, height: 450 } }); p.setDefaultTimeout(60000); await p.addInitScript(() => { window.SHATTERLINE_DRAWS = 0.5; });
p.on('pageerror', e => errors.push(e.message));
await p.goto('file://' + new URL('../dist/index.html', import.meta.url).pathname); await p.waitForTimeout(800);
const check = (what, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : `got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`); if (!ok) errors.push(what); };
const mode = () => p.evaluate(`${G}.mode`), who = (i = 0) => p.evaluate(`${G}.players[${i}].model.who?.id`), key = async (...k) => { for (const x of k) { await p.keyboard.press(x); await p.waitForTimeout(120); } };
const cast = await p.evaluate(`${G}.cast.map(c=>[c.who.split(',')[0],c.full,c.wear,c.board.name])`);
check('four women and four men', [cast.filter(c => c[0] === 'Woman').length, cast.filter(c => c[0] === 'Man').length], [4, 4]);
check('names, clothes and boards all differ', [1, 2, 3].map(k => new Set(cast.map(c => c[k])).size), [8, 8, 8]);
// keyboard only
await key('Enter'); check('time trial opens the rider select', await mode(), 'riders'); check('starts on the saved rider', await who(), 'kai');
await key('ArrowDown', 'ArrowDown'); check('arrows walk the riders', await who(), 'freya');
await key('Escape'); check('back returns to the title', await mode(), 'title'); check('the title shows the new rider', await who(), 'freya');
await key('Enter', 'ArrowDown', 'Enter'); check('enter picks and moves on', [await mode(), await who()], ['tracks', 'mateo']);
await key('Escape'); check('back from tracks returns to riders', [await mode(), await who()], ['riders', 'mateo']);
// mouse: hovering must not swap riders, one click shows, a second picks
await p.locator('[data-rider=viktor]').hover(); await p.waitForTimeout(150); check('hover leaves the rider alone', await who(), 'mateo');
await p.locator('[data-rider=viktor]').click(); check('a click shows', [await mode(), await who()], ['riders', 'viktor']);
await p.locator('[data-rider=viktor]').click(); check('a second click picks', await mode(), 'tracks');
await p.reload(); await p.waitForTimeout(800); check('remembered after a reload', await who(), 'viktor');
// split screen
await p.locator('#bSplit').click(); await p.locator('[data-rider=zola]').click(); await p.locator('#rGo').click();
check('player two cannot take the same rider', [await p.locator('#riderTitle').innerText(), await p.locator('[data-rider=zola]').isDisabled(), (await who()) !== 'zola'], ['PLAYER 2, CHOOSE', true, true]);
await p.locator('[data-rider=leila]').click(); await p.locator('#rBack').click(); check('back goes to player one', [await p.locator('#riderTitle').innerText(), await who()], ['PLAYER 1, CHOOSE', 'zola']);
await p.locator('#rGo').click(); await p.locator('#rGo').click(); await p.locator('#tGo').click(); if (await mode() === 'howto') await p.locator('#howtoGo').click();
await p.waitForFunction(`${G}.mode==='race'`, null, { timeout: 60000 }); check('both ride', [await who(0), await who(1)], ['zola', 'leila']);
await p.screenshot({ path: `${out}/riders-split.png` });
await key('Escape'); await p.locator('#pQuit').click();
// bots are the riders nobody picked
await p.locator('#bBots').click(); await p.locator('#d-easy').click(); await p.locator('[data-rider=thabo]').click(); await p.locator('#rGo').click(); await p.locator('#tGo').click();
await p.waitForFunction(`${G}.mode==='race'`); const five = await p.evaluate(`${G}.players.map(q=>q.model.who.id)`);
check('five different riders race', [five[0], new Set(five).size], ['thabo', 5]);
await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/riders-bots.png` });
console.log(errors.length ? `${errors.length} PROBLEMS\n${errors.join('\n')}` : 'no errors'); await b.close();
