// Reliable viewport sizing for iOS Safari / home-screen apps. Safari reports stale sizes during
// rotation and when its toolbars collapse, and may scroll the fixed page, leaving a gap at the bottom.
// We measure the *visual* viewport, pin the page at the top and re-measure until the size settles.
let listeners = [];
let last = '';

export function viewportSize() {
  const vv = window.visualViewport;
  const w = Math.round(vv ? vv.width : window.innerWidth);
  const h = Math.round(vv ? vv.height : window.innerHeight);
  return { w: Math.max(1, w), h: Math.max(1, h) };
}

function apply(force) {
  window.scrollTo(0, 0);
  if (document.scrollingElement) document.scrollingElement.scrollTop = 0;
  const { w, h } = viewportSize();
  const key = w + 'x' + h;
  if (!force && key === last) return;
  last = key;
  const r = document.documentElement.style;
  r.setProperty('--app-w', w + 'px');
  r.setProperty('--app-h', h + 'px');
  for (const fn of listeners) fn(w, h);
}

// Re-check several times: iOS settles the final size up to ~0.5 s after a rotation.
function burst() {
  apply(false);
  requestAnimationFrame(() => apply(false));
  for (const t of [120, 300, 600, 1000]) setTimeout(() => apply(false), t);
}

export function onViewportChange(fn) {
  listeners.push(fn);
  fn(viewportSize().w, viewportSize().h);
}

export function initViewport() {
  window.addEventListener('resize', burst);
  window.addEventListener('orientationchange', burst);
  window.addEventListener('pageshow', burst);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) burst(); });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', burst);
    window.visualViewport.addEventListener('scroll', () => apply(false));
  }
  // the page itself must never scroll
  window.addEventListener('scroll', () => { if (window.scrollY || window.scrollX) window.scrollTo(0, 0); }, { passive: true });
  apply(true);
}
