import { state } from '../state/state.js';

/**
 * Resize Handler
 * Passt Canvas an Fenstergröße an
 */
let resizeHandler = null;
let orientationHandler = null;

export function setupResize() {
  // Clean up existing handler first
  cleanupResize();

  resizeHandler = handleResize;
  window.addEventListener('resize', resizeHandler);

  // Orientation Change Listener (für Mobile)
  orientationHandler = handleOrientationChange;
  window.addEventListener('orientationchange', orientationHandler);
  // Auch screen.orientation API falls verfügbar
  if (screen.orientation) {
    screen.orientation.addEventListener('change', orientationHandler);
  }

  // Initiales Resize
  handleResize();

  // Initial Orientation Check
  checkOrientation();
}

export function cleanupResize() {
  if (resizeHandler) {
    window.removeEventListener('resize', resizeHandler);
    resizeHandler = null;
  }

  if (orientationHandler) {
    window.removeEventListener('orientationchange', orientationHandler);
    if (screen.orientation) {
      screen.orientation.removeEventListener('change', orientationHandler);
    }
    orientationHandler = null;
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

function handleOrientationChange() {
  // Kurze Verzögerung, damit Browser Zeit hat, Größe anzupassen
  setTimeout(() => {
    handleResize();
    checkOrientation();
  }, 100);
}

function checkOrientation() {
  // Nur auf Mobile-Geräten (max-width: 1023px)
  const isMobile = window.innerWidth <= 1023;
  if (!isMobile) return;

  const portraitWarning = document.getElementById('portrait-warning');
  if (!portraitWarning) return;

  // Check ob Portrait oder Landscape
  const isPortrait = window.innerHeight > window.innerWidth;

  if (isPortrait) {
    // Portrait: Warnung anzeigen
    portraitWarning.classList.remove('hidden');
  } else {
    // Landscape: Warnung verstecken
    portraitWarning.classList.add('hidden');
  }
}
