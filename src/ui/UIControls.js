
export class UIControls {
  constructor() {
    // Elements
    this.terminalBtn = document.getElementById('terminal-btn');
    this.bottomPanel = document.getElementById('bottom-panel');
    this.closeTerminalBtn = document.getElementById('close-terminal');

    this.hintsBtn = document.getElementById('hints-btn');
    this.hintOverlay = document.getElementById('hint-overlay');
    this.closeHintsBtn = document.getElementById('close-hints');

    this.debugResetBtn = document.getElementById('debug-reset');

    this.questlogBtn = document.getElementById('questlog-btn');
    this.questlogPanel = document.getElementById('questlog-panel');
    this.questlogCollapseBtn = document.getElementById('questlog-collapse-btn');

    // State
    this.isTerminalOpen = false;
    this.isQuestlogOpen = false;
    this.init();
  }

  init() {
   // console.log('[UIControls] Initializing UI controls...');



    // Terminal toggle
    if (this.terminalBtn) {
      this.terminalBtn.addEventListener('click', () => this.toggleTerminal());
    }

    if (this.closeTerminalBtn) {
      this.closeTerminalBtn.addEventListener('click', () => this.closeTerminal());
    }

    // Quest Log toggle
    if (this.questlogBtn) {
      this.questlogBtn.addEventListener('click', () => this.toggleQuestlog());
    }

    if (this.questlogCollapseBtn) {
      this.questlogCollapseBtn.addEventListener('click', () => this.toggleQuestlog());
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

    // Debug reset
    if (this.debugResetBtn) {
      this.debugResetBtn.addEventListener('click', () => this.handleDebugReset());
    }

    // Keyboard shortcuts
    this.setupKeyboardShortcuts();

   // console.log('[UIControls] Initialized');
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
     // console.log('[UIControls] Terminal opened');
    }
  }

  /**
   * Close Terminal Panel
   */
  closeTerminal() {
    if (this.bottomPanel) {
      this.bottomPanel.classList.add('closed');
      this.isTerminalOpen = false;
   //   console.log('[UIControls] Terminal closed');
    }
  }

  /**
   * Open Hints Modal
   */
  openHints() {
    if (this.hintOverlay) {
      this.hintOverlay.classList.remove('hidden');
     // console.log('[UIControls] Hints modal opened');
    }
  }

  /**
   * Close Hints Modal
   */
  closeHints() {
    if (this.hintOverlay) {
      this.hintOverlay.classList.add('hidden');
     // console.log('[UIControls] Hints modal closed');
    }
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
        if (key && (key.startsWith('questProgress_') || key.startsWith('worldState') || key === 'levelIndex' || key === 'unlockedRooms')) {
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
   * Toggle Quest Log Panel
   */
  toggleQuestlog() {
    if (this.questlogPanel) {
      this.isQuestlogOpen = !this.isQuestlogOpen;
      if (this.isQuestlogOpen) {
        this.questlogPanel.classList.remove('closed');
      } else {
        this.questlogPanel.classList.add('closed');
      }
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

        // Otherwise toggle terminal
        this.toggleTerminal();
      }

      // Q - Toggle Quest Log
      if (e.key === 'q' || e.key === 'Q') {
        this.toggleQuestlog();
      }
    });
  }
}
