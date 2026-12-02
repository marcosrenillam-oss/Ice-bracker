// Reliable full-screen sizing on phones. Measures the visual viewport, uses the physical screen on iOS
// home-screen apps (where iOS under-reports the height), pins the page and re-measures after rotation.
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
const listeners = [];
let last = '';

export function viewportSize() {
  const vv = window.visualViewport;
  let w = Math.round(vv ? vv.width : innerWidth), h = Math.round(vv ? vv.height : innerHeight);
  if (IOS && standalone()) {
    const portrait = innerHeight >= innerWidth;
    w = Math.max(w, portrait ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height));
    h = Math.max(h, portrait ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height));
  }
  return { w: Math.max(1, w), h: Math.max(1, h) };
}

function apply(force) {
  window.scrollTo(0, 0);
  const { w, h } = viewportSize();
  const key = w + 'x' + h;
  if (!force && key === last) return;
  last = key;
  const r = document.documentElement.style;
  r.setProperty('--app-w', w + 'px');
  r.setProperty('--app-h', h + 'px');
  for (const fn of listeners) fn(w, h);
}
function burst() { apply(false); requestAnimationFrame(() => apply(false)); for (const t of [120, 300, 600, 1000]) setTimeout(() => apply(false), t); }

export function onViewport(fn) { listeners.push(fn); const s = viewportSize(); fn(s.w, s.h); }

export function initViewport() {
  addEventListener('resize', burst);
  addEventListener('orientationchange', burst);
  addEventListener('pageshow', burst);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) burst(); });
  if (window.visualViewport) { visualViewport.addEventListener('resize', burst); visualViewport.addEventListener('scroll', () => apply(false)); }
  addEventListener('scroll', () => { if (scrollX || scrollY) scrollTo(0, 0); }, { passive: true });
  // no pinch-zoom / double-tap zoom anywhere
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('gesturechange', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
  let lastTouch = 0;
  document.addEventListener('touchend', (e) => { const n = Date.now(); if (n - lastTouch < 300 && e.cancelable) e.preventDefault(); lastTouch = n; }, { passive: false });
  apply(true);
}
