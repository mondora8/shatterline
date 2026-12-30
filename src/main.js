import * as THREE from 'three';
import { LENGTH, TRACK, TRACK_LIST, SECTIONS, TIPS, HAZARDS, RAILS, centerX, baseY, groundY, halfWidth, setTrack, isLive } from './course.js';
import { THEMES, setFog } from './themes.js';
import { STEP, createRider, stepRider } from './sim.js';
import { createWorld, toWorld } from './world.js';
import { createAvalanche } from './slide.js';
import { createMirror, mirrorRect } from './mirror.js';
import { ready as surfaces } from './land.js';
import { createRiderModel } from './rider.js';
import { CAST, riderIndex } from './cast.js';
import { keepOnly } from './people.js';
import { createParticles, createSnow, createSpeedLines, createGlow } from './fx.js';
import { createAudio } from './audio.js';
import { TRACKS } from './music.js';
import { createInput } from './input.js';
import { createBot, LEVELS } from './bot.js';
import { createBananas } from './banana.js';
import { createBoosters, BOOSTERS } from './booster.js';
import { createMatch, cleanCode, CODE_LENGTH } from './net.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;

// ---------------------------------------------------------------- saved data
const KEY = 'shatterline.v1';
const save = { bests: {}, done: {}, map: 'glacier', unlockAll: false, seen: false, hinted: false, music: 0.6, track: 'mix', sfx: 0.8, shake: true, glow: true, split: 'side', level: 'hard', rider: 'kai', rider2: 'zola' };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* storage unavailable */ }
// the courses changed, so older times no longer compare (tracks already opened stay open)
if (save.course !== 4) { if (save.course !== 3) save.done = {}; save.bests = {}; save.course = 4; delete save.best; }
if (!TRACK_LIST.some(t => t.id === save.map)) save.map = 'glacier';
const castAt = id => CAST.findIndex(c => c.id === id);
if (castAt(save.rider) < 0) save.rider = 'kai';
if (castAt(save.rider2) < 0 || save.rider2 === save.rider) save.rider2 = CAST.find(c => c.id !== save.rider).id;
// finishing a track opens the next one; practice is open everywhere
const unlocked = i => i === 0 || save.unlockAll || !!save.done[TRACK_LIST[i - 1].id];
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* ignore */ } };

// ---------------------------------------------------------------- scene
const canvas = $('view');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (e) {
  $('nogl').hidden = false;
  throw e;
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b0d2c, 0.0082);
const hemi = new THREE.HemisphereLight(0x8fc4ff, 0x4a1f7a, 1.5);
scene.add(hemi);
const moon = new THREE.DirectionalLight(0xcfe0ff, 1.25);
const SUN = new THREE.Vector3(-0.12, 1, 0.06); // each mountain sets its own
moon.position.copy(SUN);
scene.add(moon, moon.target);
// real shadows for the riders, on machines with the headroom
const shadows = !matchMedia('(pointer: coarse)').matches;
if (shadows) {
  renderer.shadowMap.enabled = true;
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -24, right: 24, top: 30, bottom: -18, near: 1, far: 110 });
  moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.05;
}

setTrack(save.map);
let world = createWorld(scene, renderer, shadows);
const avalanche = createAvalanche(scene);
const powder = createParticles(scene, 1400, false);
const sparks = createParticles(scene, 500, true);
const snowMat = createSnow(scene, matchMedia('(pointer: coarse)').matches ? 700 : 1500);
const speedLines = createSpeedLines(scene);
const glow = createGlow(renderer), mirror = createMirror(renderer);
const audio = createAudio();
audio.setVolumes(save.music, save.sfx);
function dress() {
  const theme = THEMES[TRACK.id];
  setFog(scene.fog, theme, 0);
  renderer.setClearColor(scene.fog.color);
  renderer.toneMappingExposure = theme.land.exposure;
  const [sun, power, above, below, fill] = theme.light;
  hemi.color.setHex(above); hemi.groundColor.setHex(below); hemi.intensity = fill;
  moon.color.setHex(sun); moon.intensity = power; SUN.set(...theme.land.sun).normalize();
  mirror.forget();
  snowMat.setWeather(theme.weather);
  avalanche.setTheme(theme.chase);
  audio.setPlace(theme);
}
dress();
// swap the whole mountain: course, scenery, weather, chase and sound
function loadTrack(id) {
  if (TRACK.id === id) return;
  world.dispose();
  setTrack(id);
  world = createWorld(scene, renderer, shadows);
  bananas.rebuild(); boosters.rebuild();
  powder.clear(); sparks.clear();
  dress();
}
// 'mix' swaps between the two African styles from one race to the next
let mixTurn = 0;
const playTrack = () => audio.setTrack(TRACKS[save.track] ? save.track : ['amapiano', 'afrobeats'][mixTurn % 2]);
playTrack();

const makePlayer = i => ({
  i, model: createRiderModel(scene, shadows), cam: new THREE.PerspectiveCamera(66, 1, 0.3, 900),
  sim: createRider(), prev: {}, view: {}, camD: 0, camY: 2.7, fov: 66, shake: 0, kick: 0, hud: null, input: {}, toast: 0, beat: 0,
});
const players = [0, 1, 2, 3, 4].map(makePlayer);
// who rides: your pick, player two's pick, an online rival's pick, and bots drawn from everyone left
let field = [], theirs = -1;
function drawField() { field = CAST.filter(c => c.id !== save.rider).sort(() => Math.random() - 0.5); }
function castRiders() {
  const mine = CAST[castAt(save.rider)];
  players.forEach((p, i) => {
    if (i >= racers()) return;
    p.model.wear(i === 0 ? mine : versus ? CAST[castAt(save.rider2)] : kind === 'online' ? CAST[theirs] || CAST[(castAt(save.rider) + 1) % CAST.length] : field[i - 1]);
  });
}
const colorOf = p => '#' + p.model.who.tag.toString(16).padStart(6, '0');

// kind: 'solo' time trial, 'versus' split screen, 'bots' against four AI riders, 'online' against a matched player
let kind = 'solo', ending = false, standingsAge = 0;
let match = null, alone = false, host = false, quiet = 0, sent = 0;
// private room (null for quick match), which race of this pairing it is, and who has asked to go
let room = null, round = 0, meReady = false, theyReady = false;
const send = m => match?.send({ ...m, round });
const chasing = () => kind !== 'practice';
const humans = () => (versus ? 2 : 1);
// an online race is split too: your run in one half, your rival's in the other
const duel = () => kind === 'online' && !alone;
const panes = () => (versus || duel() ? 2 : 1);
const racers = () => (kind === 'bots' ? 5 : kind === 'online' ? (alone ? 1 : 2) : humans());
const riders = () => players.slice(0, racers());

const tags = new Map();
function makeTag(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 8; g.strokeStyle = 'rgba(4,5,22,.9)'; g.strokeText(text, 128, 32);
  g.fillStyle = '#fff'; g.fillText(text, 128, 32);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
  tag.scale.set(1.45, 0.36, 1); tag.visible = false;
  scene.add(tag);
  return tag;
}
function tagFor(text, who) {
  if (!tags.has(text)) tags.set(text, makeTag(text));
  const tag = tags.get(text); tag.material.color.setHex(who.tag);
  return tag;
}
const nameOf = p => (p.bot ? p.model.who.name : `${p.remote ? 'RIVAL' : 'YOU'} · ${p.model.who.name}`);
const ordinal = n => `${n}${['st', 'nd', 'rd'][n - 1] || 'th'}`;
// finished riders by time, then everyone else by distance
const standings = () => players.slice(0, racers()).sort((a, b) =>
  (a.sim.finished ? a.sim.finishTime : 1e6 - a.sim.s) - (b.sim.finished ? b.sim.finishTime : 1e6 - b.sim.s));

const COUNT = 1.2, CALLS = ['', 'one', 'two', 'three']; // seconds for each number of the countdown
let mode = 'title', versus = false, clock = 0, acc = 0, countdown = 0, endTimer = 0, winner = -1;
let replay = null, inspect = null, frozen = false, glowOff = false, slow = 0;

const snapshot = p => { p.prev.s = p.sim.s; p.prev.d = p.sim.d; p.prev.y = p.sim.y; p.prev.aS = p.sim.aS; };
function lerped(p, a) {
  const r = p.sim, q = p.prev;
  const jump = Math.abs(r.s - q.s) > 6 || r.dead; // respawn: no smoothing
  return Object.assign(p.view, {
    r, s: jump ? r.s : q.s + (r.s - q.s) * a, d: jump ? r.d : q.d + (r.d - q.d) * a,
    y: jump ? r.y : q.y + (r.y - q.y) * a, aS: Math.abs(r.aS - q.aS) > 6 ? r.aS : q.aS + (r.aS - q.aS) * a,
  });
}

function resetRace() {
  const seed = (Math.random() * 1e9) | 0;
  castRiders();
  for (const t of tags.values()) t.visible = false;
  players.forEach(p => {
    p.sim = createRider();
    p.sim.noChase = !chasing();
    p.sim.d = versus ? (p.i ? 2.2 : -2.2) : kind === 'bots' ? [0, -3, 3, -5.5, 5.5][p.i] : kind === 'online' ? (!p.i === host ? -2.2 : 2.2) : 0;
    p.remote = kind === 'online' && p.i === 1;
    p.net = null; p.netAge = 0;
    p.bot = kind === 'bots' && p.i > 0 ? createBot(p.i - 1, seed, save.level) : null;
    if (p.bot) p.bot.name = p.model.who.name;
    p.model.setVisible(p.i < racers()); p.model.setFar(false);
    snapshot(p); lerped(p, 1); p.look = null; p.model.reset();
    p.camD = p.sim.d; p.camY = 2.7; p.fov = 66; p.shake = 0; p.kick = 0; p.toast = 0; p.still = 0; p.lastSection = -1;
  });
  powder.clear(); sparks.clear();
  acc = 0; winner = -1; endTimer = 0; ending = false;
  const extras = kind !== 'solo' && kind !== 'practice'; // best times are earned without help
  bananas.reset(players, extras); boosters.reset(players, extras);
}

