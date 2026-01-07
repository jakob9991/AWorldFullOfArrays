import { state } from '../../../core/state/state.js';
import { renderLayers, drawCollisionBoxes } from './rendering.js';
import { updateArrayPanelIfNeeded, drawObjectTooltips } from '../../items/interaction/index.js';
import { drawQuestHighlights } from '../../quests/render/questHighlighting.js';
import { drawDropZoneHighlights } from '../../quests/interaction/dropZones.js';
import { SCALE } from '../../../core/constants/scale.js';

/**
 * Game Loop
 * Haupt-Render-Schleife
 */
export function startGameLoop() {
  function loop() {
    if (!state.mapData || !state.camera) return;

    // Background Schwarz
    state.ctx.fillStyle = '#000';
    state.ctx.fillRect(0, 0, state.canvas.width, state.canvas.height);

    // Kamera folgt dem Spieler
    if (state.adam) {
      state.camera.follow(state.adam.x, state.adam.y, state.adam.width, state.adam.height);
    }

    // Kamera-Transformation anwenden
    state.camera.apply(state.ctx);

    renderLayers(state.camera);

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

    // Scan-Radius visualisieren (Debug)
    if (state.scanRadius && state.adam) {
      drawScanRadius(state.scanRadius);
    }

    // Kamera-Transformation zurücksetzen
    state.camera.reset(state.ctx);

    requestAnimationFrame(loop);
  }

  loop();
}


function drawScanRadius(scanRadius) {
  const ctx = state.ctx;

  ctx.save();
  ctx.strokeStyle = 'rgba(99, 102, 241, 0.5)'; // Purple circle
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]); // Dashed line

  ctx.beginPath();
  ctx.arc(scanRadius.x, scanRadius.y, scanRadius.radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([]); // Reset dash
  ctx.restore();
}
