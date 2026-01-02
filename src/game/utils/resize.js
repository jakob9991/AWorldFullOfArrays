import { state } from '../state/state.js';

/**
 * Resize Handler
 * Passt Canvas an Fenstergröße an
 */
export function setupResize() {
  window.addEventListener('resize', handleResize);

  // Initiales Resize
  handleResize();
}

function handleResize() {
  state.canvas.width = window.innerWidth;
  state.canvas.height = window.innerHeight;

  if (state.camera) {
    state.camera.updateViewportSize(state.canvas.width, state.canvas.height);
  }
}
