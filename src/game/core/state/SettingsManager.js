const STORAGE_KEY = 'settings_v1';

const DEFAULT_SETTINGS = {
  masterVolume: 80,
  musicVolume: 60,
  sfxVolume: 100,
  textSpeed: 'normal',
  screenShake: true,
  scanlines: true,
  autoAdvanceDialogue: false
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export class SettingsManager {
  constructor() {
    this.state = { ...DEFAULT_SETTINGS };
    this.load();
  }

  load() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      this.state = { ...DEFAULT_SETTINGS, ...parsed };
    } catch (err) {
      console.warn('[SettingsManager] Failed to parse settings:', err);
    }
  }

  save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
  }

  getState() {
    return { ...this.state };
  }

  setVolume(key, value) {
    if (!['masterVolume', 'musicVolume', 'sfxVolume'].includes(key)) return;
    this.state[key] = clamp(Number(value) || 0, 0, 100);
    this.save();
  }

  setTextSpeed(value) {
    if (!['slow', 'normal', 'fast'].includes(value)) return;
    this.state.textSpeed = value;
    this.save();
  }

  setToggle(key, value) {
    if (!['screenShake', 'scanlines'].includes(key)) return;
    this.state[key] = Boolean(value);
    this.save();
  }

  setAutoAdvanceDialogue(value) {
    this.state.autoAdvanceDialogue = Boolean(value);
    this.save();
  }

  getTypingSpeedMs() {
    switch (this.state.textSpeed) {
      case 'slow':
        return 60;
      case 'fast':
        return 15;
      default:
        return 30;
    }
  }
}
