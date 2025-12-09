import { state } from './state.js';

export async function loadTilesetImages(tilesetImages, tilesetFolder) {
  const promises = tilesetImages.map((tileset, index) => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = tilesetFolder + tileset.file;
      img.onload = () => {
        state.loadedImages[index] = img;
        state.tilesetData[index] = {
          ...tileset,
          image: img,
          firstgid: state.mapData.tilesets[index]?.firstgid || 1,
        };
        resolve();
      };
      img.onerror = () => {
        console.error('Konnte Bild nicht laden:', img.src);
        reject();
      };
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
  const objectLayer = state.mapData.layers.find(l => l.name === 'Gegenst\u00e4nde');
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

    // ID
    const idProp = obj.properties.find(p => p.name === 'id');
    if (idProp) {
      objectId = idProp.value;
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
    gid: obj.gid, // Wichtig f\u00fcr das Rendering beim Ablegen
    items: items,
    removable: removable,
    interactable: interactable,
    parentObject: parentObject,
    properties: obj.properties || []
  };
}
