// Races the AI riders headless: finish times, crashes and planning cost.
import { createRider, stepRider } from '../src/sim.js';
import { createBot, ROSTER } from '../src/bot.js';
import { setTrack } from '../src/course.js';
const seeds = +process.argv[2] || 5, level = process.argv[3] || 'hard';
console.log(setTrack(process.argv[4] || 'glacier').name, level);
for (let k = 0; k < ROSTER.length; k++) {
  const rows = []; let cpu = 0, sim = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const bot = createBot(k, seed, level), r = createRider(); r.d = [-3, 3, -5.5, 5.5][k];
    const causes = [];
    const t0 = performance.now();
    while (!r.finished && r.time < 240) { const ev = []; stepRider(r, bot.drive(r), ev); for (const e of ev) if (e.type === 'shatter') causes.push(Math.round(r.s)); }
    cpu += performance.now() - t0; sim += r.time;
    rows.push(r.finished ? `${r.time.toFixed(0)}s/${r.deaths}` : `DNF@${r.s.toFixed(0)}(${causes.slice(-3)})`);
  }
  console.log(ROSTER[k].name.padEnd(6), rows.join('  '), `| cpu ${(cpu / sim / 10).toFixed(1)}%`);
}
