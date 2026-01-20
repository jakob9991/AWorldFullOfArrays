import { state } from '../../../core/state/state.js';
import { setItemsArray } from '../../items/systems/itemHelpers.js';
import { rebuildCollisionGrid, rebuildInteractiveGrid } from '../../../core/utils/spatialIndex.js';

// Lädt Tilesets automatisch aus der Map-Datei
export async function loadTilesetImages() {
  if (!state.mapData || !state.mapData.tilesets) {
    throw new Error('Map-Daten müssen zuerst geladen werden!');
  }

  const promises = state.mapData.tilesets.map(async (tilesetRef, index) => {
    let tilesetData;

    // Externes Tileset (.tsj oder .tsx)
    if (tilesetRef.source) {
      let cuttedPath = tilesetRef.source.split('maps\/')
     
      cuttedPath = "/tilesets/" + cuttedPath[1]
  
      const tilesetPath = new URL(cuttedPath, window.location.origin + '/maps/').pathname;
       // console.log(tilesetPath, window.location.origin)
      const response = await fetch(tilesetPath);
      tilesetData = await response.json();
    } else {
      // Eingebettetes Tileset (direkt in der Map)
      tilesetData = tilesetRef;
    }

    // Lade das Bild
    return new Promise((resolve) => {
      const img = new Image();

      // Extrahiere Dateiname aus dem Pfad
      const imageName = tilesetData.image.split('/').pop();

      // Versuche verschiedene Pfade (images/ ist unser Hauptordner)
      const possiblePaths = [
        `/images/${imageName}`,
        tilesetData.image
      ];

      let pathIndex = 0;

      const tryLoadImage = () => {
        if (pathIndex >= possiblePaths.length) {
          console.error('Konnte Bild nicht laden nach allen Versuchen:', imageName);
          console.warn('Verwende Platzhalter für:', tilesetData.name);
          // Erstelle ein leeres 1x1 Bild als Fallback
          img.width = 1;
          img.height = 1;
          state.loadedImages[index] = img;
          state.tilesetData[index] = {
            columns: tilesetData.columns || 1,
            tileWidth: tilesetData.tilewidth || 32,
            tileHeight: tilesetData.tileheight || 32,
            image: img,
            firstgid: tilesetRef.firstgid,
          };
          resolve();
          return;
        }

        img.src = possiblePaths[pathIndex];
        pathIndex++;
      };

      img.onload = () => {
        state.loadedImages[index] = img;
        state.tilesetData[index] = {
          columns: tilesetData.columns,
          tileWidth: tilesetData.tilewidth,
          tileHeight: tilesetData.tileheight,
          image: img,
          firstgid: tilesetRef.firstgid,
        };
        //console.log(`✓ Tileset geladen: ${tilesetData.name || index} (${img.src})`);
        resolve();
      };

      img.onerror = () => {
        console.warn(`✗ Versuch fehlgeschlagen: ${img.src}`);
        tryLoadImage();
      };

      tryLoadImage();
    });
  });

  return Promise.all(promises);
}

function getRoomFromProperties(properties) {
  const roomProp = properties?.find(p => p.name === 'room');
  return roomProp?.value || null;
}

function* walkLayers(layers, inheritedRoom = null) {
  if (!layers) return;

  for (const layer of layers) {
    // Bei Groups: Nutze Group-Namen als Raum-ID (falls keine room-Property vorhanden)
    let room = getRoomFromProperties(layer.properties) || inheritedRoom;

    if (layer.type === 'group' && !room) {
      // Fallback: Group-Name als Raum-ID
      room = layer.name;
    }

    yield { layer, room };

    if (layer.type === 'group' && layer.layers) {
      // Vererbe den Raum an alle Child-Layer
      yield* walkLayers(layer.layers, room);
    }
  }
}

function isRoomUnlocked(roomId) {
  if (!roomId) return true;
  if (!state.roomManager) return true;
  return state.roomManager.isRoomUnlocked(roomId);
}