// ---------------------------------------------------------------- HUD
const hudClass = () => (panes() > 1 ? `versus ${splitMode()}` : '');
function buildHud() {
  const hud = $('hud');
  hud.innerHTML = '';
  hud.className = hudClass();
  players.forEach(p => { p.hud = null; });
  players.slice(0, panes()).forEach(p => {
    const others = kind === 'bots' || kind === 'online' ? players.slice(0, racers()).filter(q => q !== p) : [];
    const el = document.createElement('div');
    el.className = `pane p${p.i + 1}`;
    el.innerHTML = `<div class="danger"></div><div class="flash"></div>
      <div class="top"><div class="left"><b class="who">${versus ? `P${p.i + 1} · ${p.model.who.name}` : kind === 'bots' ? 'VS 4 BOTS · ' + LEVELS[save.level].label : kind === 'online' ? nameOf(p) : kind === 'practice' ? 'PRACTICE' : 'TIME TRIAL'}</b><span class="sec"></span><div class="time"></div><div class="place"></div></div><div class="right"><span class="spd"></span><span class="deaths"></span><span class="ban"></span><span class="pack"></span></div></div>
      <div class="mirror"><span></span></div>
      <div class="msg"></div><div class="hint"></div>
      <div class="bottom"><span class="gap"></span><div class="bar"><i class="ava"></i>${others.map(q => `<i class="rival" style="background:${colorOf(q)}"></i>`).join('')}<i class="dot"></i></div><span class="togo"></span></div>`;
    hud.appendChild(el);
    p.hud = Object.fromEntries(['danger', 'flash', 'sec', 'time', 'spd', 'deaths', 'msg', 'hint', 'gap', 'ava', 'dot', 'togo', 'ban', 'pack', 'mirror'].map(k => [k, el.querySelector('.' + k)]));
    p.hud.el = el;
    p.hud.place = el.querySelector('.place');
    p.hud.rivals = [...el.querySelectorAll('.rival')].map((dot, i) => ({ dot, who: others[i] }));
  });
  placeMirrors();
}

function toast(p, text, seconds = 1.4, cls = '') {
  if (!p.hud) return;
  p.hud.msg.innerHTML = text;
  p.hud.msg.className = 'msg show ' + cls;
  p.toast = seconds;
}

const BASE = { wall: 'canyon wall', fall: 'the chasm', face: 'chasm edge', avalanche: 'buried alive', divider: 'the barrier' };
const CAUSES = {
  glacier: { spike: 'ice crystal', rock: 'falling ice', log: 'fallen pillar', arch: 'low beam', block: 'sliding ice', pool: 'snow pit' },
  forest: { spike: 'pine tree', rock: 'hidden rock', log: 'fallen tree', arch: 'frozen branch', roller: 'rolling log', pool: 'tree stump', wall: 'the tree line', divider: 'the fence' },
  inferno: { spike: 'obsidian', rock: 'volcanic rock', log: 'basalt beam', arch: 'rock arch', pool: 'lava', burst: 'eruption', wall: 'the rock face' },
  city: { spike: 'steel pylon', rock: 'stalled traffic', log: 'barrier', arch: 'sign gantry', block: 'moving barrier', roller: 'rolling pipe', laser: 'laser gate', wall: 'off the street', fall: 'the long drop' },
  apocalypse: { spike: 'ice spire', rock: 'boulder', log: 'ice beam', block: 'moving ice', pool: 'snow slide', wall: 'the cliff', fall: 'the abyss' },
};
const causeText = c => (Object.hasOwn(CAUSES[TRACK.id], c) ? CAUSES[TRACK.id][c] : Object.hasOwn(BASE, c) ? BASE[c] : '');

function hintFor(p) {
  const s = p.sim.s, dev = input.device;
  const key = versus ? null : dev;
  const k = (keys, pad, touch) => key === 'pad' ? pad : key === 'touch' ? touch : keys;
  const two = (a, b) => (p.i ? b : a);
  if (TRACK.id === 'glacier' && !(save.hinted && save.done.glacier)) {
    if (s < 66) return `Steer with <b>${versus ? two('A / D', '← / →') : k('A / D', 'the left stick', 'the joystick')}</b>`;
    if (s > 100 && s < 160) return `<b>${versus ? two('SPACE', '↑') : k('SPACE', 'A', 'JUMP')}</b> to jump. Hold it to fly higher`;
    if (s > 172 && s < 228) return `<b>${versus ? two('S', '↓') : k('S', 'LT', 'BRAKE')}</b> brakes for tight lines, but the avalanche never does`;
    if (s > 978 && s < 1003) return `Over the cliff, press <b>${versus ? two('LEFT SHIFT', 'RIGHT SHIFT') : k('SHIFT', 'X', 'SLAM')}</b> to air-slam`;
  }
  if (save.done[TRACK.id] && kind !== 'practice') return '';
  return TIPS.find(([a, b]) => s > a && s < b)?.[2] || '';
}

function updateHud(p, dt) {
  const h = p.hud, r = p.sim;
  if (!h) return;
  h.time.textContent = fmt(r.finished ? r.finishTime : r.time);
  h.spd.textContent = `${Math.round(r.dead ? 0 : r.vs * 3.6)} km/h`;
  h.deaths.textContent = `✕ ${r.deaths}`;
  let sec = 0;
  while (sec + 1 < SECTIONS.length && r.s >= SECTIONS[sec + 1][0]) sec++;
  h.sec.textContent = SECTIONS[sec][1];
  const gap = Math.max(0, r.s - r.aS);
  h.gap.textContent = r.aS < -300 && chasing() ? '' : chasing() ? `${TRACK.chase.label} ${Math.round(gap)} m` : 'NO CHASE';
  if (r.freeze > 0) h.gap.textContent = `FROZEN ${Math.ceil(r.freeze)}`;
  h.gap.classList.toggle('hot', chasing() && gap < 22); h.mirror.classList.toggle('iced', r.freeze > 0);
  h.mirror.hidden = !chasing();
  h.mirror.firstChild.textContent = h.gap.textContent; h.mirror.classList.toggle('hot', chasing() && gap < 22);
  h.dot.style.left = `${clamp(r.s / LENGTH, 0, 1) * 100}%`;
  h.ava.style.width = `${clamp(r.aS / LENGTH, 0, 1) * 100}%`;
  h.togo.textContent = `${Math.max(0, Math.round(LENGTH - r.s))} m`;
  const danger = r.finished || !chasing() ? 0 : r.dead ? (r.cause === 'avalanche' ? 1 : 0) : clamp((30 - gap) / 24, 0, 1);
  p.danger = danger;
  h.danger.style.opacity = Math.min(1, danger * 1.25) * (0.8 + Math.sin(clock * 9) * 0.2);
  h.ban.textContent = kind === 'solo' || kind === 'practice' || p.remote ? '' : `🍌 ${bananas.ammo(p)}`;
  updatePack(p, h);
  if (kind === 'bots' || kind === 'online') {
    const place = standings().indexOf(p) + 1;
    h.place.textContent = `${ordinal(place)} / ${racers()}`;
    h.rivals.forEach(({ dot, who }) => { dot.style.left = `${clamp(who.sim.s / LENGTH, 0, 1) * 100}%`; dot.hidden = who.i >= racers(); });
  }
  p.toast -= dt;
  if (p.toast <= 0) h.msg.className = 'msg';
  const hint = mode === 'race' && !r.dead && !p.remote ? hintFor(p) : '';
  if (h.hint.dataset.t !== hint) { h.hint.dataset.t = hint; h.hint.innerHTML = hint; h.hint.classList.toggle('show', !!hint); }
  if (danger > 0.35 && !r.dead && mode === 'race' && !p.remote) {
    p.beat -= dt;
    if (p.beat <= 0) { audio.play('beat'); p.beat = 1.0 - danger * 0.55; }
  }
}

// what is carried or worn, and how long is left of what is running
function updatePack(p, h) {
  const r = p.sim, item = boosters.on && !p.remote ? boosters.item(p) : null, say = [];
  if (r.shield) say.push(BOOSTERS.shield.icon);
  if (r.nitro > 0) say.push(`NITRO ${Math.ceil(r.nitro)}`);
  if (item) say.push(`${BOOSTERS[item].icon} ${BOOSTERS[item].name}`);
  const text = say.join(' · ');
  if (h.pack.textContent !== text) h.pack.textContent = text;
  if (p.remote) return;
  const b = $('touch').querySelector(`[data-t="${p.i}:use"]`), want = item || '';
  if (b.dataset.item !== want) { b.dataset.item = want; b.innerHTML = item ? `<span><i>${BOOSTERS[item].icon}</i>${BOOSTERS[item].name}</span>` : 'BOOST'; }
}

// ---------------------------------------------------------------- events
const col = h => new THREE.Color(h);
const SNOW = col(0xdcebff), CYAN = col(0x7ff4ff), LIME = col(0xc8ff55), GOLD = col(0xffc45a), FLAME = col(0xff6a1e);

function spray(p, x, y, z, n, spread, up, size = 0.22, color = SNOW, sys = powder) {
  for (let i = 0; i < n; i++) {
    sys.emit(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.8,
      (Math.random() - 0.5) * spread, Math.random() * up, -p.sim.vs * (0.45 + Math.random() * 0.3),
      size * (0.6 + Math.random()), 0.35 + Math.random() * 0.45, color, 0.85);
  }
}

const nearPlayer = p => Math.abs(p.sim.s - players[0].sim.s) < 55;

// rivals are seen but not heard: no sound, shake or screen messages of their own
function handleBot(p, e) {
  const r = p.sim;
  p.model.event(e, r);
  if (e.type === 'respawn') snapshot(p);
  else if ((e.type === 'jump' || (e.type === 'land' && e.impact > 2)) && nearPlayer(p)) spray(p, centerX(r.s) + r.d, r.y, -r.s, 8, 6, 3);
  else if (e.type === 'finish' && standings()[0] === p && !players[0].sim.finished) {
    audio.play('checkpoint');
    toast(players[0], `${p.bot.name} WINS<small>finish to take your place</small>`, 2.6, 'gold');
  }
}

// what the other player's copy of this rider needs in order to animate the same way
const SHOWN = ['vent', 'jump', 'land', 'shatter', 'respawn', 'slamStart', 'railOn', 'railOff'];
const netState = r => ({
  s: r.s, d: r.d, y: r.y, aS: r.aS, vs: r.vs, vd: r.vd, vy: r.vy, time: r.time, deaths: r.deaths, slip: r.slip, rail: r.rail,
  grounded: r.grounded, slamming: r.slamming, braking: r.braking, dead: r.dead, finished: r.finished, finishTime: r.finishTime,
  nitro: r.nitro, freeze: r.freeze, shield: r.shield,
});

