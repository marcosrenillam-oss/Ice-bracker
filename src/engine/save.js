// Local saves (localStorage) with a backup copy; settings stored separately.
const KEY = 'wasabi.save.v1', BAK = 'wasabi.save.bak', SET = 'wasabi.settings';
export function loadSave() {
  for (const k of [KEY, BAK]) { try { const s = JSON.parse(localStorage.getItem(k)); if (s && s.v === 1) return s; } catch { /* next */ } }
  return null;
}
export function writeSave(s) {
  try { const prev = localStorage.getItem(KEY); if (prev) localStorage.setItem(BAK, prev); localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; }
}
export function wipeSave() { try { localStorage.removeItem(KEY); localStorage.removeItem(BAK); } catch { /* ignore */ } }
export const DEFAULT_SETTINGS = { sound: 0.8, music: 0.5, quality: 'auto', vibrate: true, coop: false, look: 'ukiyo', lookAsked: false, guides: 'learn' };
export function loadSettings() { try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SET) || '{}') }; } catch { return { ...DEFAULT_SETTINGS }; } }
export function saveSettings(s) { try { localStorage.setItem(SET, JSON.stringify(s)); } catch { /* ignore */ } }
