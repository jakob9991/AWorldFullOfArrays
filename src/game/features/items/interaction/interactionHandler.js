import { state } from '../../../core/state/state.js';
import { getObjectInFront } from './objectDetection.js';

/**
 * Interaction Handler
 * Verwaltet Spieler-Objekt-Interaktionen (nur für Quests)
 * Items können nur noch per Code bewegt werden
 */

export function handleInteraction() {
  if (!state.adam) {
    return;
  }

  const objects = getObjectInFront(state.adam.x, state.adam.y, state.adam.width, state.adam.height, state.adam.direction);

  // Prüfe ob wir auf ein Quest-Objekt warten (Furniture-Interaktion für wait_for_interaction)
  if (objects.length > 0 && state.questManager) {
    const currentPhase = state.questManager.getCurrentPhase();

    // Falls aktuelle Phase auf Interaktion wartet
    if (currentPhase && currentPhase.type === 'wait_for_interaction') {
      const questTargetObject = objects.find(obj => obj.objectId === currentPhase.objectId);
      if (questTargetObject) {
        // Dies ist eine Quest-Interaktion - benachrichtigen und beenden
        state.questManager.onInteractWithObject(questTargetObject.objectId);
        return;
      }
    }
  }

  // Prüfe ob Objekt eine Quest startet (z.B. Kleiderschrank, Bücherregal)
  const questTrigger = objects.find(o => !o.removable);
  if (questTrigger && state.questManager) {
    const questStarted = state.questManager.startQuestByObject(questTrigger.objectId || questTrigger.id);
    if (questStarted) {
      return; // Quest wurde gestartet, keine weitere Interaktion
    }
  }

  // Item pickup removed - items can only be moved via code now
}
