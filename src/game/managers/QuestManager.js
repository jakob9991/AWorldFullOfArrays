// src/game/QuestManager.js
import { state } from '../state/state.js';
import { calculateDropZonesForFurniture } from '../world/dropZones.js';

export default class QuestManager {
  constructor() {
    this.quests = null;
    this.currentQuest = null;
    this.currentPhaseIndex = -1;
    this.completedQuests = [];
    this.questTriggers = new Map();
    this.levelIndex = this.getProgressFromStorage();

    // Tracking für scan_objects Phase
    this.scannedObjects = new Set(); // IDs der gescannten Objekte
  }

  getProgressFromStorage() {
    const stored = localStorage.getItem('levelIndex');
    if (stored) {
      return parseInt(stored, 10);
    }
    return 1; // Default: Level 1
  }

  saveProgress() {
    localStorage.setItem('levelIndex', this.levelIndex.toString());
    console.log(`[QuestManager] Progress saved: Level ${this.levelIndex}`);
  }

  // Speichert den aktuellen Quest-Fortschritt
  saveQuestProgress() {
    if (!this.currentQuest || !this.mapId) return;

    const progressData = {
      mapId: this.mapId,
      levelIndex: this.levelIndex,
      questId: this.currentQuest.id,
      phaseIndex: this.currentPhaseIndex,
      completedQuests: this.completedQuests
    };

    const key = `questProgress_level${this.levelIndex}_${this.mapId}`;
    localStorage.setItem(key, JSON.stringify(progressData));
    console.log(`[QuestManager] Quest progress saved:`, progressData);
  }

  // Lädt den Quest-Fortschritt
  loadQuestProgress() {
    if (!this.mapId) return null;

    const key = `questProgress_level${this.levelIndex}_${this.mapId}`;
    const stored = localStorage.getItem(key);

    if (stored) {
      try {
        const progressData = JSON.parse(stored);
        console.log(`[QuestManager] Quest progress loaded:`, progressData);
        return progressData;
      } catch (e) {
        console.error('[QuestManager] Failed to parse quest progress:', e);
        return null;
      }
    }
    return null;
  }

  // Löscht den Quest-Fortschritt (z.B. nach Level-Abschluss)
  clearQuestProgress() {
    if (!this.mapId) return;

    const key = `questProgress_level${this.levelIndex}_${this.mapId}`;
    localStorage.removeItem(key);
    console.log(`[QuestManager] Quest progress cleared for level ${this.levelIndex}`);
  }

  // Lädt Quests für eine bestimmte Map
  async loadQuests(mapId) {
    try {
      const response = await fetch(`quests/level_${this.levelIndex}/${mapId}_level_${this.levelIndex}_quests.json`);
      const data = await response.json();
      this.quests = data.quests;
      this.mapId = mapId;

      // Build trigger mapping (objectId -> questId)
      this.quests.forEach(quest => {
        if (quest.triggerObjectId) {
          this.questTriggers.set(quest.triggerObjectId, quest.id);
        }
      });

      console.log(`[QuestManager] Loaded ${this.quests.length} quests for ${mapId} level ${this.levelIndex}`);

      // Versuche gespeicherten Fortschritt zu laden
      const savedProgress = this.loadQuestProgress();
      if (savedProgress && savedProgress.questId) {
        // Restore completed quests
        this.completedQuests = savedProgress.completedQuests || [];

        // Prüfe ob die gespeicherte Quest bereits abgeschlossen ist
        if (this.completedQuests.includes(savedProgress.questId)) {
          console.log(`[QuestManager] Saved quest ${savedProgress.questId} already completed, checking for next quest`);

          // Finde die nächste Quest in der Kette
          const completedQuest = this.quests.find(q => q.id === savedProgress.questId);
          if (completedQuest && completedQuest.nextQuestId) {
            this.startQuest(completedQuest.nextQuestId);
          }
        } else {
          // Restore current quest (nur wenn nicht abgeschlossen)
          const quest = this.quests.find(q => q.id === savedProgress.questId);
          if (quest) {
            // Prüfe ob phaseIndex gültig ist
            if (savedProgress.phaseIndex < quest.phases.length) {
              this.currentQuest = quest;
              this.currentPhaseIndex = savedProgress.phaseIndex;
              console.log(`[QuestManager] Restored progress: ${savedProgress.questId} phase ${savedProgress.phaseIndex}`);

              // UI Update: Quest wiederherstellen mit bereits abgeschlossenen Objectives
              if (state.uiQuestLog) {
                const objectives = this.extractObjectivesFromQuest(quest);
                state.uiQuestLog.addQuest(quest.id, quest.name, objectives);

                // Markiere bereits abgeschlossene Objectives
                for (let i = 0; i < savedProgress.phaseIndex; i++) {
                  const objectiveIndex = this.getObjectiveIndexForPhase(i);
                  if (objectiveIndex !== -1) {
                    state.uiQuestLog.completeObjective(quest.id, objectiveIndex);
                  }
                }
              }

              // Execute current phase
              this.executeCurrentPhase();
            } else {
              console.warn(`[QuestManager] Invalid phase index ${savedProgress.phaseIndex} for quest ${savedProgress.questId}`);
            }
          }
        }
      } else {
        // Keine gespeicherten Daten - starte Auto-Start Quests
        const autoStartQuest = this.quests.find(q => q.autoStart === true);
        if (autoStartQuest) {
          this.startQuest(autoStartQuest.id);
        }
      }

      return true;
    } catch (error) {
      console.error('[QuestManager] Failed to load quests:', error);
      return false;
    }
  }

