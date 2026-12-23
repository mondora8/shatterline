// Original instrumentals, synthesised live: amapiano, afrobeats and the first neon synthwave loop.
export const TRACKS = {
  amapiano: { name: 'AMAPIANO', bpm: 112, swing: 0.14 },
  afrobeats: { name: 'AFROBEATS', bpm: 106, swing: 0.1 },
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
  // a voice with a fast attack; `from` starts the pitch elsewhere and drops it in quickly
  function tone(t, type, freq, dur, vol, { from, cutoff, attack = 0.006 } = {}) {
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
    g.connect(out);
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
  const keys = (t, chord, dur, vol) => chord.forEach(n => { tone(t, 'sine', hz(n), dur, vol, { attack: 0.012 }); tone(t, 'triangle', hz(n + 12), dur * 0.4, vol * 0.3); });
  // the amapiano log drum: a woody sine that falls onto its note
  const log = (t, n, vol) => {
    tone(t, 'sine', hz(n), 0.34, vol, { from: hz(n) * 2.4 });
    tone(t, 'triangle', hz(n + 12), 0.13, vol * 0.45, { from: hz(n + 12) * 1.8, cutoff: 900 });
  };

  const parts = {
    amapiano(t, i, bar, s16, hot) {
      const c = bar % 4, full = bar % 8 >= 4 || hot > 0.35;
      if (i % 4 === 0) kick(t, 0.42);
      hit(t, 'highpass', 7200, i % 4 === 2 ? 0.09 : 0.045, [0.07, 0.04, 0.14, 0.08][i % 4]); // shaker
      if (i === 4 || i === 12) hit(t, 'bandpass', 1500, 0.12, 0.3, 0.8);
      if (i === 7 || (bar % 2 === 1 && i === 15)) tone(t, 'triangle', 1700, 0.05, 0.14);
      for (const [at, up] of LOG[bar % 2]) if (at === i) log(t, AMA_ROOT[c] + up + 12, 0.55);
      if (i === 0 || i === 6 || (full && i === 11)) keys(t, AMA_CHORDS[c], i === 0 ? s16 * 5 : s16 * 2.5, 0.045);
      const n = AMA_HOOK[(bar % 2) * 16 + i];
      if (full && n) tone(t, 'sine', hz(n), s16 * 2.6, 0.11, { from: hz(n) * 0.97, attack: 0.02 });
      if (hot > 0.6 && i % 2 === 1) hit(t, 'bandpass', 3200, 0.05, 0.12, 2);
    },
    afrobeats(t, i, bar, s16, hot) {
      const c = bar % 4, ch = AFRO_CHORDS[c], full = bar % 8 >= 4 || hot > 0.35;
      if (i === 0 || i === 8 || i === 11 || (bar % 4 === 3 && i === 14)) kick(t, 0.7);
      if (i === 3 || i === 6 || i === 12) { hit(t, 'bandpass', 2100, 0.07, 0.34, 2.5); tone(t, 'triangle', 820, 0.05, 0.12); } // rim
      hit(t, 'highpass', 6500, i % 4 === 2 ? 0.08 : 0.04, i % 2 ? 0.055 : 0.11); // shaker
      if (i === 7 || i === 9 || i === 15) tone(t, 'sine', i === 9 ? 196 : 262, 0.14, 0.2, { from: i === 9 ? 270 : 360 }); // congas
      if (i in AFRO_BASS) tone(t, 'triangle', hz(ch[0] - 12 + AFRO_BASS[i]), s16 * 2.2, 0.42, { cutoff: 600 });
      if (AFRO_PICK[i] >= 0) tone(t, 'sawtooth', hz(ch[AFRO_PICK[i]] + 12), s16 * 1.4, 0.07, { cutoff: 2300 });
      if (i === 0) keys(t, ch, s16 * 14, 0.028);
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
