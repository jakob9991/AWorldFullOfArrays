import { state } from '../../../core/state/state.js';

/**
 * Object Detection
 * Erkennt Objekte vor dem Spieler
 */

export function getObjectInFront(playerX, playerY, playerWidth, playerHeight, direction) {
  // direction: 0=rechts, 1=oben, 2=links, 3=unten
  const checkDistance = 50; // Wie weit vor dem Spieler prüfen

  // Nur die Füße des Spielers verwenden (wie bei der Kollision)
  const hitboxHeight = 15; // Höhe der Füße
  const hitboxOffsetY = 35; // Offset zu den Füßen
  const feetY = playerY + hitboxOffsetY; // Y-Position der Füße
  const feetWidth = playerWidth; // Breite bleibt gleich

  // Erstelle ein Rechteck vor den Füßen des Spielers basierend auf Blickrichtung
  let checkRect = {
    x: playerX,
    y: feetY,
    width: feetWidth,
    height: hitboxHeight
  };

  switch (direction) {
    case 0: // rechts
      checkRect.x = playerX + playerWidth;
      checkRect.y = feetY;
      checkRect.width = checkDistance;
      checkRect.height = hitboxHeight;
      break;
    case 1: // oben
      checkRect.x = playerX;
      checkRect.y = feetY - checkDistance;
      checkRect.width = feetWidth;
      checkRect.height = checkDistance;
      break;
    case 2: // links
      checkRect.x = playerX - checkDistance;
      checkRect.y = feetY;
      checkRect.width = checkDistance;
      checkRect.height = hitboxHeight;
      break;
    case 3: // unten
      checkRect.x = playerX;
      checkRect.y = feetY + hitboxHeight;
      checkRect.width = feetWidth;
      checkRect.height = checkDistance;
      break;
  }

  let objects = [];

  // Prüfe AABB (Axis-Aligned Bounding Box) Kollision mit allen interaktiven Objekten
  for (const obj of state.interactiveObjects) {
    if (obj.visible === false) continue;
    // AABB Kollisionserkennung
    const collides = checkRect.x < obj.x + obj.width &&
                     checkRect.x + checkRect.width > obj.x &&
                     checkRect.y < obj.y + obj.height &&
                     checkRect.y + checkRect.height > obj.y;

    if (collides) {
      objects.push(obj);
    }
  }

  // Speichere checkRect global für Debug-Rendering
  window.debugCheckRect = checkRect;

  return objects;
}

export function getNearbyObjects(playerX, playerY, playerWidth, playerHeight, radius = 40) {
  const nearbyObjects = [];
  const playerCenterX = playerX + playerWidth / 2;
  const playerCenterY = playerY + playerHeight / 2;

  for (const obj of state.interactiveObjects) {
    // Nur removable Objekte (einsammelbare Items) anzeigen
    if (!obj.removable) continue;
    if (obj.visible === false) continue;

    const objCenterX = obj.x + obj.width / 2;
    const objCenterY = obj.y + obj.height / 2;

    // Berechne Distanz zwischen Spieler und Objekt
    const dx = playerCenterX - objCenterX;
    const dy = playerCenterY - objCenterY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance <= radius) {
      nearbyObjects.push(obj);
    }
  }

  return nearbyObjects;
}

/**
 * Get all objects with arrays in radius around player (for scanner/code context)
 * @param {number} playerX - Player X position
 * @param {number} playerY - Player Y position
 * @param {number} playerWidth - Player width
 * @param {number} playerHeight - Player height
 * @param {number} radius - Scan radius in pixels (default: 100)
 * @returns {Array} Array of objects with 'items' property
 */
export function getObjectsWithArraysInRadius(playerX, playerY, playerWidth, playerHeight, radius = 100) {
  const objectsWithArrays = [];
  const playerCenterX = playerX + playerWidth / 2;
  const playerCenterY = playerY + playerHeight / 2;

  for (const obj of state.interactiveObjects) {
    if (obj.visible === false) continue;
    // Check if object has id and items properties
    const hasId = obj.properties?.some(p => p.name === 'id');
    const hasItems = obj.properties?.some(p => p.name === 'items');

    if (!hasId || !hasItems) continue;

    const objCenterX = obj.x + obj.width / 2;
    const objCenterY = obj.y + obj.height / 2;

    // Calculate distance between player and object
    const dx = playerCenterX - objCenterX;
    const dy = playerCenterY - objCenterY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance <= radius) {
      objectsWithArrays.push(obj);
    }
  }

  // Store scan radius for debug rendering
  if (state.adam) {
    state.scanRadius = {
      x: playerCenterX,
      y: playerCenterY,
      radius: radius
    };
  }

  return objectsWithArrays;
}