function handle(p, e) {
  if (p.bot) return handleBot(p, e);
  if (kind === 'online' && SHOWN.includes(e.type)) send({ t: 'ev', e, state: netState(p.sim) });
  const r = p.sim, m = p.model;
  m.event(e, r);
  const x = centerX(r.s) + r.d, z = -r.s;
  switch (e.type) {
    case 'jump': audio.play('jump'); spray(p, x, r.y, z, 16, 5, 3); break;
    case 'slamStart': audio.play('slamStart'); break;
    case 'land':
      if (e.big) {
        audio.play('slam'); p.shake = Math.max(p.shake, 0.55); p.kick = 1;
        spray(p, x, r.y + 0.1, z, 60, 19, 6, 0.3);
        spray(p, x, r.y + 0.2, z, 24, 14, 5, 0.3, LIME, sparks);
        toast(p, 'SLAM BOOST', 1, 'lime');
      } else if (e.impact > 2 && e.air > 0.15) {
        audio.play('land', e.impact); p.shake = Math.max(p.shake, Math.min(0.35, e.impact * 0.018));
        spray(p, x, r.y + 0.05, z, 14 + e.impact * 2, 9, 4, 0.3);
      }
      break;
    case 'railOn': audio.play('railOn'); p.shake = 0.15; toast(p, 'GRIND', 0.8, 'cy'); break;
    case 'vent': audio.play('vent'); p.shake = 0.3; toast(p, 'LAUNCH', 0.8, 'cy'); spray(p, x, r.y, z, 30, 8, 12, 0.35); break;
    case 'boost': audio.play('boost'); p.kick = 1; toast(p, 'BOOST', 0.7, 'lime'); break;
    case 'shield': audio.play('shieldOff'); p.shake = 0.5; toast(p, 'SHIELD BROKEN<small>that was your one</small>', 1.2, 'cy'); break;
    case 'checkpoint': audio.play('checkpoint'); toast(p, 'CHECKPOINT', 1.1, 'green'); break;
    case 'shatter':
      audio.play('shatter'); p.shake = 0.8;
      toast(p, `SHATTERED<small>${causeText(e.cause)}</small>`, 1.0, 'red');
      p.hud?.flash.animate([{ opacity: 0.75 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
      break;
    case 'respawn': snapshot(p); p.camD = r.d; p.camY = 2.7; break;
    case 'finish':
      audio.play('finish');
      if (kind === 'online') send({ t: 'state', state: netState(r) });
      if (kind === 'bots' || kind === 'online') {
        const place = standings().indexOf(p) + 1;
        ending = true; endTimer = 2.0;
        toast(p, place === 1 ? 'YOU WIN' : `${ordinal(place)} PLACE`, 3, 'gold');
      } else if (winner < 0) { winner = p.i; endTimer = 2.0; toast(p, versus ? 'YOU WIN' : 'FINISH', 3, 'gold'); }
      else toast(p, 'FINISH', 3, 'gold');
      break;
  }
}

function emitContinuous(p, dt) {
  const r = p.sim;
  if (r.dead || (p.bot && !nearPlayer(p))) return;
  const x = centerX(r.s) + r.d, z = -r.s;
  // snow boiling past from behind as the slide closes in
  const near = clamp((40 - (r.s - r.aS)) / 30, 0, 1);
  if (near > 0 && !r.finished && !p.bot) for (let i = 0; i < near * 5; i++) {
    const side = Math.random() < 0.5 ? -1 : 1;
    powder.emit(x + side * (1.6 + Math.random() * 6), r.y + Math.random() * 3.2, z + 1 + Math.random() * 7,
      -side * Math.random() * 2, Math.random() * 3, -r.vs * (1.25 + Math.random() * 0.35),
      0.08 + Math.random() * 0.2 * near, 0.4 + Math.random() * 0.3, SNOW, 0.3 + near * 0.45, 7);
  }
  p.emit = (p.emit || 0) + dt;
  while (p.emit > 1 / 60) {
    p.emit -= 1 / 60;
    if (r.grounded) {
      const carve = Math.abs(r.vd) / 12.5;
      const n = r.braking ? 7 : Math.round(carve * 4 + (Math.random() < 0.6 ? 1 : 0));
      const side = -Math.sign(r.vd) * 0.35;
      for (let i = 0; i < n; i++) {
        powder.emit(x + side + (Math.random() - 0.5) * 0.35, r.y + 0.05, z + 0.3 + Math.random() * 0.5,
          -r.vd * 0.25 + (Math.random() - 0.5) * 3, 0.8 + Math.random() * (1.5 + carve * 4), -r.vs * (0.6 + Math.random() * 0.25),
          0.12 + Math.random() * (0.16 + carve * 0.25), 0.3 + Math.random() * 0.45, SNOW, 0.7);
      }
    }
    if (r.rail >= 0) for (let i = 0; i < 4; i++) {
      sparks.emit(x, r.y, z, (Math.random() - 0.5) * 8, Math.random() * 4, -r.vs * (0.5 + Math.random() * 0.4), 0.11, 0.3, Math.random() < 0.5 ? CYAN : GOLD, 1, 16);
    }
    if (r.nitro > 0) for (let i = 0; i < 4; i++) sparks.emit(x + (Math.random() - 0.5) * 0.5, r.y + 0.12 + Math.random() * 0.25, z + 0.8, (Math.random() - 0.5) * 2, Math.random() * 1.6, -r.vs * 0.45, 0.14 + Math.random() * 0.12, 0.35, Math.random() < 0.6 ? FLAME : GOLD, 0.95, 0);
    if (r.boost > 6) sparks.emit(x + (Math.random() - 0.5), r.y + 0.3 + Math.random(), z + 0.6, 0, 0, -r.vs * 0.55, 0.14, 0.3, LIME, 0.8, 0);
  }
}

// obstacles announce themselves: rock and tree falls, eruptions and laser gates
const heardLive = new Map();
function hazardSounds(p) {
  const r = p.sim;
  if (r.dead || r.finished) return;
  for (const h of HAZARDS) {
    if (h.s < r.s + 4 || h.s > r.s + 55) continue;
    if (h.fall) {
      if (h.s - r.s < 28 && h.s - p.prev.s >= 28) { audio.play('thud'); p.shake = Math.max(p.shake, 0.18); }
    } else if (h.duty) {
      const on = isLive(h, r.time);
      if (on && heardLive.get(h) === false && h.s - r.s < 40) audio.play(h.type === 'laser' ? 'zap' : 'blast');
      heardLive.set(h, on);
    }
  }
}

// ---------------------------------------------------------------- bananas
const throwKey = p => (versus ? (p.i ? '.' : 'E') : input.device === 'touch' ? 'BANANA' : input.device === 'pad' ? 'Y' : 'E');
const bananas = createBananas(scene, {
  onEvent(type, p, info) {
    const human = !p.bot;
    if (type === 'pickup' && human) { audio.play('pickup'); toast(p, `BANANA<small>press ${throwKey(p)} to throw</small>`, 1.1, 'gold'); }
    else if (type === 'toss') {
      if (human) audio.play('toss');
      if (info.target.remote) send({ t: 'banana', whack: info.whack });
      else if (!info.target.bot) toast(info.target, 'INCOMING<small>jump to dodge</small>', 0.8, 'red');
    } else if (type === 'peel') { if (human) audio.play('toss'); if (kind === 'online') send({ t: 'peel', ...info }); }
    else if (type === 'gone') { if (kind === 'online') send({ t: 'gone', id: info.id }); }
    else if (type === 'slip') {
      if (human) { audio.play('slip'); p.shake = 0.45; toast(p, 'SLIPPED', 1, 'gold'); }
      else if (nearPlayer(p)) { audio.play('slip'); toast(players[0], `${p.bot.name} SLIPPED`, 0.9, 'lime'); }
    } else if (type === 'dodge' && human) toast(p, 'DODGED', 0.8, 'green');
  },
});

// ---------------------------------------------------------------- boosters
const useKey = p => (versus ? (p.i ? ',' : 'Q') : input.device === 'touch' ? 'BOOST' : input.device === 'pad' ? 'D-PAD UP' : 'Q');
const boosters = createBoosters(scene, {
  onEvent(type, p, item) {
    if (type === 'pickup') {
      if (p.bot) return;
      audio.play(item === 'shield' ? 'shieldOn' : 'pickup');
      toast(p, item === 'shield' ? 'ICE SHIELD<small>survives one crash</small>' : `${BOOSTERS[item].name}<small>press ${useKey(p)} to use</small>`, 1.2, item === 'nitro' ? 'gold' : 'cy');
    } else if (!p.bot) {
      audio.play(item);
      if (item === 'nitro') p.kick = 1;
      toast(p, item === 'nitro' ? 'NITRO' : `${TRACK.chase.label} FROZEN`, 1, item === 'nitro' ? 'gold' : 'cy');
    }
  },
});

// ---------------------------------------------------------------- online rival
// The other player's machine decides what happens to their rider; here it is only drawn.
// Everything received comes from a stranger, so only expected numbers and flags are copied.
function applyState(p, n) {
  if (!n) return;
  const to = {};
  for (const k of ['s', 'd', 'y', 'aS', 'vs', 'vd', 'vy', 'time', 'deaths', 'slip', 'rail', 'finishTime', 'nitro', 'freeze']) if (Number.isFinite(n[k])) to[k] = n[k];
  for (const k of ['grounded', 'slamming', 'braking', 'dead', 'finished', 'shield']) to[k] = n[k] === true;
  to.rail = Number.isInteger(to.rail) && to.rail >= 0 && to.rail < RAILS.length ? to.rail : -1;
  const r = p.sim, was = r.slip, done = r.finished;
  if (r.shield && !to.shield && !to.dead) { p.model.event({ type: 'shield' }, r); if (nearPlayer(p)) toast(players[0], 'RIVAL LOST THEIR SHIELD', 0.9, 'lime'); }
  p.net = { ...p.net, ...to }; p.netAge = 0;
  for (const k of ['vs', 'vd', 'vy', 'time', 'deaths', 'slip', 'rail', 'grounded', 'slamming', 'braking', 'dead', 'finished', 'finishTime', 'nitro', 'freeze', 'shield']) if (k in p.net) r[k] = p.net[k];
  if (r.slip > 0 && !(was > 0) && nearPlayer(p)) toast(players[0], 'RIVAL SLIPPED', 0.9, 'lime');
  if (r.finished && !done) toast(p, 'FINISH', 3, 'gold');
  if (r.finished && !done && !players[0].sim.finished) { audio.play('checkpoint'); toast(players[0], 'RIVAL FINISHED<small>ride it home</small>', 2.4, 'gold'); }
}

// carry the last known state forward a little, and ease towards it
function remoteStep(p) {
  const r = p.sim, n = p.net;
  snapshot(p);
  if (!n) return;
  const moving = !r.dead && !r.finished;
  p.netAge += STEP;
  const age = moving ? Math.min(p.netAge, 0.3) : 0;
  // their avalanche; a rival on an older version of the game does not report one
  if (n.aS === undefined) r.aS = -400;
  else {
    const aS = n.aS + (moving && !(n.freeze > 0) ? TRACK.chase.base * age : 0);
    r.aS = Math.abs(aS - r.aS) > 8 ? aS : r.aS + (aS - r.aS) * 0.07;
  }
  if (moving) { r.time += STEP; r.slip -= STEP; r.s += r.vs * STEP; }
  const s = n.s + n.vs * age, d = n.d + n.vd * age, y = n.y + n.vy * Math.min(age, 0.1);
  if (Math.abs(s - r.s) > 8) { r.s = s; r.d = d; r.y = y; snapshot(p); }
  else { r.s += (s - r.s) * 0.07; r.d += (d - r.d) * 0.15; r.y += (y - r.y) * 0.3; }
}

// a rival on an older version of the game does not say who they ride as: they get the default
const myRider = () => castAt(save.rider);
function meetRival(v) {
  const i = riderIndex(v);
  if (i < 0 || i === theirs) return;
  theirs = i;
  if (kind !== 'online' || alone) return;
  if (mode === 'lobby') { if (!meReady || match) $('lobbyMsg').textContent = `Racing ${CAST[i].full}. Get ready…`; }
  castRiders();
  if (players[1].hud) { players[1].hud.el.querySelector('.who').textContent = nameOf(players[1]); players.slice(0, 2).forEach(p => p.hud?.rivals.forEach(({ dot, who }) => { dot.style.background = colorOf(who); })); }
}

let lastBanana = 0, peelCount = 0;
function onNet(m) {
  const p = players[1], me = players[0];
  quiet = 0;
  if ('rider' in m) meetRival(m.rider);
  if (m.t === 'ready') { theyReady = true; maybeStart(); return; }
  if (m.t === 'again') {
    theyReady = true;
    if (!meReady) toast(me, 'REMATCH?<small>your friend wants another go</small>', 2.4, 'cy');
    if (!meReady && mode === 'results') $('rAgain').textContent = 'ACCEPT REMATCH';
    maybeStart();
    return;
  }
  if (m.t === 'start') {
    if (!host && meReady && (mode === 'lobby' || mode === 'results') && Number.isInteger(m.round) && TRACK_LIST.some(t => t.id === m.track)) {
      round = m.round; loadTrack(m.track); beginOnline(); // the host picks the mountain
    }
    return;
  }
  // anything left over from the race before is ignored
  if (kind !== 'online' || mode === 'lobby' || !p.remote || m.round !== round) return;
  if (m.t === 'state') applyState(p, m.state);
  else if (m.t === 'ev') {
    applyState(p, m.state);
    const e = m.e;
    if (!e || !SHOWN.includes(e.type)) return;
    if (p.net) { p.sim.s = p.net.s; p.sim.d = p.net.d; p.sim.y = p.net.y; }
    if (e.type === 'respawn') { snapshot(p); p.camD = p.sim.d; p.camY = 2.7; }
    else if (e.type === 'shatter') {
      p.shake = 0.8; toast(p, `SHATTERED<small>${causeText(String(e.cause))}</small>`, 1.0, 'red');
      p.hud?.flash.animate([{ opacity: 0.75 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
    } else if (e.type === 'railOn') toast(p, 'GRIND', 0.8, 'cy');
    else if (e.type === 'vent') toast(p, 'LAUNCH', 0.8, 'cy');
    else if (e.type === 'land' && e.big === true) { p.kick = 1; toast(p, 'SLAM BOOST', 1, 'lime'); }
    p.model.event({ type: e.type, cause: String(e.cause || ''), impact: +e.impact || 0, air: +e.air || 0, big: e.big === true }, p.sim);
  } else if (m.t === 'banana' && performance.now() - lastBanana > 600) {
    lastBanana = performance.now();
    bananas.shoot(p, me, m.whack === true && Math.abs(p.sim.s - me.sim.s) < 8);
    toast(me, 'INCOMING<small>jump to dodge</small>', 0.8, 'red');
  } else if (m.t === 'peel' && Number.isFinite(m.s) && Number.isFinite(m.d) && peelCount < 40) {
    if (bananas.addPeel(p, m.s, m.d, String(m.id).slice(0, 20))) peelCount++;
  } else if (m.t === 'gone') bananas.removePeel(String(m.id));
}

// the host starts a race once both riders are ready for it
function maybeStart() {
  if (!host || !match || !meReady || !theyReady || (mode !== 'lobby' && mode !== 'results')) return;
  const mine = match, next = round + 1;
  meReady = theyReady = false;
  match.send({ t: 'start', round: next, track: TRACK.id, rider: myRider() });
  setTimeout(() => { if (match === mine && (mode === 'lobby' || mode === 'results')) { round = next; beginOnline(); } }, 90);
}
// nobody is sent down the hill while their game is in the background
function readyUp() {
  if (!match || meReady || mode !== 'lobby' || document.hidden || !match.linked) return;
  meReady = true;
  if (host) maybeStart(); else match.send({ t: 'ready', rider: myRider() });
}

function rivalLeft() {
  match?.close(); match = null;
  if (mode === 'lobby') {
    if (!room) return openLobby(null);
    $('lobbyMsg').textContent = 'Your friend disconnected.'; $('lobbyCode').textContent = ''; $('lRetry').hidden = false;
    return;
  }
  if (kind !== 'online' || alone) return;
  alone = true;
  players[1].model.setVisible(false); for (const t of tags.values()) t.visible = false;
  // your run takes the whole screen again
  players[0].model.setFar(false);
  players[1].hud?.el.remove(); players[1].hud = null; $('hud').className = hudClass(); $('touch').classList.remove('duel');
  toast(players[0], 'RIVAL LEFT<small>finish the run</small>', 2.4, 'cy');
  $('rAgain').textContent = room ? 'NEW ROOM' : 'NEW MATCH';
  if (mode === 'results') renderOnlineResults();
}

function openOnlineMenu() {
  match?.close(); match = null;
  loadTrack(save.map);
  kind = 'online'; versus = false; mode = 'lobby'; alone = false;
  audio.setPlaying(false); audio.ambience({}); $('count').textContent = '';
  resetRace();
  show('online');
}

function openLobby(wanted) {
  match?.close();
  room = wanted;
  kind = 'online'; versus = false; mode = 'lobby'; alone = false; host = false; round = 0; meReady = theyReady = false; theirs = -1;
  audio.setPlaying(false); audio.ambience({}); $('count').textContent = '';
  resetRace();
  $('lobbyCode').textContent = '';
  $('lobbyMsg').textContent = !room ? 'Looking for another rider…' : room.host ? 'Opening a room…' : `Joining room ${room.code}…`;
  $('lobbyNote').textContent = !room ? 'You race the next player who searches.' : room.host ? 'Send your friend this code. The race starts when they join.' : '';
  $('lRetry').hidden = true;
  show('lobby');
  match = createMatch({
    room,
    onCode(code) { $('lobbyCode').textContent = code; $('lobbyMsg').textContent = 'Waiting for your friend…'; },
    onMatched(isHost) {
      host = isHost; quiet = 0;
      $('lobbyMsg').textContent = 'Rider found. Get ready…';
      // the link is only usable once this callback has returned
      setTimeout(readyUp, 400);
    },
    onMessage: onNet,
    onLeft: rivalLeft,
    onError(why) { match = null; if (mode === 'lobby') { $('lobbyMsg').textContent = why; $('lobbyCode').textContent = ''; $('lobbyNote').textContent = ''; $('lRetry').hidden = false; } },
  });
}
function beginOnline() { peelCount = 0; quiet = 0; meReady = theyReady = false; begin(); }

function onlineAgain() {
  if (!room) return openLobby(null);
  if (alone || !match) return openOnlineMenu();
  if (meReady) return;
  meReady = true;
  $('rAgain').textContent = 'WAITING FOR FRIEND…';
  send({ t: 'again', rider: myRider() });
  maybeStart();
}

// ---------------------------------------------------------------- layout
let W = 0, H = 0, PR = 1, ease = 0;
const menuModes = ['title', 'howto', 'lobby', 'tracks', 'riders'];
const splitMode = () => (save.split === 'stacked' ? 'stacked' : 'side');
function resize() {
  W = innerWidth; H = innerHeight;
  const coarse = matchMedia('(pointer: coarse)').matches;
  PR = Math.min(devicePixelRatio || 1, coarse ? 1.35 : 1.6) * [1, 0.8, 0.65][ease];
  renderer.setPixelRatio(PR);
  renderer.setSize(W, H, false);
  glow.resize(Math.floor(W * PR), Math.floor(H * PR));
  checkRotate();
  placeMirrors();
}
// the glass is drawn by WebGL; the page adds its caption and keeps messages clear of it
function placeMirrors() {
  const list = views();
  players.slice(0, 2).forEach((p, i) => {
    if (!p.hud || !list[i]) return;
    const [, , w, h] = list[i], r = mirrorRect(w, h, list.length > 1), st = p.hud.mirror.style;
    st.left = `${r.x}px`; st.top = `${r.y}px`; st.width = `${r.w}px`; st.height = `${r.h}px`;
    p.hud.el.style.setProperty('--clear', `${chasing() ? r.y + r.h + 24 : 40}px`);
  });
}
function views() {
  if (panes() < 2 || menuModes.includes(mode)) return [[0, 0, W, H]];
  return splitMode() === 'side'
    ? [[0, 0, Math.floor(W / 2) - 1, H], [Math.floor(W / 2) + 1, 0, W - Math.floor(W / 2) - 1, H]]
    : [[0, Math.floor(H / 2) + 1, W, H - Math.floor(H / 2) - 1], [0, 0, W, Math.floor(H / 2) - 1]];
}

// ---------------------------------------------------------------- camera
function aimCamera(p, dt) {
  const v = p.view, r = p.sim, cam = p.cam;
  if (!r.dead) {
    const groundBehind = baseY(Math.max(-55, v.s - 6.4));
    p.camD = damp(p.camD, v.d, 9, dt);
    p.camY = damp(p.camY, Math.max(groundBehind + 2.2, v.y + 1.95) - v.y, 6, dt);
    const stretch = clamp((r.vs - 28) / 20, 0, 1);
    const back = 4.3 + stretch * 0.9;
    cam.position.set(centerX(v.s - back) + p.camD * 0.93, v.y + p.camY, -(v.s - back));
    // duck under overhead beams instead of flying through them
    const camS = v.s - back;
    for (const h of HAZARDS) {
      if (h.type !== 'arch') continue;
      const near = clamp(1 - (Math.abs(camS - h.s) - 2) / 9, 0, 1);
      if (near > 0) cam.position.y += Math.min(0, baseY(h.s) + 1.7 - cam.position.y) * near * near * (3 - 2 * near);
    }
    const ahead = v.s + 9;
    p.look = new THREE.Vector3(centerX(ahead) * 0.8 + centerX(v.s) * 0.2 + v.d * 0.93, baseY(ahead) * 0.45 + v.y * 0.55 + 0.7, -ahead);
    const want = 58 + clamp((r.vs - 18) * 0.6, 0, 17) + p.kick * 9 + (r.boost > 4 ? 3 : 0);
    p.fov = damp(p.fov, want, 5, dt);
  }
  p.kick = damp(p.kick, 0, 2.2, dt);
  cam.lookAt(p.look || toWorld(v.s + 9, v.d, v.y));
  p.shake = damp(p.shake, 0, 5, dt);
  if (save.shake) {
    const k = p.shake + (p.danger || 0) * 0.09 + (r.dead ? 0 : clamp((r.vs - 34) / 14, 0, 1) * 0.02);
    cam.position.x += (Math.random() - 0.5) * k * 0.5;
    cam.position.y += (Math.random() - 0.5) * k * 0.5;
    cam.rotateZ((Math.random() - 0.5) * k * 0.035 - (r.dead ? 0 : r.vd * 0.0035));
  }
}

// is this rider between the camera and the one it follows?
const blocks = (v, me) => v.s < me.s - 0.6 && v.s > me.s - 8 && Math.abs(v.d - me.d) < 2;
// each half of an online race labels the other rider, and keeps them out of its camera's way
function dressDuel(i) {
  const other = players[1 - i], v = other.view, me = players[i].view, tag = tagFor(i ? 'YOU' : 'RIVAL', other.model.who);
  const blocking = blocks(v, me);
  tag.position.set(centerX(v.s) + v.d, v.y + 2.25, -v.s);
  tag.visible = !other.sim.dead && !blocking && Math.abs(v.s - me.s) < 90;
  const unveil = blocking && !other.sim.dead ? other.model.veil() : null;
  return () => { tag.visible = false; unveil?.(); };
}

let orbit = 0;
function titleCamera(dt) {
  const p = players[0], cam = p.cam, v = p.view;
  orbit += dt * 0.22;
  const a = Math.sin(orbit) * 0.75 + 0.5;
  cam.position.set(centerX(v.s) + v.d + Math.sin(a) * 4.6, v.y + 1.7 + Math.sin(orbit * 0.7) * 0.3, -v.s + Math.cos(a) * 4.6);
  cam.lookAt(centerX(v.s) + v.d - (W > H ? 1.5 : 0), v.y + 1.0, -v.s);
  p.fov = 56;
}

// ---------------------------------------------------------------- frame
let last = performance.now(), drew = 0, still = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  if (!frozen) tick(dt);
  // tests may ask for fewer pictures a second; the race itself runs on as ever
  if (still || (window.SHATTERLINE_DRAWS && now - drew < 1000 / window.SHATTERLINE_DRAWS)) return;
  drew = now;
  render(dt);
  // a device that cannot hold the frame rate loses the glow pass for this visit
  if (mode === 'race' && save.glow && !glowOff) {
    slow = dt > 1 / 33 ? slow + dt : Math.max(0, slow - dt * 2);
    if (slow > 4) { glowOff = true; slow = 0; }
  } else if (mode === 'race' && ease < 2) { // still too slow: draw fewer pixels, twice at most
    slow = dt > 1 / 33 ? slow + dt : Math.max(0, slow - dt * 2);
    if (slow > 4) { ease++; slow = 0; resize(); }
  }
}

function tick(dt) {
  audio.setMenu(menuModes.includes(mode)); // the menu song never plays over a ride
  input.poll();
  // an online race cannot be stopped: the menu sits on top while it carries on
  const live = kind === 'online' && mode === 'paused';
  if ((mode === 'paused' && !live) || mode === 'rotate') return;
  clock += dt;
  const n = racers();
  if (mode === 'count' || (live && back === 'count')) {
    const before = Math.ceil(countdown / COUNT);
    countdown -= dt;
    const after = Math.ceil(countdown / COUNT);
    if (after !== before) {
      const big = $('count');
      if (countdown > 0) { audio.play('count', CALLS[after]); big.textContent = after; }
      else { audio.play('go'); big.textContent = 'GO'; if (live) back = 'race'; else mode = 'race'; acc = 0; setTimeout(() => { big.textContent = ''; }, 800); }
      big.animate([{ transform: 'scale(1.6)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 180 });
    }
  }
  const racing = mode === 'race' || (live && back === 'race');
  if (racing) {
    for (let i = 0; i < humans(); i++) players[i].input = mode === 'paused' ? {} : input.read(i, versus);
    acc += dt;
    let stepped = false;
    while (acc >= STEP) {
      acc -= STEP; stepped = true;
      for (let i = 0; i < n; i++) {
        const p = players[i], ev = [];
        if (p.remote) { remoteStep(p); continue; }
        snapshot(p);
        if (replay && i === 0) p.input = replay();
        if (p.bot) p.input = p.bot.drive(p.sim, boosters.goal(p));
        stepRider(p.sim, p.input, ev);
        for (const e of ev) handle(p, e);
        bananas.step(p, riders(), STEP);
        boosters.step(p, STEP);
        if (!p.bot) hazardSounds(p);
      }
    }
    if (stepped) input.consume();
    for (let i = 0; i < n; i++) emitContinuous(players[i], dt);
    if (winner >= 0 || ending) { endTimer -= dt; if (endTimer <= 0) showResults(); }
    if (!save.hinted && TRACK.id === 'glacier' && players[0].sim.s > 1240) { save.hinted = true; persist(); }
  }
  if (mode === 'results') { // finishers coast on, rivals still on the hill keep racing
    for (let i = 0; i < n; i++) {
      const p = players[i];
      if (p.sim.finished) { snapshot(p); stepRider(p.sim, {}, null, dt); }
    }
    if (kind === 'online' && !alone) {
      acc += dt;
      while (acc >= STEP) { acc -= STEP; remoteStep(players[1]); }
      standingsAge += dt;
      if (standingsAge > 0.5) { standingsAge = 0; renderOnlineResults(); }
    }
    if (kind === 'bots') {
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP;
        for (const p of players) if (p.bot && !p.sim.finished) {
          const ev = [];
          snapshot(p); stepRider(p.sim, p.bot.drive(p.sim, boosters.goal(p)), ev);
          for (const e of ev) handle(p, e);
          bananas.step(p, riders(), STEP); boosters.step(p, STEP);
        }
      }
      standingsAge += dt;
      if (standingsAge > 0.5) { standingsAge = 0; $('resBody').innerHTML = standingsHtml(); }
    }
  }
  if (kind === 'online' && !alone && match && mode !== 'lobby') {
    sent += dt;
    if (sent >= 0.05) { sent = 0; send({ t: 'state', state: netState(players[0].sim), rider: myRider() }); }
    // a rival whose game has stopped talking is as good as gone
    // silence only counts while this game is running: after a freeze their messages are still waiting
    quiet += dt;
    if (quiet > 8) rivalLeft();
  }
  if (mode !== 'title') bananas.update(dt, clock, players.slice(0, humans()), p => !p.remote);
  if (mode !== 'title') boosters.update(clock, players.slice(0, humans()));
  for (const p of players) if (p.sim.freeze > 0) p.still += dt; // a frozen slide holds its pose
  powder.update(dt); sparks.update(dt);
  world.update(clock);

  let danger = 0, speed = 0, turn = 0, rail = false;
  const alpha = racing || (mode === 'results' && (kind === 'bots' || kind === 'online')) ? acc / STEP : 1;
  const menuing = menuModes.includes(mode); // menus show one rider only
  if (menuing) players.slice(1).forEach(p => p.model.setVisible(false));
  for (let i = 0; i < (menuing ? 1 : racers()); i++) {
    const p = players[i], r = p.sim;
    const v = lerped(p, alpha);
    const g = r.rail >= 0 ? v.y : groundY(v.s, v.d, r.time);
    if (mode === 'riders') { p.model.stand(standAt, 0, clock); break; }
    p.model.update(v, dt, clock, p.input, g);
    if (p.bot) {
      const me = players[0].view, tag = tagFor(p.model.who.name, p.model.who);
      p.model.setFar(v.s > me.s + 12 || v.s < me.s - 3);
      // a rival between the camera and you would hide the hazards
      const blocking = blocks(v, me);
      if (blocking && !r.dead) p.model.setVisible(false);
      tag.visible = !r.dead && !blocking && Math.abs(v.s - me.s) < 90;
      tag.position.set(centerX(v.s) + v.d, v.y + 2.25, -v.s);
    }
    if (p.hud) updateHud(p, dt);
    if (mode === 'race' && !r.dead && !p.bot && !p.remote) {
      danger = Math.max(danger, p.danger || 0); speed = Math.max(speed, r.vs);
      if (r.grounded) turn = Math.max(turn, Math.abs(r.vd) / 12.5 + (r.braking ? 0.6 : 0));
      rail ||= r.rail >= 0;
    }
  }
  audio.ambience({ speed, turn, rail, danger });
}

let drawn = 0;
function render(dt) {
  const useGlow = save.glow && !glowOff, glasses = [];
  drawn++;
  scene.environment = world.environment; scene.environmentIntensity = mode === 'riders' ? 0.45 : world.theme.land.env;
  const target = useGlow ? glow.target : null;
  const list = views();
  if (target) { target.scissorTest = true; } else renderer.setScissorTest(true);
  list.forEach(([x, y, w, h], i) => {
    const p = players[i], cam = p.cam;
    if (mode === 'riders') riderCamera(dt);
    else if (mode === 'tracks') previewCamera(dt);
    else if (mode === 'title' || mode === 'howto' || mode === 'lobby') titleCamera(dt);
    else if ((mode !== 'paused' || kind === 'online') && mode !== 'rotate') aimCamera(p, dt);
    if (inspect) {
      const v = p.view, x0 = centerX(v.s) + v.d;
      cam.position.set(x0 + inspect[0], v.y + inspect[1], -v.s + inspect[2]);
      cam.lookAt(x0, v.y + 0.8, -v.s); p.fov = 40;
    }
    const aspect = w / h;
    let fov = p.fov;
    if (aspect < 1.6) fov = Math.min(98, 2 * Math.atan(Math.tan(fov * Math.PI / 360) * Math.pow(1.6 / aspect, 0.6)) * 180 / Math.PI);
    cam.aspect = aspect; cam.fov = fov; cam.updateProjectionMatrix();
    const live = mode === 'race' && !p.sim.dead;
    const menuShot = menuModes.includes(mode);
    avalanche.update(mode === 'tracks' || !chasing() ? -400 : menuShot ? -54 : p.view.aS, menuShot ? clock : clock - p.still, menuShot || p.sim.finished || !chasing() ? null : p.view, !menuShot && p.sim.freeze > 0 ? 1 : 0);
    world.animate(mode === 'tracks' ? p.view.s : menuShot ? -60 : p.view.s, mode === 'tracks' || menuShot ? clock : p.sim.time);
    setFog(scene.fog, world.theme, p.view.s);
    if (mode === 'tracks') scene.fog.density *= 0.7;
    if (shadows) {
      moon.target.position.set(centerX(p.view.s) + p.view.d, p.view.y, -p.view.s - 4);
      moon.position.copy(SUN).multiplyScalar(30).add(moon.target.position);
    }
    stage.visible = mode === 'riders';
    if (stage.visible) studioLight(cam);
    world.follow(cam);
    snowMat.uniforms.time.value = clock;
    snowMat.uniforms.cam.value.copy(cam.position);
    const scale = h * PR / (2 * Math.tan(fov * Math.PI / 360));
    snowMat.uniforms.scale.value = powder.mat.uniforms.scale.value = sparks.mat.uniforms.scale.value = scale;
    speedLines.update(cam, live ? clamp((p.sim.vs - 37) / 14, 0, 0.7) + p.kick * 0.35 : 0, clock);
    if (target) {
      target.viewport.set(x * PR, y * PR, w * PR, h * PR); target.scissor.copy(target.viewport);
      renderer.setRenderTarget(target);
    } else {
      renderer.setRenderTarget(null);
      renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
    }
    // each half draws its own rider in full and a distant one simply
    if (list.length > 1) players.slice(0, 2).forEach(q => q.model.setFar(q !== p && Math.abs(q.view.s - p.view.s) > 12));
    const undress = duel() && list.length > 1 ? dressDuel(i) : null;
    renderer.render(scene, cam);
    undress?.();
    if (menuShot || !chasing() || mode === 'rotate') return;
    // the mirror: with two of them, each is refreshed every other frame
    const r = mirrorRect(w, h, list.length > 1); glasses.push([i, x + r.x, y + h - r.y - r.h, r.w, r.h, p.danger || 0]);
    if ((drawn + i) % 2 && mode === 'race' && !frozen) return;
    const back = mirror.aim(p.view, Math.max(4, p.view.s - p.view.aS)), res = Math.min(2, PR * 1.25), tall = r.h * res;
    const unhide = p.model.veil(); world.animate(p.view.s, p.sim.time, true); world.follow(back); speedLines.hide();
    scene.fog.density = Math.min(scene.fog.density, 0.0078);
    snowMat.uniforms.cam.value.copy(back.position);
    snowMat.uniforms.scale.value = powder.mat.uniforms.scale.value = sparks.mat.uniforms.scale.value = tall / (2 * Math.tan(back.fov * Math.PI / 360));
    if (target) target.scissorTest = false; else renderer.setScissorTest(false);
    mirror.draw(i, Math.round(r.w * res), Math.round(tall), scene);
    if (target) target.scissorTest = true; else renderer.setScissorTest(true);
    unhide();
  });
  if (target) {
    target.scissorTest = false;
    renderer.setRenderTarget(null); renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H);
    // speed smears the edges of the view
    const rush = mode === 'race' && save.shake ? Math.max(0, ...players.slice(0, list.length).map(p => (p.sim.dead ? 0 : clamp((p.sim.vs - 37) / 11, 0, 1)))) : 0;
    glow.composite(rush, list.length > 1 ? (splitMode() === 'side' ? 1 : 2) : 0);
  } else { renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); }
  for (const g of glasses) mirror.show(...g);
  renderer.setViewport(0, 0, W, H);
}

// ---------------------------------------------------------------- menus
let screen = 'title', back = 'title', focusAt = 0, lockUntil = 0;
const items = () => screen ? [...$(screen).querySelectorAll('button,input')].filter(e => !e.hidden && e.offsetParent !== null) : [];
function focus(i) {
  const list = items();
  if (!list.length) return;
  focusAt = (i + list.length) % list.length;
  list[focusAt].focus({ preventScroll: false });
}
// touch gets the stick and buttons; a mouse gets the stick alone (not in one-screen versus)
function showControls() {
  const touching = input.device === 'touch';
  $('touch').hidden = !((mode === 'race' || mode === 'count') && (touching || !versus));
  $('touch').classList.toggle('desk', !touching);
}
function show(name) {
  screen = name;
  for (const el of document.querySelectorAll('.screen')) el.hidden = el.id !== name;
  $('hud').hidden = menuModes.includes(mode);
  showControls();
  $('pauseBtn').hidden = !(mode === 'race' || mode === 'count');
  if (name) focus(0);
  else document.activeElement?.blur?.();
}

function toTitle() {
  if (mode === 'riders') dress();
  match?.close(); match = null;
  mode = 'title'; kind = 'solo'; versus = false; audio.setPlaying(false); $('count').textContent = '';
  resetRace();
  const beaten = TRACK_LIST.filter(t => save.done[t.id]).length;
  $('bestline').textContent = beaten ? `${beaten} OF ${TRACK_LIST.length} MOUNTAINS SURVIVED` : 'ONE HIT AND YOU SHATTER';
  show('title');
}

function start(k, skipHowto) {
  kind = k; versus = k === 'versus';
  if (!save.seen && !skipHowto) { openHowto(true); return; }
  if (k === 'online') return openOnlineMenu();
  match?.close(); match = null;
  loadTrack(save.map);
  begin();
}

function begin() {
  resetRace();
  keepOnly(riders().map(p => p.model.who.id));
  mode = 'count'; countdown = COUNT * 3;
  $('count').textContent = '3'; audio.play('count', 'three'); playTrack(); mixTurn++; audio.setPlaying(true);
  buildHud();
  $('touch').className = `${versus ? 'versus' : duel() ? 'duel' : ''} ${kind === 'solo' || kind === 'practice' ? 'nobanana' : ''}`;
  $('pRestart').hidden = kind === 'online';
  $('rAgain').textContent = kind !== 'online' ? 'RIDE AGAIN' : room ? 'REMATCH' : 'NEW MATCH';
  input.clear();
  show(null);
  checkRotate();
}

let howtoStarts = false;
function openHowto(starting) {
  howtoStarts = starting;
  mode = 'howto';
  $('howtoGo').textContent = starting ? 'DROP IN' : 'GOT IT';
  $('howto').dataset.device = input.device;
  show('howto');
}

function pause() {
  if (mode !== 'race' && mode !== 'count') return;
  back = mode; mode = 'paused';
  input.release();
  if (kind !== 'online') { audio.ambience({}); audio.setPlaying(false); }
  show('pause');
}
function resume() {
  mode = back; audio.setPlaying(true); input.clear(); last = performance.now();
  show(null);
}

function openSettings() {
  $('settings').dataset.from = screen;
  $('setMusic').value = save.music; $('setSfx').value = save.sfx;
  syncSettings();
  show('settings');
}
function syncSettings() {
  $('setTrack').textContent = `TRACK: ${TRACKS[save.track] ? TRACKS[save.track].name : 'AMAPIANO + AFROBEATS'}`;
  $('setShake').textContent = `SCREEN SHAKE: ${save.shake ? 'ON' : 'OFF'}`;
  $('setGlow').textContent = `NEON GLOW: ${save.glow && !glowOff ? 'ON' : 'OFF'}`;
  $('setSplit').textContent = `SPLIT SCREEN: ${save.split === 'side' ? 'SIDE BY SIDE' : 'STACKED'}`;
  $('setReset').textContent = Object.keys(save.bests).length ? 'ERASE BEST TIMES' : 'NO BEST TIMES YET';
  $('setUnlock').textContent = `ALL TRACKS UNLOCKED: ${save.unlockAll ? 'ON' : 'OFF'}`;
}
function closeSettings() { persist(); show($('settings').dataset.from || 'title'); }

function standingsHtml() {
  return `<ol class="standings">${standings().map((p, i) => `<li class="${p.bot || p.remote ? '' : 'you'}">
    <b>${ordinal(i + 1)}</b><span>${nameOf(p)}</span>
    <em>${p.sim.finished ? fmt(p.sim.finishTime) : `${Math.max(0, Math.round(LENGTH - p.sim.s))} m to go`}</em>
    <i>✕ ${p.sim.deaths}</i></li>`).join('')}</ol>`;
}

function renderOnlineResults() {
  const me = players[0].sim, them = players[1].sim;
  // the race clock decides: whoever needed less time wins, whatever the connection delay
  const title = alone && !them.finished ? 'YOU FINISHED'
    : them.finished ? (me.finishTime <= them.finishTime ? 'YOU WIN THE RACE' : 'YOUR RIVAL WINS')
      : them.time > me.finishTime ? 'YOU WIN THE RACE' : 'YOU FINISHED';
  $('resTitle').textContent = title;
  $('resBody').innerHTML = standingsHtml() + (alone && !them.finished ? '<p>Your rival left the race.</p>' : '');
}

function showResults() {
  mode = 'results'; audio.setPlaying(false); audio.ambience({});
  winner = Math.max(0, winner);
  const r = players[winner].sim;
  // whoever got down opens the next mountain (practice does not count)
  let opened = '';
  if (chasing() && players.slice(0, humans()).some(p => p.sim.finished)) {
    const i = TRACK_LIST.indexOf(TRACK), next = TRACK_LIST[i + 1];
    if (next && !unlocked(i + 1)) opened = `<p class="opened">NEW TRACK UNLOCKED: ${next.name}</p>`;
    save.done[TRACK.id] = true; persist();
  }
  $('rTracks').hidden = kind === 'online';
  let html;
  if (kind === 'online') {
    save.hinted = true; persist();
    ending = false; standingsAge = 0;
    renderOnlineResults();
    $('resBody').insertAdjacentHTML('beforeend', opened);
    if (room && theyReady && !alone) $('rAgain').textContent = 'ACCEPT REMATCH';
    lockUntil = performance.now() + 700;
    show('results');
    return;
  }
  if (kind === 'bots') {
    const place = standings().indexOf(players[0]) + 1;
    save.hinted = true; persist();
    $('resTitle').textContent = place === 1 ? 'YOU WIN THE RACE' : `YOU FINISHED ${ordinal(place).toUpperCase()}`;
    ending = false; standingsAge = 0;
    html = standingsHtml();
  } else if (versus) {
    const o = players[1 - winner].sim;
    $('resTitle').textContent = `PLAYER ${winner + 1} WINS`;
    html = `<div class="big">${fmt(r.finishTime)}</div>
      <p>Player ${winner + 1}: ${r.deaths} shatter${r.deaths === 1 ? '' : 's'}</p>
      <p>Player ${2 - winner}: ${Math.max(0, Math.round(LENGTH - o.s))} m short, ${o.deaths} shatter${o.deaths === 1 ? '' : 's'}</p>`;
  } else if (kind === 'practice') {
    $('resTitle').textContent = 'PRACTICE COMPLETE';
    html = `<div class="big">${fmt(r.finishTime)}</div><p>${r.deaths} shatter${r.deaths === 1 ? '' : 's'} · practice times are not recorded</p>`;
  } else {
    const prev = save.bests[TRACK.id], record = !prev || r.finishTime < prev;
    if (record) save.bests[TRACK.id] = r.finishTime;
    save.hinted = true; persist();
    $('resTitle').textContent = record ? 'NEW PERSONAL BEST' : 'YOU OUTRAN IT';
    html = `<div class="big">${fmt(r.finishTime)}</div>
      <p>${prev ? (record ? `${(prev - r.finishTime).toFixed(2)}s faster than before` : `Best ${fmt(prev)} (+${(r.finishTime - prev).toFixed(2)}s)`) : 'First run on the board'}</p>
      <p>${r.deaths} shatter${r.deaths === 1 ? '' : 's'} · top speed ${Math.round(r.topSpeed * 3.6)} km/h · ${r.grinds} grind${r.grinds === 1 ? '' : 's'} · ${r.slams} slam${r.slams === 1 ? '' : 's'}</p>`;
  }
  $('resBody').innerHTML = html + opened;
  lockUntil = performance.now() + 700; // a late jump press must not skip the results
  show('results');
}

function checkRotate() {
  const portrait = innerHeight > innerWidth && matchMedia('(pointer: coarse)').matches;
  $('rotate').hidden = !portrait;
  if (portrait && (mode === 'race' || mode === 'count')) pause();
}

// ---------------------------------------------------------------- rider select
let picking = 'solo', choosing = 0, face = 0, faceTo = 0, spin = 0.3, spinTo = 0.3, held = null, arriving = false;
const standAt = new THREE.Vector3();
// a dark stage around the rider, so the light can suit faces instead of ice
const stage = new THREE.Group(), stageRing = new THREE.MeshBasicMaterial({ fog: false });
{
  const dome = new THREE.SphereGeometry(9, 28, 16), c = [], low = new THREE.Color(0x2c3a86), high = new THREE.Color(0x070920), at = dome.attributes.position, tint = new THREE.Color();
  for (let i = 0; i < at.count; i++) { tint.copy(low).lerp(high, clamp((at.getY(i) + 0.4) / 5.5, 0, 1) ** 0.6); c.push(tint.r, tint.g, tint.b); }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9, 40), new THREE.MeshLambertMaterial({ color: 0x46549c, fog: false }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.16, 1.2, 64), stageRing);
  floor.rotation.x = ring.rotation.x = -Math.PI / 2; ring.position.y = 0.008; floor.receiveShadow = true;
  stage.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false })), floor, ring);
  stage.visible = false; scene.add(stage);
}
function openRiders(k, who = 0) {
  picking = k; choosing = who;
  match?.close(); match = null;
  loadTrack(save.map);
  mode = 'riders'; kind = 'solo'; versus = false; audio.setPlaying(false); audio.ambience({});
  resetRace();
  standAt.set(centerX(0), groundY(0, 0, 0) + 4, 0); // clear of the snow and the start gate
  stage.position.copy(standAt);
  $('riderTitle').textContent = k !== 'versus' ? 'CHOOSE YOUR RIDER' : `PLAYER ${who + 1}, CHOOSE`;
  document.querySelectorAll('#riderList button').forEach((b, i) => { b.disabled = who === 1 && CAST[i].id === save.rider; });
  showRider(castAt(who ? save.rider2 : save.rider), true);
  arriving = true; show('riders'); arriving = false; // the first name takes focus for a moment
  focusRider();
}
const focusRider = () => focus(items().findIndex(b => b.dataset.rider === CAST[castAt(choosing ? save.rider2 : save.rider)].id));
function showRider(i, first) {
  const c = CAST[i];
  if (!first && players[0].model.who === c) return;
  if (choosing) save.rider2 = c.id;
  else { save.rider = c.id; if (save.rider2 === c.id) save.rider2 = CAST[(i + 1) % CAST.length].id; }
  players[0].model.wear(c); players[0].model.setVisible(true);
  // open on the face, then pull back to show the clothes and the board
  if (!faceTo) face = 1;
  spinTo = 0.3; spin = first ? 0.3 : 0.75;
  document.querySelectorAll('#riderList button').forEach((b, k) => { b.classList.toggle('on', k === i); });
  stageRing.color.setHex(c.tag).multiplyScalar(1.4);
  $('rName').textContent = c.full; $('rBio').textContent = c.bio;
  $('rFacts').innerHTML = [['RIDER', c.who], ['WEARS', c.wear], ['BOARD', `${c.board.name} <i style="color:#${c.tag.toString(16).padStart(6, '0')}">◆</i>`], ['SHAPE', c.board.kind]].map(([a, b]) => `<b>${a}</b><span>${b}</span>`).join('');
}
function chooseRider() {
  persist();
  if (picking === 'versus' && !choosing) return openRiders('versus', 1);
  drawField();
  dress();
  openTracks(picking);
}
const ridersBack = () => (choosing ? openRiders(picking, 0) : toTitle());
function zoomFace() { faceTo = faceTo ? 0 : 1; $('rZoom').textContent = faceTo ? 'FULL VIEW' : 'CLOSE UP'; }
function riderCamera(dt) {
  const p = players[0], cam = p.cam, { rig } = p.model;
  face = damp(face, faceTo, faceTo ? 5 : 2.6, dt); spin = damp(spin, spinTo, 6, dt);
  const k = face * face * (3 - 2 * face);
  const R = 4.6 - k * 3.45, mid = 0.89 + k * (rig.head.y + 0.03 - 0.89), aim = -0.17 * (1 - k);
  cam.position.set(standAt.x + Math.cos(spin) * R, standAt.y + mid + 0.28 - k * 0.24, standAt.z + aim + Math.sin(spin) * R);
  cam.lookAt(standAt.x, standAt.y + mid, standAt.z + aim);
  p.fov = 32;
}
// warm key light from beside the camera, a cool one is left to the sky
function studioLight(cam) {
  const at = moon.target.position.copy(standAt); at.y += 1;
  moon.position.copy(cam.position).sub(at).setY(0).normalize().applyAxisAngle(moon.up, 0.55).multiplyScalar(6).add(at); moon.position.y += 4;
  moon.color.setHex(0xfff1e0); moon.intensity = 2.9;
  hemi.color.setHex(0xcfe2ff); hemi.groundColor.setHex(0x8d86a8); hemi.intensity = 1.9;
}
$('riders').addEventListener('pointerdown', e => { if (!e.target.closest('button,.info')) { held = { x: e.clientX, id: e.pointerId }; $('riders').setPointerCapture?.(e.pointerId); } });
$('riders').addEventListener('pointermove', e => { if (held && e.pointerId === held.id) { spinTo += (e.clientX - held.x) * 0.012; held.x = e.clientX; } });
for (const ev of ['pointerup', 'pointercancel']) $('riders').addEventListener(ev, () => { held = null; });
for (const [i, c] of CAST.entries()) {
  const b = document.createElement('button');
  b.dataset.rider = c.id;
  b.innerHTML = `<span>${c.name}</span><em style="color:#${c.tag.toString(16).padStart(6, '0')}">◆</em>`;
  // the first tap shows a rider, a second one (or Enter on the focused name) picks them
  let before = c;
  b.addEventListener('pointerdown', () => { before = players[0].model.who; });
  b.addEventListener('click', () => { audio.init(); if (before === c) { audio.play('ok'); return chooseRider(); } before = c; audio.play('ui'); showRider(i); });
  b.addEventListener('focus', () => { if (mode === 'riders' && !b.disabled && !arriving) showRider(i); });
  $('riderList').appendChild(b);
}

