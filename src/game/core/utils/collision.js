import { state } from '../state/state.js';
import { perfCountCollisionRects } from './perf.js';
import { querySpatialGrid } from './spatialIndex.js';

/**
 * Collision Utilities
 * Hilfsfunktionen für Kollisionserkennung
 */

/**
 * Prüft ob eine Position mit einem Kollisions-Rechteck kollidiert
 */
export function checkWallCollision(x, y, width, height) {
  const collisionRectCandidates = state.collisionGrid
    ? querySpatialGrid(state.collisionGrid, { x, y, width, height })
    : state.collisionRects;

  for (const rect of collisionRectCandidates) {
    perfCountCollisionRects();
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
