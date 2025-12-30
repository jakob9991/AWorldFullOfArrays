import gsap from 'gsap';
import { state, resetArrayPanelCache } from './state.js';

export function getObjectInFront(playerX, playerY, playerWidth, playerHeight, direction) {
  // direction: 0=rechts, 1=oben, 2=links, 3=unten
  const checkDistance = 50; // Wie weit vor dem Spieler pr\u00fcfen

  // Nur die F\u00fc\u00dfe des Spielers verwenden (wie bei der Kollision)
  const hitboxHeight = 15; // H\u00f6he der F\u00fc\u00dfe
  const hitboxOffsetY = 35; // Offset zu den F\u00fc\u00dfen
  const feetY = playerY + hitboxOffsetY; // Y-Position der F\u00fc\u00dfe
  const feetWidth = playerWidth; // Breite bleibt gleich

  // Erstelle ein Rechteck vor den F\u00fc\u00dfen des Spielers basierend auf Blickrichtung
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

  // Pr\u00fcfe AABB (Axis-Aligned Bounding Box) Kollision mit allen interaktiven Objekten
  for (const obj of state.interactiveObjects) {
    // AABB Kollisionserkennung
    const collides = checkRect.x < obj.x + obj.width &&
                     checkRect.x + checkRect.width > obj.x &&
                     checkRect.y < obj.y + obj.height &&
                     checkRect.y + checkRect.height > obj.y;

    if (collides) {
      objects.push(obj);
    }
  }

  // Speichere checkRect global f\u00fcr Debug-Rendering
  window.debugCheckRect = checkRect;

  return objects;
}