export function loadCollisionRects() {
  state.collisionRects = [];

  const roomCollisions = {}; // Für Debug-Ausgabe

  // Durchlaufe alle Layer (inkl. Groups)
  for (const { layer, room } of walkLayers(state.mapData.layers)) {
    if (layer.type !== 'objectgroup' || !layer.objects) continue;

    // Prüfe ob der Raum freigeschaltet ist
    if (!isRoomUnlocked(room)) {
      continue; // Raum nicht freigeschaltet, Kollisionen überspringen
    }

    layer.objects.forEach((obj) => {
      // Nur Objekte mit collide=true
      const hasCollide = obj.properties?.find(p => p.name === 'collide')?.value;

      // Pr\u00fcfe ob dieses Collision-Objekt zu einem interaktiven Objekt geh\u00f6rt
      const linkedObjectId = obj.properties?.find(p => p.name === 'items')?.value;

      if (hasCollide === true) {
        state.collisionRects.push({
          x: obj.x,
          y: obj.y,
          width: obj.width,
          height: obj.height,
          name: obj.name || obj.type || 'Collision',
          objectId: obj.id, // Eigene ID
          linkedObjectId: linkedObjectId,
          room: room // Speichere Raum-Zuordnung
        });

        // Zähle für Debug-Ausgabe
        if (!roomCollisions[room || 'unknown']) {
          roomCollisions[room || 'unknown'] = 0;
        }
        roomCollisions[room || 'unknown']++;
      }
    });
  }

  rebuildCollisionGrid();

}

// Interaktive Objekte laden
export function loadInteractiveObjects() {
  state.interactiveObjects = [];
  const loadedIds = new Set(); // Verhindert Duplikate
  const loadedByObjectId = new Map(); // objectId -> parsedObj
  const roomObjects = {}; // Für Debug-Ausgabe
  const skippedRooms = new Set(); // Für Debug: übersprungene Räume

  // Durchlaufe alle Object-Layer (neue Struktur: *_objects Layer)
  for (const { layer, room } of walkLayers(state.mapData.layers)) {
    if (layer.type !== 'objectgroup' || !layer.objects) continue;

    // Alle Object-Layer durchsuchen (z.B. kitchen_objects, bathroom_objects, etc.)
    // ODER alte Layer-Namen / generische "Objects" Layer (für Abwärtskompatibilität)
    const isObjectLayer = layer.name.endsWith('_objects') ||
                         layer.name.endsWith('_Objects') ||
                         layer.name === 'Collision' ||
                         layer.name === 'Gegenstaende' ||
                         layer.name === 'Objects';

    if (!isObjectLayer) continue;

    // Prüfe ob der Raum freigeschaltet ist
    if (!isRoomUnlocked(room)) {
      skippedRooms.add(room);
      continue; // Raum nicht freigeschaltet, Objekte überspringen
    }

    layer.objects.forEach((obj) => {
      const isInteractable = obj.properties?.find(p => p.name === 'interactable')?.value;
      const hasItemsProp = obj.properties?.some(p => p.name === 'items');
      const isRemovable = obj.properties?.find(p => p.name === 'removable')?.value;

      // Lade Objekte mit interactable=true, items-Property ODER removable=true (aufsammelbare Gegenstände)
      if (isInteractable || hasItemsProp || isRemovable) {
        const parsedObj = parseObjectProperties(obj, room);

        // Pruefe ob bereits geladen (nach id)
        if (!loadedIds.has(parsedObj.id)) {
          const objectId = parsedObj.objectId;
          const hasItems = parsedObj.properties?.some(p => p.name === 'items');
          const isRemovableItem = parsedObj.removable === true;
          const existing = objectId ? loadedByObjectId.get(objectId) : null;

          // Bevorzuge das removable-Objekt, wenn es ein Duplikat mit items-Objekt gibt
          if (existing && existing.removable && hasItems && !isRemovableItem) {
            return;
          }
          if (existing && isRemovableItem && existing.properties?.some(p => p.name === 'items') && !hasItems) {
            const index = state.interactiveObjects.indexOf(existing);
            if (index !== -1) {
              state.interactiveObjects.splice(index, 1);
            }
            loadedIds.delete(existing.id);
          }

          state.interactiveObjects.push(parsedObj);
          loadedIds.add(parsedObj.id);
          if (objectId) loadedByObjectId.set(objectId, parsedObj);

          if (parsedObj.objectId && parsedObj.removable && state.itemCatalog) {
            const existing = state.itemCatalog[parsedObj.objectId] || {};
            state.itemCatalog[parsedObj.objectId] = {
              id: existing.id ?? parsedObj.id,
              name: existing.name ?? parsedObj.name,
              objectId: parsedObj.objectId,
              type: existing.type ?? parsedObj.type,
              gid: existing.gid ?? parsedObj.gid,
              width: existing.width ?? parsedObj.width,
              height: existing.height ?? parsedObj.height,
              properties: existing.properties ?? parsedObj.properties
            };
          }

          // Zaehle fuer Debug-Ausgabe
          if (!roomObjects[room || 'unknown']) {
            roomObjects[room || 'unknown'] = 0;
          }
          roomObjects[room || 'unknown']++;
        }
      }
    });
  }

  rebuildInteractiveGrid();

}

