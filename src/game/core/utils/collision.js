import { state } from '../state/state.js';
import { perfCountCollisionRects, perfCountCollisionObjects } from './perf.js';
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
  if (Array.isArray(state.interactiveObjects)) {
    const tileW = state.mapData?.tilewidth || 32;
    const tileH = state.mapData?.tileheight || 32;
    const objectCandidates = state.interactiveGrid
      ? querySpatialGrid(state.interactiveGrid, { x, y, width, height })
      : state.interactiveObjects;
    for (const obj of objectCandidates) {
      if (!obj || obj.visible === false || !obj.removable) continue;
      if (obj.parentObject) continue;
      const hasCollide = obj.properties?.find(p => p.name === 'collide')?.value;
      if (hasCollide !== true && hasCollide !== 'true') continue;
      perfCountCollisionObjects();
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
