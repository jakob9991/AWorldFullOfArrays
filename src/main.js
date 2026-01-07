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

async function boot() {
  const canvas = document.getElementById('game-world');

  if (!canvas) return;

  // UI Controls und QuestLog ZUERST initialisieren (vor initWorld!)
  // Grund: initWorld lädt Quests, die bereits das QuestLog UI updaten wollen
  const uiControls = new UIControls();
  state.uiControls = uiControls;

  const uiQuestLog = new QuestLogUI();
  state.uiQuestLog = uiQuestLog;

  // Audio Manager initialisieren
  const audioManager = new AudioManager();
  state.audioManager = audioManager;
  audioManager.initDefaultSounds();
  
  // World State Manager initialisieren
  const worldStateManager = new WorldStateManager();
  state.worldStateManager = worldStateManager;

  // Code Context initialisieren (vor initWorld!)
  const codeContext = new CodeContext();
  state.codeContext = codeContext;

  // Editor initialisieren (vor initWorld, da Quests den Editor brauchen könnten)
  const editor = initEditor('code-editor', '// Schreibe deinen Code hier...');
  state.codeEditor = editor;

  // Code Runner aktivieren
  setupCodeRunner(editor, 'execute-button');

  // Welt initialisieren (lädt Quests, die dann das UI updaten)
  await initWorld(canvas);

}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