export function handleInteraction() {
  if (!state.adam) return;

  const objects = getObjectInFront(state.adam.x, state.adam.y, state.adam.width, state.adam.height, state.adam.direction);

  if (objects.length > 0 && state.questManager) {
    objects.forEach(obj => {
      let id = obj.properties.find(p => p.name === 'objectId');
      state.questManager.onInteractWithObject(id);
    });
  }

  // Pr\u00fcfe ob Objekt eine Quest startet (z.B. Kleiderschrank, B\u00fccherregal)
  const questTrigger = objects.find(o => !o.removable);
  if (questTrigger && state.questManager) {
    const questStarted = state.questManager.startQuestByObject(questTrigger.id);
    if (questStarted) {
      console.log('Quest gestartet durch Objekt:', questTrigger.id);
      return; // Quest wurde gestartet, keine weitere Interaktion
    }
  }

  // Nimm das erste Objekt, das removable ist
  const obj = objects.find(o => o.removable);

  if (obj) {
    // Objekt zum Inventar hinzuf\u00fcgen (als vollst\u00e4ndiges Objekt f\u00fcr sp\u00e4teres Ablegen)
    state.inventory.push({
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

    // Finde das M\u00f6belst\u00fcck, auf dem das Item liegt (falls vorhanden)
    // Durchsuche alle interaktiven Objekte nach einem, das dieses Item in seinem Array hat
    const parentObj = state.interactiveObjects.find(furniture =>
      furniture.items && furniture.items.includes(obj.objectId)
    );

    if (parentObj) {
      // Entferne das Item aus dem items-Array des M\u00f6belst\u00fccks
      const itemIndex = parentObj.items.indexOf(obj.objectId);
      if (itemIndex !== -1) {
        parentObj.items.splice(itemIndex, 1);
        console.log(`Item "${obj.name}" von "${parentObj.name}" entfernt`);
      }
    }

    // Objekt von der Karte entfernen
    const index = state.interactiveObjects.findIndex(o => o.id === obj.id);
    if (index !== -1) {
      state.interactiveObjects.splice(index, 1);
    }

    // Kollisionen f\u00fcr dieses Objekt entfernen (nach Name)
    removeCollisionForObject(obj.name);

    console.log('Objekt aufgesammelt:', obj.name || obj.type);
    console.log('Inventar:', state.inventory);

    // Benachrichtige QuestManager \u00fcber Objekt-Sammlung
    if (state.questManager) {
      state.questManager.onCollectObject(obj.id);
    }

    // Array Panel aktualisieren
    updateArrayPanelIfNeeded(true);
  }
}

// Entfernt Kollisionen f\u00fcr ein bestimmtes Objekt (by Name)
function removeCollisionForObject(objectName) {
  // Finde und entferne alle Kollisionsrechtecke die zu diesem Objekt geh\u00f6ren
  const initialLength = state.collisionRects.length;

  state.collisionRects = state.collisionRects.filter(rect => {
    // Pr\u00fcfe ob der Name des Rechtecks mit dem Objekt-Namen \u00fcbereinstimmt
    return rect.name !== objectName;
  });

  const removed = initialLength - state.collisionRects.length;
  if (removed > 0) {
    console.log(`${removed} Kollision(en) f\u00fcr Objekt "${objectName}" entfernt`);
  }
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

  updateArrayPanelIfNeeded(true);
}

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

export function updateArrayPanelIfNeeded(force = false) {
  if (!state.adam) return;

  const moved = force ||
    state.adam.x !== state.lastArrayPanelX ||
    state.adam.y !== state.lastArrayPanelY ||
    state.adam.direction !== state.lastArrayPanelDirection;

  if (!moved) return;

  updateArrayPanel();

  state.lastArrayPanelX = state.adam.x;
  state.lastArrayPanelY = state.adam.y;
  state.lastArrayPanelDirection = state.adam.direction;
}

export function updateArrayPanel() {
  const objects = getObjectInFront(state.adam.x, state.adam.y, state.adam.width, state.adam.height, state.adam.direction);
  
  if (objects.length > 0 && state.questManager) {
    objects.forEach(obj => {
       const id = obj.properties?.find(p => p.name === 'id')?.value;
      state.questManager.onInteractWithObject(id);
    });
  }


  // Nur Objekte anzeigen, die ein id-Property besitzen (egal ob removable oder nicht)
  const objectsWithArrays = objects.filter(obj =>
    obj.properties?.some(p => p.name === 'id') &&
    obj.properties?.some(p => p.name === 'items')
  );

  // Inventory immer hinzuf\u00fcgen
  const objectsToDisplay = [...objectsWithArrays];
  objectsToDisplay.push({ name: 'inventory', items: state.inventory });

  const nameEl = document.getElementById('array-object-name');
  const contentEl = document.getElementById('array-content');

  if (!nameEl || !contentEl) return;

  nameEl.textContent = 'Arrays im Blick';

  // --- SCHRITT 1: Alte H\u00f6he messen & einfrieren ---
  const oldHeight = contentEl.offsetHeight;
  contentEl.style.height = oldHeight + 'px'; // Fixiert die H\u00f6he, damit nichts springt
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
          // Item ist eine ID (von Moebel) - Lookup: ID \u2192 Objekt \u2192 Name
          const itemObj = state.interactiveObjects.find(o => o.objectId === item);
          displayName = itemObj?.name || item;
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

  // --- SCHRITT 3: Neue H\u00f6he messen ---
  // Wir setzen kurz auf 'auto', damit der Browser berechnet, wie gro\u00df es sein MUSS
  contentEl.style.height = 'auto';
  const newHeight = contentEl.offsetHeight;

  // --- SCHRITT 4: Animieren (nur wenn sich Gr\u00f6\u00dfe \u00e4ndert) ---
  if (oldHeight !== newHeight) {
    gsap.fromTo(contentEl,
      { height: oldHeight }, // Start: Die alte eingefrorene H\u00f6he
      {
        height: newHeight,   // Ziel: Die neue gemessene H\u00f6he
        duration: 0.4,       // Dauer
        ease: "power2.out",  // F\u00fchlt sich nat\u00fcrlich an beim Bremsen
        onComplete: () => {
          // WICHTIG: Am Ende wieder auf 'auto' stellen, 
          // damit das Fenster bei Browser-Resize reagiert
          contentEl.style.height = 'auto';
        }
      }
    );
  } else {
    // Wenn H\u00f6he gleich geblieben ist, sicherstellen, dass 'auto' gesetzt ist
    contentEl.style.height = 'auto';
  }
}

export function getNearbyObjects(playerX, playerY, playerWidth, playerHeight, radius = 40) {
  const nearbyObjects = [];
  const playerCenterX = playerX + playerWidth / 2;
  const playerCenterY = playerY + playerHeight / 2;

  for (const obj of state.interactiveObjects) {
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

export function drawObjectTooltips() {
  const nearbyObjects = getNearbyObjects(state.adam.x, state.adam.y, state.adam.width, state.adam.height, 50);

  nearbyObjects.forEach(obj => {
    const tooltipX = obj.x + obj.width / 2;
    const tooltipY = obj.y - 8; // Etwas \u00fcber dem Objekt

    // Text-Properties
    const text = obj.name || 'Item';
    state.ctx.font = '12px Arial';
    state.ctx.textAlign = 'center';
    state.ctx.textBaseline = 'bottom';

    // Text-Gr\u00f6\u00dfe messen
    const metrics = state.ctx.measureText(text);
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
    state.ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    state.ctx.beginPath();
    state.ctx.moveTo(bgX + radius, bgY);
    state.ctx.lineTo(bgX + bgWidth - radius, bgY);
    state.ctx.quadraticCurveTo(bgX + bgWidth, bgY, bgX + bgWidth, bgY + radius);
    state.ctx.lineTo(bgX + bgWidth, bgY + bgHeight - radius);
    state.ctx.quadraticCurveTo(bgX + bgWidth, bgY + bgHeight, bgX + bgWidth - radius, bgY + bgHeight);
    state.ctx.lineTo(bgX + radius, bgY + bgHeight);
    state.ctx.quadraticCurveTo(bgX, bgY + bgHeight, bgX, bgY + bgHeight - radius);
    state.ctx.lineTo(bgX, bgY + radius);
    state.ctx.quadraticCurveTo(bgX, bgY, bgX + radius, bgY);
    state.ctx.closePath();
    state.ctx.fill();

    // Rand zeichnen
    state.ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    state.ctx.lineWidth = 1;
    state.ctx.stroke();

    // Text zeichnen
    state.ctx.fillStyle = 'white';
    state.ctx.fillText(text, tooltipX, tooltipY);
  });
}
