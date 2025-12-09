// src/game/world.js
import Character from '../entities/Character.js';
import CameraManager from './CameraManager.js';
import QuestManager from './QuestManager.js';
import DialogueManager from './DialogueManager.js';
import gsap from 'gsap';
let canvas, ctx;
let mapData = null;
let adam = null;
let camera = null;
let questManager = null;
let dialogueManager = null;
const keys = {};
const loadedImages = [];
const tilesetData = [];
let isEditorFocused = false;

// Interaktive Objekte aus dem Objects-Layer
let interactiveObjects = [];

// Inventar Array
let inventory = [];

// Config
const mapFile = '/maps/schlafzimmer.tmj';
const tilesetFolder = '/tileset/';

// Scale Multiplier - erhöht die Darstellungsgröße von allem
export const SCALE = 2; // Erhöhe dies für größere Darstellung (z.B. 1.5, 2, 2.5, 3)

// Tileset-Bilder (Reihenfolge muss zu firstgid in TMJ passen!)
const tilesetImages = [
  { file: 'boden_waende.png', columns: 17, tileWidth: 32, tileHeight: 32 },
  { file: 'interiors_2.png', columns: 8, tileWidth: 32, tileHeight: 32 },
  { file: 'interiors.png', columns: 16, tileWidth: 32, tileHeight: 32 },
];

// Layer-Konfiguration
const layerConfig = {
  'Floor': { visible: true, collision: false },
  'Walls': { visible: true, collision: false },
  'Möbel': { visible: true, collision: false },
  'Gegenstände': { visible: true, collision: false },
  'Roof': { visible: true, collision: false },
  'Collision': { visible: false, collision: true },
};

// Kollisions-Rechtecke aus Object-Layer
let collisionRects = [];

export async function initWorld(canvasElement) {
  canvas = canvasElement;
  ctx = canvas.getContext('2d');

  // Map laden
  const response = await fetch(mapFile);
  mapData = await response.json();

  let maxWidth = mapData.width * mapData.tilewidth;
  let maxHeight = mapData.height * mapData.tileheight;

  // Prüfe alle Object-Layer, ob Objekte über die Map hinausgehen
  mapData.layers.forEach(layer => {
    if (layer.type === 'objectgroup' && layer.objects) {
      layer.objects.forEach(obj => {
        const objRight = obj.x + (obj.width || 0);
        const objBottom = obj.y;

        if (objRight > maxWidth) maxWidth = objRight;
        if (objBottom > maxHeight) maxHeight = objBottom;
      });
    }
  });
 

  const viewportWidth = Math.min(640, maxWidth * SCALE * 0.7);
  const viewportHeight = Math.min(480, maxHeight * SCALE * 0.7);
  canvas.width = viewportWidth;
  canvas.height = viewportHeight;


  await loadTilesetImages();

  // Kollisions-Rechtecke laden (aus Object-Layer)
  loadCollisionRects();

  // Interaktive Objekte laden
  loadInteractiveObjects();

  adam = new Character(200, 200);

  // Kamera initialisieren
  camera = new CameraManager(canvas, maxWidth, maxHeight);

  // DialogueManager initialisieren
  dialogueManager = new DialogueManager();
  window.dialogueManager = dialogueManager; // Global für QuestManager

  // QuestManager initialisieren
  questManager = new QuestManager();
  window.questManager = questManager; // Global für Code-Editor und Dialogue-Manager

  // Lade Quests für die aktuelle Map
  const mapId = mapFile.split('/').pop().replace('.tmj', ''); // z.B. "schlafzimmer"

  // Warte bis sowohl Quests als auch Dialogues geladen sind
  await Promise.all([
    questManager.loadQuests(mapId),
    dialogueManager.loadDialogues()
  ]);

  // Starte Auto-Start Quests
  const autoStartQuests = questManager.quests.filter(q => q.autoStart);
  if (autoStartQuests.length > 0) {
    questManager.startQuest(autoStartQuests[0].id);
  }

  setupKeyboard();
  gameLoop();
}

export function setEditorFocused(value) {
  isEditorFocused = value;
}

export function getWorldState() {
  return { canvas, ctx, mapData, adam, keys, collisionRects, interactiveObjects };
}

// Prüft ob eine Position mit einem Kollisions-Rechteck kollidiert
export function checkWallCollision(x, y, width, height) {
  for (const rect of collisionRects) {
    // AABB Collision Check
    if (x < rect.x + rect.width &&
      x + width > rect.x &&
      y < rect.y + rect.height &&
      y + height > rect.y) {

     

      return true;
    }
  }
  return false;
}

