// Two browsers find each other through a local PeerJS server and race.
// First run: npx peer --port 9000   then: node tools/online.mjs <outdir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2];
const url = 'file://' + new URL('../dist/index.html', import.meta.url).pathname;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-features=WebRtcHideLocalIpsWithMdns', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const G = 'window.__shatterline';
const errors = [];
const open = async name => {
  const c = await b.newContext({ viewport: { width: 640, height: 360 } });
  await c.addInitScript(rider => {
    window.SHATTERLINE_PEER = { host: '127.0.0.1', port: 9000, path: '/', secure: false, config: { iceServers: [] } };
    localStorage.setItem('shatterline.v1', JSON.stringify({ seen: true, course: 4, glow: false, unlockAll: true, rider }));
  }, { A: 'mei', B: 'viktor', H: 'zola', J: 'zola' }[name] || 'kai');
  const p = await c.newPage(); await p.addInitScript(() => { window.SHATTERLINE_DRAWS = 0.4; });
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  p.on('console', m => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  await p.goto(url); await p.waitForTimeout(1000);
  return p;
};
const state = p => p.evaluate(`(()=>{const g=${G},a=g.players[0].sim,r=g.players[1].sim;return {mode:g.mode,me:[Math.round(a.s),+a.d.toFixed(1),+a.slip.toFixed(1),g.bananas.ammo(g.players[0])],rival:[Math.round(r.s),+r.d.toFixed(1),+r.slip.toFixed(1)]}})()`);
const wait = (p, expr) => p.waitForFunction(expr, null, { timeout: 40000, polling: 100 });
// the track is picked on the way in; the host's choice is the one raced
const versus = async (p, i = 0) => { await p.locator('#bVersus').click(); await p.locator('#rGo').click(); await p.locator('#trackList button').nth(i).click(); await p.locator('#tGo').click(); };
const A = await open('A'), B = await open('B');
await versus(A); await A.locator('#oQuick').click(); await A.waitForTimeout(1500);
console.log('A alone:', await A.locator('#lobbyMsg').innerText());
await versus(B); await B.locator('#oQuick').click();
await Promise.all([wait(A, `${G}.mode==='race'`), wait(B, `${G}.mode==='race'`)]);
console.log('matched. A', JSON.stringify(await state(A)), '\n         B', JSON.stringify(await state(B)));
await A.waitForTimeout(700);
const panes = async p => p.evaluate(`JSON.stringify({hud:document.getElementById('hud').className,halves:[...document.querySelectorAll('#hud .pane')].map(e=>e.innerText.replace(/\\s+/g,' ')),chase:${G}.players.slice(0,2).map(p=>Math.round(p.sim.s-p.sim.aS))})`);
const cast = p => p.evaluate(`${G}.players.slice(0,2).map(q=>q.model.who.id).join(' v ')`);
console.log('riders: A', await cast(A), '| B', await cast(B), (await cast(A)) === 'mei v viktor' && (await cast(B)) === 'viktor v mei' ? 'ok' : 'WRONG');
console.log('A sees', await panes(A), '\nB sees', await panes(B));
await Promise.all([A.screenshot({ path: `${out}/a-split.png` }), B.screenshot({ path: `${out}/b-split.png` })]);
console.log('riding. A', JSON.stringify(await state(A)), '\n        B', JSON.stringify(await state(B)));
// A third player must not be dropped into the running race
const C = await open('C'); await versus(C); await C.locator('#oQuick').click(); await C.waitForTimeout(6000);
console.log('C while A and B race:', await C.evaluate(`${G}.mode`), '|', await C.locator('#lobbyMsg').innerText());
await C.locator('#lCancel').click();
// give A a banana and have them throw it at B, side by side
await A.evaluate(`${G}.players.forEach(p=>{});${G}.start`);
await A.locator('#rTitle').evaluate(() => 0);
const hold = `(()=>{const g=${G},a=g.players[0].sim;g.bananas.reset(g.players,true);a.dead=false;g.players[0].ban={ammo:3,taken:new Set(),shield:0,held:false,wait:null}})()`;
await A.evaluate(hold);
await A.evaluate(`Object.assign(${G}.players[0].sim,{aS:-500,aHold:999})`); await B.evaluate(`Object.assign(${G}.players[0].sim,{aS:-500,aHold:999})`);
await B.evaluate(`window.hits=0;setInterval(()=>{if(${G}.players[0].sim.slip>0)window.hits++},50)`);
for (let i = 0; i < 3; i++) { await A.keyboard.down('KeyE'); await A.waitForTimeout(250); await A.keyboard.up('KeyE'); await A.waitForTimeout(900); }
await B.screenshot({ path: `${out}/b-race.png` });
console.log('after throws: A ammo', await A.evaluate(`${G}.bananas.ammo(${G}.players[0])`), '| B slipped samples', await B.evaluate('window.hits'));
// B opens the menu: the race must carry on
const before = (await state(B)).me[0]; await B.keyboard.press('Escape'); await B.waitForTimeout(800);
console.log('B paused', await B.evaluate(`${G}.mode`), 'moved', (await state(B)).me[0] - before, 'm'); await B.keyboard.press('Escape');
// finish: A first, then B
const jump = `Object.assign(${G}.players[0].sim,{s:2285,d:0,dead:false,y:-9999})`;
const land = p => p.evaluate(`(async()=>{const g=${G},r=g.players[0].sim;const {s}=r;r.s=2296;r.d=0;r.cp=6;r.aS=2000;r.aHold=999;r.dead=false;r.grounded=false;r.vy=0;r.y=1e9;r.y=1e4})()`);
await land(A); await wait(A, `${G}.mode==='results'`);
console.log('A results:', (await A.locator('#results').innerText()).replace(/\s+/g, ' '));
await B.waitForTimeout(800); await land(B); await wait(B, `${G}.mode==='results'`); await B.waitForTimeout(1200);
console.log('B results:', (await B.locator('#results').innerText()).replace(/\s+/g, ' '));
await B.screenshot({ path: `${out}/b-results.png` });
// rematch, then one side leaves
await A.locator('#rAgain').click(); await B.locator('#rAgain').click();
await Promise.all([wait(A, `${G}.mode==='race'`), wait(B, `${G}.mode==='race'`)]);
console.log('rematched');
await B.close(); await A.waitForTimeout(11000);
console.log('one view again:', await panes(A)); await A.screenshot({ path: `${out}/a-alone.png` });
console.log('after B left:', JSON.stringify(await state(A)), '|', await A.evaluate(`document.querySelector('.place').textContent`));

// ---- private room: wrong code, right code, a third rider, then a rematch
const H = await open('H'), J = await open('J'), K = await open('K');
await versus(H, 3); await versus(J); await versus(K);
await H.locator('#oCreate').click(); await wait(H, `document.getElementById('lobbyCode').textContent.length===5`);
const code = await H.locator('#lobbyCode').innerText();
await H.screenshot({ path: `${out}/room-host.png` });
await J.locator('#oJoin').click(); await J.locator('#joinCode').pressSequentially(code === 'WASDW' ? 'QQQQQ' : 'wasdw');
console.log('typed with WASD:', await J.locator('#joinCode').inputValue());
await J.screenshot({ path: `${out}/room-join.png` });
await J.locator('#jGo').click(); await wait(J, `!document.getElementById('lobbyMsg').textContent.startsWith('Joining')`);
console.log('wrong code:', await J.locator('#lobbyMsg').innerText());
await J.locator('#lCancel').click(); await J.locator('#oJoin').click(); await J.locator('#joinCode').fill(code.toLowerCase()); await J.locator('#joinCode').press('Enter');
await Promise.all([wait(H, `${G}.mode==='race'`), wait(J, `${G}.mode==='race'`)]);
console.log('room race started');
for (const [n, p] of [['H', H], ['J', J]]) console.log(n, 'is racing on:', await p.locator('.sec').first().innerText());
await K.locator('#oJoin').click(); await K.locator('#joinCode').fill(code); await K.locator('#jGo').click(); await K.waitForTimeout(3000);
console.log('third rider:', await K.locator('#lobbyMsg').innerText());
await land(H); await wait(H, `${G}.mode==='results'`); await H.locator('#rAgain').click();
console.log('H button:', await H.locator('#rAgain').innerText(), '| H still', await H.evaluate(`${G}.mode`));
await J.waitForTimeout(800); await land(J); await wait(J, `${G}.mode==='results'`);
console.log('J button:', await J.locator('#rAgain').innerText());
await J.waitForTimeout(900); await J.locator('#rAgain').click();
await Promise.all([wait(H, `${G}.mode==='race'`), wait(J, `${G}.mode==='race'`)]);
await H.waitForTimeout(1500);
console.log('rematch H', JSON.stringify(await state(H)), 'J', JSON.stringify(await state(J)), 'rival finished?', await H.evaluate(`${G}.players[1].sim.finished`));
console.log(errors.join('\n') || 'no errors');
await b.close();