  // Startet eine Quest basierend auf questId
  startQuest(questId) {
    const quest = this.quests.find(q => q.id === questId);
    if (!quest) {
      console.error(`[QuestManager] Quest not found: ${questId}`);
      return false;
    }

    if (this.completedQuests.includes(questId)) {
      console.log(`[QuestManager] Quest already completed: ${questId}`);
      return false;
    }

    this.currentQuest = quest;
    this.currentPhaseIndex = 0;
    console.log(`[QuestManager] Started quest: ${questId}`);

    // UI Update: Quest zum Quest-Log hinzufügen
    if (state.uiQuestLog) {
      const objectives = this.extractObjectivesFromQuest(quest);
      state.uiQuestLog.addQuest(quest.id, quest.name, objectives);
    }

    // Execute first phase
    this.executeCurrentPhase();

    // Speichere Fortschritt beim Quest-Start
    this.saveQuestProgress();

    return true;
  }

  // Extrahiert alle Objectives aus einer Quest
  extractObjectivesFromQuest(quest) {
    const objectives = [];
    quest.phases.forEach(phase => {
      if (phase.objective) {
        objectives.push(phase.objective);
      }
    });
    return objectives;
  }

  // Startet Quest basierend auf Objekt-Interaktion
  startQuestByObject(objectId) {
    const questId = this.questTriggers.get(objectId);
    if (questId) {
      return this.startQuest(questId);
    }
    return false;
  }

  // Führt die aktuelle Phase aus
  executeCurrentPhase() {
    if (!this.currentQuest || this.currentPhaseIndex < 0) return;

    const phase = this.currentQuest.phases[this.currentPhaseIndex];
    if (!phase) {
      console.error('[QuestManager] Invalid phase index');
      return;
    }

    console.log(`[QuestManager] Executing phase ${this.currentPhaseIndex}: ${phase.type}`);

    switch (phase.type) {
      case 'dialogue':
        this.executeDialoguePhase(phase);
        break;

      case 'code_challenge':
        this.executeCodeChallengePhase(phase);
        break;

      case 'collect_item':
        this.executeCollectItemPhase(phase);
        break;

      case 'observe':
        this.executeObservePhase(phase);
        break;

      case 'wait_for_interaction':
        this.executeWaitForInteractionPhase(phase);
        break;

      case 'place_item':
        this.executePlaceItemPhase(phase);
        break;

      case 'scan_objects':
        this.executeScanObjectsPhase(phase);
        break;

      default:
        console.error(`[QuestManager] Unknown phase type: ${phase.type}`);
    }
  }

  // Phase-Typen
  executeDialoguePhase(phase) {
    if (state.dialogueManager) {
      state.dialogueManager.show(phase.dialogueId, () => {
        // Auto-complete dialogue phase when dialogue ends
        if (phase.autoComplete !== false) {
          console.log("Finished")
          this.completeCurrentPhase();
          
        }
      });
    } else {
      console.warn('[QuestManager] DialogueManager not available');
      // Fallback: auto-complete
      this.completeCurrentPhase();
    }
  }

