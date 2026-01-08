import { state } from '../../../core/state/state.js';
import { getObjectInFront } from './objectDetection.js';
import { updateArrayPanelIfNeeded } from './arrayPanel.js';
import { addItemToContainer, removeItemFromContainer } from '../systems/itemHelpers.js';
import { moveItem } from '../systems/moveItem.js';

/**
 * Inventory Manager
 * Verwaltet Inventar und Item Placement
 */

function computeDropPosition(objWidth, objHeight) {
  // Validate tile dimensions to prevent division by zero
  const tileW = state.mapData?.tilewidth && state.mapData.tilewidth > 0 ? state.mapData.tilewidth : 32;
  const tileH = state.mapData?.tileheight && state.mapData.tileheight > 0 ? state.mapData.tileheight : 32;

  // Zielpunkt vor dem Spieler (Basis: Fußbereich)
  let targetX = state.adam.x;
  let targetY = state.adam.y + state.adam.height - objHeight;

  switch (state.adam.direction) {
    case 0: // rechts
      targetX = state.adam.x + state.adam.width + tileW * 0.5;
      targetY = state.adam.y + state.adam.height - tileH * 0.5;
      break;
    case 1: // oben
      targetX = state.adam.x + state.adam.width * 0.5;
      targetY = state.adam.y - tileH * 0.5;
      break;
    case 2: // links
      targetX = state.adam.x - tileW * 0.5;
      targetY = state.adam.y + state.adam.height - tileH * 0.5;
      break;
    case 3: // unten
      targetX = state.adam.x + state.adam.width * 0.5;
      targetY = state.adam.y + state.adam.height + tileH * 0.5;
      break;
  }

  // Auf das Tile-Raster snappen (safe division)
  let snappedX = Math.floor(targetX / tileW) * tileW;
  let snappedY = Math.floor(targetY / tileH) * tileH;

  // In Map-Grenzen halten
  const mapWidth = state.mapData?.width || 100;
  const mapHeight = state.mapData?.height || 100;
  const maxX = mapWidth * tileW - objWidth;
  const maxY = mapHeight * tileH - objHeight;
  snappedX = Math.max(0, Math.min(snappedX, maxX));
  snappedY = Math.max(0, Math.min(snappedY, maxY));

  return { x: snappedX, y: snappedY };
}

export function placeFirstInventoryItem() {
  if (!state.adam || state.inventory.length === 0) return;

  // Ziel-Objekt vor dem Spieler (Array-Träger)
  const objects = getObjectInFront(state.adam.x, state.adam.y, state.adam.width, state.adam.height, state.adam.direction);
  const targetObj = objects.find(o => o.properties?.some(p => p.name === 'items')) || objects[0];
  if (!targetObj) return;

  const itemId = state.inventory.shift();
  const itemData = state.itemCatalog?.[itemId] ||
    state.interactiveObjects.find(o => o.objectId === itemId);
  if (!itemData) {
    console.warn('[Inventory] Item data not found for:', itemId);
    state.inventory.unshift(itemId);
    return;
  }

  // Array des Ziel-Objekts erweitern
  addItemToContainer(targetObj, itemId);

  // Item auf der Karte platzieren (sichtbar)
  const itemW = itemData.width || state.mapData.tilewidth;
  const itemH = itemData.height || state.mapData.tileheight;
  const drop = computeDropPosition(itemW, itemH);

  // Prüfe ob an der Drop-Position bereits ein Objekt ist
  const positionOccupied = state.interactiveObjects.some(obj => {
    // AABB Kollisionserkennung
    return drop.x < obj.x + obj.width &&
           drop.x + itemW > obj.x &&
           drop.y < obj.y + obj.height &&
           drop.y + itemH > obj.y;
  });

  if (positionOccupied) {
    console.warn('Position bereits belegt! Item kann nicht platziert werden.');
    // Item zurück ins Inventory (am Anfang, da wir shift() verwendet haben)
    state.inventory.unshift(itemId);
    // Item aus dem Ziel-Array entfernen
    removeItemFromContainer(targetObj, itemId);
    return; // Abbrechen
  }
  const movedItem = moveItem({
    itemId,
    from: 'inventory',
    to: 'world',
    position: { x: drop.x, y: drop.y }
  });

  if (movedItem) {
    movedItem.parentObject = targetObj.objectId || targetObj.name || null;
  }

  if (state.worldStateManager) {
    state.worldStateManager.saveWorldState(state, state.mapId);
  }

  // Array Panel aktualisieren
  updateArrayPanelIfNeeded(true);
}
