export class QuestLogUI{
    constructor(){
        this.questlogBtn = document.getElementById('questlog-btn');
        this.questlogPanel = document.getElementById('questlog-panel');
        this.questlogCollapseBtn = document.getElementById('questlog-collapse-btn');
        this.container = document.getElementById('questlog-container');

        this.questlogBtn.addEventListener('click', () => this.toggleQuestlog());
        this.questlogCollapseBtn.addEventListener('click', () => this.closeQuestlog());

        this.questLog = [];
        this.isQuestlogOpen = false;

        console.log('[QuestLogUI] Initialized');
    }
    toggleQuestlog() {
    if (this.isQuestlogOpen) {
      this.closeQuestlog();
    } else {
      this.openQuestLog();
    }
  }
    openQuestLog(){
          this.questlogPanel.classList.remove('closed');
      this.isQuestlogOpen = true;
     // console.log('[UIControls] Quest log opened');
    }
    closeQuestlog(){
          this.questlogPanel.classList.add('closed');
            this.isQuestlogOpen = false;
          //  console.log('[UIControls] Quest log closed');
    }
    /**
     * Fügt eine neue Quest zum Quest-Log hinzu
     * @param {string} questId - Eindeutige Quest-ID
     * @param {string} title - Quest-Titel
     * @param {string[]} objectives - Array mit Objective-Texten
     */
    addQuest(questId, title, objectives = []) {
        const objectivesWithStatus = objectives.map(objectiveText => ({
            text: objectiveText,
            finished: false,
            current: 0,    // Für Counter (optional)
            total: null    // Für Counter (optional)
        }));

        const quest = {
            id: questId,
            title: title,
            objectives: objectivesWithStatus,
            finished: false
        };

        this.questLog.push(quest);
        console.log(`[QuestLogUI] Quest hinzugefügt: ${title}`);

        // Quest-Log automatisch öffnen, falls geschlossen
        if (!this.isQuestlogOpen) {
            this.openQuestLog();
        }

        // Sofort rendern
        this.renderAll();
    }

    /**
     * Aktualisiert den Progress-Counter eines Objectives
     * @param {string} questId - Quest-ID
     * @param {number} objectiveIndex - Index des Objectives
     * @param {number} current - Aktueller Wert
     * @param {number} total - Gesamt-Wert
     */
    updateObjectiveProgress(questId, objectiveIndex, current, total) {
        const quest = this.questLog.find(q => q.id === questId);
        if (!quest) {
            console.warn(`[QuestLogUI] Quest ${questId} nicht gefunden`);
            return;
        }

        if (quest.objectives[objectiveIndex]) {
            quest.objectives[objectiveIndex].current = current;
            quest.objectives[objectiveIndex].total = total;

            // Auto-complete wenn current === total
            if (current >= total) {
                quest.objectives[objectiveIndex].finished = true;
            }

            console.log(`[QuestLogUI] Objective Progress: ${current}/${total}`);
            this.renderAll();
        }
    }

    /**
     * Aktualisiert eine bestehende Quest
     * @param {string} questId - Quest-ID
     * @param {object} updates - Objekt mit Updates {finished, objectives}
     */
    updateQuest(questId, updates) {
        const quest = this.questLog.find(q => q.id === questId);
        if (!quest) {
            console.warn(`[QuestLogUI] Quest ${questId} nicht gefunden`);
            return;
        }

        // Quest-Status aktualisieren
        if (updates.finished !== undefined) {
            quest.finished = updates.finished;
        }

        // Objectives aktualisieren
        if (updates.objectives) {
            updates.objectives.forEach((objUpdate, index) => {
                if (quest.objectives[index] && objUpdate.finished !== undefined) {
                    quest.objectives[index].finished = objUpdate.finished;
                }
            });
        }

        console.log(`[QuestLogUI] Quest aktualisiert: ${questId}`);

        // Neu rendern
        this.renderAll();
    }

    /**
     * Markiert ein bestimmtes Objective als abgeschlossen
     * @param {string} questId - Quest-ID
     * @param {number} objectiveIndex - Index des Objectives
     */
    completeObjective(questId, objectiveIndex) {
        const quest = this.questLog.find(q => q.id === questId);
        if (!quest) {
            console.warn(`[QuestLogUI] Quest ${questId} nicht gefunden`);
            return;
        }

        if (quest.objectives[objectiveIndex]) {
            quest.objectives[objectiveIndex].finished = true;
            console.log(`[QuestLogUI] Objective ${objectiveIndex} in Quest ${questId} abgeschlossen`);
            this.renderAll();
        }
    }

