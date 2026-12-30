// All sound is synthesised here: the effects, and the music from music.js. The
// recordings are the countdown, a woman's voice made by tools/voice.py, and the menu song.
import { createMusic } from './music.js';
import { createMenuSong } from './menusong.js';
import three from './voice/three.mp3';
import two from './voice/two.mp3';
import one from './voice/one.mp3';
import go from './voice/go.mp3';

export function createAudio() {
  let ctx = null, master, music, duck, sfx, noise, loops;
  let musicVol = 0.6, sfxVol = 0.8, step = 0, nextTime = 0, intensity = 0, playing = false, timer = null;
  let tracks, track = 'amapiano', place = { wind: 1, drone: null }, drone = null;
  const spoken = {};
  let talking = null;
  const menu = createMenuSong();

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); menu.unlock(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createDynamicsCompressor();
    master.connect(ctx.destination);
    music = ctx.createGain(); sfx = ctx.createGain(); duck = ctx.createGain();
    music.connect(duck); duck.connect(master);
    for (const [word, file] of Object.entries({ three, two, one, go })) ctx.decodeAudioData(file.slice().buffer, b => { spoken[word] = b; }, () => {});
    sfx.connect(master);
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
    tracks = createMusic(ctx, noise, music);
    // each mountain has its own voice under the wind: howling, lava or city hum
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
    const hum = ctx.createOscillator(); hum.type = 'sawtooth';
    const nf = ctx.createBiquadFilter(), hf = ctx.createBiquadFilter(), ng = ctx.createGain(), hg = ctx.createGain();
    const lfo = ctx.createOscillator(), lfoGain = ctx.createGain();
    hf.type = 'lowpass'; hf.frequency.value = 220; ng.gain.value = 0; hg.gain.value = 0; lfo.frequency.value = 0.13;
    src.connect(nf); nf.connect(ng); ng.connect(sfx); hum.connect(hf); hf.connect(hg); hg.connect(sfx);
    lfo.connect(lfoGain); lfoGain.connect(nf.frequency);
    src.start(); hum.start(); lfo.start();
    drone = { nf, ng, hum, hg, lfoGain };
    nextTime = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 30);
    ctx.resume();
    menu.unlock(ctx, master);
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

  // the starter calls the count, and the music makes room for each word
  function say(word, t) {
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = spoken[word]; g.gain.value = 1.5;
    talking?.stop(); talking = s; // a restart cuts off the last word
    s.connect(g); g.connect(sfx); s.start(t);
    duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(0.35, t, 0.03); duck.gain.setTargetAtTime(1, t + s.buffer.duration, 0.12);
  }

  function schedule() {
    if (!ctx) return;
    if (nextTime < ctx.currentTime - 0.2) nextTime = ctx.currentTime + 0.05;
    while (nextTime < ctx.currentTime + 0.12) nextTime = tracks.step(nextTime, step++, track, { playing, intensity });
  }

  const set = (p, v) => p.setTargetAtTime(v, ctx.currentTime, 0.06);
  return {
    init,
    setVolumes(m, s) {
      musicVol = m; sfxVol = s; menu.setVolume(m);
      if (ctx) { music.gain.value = m * 0.5; sfx.gain.value = s; }
    },
    setPlaying(v) { playing = v; },
    setMenu: menu.set, menuSong: menu.song,
    setPlace(p) { place = p; },
    setTrack(name) { if (name !== track) { track = name; step = 0; } },
    // continuous layers, driven once per frame
    ambience({ speed = 0, turn = 0, rail = false, danger = 0 }) {
      if (!ctx) return;
      intensity = danger;
      set(loops.wind.g.gain, Math.min(0.3, speed * speed * 0.00009 * place.wind));
      const d = place.drone, on = speed > 0 ? 1 : 0.6;
      set(drone.ng.gain, d?.type === 'howl' ? 0.09 * on : d?.type === 'lava' ? 0.3 * on : 0);
      set(drone.hg.gain, d?.type === 'hum' ? 0.07 * on : 0);
      if (d) {
        drone.nf.type = d.type === 'lava' ? 'lowpass' : 'bandpass';
        drone.nf.Q.value = d.type === 'howl' ? 7 : 1;
        set(drone.nf.frequency, d.freq); set(drone.lfoGain.gain, d.type === 'howl' ? d.freq * 0.35 : 20);
        if (d.type === 'hum') set(drone.hum.frequency, d.freq);
      }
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
        case 'pickup': voice(t, 'triangle', 784, 0.1, 0.2); voice(t + 0.07, 'triangle', 1175, 0.16, 0.2); break;
        case 'nitro': burst(t, 'bandpass', 400, 0.9, 0.5, sfx, 3200); voice(t, 'sawtooth', 110, 0.8, 0.16, sfx, 620, 2400); break;
        case 'freeze': [96, 91, 88, 84].forEach((n, i) => voice(t + i * 0.06, 'triangle', hz(n), 0.5, 0.14)); burst(t, 'highpass', 5000, 0.7, 0.16); break;
        case 'shieldOn': [76, 83, 88].forEach((n, i) => voice(t + i * 0.05, 'sine', hz(n), 0.4, 0.17)); break;
        case 'shieldOff': burst(t, 'highpass', 3200, 0.35, 0.5); voice(t, 'triangle', 1900, 0.3, 0.2, sfx, 420); break;
        case 'toss': burst(t, 'bandpass', 900, 0.2, 0.3, sfx, 2800); break;
        case 'slip': voice(t, 'sine', 900, 0.45, 0.3, sfx, 140); burst(t, 'highpass', 1800, 0.3, 0.25); break;
        case 'vent': burst(t, 'bandpass', 500, 0.6, 0.55, sfx, 4200); voice(t, 'sine', 130, 0.4, 0.3, sfx, 560); break;
        case 'thud': voice(t, 'sine', 70, 0.4, 0.55 * (a || 1), sfx, 28); burst(t, 'lowpass', 600, 0.35, 0.35 * (a || 1)); break;
        case 'blast': burst(t, 'lowpass', 2600, 0.5, 0.4, sfx, 200); voice(t, 'sine', 90, 0.35, 0.4, sfx, 40); break;
        case 'zap': voice(t, 'sawtooth', 1400, 0.22, 0.09, sfx, 240, 5000); break;
        case 'count': if (spoken[a]) say(a, t); else voice(t, 'square', 440, 0.18, 0.13, sfx, 0, 2000); break;
        case 'go': if (spoken.go) say('go', t); else voice(t, 'square', 880, 0.45, 0.16, sfx, 0, 3000); break;
        case 'ui': voice(t, 'triangle', 660, 0.07, 0.16); break;
        case 'ok': voice(t, 'triangle', 520, 0.09, 0.2); voice(t + 0.06, 'triangle', 1040, 0.12, 0.18); break;
        case 'beat': voice(t, 'sine', 70, 0.16, 0.7, sfx, 40); voice(t + 0.17, 'sine', 62, 0.14, 0.5, sfx, 38); break;
      }
    },
  };
}
