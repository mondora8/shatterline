// Picks up and uses every booster in the real game: node tools/boosting.mjs <outdir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2], url = 'file://' + new URL('../dist/index.html', import.meta.url).pathname, G = 'window.__shatterline', errors = [];
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const open = async touch => {
  const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: touch, isMobile: touch })).newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await p.addInitScript(() => { window.SHATTERLINE_DRAWS = 0.3; localStorage.setItem('shatterline.v1', JSON.stringify({ seen: true, course: 4, unlockAll: true, hinted: true, done: { glacier: true } })); });
  await p.goto(url); await p.waitForFunction('document.getElementById("boot").hidden', null, { timeout: 40000 }); return p;
};
const shot = async (p, name) => { await p.evaluate(`${G}.still()`); await p.screenshot({ path: `${out}/${name}.png` }); await p.evaluate(`${G}.still(false);${G}.freeze()`); };
const info = (p, i = 0) => p.evaluate(`(()=>{const q=${G}.players[${i}],r=q.sim;return JSON.stringify({item:${G}.boosters.item(q),nitro:+r.nitro.toFixed(1),freeze:+r.freeze.toFixed(1),shield:r.shield,gap:Math.round(r.s-r.aS),kmh:Math.round(r.vs*3.6),hud:q.hud.pack.textContent,button:document.querySelector('[data-t="${i}:use"]').innerText.replace(/\\s+/g,' ')})})()`);
async function tour(p, press, tag) {
  await p.evaluate(`${G}.start('bots','easy','glacier');${G}.freeze();${G}.advance(3.8)`);
  // lift the rider to the snow at the new place by riding from there
  for (const type of ['nitro', 'freeze', 'shield']) {
    await p.evaluate(`(()=>{const g=${G},k=g.boosters.spots.find(q=>q.type==='${type}'),a=g.players[0],r=a.sim;Object.assign(r,{s:k.s-16,d:k.d,vd:0,vy:0,vs:34,dead:false,grounded:false,slip:0,y:g.groundAt(k.s-16,k.d)+0.05,aS:k.s-42,aHold:0,guard:3});g.advance(1/60)})()`);
    await shot(p, `${tag}-${type}-1`);
    await p.evaluate(`${G}.advance(0.55)`); console.log(type, 'picked up', await info(p));
    if (type !== 'shield') { await press(p); await p.evaluate(`${G}.advance(0.9)`); console.log(type, 'in use   ', await info(p)); }
    await shot(p, `${tag}-${type}-2`);
    if (type !== 'shield') { await p.evaluate(`${G}.players[0].sim.guard=6;${G}.advance(3.4)`); console.log(type, 'over     ', await info(p)); }
  }
}
const phone = await open(true), desk = await open(false);
console.log('PHONE'); await tour(phone, async p => { const h = await p.locator('[data-t="0:use"]').boundingBox(); const c=await p.context().newCDPSession(p);await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:h.x+h.width/2,y:h.y+h.height/2}]});await p.evaluate(`${G}.advance(0.05)`);await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); console.log('button', JSON.stringify(h)); }, 'phone');
console.log('KEYBOARD'); await tour(desk, async p => { await p.keyboard.down('KeyQ'); await p.evaluate(`${G}.advance(0.05)`); await p.keyboard.up('KeyQ'); }, 'desk');
for (const kind of ['solo', 'practice']) console.log(kind, 'boosters on:', await phone.evaluate(`(()=>{${G}.start('${kind}',null,'glacier');${G}.freeze();${G}.advance(4);return ${G}.boosters.on+' button '+getComputedStyle(document.querySelector('[data-t="0:use"]')).display})()`));
await phone.evaluate(`${G}.start('versus',null,'city');${G}.freeze();${G}.advance(4);${G}.boosters.give(${G}.players[0],'nitro');${G}.boosters.give(${G}.players[1],'freeze');${G}.players[1].sim.shield=true;${G}.advance(0.1)`);
await shot(phone, 'split'); console.log('P2', await info(phone, 1));
await desk.evaluate(`${G}.start('versus',null,'city');${G}.freeze();${G}.advance(4);${G}.boosters.give(${G}.players[1],'freeze')`);
await desk.keyboard.down(','); await desk.evaluate(`${G}.advance(0.1)`); await desk.keyboard.up(','); console.log('P2 pressed , ->', await info(desk, 1));
console.log(errors.length ? errors.join('\n') : 'no errors'); await b.close();
