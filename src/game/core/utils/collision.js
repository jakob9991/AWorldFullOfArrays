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
  if (Array.isArray(state.interactiveObjects)) {
    const tileW = state.mapData?.tilewidth || 32;
    const tileH = state.mapData?.tileheight || 32;
    for (const obj of state.interactiveObjects) {
      if (!obj || obj.visible === false || !obj.removable) continue;
      if (obj.parentObject) continue;
      const objW = obj.width || tileW;
      const objH = obj.height || tileH;
      if (x < obj.x + objW &&
        x + width > obj.x &&
        y < obj.y + objH &&
        y + height > obj.y) {
        return true;
      }
    }
  }
  return false;
}