  executeCodeChallengePhase(phase) {
    // Open the bottom panel (code editor) using UIControls
    if (state.uiControls) {
      state.uiControls.openTerminal();
    }

    // Show teaching moment dialogue if present
    if (phase.teachingMoment && phase.teachingMoment.dialogueId && state.dialogueManager) {
      console.log(`[QuestManager] Showing teaching moment: ${phase.teachingMoment.dialogueId}`);
      state.dialogueManager.show(phase.teachingMoment.dialogueId);
    }

    if (state.codeEditor) {
      state.codeEditor.loadChallenge({
        code: phase.codeTemplate,
        expectedOutput: phase.expectedOutput,
        hints: phase.hints || {},  // Now expects object, not array
        challengeType: phase.challengeType || 'fill-blank',  // NEW: Challenge type
        readOnly: phase.readOnly || false,
        onSuccess: () => {
          state.codeEditor.setCode('');
          // Auto-close terminal after successful code challenge
          if (state.uiControls) {
            state.uiControls.closeTerminal();
          }
          this.completeCurrentPhase();
        }
      });
    } else {
      console.warn('[QuestManager] CodeEditor not available');
      // Fallback: auto-complete
      this.completeCurrentPhase();
    }
  }

  executeCollectItemPhase(phase) {
    const alreadyOwned =
      (state.inventory || []).some(item => item.objectId === phase.objectId) ||
      (state.placedItems || []).some(item => item.objectId === phase.objectId);

    if (alreadyOwned) {
      console.log(`[QuestManager] Item already collected: ${phase.objectId} -> auto-completing phase`);
      this.completeCurrentPhase();
      return;
    }

    // Collect-Phase wird extern durch collectObject() getriggert
    console.log(`[QuestManager] Waiting for collection: ${phase.objectId}`);

    // Show hint dialogue if available
    if (phase.hintDialogueId && state.dialogueManager) {
      state.dialogueManager.show(phase.hintDialogueId);
    }
  }

  executeObservePhase(phase) {
    // Observe-Phase: Zeige nur Dialogue, keine Aktion erforderlich

    if (phase.dialogueId && state.dialogueManager) {
      state.dialogueManager.show(phase.dialogueId, () => {
    
        this.completeCurrentPhase();
      });
    } else {
    
      this.completeCurrentPhase();
    }
  }

  executeWaitForInteractionPhase(phase) {
    // Wait-Phase: Warte bis Spieler mit Objekt interagiert
    console.log(`[QuestManager] Waiting for interaction with: ${phase.objectId}`);

    // Zeige optional einen Hinweis-Dialog
    if (phase.hintDialogueId && state.dialogueManager) {
      state.dialogueManager.show(phase.hintDialogueId);
    }

    // Phase wird durch onInteractWithObject() abgeschlossen
  }

  executePlaceItemPhase(phase) {
    const alreadyPlaced = (state.placedItems || []).some(item => item.objectId === phase.objectId);

    if (alreadyPlaced) {
      console.log(`[QuestManager] Item already placed: ${phase.objectId} -> auto-completing phase`);
      state.currentDropZones = null;
      this.completeCurrentPhase();
      return;
    }

    // Place-Phase: Warte bis Spieler Item an Drop-Zone ablegt
    console.log(`[QuestManager] Waiting for item placement: ${phase.objectId} near ${phase.targetFurniture}`);

    // Berechne Drop-Zonen neben dem Zielmöbel
    state.currentDropZones = calculateDropZonesForFurniture(phase.targetFurniture);

    // Zeige optional einen Hinweis-Dialog
    if (phase.hintDialogueId && state.dialogueManager) {
      state.dialogueManager.show(phase.hintDialogueId);
    }

    // Phase wird durch onPlaceItem() abgeschlossen
  }

  executeScanObjectsPhase(phase) {
    // Scan-Phase: Spieler muss X verschiedene Objekte scannen
    console.log(`[QuestManager] Waiting for ${phase.requiredScans} object scans`);

    // Reset scanned objects für diese Phase
    this.scannedObjects.clear();

    // Zeige Hint-Dialog falls vorhanden
    if (phase.hintDialogueId && state.dialogueManager) {
      state.dialogueManager.show(phase.hintDialogueId);
    }

    // UI Update: Initialisiere Counter
    if (state.uiQuestLog && phase.objective) {
      const objectiveIndex = this.getObjectiveIndexForPhase(this.currentPhaseIndex);
      if (objectiveIndex !== -1) {
        state.uiQuestLog.updateObjectiveProgress(
          this.currentQuest.id,
          objectiveIndex,
          0,
          phase.requiredScans
        );
      }
    }

    // Phase wird durch onObjectScanned() abgeschlossen
  }

