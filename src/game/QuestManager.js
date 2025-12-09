// src/game/QuestManager.js
export default class QuestManager {
  constructor() {
    this.quests = null;
    this.currentQuest = null;
    this.currentPhaseIndex = -1;
    this.completedQuests = [];
    this.questTriggers = new Map(); // objectId -> questId mapping
  }

  // Lädt Quests für eine bestimmte Map
  async loadQuests(mapId) {
    try {
      const response = await fetch(`quests/${mapId}_quests.json`);
      const data = await response.json();
      this.quests = data.quests;
      this.mapId = mapId;

      // Build trigger mapping (objectId -> questId)
      this.quests.forEach(quest => {
        if (quest.triggerObjectId) {
          this.questTriggers.set(quest.triggerObjectId, quest.id);
        }
      });

      console.log(`[QuestManager] Loaded ${this.quests.length} quests for ${mapId}`);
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

    // Execute first phase
    this.executeCurrentPhase();
    return true;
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

      default:
        console.error(`[QuestManager] Unknown phase type: ${phase.type}`);
    }
  }

  // Phase-Typen
  executeDialoguePhase(phase) {
    if (window.dialogueManager) {
      window.dialogueManager.show(phase.dialogueId, () => {
        // Auto-complete dialogue phase when dialogue ends
        if (phase.autoComplete !== false) {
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
    console
    if (window.codeEditor) {
      window.codeEditor.loadChallenge({
        code: phase.codeTemplate,
        expectedOutput: phase.expectedOutput,
        hints: phase.hints || [],
        readOnly: phase.readOnly || false,
        onSuccess: () => {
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
    // Collect-Phase wird extern durch collectObject() getriggert
    console.log(`[QuestManager] Waiting for collection: ${phase.objectId}`);

    // Show hint dialogue if available
    if (phase.hintDialogueId && window.dialogueManager) {
      window.dialogueManager.show(phase.hintDialogueId);
    }
  }

  executeObservePhase(phase) {
    // Observe-Phase: Zeige nur Dialogue, keine Aktion erforderlich
    if (phase.dialogueId && window.dialogueManager) {
      window.dialogueManager.show(phase.dialogueId, () => {
        this.completeCurrentPhase();
      });
    } else {
      // Auto-complete wenn kein Dialogue
      this.completeCurrentPhase();
    }
  }

  executeWaitForInteractionPhase(phase) {
    // Wait-Phase: Warte bis Spieler mit Objekt interagiert
    console.log(`[QuestManager] Waiting for interaction with: ${phase.objectId}`);

    // Zeige optional einen Hinweis-Dialog
    if (phase.hintDialogueId && window.dialogueManager) {
      window.dialogueManager.show(phase.hintDialogueId);
    }

    // Phase wird durch onInteractWithObject() abgeschlossen
  }

  // Wird aufgerufen wenn Spieler mit einem Objekt interagiert
  onInteractWithObject(objectId) {
    if (!this.currentQuest) return;
    const currentPhase = this.currentQuest.phases[this.currentPhaseIndex];
    if(!currentPhase) return;
    console.log("lookng for", currentPhase.objectId, "Found: ", objectId)
    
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

  // Schließt die aktuelle Phase ab und geht zur nächsten
  completeCurrentPhase() {
    if (!this.currentQuest) return;

    console.log(`[QuestManager] Completed phase ${this.currentPhaseIndex}`);

    this.currentPhaseIndex++;

    // Check if quest is complete
    if (this.currentPhaseIndex >= this.currentQuest.phases.length) {
      this.completeQuest();
    } else {
      // Execute next phase
      this.executeCurrentPhase();
    }
  }

  // Schließt die gesamte Quest ab
  completeQuest() {
    if (!this.currentQuest) return;

    console.log(`[QuestManager] Quest completed: ${this.currentQuest.id}`);
    this.completedQuests.push(this.currentQuest.id);

    // Reward handling
    if (this.currentQuest.reward) {
      this.giveReward(this.currentQuest.reward);
    }

    // Completion dialogue
    if (this.currentQuest.completionDialogueId && window.dialogueManager) {
      window.dialogueManager.show(this.currentQuest.completionDialogueId);
    }

    // Check for next quest in chain
    if (this.currentQuest.nextQuestId) {
      // Auto-start next quest after a delay
      setTimeout(() => {
        this.startQuest(this.currentQuest.nextQuestId);
      }, 1000);
    } else {
      // Reset current quest
      this.currentQuest = null;
      this.currentPhaseIndex = -1;
    }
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
