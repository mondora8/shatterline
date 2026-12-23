// Online versus: finds another waiting player and links the two browsers directly (WebRTC).
// The public PeerJS server only introduces them; race data goes browser to browser.
import { Peer } from 'peerjs';

// the version keeps different builds of the game from being matched with each other
const LOBBY = 'shatterline-v2-lobby-';
const SLOTS = 12;

export function createMatch({ onMatched, onMessage, onLeft, onError }) {
  let peer = null, conn = null, timer = null, closed = false, matched = false;
  const options = () => ({ debug: 0, ...(window.SHATTERLINE_PEER || {}) });
  const drop = () => { clearTimeout(timer); const old = peer; peer = null; old?.destroy(); };
  const fail = why => { if (closed) return; close(); onError(why); };

  function link(c, isHost) {
    matched = true; conn = c; clearTimeout(timer);
    c.on('data', m => { if (!closed && m && m.t !== 'welcome') onMessage(m); });
    const gone = () => { if (!closed) { close(); onLeft(); } };
    c.on('close', gone); c.on('error', gone);
    onMatched(isHost);
  }

  // try to join whoever is waiting in slot k; if nobody is, wait there ourselves
  function join(k) {
    if (closed) return;
    if (k >= SLOTS) return fail('Every lane is full. Try again in a minute.');
    drop();
    const me = peer = new Peer(options());
    const stale = () => me !== peer || closed || matched;
    const next = () => { if (!stale()) join(k + 1); };
    me.on('open', () => {
      if (stale()) return;
      const c = me.connect(LOBBY + k, { serialization: 'json', reliable: true });
      clearTimeout(timer); timer = setTimeout(next, 7000);
      c.on('data', m => {
        if (stale()) return;
        if (m.t === 'welcome') link(c, false);
        else if (m.t === 'busy') next();
      });
    });
    me.on('error', e => {
      if (stale()) return;
      if (e.type === 'peer-unavailable') wait(k);
      else if (e.type === 'webrtc') next();
      else fail('Could not reach the matchmaking server.');
    });
    timer = setTimeout(() => { if (!stale()) fail('Could not reach the matchmaking server.'); }, 12000);
  }

  function wait(k) {
    drop();
    const me = peer = new Peer(LOBBY + k, options());
    me.on('open', () => {
      // two players waiting in different slots would never meet, so look lower down now and then
      if (k > 0 && me === peer && !matched) timer = setTimeout(() => join(0), 6000 + Math.random() * 4000);
    });
    me.on('connection', c => {
      c.on('open', () => {
        if (closed || me !== peer) return c.close();
        if (matched) { c.send({ t: 'busy' }); return setTimeout(() => c.close(), 500); }
        link(c, true);
        c.send({ t: 'welcome' });
      });
    });
    me.on('error', e => {
      if (me !== peer || closed || matched) return;
      if (e.type === 'unavailable-id') join(k); // someone took the slot first: join them
      else if (e.type !== 'webrtc') fail('Could not reach the matchmaking server.');
    });
  }

  function close() {
    if (closed) return;
    closed = true; drop(); conn = null;
  }

  join(0);
  return {
    send(m) { if (!closed && conn?.open) conn.send(m); },
    close,
  };
}
