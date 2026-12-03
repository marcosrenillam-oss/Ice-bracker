// Wasabi Wagon entry point: sizes the page, boots the game behind the loading screen, then hands over to the UI.
import '@fontsource/baloo-2/latin-500.css';
import '@fontsource/baloo-2/latin-600.css';
import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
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
