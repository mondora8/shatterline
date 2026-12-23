// Original instrumentals, synthesised live: amapiano, afrobeats and the first neon synthwave loop.
export const TRACKS = {
  amapiano: { name: 'AMAPIANO', bpm: 112, swing: 0.22 },
  afrobeats: { name: 'AFROBEATS', bpm: 106, swing: 0.18 },
  neon: { name: 'NEON SYNTHWAVE', bpm: 126, swing: 0 },
};

const hz = n => 440 * Math.pow(2, (n - 69) / 12);

// amapiano: Am9, Fmaj9, Dm9, E7 - log drum roots underneath
const AMA_CHORDS = [[57, 60, 64, 67, 71], [53, 57, 60, 64, 67], [50, 53, 57, 60, 64], [52, 56, 59, 62, 67]];
const AMA_ROOT = [33, 29, 38, 28];
// log drum: [step, semitones above the root], two phrases that answer each other
const LOG = [
  [[2, 0], [3, 0], [6, 12], [10, 0], [11, 7], [14, 10]],
  [[0, 0], [3, 12], [5, 10], [8, 7], [10, 7], [13, 3], [14, 5], [15, 7]],
];
const AMA_HOOK = [76, 0, 0, 79, 0, 0, 81, 0, 0, 0, 79, 0, 76, 0, 0, 0, 74, 0, 0, 72, 0, 0, 74, 0, 76, 0, 0, 0, 0, 0, 0, 0];

// afrobeats: Fmaj7, Em7, Dm7, Cmaj7 an octave apart from the bass
const AFRO_CHORDS = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];
const AFRO_PICK = [0, -1, -1, 2, -1, 1, -1, -1, 3, -1, 2, -1, -1, 1, -1, -1]; // guitar, indexes into the chord
const AFRO_BASS = { 0: 0, 3: 0, 6: 7, 8: 12, 11: 7, 14: 10 };
const AFRO_HOOK = [72, 0, 76, 0, 0, 79, 0, 0, 77, 0, 76, 0, 72, 0, 0, 0, 74, 0, 0, 76, 0, 0, 72, 0, 69, 0, 0, 0, 0, 0, 0, 0];

// synthwave: Am - F - C - G
const NEON_CHORDS = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]];
const NEON_LEAD = [76, 0, 0, 74, 0, 72, 0, 0, 69, 0, 0, 0, 72, 0, 74, 0, 76, 0, 0, 79, 0, 76, 0, 0, 74, 0, 0, 0, 0, 0, 0, 0];

