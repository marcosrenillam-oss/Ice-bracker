// Controls the loading screen defined in index.html (it is visible before any JavaScript loads).
const TIPS = {
  es: [
    'Mantén pulsado ⛏ para picar. El hielo se agrieta antes de romperse.',
    'Busca destellos dorados en la nieve: hay hallazgos enterrados.',
    'Las máquinas siguen produciendo aunque cierres el juego.',
    'Conecta máquinas con cintas para crear cadenas de producción.',
    'La excavadora y la perforadora abren túneles enormes.',
    'Las expediciones pueden traer piezas únicas para el museo.',
    'Algo enorme está enterrado bajo el glaciar…',
  ],
  en: [
    'Hold ⛏ to mine. Ice cracks before it breaks.',
    'Look for golden glints in the snow: finds are buried there.',
    'Machines keep producing even while the game is closed.',
    'Link machines with conveyors to build production chains.',
    'The excavator and drill rig carve huge tunnels.',
    'Expeditions can bring unique pieces for the museum.',
    'Something enormous is buried beneath the glacier…',
  ],
};
const STEPS = {
  es: { tex: 'Preparando texturas', sky: 'Pintando la aurora', icons: 'Tallando cristales', save: 'Leyendo tu partida', world: 'Generando el mundo helado', base: 'Encendiendo la base', ready: '¡Listo!', travel: 'Viajando', new: 'Preparando una nueva expedición', tag: 'EXPLORA · ROMPE · CONSTRUYE · DESCUBRE' },
  en: { tex: 'Preparing textures', sky: 'Painting the aurora', icons: 'Carving crystals', save: 'Reading your save', world: 'Generating the frozen world', base: 'Powering up the base', ready: 'Ready!', travel: 'Travelling', new: 'Preparing a new expedition', tag: 'EXPLORE · BREAK · BUILD · DISCOVER' },
};

class LoaderCtl {
  constructor() {
    this.el = document.getElementById('boot');
    this.lang = (navigator.language || 'es').toLowerCase().startsWith('en') ? 'en' : 'es';
    this.tipI = Math.floor(Math.random() * 7);
    this.timer = null;
  }
  setLang(l) { this.lang = l === 'en' ? 'en' : 'es'; if (this.el) this.el.querySelector('.tag').textContent = STEPS[this.lang].tag; }
  q(s) { return this.el && this.el.querySelector(s); }
  rotateTips() {
    clearInterval(this.timer);
    const tips = TIPS[this.lang];
    const show = () => { const t = this.q('.tip'); if (!t) return; t.style.opacity = 0; setTimeout(() => { t.textContent = '💡 ' + tips[this.tipI++ % tips.length]; t.style.opacity = 1; }, 300); };
    show();
    this.timer = setInterval(show, 3800);
  }
  // Determinate progress for boot.
  progress(p, step) {
    if (!this.el) return;
    this.el.classList.remove('hide', 'out', 'busy');
    this.q('.bar i').style.width = Math.round(p * 100) + '%';
    this.q('.pc').textContent = Math.round(p * 100) + '%';
    if (step) this.q('.st').textContent = STEPS[this.lang][step] || step;
    if (!this.timer) this.rotateTips();
  }
  // Indeterminate loading (travel, new game).
  busy(text) {
    if (!this.el) return;
    this.el.classList.remove('hide', 'out');
    this.el.classList.add('busy');
    this.q('.st').textContent = text;
    this.q('.pc').textContent = '';
    this.rotateTips();
  }
  done() {
    if (!this.el) return;
    clearInterval(this.timer); this.timer = null;
    this.el.classList.add('out');
    setTimeout(() => { if (this.el.classList.contains('out')) this.el.classList.add('hide'); }, 650);
  }
  // Let the browser paint the loader between heavy synchronous steps.
  frame() { return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); }
}
export const Loader = new LoaderCtl();
