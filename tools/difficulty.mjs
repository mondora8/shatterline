// How hard is each track? Sends the same imperfect riders down every one and counts
// the shatters: node tools/difficulty.mjs <track> [seeds]
import { createRider, stepRider } from '../src/sim.js';
import { createBot, ROSTER } from '../src/bot.js';
import { setTrack } from '../src/course.js';

const id = process.argv[2], seeds = +process.argv[3] || 6;
setTrack(id);
for (const level of ['easy', 'hard']) {
  let deaths = 0, time = 0, caught = 0, n = 0;
  for (let k = 0; k < ROSTER.length; k++) for (let seed = 1; seed <= seeds; seed++) {
    const bot = createBot(k, seed, level), r = createRider();
    r.d = [-3, 3, -5.5, 5.5][k];
    while (!r.finished && r.time < 300) {
      const ev = []; stepRider(r, bot.drive(r), ev);
      for (const e of ev) if (e.type === 'shatter' && e.cause === 'avalanche') caught++;
    }
    deaths += r.deaths; time += r.finished ? r.time : 300; n++;
  }
  console.log(`${id.padEnd(11)} ${level.padEnd(5)} shatters ${(deaths / n).toFixed(1).padStart(5)}  caught ${(caught / n).toFixed(1)}  time ${(time / n).toFixed(0)}s`);
}
