
import { state } from '../game/core/state/state.js';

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
    this.levelResetBtn = document.getElementById('level-reset');
    this.questStepBackBtn = document.getElementById('quest-step-back');
    this.navToggleBtn = document.getElementById('nav-toggle');
    this.topNavActions = document.querySelector('.top-nav-actions');
    this.topNavRight = document.querySelector('.top-nav-right');

    this.questlogBtn = document.getElementById('questlog-btn');
    this.questlogPanel = document.getElementById('questlog-panel');
    this.questlogCollapseBtn = document.getElementById('questlog-collapse-btn');

    // State
    this.isTerminalOpen = false;
    this.isQuestlogOpen = false;

    // Store bound handlers for cleanup
    this._handlers = {
      toggleTerminal: () => this.toggleTerminal(),
      closeTerminal: () => this.closeTerminal(),
      toggleQuestlog: () => this.toggleQuestlog(),
      openHints: () => this.openHints(),
      closeHints: () => this.closeHints(),
      debugReset: () => this.handleDebugReset(),
      levelReset: () => this.handleLevelReset(),
      questStepBack: () => this.handleQuestStepBack(),
      toggleNavMenu: () => this.toggleNavMenu(),
      hintOverlayClick: (e) => {
        if (e.target === this.hintOverlay) {
          this.closeHints();
        }
      },
      keydown: (e) => {
        // ESC - Toggle Terminal
        if (e.key === 'Escape') {
          // Close modals first if open
          if (this.hintOverlay && !this.hintOverlay.classList.contains('hidden')) {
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
      }
    };

    this.init();
  }

  init() {
   // console.log('[UIControls] Initializing UI controls...');

    // Terminal toggle
    if (this.terminalBtn) {
      this.terminalBtn.addEventListener('click', this._handlers.toggleTerminal);
    }

    if (this.closeTerminalBtn) {
      this.closeTerminalBtn.addEventListener('click', this._handlers.closeTerminal);
    }

    // Quest Log toggle
    if (this.questlogBtn) {
      this.questlogBtn.addEventListener('click', this._handlers.toggleQuestlog);
    }

    if (this.questlogCollapseBtn) {
      this.questlogCollapseBtn.addEventListener('click', this._handlers.toggleQuestlog);
    }

    // Hints modal
    if (this.hintsBtn) {
      this.hintsBtn.addEventListener('click', this._handlers.openHints);
    }

    if (this.closeHintsBtn) {
      this.closeHintsBtn.addEventListener('click', this._handlers.closeHints);
    }

    // Click outside to close hints
    if (this.hintOverlay) {
      this.hintOverlay.addEventListener('click', this._handlers.hintOverlayClick);
    }

    // Debug reset
    if (this.debugResetBtn) {
      this.debugResetBtn.addEventListener('click', this._handlers.debugReset);
    }

    if (this.levelResetBtn) {
      this.levelResetBtn.addEventListener('click', this._handlers.levelReset);
    }

    if (this.questStepBackBtn) {
      this.questStepBackBtn.addEventListener('click', this._handlers.questStepBack);
    }

    if (this.navToggleBtn) {
      this.navToggleBtn.addEventListener('click', this._handlers.toggleNavMenu);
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
      'WARNUNG: Dies loescht deinen gesamten Spielfortschritt!\n\nMoechtest du wirklich fortfahren?'
    );

    if (confirmed) {
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('questProgress_') || key.startsWith('worldState') || key === 'levelIndex' || key === 'unlockedRooms' || key === 'furnitureCodeStorage')) {
          keysToRemove.push(key);
        }
      }

      keysToRemove.forEach(key => localStorage.removeItem(key));

      alert('OK. Fortschritt wurde zurueckgesetzt!\nDie Seite wird neu geladen...');
      window.location.reload();
    }
  }
  /**
   * Handle Level Reset (world state only)
   */
  handleLevelReset() {
    const confirmed = confirm(
      'WARNUNG: Dies setzt den aktuellen Level-Zustand zurueck (Items/Container).\\n\\nFortfahren?'
    );

    if (!confirmed) return;

    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('worldState_')) {
        keysToRemove.push(key);
      }
    }

    keysToRemove.forEach(key => localStorage.removeItem(key));
    window.location.reload();
  }

  /**
   * Go one quest phase back
   */
  handleQuestStepBack() {
    if (state.questManager && typeof state.questManager.goToPreviousPhase === 'function') {
      state.questManager.goToPreviousPhase();
    }
  }

  /**
   * Toggle mobile nav menu
   */
  toggleNavMenu() {
    if (this.topNavActions) {
      this.topNavActions.classList.toggle('open');
    }
    if (this.topNavRight) {
      this.topNavRight.classList.toggle('open');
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
   * Open Quest Log Panel
   */
  openQuestLog() {
    if (this.questlogPanel) {
      this.questlogPanel.classList.remove('closed');
      this.isQuestlogOpen = true;
    }
  }

  /**
   * Close Quest Log Panel
   */
  closeQuestLog() {
    if (this.questlogPanel) {
      this.questlogPanel.classList.add('closed');
      this.isQuestlogOpen = false;
    }
  }

  /**
   * Open Inventory Panel
   */
  openInventory() {
    const inventoryPanel = document.getElementById('inventory-panel');
    const inventoryToggleBtn = document.getElementById('inventory-toggle-btn-nav');
    if (inventoryPanel) {
      inventoryPanel.classList.remove('hidden');
      if (inventoryToggleBtn) {
        inventoryToggleBtn.classList.add('active');
      }
    }
  }

  /**
   * Close Inventory Panel
   */
  closeInventory() {
    const inventoryPanel = document.getElementById('inventory-panel');
    if (inventoryPanel) {
      inventoryPanel.classList.add('hidden');
    }
  }

  /**
   * Setup Keyboard Shortcuts
   */
  setupKeyboardShortcuts() {
    document.addEventListener('keydown', this._handlers.keydown);
  }

  /**
   * Cleanup all event listeners
   */
  dispose() {
    // Remove all button listeners
    if (this.terminalBtn) {
      this.terminalBtn.removeEventListener('click', this._handlers.toggleTerminal);
    }

    if (this.closeTerminalBtn) {
      this.closeTerminalBtn.removeEventListener('click', this._handlers.closeTerminal);
    }

    if (this.questlogBtn) {
      this.questlogBtn.removeEventListener('click', this._handlers.toggleQuestlog);
    }

    if (this.questlogCollapseBtn) {
      this.questlogCollapseBtn.removeEventListener('click', this._handlers.toggleQuestlog);
    }

    if (this.hintsBtn) {
      this.hintsBtn.removeEventListener('click', this._handlers.openHints);
    }

    if (this.closeHintsBtn) {
      this.closeHintsBtn.removeEventListener('click', this._handlers.closeHints);
    }

    if (this.hintOverlay) {
      this.hintOverlay.removeEventListener('click', this._handlers.hintOverlayClick);
    }

    if (this.debugResetBtn) {
      this.debugResetBtn.removeEventListener('click', this._handlers.debugReset);
    }

    if (this.levelResetBtn) {
      this.levelResetBtn.removeEventListener('click', this._handlers.levelReset);
    }

    if (this.questStepBackBtn) {
      this.questStepBackBtn.removeEventListener('click', this._handlers.questStepBack);
    }

    if (this.navToggleBtn) {
      this.navToggleBtn.removeEventListener('click', this._handlers.toggleNavMenu);
    }

    // Remove keyboard listener
    document.removeEventListener('keydown', this._handlers.keydown);

    console.log('[UIControls] Disposed');
  }
}









