import { state } from '../state/state.js';

/**
 * Collision Utilities
 * Hilfsfunktionen für Kollisionserkennung
 */

/**
 * Prüft ob eine Position mit einem Kollisions-Rechteck kollidiert
 */
export function checkWallCollision(x, y, width, height) {
  for (const rect of state.collisionRects) {
    // AABB Collision Check
    if (x < rect.x + rect.width &&
      x + width > rect.x &&
      y < rect.y + rect.height &&
      y + height > rect.y) {

      return true;
    }
  }
  return false;
}
