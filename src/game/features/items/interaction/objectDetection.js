import { state } from '../../../core/state/state.js';
import { perfCountObjectsScanned } from '../../../core/utils/perf.js';
import { querySpatialGrid } from '../../../core/utils/spatialIndex.js';

/**
 * Object Detection
 * Erkennt Objekte vor dem Spieler
 */

/**
 * PERFORMANCE OPTIMIZATION: Single-pass object detection
 * Consolidates 3 separate scans into 1 pass through interactive objects
 * Returns all three detection results at once
 */
export function scanNearbyObjects(playerX, playerY, playerWidth, playerHeight, direction, nearbyRadius = 40, arrayRadius = 100, directionalBonus = 20) {
  const results = {
    inFront: [],
    nearbyItems: [],
    objectsWithArrays: []
  };

  const playerCenterX = playerX + playerWidth / 2;
  const playerCenterY = playerY + playerHeight / 2;
  const maxRadius = Math.max(nearbyRadius, arrayRadius) + directionalBonus;
  const scanBounds = {
    x: playerCenterX - maxRadius,
    y: playerCenterY - maxRadius,
    width: maxRadius * 2,
    height: maxRadius * 2
  };
  const candidates = state.interactiveGrid
    ? querySpatialGrid(state.interactiveGrid, scanBounds)
    : state.interactiveObjects;

  // Setup check rectangle for "in front" detection
  const checkDistance = 50;
  const hitboxHeight = 15;
  const hitboxOffsetY = 35;
  const feetY = playerY + hitboxOffsetY;
  const feetWidth = playerWidth;

  let checkRect = { x: playerX, y: feetY, width: feetWidth, height: hitboxHeight };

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

  // PERFORMANCE: Single pass through all objects, checking all conditions
  for (const obj of candidates) {
    if (obj.visible === false) continue;
    perfCountObjectsScanned();

    // Calculate once for all distance-based checks
    const objCenterX = obj.x + obj.width / 2;
    const objCenterY = obj.y + obj.height / 2;
    const dx = objCenterX - playerCenterX;
    const dy = objCenterY - playerCenterY;
    const distanceSquared = dx * dx + dy * dy; // Avoid Math.sqrt for now

    // Check directional bonus once
    let isInLookingDirection = false;
    switch (direction) {
      case 0: isInLookingDirection = dx > 0; break;
      case 1: isInLookingDirection = dy < 0; break;
      case 2: isInLookingDirection = dx < 0; break;
      case 3: isInLookingDirection = dy > 0; break;
    }

    // CHECK 1: Object in front (AABB collision)
    const collides = checkRect.x < obj.x + obj.width &&
                     checkRect.x + checkRect.width > obj.x &&
                     checkRect.y < obj.y + obj.height &&
                     checkRect.y + checkRect.height > obj.y;

    if (collides) {
      results.inFront.push(obj);
    }

    // CHECK 2: Nearby removable items (radius check)
    if (obj.removable) {
      const effectiveNearbyRadius = nearbyRadius + (isInLookingDirection ? directionalBonus : 0);
      const effectiveRadiusSquared = effectiveNearbyRadius * effectiveNearbyRadius;

      if (distanceSquared <= effectiveRadiusSquared) {
        results.nearbyItems.push(obj);
      }
    }

    // CHECK 3: Objects with arrays (furniture with items)
    // Use cached flag from ObjectIndex rebuild
    if (obj._hasArrays) {
      const effectiveArrayRadius = arrayRadius + (isInLookingDirection ? directionalBonus : 0);
      const effectiveRadiusSquared = effectiveArrayRadius * effectiveArrayRadius;

      if (distanceSquared <= effectiveRadiusSquared) {
        results.objectsWithArrays.push(obj);
      }
    }
  }

  // Store scan radius for debug rendering
  if (state.adam) {
    state.scanRadius = {
      x: playerCenterX,
      y: playerCenterY,
      radius: arrayRadius,
      direction: direction,
      directionalBonus: directionalBonus
    };
  }

  // Store checkRect for debug rendering
  window.debugCheckRect = checkRect;

  return results;
}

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
  const candidates = state.interactiveGrid
    ? querySpatialGrid(state.interactiveGrid, checkRect)
    : state.interactiveObjects;

  for (const obj of candidates) {
    if (obj.visible === false) continue;
    perfCountObjectsScanned();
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

export function getNearbyObjects(playerX, playerY, playerWidth, playerHeight, radius = 40, direction = 3, directionalBonus = 20) {
  const nearbyObjects = [];
  const playerCenterX = playerX + playerWidth / 2;
  const playerCenterY = playerY + playerHeight / 2;
  const maxRadius = radius + directionalBonus;
  const scanBounds = {
    x: playerCenterX - maxRadius,
    y: playerCenterY - maxRadius,
    width: maxRadius * 2,
    height: maxRadius * 2
  };
  const candidates = state.interactiveGrid
    ? querySpatialGrid(state.interactiveGrid, scanBounds)
    : state.interactiveObjects;

  for (const obj of candidates) {
    // Nur removable Objekte (einsammelbare Items) anzeigen
    if (!obj.removable) continue;
    if (obj.visible === false) continue;
    perfCountObjectsScanned();

    const objCenterX = obj.x + obj.width / 2;
    const objCenterY = obj.y + obj.height / 2;

    // Berechne Distanz zwischen Spieler und Objekt
    const dx = objCenterX - playerCenterX;
    const dy = objCenterY - playerCenterY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    // Base radius check
    let effectiveRadius = radius;

    // DIRECTIONAL BONUS: Extend range in looking direction
    let isInLookingDirection = false;

    switch (direction) {
      case 0: // Looking right
        isInLookingDirection = dx > 0;
        break;
      case 1: // Looking up
        isInLookingDirection = dy < 0;
        break;
      case 2: // Looking left
        isInLookingDirection = dx < 0;
        break;
      case 3: // Looking down
        isInLookingDirection = dy > 0;
        break;
    }

    if (isInLookingDirection) {
      effectiveRadius = radius + directionalBonus;
    }

    if (distance <= effectiveRadius) {
      nearbyObjects.push(obj);
    }
  }

  return nearbyObjects;
}


export function getObjectsWithArraysInRadius(playerX, playerY, playerWidth, playerHeight, radius = 100, direction = 3, directionalBonus = 20) {
  const objectsWithArrays = [];
  const playerCenterX = playerX + playerWidth / 2;
  const playerCenterY = playerY + playerHeight / 2;
  const maxRadius = radius + directionalBonus;
  const scanBounds = {
    x: playerCenterX - maxRadius,
    y: playerCenterY - maxRadius,
    width: maxRadius * 2,
    height: maxRadius * 2
  };
  const candidates = state.interactiveGrid
    ? querySpatialGrid(state.interactiveGrid, scanBounds)
    : state.interactiveObjects;

  for (const obj of candidates) {
    if (obj.visible === false) continue;
    perfCountObjectsScanned();
    // Check if object has id and items properties
    const hasId = obj.properties?.some(p => p.name === 'id');
    const hasItems = obj.properties?.some(p => p.name === 'items');

    if (!hasId || !hasItems) continue;

    const objCenterX = obj.x + obj.width / 2;
    const objCenterY = obj.y + obj.height / 2;

    // Calculate distance between player and object
    const dx = objCenterX - playerCenterX;
    const dy = objCenterY - playerCenterY;
    const distance = Math.sqrt(dx * dx + dy * dy);

    // Base radius check
    let effectiveRadius = radius;

    // DIRECTIONAL BONUS: Extend range in looking direction
    // Check if object is in the direction the player is facing
    let isInLookingDirection = false;

    switch (direction) {
      case 0: // Looking right
        isInLookingDirection = dx > 0; // Object is to the right
        break;
      case 1: // Looking up
        isInLookingDirection = dy < 0; // Object is above
        break;
      case 2: // Looking left
        isInLookingDirection = dx < 0; // Object is to the left
        break;
      case 3: // Looking down
        isInLookingDirection = dy > 0; // Object is below
        break;
    }

    // If object is in looking direction, extend effective radius
    if (isInLookingDirection) {
      effectiveRadius = radius + directionalBonus;
    }

    if (distance <= effectiveRadius) {
      objectsWithArrays.push(obj);
    }
  }

  // Store scan radius for debug rendering
  if (state.adam) {
    state.scanRadius = {
      x: playerCenterX,
      y: playerCenterY,
      radius: radius,
      direction: direction,
      directionalBonus: directionalBonus
    };
  }

  return objectsWithArrays;
}
