// src/game/QuestManager.js
import { state } from '../../../core/state/state.js';
import { calculateDropZonesForFurniture } from '../interaction/dropZones.js';
import { showSpotlight, hideSpotlight } from '../../../../ui/UIHighlighting.js';
import { updateArrayPanelIfNeeded } from '../../items/interaction/index.js';
import { loadCollisionRects, loadInteractiveObjects } from '../../world/systems/mapLoader.js';
import { SaveManager } from '../../../core/state/SaveManager.js';
import { scanNearbyObjects, getObjectInFront } from '../../items/interaction/objectDetection.js';
import { QuestStepStateManager } from './QuestStepStateManager.js';
import { setItemsArray, setObjectVisible } from '../../items/systems/itemHelpers.js';

export default class QuestManager {
  constructor() {
    this.quests = null;
    this.currentQuest = null;
    this.currentPhaseIndex = -1;
    this.completedQuests = [];
    this.questTriggers = new Map();
    this.pendingQuestStartId = null;
    this.levelIndex = this.getProgressFromStorage();
    this.stepStateManager = new QuestStepStateManager();
    this.suppressImmediateCheck = false;

    // Tracking für scan_objects Phase
    this.scannedObjects = new Set(); // IDs der gescannten Objekte

    // Track pending timers for cleanup
    this._pendingTimers = [];

    // History tracking for step navigation (undo/redo)
    this.maxPhaseReached = -1; // Maximale Phase, die der Spieler erreicht hat
    this.maxQuestReached = null; // Quest-ID der maximal erreichten Quest
  }

  getProgressFromStorage() {
    const stored = localStorage.getItem(SaveManager.scopedKey('levelIndex'));
    if (stored) {
      return parseInt(stored, 10);
    }
    return 1; // Default: Level 1
  }

  saveProgress() {
    localStorage.setItem(SaveManager.scopedKey('levelIndex'), this.levelIndex.toString());
    SaveManager.touchSlot(SaveManager.getActiveSlotId());
  }

  // Speichert den aktuellen Quest-Fortschritt
  saveQuestProgress() {
    if (!this.mapId) return;

    const progressData = {
      mapId: this.mapId,
      levelIndex: this.levelIndex,
      questId: this.currentQuest?.id || null,
      phaseIndex: this.currentQuest ? this.currentPhaseIndex : -1,
      completedQuests: this.completedQuests,
      maxPhaseReached: this.maxPhaseReached,
      maxQuestReached: this.maxQuestReached
    };

    const key = SaveManager.scopedKey(`questProgress_level${this.levelIndex}_${this.mapId}`);

    try {
      localStorage.setItem(key, JSON.stringify(progressData));
      SaveManager.touchSlot(SaveManager.getActiveSlotId());
    } catch (error) {
      if (error.name === 'QuotaExceededError') {
        console.warn('[QuestManager] localStorage quota exceeded');
      } else {
        console.error('[QuestManager] Failed to save progress:', error);
      }
    }
  }

