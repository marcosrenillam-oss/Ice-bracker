// Drives the loading screen that index.html shows before any script runs.
const el = () => document.getElementById('boot');
export const Loader = {
  progress(p, text) { const b = el(); if (!b) return; b.classList.remove('hide', 'out'); b.querySelector('.bar i').style.width = Math.round(p * 100) + '%'; if (text) b.querySelector('.st').textContent = text; },
  done() { const b = el(); if (!b) return; b.classList.add('out'); setTimeout(() => b.classList.add('hide'), 800); },
  frame() { return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); },
};