// ---------------------------------------------------------------- track select
let yaw = 0.35, pitch = 0.32, drift = 0, shown = 0, turned = 0, drag = null;
const PREVIEW = { glacier: 620, forest: 1130, inferno: 380, city: 800, apocalypse: 1010 };

function openTracks(k) {
  picking = k;
  match?.close(); match = null;
  mode = 'tracks'; kind = 'solo'; versus = false; audio.setPlaying(false); audio.ambience({});
  showTrack(TRACK_LIST.findIndex(t => t.id === save.map), true);
  show('tracks');
  focus(shown);
}
function showTrack(i, reset) {
  const t = TRACK_LIST[i], open = picking === 'practice' || unlocked(i);
  if (!reset && i === shown && TRACK.id === t.id) return;
  shown = i;
  loadTrack(t.id);
  resetRace();
  players.forEach(p => p.model.setVisible(false));
  drift = 0; turned = 0;
  document.querySelectorAll('#trackList button').forEach((b, k) => {
    const lock = picking !== 'practice' && !unlocked(k);
    b.classList.toggle('on', k === i);
    b.classList.toggle('locked', lock);
    b.querySelector('em').textContent = lock ? 'LOCKED' : save.done[TRACK_LIST[k].id] ? '✓' : '';
  });
  $('tName').textContent = t.name;
  $('tSub').textContent = t.subtitle;
  $('tFacts').innerHTML = [
    ['DIFFICULTY', `<span class="stars">${'◆'.repeat(t.stars)}${'◇'.repeat(5 - t.stars)}</span> ${t.difficulty}`],
    ['DISTANCE', `${(LENGTH / 1000).toFixed(1)} km`],
    ['BEST TIME', save.bests[t.id] ? fmt(save.bests[t.id]) : 'none yet'],
    ['WEATHER', t.weather],
    ['HAZARDS', t.hazardText],
    ['SPECIAL', t.special],
    ['STATUS', open ? 'Unlocked' : `Locked: finish ${TRACK_LIST[i - 1].name} to open it`],
  ].map(([k, v]) => `<b>${k}</b><span>${v}</span>`).join('');
  $('tGo').textContent = !open ? 'LOCKED' : picking === 'online' ? 'RACE HERE' : picking === 'practice' ? 'PRACTISE' : 'DROP IN';
  $('tGo').disabled = !open;
}
const tracksBack = () => openRiders(picking, picking === 'versus' ? 1 : 0);
function chooseTrack() {
  if (picking !== 'practice' && !unlocked(shown)) return;
  save.map = TRACK_LIST[shown].id; persist();
  start(picking);
}
// an orbiting camera over a signature stretch of the track
function previewCamera(dt) {
  const p = players[0], cam = p.cam;
  if (!drag) turned += dt;
  drift += dt * 5;
  const s = PREVIEW[TRACK.id] + (drift % 110);
  const a = yaw + Math.sin(turned * 0.25) * 0.5;
  const R = 17, x = centerX(s), y = baseY(s) + 1.5;
  const back = s - Math.cos(a) * R * Math.cos(pitch);
  const side = clamp(Math.sin(a) * R, -halfWidth(back) * 0.95, halfWidth(back) * 0.95);
  const roof = TRACK.id === 'glacier' || TRACK.id === 'city' || TRACK.id === 'inferno';
  cam.position.set(centerX(back) + side, Math.min(baseY(back) + (roof ? 14 : 22), y + 2 + Math.sin(pitch) * R * 1.3), -back);
  const ahead = s + Math.cos(a) * 6;
  // the panel covers one side on wide screens, so look past it
  cam.lookAt(centerX(ahead) + (W > H ? 3 : 0), baseY(ahead) + 1, -ahead);
  p.fov = 62;
  // the obstacles animate around the point being looked at
  p.view.s = s - 18; p.view.aS = -400;
}
$('tracks').addEventListener('pointerdown', e => { if (!e.target.closest('button,.info')) { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; $('tracks').setPointerCapture?.(e.pointerId); } });
$('tracks').addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  yaw -= (e.clientX - drag.x) * 0.008; pitch = clamp(pitch + (e.clientY - drag.y) * 0.004, 0.05, 0.9);
  drag.x = e.clientX; drag.y = e.clientY;
});
for (const ev of ['pointerup', 'pointercancel']) $('tracks').addEventListener(ev, () => { drag = null; });
for (const [i, t] of TRACK_LIST.entries()) {
  const b = document.createElement('button');
  b.innerHTML = `<span>${i + 1}. ${t.name}</span><em></em>`;
  b.addEventListener('click', () => { audio.init(); audio.play('ui'); showTrack(i); });
  $('trackList').appendChild(b);
}

