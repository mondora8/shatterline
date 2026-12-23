import { createRider, stepRider } from '../src/sim.js';
for (const [name,inp] of [['nothing',{}],['brake',{brake:true}],['right',{steer:1}]]) {
  const r=createRider(); const log=[];
  for(let i=0;i<120*60 && log.length<4;i++){const ev=[];stepRider(r,{steer:0,...inp},ev);for(const e of ev) if(e.type==='shatter') log.push(`${e.cause}@${r.s.toFixed(0)}`)}
  console.log(name,log.join(' '));
}
