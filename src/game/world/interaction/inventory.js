import { state } from '../../state/state.js';
import { getObjectInFront } from './objectDetection.js';
import { updateArrayPanelIfNeeded } from './arrayPanel.js';

/**
 * Inventory Manager
 * Verwaltet Inventar und Item Placement
 */

function computeDropPosition(objWidth, objHeight) {
  const tileW = state.mapData.tilewidth || 32;
  const tileH = state.mapData.tileheight || 32;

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

  // Auf das Tile-Raster snappen
  let snappedX = Math.floor(targetX / tileW) * tileW;
  let snappedY = Math.floor(targetY / tileH) * tileH;

  // In Map-Grenzen halten
  const maxX = state.mapData.width * tileW - objWidth;
  const maxY = state.mapData.height * tileH - objHeight;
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

  const item = state.inventory.shift();

  // Array des Ziel-Objekts erweitern
  if (!targetObj.items) targetObj.items = [];
  const itemId = item.objectId || item.name;
  targetObj.items.push(itemId);

  // Item auf der Karte platzieren (sichtbar)
  const drop = computeDropPosition(item.width || state.mapData.tilewidth, item.height || state.mapData.tileheight);

  // Prüfe ob an der Drop-Position bereits ein Objekt ist
  const positionOccupied = state.interactiveObjects.some(obj => {
    // AABB Kollisionserkennung
    return drop.x < obj.x + obj.width &&
           drop.x + (item.width || state.mapData.tilewidth) > obj.x &&
           drop.y < obj.y + obj.height &&
           drop.y + (item.height || state.mapData.tileheight) > obj.y;
  });

  if (positionOccupied) {
    console.warn('Position bereits belegt! Item kann nicht platziert werden.');
    // Item zurück ins Inventory (am Anfang, da wir shift() verwendet haben)
    state.inventory.unshift(item);
    // Item aus dem Ziel-Array entfernen
    const idx = targetObj.items.indexOf(itemId);
    if (idx !== -1) targetObj.items.splice(idx, 1);
    return; // Abbrechen
  }
  const layer = state.mapData.layers.find(l => l.name === 'Gegenstaende');

  if (layer) {
    const newId = Date.now();
    const properties = item.properties?.length ? item.properties : [
      { name: 'removable', type: 'bool', value: true },
      { name: 'id', type: 'string', value: item.objectId || '' },
      { name: 'type', type: 'string', value: item.type || 'item' },
      { name: 'parentObject', type: 'string', value: targetObj.objectId || targetObj.name || '' }
    ];

    const mapObj = {
      id: newId,
      gid: item.gid,
      width: item.width || state.mapData.tilewidth,
      height: item.height || state.mapData.tileheight,
      x: drop.x,
      y: drop.y + (item.height || state.mapData.tileheight), // Tiled-Objekte nutzen y=bottom
      name: item.name,
      type: item.type,
      visible: true,
      rotation: 0,
      properties
    };

    layer.objects.push(mapObj);

    state.interactiveObjects.push({
      id: newId,
      objectId: item.objectId,
      name: item.name,
      type: item.type,
      x: drop.x,
      y: drop.y,
      width: item.width || state.mapData.tilewidth,
      height: item.height || state.mapData.tileheight,
      gid: item.gid,
      items: [],
      removable: true,
      interactable: true,
      parentObject: targetObj.objectId || targetObj.name || null,
      properties
    });
  }

  if (state.worldStateManager) {
    state.worldStateManager.saveWorldState(state, state.mapId);
  }

  // Array Panel aktualisieren
  updateArrayPanelIfNeeded(true);
}
