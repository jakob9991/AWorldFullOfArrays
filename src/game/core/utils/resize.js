import { state } from '../state/state.js';

/**
 * Resize Handler
 * Passt Canvas an Fenstergröße an
 */
let resizeHandler = null;

export function setupResize() {
  // Clean up existing handler first
  cleanupResize();

  resizeHandler = handleResize;
  window.addEventListener('resize', resizeHandler);

  // Initiales Resize
  handleResize();
}

export function cleanupResize() {
  if (resizeHandler) {
    window.removeEventListener('resize', resizeHandler);
    resizeHandler = null;
  }
}

function handleResize() {
  state.canvas.width = window.innerWidth;
  state.canvas.height = window.innerHeight;
  if (state.ctx) {
    state.ctx.imageSmoothingEnabled = false;
  }

  if (state.camera) {
    state.camera.updateViewportSize(state.canvas.width, state.canvas.height);
  }
}
