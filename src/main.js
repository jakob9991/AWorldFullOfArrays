// src/main.js
import { initWorld } from './game/world.js';
import { initEditor } from './logic/editor.js';
import { setupCodeRunner } from './logic/codeRunner.js';
import { state } from './game/state/state.js';
function setupTerminalToggle() {
  const toggleBtn = document.getElementById('editor-toggle');
  const closeBtn = document.getElementById('close-editor');
  const editorContainer = document.getElementById('editor-container');

  if (!toggleBtn || !editorContainer) {
    console.error('Terminal toggle elements not found');
    return;
  }

  // Toggle Button - Öffnet/Schließt das Terminal
  toggleBtn.addEventListener('click', () => {
    editorContainer.classList.toggle('closed');
    console.log('[Terminal] Toggled, closed:', editorContainer.classList.contains('closed'));
  });

  // Close Button - Schließt das Terminal
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      editorContainer.classList.add('closed');
      console.log('[Terminal] Closed');
    });
  }

  // ESC Key - Schließt das Terminal
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !editorContainer.classList.contains('closed')) {
      editorContainer.classList.add('closed');
      console.log('[Terminal] Closed via ESC');
    }
  });


  console.log('[Terminal] Initialized and opened');
}

function setupDebugReset() {
  const resetBtn = document.getElementById('debug-reset');

  if (!resetBtn) {
    console.warn('[Debug] Reset button not found');
    return;
  }

  resetBtn.addEventListener('click', () => {
    const confirmed = confirm('⚠️ WARNUNG: Dies löscht deinen gesamten Spielfortschritt!\n\nMöchtest du wirklich fortfahren?');

    if (confirmed) {
      // Lösche alle Quest-bezogenen LocalStorage Keys
      const keysToRemove = [];

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        // Lösche alle Keys die mit 'questProgress_' oder 'levelIndex' beginnen
        if (key && (key.startsWith('questProgress_') || key === 'levelIndex')) {
          keysToRemove.push(key);
        }
      }

      keysToRemove.forEach(key => localStorage.removeItem(key));

      console.log(`[Debug] ${keysToRemove.length} LocalStorage Keys gelöscht:`, keysToRemove);

      // Seite neu laden
      alert('✅ Fortschritt wurde zurückgesetzt!\nDie Seite wird neu geladen...');
      window.location.reload();
    } else {
      console.log('[Debug] Reset abgebrochen');
    }
  });

  console.log('[Debug] Reset button initialized');
}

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

  // Terminal Toggle einrichten
  setupTerminalToggle();

  // Debug Reset Button einrichten
  setupDebugReset();
}

if (document.readyState === 'loading') {
    
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
