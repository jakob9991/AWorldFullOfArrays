import { state } from '../../../core/state/state.js';
import { SCALE } from '../../../core/constants/scale.js';

/**
 * Drop Zone System
 * Berechnet und rendert Drop-Zonen für Items neben Möbelstücken
 */

const TILE_SIZE = 16 * SCALE; // Tile-Größe in Pixeln

/**
 * Berechnet die Drop-Zonen neben einem Möbelstück
 * @param {string} furnitureObjectId - Die objectId des Möbelstücks
 * @returns {Array} Array von Drop-Zone Rechtecken {x, y, width, height}
 */
export function calculateDropZonesForFurniture(furnitureObjectId) {
  // Finde das Möbelstück
  const furniture = state.interactiveObjects.find(obj => obj.objectId === furnitureObjectId);

  if (!furniture) {
    console.warn(`[DropZones] Furniture not found: ${furnitureObjectId}`);
    return [];
  }

  const zones = [];

  // Berechne Tiles links und rechts vom Möbelstück
  const furnitureLeft = furniture.x;
  const furnitureRight = furniture.x + furniture.width;
  const furnitureTop = furniture.y;
  const furnitureBottom = furniture.y + furniture.height;

  // Linke Drop-Zone (1 Tile breit, gleiche Höhe wie Möbelstück)
  zones.push({
    x: furnitureLeft - TILE_SIZE,
    y: furnitureTop,
    width: TILE_SIZE,
    height: furniture.height
  });

  // Rechte Drop-Zone
  zones.push({
    x: furnitureRight,
    y: furnitureTop,
    width: TILE_SIZE,
    height: furniture.height
  });

  return zones;
}

/**
 * Prüft ob der Spieler auf einer Drop-Zone steht
 * @param {Array} dropZones - Array von Drop-Zone Rechtecken
 * @returns {Object|null} Die Drop-Zone auf der der Spieler steht, oder null
 */
export function getPlayerDropZone(dropZones) {
  if (!state.adam || !dropZones || dropZones.length === 0) return null;

  const playerCenterX = state.adam.x + state.adam.width / 2;
  const playerCenterY = state.adam.y + state.adam.height / 2;

  for (const zone of dropZones) {
    if (
      playerCenterX >= zone.x &&
      playerCenterX <= zone.x + zone.width &&
      playerCenterY >= zone.y &&
      playerCenterY <= zone.y + zone.height
    ) {
      return zone;
    }
  }

  return null;
}

/**
 * Rendert Drop-Zone Highlights
 * @param {Array} dropZones - Array von Drop-Zone Rechtecken
 * @param {Object} camera - Camera Manager
 */
export function drawDropZoneHighlights(dropZones, camera) {
  if (!dropZones || dropZones.length === 0) return;

  const time = Date.now() / 1000;
  const pulse = 0.5 + Math.sin(time * 3) * 0.5; // Pulsiert zwischen 0.0 und 1.0

  dropZones.forEach(zone => {
    // Nur rendern wenn im Sichtbereich
    if (!camera.isInView(zone.x, zone.y, zone.width, zone.height)) return;

    state.ctx.save();

    // Halbtransparente grüne Box
    state.ctx.fillStyle = `rgba(0, 255, 100, ${0.2 * pulse})`;
    state.ctx.fillRect(zone.x, zone.y, zone.width, zone.height);

    // Grüner pulsierender Rahmen
    state.ctx.strokeStyle = `rgba(0, 255, 100, ${0.8 * pulse})`;
    state.ctx.lineWidth = 3;
    state.ctx.strokeRect(zone.x, zone.y, zone.width, zone.height);

    state.ctx.restore();
  });
}