// Hilfsfunktion zum Parsen von Objekt-Properties
function parseObjectProperties(obj, room) {
  let items = [];
  let removable = false;
  let interactable = false;
  let type = 'unknown';
  let objectId = '';
  let parentObject = null;

  if (obj.name === 'box') {
    //console.log(`[MapLoader] Parsing BOX object:`, obj);
  }

  let itemsProp = null;
  if (obj.properties) {
    // Items parsen
    itemsProp = obj.properties.find(p => p.name === 'items');
    if (itemsProp) {
      try {
        items = JSON.parse(itemsProp.value);
      } catch (e) {
        console.warn('Konnte items nicht parsen f\u00fcr:', obj.name);
        items = [];
      }
      setItemsArray(obj, items);
    }

    // Removable
    const removableProp = obj.properties.find(p => p.name === 'removable');
    if (removableProp) {
      removable = removableProp.value === true || removableProp.value === 'true';
    }

    // Interactable
    const interactableProp = obj.properties.find(p => p.name === 'interactable');
    if (interactableProp) {
      interactable = interactableProp.value === true || interactableProp.value === 'true';
    }

    // Type
    const typeProp = obj.properties.find(p => p.name === 'type');
    if (typeProp) {
      type = typeProp.value;
    }

    // ID (auch mit Leerzeichen am Ende suchen, falls in Tiled falsch benannt)
    const idProp = obj.properties.find(p => p.name === 'id' || p.name === 'id ');
    if (idProp) {
      objectId = typeof idProp.value === 'string' ? idProp.value.trim() : idProp.value;
    } else {
      console.log(`[MapLoader] Kein id property für Objekt "${obj.name}":`, obj.properties);
    }

    // Parent Object (f\u00fcr Items, die auf M\u00f6beln liegen)
    const parentProp = obj.properties.find(p => p.name === 'parentObject');
    if (parentProp) {
      parentObject = parentProp.value;
    }
  }

  // Y-Koordinate: Nur bei Tile-Objekten (mit gid) verschieben
  // Rechteck-Objekte (ohne gid) haben bereits die richtige Y-Koordinate
  const finalY = obj.gid ? obj.y - (obj.height || 0) : obj.y;

  // Check if this object has a 'visible' property in Tiled
  let visible = true; // Default: visible
  const visibleProp = obj.properties?.find(p => p.name === 'visible');
  if (visibleProp !== undefined) {
    visible = visibleProp.value === true || visibleProp.value === 'true';
  }

  // Optional: independent texture visibility (e.g., hidden but still in arrays)
  let showTexture = true;
  const showTextureProp = obj.properties?.find(p => p.name === 'showTexture');
  if (showTextureProp !== undefined) {
    showTexture = showTextureProp.value === true || showTextureProp.value === 'true';
  }

  const initialItems = itemsProp ? items.slice() : null;

  return {
    id: obj.id,
    objectId: objectId,
    name: obj.name,
    type: type,
    room: room,
    x: obj.x,
    y: finalY,
    _initialX: obj.x,
    _initialY: finalY,
    width: obj.width || 0,
    height: obj.height || 0,
    gid: obj.gid,
    items: items,
    _initialItems: initialItems,
    removable: removable,
    interactable: interactable,
    parentObject: parentObject,
    visible: visible,
    showTexture: showTexture,
    properties: obj.properties || []
  };
}

// Lädt Türen aus der Map
export function loadDoors() {
  if (!state.doorSystem) {
    console.warn('[MapLoader] DoorSystem not initialized');
    return;
  }

  // Finde den "doors" Layer (außerhalb der Raum-Gruppen)
  const doorLayer = state.mapData.layers.find(l =>
    l.name === 'doors' || l.name === 'Doors' || l.name === 'Tueren'
  );

  if (!doorLayer || !doorLayer.objects) {
    return;
  }

  let doorsLoaded = 0;

  // Alle Objekte im Door-Layer sind Türen
  doorLayer.objects.forEach(obj => {
    const parsedDoor = {
      id: obj.id,
      objectId: obj.properties?.find(p => p.name === 'id')?.value || obj.name,
      name: obj.name,
      x: obj.x,
      y: obj.y,
      width: obj.width || 32,
      height: obj.height || 32,
      properties: obj.properties || []
    };

    state.doorSystem.registerDoor(parsedDoor);
    doorsLoaded++;
  });

  // Update door status (setzt Locks basierend auf RoomManager)
  state.doorSystem.updateDoors();

}
