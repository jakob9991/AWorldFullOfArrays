import { state } from '../../state/state.js';
import { getObjectInFront } from './objectDetection.js';
import { updateArrayPanelIfNeeded } from './arrayPanel.js';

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
    console.log(`${removed} Kollision(en) für Objekt "${objectName}" entfernt`);
  }
}

export function handleInteraction() {
  console.log('[handleInteraction] Called!');
  if (!state.adam) {
    console.log('[handleInteraction] No adam, returning');
    return;
  }

  const objects = getObjectInFront(state.adam.x, state.adam.y, state.adam.width, state.adam.height, state.adam.direction);
  console.log('[handleInteraction] Objects found:', objects.length, objects);

  // Prüfe ob wir auf ein Quest-Objekt warten
  if (objects.length > 0 && state.questManager) {
    const currentPhase = state.questManager.getCurrentPhase();

    // Falls aktuelle Phase auf Interaktion wartet
    if (currentPhase && currentPhase.type === 'wait_for_interaction') {
      const questTargetObject = objects.find(obj => obj.objectId === currentPhase.objectId);
      if (questTargetObject) {
        // Dies ist eine Quest-Interaktion - benachrichtigen und beenden
        state.questManager.onInteractWithObject(questTargetObject.objectId);
        console.log('Quest-Interaktion durchgeführt:', questTargetObject.objectId);
        return; // Keine Item-Sammlung nach Quest-Interaktion
      }
    }
  }

  // Prüfe ob Objekt eine Quest startet (z.B. Kleiderschrank, Bücherregal)
  const questTrigger = objects.find(o => !o.removable);
  if (questTrigger && state.questManager) {
    const questStarted = state.questManager.startQuestByObject(questTrigger.id);
    if (questStarted) {
      console.log('Quest gestartet durch Objekt:', questTrigger.id);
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
      console.log('[handleInteraction] Required item not in front:', currentPhase.objectId, 'removable in front:', removableIds);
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
          console.log('[handleInteraction] Item-Sammlung nicht erlaubt in aktueller Quest-Phase:', currentPhase.type);
          return; // Sammlung blockieren
        }
      }
    }

    // Duplikate abfangen: wenn Item bereits im Inventar/placedItems ist, aus der Welt entfernen
    if (obj.objectId) {
      const alreadyOwned =
        state.inventory.some(i => i.objectId === obj.objectId) ||
        state.placedItems.some(i => i.objectId === obj.objectId);

      if (alreadyOwned) {
        console.warn('[handleInteraction] Item bereits vorhanden, entferne World-Duplikat:', obj.objectId);

        const index = state.interactiveObjects.findIndex(o => o.id === obj.id);
        if (index !== -1) {
          state.interactiveObjects.splice(index, 1);
        }
        removeCollisionForObject(obj.name);

        if (state.worldStateManager) {
          state.worldStateManager.saveWorldState(state, state.mapId);
        }

        updateArrayPanelIfNeeded(true);
        return;
      }
    }
    // Objekt zum Inventar hinzufügen (als vollständiges Objekt für späteres Ablegen)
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

    // Finde das Möbelstück, auf dem das Item liegt (falls vorhanden)
    // Durchsuche alle interaktiven Objekte nach einem, das dieses Item in seinem Array hat
    const parentObj = state.interactiveObjects.find(furniture =>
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
    const index = state.interactiveObjects.findIndex(o => o.id === obj.id);
    if (index !== -1) {
      state.interactiveObjects.splice(index, 1);
    }

    // Kollisionen für dieses Objekt entfernen (nach Name)
    removeCollisionForObject(obj.name);

    // Get Item Sound abspielen
    if (state.audioManager) {
      state.audioManager.playSoundEffect('getItem');
    }

    console.log('Objekt aufgesammelt:', obj.name || obj.type);
    console.log('Objekt objectId:', obj.objectId);
    console.log('Inventar:', state.inventory);

    // Benachrichtige QuestManager über Objekt-Sammlung
    if (state.questManager && obj.objectId) {
      console.log('Calling onCollectObject with:', obj.objectId);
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
