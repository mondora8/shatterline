// Keyboard, gamepad and touch, folded into one input per player plus menu events.
export function createInput(onMenu) {
  const keys = new Set(), latched = new Set();
  const touch = [{}, {}];
  let padPrev = [];
  const state = { device: matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys' };

  addEventListener('keydown', e => {
    // typing in a text box is just typing; Escape still backs out
    if (e.target?.type === 'text') { if (e.code === 'Escape') onMenu('back', e.code); return; }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter', 'NumpadEnter'].includes(e.code)) e.preventDefault();
    state.device = 'keys';
    keys.add(e.code); latched.add(e.code);
    if (e.repeat && !e.code.startsWith('Arrow')) return;
    const nav = {
      Escape: 'back', KeyP: 'pause', Enter: 'ok', NumpadEnter: 'ok', Space: 'ok',
      ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    }[e.code] || (e.code === 'Tab' ? (e.shiftKey ? 'up' : 'down') : null);
    if (nav) onMenu(nav, e.code);
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); latched.clear(); for (const t of touch) for (const k in t) t[k] = false; });
  addEventListener('pointerdown', e => { state.device = e.pointerType === 'touch' ? 'touch' : state.device; }, true);

  const pads = () => [...(navigator.getGamepads?.() || [])].filter(Boolean);
  function padState(p) {
    if (!p) return null;
    const b = i => !!p.buttons[i]?.pressed;
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
    let steer = Math.abs(ax) > 0.18 ? Math.sign(ax) * Math.min(1, (Math.abs(ax) - 0.18) / 0.7) : 0;
    if (b(14)) steer = -1;
    if (b(15)) steer = 1;
    return {
      steer, jump: b(0), toss: b(3), slam: b(1) || b(2) || b(5) || b(7), brake: b(6) || b(4) || b(13) || ay > 0.7,
      up: b(12) || ay < -0.6, down: b(13) || ay > 0.6, left: b(14) || ax < -0.6, right: b(15) || ax > 0.6,
      ok: b(0), back: b(1), pause: b(9),
    };
  }

  state.poll = () => {
    pads().forEach((p, i) => {
      const s = padState(p), was = padPrev[i] || {};
      for (const k of ['up', 'down', 'left', 'right', 'ok', 'back', 'pause']) if (s[k] && !was[k]) { state.device = 'pad'; onMenu(k, 'pad'); }
      if (s.steer || s.jump) state.device = 'pad';
      padPrev[i] = s;
    });
  };

  const down = (...c) => c.some(k => keys.has(k) || latched.has(k));
  state.read = (player, versus) => {
    const list = pads();
    let pad = null;
    // one pad in versus goes to player 2, so player 1 keeps the keyboard
    if (!versus) pad = list.map(padState).reduce((a, p) => !a ? p : {
      steer: Math.abs(p.steer) > Math.abs(a.steer) ? p.steer : a.steer, jump: a.jump || p.jump, slam: a.slam || p.slam, brake: a.brake || p.brake, toss: a.toss || p.toss,
    }, null);
    else if (list.length === 1) pad = player === 1 ? padState(list[0]) : null;
    else pad = padState(list[player]);
    let left, right, jump, slam, brake, toss;
    if (!versus) {
      left = down('KeyA', 'ArrowLeft'); right = down('KeyD', 'ArrowRight');
      jump = down('Space', 'ArrowUp', 'KeyW'); slam = down('ShiftLeft', 'ShiftRight'); brake = down('KeyS', 'ArrowDown'); toss = down('KeyE', 'KeyF');
    } else if (player === 0) {
      left = down('KeyA'); right = down('KeyD'); jump = down('Space', 'KeyW'); slam = down('ShiftLeft'); brake = down('KeyS'); toss = down('KeyE');
    } else {
      left = down('ArrowLeft'); right = down('ArrowRight'); jump = down('ArrowUp'); slam = down('ShiftRight', 'Enter', 'Slash'); brake = down('ArrowDown'); toss = down('Period', 'ControlRight');
    }
    const t = touch[player];
    let steer = (right || t.right ? 1 : 0) - (left || t.left ? 1 : 0);
    if (pad && Math.abs(pad.steer) > Math.abs(steer)) steer = pad.steer;
    return { steer, jump: jump || !!t.jump || !!pad?.jump, slam: slam || !!t.slam || !!pad?.slam, brake: brake || !!t.brake || !!pad?.brake, toss: toss || !!t.toss || !!pad?.toss };
  };
  state.consume = () => { latched.clear(); for (const t of touch) if (t.tapJump) { t.tapJump = false; } };
  state.clear = () => { keys.clear(); latched.clear(); };

  state.bindTouch = root => {
    for (const el of root.querySelectorAll('[data-t]')) {
      const [p, key] = el.dataset.t.split(':');
      const set = v => { touch[+p][key] = v; el.classList.toggle('on', v); };
      el.addEventListener('pointerdown', e => { e.preventDefault(); el.setPointerCapture?.(e.pointerId); set(true); });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(ev, () => set(false));
      el.addEventListener('contextmenu', e => e.preventDefault());
    }
  };
  return state;
}
