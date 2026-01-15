// src/main.js
import { initWorld } from './game/core/world.js';
import { initEditor } from './game/features/code/ui/editor.js';
import { setupCodeRunner } from './game/features/code/systems/codeRunner.js';
import { UIControls } from './ui/UIControls.js';
import { state } from './game/core/state/state.js';
import { QuestLogUI } from './ui/QuestLogUI.js';
import { AudioManager } from './game/core/systems/AudioManager.js';
import { WorldStateManager } from './game/core/state/WorldStateManager.js';
import { CodeContext } from './game/features/code/systems/CodeContext.js';
import { initPerfControls } from './game/core/utils/perf.js';
import { SaveManager } from './game/core/state/SaveManager.js';
import { SettingsManager } from './game/core/state/SettingsManager.js';

async function boot() {
  try {
    const canvas = document.getElementById('game-world');

    if (!canvas) {
      console.error('[Boot] Canvas element not found');
      showErrorMessage('Spiel konnte nicht geladen werden: Canvas nicht gefunden');
      return;
    }


    if (!state.settingsManager) {
      state.settingsManager = new SettingsManager();
    }

    const uiControls = new UIControls();
    state.uiControls = uiControls;

    const uiQuestLog = new QuestLogUI();
    state.uiQuestLog = uiQuestLog;

    // Audio Manager initialisieren
    const audioManager = new AudioManager();
    state.audioManager = audioManager;
    audioManager.initDefaultSounds();
    applySettingsToAudio();

    // World State Manager initialisieren
    const worldStateManager = new WorldStateManager();
    state.worldStateManager = worldStateManager;

    // Code Context initialisieren
    const codeContext = new CodeContext();
    state.codeContext = codeContext;
    SaveManager.ensureActiveSlot();

    // Editor initialisieren (vor initWorld, da Quests den Editor brauchen könnten)
    const editor = initEditor('code-editor', '// Schreibe deinen Code hier...');
    state.codeEditor = editor;

    // Code Runner aktivieren
    setupCodeRunner(editor, 'execute-button');
    initPerfControls();

    // Welt initialisieren (lädt Quests, die dann das UI updaten)
    await initWorld(canvas);

  } catch (error) {
    console.error('[Boot] Fatal error during initialization:', error);
    showErrorMessage(`Spiel konnte nicht gestartet werden: ${error.message}`);
  }
}

function applySettingsToAudio() {
  const settings = state.settingsManager?.getState?.();
  if (!settings || !state.audioManager) return;
  const master = (settings.masterVolume || 0) / 100;
  const music = (settings.musicVolume || 0) / 100;
  const sfx = (settings.sfxVolume || 0) / 100;
  state.audioManager.setMasterVolume(master);
  state.audioManager.setMusicVolume(music);
  state.audioManager.setSfxVolume(sfx);
}

function showErrorMessage(message) {
  const errorDiv = document.createElement('div');
  errorDiv.style.cssText = `
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: #ff4444;
    color: white;
    padding: 20px;
    border-radius: 8px;
    font-family: 'Inter', sans-serif;
    font-size: 16px;
    z-index: 10000;
    max-width: 500px;
    text-align: center;
    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.3);
  `;
  errorDiv.textContent = message;
  document.body.appendChild(errorDiv);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
