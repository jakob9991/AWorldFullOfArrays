
import { state } from '../game/core/state/state.js';
import { SaveManager } from '../game/core/state/SaveManager.js';
import { SettingsManager } from '../game/core/state/SettingsManager.js';
import { slideIn, slideOut, fadeIn, fadeOut, modalPopIn, modalPopOut } from './motion.js';
import { VirtualJoystick } from './VirtualJoystick.js';
import { CheatSheetUI } from './CheatSheetUI.js';

export class UIControls {
  constructor() {
    // Elements
    this.terminalBtn = document.getElementById('terminal-btn');
    this.bottomPanel = document.getElementById('bottom-panel');
    this.rightSidebar = document.querySelector('.right-sidebar');
    this.closeTerminalBtn = document.getElementById('close-terminal');

    this.hintsBtn = document.getElementById('hints-btn');
    this.hintOverlay = document.getElementById('hint-overlay');
    this.closeHintsBtn = document.getElementById('close-hints');

    this.settingsBtn = document.getElementById('settings-btn');
    this.settingsOverlay = document.getElementById('settings-overlay');
    this.closeSettingsBtn = document.getElementById('close-settings');
    this.settingsBackBtn = document.getElementById('settings-back-menu');
    this.settingsOpenBtn = document.getElementById('settings-open');
    this.settingsResetBtn = document.getElementById('settings-reset');
    this.settingsResumeBtn = document.getElementById('settings-resume');
    this.fullSettingsOverlay = document.getElementById('game-settings-overlay');
    this.closeFullSettingsBtn = document.getElementById('close-game-settings');
    this.settingsSaveBtn = document.getElementById('settings-save-btn');
    this.masterSlider = document.getElementById('set-vol-master');
    this.musicSlider = document.getElementById('set-vol-music');
    this.sfxSlider = document.getElementById('set-vol-sfx');
    this.textSlowBtn = document.getElementById('set-text-slow');
    this.textNormBtn = document.getElementById('set-text-norm');
    this.textFastBtn = document.getElementById('set-text-fast');
    this.autoAdvanceToggle = document.getElementById('set-auto-advance');
    this.languageBtn = document.getElementById('set-language');
    this.previewPanel = document.getElementById('settings-text-preview');
    this.previewMessage = document.getElementById('settings-preview-message');
    this.previewCloseBtn = document.getElementById('settings-preview-close');
    this._previewInterval = null;
    this._previewDismissHandler = null;

    this.settingsManager = state.settingsManager || new SettingsManager();
    if (!state.settingsManager) state.settingsManager = this.settingsManager;

    this.debugResetBtn = document.getElementById('debug-reset');
    this.levelResetBtn = document.getElementById('level-reset');
    this.questStepBackBtn = document.getElementById('quest-step-back');
    this.navToggleBtn = document.getElementById('nav-toggle');
    this.topNavActions = document.querySelector('.top-nav-actions');
    this.topNavRight = document.querySelector('.top-nav-right');

    this.questlogBtn = document.getElementById('questlog-btn');
    this.questlogPanel = document.getElementById('questlog-panel');
    this.questlogCollapseBtn = document.getElementById('questlog-collapse-btn');

    this.inventoryPanel = document.getElementById('inventory-panel');
    this.inventoryToggleBtn = document.getElementById('inventory-toggle-btn-nav');

    // Quest Step Navigation Buttons
    this.stepBackBtn = document.getElementById('step-back-btn');
    this.stepForwardBtn = document.getElementById('step-forward-btn');

    // Code Editor Expand Button (Mobile)
    this.expandCodeEditorBtn = document.getElementById('expand-code-editor');
    this.rightSidebar = document.querySelector('.right-sidebar');

    // Virtual Joystick (Mobile)
    this.virtualJoystick = null;

    // Level Reset Modal Elements
    this.levelResetOverlay = document.getElementById('level-reset-overlay');
    this.levelResetCancelBtn = document.getElementById('level-reset-cancel');
    this.levelResetConfirmBtn = document.getElementById('level-reset-confirm');

    // State
    this.isTerminalOpen = false;
    this.isQuestlogOpen = false;
    this.isInventoryOpen = false;

    // Store bound handlers for cleanup
    this._handlers = {
      toggleTerminal: () => this.toggleTerminal(),
      closeTerminal: () => this.closeTerminal(),
      toggleQuestlog: () => this.toggleQuestlog(),
      openHints: () => this.openHints(),
      closeHints: () => this.closeHints(),
      openSettings: () => this.openSettings(),
      closeSettings: () => this.closeSettings(),
      settingsBack: () => this.goToMainMenu(),
      settingsOpen: () => this.openSettingsMenu(),
      settingsReset: () => this.showLevelResetModal(),
      settingsSave: () => this.handleSettingsSave(),
      levelResetCancel: () => this.hideLevelResetModal(),
      levelResetConfirm: () => this.confirmLevelReset(),
      levelResetOverlayClick: (e) => {
        if (e.target === this.levelResetOverlay) {
          this.hideLevelResetModal();
        }
      },
      previewClose: () => this.hideTextPreview(),
      autoAdvanceChange: (e) => this.handleAutoAdvanceChange(e),
      settingsResume: () => this.closeSettings(),
      openFullSettings: () => this.openFullSettings(),
      closeFullSettings: () => this.closeFullSettings(),
      debugReset: () => this.handleDebugReset(),
      levelReset: () => this.handleLevelReset(),
      questStepBack: () => this.handleQuestStepBack(),
      stepBack: () => this.handleStepBack(),
      stepForward: () => this.handleStepForward(),
      toggleNavMenu: () => this.toggleNavMenu(),
      expandCodeEditor: () => this.toggleCodeEditorExpand(),
      hintOverlayClick: (e) => {
        if (e.target === this.hintOverlay) {
          this.closeHints();
        }
      },
      settingsOverlayClick: (e) => {
        if (e.target === this.settingsOverlay) {
          this.closeSettings();
        }
      },
      keydown: (e) => {
        // ESC - Pause menu
        if (e.key === 'Escape') {
          if (this.levelResetOverlay && !this.levelResetOverlay.classList.contains('hidden')) {
            this.hideLevelResetModal();
            return;
          }
          if (this.hintOverlay && !this.hintOverlay.classList.contains('hidden')) {
            this.closeHints();
            return;
          }
          if (this.fullSettingsOverlay && !this.fullSettingsOverlay.classList.contains('hidden')) {
            this.closeFullSettings();
            return;
          }
          if (this.settingsOverlay && !this.settingsOverlay.classList.contains('hidden')) {
            this.closeSettings();
            return;
          }
          this.openSettings();
          return;
        }

        if (this.shouldIgnoreShortcuts(e)) return;

        if (state.isPaused) return;

        // T - Toggle Terminal
        if (e.key === 't' || e.key === 'T') {
          this.toggleTerminal();
        }

        // H - Open Hints
        if (e.key === 'h' || e.key === 'H') {
          this.openHints();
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

    // Settings modal
    if (this.settingsBtn) {
      this.settingsBtn.addEventListener('click', this._handlers.openSettings);
    }

    if (this.closeSettingsBtn) {
      this.closeSettingsBtn.addEventListener('click', this._handlers.closeSettings);
    }

    if (this.settingsOverlay) {
      this.settingsOverlay.addEventListener('click', this._handlers.settingsOverlayClick);
    }

    if (this.settingsBackBtn) {
      this.settingsBackBtn.addEventListener('click', this._handlers.settingsBack);
    }

    if (this.settingsOpenBtn) {
      this.settingsOpenBtn.addEventListener('click', this._handlers.openFullSettings);
    }

    if (this.settingsResetBtn) {
      this.settingsResetBtn.addEventListener('click', this._handlers.settingsReset);
    }

    // Level Reset Modal
    if (this.levelResetCancelBtn) {
      this.levelResetCancelBtn.addEventListener('click', this._handlers.levelResetCancel);
    }

    if (this.levelResetConfirmBtn) {
      this.levelResetConfirmBtn.addEventListener('click', this._handlers.levelResetConfirm);
    }

    if (this.levelResetOverlay) {
      this.levelResetOverlay.addEventListener('click', this._handlers.levelResetOverlayClick);
    }

    if (this.settingsSaveBtn) {
      this.settingsSaveBtn.addEventListener('click', this._handlers.settingsSave);
    }

    if (this.settingsResumeBtn) {
      this.settingsResumeBtn.addEventListener('click', this._handlers.settingsResume);
    }

    if (this.closeFullSettingsBtn) {
      this.closeFullSettingsBtn.addEventListener('click', this._handlers.closeFullSettings);
    }

    if (this.fullSettingsOverlay) {
      this.fullSettingsOverlay.addEventListener('click', (e) => {
        if (e.target === this.fullSettingsOverlay) {
          this.closeFullSettings();
        }
      });
    }

    if (this.masterSlider) {
      this.masterSlider.addEventListener('input', (e) => {
        this.settingsManager.setVolume('masterVolume', e.target.value);
        this.applySettingsToGame();
      });
    }

    if (this.musicSlider) {
      this.musicSlider.addEventListener('input', (e) => {
        this.settingsManager.setVolume('musicVolume', e.target.value);
        this.applySettingsToGame();
      });
    }

    if (this.sfxSlider) {
      this.sfxSlider.addEventListener('input', (e) => {
        this.settingsManager.setVolume('sfxVolume', e.target.value);
        this.applySettingsToGame();
      });
    }

    if (this.textSlowBtn) {
      this.textSlowBtn.addEventListener('click', () => {
        this.settingsManager.setTextSpeed('slow');
        this.setActiveTextSpeed('slow');
        this.applySettingsToGame();
        this.startTextPreview(this.settingsManager.getTypingSpeedMs());
      });
    }

    if (this.textNormBtn) {
      this.textNormBtn.addEventListener('click', () => {
        this.settingsManager.setTextSpeed('normal');
        this.setActiveTextSpeed('normal');
        this.applySettingsToGame();
        this.startTextPreview(this.settingsManager.getTypingSpeedMs());
      });
    }

    if (this.textFastBtn) {
      this.textFastBtn.addEventListener('click', () => {
        this.settingsManager.setTextSpeed('fast');
        this.setActiveTextSpeed('fast');
        this.applySettingsToGame();
        this.startTextPreview(this.settingsManager.getTypingSpeedMs());
      });
    }

    if (this.autoAdvanceToggle) {
      this.autoAdvanceToggle.addEventListener('change', this._handlers.autoAdvanceChange);
    }

    if (this.languageBtn) {
      this.languageBtn.addEventListener('click', () => {
        alert('Verfuegbare Sprachen: Deutsch');
      });
    }

    if (this.previewCloseBtn) {
      this.previewCloseBtn.addEventListener('click', this._handlers.previewClose);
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

    // Quest Step Navigation
    if (this.stepBackBtn) {
      this.stepBackBtn.addEventListener('click', this._handlers.stepBack);
    }

    if (this.stepForwardBtn) {
      this.stepForwardBtn.addEventListener('click', this._handlers.stepForward);
    }

    // Code Editor Expand (Mobile)
    if (this.expandCodeEditorBtn) {
      this.expandCodeEditorBtn.addEventListener('click', this._handlers.expandCodeEditor);
    }

    // Keyboard shortcuts
    this.setupKeyboardShortcuts();

    this.syncInitialStates();

    // Initial update of step navigation buttons
    this.updateStepNavButtons();

    // Initialize Virtual Joystick (Mobile only)
    this.virtualJoystick = new VirtualJoystick();

    // Initialize CheatSheet
    this.cheatSheet = new CheatSheetUI();
    state.cheatSheet = this.cheatSheet;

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
    if (!this.rightSidebar) return;
    this.isTerminalOpen = true;
    slideIn(this.rightSidebar, {
      axis: 'y',
      fromPercent: 120,
      display: 'flex',
      removeClass: 'closed'
    });
    if (this.terminalBtn) {
      this.terminalBtn.classList.add('active');
    }
   // console.log('[UIControls] Terminal opened');
  }

  /**
   * Close Terminal Panel
   */
  closeTerminal() {
    if (!this.rightSidebar) return;
    this.isTerminalOpen = false;
    slideOut(this.rightSidebar, {
      axis: 'y',
      toPercent: 120,
      display: 'none',
      addClass: 'closed'
    });
    if (this.terminalBtn) {
      this.terminalBtn.classList.remove('active');
    }
 //   console.log('[UIControls] Terminal closed');
  }

  /**
   * Open Hints Modal
   */
  openHints() {
    if (this.hintOverlay) {
      const modalContent = this.hintOverlay.querySelector('.modal-content');
      fadeIn(this.hintOverlay, { display: 'flex', removeClass: 'hidden', duration: 0.2 });
      modalPopIn(modalContent);
     // console.log('[UIControls] Hints modal opened');
    }
  }

  /**
   * Close Hints Modal
   */
  closeHints() {
    if (this.hintOverlay) {
      const modalContent = this.hintOverlay.querySelector('.modal-content');
      modalPopOut(modalContent);
      fadeOut(this.hintOverlay, {
        display: 'none',
        duration: 0.2,
        addHidden: true
      });
     // console.log('[UIControls] Hints modal closed');
    }
  }

  /**
   * Open Settings Modal
   */
  openSettings() {
    if (this.settingsOverlay) {
      state.isPaused = true;
      state.keys = {};
      const modalContent = this.settingsOverlay.querySelector('.modal-content, .settings-panel, .pause-menu-container');
      this.applySettingsToUI();
      this.applySettingsToGame();
      fadeIn(this.settingsOverlay, { display: 'flex', removeClass: 'hidden', duration: 0.2 });
      modalPopIn(modalContent);
    }
  }

  /**
   * Close Settings Modal
   */
  closeSettings() {
    if (this.settingsOverlay) {
      state.isPaused = false;
      const modalContent = this.settingsOverlay.querySelector('.modal-content, .settings-panel, .pause-menu-container');
      modalPopOut(modalContent);
      fadeOut(this.settingsOverlay, {
        display: 'none',
        duration: 0.2,
        addHidden: true
      });
    }
    this.hideTextPreview();
  }

  /**
   * Leave game and go to main menu
   */
  goToMainMenu() {
    window.location.href = 'mainMenu.html';
  }

  /**
   * Placeholder for future settings screen
   */
  openSettingsMenu() {
    alert('Settings folgen noch.');
  }

  openFullSettings() {
    if (!this.fullSettingsOverlay) return;
    if (this.settingsOverlay) this.settingsOverlay.classList.add('hidden');
    this.applySettingsToUI();
    this.applySettingsToGame();
    fadeIn(this.fullSettingsOverlay, { display: 'flex', removeClass: 'hidden', duration: 0.2 });
    const modalContent = this.fullSettingsOverlay.querySelector('.settings-panel');
    modalPopIn(modalContent);
  }

  closeFullSettings() {
    if (!this.fullSettingsOverlay) return;
    const modalContent = this.fullSettingsOverlay.querySelector('.settings-panel');
    modalPopOut(modalContent);
    fadeOut(this.fullSettingsOverlay, {
      display: 'none',
      duration: 0.2,
      addHidden: true
    });
    if (this.settingsOverlay) {
      this.settingsOverlay.classList.remove('hidden');
    }
    this.hideTextPreview();
  }

  handleSettingsSave() {
    this.applySettingsToGame();
    if (this.fullSettingsOverlay && !this.fullSettingsOverlay.classList.contains('hidden')) {
      this.closeFullSettings();
      return;
    }
    this.closeSettings();
  }

  setActiveTextSpeed(value) {
    [this.textSlowBtn, this.textNormBtn, this.textFastBtn].forEach(btn => {
      if (!btn) return;
      const isActive = btn.id === `set-text-${value}`;
      btn.classList.toggle('active', isActive);
    });
  }

  applySettingsToUI() {
    const settings = this.settingsManager.getState();
    if (this.masterSlider) this.masterSlider.value = String(settings.masterVolume);
    if (this.musicSlider) this.musicSlider.value = String(settings.musicVolume);
    if (this.sfxSlider) this.sfxSlider.value = String(settings.sfxVolume);
    this.setActiveTextSpeed(settings.textSpeed);
    if (this.autoAdvanceToggle) this.autoAdvanceToggle.checked = Boolean(settings.autoAdvanceDialogue);
  }

  applySettingsToGame() {
    const settings = this.settingsManager.getState();
    const master = (settings.masterVolume || 0) / 100;
    const music = (settings.musicVolume || 0) / 100;
    const sfx = (settings.sfxVolume || 0) / 100;

    if (state.audioManager) {
      state.audioManager.setMasterVolume(master);
      state.audioManager.setMusicVolume(music);
      state.audioManager.setSfxVolume(sfx);
    }

    if (state.dialogueManager) {
      const speedMs = this.settingsManager.getTypingSpeedMs();
      state.dialogueManager.setTypingSpeedMs(speedMs);
      state.dialogueManager.setAutoAdvanceDialogue(settings.autoAdvanceDialogue);
    }
  }

  handleAutoAdvanceChange(e) {
    if (!e || !e.target) return;
    this.settingsManager.setAutoAdvanceDialogue(e.target.checked);
    this.applySettingsToGame();
  }

  startTextPreview(speedMs) {
    if (!this.previewPanel || !this.previewMessage) return;
    const text = 'Dies ist ein Demo-Text. So schnell wird der Text geschrieben.';
    this.previewPanel.classList.remove('hidden');
    this.previewMessage.textContent = '';

    if (this._previewInterval) {
      clearInterval(this._previewInterval);
      this._previewInterval = null;
    }

    let index = 0;
    this._previewInterval = setInterval(() => {
      this.previewMessage.textContent += text.charAt(index);
      index += 1;
      if (index >= text.length) {
        clearInterval(this._previewInterval);
        this._previewInterval = null;
      }
    }, speedMs);

    if (!this._previewDismissHandler) {
      this._previewDismissHandler = (e) => {
        if (e.target.closest('#settings-text-preview')) return;
        if (e.target.closest('.pixel-toggle')) return;
        this.hideTextPreview();
      };
      document.addEventListener('pointerdown', this._previewDismissHandler);
    }
  }

  hideTextPreview() {
    if (this.previewPanel) this.previewPanel.classList.add('hidden');
    if (this._previewInterval) {
      clearInterval(this._previewInterval);
      this._previewInterval = null;
    }
    if (this._previewDismissHandler) {
      document.removeEventListener('pointerdown', this._previewDismissHandler);
      this._previewDismissHandler = null;
    }
  }

  shouldIgnoreShortcuts(e) {
    if (state.isEditorFocused) return true;
    const target = e.target;
    if (!target) return false;
    const tag = target.tagName;
    return target.isContentEditable || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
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
        if (key && (key.includes('questProgress_') ||
          key.includes('worldState') ||
          key.endsWith('levelIndex') ||
          key.endsWith('unlockedRooms') ||
          key.endsWith('furnitureCodeStorage') ||
          key === 'saveSlots' ||
          key === 'activeSaveSlot')) {
          keysToRemove.push(key);
        }
      }

      keysToRemove.forEach(key => localStorage.removeItem(key));

      alert('OK. Fortschritt wurde zurueckgesetzt!\nDie Seite wird neu geladen...');
      window.location.reload();
    }
  }
  /**
   * Show Level Reset Modal
   */
  showLevelResetModal() {
    // Hide pause overlay first
    if (this.settingsOverlay) {
      this.settingsOverlay.classList.add('hidden');
    }

    if (this.levelResetOverlay) {
      const modalContent = this.levelResetOverlay.querySelector('.confirm-modal');
      fadeIn(this.levelResetOverlay, { display: 'flex', removeClass: 'hidden', duration: 0.2 });
      if (modalContent) modalPopIn(modalContent);
    }
  }

  /**
   * Hide Level Reset Modal
   */
  hideLevelResetModal() {
    if (this.levelResetOverlay) {
      const modalContent = this.levelResetOverlay.querySelector('.confirm-modal');
      if (modalContent) modalPopOut(modalContent);
      fadeOut(this.levelResetOverlay, {
        display: 'none',
        duration: 0.2,
        addHidden: true
      });
    }

    // Show pause overlay again
    if (this.settingsOverlay) {
      this.settingsOverlay.classList.remove('hidden');
    }
  }

  /**
   * Confirm Level Reset - actually performs the reset
   */
  confirmLevelReset() {
    this.hideLevelResetModal();

    const keysToRemove = [];
    const scopedPrefix = SaveManager.getStoragePrefix();
    const levelIndex = state.questManager?.levelIndex;
    const mapId = state.mapId;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !scopedPrefix) continue;
      if (key.startsWith(scopedPrefix + 'worldState_')) {
        keysToRemove.push(key);
        continue;
      }
      if (key === SaveManager.scopedKey('worldState')) {
        keysToRemove.push(key);
        continue;
      }
      if (key === SaveManager.scopedKey('furnitureCodeStorage')) {
        keysToRemove.push(key);
        continue;
      }
      if (levelIndex && key.startsWith(scopedPrefix + `questProgress_level${levelIndex}_`)) {
        keysToRemove.push(key);
        continue;
      }
      if (key.startsWith(scopedPrefix + 'questStepSnapshots_level')) {
        keysToRemove.push(key);
        continue;
      }
      if (mapId && key.startsWith(scopedPrefix + `questProgress_level`) && key.includes(`_${mapId}`)) {
        keysToRemove.push(key);
      }
    }

    keysToRemove.forEach(key => localStorage.removeItem(key));
    window.location.reload();
  }

