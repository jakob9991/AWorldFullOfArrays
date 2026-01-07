import { state } from '../../../core/state/state.js';
import { getObjectInFront } from './objectDetection.js';
import { updateArrayPanelIfNeeded } from './arrayPanel.js';
import { getItemsArray } from '../systems/itemHelpers.js';
import { moveItem } from '../systems/moveItem.js';

/**
 * Interaction Handler
 * Verwaltet Spieler-Objekt-Interaktionen
 */

// Entfernt Kollisionen für ein bestimmtes Objekt (by Name)
function removeCollisionForObject(objectName) {
  // Finde und entferne alle Kollisionsrechtecke die zu diesem Objekt gehören
  const initialLength = state.collisionRects.length;

  state.collisionRects = state.collisionRects.filter(rect => {
    // Prüfe ob der Name des Rechtecks mit dem Objekt-Namen übereinstimmt
    return rect.name !== objectName;
  });

  const removed = initialLength - state.collisionRects.length;
  if (removed > 0) {
  }
}

export function handleInteraction() {
  if (!state.adam) {
    return;
  }

  const objects = getObjectInFront(state.adam.x, state.adam.y, state.adam.width, state.adam.height, state.adam.direction);

  // Prüfe ob wir auf ein Quest-Objekt warten
  if (objects.length > 0 && state.questManager) {
    const currentPhase = state.questManager.getCurrentPhase();

    // Falls aktuelle Phase auf Interaktion wartet
    if (currentPhase && currentPhase.type === 'wait_for_interaction') {
      const questTargetObject = objects.find(obj => obj.objectId === currentPhase.objectId);
      if (questTargetObject) {
        // Dies ist eine Quest-Interaktion - benachrichtigen und beenden
        state.questManager.onInteractWithObject(questTargetObject.objectId);
        return; // Keine Item-Sammlung nach Quest-Interaktion
      }
    }
  }

  // Prüfe ob Objekt eine Quest startet (z.B. Kleiderschrank, Bücherregal)
  const questTrigger = objects.find(o => !o.removable);
  if (questTrigger && state.questManager) {
    const questStarted = state.questManager.startQuestByObject(questTrigger.id);
    if (questStarted) {
      return; // Quest wurde gestartet, keine weitere Interaktion
    }
  }

  // Nimm ein Item (removable) - bei collect/place immer das Quest-Ziel priorisieren
  const currentPhase = state.questManager ? state.questManager.getCurrentPhase() : null;
  let obj = null;

  if (currentPhase && (currentPhase.type === 'collect_item' || currentPhase.type === 'place_item')) {
    obj = objects.find(o => o.removable && o.objectId === currentPhase.objectId) || null;
    if (!obj) {
      const removableIds = objects.filter(o => o.removable).map(o => o.objectId).filter(Boolean);
    }
  } else {
    obj = objects.find(o => o.removable) || null;
  }

  if (obj) {
    // Prüfe ob Item-Sammlung in aktueller Quest-Phase erlaubt ist
    if (state.questManager) {

      // Erlaubt in collect_item (nur das richtige Item) und in place_item (Recovery nach Reload)
      if (currentPhase) {
        const isCollectRequired =
          currentPhase.type === 'collect_item' && currentPhase.objectId === obj.objectId;
        const isPlaceRecovery =
          currentPhase.type === 'place_item' && currentPhase.objectId === obj.objectId;

        if (!isCollectRequired && !isPlaceRecovery) {
          return; // Sammlung blockieren
        }
      }
    }

    // Duplikate abfangen: wenn Item bereits im Inventar/placedItems ist, aus der Welt entfernen
    if (obj.objectId) {
      const alreadyOwned =
        state.inventory.includes(obj.objectId) ||
        state.placedItems.includes(obj.objectId);

      if (alreadyOwned) {
        console.warn('[handleInteraction] Item bereits vorhanden, entferne World-Duplikat:', obj.objectId);

        obj.visible = false;
        obj.parentObject = null;
        removeCollisionForObject(obj.name);

        if (state.worldStateManager) {
          state.worldStateManager.saveWorldState(state, state.mapId);
        }

        updateArrayPanelIfNeeded(true);
        return;
      }
    }
    // Objekt zum Inventar hinzufügen (als vollständiges Objekt für späteres Ablegen)
    if (obj.objectId && state.itemCatalog) {
      const existing = state.itemCatalog[obj.objectId] || {};
      state.itemCatalog[obj.objectId] = {
        id: existing.id ?? obj.id,
        name: existing.name ?? obj.name,
        objectId: obj.objectId,
        type: existing.type ?? obj.type,
        gid: existing.gid ?? obj.gid,
        width: existing.width ?? obj.width,
        height: existing.height ?? obj.height,
        properties: existing.properties ?? obj.properties
      };
    }

    // Finde das Möbelstück, auf dem das Item liegt (falls vorhanden)
    // Durchsuche alle interaktiven Objekte nach einem, das dieses Item in seinem Array hat
    const parentObj = state.interactiveObjects.find(furniture => {
      const items = getItemsArray(furniture);
      return items.includes(obj.objectId);
    });

    moveItem({
      itemId: obj.objectId,
      from: 'world',
      to: 'inventory',
      fromContainer: parentObj || null
    });
    if (parentObj) {
    }

    // Kollisionen für dieses Objekt entfernen (nach Name)
    removeCollisionForObject(obj.name);

    // Get Item Sound abspielen
    if (state.audioManager) {
      state.audioManager.playSoundEffect('getItem');
    }


    // Benachrichtige QuestManager über Objekt-Sammlung
    if (state.questManager && obj.objectId) {
      state.questManager.onCollectObject(obj.objectId);
    } else {
      console.warn('Kein objectId für gesammeltes Objekt:', obj);
    }

    // Persistieren
    if (state.worldStateManager) {
      state.worldStateManager.saveWorldState(state, state.mapId);
    }

    // Array Panel aktualisieren
    updateArrayPanelIfNeeded(true);
  }
}
