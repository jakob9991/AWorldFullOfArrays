import { state } from "../state/state.js";
import { handleInteraction, placeFirstInventoryItem } from "../world/interaction/index.js";

export function setupKeyboard() {
  console.log('[setupKeyboard] Keyboard setup initialized');
  let lastEnterTime = 0;
  const doubleEnterWindow = 350; // ms

  window.addEventListener('keydown', (e) => {
    state.keys[e.key] = true;

    // E oder Enter für Interaktion mit Objekten
    if ((e.key === 'e' || e.key === 'E' || e.key === 'Enter') && !state.isEditorFocused) {
      //console.log('[setupKeyboard] Interaction key pressed:', e.key, 'isEditorFocused:', state.isEditorFocused);
      const now = Date.now();
      const isDoubleEnter = e.key === 'Enter' && (now - lastEnterTime < doubleEnterWindow);
      lastEnterTime = now;

      if (isDoubleEnter) {
        placeFirstInventoryItem();
        return;
      }

      handleInteraction();
    }
  });
  window.addEventListener('keyup', (e) => {
    state.keys[e.key] = false;
  });
}