function onMenu(nav, source) {
  audio.init();
  if (mode === 'race' || mode === 'count') {
    if (nav === 'pause' || (nav === 'back' && source !== 'pad')) pause();
    return;
  }
  if (!screen) return;
  const el = items()[focusAt];
  if (nav === 'up') { focus(focusAt - 1); audio.play('ui'); }
  else if (nav === 'down') { focus(focusAt + 1); audio.play('ui'); }
  else if ((nav === 'left' || nav === 'right') && screen === 'tracks') yaw += nav === 'left' ? 0.4 : -0.4;
  else if ((nav === 'left' || nav === 'right') && screen === 'riders' && !el?.dataset.rider) spinTo += nav === 'left' ? -0.6 : 0.6;
  else if (nav === 'left' || nav === 'right') {
    if (el?.type === 'range') { el.value = +el.value + (nav === 'left' ? -0.1 : 0.1); el.dispatchEvent(new Event('input')); }
    else focus(focusAt + (nav === 'left' ? -1 : 1));
    audio.play('ui');
  } else if (nav === 'ok') { if (performance.now() > lockUntil) el?.click(); }
  else if (nav === 'back' || (nav === 'pause' && screen === 'pause')) {
    if (screen === 'pause') resume();
    else if (screen === 'settings') closeSettings();
    else if (screen === 'howto' || screen === 'diff') toTitle();
    else if (screen === 'tracks') tracksBack();
    else if (screen === 'riders') ridersBack();
    else if (screen === 'online') openTracks('online');
    else if (screen === 'lobby' || screen === 'join') openOnlineMenu();
    else if (screen === 'results') toTitle();
  }
}
const input = createInput(onMenu);
input.bindTouch($('touch'));

