// ABISAL entry point: sizes the page, boots the game behind the loading screen, then hands over to the UI.
import '@fontsource/exo-2/600.css';
import '@fontsource/exo-2/700.css';
import '@fontsource/exo-2/800.css';
import { initViewport } from './engine/viewport.js';
import { Loader } from './engine/loader.js';
import { Game } from './game/Game.js';
import { UI } from './ui/UI.js';

initViewport();

async function boot() {
  try {
    const game = new Game(document.getElementById('game'));
    await game.init((p, t) => Loader.progress(p, t));
    new UI(document.getElementById('ui'), game);
    await Loader.frame();
    Loader.done();
  } catch (e) {
    console.error(e);
    Loader.progress(1, 'ERROR: ' + (e && e.message ? e.message : e));
  }
}
boot();
