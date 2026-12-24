// Wasabi Wagon entry point: sizes the page, boots the game behind the loading screen, then hands over to the UI.
import '@fontsource/baloo-2/latin-500.css';
import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import '@fontsource/kaisei-decol/latin-700.css';
import { initViewport } from './engine/viewport.js';
import { Loader } from './engine/loader.js';
import { Game } from './game/Game.js';
import { UI } from './ui/UI.js';

initViewport();

async function boot() {
  try {
    // canvas textures draw text, so wait for the rounded font first
    await Promise.race([document.fonts?.load('800 64px "Baloo 2"'), new Promise((r) => setTimeout(r, 1500))]);
    const game = new Game(document.getElementById('game'));
    await game.init((p, t) => Loader.progress(p, t));
    new UI(document.getElementById('ui'), game);
    await Loader.frame();
    Loader.done();
    window.__game = game;
  } catch (e) {
    console.error(e);
    Loader.progress(1, 'Error: ' + (e && e.message ? e.message : e));
  }
}
boot();

// The PWA keeps itself fresh: look for a new version whenever the app comes back to the front, and once the new
// service worker takes over, reload — straight away at home, or after the day's service if one is running.
if ('serviceWorker' in navigator) {
  let reloading = false, pending = false;
  const reload = () => { if (reloading) return; reloading = true; location.reload(); };
  const busy = () => { const m = window.__game?.mode; return m === 'service' || m === 'drive'; };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!navigator.serviceWorker.controller) return;
    if (busy()) pending = true; else reload();
  });
  setInterval(() => { if (pending && !busy()) reload(); }, 2000);
  const check = () => navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  setInterval(check, 30 * 60 * 1000);
}

// The game is played sideways. Installed apps open sideways already; in the browser, ask for it on the first touch
// (where allowed) and otherwise the "turn your phone" card shows while the phone is upright.
addEventListener('pointerdown', () => { try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* not supported */ } }, { once: true });
