import { state } from '../state/state.js';

// Lädt Tilesets automatisch aus der Map-Datei
export async function loadTilesetImages() {
  if (!state.mapData || !state.mapData.tilesets) {
    throw new Error('Map-Daten müssen zuerst geladen werden!');
  }

  const promises = state.mapData.tilesets.map(async (tilesetRef, index) => {
    let tilesetData;

    // Externes Tileset (.tsj oder .tsx)
    if (tilesetRef.source) {
      const tilesetPath = new URL(tilesetRef.source, window.location.origin + '/maps/').pathname;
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
        `/tilesets/${imageName}`,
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

// L\u00e4dt Kollisions-Rechtecke aus dem Collision Object-Layer
export function loadCollisionRects() {
  state.collisionRects = [];

  const collisionLayer = state.mapData.layers.find(l => l.name === 'Collision');
  if (!collisionLayer || !collisionLayer.objects) {
    console.warn('Kein Collision-Layer gefunden!');
    return;
  }

  collisionLayer.objects.forEach((obj) => {
    // Nur Objekte mit collide=true oder alle ohne gid (reine Rechtecke)
    const hasCollide = obj.properties?.find(p => p.name === 'collide')?.value;

    // Pr\u00fcfe ob dieses Collision-Objekt zu einem interaktiven Objekt geh\u00f6rt
    const linkedObjectId = obj.properties?.find(p => p.name === 'items')?.value;
   
    if (hasCollide !== false) {
      state.collisionRects.push({
        x: obj.x,
        y: obj.y,
        width: obj.width,
        height: obj.height,
        name: obj.name || obj.type || 'Collision',
        objectId: obj.id, // Eigene ID
        linkedObjectId: linkedObjectId 
      });
    }
  });
}

// Interaktive Objekte laden
export function loadInteractiveObjects() {
  state.interactiveObjects = [];
  const loadedNames = new Set(); // Verhindert Duplikate

  // 1. Lade aus Gegenst\u00e4nde-Layer (falls noch vorhanden)
  const objectLayer = state.mapData.layers.find(l => l.name === 'Gegenstaende');
  if (objectLayer && objectLayer.objects) {
    objectLayer.objects.forEach((obj) => {
      const parsedObj = parseObjectProperties(obj);

      // Pr\u00fcfe ob bereits geladen (nach Name)
      if (!loadedNames.has(parsedObj.name)) {
        state.interactiveObjects.push(parsedObj);
        loadedNames.add(parsedObj.name);
      }
    });
  }

  // 2. Lade aus Collision-Layer (neue Struktur)
  const collisionLayer = state.mapData.layers.find(l => l.name === 'Collision');
  if (collisionLayer && collisionLayer.objects) {
    collisionLayer.objects.forEach((obj) => {
      const isInteractable = obj.properties?.find(p => p.name === 'interactable')?.value;
      const hasItemsProp = obj.properties?.some(p => p.name === 'items');

      // Lade auch Objekte mit items-Property, selbst wenn kein interactable gesetzt ist
      if (isInteractable || hasItemsProp) {
        const parsedObj = parseObjectProperties(obj);

        // Pr\u00fcfe ob bereits geladen (nach Name)
        if (!loadedNames.has(parsedObj.name)) {
          state.interactiveObjects.push(parsedObj);
          loadedNames.add(parsedObj.name);
        }
      }
    });
  }
}

// Hilfsfunktion zum Parsen von Objekt-Properties
function parseObjectProperties(obj) {
  let items = [];
  let removable = false;
  let interactable = false;
  let type = 'unknown';
  let objectId = '';
  let parentObject = null;

  if (obj.name === 'box') {
    //console.log(`[MapLoader] Parsing BOX object:`, obj);
  }

  if (obj.properties) {
    // Items parsen
    const itemsProp = obj.properties.find(p => p.name === 'items');
    if (itemsProp) {
      try {
        items = JSON.parse(itemsProp.value);
      } catch (e) {
        console.warn('Konnte items nicht parsen f\u00fcr:', obj.name);
      }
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

  return {
    id: obj.id,
    objectId: objectId,
    name: obj.name,
    type: type,
    x: obj.x,
    y: finalY,
    width: obj.width || 0,
    height: obj.height || 0,
    gid: obj.gid,
    items: items,
    removable: removable,
    interactable: interactable,
    parentObject: parentObject,
    properties: obj.properties || []
  };
}

// Lädt Türen aus der Map
export function loadDoors() {
  if (!state.doorSystem) {
    console.warn('[MapLoader] DoorSystem not initialized');
    return;
  }

  const doorLayer = state.mapData.layers.find(l => l.name === 'Doors' || l.name === 'Tueren');

  if (!doorLayer || !doorLayer.objects) {
    console.log('[MapLoader] No door layer found');
    return;
  }

  doorLayer.objects.forEach(obj => {
    const isDoor = obj.properties?.find(p => p.name === 'door' || p.name === 'isDoor')?.value;

    if (isDoor) {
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
    }
  });

  // Update door status
  state.doorSystem.updateDoors();

  console.log(`[MapLoader] Loaded ${state.doorSystem.getAllDoors().length} doors`);
}
