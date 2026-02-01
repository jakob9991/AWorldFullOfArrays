import { slideIn, slideOut } from './motion.js';

export class QuestLogUI{
    constructor(){
        this.questlogBtn = document.getElementById('questlog-btn');
        this.questlogPanel = document.getElementById('questlog-panel');
        this.container = document.getElementById('questlog-container');

        this.questLog = [];
        this.isQuestlogOpen = false;

    }
    openQuestLog(){
        slideIn(this.questlogPanel, {
            axis: 'x',
            fromPercent: -120,
            display: 'flex',
            removeClass: 'closed'
        });
        this.isQuestlogOpen = true;
        if (this.questlogBtn) {
            this.questlogBtn.classList.add('active');
        }
    }
    closeQuestlog(){
        slideOut(this.questlogPanel, {
            axis: 'x',
            toPercent: -120,
            display: 'none',
            addClass: 'closed'
        });
        this.isQuestlogOpen = false;
        if (this.questlogBtn) {
            this.questlogBtn.classList.remove('active');
        }
    }
    
    addQuest(questId, title, objectives = []) {
        if (this.questLog.some(q => q.id === questId)) {
            return;
        }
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

        // Quest-Log automatisch öffnen, falls geschlossen
        if (!this.isQuestlogOpen) {
            this.openQuestLog();
        }

        // Sofort rendern
        this.renderAll();
    }

    /**
     * Entfernt eine Quest aus dem Quest-Log
     * @param {string} questId - Quest-ID
     */
    removeQuest(questId) {
        const before = this.questLog.length;
        this.questLog = this.questLog.filter(q => q.id !== questId);
        if (this.questLog.length !== before) {
            this.renderAll();
        }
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

        this.renderAll();
    }

    /**
     * Rendert alle Quests neu
     */
    renderAll() {
        // Container leeren
        this.container.innerHTML = '';

        // Mobile detection
        const isMobile = window.innerWidth <= 1023;

        // Filter quests based on device
        let questsToRender = this.questLog;
        if (isMobile) {
            // On mobile: Only show the current active quest
            const activeQuest = this.questLog.find(quest => !quest.finished);
            questsToRender = activeQuest ? [activeQuest] : [];
        } else {
            // On desktop: Show only active/in-progress quests (not finished)
            questsToRender = this.questLog.filter(quest => !quest.finished);
        }

        // Render quests
        questsToRender.forEach(quest => {
            this.renderQuest(quest, { onlyCurrentObjective: isMobile });
        });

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
   renderQuest(quest, options = {}) {
    const { onlyCurrentObjective = false } = options;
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

            if (onlyCurrentObjective && !isCurrent) {
                return;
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

    /**
     * Cleanup all event listeners
     */
    dispose() {
        console.log('[QuestLogUI] Disposed');
    }

}
