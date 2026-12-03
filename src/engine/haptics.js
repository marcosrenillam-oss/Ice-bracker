// Haptic feedback. Android browsers have navigator.vibrate. Safari on iPhone doesn't, but since iOS 18 it
// gives a light system tick when a switch checkbox is toggled through its label, so we keep a hidden one
// and click it (only works inside a tap handler, which is when it matters most).
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
let label = null;

function iosTick() {
  if (!label) {
    const input = document.createElement('input');
    input.type = 'checkbox'; input.setAttribute('switch', ''); input.id = 'haptic-switch'; input.tabIndex = -1;
    label = document.createElement('label'); label.htmlFor = input.id; label.setAttribute('aria-hidden', 'true');
    for (const el of [input, label]) Object.assign(el.style, { position: 'fixed', left: '-100px', top: '0', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' });
    document.body.append(input, label);
  }
  label.click();
}

// pattern: milliseconds, or [on, off, on, …] like navigator.vibrate
export function haptic(pattern) {
  if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch { /* not allowed */ } return; }
  if (!IOS) return;
  const pulses = Array.isArray(pattern) ? Math.ceil(pattern.length / 2) : 1;
  let t = 0;
  for (let i = 0; i < pulses; i++) {
    if (i === 0) iosTick(); else setTimeout(iosTick, t);
    t += Array.isArray(pattern) ? (pattern[i * 2] || 0) + (pattern[i * 2 + 1] || 0) : 0;
  }
}

// named feelings, so the same moment always feels the same
export const HAPTIC = {
  tap: 6, pick: 8, chop: 12, place: 10,
  success: [12, 40, 22], perfect: [10, 30, 10, 30, 26], combo: [8, 25, 8, 25, 8, 25, 30],
  error: [30, 40, 30], bump: 60, coin: 5,
};