  // Wird aufgerufen wenn Spieler mit einem Objekt interagiert
  onInteractWithObject(objectId) {
 
    if (!this.currentQuest) return;
    const currentPhase = this.currentQuest.phases[this.currentPhaseIndex];
    if(!currentPhase) return;
    console.log("looking for", currentPhase, "found", objectId)
    if (currentPhase && currentPhase.type === 'wait_for_interaction') {
      if (currentPhase.objectId === objectId) {
        console.log(`[QuestManager] Interacted with required object: ${objectId}`);
        this.completeCurrentPhase();
      }
    }
  }

  // Wird aufgerufen wenn Spieler ein Objekt einsammelt
  onCollectObject(objectId) {
    if (!this.currentQuest) return;

    const currentPhase = this.currentQuest.phases[this.currentPhaseIndex];
    if (currentPhase && currentPhase.type === 'collect_item') {
      if (currentPhase.objectId === objectId) {
        console.log(`[QuestManager] Collected required item: ${objectId}`);
        this.completeCurrentPhase();
      }
    }
  }

  // Wird aufgerufen wenn Spieler ein Item auf Drop-Zone ablegt
  onPlaceItem(objectId) {
    if (!this.currentQuest) return;

    const currentPhase = this.currentQuest.phases[this.currentPhaseIndex];
    if (currentPhase && currentPhase.type === 'place_item') {
      if (currentPhase.objectId === objectId) {
        console.log(`[QuestManager] Placed required item: ${objectId}`);

        // Lösche Drop-Zones
        state.currentDropZones = null;

        this.completeCurrentPhase();
      }
    }
  }

  // Wird aufgerufen wenn ein Objekt im Scanner angezeigt wird
  onObjectScanned(objectId) {
    if (!this.currentQuest) return;

    const currentPhase = this.currentQuest.phases[this.currentPhaseIndex];
    if (currentPhase && currentPhase.type === 'scan_objects') {
      // Füge zur Set hinzu (verhindert Duplikate)
      if (!this.scannedObjects.has(objectId)) {
        this.scannedObjects.add(objectId);
        const currentCount = this.scannedObjects.size;

        console.log(`[QuestManager] Object scanned: ${objectId} (${currentCount}/${currentPhase.requiredScans})`);

        // UI Update: Counter aktualisieren
        if (state.uiQuestLog && currentPhase.objective) {
          const objectiveIndex = this.getObjectiveIndexForPhase(this.currentPhaseIndex);
          if (objectiveIndex !== -1) {
            state.uiQuestLog.updateObjectiveProgress(
              this.currentQuest.id,
              objectiveIndex,
              currentCount,
              currentPhase.requiredScans
            );
          }
        }

        // Prüfe ob genug gescannt wurden
        if (currentCount >= currentPhase.requiredScans) {
          console.log(`[QuestManager] Required scans completed!`);
          this.completeCurrentPhase();
        }
      }
    }
  }

  // Schließt die aktuelle Phase ab und geht zur nächsten
  completeCurrentPhase() {
    if (!this.currentQuest) return;

    console.log(`[QuestManager] Completed phase ${this.currentPhaseIndex}`);

    // UI Update: Markiere das Objective als abgeschlossen (wenn es eines hat)
    const completedPhase = this.currentQuest.phases[this.currentPhaseIndex];
    if (completedPhase && completedPhase.objective && state.uiQuestLog) {
      const willCompleteQuest = this.currentPhaseIndex + 1 >= this.currentQuest.phases.length;

      // Finde den Objective-Index basierend auf allen Objectives mit Text
      const objectiveIndex = this.getObjectiveIndexForPhase(this.currentPhaseIndex);
      if (objectiveIndex !== -1) {
        state.uiQuestLog.completeObjective(this.currentQuest.id, objectiveIndex);

        // Teilziel-Sound (nicht beim finalen Quest-Abschluss)
        if (!willCompleteQuest && state.audioManager) {
          state.audioManager.playSoundEffect('part_success');
        }
      }
    }

    this.currentPhaseIndex++;

    // Check if quest is complete
    if (this.currentPhaseIndex >= this.currentQuest.phases.length) {
      this.completeQuest();
    } else {
      // Execute next phase
      this.executeCurrentPhase();

      // Speichere Fortschritt nach jeder Phase
      this.saveQuestProgress();
    }
  }