const click = (id, fn) => $(id).addEventListener('click', () => { audio.init(); audio.play('ok'); fn(); });
click('bSolo', () => openRiders('solo'));
click('bPractice', () => openRiders('practice'));
click('rGo', chooseRider);
click('rBack', ridersBack);
click('rZoom', zoomFace);
click('tGo', chooseTrack);
click('tBack', tracksBack);
click('rTracks', () => openTracks(kind));
click('bBots', () => { show('diff'); focus(Object.keys(LEVELS).indexOf(save.level)); });
for (const level of Object.keys(LEVELS)) click(`d-${level}`, () => { save.level = level; persist(); openRiders('bots'); });
click('dBack', toTitle);
click('bVersus', () => openRiders('online'));
click('bSplit', () => openRiders('versus'));
click('oQuick', () => openLobby(null));
click('oCreate', () => openLobby({ host: true }));
click('oJoin', () => { $('joinCode').value = ''; $('joinMsg').textContent = ''; show('join'); });
click('oBack', () => openTracks('online'));
const joinTyped = () => {
  const code = cleanCode($('joinCode').value);
  if (code.length < CODE_LENGTH) { $('joinMsg').textContent = `The code has ${CODE_LENGTH} characters.`; return; }
  openLobby({ code });
};
click('jGo', joinTyped);
click('jBack', openOnlineMenu);
$('joinCode').addEventListener('input', e => { e.target.value = cleanCode(e.target.value); $('joinMsg').textContent = ''; });
$('joinCode').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); audio.init(); joinTyped(); } });
click('lCancel', openOnlineMenu);
click('lRetry', () => openLobby(room));
document.addEventListener('visibilitychange', readyUp);
click('bHow', () => openHowto(false));
click('bSettings', openSettings);
click('bFull', () => { const d = document.documentElement; (document.fullscreenElement ? document.exitFullscreen() : d.requestFullscreen?.())?.catch?.(() => {}); });
click('howtoGo', () => { save.seen = true; persist(); if (howtoStarts) start(kind, true); else toTitle(); });
click('pResume', resume);
click('pCheck', () => {
  resume();
  for (let i = 0; i < humans(); i++) {
    const p = players[i];
    if (!p.sim.dead && !p.sim.finished) { p.sim.dead = true; p.sim.deadT = 1; p.sim.deaths++; }
  }
});
click('pRestart', () => start(kind, true));
click('pSettings', openSettings);
click('pQuit', toTitle);
click('rAgain', () => (kind === 'online' ? onlineAgain() : start(kind, true)));
click('rTitle', toTitle);
click('setBack', closeSettings);
click('setTrack', () => {
  const list = ['mix', ...Object.keys(TRACKS)];
  save.track = list[(list.indexOf(save.track) + 1) % list.length];
  playTrack(); persist(); syncSettings();
});
click('setShake', () => { save.shake = !save.shake; syncSettings(); });
click('setGlow', () => { save.glow = glowOff ? true : !save.glow; glowOff = false; slow = 0; syncSettings(); });
click('setSplit', () => { save.split = save.split === 'side' ? 'stacked' : 'side'; syncSettings(); if (players[0].hud && mode !== 'title') { $('hud').className = hudClass(); placeMirrors(); } });
click('setReset', () => { save.bests = {}; persist(); syncSettings(); });
click('setUnlock', () => { save.unlockAll = !save.unlockAll; persist(); syncSettings(); });
for (const [id, k] of [['setMusic', 'music'], ['setSfx', 'sfx']]) $(id).addEventListener('input', e => { save[k] = +e.target.value; audio.init(); audio.setVolumes(save.music, save.sfx); persist(); });
$('pauseBtn').addEventListener('click', pause);
for (const el of document.querySelectorAll('.screen button')) el.addEventListener('pointerenter', () => { if (el.dataset.rider) return; const i = items().indexOf(el); if (i >= 0) focus(i); });
for (const e of ['pointerdown', 'pointerup']) addEventListener(e, () => audio.init()); // phones allow sound only once the finger lifts
addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
addEventListener('touchstart', () => { input.device = 'touch'; showControls(); }, { passive: true });
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); });

