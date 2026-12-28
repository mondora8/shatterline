// Menus and modes: unlocking, practice, split screen on every track, phone layout.
// node tools/flows.mjs <outdir>
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const url = 'file://' + new URL('../dist/index.html', import.meta.url).pathname;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const G = 'window.__shatterline', errors = [];
const ids = ['glacier', 'forest', 'inferno', 'city', 'apocalypse'];
const open = async (o, save) => {
  const c = await b.newContext(o);
  // seed the save once per tab, so a reload keeps what the game wrote
  await c.addInitScript(s => { if (location.protocol === 'file:' && !sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('shatterline.v1', s); } }, JSON.stringify(save));
  const p = await c.newPage(); await p.addInitScript(() => { window.SHATTERLINE_DRAWS = 0.5; });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await p.goto(url); await p.waitForTimeout(800);
  return p;
};
const shoot = async (p, o) => { await p.evaluate(`${G}.still()`); await p.screenshot(o); await p.evaluate(`${G}.still(false)`); };
const txt = (p, s) => p.locator(s).innerText();
const finish = p => p.evaluate(`(()=>{const g=${G};for(const q of g.players.slice(0,2)){Object.assign(q.sim,{s:2296,d:0,cp:6,dead:false,grounded:false,vy:0,y:1e4,noChase:true})}g.advance(5)})()`);

// a new player: only the first mountain is open
const p = await open({ viewport: { width: 1280, height: 720 } }, { seen: true, course: 4 });
await p.locator('#bSolo').click(); await p.locator('#rGo').click();
console.log('start screen:', await txt(p, '#tName'), '|', await txt(p, '#tGo'));
await p.locator('#trackList button').nth(1).click();
console.log('second track:', await txt(p, '#tName'), '|', await txt(p, '#tGo'), '|', await p.locator('#tGo').isDisabled(), '|', (await txt(p, '#tFacts')).split('STATUS')[1].trim());
// drag to rotate the preview
await shoot(p, { path: `${out}/1-before-drag.png` });
await p.mouse.move(640, 300); await p.mouse.down(); await p.mouse.move(340, 380, { steps: 8 }); await p.mouse.up();
await shoot(p, { path: `${out}/2-after-drag.png` });
// finishing a track opens the next
await p.locator('#trackList button').nth(0).click(); await p.locator('#tGo').click();
await p.evaluate(`${G}.freeze(); ${G}.advance(3)`); await finish(p);
console.log('results:', (await txt(p, '#results')).replace(/\s+/g, ' '));
await p.locator('#rTracks').click(); await p.locator('#trackList button').nth(1).click();
console.log('after finishing 1:', await txt(p, '#tGo'), '| best', (await txt(p, '#tFacts')).includes('none yet') ? 'none' : 'n/a');
await p.locator('#trackList button').nth(0).click();
console.log('glacier best shown:', (await txt(p, '#tFacts')).match(/BEST TIME\s+(\S+)/)?.[1]);
await p.locator('#tBack').click(); await p.reload(); await p.waitForTimeout(800); await p.locator('#bSolo').click(); await p.locator('#rGo').click(); await p.locator('#trackList button').nth(1).click();
console.log('after reload:', await txt(p, '#tGo'), '| title said', await txt(p, '#bestline'));
await p.locator('#tBack').click(); await p.locator('#rBack').click();
// practice: every track open, no chase, even standing still
await p.locator('#bPractice').click(); await p.locator('#rGo').click();
for (let i = 0; i < 5; i++) {
  await p.locator('#trackList button').nth(i).click(); await p.locator('#tGo').click();
  const r = await p.evaluate(`(()=>{const g=${G};g.freeze();g.advance(2);const a=g.players[0].sim;a.aS=a.s-3;g.advance(0.5);return [g.mode, a.noChase, a.aS, a.cause]})()`);
  await p.waitForTimeout(250);
  console.log('practice', ids[i].padEnd(11), JSON.stringify(r), '|', await txt(p, '.gap'));
  if (i === 2) await shoot(p, { path: `${out}/3-practice.png` });
  await p.evaluate(`${G}.freeze(false)`); await p.keyboard.press('Escape'); await p.locator('#pQuit').click(); await p.locator('#bPractice').click(); await p.locator('#rGo').click();
}
await p.locator('#tBack').click(); await p.locator('#rBack').click();

// split screen on every track, both riders keeping their own checkpoint and chase
await p.close();
const q = await open({ viewport: { width: 1280, height: 720 } }, { seen: true, course: 4, unlockAll: true });
for (const id of ids) {
  const r = await q.evaluate(`(()=>{const g=${G};g.start('versus',null,'${id}');g.freeze();g.advance(2.2);
    const [a,c]=g.players;const cps=a.sim;
    // player one rides on to the second gate, player two stays behind
    a.sim.cp=2;a.sim.dead=true;a.sim.deadT=1;g.advance(0.9);
    return {p1:[a.sim.cp,Math.round(a.sim.s),Math.round(a.sim.aS)],p2:[c.sim.cp,Math.round(c.sim.s),Math.round(c.sim.aS)]}})()`);
  await shoot(q, { path: `${out}/4-split-${id}.png` });
  console.log('split', id.padEnd(11), JSON.stringify(r));
}
await finish(q); console.log('split results:', (await txt(q, '#results h2')));
// against bots on the hardest mountain
await q.evaluate(`${G}.start('bots','hard','apocalypse'); ${G}.advance(8)`); await shoot(q, { path: `${out}/5-bots.png` });
console.log('bots:', await txt(q, '.place'), await txt(q, '.who'));

// phone
await q.close();
const m = await open({ viewport: { width: 740, height: 340 }, hasTouch: true, isMobile: true }, { seen: true, course: 4 });
await shoot(m, { path: `${out}/6-phone-title.png` });
await m.locator('#bSolo').tap(); await m.locator('#rGo').tap(); await shoot(m, { path: `${out}/7-phone-tracks.png` });
await m.locator('#trackList button').nth(4).tap(); await shoot(m, { path: `${out}/8-phone-locked.png` });
await m.locator('#trackList button').nth(0).tap(); await m.locator('#tGo').tap(); await m.waitForTimeout(3000);
console.log('phone race:', await m.evaluate(`${G}.mode`), '| stick', await m.locator('[data-stick="0"]').isVisible());
console.log(errors.slice(0, 10).join('\n') || 'no errors');
await b.close();
