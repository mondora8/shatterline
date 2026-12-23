import { HAZARDS, CHECKPOINTS, GAPS } from '../src/course.js';
console.log('hazards', HAZARDS.length, 'checkpoints', CHECKPOINTS.length, 'chasm metres', GAPS.reduce((a, g) => a + g.s1 - g.s0, 0));
