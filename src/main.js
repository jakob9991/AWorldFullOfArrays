// src/main.js
import { initWorld } from './game/world.js';
import { initEditor } from './logic/editor.js';
import { setupCodeRunner } from './logic/codeRunner.js';
import { UIControls } from './ui/UIControls.js';
import { state } from './game/state/state.js';

async function boot() {
  const canvas = document.getElementById('game-world');

  if (!canvas) return;

  // Welt initialisieren
  await initWorld(canvas);

  // Editor initialisieren
  const editor = initEditor('code-editor', '// Schreibe deinen Code hier...');
  state.codeEditor = editor;

  // Code Runner aktivieren
  setupCodeRunner(editor, 'execute-button');

  // UI Controls initialisieren (Terminal, Modals, Keyboard shortcuts)
  const uiControls = new UIControls();
  state.uiControls = uiControls;

  console.log('[Main] Boot complete');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