// Findet das Objekt vor dem Spieler basierend auf Blickrichtung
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
  for (const obj of interactiveObjects) {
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

// Lädt alle interaktiven Objekte aus dem Gegenstände-Layer UND Collision-Layer
function loadInteractiveObjects() {
  interactiveObjects = [];
  const loadedNames = new Set(); // Verhindert Duplikate

  // 1. Lade aus Gegenstände-Layer (falls noch vorhanden)
  const objectLayer = mapData.layers.find(l => l.name === 'Gegenstände');
  if (objectLayer && objectLayer.objects) {
    objectLayer.objects.forEach((obj) => {
      const parsedObj = parseObjectProperties(obj);

      // Prüfe ob bereits geladen (nach Name)
      if (!loadedNames.has(parsedObj.name)) {
        interactiveObjects.push(parsedObj);
        loadedNames.add(parsedObj.name);
      }
    });
  }

  // 2. Lade aus Collision-Layer (neue Struktur)
  const collisionLayer = mapData.layers.find(l => l.name === 'Collision');
  if (collisionLayer && collisionLayer.objects) {
    collisionLayer.objects.forEach((obj) => {
      // Nur Objekte mit interactable=true laden
      
   
        const parsedObj = parseObjectProperties(obj);

        // Prüfe ob bereits geladen (nach Name)
        if (!loadedNames.has(parsedObj.name)) {
          interactiveObjects.push(parsedObj);
          loadedNames.add(parsedObj.name);
        }
      
    });
  }
  console.log(interactiveObjects)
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
        console.warn('Konnte items nicht parsen für:', obj.name);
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

    // Parent Object (für Items, die auf Möbeln liegen)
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
    gid: obj.gid, // Wichtig für das Rendering beim Ablegen
    items: items,
    removable: removable,
    interactable: interactable,
    parentObject: parentObject,
    properties: obj.properties || []
  };
}

function setupKeyboard() {
  window.addEventListener('keydown', (e) => {
    keys[e.key] = true;

    // E oder Enter für Interaktion mit Objekten
    if ((e.key === 'e' || e.key === 'E' || e.key === 'Enter') && !isEditorFocused) {
      handleInteraction();
    }
  });
  window.addEventListener('keyup', (e) => {
    keys[e.key] = false;
  });
}

function handleInteraction() {

  if (!adam) return;

  const objects = getObjectInFront(adam.x, adam.y, adam.width, adam.height, adam.direction);

  if (objects.length > 0 && questManager) {
    objects.forEach(obj => {
      let id = obj.properties.find(p => p.name === 'objectId');
      questManager.onInteractWithObject(id);
    });
  }

  // Prüfe ob Objekt eine Quest startet (z.B. Kleiderschrank, Bücherregal)
  const questTrigger = objects.find(o => !o.removable);
  if (questTrigger && questManager) {
    const questStarted = questManager.startQuestByObject(questTrigger.id);
    if (questStarted) {
      console.log('Quest gestartet durch Objekt:', questTrigger.id);
      return; // Quest wurde gestartet, keine weitere Interaktion
    }
  }

  // Nimm das erste Objekt, das removable ist
  const obj = objects.find(o => o.removable);

  if (obj) {
    // Objekt zum Inventar hinzufügen (als vollständiges Objekt für späteres Ablegen)
    inventory.push({
      name: obj.name,
      objectId: obj.objectId,
      type: obj.type,
      gid: obj.gid,
      width: obj.width,
      height: obj.height,
      properties: obj.properties,
      removable: obj.removable,
      interactable: obj.interactable,
      parentObject: null // Wird beim Ablegen neu gesetzt
    });

    // Finde das Möbelstück, auf dem das Item liegt (falls vorhanden)
    // Durchsuche alle interaktiven Objekte nach einem, das dieses Item in seinem Array hat
    const parentObj = interactiveObjects.find(furniture =>
      furniture.items && furniture.items.includes(obj.objectId)
    );

    if (parentObj) {
      // Entferne das Item aus dem items-Array des Möbelstücks
      const itemIndex = parentObj.items.indexOf(obj.objectId);
      if (itemIndex !== -1) {
        parentObj.items.splice(itemIndex, 1);
        console.log(`Item "${obj.name}" von "${parentObj.name}" entfernt`);
      }
    }

    // Objekt von der Karte entfernen
    const index = interactiveObjects.findIndex(o => o.id === obj.id);
    if (index !== -1) {
      interactiveObjects.splice(index, 1);
    }

    // Kollisionen für dieses Objekt entfernen (nach Name)
    removeCollisionForObject(obj.name);

    console.log('Objekt aufgesammelt:', obj.name || obj.type);
    console.log('Inventar:', inventory);

    // Benachrichtige QuestManager über Objekt-Sammlung
    if (questManager) {
      questManager.onCollectObject(obj.id);
    }

    // Array Panel aktualisieren
    updateArrayPanel();
  }
}