  /**
   * Handle Level Reset (legacy - now shows modal)
   */
  handleLevelReset() {
    this.showLevelResetModal();
  }

  /**
   * Go one quest phase back
   */
  handleQuestStepBack() {
    if (state.questManager && typeof state.questManager.goToPreviousPhase === 'function') {
      this.closeSettings();
      state.dialogueManager?.cancel?.();
      state.questManager.goToPreviousPhase();
      state.sceneTransition?.start?.('curtains', 0.01, 120);
    }
  }

  /**
   * Go one step back (Header navigation)
   */
  handleStepBack() {
    if (state.questManager && typeof state.questManager.goToPreviousPhase === 'function') {
      state.dialogueManager?.cancel?.();

      // Small delay to let dialogue close animation finish before opening new dialogue
      setTimeout(() => {
        state.questManager.goToPreviousPhase();
        state.sceneTransition?.start?.('curtains', 0.01, 120);
        this.updateStepNavButtons();
      }, 300); // Match slideOut animation duration
    }
  }

  /**
   * Go one step forward (Header navigation - redo)
   */
  handleStepForward() {
    if (state.questManager && typeof state.questManager.goToNextPhase === 'function') {
      state.dialogueManager?.cancel?.();

      // Small delay to let dialogue close animation finish before opening new dialogue
      setTimeout(() => {
        state.questManager.goToNextPhase();
        state.sceneTransition?.start?.('curtains', 0.01, 120);
        this.updateStepNavButtons();
      }, 300); // Match slideOut animation duration
    }
  }