  // Lädt den Quest-Fortschritt
  loadQuestProgress() {
    if (!this.mapId) return null;

    const key = SaveManager.scopedKey(`questProgress_level${this.levelIndex}_${this.mapId}`);
    const stored = localStorage.getItem(key);

    if (stored) {
      try {
        const progressData = JSON.parse(stored);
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

    const key = SaveManager.scopedKey(`questProgress_level${this.levelIndex}_${this.mapId}`);
    localStorage.removeItem(key);
  }

  // Lädt Quests für eine bestimmte Map
  async loadQuests(mapId) {
    try {
      const normalizedMapId = String(mapId || '').toLowerCase();
      const response = await fetch(`${import.meta.env.BASE_URL}quests/level_${this.levelIndex}/${normalizedMapId}_level_${this.levelIndex}_quests.json`);
      const data = await response.json();
      this.quests = data.quests;
      this.mapId = mapId;

      // Build trigger mapping (objectId -> questId)
      this.quests.forEach(quest => {
        if (quest.triggerObjectId) {
          this.questTriggers.set(quest.triggerObjectId, quest.id);
        }
      });


      // Versuche gespeicherten Fortschritt zu laden
      const savedProgress = this.loadQuestProgress();
      if (savedProgress) {
        // Restore completed quests
        this.completedQuests = savedProgress.completedQuests || [];

        // Restore history tracking
        this.maxPhaseReached = savedProgress.maxPhaseReached ?? -1;
        this.maxQuestReached = savedProgress.maxQuestReached ?? null;

        // Restore current quest (nur wenn nicht abgeschlossen)
        if (savedProgress.questId && !this.completedQuests.includes(savedProgress.questId)) {
          const quest = this.quests.find(q => q.id === savedProgress.questId);
          if (quest && savedProgress.phaseIndex < quest.phases.length) {
            this.currentQuest = quest;
            this.currentPhaseIndex = savedProgress.phaseIndex;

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

            // Stelle sicher, dass ein initialer Snapshot für Phase 0 existiert
            // (wichtig für alte Save-States vor dieser Änderung)
            this.stepStateManager.saveSnapshot(this.currentQuest.id, 0);

            if (this.stepStateManager.hasSnapshotFor(this.currentQuest.id)) {
              this.stepStateManager.restoreSnapshotForPhaseStart(this.currentQuest.id, this.currentPhaseIndex);
            }

            // Execute current phase
            this.executeCurrentPhase();

            // Update step navigation buttons after restoring progress
            this.updateStepNavUI();
          } else if (quest) {
            console.warn(`[QuestManager] Invalid phase index ${savedProgress.phaseIndex} for quest ${savedProgress.questId}`);
          }
        }
      }

      if (!this.currentQuest) {
        const nextQuestId = this.getExpectedNextQuestId(false);
        if (nextQuestId) {
          this.startQuest(nextQuestId);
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
    // Prevent starting a new quest if one is already active
    if (this.currentQuest) {
      console.warn(`[QuestManager] Cannot start ${questId} - quest ${this.currentQuest.id} is already active`);
      return false;
    }

    const quest = this.quests.find(q => q.id === questId);
    if (!quest) {
      console.error(`[QuestManager] Quest not found: ${questId}`);
      return false;
    }

    if (this.completedQuests.includes(questId)) {
      return false;
    }

    this.currentQuest = quest;
    this.currentPhaseIndex = 0;
    this.pendingQuestStartId = null;

    // UI Update: Quest zum Quest-Log hinzufügen
    if (state.uiQuestLog) {
      const objectives = this.extractObjectivesFromQuest(quest);
      state.uiQuestLog.addQuest(quest.id, quest.name, objectives);
    }

    // WICHTIG: Erstelle einen initialen Snapshot für Phase 0 (Quest-Start)
    // Dadurch kann der Spieler zum Anfang zurückkehren
    this.stepStateManager.saveSnapshot(this.currentQuest.id, 0);

    // Execute first phase
    this.executeCurrentPhase();

    // Speichere Fortschritt beim Quest-Start
    this.saveQuestProgress();

    // Update step navigation buttons
    this.updateStepNavUI();

    return true;
  }

  // Extrahiert alle Objectives aus einer Quest
  extractObjectivesFromQuest(quest) {
    const objectives = [];
    const resolveObjectiveText = (value) => {
      if (typeof this.resolvePlatformValue === 'function') {
        return this.resolvePlatformValue(value);
      }
      if (!value) return null;
      if (typeof value === 'string') return value;
      if (typeof value === 'object') {
        const isMobile = typeof window !== 'undefined' &&
          ((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || window.innerWidth <= 1023);
        const primary = isMobile ? value.mobile : value.desktop;
        if (typeof primary === 'string' && primary.trim().length > 0) return primary;
        if (typeof value.default === 'string' && value.default.trim().length > 0) return value.default;
        const fallback = isMobile ? value.desktop : value.mobile;
        if (typeof fallback === 'string' && fallback.trim().length > 0) return fallback;
      }
      return null;
    };
    quest.phases.forEach(phase => {
      if (phase.objective) {
        const objectiveText = resolveObjectiveText(phase.objective);
        if (typeof objectiveText === 'string' && objectiveText.trim().length > 0) {
          objectives.push(objectiveText);
        }
        return;
      }
      if (phase.type === 'dialogue') {
        objectives.push('Höre ARIA zu');
      }
    });
    return objectives;
  }

  isObjectivePhase(phase) {
    return Boolean(phase?.objective) || phase?.type === 'dialogue';
  }

  isMobilePlatform() {
    if (typeof window === 'undefined') return false;
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
      return true;
    }
    return window.innerWidth <= 1023;
  }

  resolvePlatformValue(value) {
    if (!value) return null;
    if (typeof value === 'string') return value;
    if (typeof value === 'object') {
      const isMobile = this.isMobilePlatform();
      const primary = isMobile ? value.mobile : value.desktop;
      if (typeof primary === 'string' && primary.trim().length > 0) {
        return primary;
      }
      if (typeof value.default === 'string' && value.default.trim().length > 0) {
        return value.default;
      }
      const fallback = isMobile ? value.desktop : value.mobile;
      if (typeof fallback === 'string' && fallback.trim().length > 0) {
        return fallback;
      }
    }
    return null;
  }

  resolveDialogueId(dialogueId) {
    const resolved = this.resolvePlatformValue(dialogueId);
    return typeof resolved === 'string' ? resolved : null;
  }

  showDialogue(dialogueId, onComplete = null) {
    const resolvedId = this.resolveDialogueId(dialogueId);
    if (!resolvedId || !state.dialogueManager) {
      return false;
    }
    state.dialogueManager.show(resolvedId, onComplete);
    return true;
  }

  shouldAutoCloseDialogueOnExecute() {
    const phase = this.currentQuest?.phases?.[this.currentPhaseIndex];
    if (!phase) return false;
    if (phase.closeDialogueOnExecute === true) return true;
    if (phase.type === 'code_challenge') return true;
    return false;
  }

  // Startet Quest basierend auf Objekt-Interaktion
  startQuestByObject(objectId) {
    const questId = this.questTriggers.get(objectId);
    if (!questId) return false;

    // Do not allow object-triggered starts during auto-chain handoff
    if (this.currentQuest || this.pendingQuestStartId) return false;

    // Enforce strict order: only the expected next quest can start
    const expectedNextQuestId = this.getExpectedNextQuestId(true);
    if (expectedNextQuestId && questId !== expectedNextQuestId) {
      return false;
    }

    return this.startQuest(questId);
  }

  // Führt die aktuelle Phase aus
  executeCurrentPhase() {
    if (!this.currentQuest || this.currentPhaseIndex < 0) return;

    const phase = this.currentQuest.phases[this.currentPhaseIndex];
    if (!phase) {
      console.error('[QuestManager] Invalid phase index');
      return;
    }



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

      case 'wait_for_scan':
        this.executeWaitForScanPhase(phase);
        break;

      case 'array_manipulation':
        this.executeArrayManipulationPhase(phase);
        break;

      case 'ui_highlight':
        this.executeUIHighlightPhase(phase);
        break;

      case 'open_panel':
        this.executeOpenPanelPhase(phase);
        break;

      case 'keyboard_prompt':
        this.executeKeyboardPromptPhase(phase);
        break;

      case 'wait_for_button_click':
        this.executeWaitForButtonClickPhase(phase);
        break;

      case 'movement_tutorial':
        this.executeMovementTutorialPhase(phase);
        break;

      default:
        console.error(`[QuestManager] Unknown phase type: ${phase.type}`);
    }
  }

  // Phase-Typen
  executeDialoguePhase(phase) {
    if (!phase.dialogueId) {
      console.error('[QuestManager] Dialogue phase missing dialogueId', phase);
      this.completeCurrentPhase();
      return;
    }

    if (state.dialogueManager) {
      const shown = this.showDialogue(phase.dialogueId, () => {
        // Auto-complete dialogue phase when dialogue ends
        if (phase.autoComplete !== false) {
          this.completeCurrentPhase();
        }
      });
      if (!shown) {
        console.warn('[QuestManager] Dialogue id unresolved for current platform', phase.dialogueId);
        this.completeCurrentPhase();
      }
      return;
    }

    console.warn('[QuestManager] DialogueManager not available');
    // Fallback: auto-complete
    this.completeCurrentPhase();
  }

  executeCodeChallengePhase(phase) {
    // Open the bottom panel (code editor) using UIControls
    if (state.uiControls) {
      state.uiControls.openTerminal();
    }

    // Show teaching moment dialogue if present
    if (phase.teachingMoment && phase.teachingMoment.dialogueId && state.dialogueManager) {
      this.showDialogue(phase.teachingMoment.dialogueId);
    }

    if (phase.highlightExecuteButton) {
      showSpotlight('#execute-button', { pulse: true });
    }

    if (state.codeEditor && state.furnitureCodeManager) {
      if (state.codeContext && phase.tempVariables) {
        state.codeContext.setTempVariables(phase.tempVariables);
        updateArrayPanelIfNeeded(true);
      }
      // Get target furniture ID - prefer phase.objectId, fallback to previous logic
      const targetFurnitureId = phase.objectId || this.findTargetFurnitureForQuest();

      if (!targetFurnitureId) {
        console.warn('[QuestManager] No target furniture ID found for code_challenge');
      }

      // Check if code already exists for this furniture (e.g., after page reload)
      const existingEntry = targetFurnitureId
        ? state.furnitureCodeManager.loadCodeForFurniture(targetFurnitureId)
        : null;
      const matchesQuest =
        existingEntry?.meta?.questId === this.currentQuest?.id &&
        existingEntry?.meta?.phaseIndex === this.currentPhaseIndex;
      const initialCode = matchesQuest && existingEntry?.code
        ? existingEntry.code
        : phase.codeTemplate;

      if (existingEntry?.code && matchesQuest) {
        console.log(`[QuestManager] Code already exists for ${targetFurnitureId}, using it as initial challenge code`);
      }

      // Save current furniture code before loading quest challenge
      const savedFurnitureCode = state.codeEditor.getUserCode();

      state.codeEditor.loadChallenge({
        code: initialCode,
        expectedOutput: phase.expectedOutput,
        hints: phase.hints || {},
        challengeType: phase.challengeType || 'fill-blank',
        readOnly: phase.readOnly || false,
        maxUserLines: phase.maxUserLines,
        onSuccess: () => {
          this.applyPhaseSuccessActions(phase);
          if (state.codeContext && phase.tempVariables) {
            state.codeContext.clearTempVariables();
            updateArrayPanelIfNeeded(true);
          }
          if (phase.highlightExecuteButton) {
            hideSpotlight();
          }
      // Save quest code to the target furniture and keep it in the editor
      if (targetFurnitureId && state.codeEditor) {
        const questCode = state.codeEditor.getUserCode();
        const context = state.codeContext ? state.codeContext.getExecutionContext() : {};
        state.furnitureCodeManager.saveCodeForFurniture(
          targetFurnitureId,
          questCode,
          context,
          { questId: this.currentQuest?.id, phaseIndex: this.currentPhaseIndex }
        );
        state.codeEditor.setUserCode(questCode);
        console.log(`[QuestManager] Saved quest code to furniture: ${targetFurnitureId}`);
      }

          // Keep terminal open after code challenge (don't auto-close)
          this.completeCurrentPhase();
        }
      });
    } else {
      console.warn('[QuestManager] CodeEditor or FurnitureCodeManager not available');
      // Fallback: auto-complete
      this.completeCurrentPhase();
    }
  }

  applyPhaseSuccessActions(phase) {
    if (!phase || !Array.isArray(phase.onSuccessActions)) return;

    phase.onSuccessActions.forEach((action) => {
      if (!action || !action.type) return;

      if (action.type === 'setVisible' && action.objectId) {
        setObjectVisible(action.objectId, action.visible !== false, state);
      }

      if (action.type === 'setContainerItems' && action.containerId && Array.isArray(action.items)) {
        const container = state.objectIndex?.getByObjectId(action.containerId) ||
          state.interactiveObjects?.find(obj => obj.objectId === action.containerId);
        if (container) {
          setItemsArray(container, action.items);
          action.items.forEach((itemId) => {
            const itemObj = state.objectIndex?.getByObjectId(itemId);
            if (!itemObj) return;
            itemObj.parentObject = container.objectId || container.name || null;
            itemObj.visible = true;
            itemObj.showTexture = true;

            const visibleProp = itemObj.properties?.find(p => p.name === 'visible');
            if (visibleProp) visibleProp.value = true;
            const showTextureProp = itemObj.properties?.find(p => p.name === 'showTexture');
            if (showTextureProp) showTextureProp.value = true;
          });
        }
      }

      if (action.type === 'removeInventoryItem') {
        const itemId = action.objectId;
        const itemName = action.itemName;
        let targetId = itemId || null;

        if (!targetId && itemName && state.itemCatalog) {
          const match = Object.values(state.itemCatalog).find(entry =>
            entry?.name?.toLowerCase() === String(itemName).toLowerCase()
          );
          targetId = match?.objectId || null;
        }

        if (targetId && Array.isArray(state.inventory)) {
          state.inventory = state.inventory.filter(id => id !== targetId);
        }
      }
    });

    if (state.inventoryUI) {
      state.inventoryUI.updateItems(state.inventory || [], state.itemCatalog || {});
    }
    updateArrayPanelIfNeeded(true);
  }

  /**
   * Find the target furniture ID for the current quest by looking at previous phases
   * Usually the wait_for_interaction phase will specify the objectId
   */
  findTargetFurnitureForQuest() {
    if (!this.activeQuest) return null;

    const currentPhaseIndex = this.activeQuest.currentPhaseIndex;
    const phases = this.activeQuest.phases;

    // Look backwards from current phase to find wait_for_interaction
    for (let i = currentPhaseIndex - 1; i >= 0; i--) {
      const phase = phases[i];
      if (phase.type === 'wait_for_interaction' && phase.objectId) {
        console.log(`[QuestManager] Found target furniture: ${phase.objectId}`);
        return phase.objectId;
      }
    }

    return null;
  }

  executeCollectItemPhase(phase) {
    const alreadyOwned =
      (state.inventory || []).includes(phase.objectId) ||
      (state.placedItems || []).includes(phase.objectId);

    if (alreadyOwned) {
      this.completeCurrentPhase();
      return;
    }

    // Collect-Phase wird extern durch collectObject() getriggert

    // Show hint dialogue if available
    if (phase.hintDialogueId && state.dialogueManager) {
      this.showDialogue(phase.hintDialogueId);
    }
  }

  executeObservePhase(phase) {
    // Observe-Phase: Zeige nur Dialogue, keine Aktion erforderlich

    const shown = this.showDialogue(phase.dialogueId, () => {
      this.completeCurrentPhase();
    });
    if (!shown) {
      this.completeCurrentPhase();
    }
  }

  executeWaitForInteractionPhase(phase) {
    // Wait-Phase: Warte bis Spieler mit Objekt interagiert

    // Zeige optional einen Hinweis-Dialog
    if (phase.hintDialogueId && state.dialogueManager) {
      this.showDialogue(phase.hintDialogueId);
    }

    // Phase wird durch onInteractWithObject() abgeschlossen
    if (phase.objectId && state.adam) {
      if (this.suppressImmediateCheck) return;
      const objects = getObjectInFront(
        state.adam.x,
        state.adam.y,
        state.adam.width,
        state.adam.height,
        state.adam.direction
      );
      const target = objects.find(obj => obj.objectId === phase.objectId);
      if (target) {
        this.onInteractWithObject(target.objectId);
      }
    }
  }

  executePlaceItemPhase(phase) {
    const alreadyPlaced = (state.placedItems || []).includes(phase.objectId);

    if (alreadyPlaced) {
      state.currentDropZones = null;
      this.completeCurrentPhase();
      return;
    }

    // Place-Phase: Warte bis Spieler Item an Drop-Zone ablegt

    // Berechne Drop-Zonen neben dem Zielmöbel
    state.currentDropZones = calculateDropZonesForFurniture(phase.targetFurniture);

    // Zeige optional einen Hinweis-Dialog
    if (phase.hintDialogueId && state.dialogueManager) {
      this.showDialogue(phase.hintDialogueId);
    }

    // Phase wird durch onPlaceItem() abgeschlossen
  }

  executeScanObjectsPhase(phase) {
    // Scan-Phase: Spieler muss X verschiedene Objekte scannen

    // Reset scanned objects für diese Phase
    this.scannedObjects.clear();

    // Zeige Hint-Dialog falls vorhanden
    if (phase.hintDialogueId && state.dialogueManager) {
      this.showDialogue(phase.hintDialogueId);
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

  /**
   * Wait for Scan Phase: Warte bis ein bestimmtes Objekt gescannt wird
   * @param {Object} phase - Phase-Konfiguration
   * @param {string} phase.objectId - ID des zu scannenden Objekts
   */
  executeWaitForScanPhase(phase) {
    // Speichere das erwartete Objekt
    this.waitingForScanObjectId = phase.objectId;

    // Zeige Hint-Dialog falls vorhanden
    if (phase.hintDialogueId && state.dialogueManager) {
      this.showDialogue(phase.hintDialogueId);
    }

    // Phase wird durch onObjectScanned() abgeschlossen wenn das richtige Objekt gescannt wird
    updateArrayPanelIfNeeded(true);

    if (phase.objectId && state.adam) {
      if (this.suppressImmediateCheck) return;
      const scanResults = scanNearbyObjects(
        state.adam.x,
        state.adam.y,
        state.adam.width,
        state.adam.height,
        state.adam.direction,
        50,
        50,
        20
      );
      const inArrays = scanResults.objectsWithArrays.find(obj => obj.objectId === phase.objectId);
      const inItems = scanResults.nearbyItems.find(obj => obj.objectId === phase.objectId);
      if (inArrays || inItems) {
        this.onObjectScanned(phase.objectId);
      }
    }

    this.checkWaitForScanByVariables();
  }

  executeArrayManipulationPhase(phase) {
    // Array Manipulation Phase: Spieler muss ein Item via Code zu/von einem Array bewegen
    // WICHTIG: Diese Phase nutzt die ECHTEN Namen aus der Map, keine hardcoded Namen!
    //
    // Beispiel:
    // {
    //   "type": "array_manipulation",
    //   "targetContainer": "schrank",    // Name des Möbels aus der Map
    //   "targetItem": "box",             // Name des Items (lowercase)
    //   "operation": "push",             // push, pop, shift, unshift
    //   "objective": "Füge die Box zum Schrank hinzu"
    // }

    // Open the code editor
    if (state.uiControls) {
      state.uiControls.openTerminal();
    }

    // Show teaching moment dialogue if present
    if (phase.teachingMoment && phase.teachingMoment.dialogueId && state.dialogueManager) {
      this.showDialogue(phase.teachingMoment.dialogueId);
    }

    // Show hint dialog if present
    if (phase.hintDialogueId && state.dialogueManager) {
      this.showDialogue(phase.hintDialogueId);
    }

    // Phase wird durch onArrayChange() abgeschlossen wenn die richtige Operation erkannt wird
  }

  /**
   * UI-Highlight Phase: Zeigt Spotlight auf ein UI-Element mit optionalem Dialog
   * @param {Object} phase - Phase-Konfiguration
   * @param {string} phase.target - CSS-Selector des Elements (z.B. "#code-editor-panel")
   * @param {string} [phase.dialogueId] - Optional: Dialog der angezeigt wird
   * @param {boolean} [phase.autoComplete] - Auto-complete nach Dialog (default: true)
   * @param {boolean} [phase.clickToClose] - Spotlight schließt bei Klick (default: false)
   */
  executeUIHighlightPhase(phase) {
    if (!phase.target) {
      console.error('[QuestManager] ui_highlight phase missing target selector');
      this.completeCurrentPhase();
      return;
    }

    // Speziell für Inventar: Öffnen und sicherstellen dass es sichtbar ist
    if (phase.target === '#inventory-panel' && state.uiControls?.openInventory) {
      state.uiControls.openInventory();
    }

    // Zeige Spotlight auf das Element
    const spotlightShown = showSpotlight(phase.target, {
      pulse: true,
      clickToClose: phase.clickToClose || false
    });

    if (!spotlightShown) {
      console.warn(`[QuestManager] Could not show spotlight on ${phase.target}`);
    }

    // Zeige Dialog falls vorhanden
    const dialogueShown = this.showDialogue(phase.dialogueId, () => {
      // Nach Dialog: Spotlight schlie??en und Phase beenden
      hideSpotlight();
      if (phase.autoComplete !== false) {
        this.completeCurrentPhase();
      }
    });
    if (!dialogueShown) {
      // Ohne Dialog: Nach kurzer Verz??gerung automatisch weiter
      const delay = phase.delay || 2000;
      const timer = setTimeout(() => {
        hideSpotlight();
        this.completeCurrentPhase();
      }, delay);
      this._pendingTimers.push(timer);
    }
  }

  /**
   * Open Panel Phase: Ã–ffnet ein bestimmtes UI-Panel
   * @param {Object} phase - Phase-Konfiguration
   * @param {string} phase.panel - Panel-ID: "terminal", "questlog", "inventory"
   * @param {string} [phase.dialogueId] - Optional: Dialog der danach angezeigt wird
   * @param {boolean} [phase.highlight] - Optional: Panel auch highlighten (default: true)
   */
  executeOpenPanelPhase(phase) {
    if (!phase.panel) {
      console.error('[QuestManager] open_panel phase missing panel ID');
      this.completeCurrentPhase();
      return;
    }

    // Panel öffnen
    let highlightSelector = null;
    if (state.uiControls) {
      switch (phase.panel) {
        case 'terminal':
        case 'editor':
          state.uiControls.openTerminal();
          highlightSelector = '#bottom-panel';
          break;
        case 'questlog':
          state.uiControls.openQuestLog?.();
          highlightSelector = '#questlog-panel';
          break;
        case 'inventory':
          state.uiControls.openInventory?.();
          highlightSelector = '#inventory-panel';
          break;
        default:
          console.warn(`[QuestManager] Unknown panel: ${phase.panel}`);
      }
    }

    // Highlight panel if requested (default: true)
    const shouldHighlight = phase.highlight !== false && highlightSelector;
    if (shouldHighlight) {
      // Small delay to ensure panel is visible before highlighting
      setTimeout(() => {
        hideSpotlight();
        showSpotlight(highlightSelector, { pulse: true });
      }, 100);
    }

    // Dialog anzeigen falls vorhanden
    const dialogueShown = this.showDialogue(phase.dialogueId, () => {
      if (shouldHighlight) {
        hideSpotlight();
      }
      if (phase.autoComplete !== false) {
        this.completeCurrentPhase();
      }
    });

    if (!dialogueShown) {
      // Kleine Verzögerung damit das Panel Zeit hat sich zu öffnen bevor die nächste Phase startet
      setTimeout(() => {
        this.completeCurrentPhase();
      }, 50);
    }
  }

  /**
   * Keyboard Prompt Phase: Zeigt einen Tastatur-Hinweis
   * @param {Object} phase - Phase-Konfiguration
   * @param {string} phase.keys - Tasten die angezeigt werden (z.B. "WASD", "Strg+Enter")
   * @param {string} phase.description - Beschreibung was die Tasten tun
   * @param {string} [phase.dialogueId] - Optional: Dialog
   */
  executeKeyboardPromptPhase(phase) {
    // Zeige Dialog mit Tastatur-Hinweis
    const dialogueShown = this.showDialogue(phase.dialogueId, () => {
      if (phase.autoComplete !== false) {
        this.completeCurrentPhase();
      }
    });

    if (!dialogueShown) {
      // Fallback: Einfach weiter zur nächsten Phase
      this.completeCurrentPhase();
    }
  }

  /**
   * Wait for Button Click Phase: Wartet bis ein bestimmter Button geklickt wird
   * @param {Object} phase - Phase-Konfiguration
   * @param {string} phase.buttonId - ID des Buttons (z.B. "reset-input")
   * @param {string} [phase.dialogueId] - Optional: Dialog der vorher angezeigt wird
   * @param {boolean} [phase.highlight] - Optional: Button highlighten (default: true)
   */
  executeWaitForButtonClickPhase(phase) {
    if (!phase.buttonId) {
      console.error('[QuestManager] wait_for_button_click phase missing buttonId');
      this.completeCurrentPhase();
      return;
    }

    const button = document.getElementById(phase.buttonId);
    if (!button) {
      console.warn(`[QuestManager] Button not found: ${phase.buttonId}`);
      this.completeCurrentPhase();
      return;
    }

    if (phase.requirePanelVisibleId) {
      const panel = document.getElementById(phase.requirePanelVisibleId);
      if (panel && !panel.classList.contains('hidden')) {
        this.completeCurrentPhase();
        return;
      }
    }

    // Highlight button if requested (default: true)
    const shouldHighlight = phase.highlight !== false;
    if (shouldHighlight) {
      showSpotlight(`#${phase.buttonId}`, { pulse: true });
    }

    // Show dialogue if present
    if (phase.dialogueId && state.dialogueManager) {
      this.showDialogue(phase.dialogueId);
    }

    const closeDialogueOnAction = phase.closeDialogueOnAction === true;

    // Setup click handler
    const clickHandler = () => {
      if (phase.requirePanelVisibleId) {
        const panel = document.getElementById(phase.requirePanelVisibleId);
        if (!panel || panel.classList.contains('hidden')) {
          return;
        }
      }

      if (closeDialogueOnAction && state.dialogueManager?.isShowing) {
        state.dialogueManager.cancel?.();
      }

      button.removeEventListener('click', clickHandler);
      if (shouldHighlight) {
        hideSpotlight();
      }
      this.completeCurrentPhase();
    };

    button.addEventListener('click', clickHandler);

    // Store handler for cleanup
    this._buttonClickHandler = { button, handler: clickHandler };
  }

  /**
   * Movement Tutorial Phase: Spieler muss sich eine kurze Distanz bewegen
   * @param {Object} phase - Phase-Konfiguration
   * @param {string} [phase.dialogueId] - Optional: Dialog der vorher angezeigt wird
   * @param {number} [phase.distanceTiles] - Ziel-Distanz in Tiles (Default: 2)
   * @param {number} [phase.distancePixels] - Ziel-Distanz in Pixeln (überschreibt distanceTiles)
   */
  executeMovementTutorialPhase(phase) {
    // Show dialogue if present
    if (phase.dialogueId && state.dialogueManager) {
      this.showDialogue(phase.dialogueId);
    }

    const tileSize = state.mapData?.tilewidth || 32;
    const distanceTiles = Number.isFinite(phase.distanceTiles) ? phase.distanceTiles : 2;
    const distancePixels = Number.isFinite(phase.distancePixels)
      ? phase.distancePixels
      : distanceTiles * tileSize;

    const adam = state.adam;
    this._movementTracking = {
      target: distancePixels,
      traveled: 0,
      lastX: adam ? adam.x : null,
      lastY: adam ? adam.y : null
    };
  }

  clearMovementTracking() {
    this._movementTracking = null;
  }

  updateMovementTutorialProgress() {
    if (!this.currentQuest) return;
    const phase = this.currentQuest.phases[this.currentPhaseIndex];
    if (!phase || phase.type !== 'movement_tutorial') return;
    if (!state.adam) return;

    if (!this._movementTracking) {
      const tileSize = state.mapData?.tilewidth || 32;
      const distanceTiles = Number.isFinite(phase.distanceTiles) ? phase.distanceTiles : 2;
      const distancePixels = Number.isFinite(phase.distancePixels)
        ? phase.distancePixels
        : distanceTiles * tileSize;
      this._movementTracking = {
        target: distancePixels,
        traveled: 0,
        lastX: state.adam.x,
        lastY: state.adam.y
      };
      return;
    }

    const tracking = this._movementTracking;
    if (tracking.lastX === null || tracking.lastY === null) {
      tracking.lastX = state.adam.x;
      tracking.lastY = state.adam.y;
      return;
    }

    const dx = state.adam.x - tracking.lastX;
    const dy = state.adam.y - tracking.lastY;
    const dist = Math.hypot(dx, dy);

    if (dist > 0) {
      tracking.traveled += dist;
      tracking.lastX = state.adam.x;
      tracking.lastY = state.adam.y;
    }

    if (tracking.traveled >= tracking.target) {
      this.clearMovementTracking();
      this.completeCurrentPhase();
    }
  }

  // Wird aufgerufen wenn Spieler mit einem Objekt interagiert
  onInteractWithObject(objectId) {
 
    if (!this.currentQuest) return;
    const currentPhase = this.currentQuest.phases[this.currentPhaseIndex];
    if(!currentPhase) return;
    if (currentPhase && currentPhase.type === 'wait_for_interaction') {
      if (currentPhase.objectId === objectId) {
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

        // Lösche Drop-Zones
        state.currentDropZones = null;

        this.completeCurrentPhase();
      }
    }
  }

  // NEW: Wird aufgerufen wenn ein Array via Code geändert wird (push/pop/etc.)
  // Ersetzt place_item für das neue direkte Möbel-Array System
  onArrayChange(furnitureName, itemName, operation) {
    if (!this.currentQuest) return;

    const currentPhase = this.currentQuest.phases[this.currentPhaseIndex];

    // Check if current phase is waiting for array manipulation
    if (currentPhase && currentPhase.type === 'array_manipulation') {
      const expectedFurniture = currentPhase.targetContainer;
      const expectedItem = currentPhase.targetItem;
      const expectedOperation = currentPhase.operation; // 'push', 'pop', 'shift', 'unshift'

      // IMPORTANT: Only validate if player is actually at the target furniture
      // Skip proximity check for removable single-item arrays (e.g., box.pop())
      const targetObject = currentPhase.objectId
        ? state.objectIndex?.getByObjectId(currentPhase.objectId)
        : null;
      const requiresFurnitureCheck = !targetObject?.removable;
      const isAtTargetFurniture = requiresFurnitureCheck
        ? this.isPlayerAtFurniture(expectedFurniture)
        : true;

      if (!isAtTargetFurniture) {
        // Player is at a different furniture, don't validate this quest
        return;
      }

      // Validate the manipulation matches quest requirements
      // IMPORTANT: Use case-insensitive comparison for item names
      let matches = true;

      if (expectedFurniture && furnitureName.toLowerCase() !== expectedFurniture.toLowerCase()) {
        matches = false;
      }

      if (expectedItem && itemName.toLowerCase() !== expectedItem.toLowerCase()) {
        matches = false;
      }

      if (expectedOperation && operation !== expectedOperation) {
        matches = false;
      }

      if (matches) {
        console.log(`[QuestManager] Array manipulation completed: ${furnitureName}.${operation}("${itemName}")`);

        // Learn the command that was used
        this.learnCommandFromOperation(operation);

        this.completeCurrentPhase();
      }
    }
  }

  /**
   * Learn a command based on the array operation used
   */
  learnCommandFromOperation(operation) {
    if (!state.cheatSheet) return;

    const operationToCommandMap = {
      'pop': 'array_pop',
      'push': 'array_push',
      'shift': 'array_shift',
      'unshift': 'array_unshift'
    };

    const commandId = operationToCommandMap[operation];
    if (commandId) {
      const command = state.cheatSheet.getAllCommands().find(cmd => cmd.id === commandId);
      if (command) {
        state.cheatSheet.learnCommand(command);
      }
    }
  }

  // NEW: Validiert array_manipulation quests basierend auf dem finalen Container-Zustand
  // Wird nach Code-Ausführung aufgerufen, um zu prüfen ob das Item tatsächlich im Ziel-Container ist (oder nicht mehr drin bei pop/shift)
  onArrayManipulationValidated(furnitureId, itemName, operation) {
    if (!this.currentQuest) return;

    const currentPhase = this.currentQuest.phases[this.currentPhaseIndex];

    // Check if current phase is waiting for array manipulation
    if (currentPhase && currentPhase.type === 'array_manipulation') {
      // Match by objectId, itemName, and optionally operation
      const objectIdMatches = currentPhase.objectId === furnitureId;
      const itemMatches = currentPhase.targetItem?.toLowerCase() === itemName?.toLowerCase();
      const operationMatches = !currentPhase.operation || currentPhase.operation === operation;

      if (objectIdMatches && itemMatches && operationMatches) {
        console.log(`[QuestManager] Array manipulation validated: Item "${itemName}" ${operation} on container "${furnitureId}"`);
        this.completeCurrentPhase();
      }
    }
  }

  /**
   * Check if player is currently at the specified furniture
   * @param {string} furnitureName - Name of the furniture to check
   * @returns {boolean} - True if player is at this furniture
   */
  isPlayerAtFurniture(furnitureName) {
    if (!state.activeFurniture || !state.activeFurniture.furnitureId) return false;

    const furniture = state.interactiveObjects.find(obj => {
      const id = obj.properties?.find(p => p.name === 'id')?.value;
      return id === state.activeFurniture.furnitureId;
    });

    if (furniture) {
      return furniture.name.toLowerCase() === furnitureName.toLowerCase();
    }

    return false;
  }

  // Wird aufgerufen wenn ein Objekt im Scanner angezeigt wird
  onObjectScanned(objectId) {
    if (!this.currentQuest) return;

    const currentPhase = this.currentQuest.phases[this.currentPhaseIndex];

    // Handle wait_for_scan phase - wartet auf ein bestimmtes Objekt
    if (currentPhase && currentPhase.type === 'wait_for_scan') {
      if (this.waitingForScanObjectId && objectId === this.waitingForScanObjectId) {
        this.waitingForScanObjectId = null;
        this.completeCurrentPhase();
        return;
      }
    }

    // Handle scan_objects phase - zählt verschiedene gescannte Objekte
    if (currentPhase && currentPhase.type === 'scan_objects') {
      // Füge zur Set hinzu (verhindert Duplikate)
      if (!this.scannedObjects.has(objectId)) {
        this.scannedObjects.add(objectId);
        const currentCount = this.scannedObjects.size;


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
          this.completeCurrentPhase();
        }
      }
    }
  }

  // Schließt die aktuelle Phase ab und geht zur nächsten
  completeCurrentPhase() {
    if (!this.currentQuest) return;


    // UI Update: Markiere das Objective als abgeschlossen (wenn es eines hat)
    const completedPhase = this.currentQuest.phases[this.currentPhaseIndex];
    if (completedPhase && this.isObjectivePhase(completedPhase) && state.uiQuestLog) {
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

    if (completedPhase?.type === 'movement_tutorial') {
      this.clearMovementTracking();
    }

    // Snapshot AFTER completing this phase (captures end state + player position)
    this.stepStateManager.saveSnapshot(this.currentQuest.id, this.currentPhaseIndex);

    this.currentPhaseIndex++;

    // Update history tracking: Aktualisiere maximale erreichte Phase
    if (!this.maxQuestReached || this.maxQuestReached === this.currentQuest.id) {
      if (this.currentPhaseIndex > this.maxPhaseReached) {
        this.maxPhaseReached = this.currentPhaseIndex;
        this.maxQuestReached = this.currentQuest.id;
      }
    }

    // Check if quest is complete
    if (this.currentPhaseIndex >= this.currentQuest.phases.length) {
      this.completeQuest();
    } else {
      // Execute next phase
      this.executeCurrentPhase();

      // Speichere Fortschritt nach jeder Phase
      this.saveQuestProgress();

      // Update step navigation buttons
      this.updateStepNavUI();
    }
  }

  /**
   * Go back one phase in the current quest
   */
  goToPreviousPhase() {
    if (!this.currentQuest) return;

    // Bei Phase 0: Versuche zur vorherigen Quest zurückzugehen
    if (this.currentPhaseIndex <= 0) {
      const currentIndex = this.quests.findIndex(q => q.id === this.currentQuest.id);
      if (currentIndex > 0) {
        // Es gibt eine vorherige Quest - gehe dorthin
        this.stepBackToPreviousQuest();
        return;
      } else if (this.levelIndex > 1) {
        // Erste Quest des Levels - gehe zum vorherigen Level
        this.goToPreviousLevel();
        return;
      } else {
        // Level 1, erste Quest, Phase 0 - kann nicht weiter zurück
        console.log('[QuestManager] Already at first quest of first level, cannot go back');
        return;
      }
    }

    // Cleanup pending timers/handlers from current phase
    this._pendingTimers.forEach(timer => clearTimeout(timer));
    this._pendingTimers = [];

    if (this._buttonClickHandler?.button) {
      this._buttonClickHandler.button.removeEventListener('click', this._buttonClickHandler.handler);
      this._buttonClickHandler = null;
    }

    if (this._movementKeyHandler) {
      document.removeEventListener('keydown', this._movementKeyHandler);
      this._movementKeyHandler = null;
    }

    this.clearMovementTracking();

    hideSpotlight();

    const targetPhaseIndex = this.findPreviousObjectivePhaseIndex(this.currentPhaseIndex - 1);
    if (targetPhaseIndex === 0 && this.currentPhaseIndex > 0) {
      this.stepBackToPreviousQuest();
      return;
    }
    this.currentPhaseIndex = targetPhaseIndex;
    this.syncQuestLogForCurrentPhase();
    this.suppressImmediateCheck = true;
    this.stepStateManager.restoreSnapshotForPhaseStart(this.currentQuest.id, this.currentPhaseIndex);
    this.executeCurrentPhase();
    this.suppressImmediateCheck = false;
    this.saveQuestProgress();
    this.updateStepNavUI();
  }

  stepBackToPreviousQuest() {
    if (!this.quests || !this.currentQuest) return;

    const currentIndex = this.quests.findIndex(q => q.id === this.currentQuest.id);
    if (currentIndex <= 0) return;

    const prevQuest = this.quests[currentIndex - 1];
    if (!prevQuest) return;

    if (state.uiQuestLog) {
      const idsToRemove = this.quests.slice(currentIndex).map(q => q.id);
      idsToRemove.forEach(id => state.uiQuestLog.removeQuest?.(id));
    }

    this.completedQuests = this.completedQuests.filter(id => id !== prevQuest.id);
    this.completedQuests = this.completedQuests.filter(id => id !== this.currentQuest.id);

    this.currentQuest = prevQuest;
    this.currentPhaseIndex = this.findLastObjectivePhaseIndex(prevQuest);

    if (state.uiQuestLog) {
      const objectives = this.extractObjectivesFromQuest(prevQuest);
      if (!state.uiQuestLog.questLog?.some(q => q.id === prevQuest.id)) {
        state.uiQuestLog.addQuest(prevQuest.id, prevQuest.name, objectives);
      }
    }

    this.syncQuestLogForCurrentPhase();

    this.executeCurrentPhase();
    this.saveQuestProgress();
  }

  /**
   * Go forward one phase in the current quest (redo)
   * Only works if the player has already reached a higher phase before
   */
  goToNextPhase() {
    if (!this.currentQuest) return;

    // Prüfe ob wir vorwärts gehen können
    const canGoForward = this.maxQuestReached === this.currentQuest.id &&
                         this.currentPhaseIndex < this.maxPhaseReached;

    if (!canGoForward) {
      console.log('[QuestManager] Cannot go forward - already at max reached phase');
      return;
    }

    // Cleanup pending timers/handlers from current phase
    this._pendingTimers.forEach(timer => clearTimeout(timer));
    this._pendingTimers = [];

    if (this._buttonClickHandler?.button) {
      this._buttonClickHandler.button.removeEventListener('click', this._buttonClickHandler.handler);
      this._buttonClickHandler = null;
    }

    if (this._movementKeyHandler) {
      document.removeEventListener('keydown', this._movementKeyHandler);
      this._movementKeyHandler = null;
    }

    this.clearMovementTracking();

    hideSpotlight();

    // Finde die nächste Objective-Phase
    const targetPhaseIndex = this.findNextObjectivePhaseIndex(this.currentPhaseIndex + 1);

    // Stelle sicher, dass wir nicht über die maximal erreichte Phase hinausgehen
    if (targetPhaseIndex > this.maxPhaseReached) {
      console.log('[QuestManager] Target phase exceeds max reached phase');
      return;
    }

    this.currentPhaseIndex = targetPhaseIndex;
    this.syncQuestLogForCurrentPhase();
    this.suppressImmediateCheck = true;
    this.stepStateManager.restoreSnapshotForPhaseStart(this.currentQuest.id, this.currentPhaseIndex);
    this.executeCurrentPhase();
    this.suppressImmediateCheck = false;
    this.saveQuestProgress();
    this.updateStepNavUI();
  }

  findNextObjectivePhaseIndex(fromIndex) {
    if (!this.currentQuest || !this.currentQuest.phases) return this.currentPhaseIndex;
    for (let i = fromIndex; i < this.currentQuest.phases.length; i++) {
      if (this.isObjectivePhase(this.currentQuest.phases[i])) {
        return i;
      }
    }
    return this.currentPhaseIndex;
  }

  /**
   * Prüft ob der Spieler zurück gehen kann
   */
  canGoBack() {
    if (!this.currentQuest) return false;

    // Kann zurück wenn nicht bei Phase 0
    if (this.currentPhaseIndex > 0) return true;

    // Wenn bei Phase 0: Kann zurück wenn es eine vorherige Quest gibt
    const currentIndex = this.quests.findIndex(q => q.id === this.currentQuest.id);
    if (currentIndex > 0) return true;

    // Wenn bei erster Quest des Levels: Kann zurück wenn es ein vorheriges Level gibt
    return this.levelIndex > 1;
  }

  /**
   * Prüft ob der Spieler vorwärts gehen kann (redo)
   */
  canGoForward() {
    if (!this.currentQuest) return false;
    return this.maxQuestReached === this.currentQuest.id &&
           this.currentPhaseIndex < this.maxPhaseReached;
  }

  /**
   * Aktualisiert die UI der Step-Navigation-Buttons
   */
  updateStepNavUI() {
    if (state.uiControls && typeof state.uiControls.updateStepNavButtons === 'function') {
      state.uiControls.updateStepNavButtons();
    }
  }

  findPreviousObjectivePhaseIndex(fromIndex) {
    if (!this.currentQuest || !this.currentQuest.phases) return 0;
    for (let i = fromIndex; i >= 0; i--) {
      if (this.isObjectivePhase(this.currentQuest.phases[i])) {
        return i;
      }
    }
    return 0;
  }

  findLastObjectivePhaseIndex(quest) {
    if (!quest?.phases) return 0;
    for (let i = quest.phases.length - 1; i >= 0; i--) {
      if (this.isObjectivePhase(quest.phases[i])) {
        return i;
      }
    }
    return 0;
  }

  syncQuestLogForCurrentPhase() {
    if (!state.uiQuestLog || !this.currentQuest) return;
    const objectives = this.extractObjectivesFromQuest(this.currentQuest);
    const targetObjectiveIndex = this.getObjectiveIndexForPhase(this.currentPhaseIndex);
    const safeIndex = Math.max(0, targetObjectiveIndex);
    const objectiveUpdates = objectives.map((_, index) => ({
      finished: index < safeIndex
    }));

    state.uiQuestLog.updateQuest(this.currentQuest.id, {
      finished: false,
      objectives: objectiveUpdates
    });
  }

  // Findet den Objective-Index für eine bestimmte Phase
  getObjectiveIndexForPhase(phaseIndex) {
    // Bounds checking
    if (!this.currentQuest || !this.currentQuest.phases) {
      console.error('[QuestManager] No current quest or phases');
      return -1;
    }

    if (phaseIndex < 0 || phaseIndex >= this.currentQuest.phases.length) {
      console.error(`[QuestManager] Phase index ${phaseIndex} out of bounds (0-${this.currentQuest.phases.length - 1})`);
      return -1;
    }

    let objectiveIndex = 0;
    for (let i = 0; i < phaseIndex; i++) {
      if (this.isObjectivePhase(this.currentQuest.phases[i])) {
        objectiveIndex++;
      }
    }

    // Prüfe ob die aktuelle Phase ein Objective hat
    if (this.isObjectivePhase(this.currentQuest.phases[phaseIndex])) {
      return objectiveIndex;
    }
    return -1;
  }

  // Schließt die gesamte Quest ab
  completeQuest() {
    if (!this.currentQuest) return;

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

    // Completion dialogue (avoid duplicate if last phase already showed it)
    const completionDialogueId = this.resolveDialogueId(this.currentQuest.completionDialogueId);
    const lastPhaseDialogueId = this.resolveDialogueId(
      this.currentQuest.phases?.[this.currentQuest.phases.length - 1]?.dialogueId
    );
    if (completionDialogueId && state.dialogueManager && completionDialogueId !== lastPhaseDialogueId) {
      this.showDialogue(completionDialogueId);
    }

    // NEW: Handle onComplete actions
    if (this.currentQuest.onComplete) {
      this.executeQuestAction(this.currentQuest.onComplete);
    }

    // NEU: Prüfe ob alle Quests für aktuelles Level fertig sind
    const allQuestsCompleted = this.quests.every(q =>
      this.completedQuests.includes(q.id) || q.autoStart === true
    );

    if (allQuestsCompleted) {
      this.onLevelCompleted();
    }

    // Check for next quest in chain/order
    const nextQuestId = this.getNextQuestIdFrom(this.currentQuest.id);

    // Reset current quest
    this.currentQuest = null;
    this.currentPhaseIndex = -1;

    // Save progress AFTER reset so completedQuests is persisted
    this.saveQuestProgress();

    if (nextQuestId) {
      this.pendingQuestStartId = nextQuestId;
      // Auto-start next quest after a delay
      const timer = setTimeout(() => {
        // Remove from pending timers
        const index = this._pendingTimers.indexOf(timer);
        if (index > -1) this._pendingTimers.splice(index, 1);

        // Check if quests still exist before starting
        if (this.quests && !this.currentQuest && this.pendingQuestStartId === nextQuestId) {
          this.pendingQuestStartId = null;
          this.startQuest(nextQuestId);
        }
      }, 1000);
      this._pendingTimers.push(timer);
    }
  }

  checkWaitForScanByVariables() {
    if (!this.currentQuest || !state.codeContext) return;
    const currentPhase = this.currentQuest.phases[this.currentPhaseIndex];
    if (!currentPhase || currentPhase.type !== 'wait_for_scan') return;

    if (currentPhase.objectId) {
      if (Array.isArray(state.nearbyFurniture) &&
          state.nearbyFurniture.includes(currentPhase.objectId)) {
        this.onObjectScanned(currentPhase.objectId);
      }
      return;
    }

    const targetObject = currentPhase.objectId
      ? state.objectIndex?.getByObjectId(currentPhase.objectId)
      : null;
    const targetName = String(
      targetObject?.name || currentPhase.objectName || currentPhase.objectId || ''
    ).toLowerCase();
    if (!targetName) return;

    const context = state.codeContext.getExecutionContext?.() || {};
    const keys = Object.keys(context);
    const keyMatch = keys.some(key => String(key).toLowerCase() === targetName);
    if (keyMatch) {
      this.onObjectScanned(currentPhase.objectId);
      return;
    }

    for (const value of Object.values(context)) {
      if (!Array.isArray(value)) continue;
      const found = value.some(entry => String(entry).toLowerCase() === targetName);
      if (found) {
        this.onObjectScanned(currentPhase.objectId);
        return;
      }
    }
  }

  /**
   * Wird aufgerufen wenn ein Level abgeschlossen wurde
   */
  onLevelCompleted() {

    // WICHTIG: Progress NICHT löschen, damit man mit den Pfeilen zurückgehen kann
    // Speichere den finalen Zustand stattdessen
    this.saveQuestProgress();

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

    // Refresh collision and interactable objects for newly unlocked rooms
    loadCollisionRects();
    loadInteractiveObjects();
    state.objectIndex?.rebuild(state.interactiveObjects);
    updateArrayPanelIfNeeded(true);

    // Questlog leeren und neue Level-Quests laden
    if (state.uiQuestLog?.questLog?.length) {
      const idsToRemove = state.uiQuestLog.questLog.map(q => q.id);
      idsToRemove.forEach(id => state.uiQuestLog.removeQuest?.(id));
    }

    this.completedQuests = [];
    this.currentQuest = null;
    this.currentPhaseIndex = -1;
    this.quests = null;
    this.questTriggers.clear();

    const mapId = this.mapId;
    if (state.dialogueManager && mapId) {
      state.dialogueManager.loadDialogues(this.levelIndex)
        .then(() => this.loadQuests(mapId))
        .catch(error => console.error('[QuestManager] Failed to load next level quests:', error));
    }

    // Zeige Level-Up Nachricht
    this.showLevelUpMessage();
  }

  /**
   * Geht zurück zum vorherigen Level
   */
  async goToPreviousLevel() {
    if (this.levelIndex <= 1) {
      console.warn('[QuestManager] Already at first level, cannot go back');
      return;
    }

    console.log('[QuestManager] Going back to previous level');

    // Speichere aktuellen Progress
    this.saveQuestProgress();

    // Gehe zum vorherigen Level
    this.levelIndex--;
    this.saveProgress();

    // Questlog leeren
    if (state.uiQuestLog?.questLog?.length) {
      const idsToRemove = state.uiQuestLog.questLog.map(q => q.id);
      idsToRemove.forEach(id => state.uiQuestLog.removeQuest?.(id));
    }

    // Reset current state
    this.completedQuests = [];
    this.currentQuest = null;
    this.currentPhaseIndex = -1;
    this.quests = null;
    this.questTriggers.clear();

    // Lade Dialogues und Quests für vorheriges Level
    const mapId = this.mapId;
    if (state.dialogueManager && mapId) {
      try {
        await state.dialogueManager.loadDialogues(this.levelIndex);
        await this.loadQuests(mapId);

        // Lade gespeicherten Progress des vorherigen Levels
        const savedProgress = this.loadQuestProgress();
        if (savedProgress) {
          // Restore progress
          this.completedQuests = savedProgress.completedQuests || [];
          this.maxPhaseReached = savedProgress.maxPhaseReached || 0;
          this.maxQuestReached = savedProgress.maxQuestReached || null;

          // Finde und starte die gespeicherte Quest
          if (savedProgress.questId) {
            const quest = this.quests.find(q => q.id === savedProgress.questId);
            if (quest) {
              this.currentQuest = quest;
              this.currentPhaseIndex = savedProgress.phaseIndex >= 0 ? savedProgress.phaseIndex : 0;

              // Restore snapshot für diese Phase
              this.stepStateManager.restoreSnapshot(quest.id, this.currentPhaseIndex);

              // Execute phase
              this.executeCurrentPhase();

              // Update UI
              if (state.uiControls) {
                state.uiControls.updateStepNavButtons();
              }
            }
          }
        }
      } catch (error) {
        console.error('[QuestManager] Failed to load previous level:', error);
      }
    }
  }

  /**
   * Zeigt Level-Up Nachricht
   */
  showLevelUpMessage() {

    // Optional: Dialogue anzeigen
    // if (state.dialogueManager) {
    //   state.dialogueManager.showNotification(`Level ${this.levelIndex} erreicht!`);
    // }
  }

  // Belohnungen vergeben
  giveReward(reward) {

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
    this.completeCurrentPhase();
  }

  // Execute quest completion actions (like making objects visible)
  executeQuestAction(action) {
    if (!action || !action.action) return;

    console.log('[QuestManager] Executing quest action:', action);

    switch (action.action) {
      case 'set_object_visible':
        if (action.objectId) {
          setObjectVisible(action.objectId, action.visible !== false, state);
          console.log(`[QuestManager] Set ${action.objectId} visible=${action.visible}`);
        }
        break;

      default:
        console.warn('[QuestManager] Unknown quest action:', action.action);
    }
  }

  getNextQuestIdFrom(questId) {
    if (!this.quests || !questId) return null;
    const quest = this.quests.find(q => q.id === questId);
    if (!quest) return null;
    if (quest.nextQuestId) return quest.nextQuestId;
    const index = this.quests.findIndex(q => q.id === questId);
    if (index === -1) return null;
    return this.quests[index + 1]?.id || null;
  }

  getExpectedNextQuestId(allowFirstQuest = false) {
    if (!this.quests || this.quests.length === 0) return null;
    const lastCompletedId = this.completedQuests[this.completedQuests.length - 1] || null;
    if (lastCompletedId) {
      return this.getNextQuestIdFrom(lastCompletedId);
    }
    const autoStartQuest = this.quests.find(q => q.autoStart === true);
    if (autoStartQuest) return autoStartQuest.id;
    return allowFirstQuest ? (this.quests[0]?.id || null) : null;
  }

  dispose() {
    // Clear all pending timers
    this._pendingTimers.forEach(timer => clearTimeout(timer));
    this._pendingTimers = [];

    // Reset state
    this.quests = null;
    this.currentQuest = null;
    this.pendingQuestStartId = null;
    this.questTriggers.clear();
    this.scannedObjects.clear();

    console.log('[QuestManager] Disposed');
  }
}