    /**
     * Markiert eine komplette Quest als abgeschlossen
     * @param {string} questId - Quest-ID
     */
    completeQuest(questId) {
        const quest = this.questLog.find(q => q.id === questId);
        if (!quest) {
            console.warn(`[QuestLogUI] Quest ${questId} nicht gefunden`);
            return;
        }

        quest.finished = true;
        // Alle Objectives auch abschließen
        quest.objectives.forEach(obj => obj.finished = true);

        console.log(`[QuestLogUI] Quest abgeschlossen: ${questId}`);
        this.renderAll();
    }

    /**
     * Rendert alle Quests neu
     */
    renderAll() {
        // Container leeren
        this.container.innerHTML = '';

        // Alle Quests rendern
        this.questLog.forEach(quest => {
            this.renderQuest(quest);
        });

        console.log(`[QuestLogUI] ${this.questLog.length} Quest(s) gerendert`);

        // Auto-scroll zur aktiven Quest (unten)
        this.scrollToActiveQuest();
    }

    /**
     * Scrollt automatisch zur aktiven Quest (immer unten sichtbar)
     */
    scrollToActiveQuest() {
        // Finde die aktive Quest (erste Quest die nicht finished ist)
        const activeQuestElement = this.container.querySelector('.quest-item.quest-active');

        if (activeQuestElement) {
            // Sanft zur aktiven Quest scrollen
            activeQuestElement.scrollIntoView({
                behavior: 'smooth',
                block: 'end',  // Quest am unteren Rand positionieren
                inline: 'nearest'
            });
        }
    }
   renderQuest(quest) {
    // Quest Item Container
    const questItem = document.createElement('div');
    questItem.className = 'quest-item';
    
    // Quest Status bestimmen
    if (quest.finished) {
        // Quest ist komplett abgeschlossen
        questItem.classList.add('quest-completed');
    } else if (quest.objectives && quest.objectives.some(obj => !obj.finished)) {
        // Quest ist aktiv (hat noch offene Objectives)
        questItem.classList.add('quest-active');
    }
    // Sonst: Quest ist noch nicht gestartet (locked) - keine extra Klasse
    
    // Quest Header erstellen
    const questHeader = document.createElement('div');
    questHeader.className = 'quest-header';
    
    // Status Icon
    const statusIcon = document.createElement('span');
    statusIcon.className = 'quest-status-icon';
    
    // Icon basierend auf Status
    if (quest.finished) {
        statusIcon.textContent = '✅';
    } else if (quest.objectives && quest.objectives.some(obj => obj.finished)) {
        statusIcon.textContent = '⏳';  // Aktiv
    } else {
        statusIcon.textContent = '🔒';  // Noch nicht gestartet
    }
    
    // Quest Title
    const questTitle = document.createElement('h3');
    questTitle.className = 'quest-title';
    if (quest.finished) {
        questTitle.classList.add('completed');
    }
    questTitle.textContent = quest.title;
    
    // Header zusammenbauen
    questHeader.appendChild(statusIcon);
    questHeader.appendChild(questTitle);
    questItem.appendChild(questHeader);
    
    // Objectives Liste erstellen (falls vorhanden)
    if (quest.objectives && quest.objectives.length > 0) {
        const objectivesList = document.createElement('ul');
        objectivesList.className = 'objectives-list';

        // Finde den Index des ersten nicht-abgeschlossenen Objectives
        const firstUnfinishedIndex = quest.objectives.findIndex(obj => !obj.finished);

        quest.objectives.forEach((objective, index) => {
            // Nur abgeschlossene Objectives UND das aktuelle (erste unfinished) anzeigen
            const isCompleted = objective.finished;
            const isCurrent = index === firstUnfinishedIndex;

            // Zukünftige Objectives nicht rendern
            if (!isCompleted && !isCurrent) {
                return; // Überspringe dieses Objective
            }

            const objectiveItem = document.createElement('li');
            objectiveItem.className = 'objective-item';

            // Objective Status
            if (isCompleted) {
                objectiveItem.classList.add('completed');
            } else if (isCurrent) {
                // Aktuelles Objective ist "active"
                objectiveItem.classList.add('active');
            }

            // Checkbox
            const checkbox = document.createElement('div');
            checkbox.className = 'objective-checkbox';

            // Objective Text
            const objectiveText = document.createElement('span');
            objectiveText.className = 'objective-text';
            if (isCompleted) {
                objectiveText.classList.add('completed');
            }

            // Text mit optionalem Counter
            if (objective.total !== null && objective.total > 0) {
                // Hat Counter: "Text (2/3)"
                objectiveText.textContent = `${objective.text} (${objective.current}/${objective.total})`;
            } else {
                // Kein Counter: Nur Text
                objectiveText.textContent = objective.text;
            }

            // Objective Item zusammenbauen
            objectiveItem.appendChild(checkbox);
            objectiveItem.appendChild(objectiveText);
            objectivesList.appendChild(objectiveItem);
        });

        questItem.appendChild(objectivesList);
    }
    
    // Quest zum Container hinzufügen
    this.container.appendChild(questItem);
}

}