// Entfernt Kollisionen für ein bestimmtes Objekt (by Name)
function removeCollisionForObject(objectName) {
  // Finde und entferne alle Kollisionsrechtecke die zu diesem Objekt gehören
  const initialLength = collisionRects.length;

  collisionRects = collisionRects.filter(rect => {
    // Prüfe ob der Name des Rechtecks mit dem Objekt-Namen übereinstimmt
    return rect.name !== objectName;
  });

  const removed = initialLength - collisionRects.length;
  if (removed > 0) {
    console.log(`${removed} Kollision(en) für Objekt "${objectName}" entfernt`);
  }
}

async function loadTilesetImages() {
  const promises = tilesetImages.map((tileset, index) => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = tilesetFolder + tileset.file;
      img.onload = () => {
        loadedImages[index] = img;
        tilesetData[index] = {
          ...tileset,
          image: img,
          firstgid: mapData.tilesets[index]?.firstgid || 1,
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

// Lädt Kollisions-Rechtecke aus dem Collision Object-Layer
function loadCollisionRects() {
  collisionRects = [];

  const collisionLayer = mapData.layers.find(l => l.name === 'Collision');
  if (!collisionLayer || !collisionLayer.objects) {
    console.warn('Kein Collision-Layer gefunden!');
    return;
  }

  collisionLayer.objects.forEach((obj) => {
    // Nur Objekte mit collide=true oder alle ohne gid (reine Rechtecke)
    const hasCollide = obj.properties?.find(p => p.name === 'collide')?.value;

    // Prüfe ob dieses Collision-Objekt zu einem interaktiven Objekt gehört
    const linkedObjectId = obj.properties?.find(p => p.name === 'items')?.value;
   
    if (hasCollide !== false) {
      collisionRects.push({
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

function gameLoop() {
  if (!mapData || !camera) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Kamera folgt dem Spieler
  if (adam) {
    camera.follow(adam.x, adam.y, adam.width, adam.height);
  }

  // Kamera-Transformation anwenden
  camera.apply(ctx);

  renderLayers();

  if (adam) {
    if (!isEditorFocused) {
      adam.update(keys);
    }
    adam.draw(ctx);

    // Array-Panel updaten
    updateArrayPanel();

    // Tooltips für nahe Objekte zeichnen
    drawObjectTooltips();
  }

  // Kollisionsobjekte rot umranden (Debug)
  drawCollisionBoxes();

  // Kamera-Transformation zurücksetzen
  camera.reset(ctx);

  requestAnimationFrame(gameLoop);
}

// Findet alle Objekte in der Nähe des Spielers (für Tooltips)
function getNearbyObjects(playerX, playerY, playerWidth, playerHeight, radius = 40) {
  const nearbyObjects = [];
  const playerCenterX = playerX + playerWidth / 2;
  const playerCenterY = playerY + playerHeight / 2;

  for (const obj of interactiveObjects) {
    // Nur removable Objekte (einsammelbare Items) anzeigen
    if (!obj.removable) continue;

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

// Zeichnet Tooltips über nahen Objekten
function drawObjectTooltips() {
  const nearbyObjects = getNearbyObjects(adam.x, adam.y, adam.width, adam.height, 50);

  nearbyObjects.forEach(obj => {
    const tooltipX = obj.x + obj.width / 2;
    const tooltipY = obj.y - 8; // Etwas über dem Objekt

    // Text-Properties
    const text = obj.name || 'Item';
    ctx.font = '12px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    // Text-Größe messen
    const metrics = ctx.measureText(text);
    const textWidth = metrics.width;
    const textHeight = 12;
    const padding = 4;

    // Hintergrund (abgerundetes Rechteck)
    const bgX = tooltipX - textWidth / 2 - padding;
    const bgY = tooltipY - textHeight - padding;
    const bgWidth = textWidth + padding * 2;
    const bgHeight = textHeight + padding * 2;
    const radius = 4;

    // Hintergrund zeichnen
    ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.beginPath();
    ctx.moveTo(bgX + radius, bgY);
    ctx.lineTo(bgX + bgWidth - radius, bgY);
    ctx.quadraticCurveTo(bgX + bgWidth, bgY, bgX + bgWidth, bgY + radius);
    ctx.lineTo(bgX + bgWidth, bgY + bgHeight - radius);
    ctx.quadraticCurveTo(bgX + bgWidth, bgY + bgHeight, bgX + bgWidth - radius, bgY + bgHeight);
    ctx.lineTo(bgX + radius, bgY + bgHeight);
    ctx.quadraticCurveTo(bgX, bgY + bgHeight, bgX, bgY + bgHeight - radius);
    ctx.lineTo(bgX, bgY + radius);
    ctx.quadraticCurveTo(bgX, bgY, bgX + radius, bgY);
    ctx.closePath();
    ctx.fill();

    // Rand zeichnen
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Text zeichnen
    ctx.fillStyle = 'white';
    ctx.fillText(text, tooltipX, tooltipY);
  });
}

function drawCollisionBoxes() {
  // Kollisions-Rechtecke (rot)
  ctx.strokeStyle = 'red';
  ctx.lineWidth = 2 / SCALE;

  collisionRects.forEach(rect => {
    ctx.strokeRect(
      rect.x,
      rect.y,
      rect.width,
      rect.height
    );
  });
}

function updateArrayPanel() {
  const objects = getObjectInFront(adam.x, adam.y, adam.width, adam.height, adam.direction);
  
  if (objects.length > 0 && questManager) {
    objects.forEach(obj => {
       const id = obj.properties?.find(p => p.name === 'id')?.value;
      questManager.onInteractWithObject(id);
    });
  }


  // Nur Objekte anzeigen, die ein id-Property besitzen (egal ob removable oder nicht)
  const objectsWithArrays = objects.filter(obj =>
    obj.properties?.some(p => p.name === 'id') &&
    obj.properties?.some(p => p.name === 'items')
  );

  // Inventory immer hinzufügen
  const objectsToDisplay = [...objectsWithArrays];
  objectsToDisplay.push({ name: 'inventory', items: inventory });

  const nameEl = document.getElementById('array-object-name');
  const contentEl = document.getElementById('array-content');

  if (!nameEl || !contentEl) return;

  nameEl.textContent = 'Arrays im Blick';

  // --- SCHRITT 1: Alte Höhe messen & einfrieren ---
  const oldHeight = contentEl.offsetHeight;
  contentEl.style.height = oldHeight + 'px'; // Fixiert die Höhe, damit nichts springt
  // -----------------------------------------------

  // HTML generieren
  let html = '<div class="array-display">';
  for (let i = 0; i < objectsToDisplay.length; i++) {
    const currentObj = objectsToDisplay[i];
    const objName = currentObj.name || currentObj.type || 'unbekannt';

    html += '<div class="array-block">';
    if (currentObj.items && currentObj.items.length > 0) {
      html += `<div><span class="array-name">${objName}</span> <span class="array-bracket">= [</span></div>`;
      currentObj.items.forEach((item, index) => {
        const isLast = index === currentObj.items.length - 1;

        let displayName;
        if (typeof item === 'string') {
          // Item ist eine ID (von Möbel) - Lookup: ID → Objekt → Name
          const itemObj = interactiveObjects.find(o => o.objectId === item);
          displayName = itemObj.name;
        } else {
          // Item ist ein Objekt (aus Inventory)
          displayName = item.name;
        }

        html += `<div class="array-item"><span class="array-index">[${index}]</span> "${displayName}"${isLast ? '' : ','}</div>`;
      });
      html += `<div><span class="array-bracket">]</span></div>`;
    } else {
      html += `<div><span class="array-name">${objName}</span> <span class="array-bracket">= [ ]</span></div>`;
    }
    html += '</div>';
  }
  html += '</div>';

  // --- SCHRITT 2: Inhalt tauschen ---
  contentEl.innerHTML = html;

  // --- SCHRITT 3: Neue Höhe messen ---
  // Wir setzen kurz auf 'auto', damit der Browser berechnet, wie groß es sein MUSS
  contentEl.style.height = 'auto';
  const newHeight = contentEl.offsetHeight;

  // --- SCHRITT 4: Animieren (nur wenn sich Größe ändert) ---
  if (oldHeight !== newHeight) {
    gsap.fromTo(contentEl,
      { height: oldHeight }, // Start: Die alte eingefrorene Höhe
      {
        height: newHeight,   // Ziel: Die neue gemessene Höhe
        duration: 0.4,       // Dauer
        ease: "power2.out",  // Fühlt sich natürlich an beim Bremsen
        onComplete: () => {
          // WICHTIG: Am Ende wieder auf 'auto' stellen, 
          // damit das Fenster bei Browser-Resize reagiert
          contentEl.style.height = 'auto';
        }
      }
    );
  } else {
    // Wenn Höhe gleich geblieben ist, sicherstellen, dass 'auto' gesetzt ist
    contentEl.style.height = 'auto';
  }
}
function renderLayers() {
  const tileW = mapData.tilewidth;
  const tileH = mapData.tileheight;

  const renderOrder = ['Floor', 'Walls', 'Möbel', 'Gegenstände', 'Roof'];

  renderOrder.forEach((layerName) => {
    const layer = mapData.layers.find(l => l.name === layerName);
    if (!layer) return;

    const config = layerConfig[layerName];
    if (!config || !config.visible) return;

    if (layer.type === 'tilelayer' && layer.data) {
      drawTileLayer(layer, tileW, tileH);
    } else if (layer.type === 'objectgroup' && layer.objects) {
      drawObjectLayer(layer, tileW, tileH);
    }
  });
}

function drawTileLayer(layer, tileW, tileH) {
  layer.data.forEach((gid, index) => {
    if (gid === 0) return;

    const FLIPPED_HORIZONTALLY = 0x80000000;
    const FLIPPED_VERTICALLY = 0x40000000;
    const FLIPPED_DIAGONALLY = 0x20000000;

    const flipH = (gid & FLIPPED_HORIZONTALLY) !== 0;
    const flipV = (gid & FLIPPED_VERTICALLY) !== 0;
    const flipD = (gid & FLIPPED_DIAGONALLY) !== 0;

    const cleanID = gid & 0x1fffffff;
    if (cleanID === 0) return;

    const tileset = findTileset(cleanID);
    if (!tileset) return;

    const localID = cleanID - tileset.firstgid;
    const srcCol = localID % tileset.columns;
    const srcRow = Math.floor(localID / tileset.columns);

    const destCol = index % layer.width;
    const destRow = Math.floor(index / layer.width);
    const destX = destCol * tileW;
    const destY = destRow * tileH;

    // Culling: Nur rendern wenn im Sichtbereich
    if (!camera.isInView(destX, destY, tileW, tileH)) return;

    ctx.save();
    ctx.translate(destX + tileW / 2, destY + tileH / 2);

    if (flipH) ctx.scale(-1, 1);
    if (flipV) ctx.scale(1, -1);
    if (flipD) {
      ctx.rotate(Math.PI / 2);
      ctx.scale(1, -1);
    }

    ctx.drawImage(
      tileset.image,
      srcCol * tileW,
      srcRow * tileH,
      tileW,
      tileH,
      -tileW / 2,
      -tileH / 2,
      tileW,
      tileH
    );

    ctx.restore();
  });
}

function drawObjectLayer(layer, tileW, tileH) {
  layer.objects.forEach((obj) => {
    if (!obj.gid) return;

    // Prüfen ob dieses Objekt noch existiert (nicht aufgesammelt wurde)
    // Nur für Gegenstände-Layer prüfen
    if (layer.name === 'Gegenstände') {
      const stillExists = interactiveObjects.some(io => io.id === obj.id);
      if (!stillExists) return; // Objekt wurde aufgesammelt, nicht rendern
    }

    const cleanID = obj.gid & 0x1fffffff;
    const tileset = findTileset(cleanID);
    if (!tileset) return;

    const localID = cleanID - tileset.firstgid;
    const srcCol = localID % tileset.columns;
    const srcRow = Math.floor(localID / tileset.columns);

    const destX = obj.x;
    const destY = obj.y - obj.height;

    // Culling: Nur rendern wenn im Sichtbereich
    if (!camera.isInView(destX, destY, obj.width, obj.height)) return;

    ctx.drawImage(
      tileset.image,
      srcCol * tileW,
      srcRow * tileH,
      tileW,
      tileH,
      destX,
      destY,
      obj.width,
      obj.height
    );
  });
}

function findTileset(gid) {
  for (let i = mapData.tilesets.length - 1; i >= 0; i--) {
    if (gid >= mapData.tilesets[i].firstgid && tilesetData[i]) {
      return tilesetData[i];
    }
  }
  return null;
}
