import { state } from '../../../core/state/state.js';
import { renderLayers, drawCollisionBoxes } from './rendering.js';
import { updateArrayPanelIfNeeded, drawObjectTooltips } from '../../items/interaction/index.js';
import { drawQuestHighlights } from '../../quests/render/questHighlighting.js';
import { drawDropZoneHighlights } from '../../quests/interaction/dropZones.js';
import { SCALE } from '../../../core/constants/scale.js';
import { perfFrameStart, perfFrameEnd } from '../../../core/utils/perf.js';

/**
 * Game Loop
 * Haupt-Render-Schleife
 */
let gameLoopRunning = false;
let animationFrameId = null;

// PERFORMANCE OPTIMIZATION: Frame rate limiting (0 = unlimited)
const TARGET_FPS = 0;
const FRAME_TIME = TARGET_FPS > 0 ? 1000 / TARGET_FPS : 0;
let lastFrameTime = 0;
let deltaTime = 0;

export function startGameLoop() {
  if (gameLoopRunning) {
    console.warn('[GameLoop] Already running, skipping duplicate start');
    return;
  }

  gameLoopRunning = true;
  let lastFpsTime = performance.now();
  let frameCount = 0;
  let fps = 0;
  lastFrameTime = performance.now(); // Initialize

  function loop(currentTime) {
    if (!gameLoopRunning) {
      animationFrameId = null;
      return;
    }

    // PERFORMANCE: Frame rate limiting - only render if enough time has passed
    deltaTime = currentTime - lastFrameTime;

    if (FRAME_TIME && deltaTime < FRAME_TIME) {
      // Not enough time passed, skip this frame
      animationFrameId = requestAnimationFrame(loop);
      return;
    }

    // Update last frame time for next iteration
    lastFrameTime = currentTime;

    if (!state.mapData || !state.camera) {
      animationFrameId = requestAnimationFrame(loop);
      return;
    }

    perfFrameStart();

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

    // Drop-Zone Highlighting (für place_item Phasen - LEGACY collision-based)
    if (state.currentDropZones) {
      drawDropZoneHighlights(state.currentDropZones, state.camera);
    }

    if (state.adam) {
      if (!state.isPaused && !state.isEditorFocused) {
        // Pass deltaTime in seconds for frame-independent movement
        // deltaTime is in milliseconds, convert to seconds
        const deltaSeconds = deltaTime / 1000;
        state.adam.update(state.keys, deltaSeconds);
        state.questManager?.updateMovementTutorialProgress?.();
      }
      state.adam.draw(state.ctx);

      if (!state.isPaused) {
        // Array-Panel nur bei Bewegung/Blickrichtungswechsel aktualisieren
        updateArrayPanelIfNeeded();

        // Tooltips f?r nahe Objekte zeichnen
        drawObjectTooltips();
      }
    }

    if (state.sceneTransition) {
      state.sceneTransition.update();
    }

    // Kollisionsobjekte rot umranden (Debug)
    //drawCollisionBoxes(SCALE);

    // Scan-Radius Debug deaktiviert

    // Kamera-Transformation zurücksetzen
    state.camera.reset(state.ctx);

    // FPS anzeigen (Screen Space)
    frameCount += 1;
    const now = performance.now();
    if (now - lastFpsTime >= 1000) {
      fps = Math.round((frameCount * 1000) / (now - lastFpsTime));
      frameCount = 0;
      lastFpsTime = now;
    }
    drawFps(state.ctx, fps);

    if (state.sceneTransition) {
      state.sceneTransition.draw(state.ctx);
    }

    perfFrameEnd(deltaTime);

    animationFrameId = requestAnimationFrame(loop);
  }

  loop();
}

export function stopGameLoop() {
  gameLoopRunning = false;
  if (animationFrameId !== null) {
    cancelAnimationFrame(animationFrameId);
    animationFrameId = null;
  }
}

export function isGameLoopRunning() {
  return gameLoopRunning;
}

function drawFps(ctx, fps) {
  ctx.save();
  ctx.font = '12px sans-serif';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect(10, 10, 70, 20);
  ctx.fillStyle = '#00ff7f';
  ctx.fillText(`FPS: ${fps}`, 16, 24);
  ctx.restore();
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
