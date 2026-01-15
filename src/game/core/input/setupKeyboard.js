import { state } from "../state/state.js";
import { handleInteraction, placeFirstInventoryItem } from "../../features/items/interaction/index.js";

let keydownHandler = null;
let keyupHandler = null;

export function setupKeyboard() {
  // Clean up existing handlers first
  cleanupKeyboard();

  let lastEnterTime = 0;
  const doubleEnterWindow = 350; // ms

  keydownHandler = (e) => {
    if (state.isPaused) return;
    state.keys[e.key] = true;

    // E oder Enter für Interaktion mit Objekten
    if ((e.key === 'e' || e.key === 'E' || e.key === 'Enter') && !state.isEditorFocused) {
      const now = Date.now();
      const isDoubleEnter = e.key === 'Enter' && (now - lastEnterTime < doubleEnterWindow);
      lastEnterTime = now;

      if (isDoubleEnter) {
        placeFirstInventoryItem();
        return;
      }

      handleInteraction();
    }
  };

  keyupHandler = (e) => {
    if (state.isPaused) return;
    state.keys[e.key] = false;
  };

  window.addEventListener('keydown', keydownHandler);
  window.addEventListener('keyup', keyupHandler);
}

export function cleanupKeyboard() {
  if (keydownHandler) {
    window.removeEventListener('keydown', keydownHandler);
    keydownHandler = null;
  }

  if (keyupHandler) {
    window.removeEventListener('keyup', keyupHandler);
    keyupHandler = null;
  }
}