  /**
   * Update enabled/disabled state of step navigation buttons
   */
  updateStepNavButtons() {
    if (!state.questManager) return;

    if (this.stepBackBtn) {
      const canGoBack = state.questManager.canGoBack?.() ?? false;
      this.stepBackBtn.disabled = !canGoBack;
    }

    if (this.stepForwardBtn) {
      const canGoForward = state.questManager.canGoForward?.() ?? false;
      this.stepForwardBtn.disabled = !canGoForward;
    }
  }

  /**
   * Toggle Code Editor Fullscreen (Mobile)
   */
  toggleCodeEditorExpand() {
    if (!this.rightSidebar) return;
    this.rightSidebar.classList.toggle('expanded');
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
        slideIn(this.questlogPanel, {
          axis: 'x',
          fromPercent: -120,
          display: 'flex',
          removeClass: 'closed'
        });
        if (this.questlogBtn) {
          this.questlogBtn.classList.add('active');
        }
      } else {
        slideOut(this.questlogPanel, {
          axis: 'x',
          toPercent: -120,
          display: 'none',
          addClass: 'closed'
        });
        if (this.questlogBtn) {
          this.questlogBtn.classList.remove('active');
        }
      }
    }
  }

  /**
   * Open Quest Log Panel
   */
  openQuestLog() {
    if (this.questlogPanel) {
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
  }

  /**
   * Close Quest Log Panel
   */
  closeQuestLog() {
    if (this.questlogPanel) {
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
  }

  /**
   * Open Inventory Panel
   */
  openInventory() {
    if (!this.inventoryPanel) return;
    this.isInventoryOpen = true;
    slideIn(this.inventoryPanel, {
      axis: 'x',
      fromPercent: -120,
      display: 'block',
      removeClass: 'hidden'
    });
    if (this.inventoryToggleBtn) {
      this.inventoryToggleBtn.classList.add('active');
    }
  }

  /**
   * Close Inventory Panel
   */
  closeInventory() {
    if (!this.inventoryPanel) return;
    this.isInventoryOpen = false;
    slideOut(this.inventoryPanel, {
      axis: 'x',
      toPercent: -120,
      display: 'none',
      addHidden: true
    });
    if (this.inventoryToggleBtn) {
      this.inventoryToggleBtn.classList.remove('active');
    }
  }

  /**
   * Toggle Inventory Panel
   */
  toggleInventory() {
    if (this.isInventoryOpen) {
      this.closeInventory();
    } else {
      this.openInventory();
    }
  }

  /**
   * Setup Keyboard Shortcuts
   */
  setupKeyboardShortcuts() {
    document.addEventListener('keydown', this._handlers.keydown);
  }

  /**
   * Sync initial open states to button styling
   */
  syncInitialStates() {
    if (this.rightSidebar) {
      this.isTerminalOpen = !this.rightSidebar.classList.contains('closed');
      if (this.terminalBtn) {
        this.terminalBtn.classList.toggle('active', this.isTerminalOpen);
      }
    }

    if (this.questlogPanel) {
      this.isQuestlogOpen = !this.questlogPanel.classList.contains('closed');
      if (this.questlogBtn) {
        this.questlogBtn.classList.toggle('active', this.isQuestlogOpen);
      }
    }

    if (this.inventoryPanel) {
      this.isInventoryOpen = !this.inventoryPanel.classList.contains('hidden');
      if (this.inventoryToggleBtn) {
        this.inventoryToggleBtn.classList.toggle('active', this.isInventoryOpen);
      }
    }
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

    if (this.settingsBtn) {
      this.settingsBtn.removeEventListener('click', this._handlers.openSettings);
    }

    if (this.closeSettingsBtn) {
      this.closeSettingsBtn.removeEventListener('click', this._handlers.closeSettings);
    }

    if (this.settingsOverlay) {
      this.settingsOverlay.removeEventListener('click', this._handlers.settingsOverlayClick);
    }

    if (this.settingsBackBtn) {
      this.settingsBackBtn.removeEventListener('click', this._handlers.settingsBack);
    }

    if (this.settingsOpenBtn) {
      this.settingsOpenBtn.removeEventListener('click', this._handlers.openFullSettings);
    }

    if (this.settingsResetBtn) {
      this.settingsResetBtn.removeEventListener('click', this._handlers.settingsReset);
    }

    if (this.settingsSaveBtn) {
      this.settingsSaveBtn.removeEventListener('click', this._handlers.settingsSave);
    }

    if (this.settingsResumeBtn) {
      this.settingsResumeBtn.removeEventListener('click', this._handlers.settingsResume);
    }

    if (this.closeFullSettingsBtn) {
      this.closeFullSettingsBtn.removeEventListener('click', this._handlers.closeFullSettings);
    }

    if (this.previewCloseBtn) {
      this.previewCloseBtn.removeEventListener('click', this._handlers.previewClose);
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

    if (this.autoAdvanceToggle) {
      this.autoAdvanceToggle.removeEventListener('change', this._handlers.autoAdvanceChange);
    }

    if (this.stepBackBtn) {
      this.stepBackBtn.removeEventListener('click', this._handlers.stepBack);
    }

    if (this.stepForwardBtn) {
      this.stepForwardBtn.removeEventListener('click', this._handlers.stepForward);
    }

    if (this.expandCodeEditorBtn) {
      this.expandCodeEditorBtn.removeEventListener('click', this._handlers.expandCodeEditor);
    }

    // Dispose Virtual Joystick
    if (this.virtualJoystick) {
      this.virtualJoystick.dispose();
      this.virtualJoystick = null;
    }

    // Remove keyboard listener
    document.removeEventListener('keydown', this._handlers.keydown);

    console.log('[UIControls] Disposed');
  }
}