// test hook used by the automated playthrough
window.__shatterline = {
  get mode() { return mode; }, players,
  loadTrack, openTracks, showTrack, openRiders, cast: CAST,
  ride(id, id2) { save.rider = id; if (id2) save.rider2 = id2; drawField(); resetRace(); },
  start: (k, level, track) => { save.seen = true; if (level) save.level = level; if (track) save.map = track; start(k === true ? 'versus' : k || 'solo', true); },
  menuSong: audio.menuSong, bananas, boosters, groundAt: groundY,
  setReplay(run) {
    if (!run) { replay = null; return; }
    let i = 0;
    replay = () => run.actions[Math.floor(i++ / run.n)] || { steer: 0 };
  },
  // advance the game without drawing, for fast playtests
  advance(seconds) { for (let t = 0; t < seconds; t += 1 / 60) { tick(1 / 60); if (mode === 'race' || mode === 'results') for (let i = 0; i < panes(); i++) aimCamera(players[i], 1 / 60); } },
  freeze(on = true) { frozen = on; },
  // draw once and hold that picture
  still(on = true) { frozen = still = on; if (on) { tick(0); drawn = 0; const t = performance.now(); render(1 / 60); renderer.getContext().finish(); return Math.round(performance.now() - t); } },
  inspect(offset) { inspect = offset; },
  // draw one frame and report what it cost
  drawStats() { renderer.info.autoReset = false; renderer.info.reset(); render(1 / 60); const { calls, triangles } = renderer.info.render; renderer.info.autoReset = true; return { calls, triangles }; },
};

drawField();
resize();
toTitle();
// wait for the surfaces and the sky, but never for long
Promise.race([Promise.all([surfaces, world.ready]), new Promise(ok => setTimeout(ok, 8000))]).catch(() => {}).then(() => requestAnimationFrame(function first(now) { last = now; $('boot').hidden = true; frame(now); }));
