import './ui/style.css';
import { Game } from './core/Game.js';
import { initViewport } from './util/viewport.js';

initViewport();

const game = new Game();
game.boot().catch((e) => {
  console.error(e);
  const el = document.createElement('pre');
  el.style.cssText = 'position:fixed;inset:20px;color:#fff;background:#0c1d38;padding:16px;z-index:999;white-space:pre-wrap;font:12px monospace;overflow:auto';
  el.textContent = 'ICE BREAKER failed to start:\n' + (e && e.stack ? e.stack : e);
  document.body.appendChild(el);
});
