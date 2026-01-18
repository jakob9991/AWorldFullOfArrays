/**
 * UI Highlighting System (Goldener Rahmen ohne Overlay)
 * Highlightet UI-Elemente mit pulsierendem goldenen Rahmen
 */

class UIHighlightingSystem {
  constructor() {
    this.isActive = false;
    this.currentTarget = null;
    this.onComplete = null;
    this.overlay = null;
    this.dialogueTarget = null;
  }

  /**
   * Zeigt Highlight auf ein UI-Element (nur goldener Rahmen, kein Overlay)
   * @param {string} selector - CSS-Selector des Elements
   * @param {Object} options - Optionen
   * @param {boolean} options.pulse - Pulsierender Rahmen (default: true)
   * @param {Function} options.onComplete - Callback wenn Highlight entfernt wird
   */
  showSpotlight(selector, options = {}) {
    const { pulse = true, onComplete = null } = options;

    this.onComplete = onComplete;

    // Altes Target zuruecksetzen
    if (this.currentTarget) {
      this.resetTarget(this.currentTarget);
    }
    const dialogueUI = document.getElementById('dialogue-box');
    const element = document.querySelector(selector);
    if (!element) {
      console.warn(`UIHighlighting: Element not found: ${selector}`);
      this.currentTarget = null;
      this.isActive = false;
      return false;
    }

    // Neues Target setzen
    this.currentTarget = element;

    // Overlay anzeigen
    this.ensureOverlay(element);

    // Goldener Rahmen hinzufuegen
    element.classList.add('spotlight-target');
    if (dialogueUI) {
      dialogueUI.classList.add('spotlight-target');
      this.dialogueTarget = dialogueUI;
    }
    if (pulse) {
      element.classList.add('spotlight-pulse');
    }

    this.isActive = true;

    return true;
  }

  /**
   * Versteckt das Highlight
   */
  hideSpotlight() {
    if (!this.isActive) return;

    if (this.currentTarget) {
      this.resetTarget(this.currentTarget);
      this.currentTarget = null;
    }
    if (this.dialogueTarget) {
      this.resetTarget(this.dialogueTarget);
      this.dialogueTarget = null;
    }

    this.removeOverlay();
    this.isActive = false;

    if (this.onComplete) {
      this.onComplete();
      this.onComplete = null;
    }
  }

  /**
   * Target zurücksetzen
   */
  resetTarget(element) {
    element.classList.remove('spotlight-target', 'spotlight-pulse');
  }

  ensureOverlay(targetElement) {
    const host = (targetElement && targetElement.parentElement) || document.body;

    if (this.overlay) {
      if (this.overlay.parentElement !== host) {
        host.insertBefore(this.overlay, host.firstChild);
      }
      return;
    }

    this.overlay = document.createElement('div');
    this.overlay.className = 'spotlight-overlay';
    host.insertBefore(this.overlay, host.firstChild);
  }

  removeOverlay() {
    if (!this.overlay) return;
    this.overlay.remove();
    this.overlay = null;
  }

  /**
   * Status abfragen
   */
  isSpotlightActive() {
    return this.isActive;
  }

  /**
   * Aktuelles Target abrufen
   */
  getCurrentTarget() {
    return this.currentTarget;
  }
}

// Singleton-Instanz
export const UIHighlighting = new UIHighlightingSystem();

// Globale Hilfsfunktionen
export function showSpotlight(selector, options) {
  return UIHighlighting.showSpotlight(selector, options);
}

export function hideSpotlight() {
  return UIHighlighting.hideSpotlight();
}

export function isSpotlightActive() {
  return UIHighlighting.isSpotlightActive();
}



