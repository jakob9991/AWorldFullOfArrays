// src/main.js
import { initWorld } from './game/world.js';
import { initEditor } from './logic/editor.js';
import { setupCodeRunner } from './logic/codeRunner.js';


async function boot() {
  const canvas = document.getElementById('game-world');

  if (!canvas) return;

  // Welt initialisieren
  await initWorld(canvas);

  // Editor initialisieren
  const editor = initEditor('code-editor', '// Schreibe deinen Code hier...');
  window.codeEditor = editor;

  // Code Runner aktivieren
  setupCodeRunner(editor, 'execute-button');
}

if (document.readyState === 'loading') {
    
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
