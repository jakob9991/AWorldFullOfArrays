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

  await questManager.loadQuests(mapId);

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
  // Offset basierend auf Blickrichtung
  // direction: 0=rechts, 1=oben, 2=links, 3=unten
  const checkDistance = 16; // Wie weit vor dem Spieler prüfen

  let checkX = playerX + playerWidth / 2;
  let checkY = playerY + playerHeight / 2;

  switch (direction) {
    case 0: // rechts
      checkX += playerWidth / 2 + checkDistance;
      break;
    case 1: // oben
      checkY -= playerHeight / 2 + checkDistance;
      break;
    case 2: // links
      checkX -= playerWidth / 2 + checkDistance;
      break;
    case 3: // unten
      checkY += playerHeight / 2 + checkDistance;
      break;
  }
  let objects = [];
  // Prüfe ob ein interaktives Objekt an dieser Position ist
  for (const obj of interactiveObjects) {
    const objLeft = obj.x;
    const objRight = obj.x + obj.width;
    const objTop = obj.y;
    const objBottom = obj.y + obj.height;

    if (checkX >= objLeft && checkX <= objRight &&
      checkY >= objTop && checkY <= objBottom) {

      objects.push(obj)
    }

  }


  return objects;
}

// Lädt alle interaktiven Objekte aus dem Gegenstände-Layer
function loadInteractiveObjects() {
  interactiveObjects = [];

  const objectLayer = mapData.layers.find(l => l.name === 'Gegenstände');
  if (!objectLayer || !objectLayer.objects) {
    console.warn('Gegenstände-Layer nicht gefunden!');
    return;
  }

  objectLayer.objects.forEach((obj) => {
    // Parse items aus properties
    let items = [];
    let removable = false;

    if (obj.properties) {
      const itemsProp = obj.properties.find(p => p.name === 'items');
      if (itemsProp) {
        try {
          items = JSON.parse(itemsProp.value);
        } catch (e) {
          console.warn('Konnte items nicht parsen für:', obj.name);
        }
      }

      const removableProp = obj.properties.find(p => p.name === 'removable');
      if (removableProp) {
        removable = removableProp.value === true || removableProp.value === 'true';
      }
    }

    interactiveObjects.push({
      id: obj.id,
      name: obj.name,
      type: obj.type,
      x: obj.x,
      y: obj.y - obj.height, // Tiled speichert y am unteren Rand
      width: obj.width,
      height: obj.height,
      items: items,
      removable: removable,
      properties: obj.properties || []
    });
  });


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
      questManager.onInteractWithObject(obj.name);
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
    // Objekt zum Inventar hinzufügen (als String)
    inventory.push(obj.name || obj.type);

    // Objekt von der Karte entfernen
    const index = interactiveObjects.findIndex(o => o.id === obj.id);
    if (index !== -1) {
      interactiveObjects.splice(index, 1);
    }

    // Kollisionen für dieses Objekt entfernen
    removeCollisionForObject(obj.id);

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

// Entfernt Kollisionen für ein bestimmtes Objekt (by ID)
function removeCollisionForObject(objectId) {
  // Finde und entferne alle Kollisionsrechtecke die zu diesem Objekt gehören
  const initialLength = collisionRects.length;

  collisionRects = collisionRects.filter(rect => {
 
    return rect.objectId !== objectId && rect.linkedObjectId !== objectId;
  });

  const removed = initialLength - collisionRects.length;
  if (removed > 0) {
    console.log(`${removed} Kollision(en) für Objekt ${objectId} entfernt`);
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
    const linkedObjectId = obj.properties?.find(p => p.name === 'linkedObjectId')?.value;
   
    if (hasCollide !== false) {
      collisionRects.push({
        x: obj.x,
        y: obj.y,
        width: obj.width,
        height: obj.height,
        name: obj.name || obj.type || 'Collision',
        objectId: obj.id, // Eigene ID
        linkedObjectId: linkedObjectId // ID des verknüpften Gegenstands (optional)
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
  }

  // Kollisionsobjekte rot umranden (Debug)
  drawCollisionBoxes();

  // Kamera-Transformation zurücksetzen
  camera.reset(ctx);

  requestAnimationFrame(gameLoop);
}

function drawCollisionBoxes() {
  ctx.strokeStyle = 'red';
  ctx.lineWidth = 2 / SCALE; // Anpassen an die Kamera-Skalierung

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
      questManager.onInteractWithObject(obj.name);
    });
  }
  // Floor und Inventory immer hinzufügen
  const objectsToDisplay = [...objects];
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
        html += `<div class="array-item"><span class="array-index">[${index}]</span> "${item}"${isLast ? '' : ','}</div>`;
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