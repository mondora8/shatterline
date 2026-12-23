// All sound is synthesised here: an original synthwave loop plus effects.
export function createAudio() {
  let ctx = null, master, music, sfx, noise, loops;
  let musicVol = 0.6, sfxVol = 0.8, step = 0, nextTime = 0, intensity = 0, playing = false, timer = null;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createDynamicsCompressor();
    master.connect(ctx.destination);
    music = ctx.createGain(); sfx = ctx.createGain();
    music.connect(master); sfx.connect(master);
    music.gain.value = musicVol * 0.5; sfx.gain.value = sfxVol;
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, freq, q) => {
      const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(sfx); src.start(0, Math.random());
      return { f, g };
    };
    loops = { wind: loop('bandpass', 700, 0.6), carve: loop('highpass', 2600, 0.7), rumble: loop('lowpass', 110, 1.2), grind: loop('bandpass', 3100, 5) };
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 185;
    const g = ctx.createGain(); g.gain.value = 0;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 3;
    o.connect(f); f.connect(g); g.connect(sfx); o.start();
    loops.tone = { o, g };
    nextTime = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 30);
    ctx.resume();
  }

  const hz = n => 440 * Math.pow(2, (n - 69) / 12);
  function voice(t, type, freq, dur, vol, dest, slide, cutoff) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    if (cutoff) {
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff;
      o.connect(f); f.connect(g);
    } else o.connect(g);
    g.connect(dest || sfx);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function burst(t, type, freq, dur, vol, dest, slide) {
    const s = ctx.createBufferSource(); s.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t);
    if (slide) f.frequency.exponentialRampToValueAtTime(slide, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || sfx);
    s.start(t, Math.random() * 1.2); s.stop(t + dur + 0.05);
  }

  // Am - F - C - G, 126 bpm
  const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]];
  const LEAD = [76, 0, 0, 74, 0, 72, 0, 0, 69, 0, 0, 0, 72, 0, 74, 0, 76, 0, 0, 79, 0, 76, 0, 0, 74, 0, 0, 0, 0, 0, 0, 0];
  function schedule() {
    if (!ctx) return;
    const s16 = 60 / 126 / 4;
    if (nextTime < ctx.currentTime - 0.2) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + 0.12) {
      const t = nextTime, i = step % 16, bar = Math.floor(step / 16), ch = CHORDS[bar % 4];
      if (playing) {
        if (i % 4 === 0) voice(t, 'sine', 140, 0.16, 0.8, music, 42);
        if (i % 8 === 4) burst(t, 'bandpass', 1800, 0.14, 0.35, music);
        if (i % 4 === 2 || (intensity > 0.4 && i % 2 === 1)) burst(t, 'highpass', 8000, 0.04, 0.16, music);
        if (i % 2 === 0) voice(t, 'sawtooth', hz(ch[0] - 24 + (i % 4 === 2 ? 12 : 0)), s16 * 1.7, 0.2, music, 0, 500 + intensity * 900);
        if (intensity > 0.15 || bar % 8 >= 4) voice(t, 'square', hz(ch[[0, 1, 2, 1][i % 4]] + 12), s16 * 0.9, 0.035 + intensity * 0.03, music, 0, 2400);
      } else if (i % 4 === 0) voice(t, 'triangle', hz(ch[(i / 4) % 3] + 12), 0.9, 0.06, music);
      if (i === 0) for (const n of ch) voice(t, 'sawtooth', hz(n), s16 * 15, 0.028, music, 0, 1100);
      if (bar % 8 >= 4 && LEAD[(step % 32)]) voice(t, 'triangle', hz(LEAD[step % 32]), s16 * 3, 0.12, music);
      step++; nextTime += s16;
    }
  }

  const set = (p, v) => p.setTargetAtTime(v, ctx.currentTime, 0.06);
  return {
    init,
    setVolumes(m, s) {
      musicVol = m; sfxVol = s;
      if (ctx) { music.gain.value = m * 0.5; sfx.gain.value = s; }
    },
    setPlaying(v) { playing = v; },
    // continuous layers, driven once per frame
    ambience({ speed = 0, turn = 0, rail = false, danger = 0 }) {
      if (!ctx) return;
      intensity = danger;
      set(loops.wind.g.gain, Math.min(0.22, speed * speed * 0.00009));
      set(loops.wind.f.frequency, 350 + speed * 18);
      set(loops.carve.g.gain, Math.min(0.16, turn * 0.15));
      set(loops.rumble.g.gain, speed > 0 ? 0.12 + danger * danger * 1.3 : 0);
      set(loops.grind.g.gain, rail ? 0.34 : 0);
      set(loops.tone.g.gain, rail ? 0.055 : 0);
      if (rail) set(loops.tone.o.frequency, 120 + speed * 3);
    },
    play(name, a = 0) {
      if (!ctx) return;
      const t = ctx.currentTime;
      switch (name) {
        case 'jump': burst(t, 'bandpass', 600, 0.22, 0.3, sfx, 2400); voice(t, 'sine', 240, 0.14, 0.18, sfx, 520); break;
        case 'land': { const k = Math.min(1, a / 18); voice(t, 'sine', 120, 0.2, 0.35 + k * 0.5, sfx, 38); burst(t, 'lowpass', 900, 0.25 + k * 0.2, 0.25 + k * 0.45); break; }
        case 'slamStart': voice(t, 'sawtooth', 700, 0.3, 0.1, sfx, 90, 1800); break;
        case 'slam': voice(t, 'sine', 90, 0.5, 0.9, sfx, 28); burst(t, 'lowpass', 2000, 0.6, 0.6, sfx, 120); voice(t + 0.04, 'square', 440, 0.3, 0.08, sfx, 1760); break;
        case 'railOn': voice(t, 'triangle', 1244, 0.25, 0.22); voice(t, 'triangle', 1867, 0.35, 0.14); voice(t, 'sine', 110, 0.15, 0.4, sfx, 50); break;
        case 'boost': voice(t, 'sawtooth', 220, 0.35, 0.14, sfx, 880, 3000); voice(t + 0.07, 'square', 660, 0.2, 0.07, sfx, 1320); break;
        case 'checkpoint': [72, 79, 84].forEach((n, i) => voice(t + i * 0.07, 'triangle', hz(n), 0.3, 0.18)); break;
        case 'shatter':
          burst(t, 'highpass', 2500, 0.5, 0.6); voice(t, 'sine', 80, 0.45, 0.8, sfx, 30);
          for (let i = 0; i < 9; i++) voice(t + Math.random() * 0.25, 'triangle', 1500 + Math.random() * 3500, 0.12 + Math.random() * 0.2, 0.09);
          break;
        case 'finish': [72, 76, 79, 84, 88].forEach((n, i) => { voice(t + i * 0.11, 'square', hz(n), 0.45, 0.1, sfx, 0, 3000); voice(t + i * 0.11, 'triangle', hz(n - 12), 0.6, 0.2); }); break;
        case 'count': voice(t, 'square', 440, 0.18, 0.13, sfx, 0, 2000); break;
        case 'go': voice(t, 'square', 880, 0.45, 0.16, sfx, 0, 3000); break;
        case 'ui': voice(t, 'triangle', 660, 0.07, 0.16); break;
        case 'ok': voice(t, 'triangle', 520, 0.09, 0.2); voice(t + 0.06, 'triangle', 1040, 0.12, 0.18); break;
        case 'beat': voice(t, 'sine', 70, 0.16, 0.7, sfx, 40); voice(t + 0.17, 'sine', 62, 0.14, 0.5, sfx, 38); break;
      }
    },
  };
}
