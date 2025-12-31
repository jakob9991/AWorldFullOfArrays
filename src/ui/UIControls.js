/**
 * UI Controls - Manages all UI interactions
 *
 * Handles:
 * - Terminal panel toggle
 * - Modal overlays (Hints, Quest Info)
 * - Debug reset button
 * - Keyboard shortcuts
 */

export class UIControls {
  constructor() {
    // Elements
    this.terminalBtn = document.getElementById('terminal-btn');
    this.bottomPanel = document.getElementById('bottom-panel');
    this.closeTerminalBtn = document.getElementById('close-terminal');

    this.hintsBtn = document.getElementById('hints-btn');
    this.hintOverlay = document.getElementById('hint-overlay');
    this.closeHintsBtn = document.getElementById('close-hints');

    this.infoBtn = document.getElementById('info-btn');
    this.infoOverlay = document.getElementById('info-overlay');
    this.closeInfoBtn = document.getElementById('close-info');

    this.debugResetBtn = document.getElementById('debug-reset');

    // State
    this.isTerminalOpen = false;

    this.init();
  }

  init() {
    console.log('[UIControls] Initializing UI controls...');

    // Terminal toggle
    if (this.terminalBtn) {
      this.terminalBtn.addEventListener('click', () => this.toggleTerminal());
    }

    if (this.closeTerminalBtn) {
      this.closeTerminalBtn.addEventListener('click', () => this.closeTerminal());
    }

    // Hints modal
    if (this.hintsBtn) {
      this.hintsBtn.addEventListener('click', () => this.openHints());
    }

    if (this.closeHintsBtn) {
      this.closeHintsBtn.addEventListener('click', () => this.closeHints());
    }

    // Click outside to close hints
    if (this.hintOverlay) {
      this.hintOverlay.addEventListener('click', (e) => {
        if (e.target === this.hintOverlay) {
          this.closeHints();
        }
      });
    }

    // Info modal
    if (this.infoBtn) {
      this.infoBtn.addEventListener('click', () => this.openInfo());
    }

    if (this.closeInfoBtn) {
      this.closeInfoBtn.addEventListener('click', () => this.closeInfo());
    }

    // Click outside to close info
    if (this.infoOverlay) {
      this.infoOverlay.addEventListener('click', (e) => {
        if (e.target === this.infoOverlay) {
          this.closeInfo();
        }
      });
    }

    // Debug reset
    if (this.debugResetBtn) {
      this.debugResetBtn.addEventListener('click', () => this.handleDebugReset());
    }

    // Keyboard shortcuts
    this.setupKeyboardShortcuts();

    console.log('[UIControls] Initialized');
  }

  /**
   * Toggle Terminal Panel
   */
  toggleTerminal() {
    if (this.isTerminalOpen) {
      this.closeTerminal();
    } else {
      this.openTerminal();
    }
  }

  /**
   * Open Terminal Panel
   */
  openTerminal() {
    if (this.bottomPanel) {
      this.bottomPanel.classList.remove('closed');
      this.isTerminalOpen = true;
      console.log('[UIControls] Terminal opened');
    }
  }

  /**
   * Close Terminal Panel
   */
  closeTerminal() {
    if (this.bottomPanel) {
      this.bottomPanel.classList.add('closed');
      this.isTerminalOpen = false;
      console.log('[UIControls] Terminal closed');
    }
  }

  /**
   * Open Hints Modal
   */
  openHints() {
    if (this.hintOverlay) {
      this.hintOverlay.classList.remove('hidden');
      console.log('[UIControls] Hints modal opened');
    }
  }

  /**
   * Close Hints Modal
   */
  closeHints() {
    if (this.hintOverlay) {
      this.hintOverlay.classList.add('hidden');
      console.log('[UIControls] Hints modal closed');
    }
  }

  /**
   * Open Quest Info Modal
   */
  openInfo() {
    if (this.infoOverlay) {
      this.infoOverlay.classList.remove('hidden');
      this.updateQuestInfo();
      console.log('[UIControls] Info modal opened');
    }
  }

  /**
   * Close Quest Info Modal
   */
  closeInfo() {
    if (this.infoOverlay) {
      this.infoOverlay.classList.add('hidden');
      console.log('[UIControls] Info modal closed');
    }
  }

  /**
   * Update Quest Info content
   */
  updateQuestInfo() {
    // This will be populated by QuestManager
    // For now, just placeholder
    const questName = document.getElementById('quest-name');
    const questDesc = document.getElementById('quest-description');
    const objectivesList = document.getElementById('objectives-list');

    if (questName) questName.textContent = 'No active quest';
    if (questDesc) questDesc.textContent = 'Complete the tutorial to start quests.';
    if (objectivesList) objectivesList.innerHTML = '';
  }

  /**
   * Handle Debug Reset
   */
  handleDebugReset() {
    const confirmed = confirm(
      '⚠️ WARNUNG: Dies löscht deinen gesamten Spielfortschritt!\n\nMöchtest du wirklich fortfahren?'
    );

    if (confirmed) {
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('questProgress_') || key === 'levelIndex' || key === 'unlockedRooms')) {
          keysToRemove.push(key);
        }
      }

      keysToRemove.forEach(key => localStorage.removeItem(key));
      console.log(`[UIControls] ${keysToRemove.length} LocalStorage Keys gelöscht:`, keysToRemove);

      alert('✅ Fortschritt wurde zurückgesetzt!\nDie Seite wird neu geladen...');
      window.location.reload();
    }
  }

  /**
   * Setup Keyboard Shortcuts
   */
  setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      // ESC - Toggle Terminal
      if (e.key === 'Escape') {
        // Close modals first if open
        if (!this.hintOverlay.classList.contains('hidden')) {
          this.closeHints();
          return;
        }
        if (!this.infoOverlay.classList.contains('hidden')) {
          this.closeInfo();
          return;
        }

        // Otherwise toggle terminal
        this.toggleTerminal();
      }

      // H - Open Hints
      if (e.key === 'h' || e.key === 'H') {
        if (!this.hintOverlay.classList.contains('hidden')) return; // Already open
        this.openHints();
      }

      // I - Open Info
      if (e.key === 'i' || e.key === 'I') {
        if (!this.infoOverlay.classList.contains('hidden')) return; // Already open
        this.openInfo();
      }
    });
  }
}
