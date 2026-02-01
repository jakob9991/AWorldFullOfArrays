import { state } from '../../../core/state/state.js';

/**
 * Quest Object Highlighting
 * Hebt Quest-Objekte auf der Map hervor
 */

export function drawQuestHighlights(camera) {
  let targetObjectId = null;

  // 1. Priorität: Manuelles Dialogue-Highlighting
  if (state.dialogueHighlightedObject) {
    targetObjectId = state.dialogueHighlightedObject;
  }
  // 2. Priorität: Quest-basiertes Highlighting
  else if (state.questManager && state.questManager.currentQuest) {
    const currentPhase = state.questManager.getCurrentPhase();
    if (currentPhase) {
      // Bestimme welches Objekt highlighted werden soll
      if (currentPhase.type === 'wait_for_interaction') {
        targetObjectId = currentPhase.objectId;
      } else if (currentPhase.type === 'wait_for_scan') {
        targetObjectId = currentPhase.objectId;
      } else if (currentPhase.type === 'collect_item') {
        targetObjectId = currentPhase.objectId;
      }
    }
  }

  if (!targetObjectId) return;

  // Finde das Objekt in state.interactiveObjects (bereits mit korrekter Y-Koordinate)
  const targetObject = state.interactiveObjects.find(obj => obj.objectId === targetObjectId);
  if (!targetObject || targetObject.visible === false) return;

  // Berechne Highlight-Position
  // state.interactiveObjects haben bereits die korrigierte Y-Koordinate
  const objX = targetObject.x;
  const objY = targetObject.y;
  const objWidth = targetObject.width;
  const objHeight = targetObject.height;

  // Nur rendern wenn im Sichtbereich
  if (!camera.isInView(objX, objY, objWidth, objHeight)) return;

  // Pulsierender Effekt (basierend auf Zeit)
  const time = Date.now() / 1000;
  const pulse = Math.sin(time * 3) * 0.3 + 0.7; // Oszilliert zwischen 0.4 und 1.0

  // Zeichne Glow-Effekt
  state.ctx.save();

  // Äußerer Glow (größer, transparenter)
  state.ctx.shadowBlur = 20 * pulse;
  state.ctx.shadowColor = 'rgba(255, 215, 0, ' + (0.8 * pulse) + ')'; // Gold
  state.ctx.strokeStyle = 'rgba(255, 215, 0, ' + (0.6 * pulse) + ')';
  state.ctx.lineWidth = 4;

  // Zeichne Rechteck um das Objekt
  state.ctx.strokeRect(
    objX - 8,
    objY - 8,
    objWidth + 16,
    objHeight + 16
  );

  // Innerer Glow (kleiner, intensiver)
  state.ctx.shadowBlur = 10 * pulse;
  state.ctx.shadowColor = 'rgba(255, 255, 100, ' + (1.0 * pulse) + ')'; // Heller Gelb
  state.ctx.strokeStyle = 'rgba(255, 255, 100, ' + (0.8 * pulse) + ')';
  state.ctx.lineWidth = 2;

  state.ctx.strokeRect(
    objX - 4,
    objY - 4,
    objWidth + 8,
    objHeight + 8
  );

  // Optional: Pfeil oder Icon darüber
  drawQuestMarker(objX + objWidth / 2, objY - 20, pulse);

  state.ctx.restore();
}

function drawQuestMarker(x, y, pulse) {
  state.ctx.save();

  // Floating Animation (auf und ab)
  const time = Date.now() / 1000;
  const floatOffset = Math.sin(time * 2) * 5;
  y += floatOffset;

  // Ausrufezeichen oder Quest-Marker
  state.ctx.font = 'bold 24px Arial';
  state.ctx.textAlign = 'center';
  state.ctx.textBaseline = 'middle';

  // Shadow für bessere Sichtbarkeit
  state.ctx.shadowBlur = 10;
  state.ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';

  // Gelber Marker mit Pulsieren
  state.ctx.fillStyle = 'rgba(255, 215, 0, ' + pulse + ')';
  state.ctx.fillText('!', x, y);

  // Outline für noch bessere Sichtbarkeit
  state.ctx.strokeStyle = 'rgba(0, 0, 0, ' + (0.8 * pulse) + ')';
  state.ctx.lineWidth = 3;
  state.ctx.strokeText('!', x, y);

  state.ctx.restore();
}

/**
 * Manuelles Object-Highlighting (für Dialogues)
 */
export function highlightObject(objectId) {
  if (!objectId) {
    console.warn('[ObjectHighlighting] No objectId provided');
    return false;
  }

  // Prüfe ob Objekt existiert
  const targetObject = state.interactiveObjects?.find(obj => obj.objectId === objectId);
  if (!targetObject) {
    console.warn('[ObjectHighlighting] Object not found:', objectId);
    return false;
  }

  state.dialogueHighlightedObject = objectId;
  return true;
}

export function clearObjectHighlight() {
  state.dialogueHighlightedObject = null;
}
