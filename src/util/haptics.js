// Subtle haptics. Uses the Vibration API where available; on iOS Safari (no Vibration API) it falls
// back to toggling a hidden native switch control, which produces a light system tap on iOS 18+.
let label = null;
function iosSwitch() {
  if (label) return label;
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  input.id = 'ib-haptic';
  input.style.cssText = 'position:fixed;left:-100px;top:-100px;opacity:0;pointer-events:none;';
  label = document.createElement('label');
  label.htmlFor = 'ib-haptic';
  label.style.cssText = 'position:fixed;left:-100px;top:-100px;opacity:0;pointer-events:none;';
  document.body.append(input, label);
  return label;
}
let last = 0;
export function haptic(ms = 10) {
  const now = performance.now();
  if (now - last < 60) return;
  last = now;
  if (navigator.vibrate) { try { navigator.vibrate(ms); } catch { /* ignore */ } return; }
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) { try { iosSwitch().click(); } catch { /* ignore */ } }
}
