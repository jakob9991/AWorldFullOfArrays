import { state } from '../state/state.js';
import { renderLayers, drawCollisionBoxes } from './rendering.js';
import { updateArrayPanelIfNeeded, drawObjectTooltips } from './interaction/index.js';
import { drawQuestHighlights } from './questHighlighting.js';
import { drawDropZoneHighlights } from './dropZones.js';
import { drawPlacedItems } from './placedItemsRenderer.js';
import { SCALE } from '../constants/scale.js';

/**
 * Game Loop
 * Haupt-Render-Schleife
 */
export function startGameLoop(layerConfig) {
  function loop() {
    if (!state.mapData || !state.camera) return;

    // Schwarzer Hintergrund, damit Bereiche außerhalb der Map sauber "schwarz" sind
    state.ctx.fillStyle = '#000';
    state.ctx.fillRect(0, 0, state.canvas.width, state.canvas.height);

    // Kamera folgt dem Spieler
    if (state.adam) {
      state.camera.follow(state.adam.x, state.adam.y, state.adam.width, state.adam.height);
    }

    // Kamera-Transformation anwenden
    state.camera.apply(state.ctx);

    renderLayers(layerConfig, state.camera);

    // Platzierte Items rendern (nach dem Map-Rendering)
    drawPlacedItems(state.camera);

    // Quest-Objekt Highlighting (VOR dem Spieler, damit es hinter ihm ist)
    drawQuestHighlights(state.camera);

    // Drop-Zone Highlighting (für place_item Phasen)
    if (state.currentDropZones) {
      drawDropZoneHighlights(state.currentDropZones, state.camera);
    }

    if (state.adam) {
      if (!state.isEditorFocused) {
        state.adam.update(state.keys);
      }
      state.adam.draw(state.ctx);

      // Array-Panel nur bei Bewegung/Blickrichtungswechsel aktualisieren
      updateArrayPanelIfNeeded();

      // Tooltips für nahe Objekte zeichnen
      drawObjectTooltips();
    }

    // Kollisionsobjekte rot umranden (Debug)
    //drawCollisionBoxes(SCALE);

    // Kamera-Transformation zurücksetzen
    state.camera.reset(state.ctx);

    requestAnimationFrame(loop);
  }

  loop();
}