  // Findet den Objective-Index für eine bestimmte Phase
  getObjectiveIndexForPhase(phaseIndex) {
    let objectiveIndex = 0;
    for (let i = 0; i < phaseIndex; i++) {
      if (this.currentQuest.phases[i].objective) {
        objectiveIndex++;
      }
    }
    // Prüfe ob die aktuelle Phase ein Objective hat
    if (this.currentQuest.phases[phaseIndex].objective) {
      return objectiveIndex;
    }
    return -1;
  }

  // Schließt die gesamte Quest ab
  completeQuest() {
    if (!this.currentQuest) return;

    console.log(`[QuestManager] Quest completed: ${this.currentQuest.id}`);
    this.completedQuests.push(this.currentQuest.id);

    // Success Sound abspielen
    if (state.audioManager) {
      state.audioManager.playSoundEffect('success');
    }

    // UI Update: Quest als abgeschlossen markieren
    if (state.uiQuestLog) {
      state.uiQuestLog.completeQuest(this.currentQuest.id);
    }

    // Reward handling
    if (this.currentQuest.reward) {
      this.giveReward(this.currentQuest.reward);
    }

    // Completion dialogue
    if (this.currentQuest.completionDialogueId && state.dialogueManager) {
      state.dialogueManager.show(this.currentQuest.completionDialogueId);
    }

    // NEU: Prüfe ob alle Quests für aktuelles Level fertig sind
    const allQuestsCompleted = this.quests.every(q =>
      this.completedQuests.includes(q.id) || q.autoStart === true
    );

    if (allQuestsCompleted) {
      this.onLevelCompleted();
    }

    // Check for next quest in chain
    const nextQuestId = this.currentQuest.nextQuestId;

    // Reset current quest BEFORE saving
    this.currentQuest = null;
    this.currentPhaseIndex = -1;

    if (nextQuestId) {
      // Auto-start next quest after a delay
      setTimeout(() => {
        this.startQuest(nextQuestId);
      }, 1000);
    }
  }

  /**
   * Wird aufgerufen wenn ein Level abgeschlossen wurde
   */
  onLevelCompleted() {
    console.log(`🎉 [QuestManager] Level ${this.levelIndex} completed!`);

    // Lösche Quest-Fortschritt für dieses Level (es ist ja abgeschlossen)
    this.clearQuestProgress();

    // Erhöhe Level
    this.levelIndex++;
    this.saveProgress();

    // Benachrichtige RoomManager
    if (state.roomManager) {
      state.roomManager.unlockRoomByLevel(this.levelIndex);

      // Update Doors
      if (state.doorSystem) {
        state.doorSystem.updateDoors();
      }
    }

    // Zeige Level-Up Nachricht
    this.showLevelUpMessage();
  }

  /**
   * Zeigt Level-Up Nachricht
   */
  showLevelUpMessage() {
    console.log(`✨ Level ${this.levelIndex} freigeschaltet!`);

    // Optional: Dialogue anzeigen
    // if (state.dialogueManager) {
    //   state.dialogueManager.showNotification(`Level ${this.levelIndex} erreicht!`);
    // }
  }

  // Belohnungen vergeben
  giveReward(reward) {
    console.log('[QuestManager] Reward:', reward);

    if (reward.item) {
      // Add item to inventory
      if (window.inventory) {
        window.inventory.addItem(reward.item);
      }
    }

    if (reward.unlockedFeature) {
      // Unlock feature (e.g., "code_editor_fill_in_blanks")
      if (window.gameState) {
        window.gameState.unlockFeature(reward.unlockedFeature);
      }
    }
  }

  // Prüft ob eine Quest bereits abgeschlossen ist
  isQuestCompleted(questId) {
    return this.completedQuests.includes(questId);
  }

  // Gibt die aktuelle Quest zurück
  getCurrentQuest() {
    return this.currentQuest;
  }

  // Gibt die aktuelle Phase zurück
  getCurrentPhase() {
    if (!this.currentQuest || this.currentPhaseIndex < 0) return null;
    return this.currentQuest.phases[this.currentPhaseIndex];
  }

  // Debug: Skip current phase
  skipPhase() {
    console.log('[QuestManager] Skipping phase (debug)');
    this.completeCurrentPhase();
  }
}