export function createMusic(ctx, noise, out) {
  const pad = ctx.createGain();
  pad.connect(out);
  // chords dip on each kick and swell back: the pump that makes it move
  const duck = (t, depth, back) => {
    pad.gain.setValueAtTime(1, t);
    pad.gain.linearRampToValueAtTime(1 - depth, t + 0.012);
    pad.gain.linearRampToValueAtTime(1, t + back);
  };
  // a voice with a fast attack; `from` starts the pitch elsewhere and drops it in quickly
  function tone(t, type, freq, dur, vol, { from, cutoff, attack = 0.006, dest = out } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from || freq, t);
    if (from) o.frequency.exponentialRampToValueAtTime(freq, t + 0.05);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (cutoff) {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
      o.connect(f); f.connect(g);
    } else o.connect(g);
    g.connect(dest);
    o.start(t); o.stop(t + dur + 0.03);
  }
  function hit(t, type, freq, dur, vol, q = 1) {
    const s = ctx.createBufferSource(); s.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t, Math.random() * 1.2); s.stop(t + dur + 0.03);
  }
  const kick = (t, vol) => tone(t, 'sine', 46, 0.2, vol, { from: 150 });
  // electric piano: a soft fundamental with a short bell on top
  const keys = (t, chord, dur, vol) => chord.forEach(n => { tone(t, 'sine', hz(n), dur, vol, { attack: 0.012, dest: pad }); tone(t, 'triangle', hz(n + 12), dur * 0.4, vol * 0.3, { dest: pad }); });
  // the amapiano log drum: a woody sine that falls onto its note
  const log = (t, n, vol) => {
    tone(t, 'sine', hz(n), 0.34, vol, { from: hz(n) * 2.4 });
    tone(t, 'triangle', hz(n + 12), 0.13, vol * 0.45, { from: hz(n + 12) * 1.8, cutoff: 900 });
  };

  // talking drum: the pitch bends after the strike
  const talk = (t, from, to, vol) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + 0.14);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + 0.22);
    hit(t, 'bandpass', from * 4, 0.025, vol * 0.5, 3);
  };
  // a hand never plays two hits at quite the same strength
  const human = () => 0.82 + Math.random() * 0.36;
  const late = 0.011; // claps and rims sit just behind the beat

  const parts = {
    amapiano(t, i, bar, s16, hot) {
      const c = bar % 4, full = bar % 8 >= 4 || hot > 0.35, turn = bar % 4 === 3;
      if (i % 4 === 0) { kick(t, 0.46); duck(t, 0.55, s16 * 3); }
      // shaker leaning on the off-beats, with an open one before each downbeat
      hit(t, 'highpass', 7200, i % 4 === 2 ? 0.11 : 0.04, [0.055, 0.03, 0.15, 0.1][i % 4] * human());
      if (i === 15) hit(t, 'highpass', 5200, 0.16, 0.08);
      if (i === 4 || i === 12) { hit(t + late, 'bandpass', 1500, 0.13, 0.32, 0.8); hit(t + late + 0.012, 'bandpass', 2400, 0.07, 0.14, 1); }
      if (i === 3 || i === 7 || i === 10 || (bar % 2 === 1 && i === 15)) tone(t + late, 'triangle', i === 10 ? 1250 : 1700, 0.045, 0.11 * human());
      if (i === 2 || i === 9 || i === 14) talk(t, i === 9 ? 180 : 250, i === 14 ? 340 : 140, i === 9 ? 0.16 : 0.11);
      for (const [at, up] of LOG[bar % 2]) if (at === i && !(turn && i >= 12)) log(t, AMA_ROOT[c] + up + 12, at % 4 === 0 ? 0.6 : 0.52);
      // the log drum rolls into the next phrase
      if (turn && i >= 12) log(t, AMA_ROOT[c] + [24, 19, 15, 12][i - 12] + 12, 0.42 + (i - 12) * 0.06);
      if (i === 0 || i === 3 || i === 6 || (full && (i === 11 || i === 14))) keys(t, AMA_CHORDS[c], i === 0 ? s16 * 2.6 : s16 * 1.8, i === 0 ? 0.05 : 0.038);
      const n = AMA_HOOK[(bar % 2) * 16 + i];
      if (full && n) tone(t, 'sine', hz(n), s16 * 2.6, 0.11, { from: hz(n) * 0.97, attack: 0.02 });
      if (hot > 0.6 && i % 2 === 1) hit(t, 'bandpass', 3200, 0.05, 0.12, 2);
    },
    afrobeats(t, i, bar, s16, hot) {
      const c = bar % 4, ch = AFRO_CHORDS[c], full = bar % 8 >= 4 || hot > 0.35, turn = bar % 4 === 3;
      if (i === 0 || i === 7 || i === 8 || i === 11 || (turn && i === 14)) { kick(t, i === 7 ? 0.36 : 0.7); duck(t, i === 7 ? 0.25 : 0.5, s16 * 2.5); }
      if (i === 3 || i === 6 || i === 12) { hit(t + late, 'bandpass', 2100, 0.07, 0.36, 2.5); tone(t + late, 'triangle', 820, 0.05, 0.13); } // rim
      if (i === 10 || i === 15) hit(t + late, 'bandpass', 2100, 0.04, 0.12, 2.5); // ghost rim
      if (i === 4 || i === 12) hit(t + late, 'bandpass', 1400, 0.11, 0.16, 0.9); // clap
      hit(t, 'highpass', 6500, i % 4 === 2 ? 0.09 : 0.035, (i % 4 === 2 ? 0.14 : i % 2 ? 0.07 : 0.085) * human());
      if (i === 2 || i === 7 || i === 9 || i === 15) tone(t, 'sine', i === 9 ? 196 : i === 2 ? 220 : 262, 0.14, 0.2 * human(), { from: i === 9 ? 270 : 360 }); // congas
      if (i === 5 || i === 13) talk(t, i === 5 ? 210 : 160, i === 5 ? 150 : 290, 0.14);
      if (turn && i >= 12) talk(t + s16 * 0.5, 320 - (i - 12) * 45, 260 - (i - 12) * 40, 0.13); // fill
      if (i in AFRO_BASS) tone(t, 'triangle', hz(ch[0] - 12 + AFRO_BASS[i]), s16 * (i === 8 ? 1.2 : 2), 0.44, { cutoff: 650, from: hz(ch[0] - 12 + AFRO_BASS[i]) * 0.94 });
      if (turn && i === 15) tone(t, 'triangle', hz(AFRO_CHORDS[(c + 1) % 4][0] - 13), s16, 0.35, { cutoff: 650 }); // walk into the next chord
      if (AFRO_PICK[i] >= 0) tone(t, 'sawtooth', hz(ch[AFRO_PICK[i]] + 12), s16 * 1.4, 0.075, { cutoff: 2300 });
      if (i === 2 || i === 7 || i === 9 || i === 14) tone(t, 'square', hz(ch[(i % 3) + 1] + 12), s16 * 0.7, 0.028, { cutoff: 1700 }); // muted second guitar
      if (i === 0 || i === 10) keys(t, ch, i ? s16 * 5 : s16 * 9, 0.03);
      const n = AFRO_HOOK[(bar % 2) * 16 + i];
      if (full && n) { tone(t, 'sine', hz(n), s16 * 2, 0.15); tone(t, 'sine', hz(n) * 3.93, 0.06, 0.045); } // marimba
      if (hot > 0.6 && i % 4 === 2) hit(t, 'bandpass', 1200, 0.1, 0.2);
    },
    neon(t, i, bar, s16, hot) {
      const ch = NEON_CHORDS[bar % 4], step = bar * 16 + i;
      if (i % 4 === 0) tone(t, 'sine', 42, 0.16, 0.8, { from: 140 });
      if (i % 8 === 4) hit(t, 'bandpass', 1800, 0.14, 0.35);
      if (i % 4 === 2 || (hot > 0.4 && i % 2 === 1)) hit(t, 'highpass', 8000, 0.04, 0.16);
      if (i % 2 === 0) tone(t, 'sawtooth', hz(ch[0] - 24 + (i % 4 === 2 ? 12 : 0)), s16 * 1.7, 0.2, { cutoff: 500 + hot * 900 });
      if (hot > 0.15 || bar % 8 >= 4) tone(t, 'square', hz(ch[[0, 1, 2, 1][i % 4]] + 12), s16 * 0.9, 0.035 + hot * 0.03, { cutoff: 2400 });
      if (i === 0) for (const n of ch) tone(t, 'sawtooth', hz(n), s16 * 15, 0.028, { cutoff: 1100 });
      if (bar % 8 >= 4 && NEON_LEAD[step % 32]) tone(t, 'triangle', hz(NEON_LEAD[step % 32]), s16 * 3, 0.12);
    },
  };

  // title and menus: just the chords and a light shaker
  function calm(t, i, bar, s16, track) {
    const ch = (track === 'amapiano' ? AMA_CHORDS : track === 'afrobeats' ? AFRO_CHORDS : NEON_CHORDS)[bar % 4];
    if (i === 0) keys(t, ch, s16 * 15, 0.04);
    if (track === 'amapiano') { hit(t, 'highpass', 7200, 0.04, [0.03, 0.015, 0.06, 0.03][i % 4]); if (i === 6 || i === 14) log(t, AMA_ROOT[bar % 4] + 12, 0.22); }
    else if (track === 'afrobeats') { if (i % 2 === 0) hit(t, 'highpass', 6500, 0.04, 0.045); if (AFRO_PICK[i] >= 0) tone(t, 'triangle', hz(ch[AFRO_PICK[i]] + 12), s16 * 2, 0.05); }
    else if (i % 4 === 0) tone(t, 'triangle', hz(ch[(i / 4) % 3] + 12), 0.9, 0.06);
  }

  return {
    // schedules sixteenth `step` at time `t`; returns the time of the next one
    step(t, step, track, { playing = true, intensity = 0 } = {}) {
      const { bpm, swing } = TRACKS[track], s16 = 60 / bpm / 4;
      const i = step % 16, bar = Math.floor(step / 16), at = t + (i % 2 ? swing * s16 : 0);
      if (playing) parts[track](at, i, bar, s16, intensity);
      else calm(at, i, bar, s16, track);
      return t + s16;
    },
  };
}
