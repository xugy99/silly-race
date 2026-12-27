// Firefox on macOS exposes this USB controller as 15 raw buttons and six axes.
// Do not apply this layout to other unmapped devices, even Xbox-compatible ones.
export const BETOP_FIREFOX_ID = '045e-028e-[BETOP (GAME FOR WINDOWS)]';

function isBetop(pad) {
  return pad?.connected && pad.mapping === '' &&
    pad.id?.toLowerCase() === BETOP_FIREFOX_ID.toLowerCase() &&
    pad.buttons?.length === 15 && pad.axes?.length === 6;
}

export function createGamepadSelector() {
  let identity = null;
  let ready = [false, false];

  function reset() {
    identity = null;
    ready = [false, false];
  }

  function trigger(raw, slot) {
    if (!Number.isFinite(raw)) {
      ready[slot] = false;
      return {value: 0, pressed: false};
    }
    // Firefox initially reports 0 (not -1) until each trigger is activated.
    // Require a released reading before arming it, never start at half pedal.
    if (raw <= -.9) ready[slot] = true;
    const value = ready[slot] ? Math.max(0, Math.min(1, (raw + 1) / 2)) : 0;
    return {value, pressed: value > .5};
  }

  function select(pads) {
    const list = Array.from(pads ?? []);
    const standard = list.find(p => p?.connected && p.mapping === 'standard');
    if (standard) {
      reset();
      return standard;
    }
    const raw = list.find(isBetop);
    if (!raw) {
      reset();
      return undefined;
    }
    const key = raw.index ?? list.indexOf(raw);
    if (identity !== key) {
      reset();
      identity = key;
    }
    // The physical button order is calibrated on the actual BETOP device.
    const buttons = [11, 12, 13, 14, 8, 9, null, null, 5, 4, 6, 7, 0, 1, 2, 3]
      .map(i => i === null ? {value: 0, pressed: false} : raw.buttons[i]);
    buttons[6] = trigger(raw.axes[4], 0);
    buttons[7] = trigger(raw.axes[5], 1);
    return {connected: true, id: raw.id, index: raw.index, mapping: 'standard', buttons, axes: [raw.axes[0], -raw.axes[1], raw.axes[2], -raw.axes[3]]};
  }

  return {select, reset};
}
