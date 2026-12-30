// The song behind the menus. It streams from its own file beside the page, because
// unpacking four minutes of music would take some 90 MB of a phone's memory.
export function createMenuSong(url = 'menu.mp3') {
  const LEVEL = 1; // against the race music at the same setting
  const song = new Audio();
  song.loop = true; song.preload = 'auto';
  let gain = null, ctx = null, volume = 0.6, wanted = false, unlocked = false, timer = 0, ready = false;

  // a copy in memory can always be wound back to the start, whoever serves the file
  (location.protocol === 'file:' ? Promise.reject() : fetch(url)).then(r => { if (!r.ok) throw r.status; return r.blob(); }).then(b => URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' })))
    .catch(() => url).then(src => { song.src = src; ready = true; sync(); });

  const level = () => (wanted && !document.hidden ? volume * LEVEL : 0);
  function sync() {
    if (!unlocked || !ready) return;
    clearTimeout(timer);
    const on = wanted && !document.hidden;
    if (on && song.paused) song.play().catch(() => {}); // refused before a real tap: the next one tries again
    if (gain) { gain.gain.cancelScheduledValues(ctx.currentTime); gain.gain.setTargetAtTime(level(), ctx.currentTime, on && volume ? 0.15 : 0.05); }
    else song.volume = Math.min(1, level());
    if (!on) timer = setTimeout(() => song.pause(), document.hidden || !gain ? 0 : 350);
  }
  document.addEventListener('visibilitychange', sync);
  return {
    song,
    // after the first tap or key, which is when browsers allow sound
    unlock(context, out) {
      if (!ctx) {
        ctx = context;
        // opened as a loose file the page may not route it, so it plays directly
        if (location.protocol !== 'file:') { gain = ctx.createGain(); gain.gain.value = 0; ctx.createMediaElementSource(song).connect(gain); gain.connect(out); }
      }
      unlocked = true;
      if (wanted && song.paused) sync();
    },
    setVolume(v) { volume = v; sync(); },
    set(on) { if (on !== wanted) { wanted = on; sync(); } },
  };
}
