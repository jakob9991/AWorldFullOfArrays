import { state } from '../game/core/state/state.js';

/**
 * CheatSheet UI - Shows all learned commands
 * Always visible reference for players
 */
export class CheatSheetUI {
  constructor() {
    this.panel = document.getElementById('cheatsheet-panel');
    this.content = document.getElementById('cheatsheet-content');
    this.toggleBtn = document.getElementById('cheatsheet-toggle-btn');
    this.minimizeBtn = document.getElementById('cheatsheet-minimize-btn');
    this.commandsList = document.getElementById('cheatsheet-commands');

    this.isMinimized = false;
    this.learnedCommands = new Set();

    this.setupEventListeners();
    this.loadLearnedCommands();
  }

  setupEventListeners() {
    // Toggle button (mobile)
    if (this.toggleBtn) {
      this.toggleBtn.addEventListener('click', () => {
        this.toggle();
      });
    }

    // Minimize button (desktop)
    if (this.minimizeBtn) {
      this.minimizeBtn.addEventListener('click', () => {
        this.toggleMinimize();
      });
    }

    // Keyboard shortcut: H (but not when editor is focused)
    document.addEventListener('keydown', (e) => {
      if (e.key === 'h' || e.key === 'H') {
        // Don't toggle if editor is focused
        if (state.isEditorFocused) {
          return;
        }

        // Also check if focused element is an input/textarea
        const activeEl = document.activeElement;
        if (activeEl && (activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'INPUT')) {
          return;
        }

        e.preventDefault();
        this.toggle();
      }
    });
  }

  toggle() {
    if (this.panel) {
      this.panel.classList.toggle('hidden');
    }
  }

  toggleMinimize() {
    this.isMinimized = !this.isMinimized;

    if (this.isMinimized) {
      this.content.classList.add('minimized');
      this.minimizeBtn.textContent = '▼';
    } else {
      this.content.classList.remove('minimized');
      this.minimizeBtn.textContent = '▲';
    }
  }

  /**
   * Add a new learned command
   * @param {Object} command - Command object with id, syntax, description
   */
  learnCommand(command) {
    if (this.learnedCommands.has(command.id)) {
      return; // Already learned
    }

    this.learnedCommands.add(command.id);
    this.saveLearnedCommands();
    this.renderCommands();

    // Show notification
    this.showNewCommandNotification(command);
  }

  /**
   * Render all learned commands
   */
  renderCommands() {
    if (!this.commandsList) return;

    const commands = this.getAllCommands();
    const learnedCommandsArray = commands.filter(cmd => this.learnedCommands.has(cmd.id));

    if (learnedCommandsArray.length === 0) {
      this.commandsList.innerHTML = '<div class="cheatsheet-empty">Noch keine Befehle gelernt</div>';
      return;
    }

    this.commandsList.innerHTML = learnedCommandsArray
      .map(cmd => `
        <div class="cheatsheet-command">
          <div class="cheatsheet-syntax">${cmd.syntax}</div>
          <div class="cheatsheet-description">${cmd.description}</div>
        </div>
      `)
      .join('');

    // Update counter
    const counter = document.getElementById('cheatsheet-counter');
    if (counter) {
      counter.textContent = `${learnedCommandsArray.length}`;
    }
  }

  /**
   * Get all available commands
   */
  getAllCommands() {
    return [
      {
        id: 'console_log',
        syntax: 'console.log(array)',
        description: 'Gibt Array in der Konsole aus',
        category: 'basics'
      },
      {
        id: 'array_length',
        syntax: 'array.length',
        description: 'Anzahl der Elemente',
        category: 'basics'
      },
      {
        id: 'array_index',
        syntax: 'array[0]',
        description: 'Element an Position 0 (erstes)',
        category: 'basics'
      },
      {
        id: 'array_index_last',
        syntax: 'array[array.length-1]',
        description: 'Letztes Element',
        category: 'basics'
      },
      {
        id: 'array_pop',
        syntax: 'array.pop()',
        description: 'Entfernt letztes Element',
        category: 'manipulation'
      },
      {
        id: 'array_push',
        syntax: 'array.push(item)',
        description: 'Fügt am Ende hinzu',
        category: 'manipulation'
      },
      {
        id: 'array_shift',
        syntax: 'array.shift()',
        description: 'Entfernt erstes Element',
        category: 'manipulation'
      },
      {
        id: 'array_unshift',
        syntax: 'array.unshift(item)',
        description: 'Fügt am Anfang hinzu',
        category: 'manipulation'
      },
      {
        id: 'array_indexOf',
        syntax: 'array.indexOf(item)',
        description: 'Position des Elements (oder -1)',
        category: 'search'
      },
      {
        id: 'array_includes',
        syntax: 'array.includes(item)',
        description: 'Prüft ob Element vorhanden (true/false)',
        category: 'search'
      },
      {
        id: 'array_splice',
        syntax: 'array.splice(index, count)',
        description: 'Entfernt Element(e) an Position',
        category: 'advanced'
      },
      {
        id: 'array_slice',
        syntax: 'array.slice(start, end)',
        description: 'Kopiert Teil des Arrays',
        category: 'advanced'
      },
      {
        id: 'array_join',
        syntax: 'array.join(separator)',
        description: 'Verbindet zu String',
        category: 'advanced'
      }
    ];
  }

  /**
   * Show notification when new command is learned
   */
  showNewCommandNotification(command) {
    const notification = document.createElement('div');
    notification.className = 'cheatsheet-notification';
    notification.innerHTML = `
      <div class="cheatsheet-notification-content">
        <div class="cheatsheet-notification-title">Neuer Befehl!</div>
        <div class="cheatsheet-notification-syntax">${command.syntax}</div>
      </div>
    `;

    document.body.appendChild(notification);

    // Animate in
    setTimeout(() => {
      notification.classList.add('show');
    }, 10);

    // Remove after 3 seconds
    setTimeout(() => {
      notification.classList.remove('show');
      setTimeout(() => {
        notification.remove();
      }, 300);
    }, 3000);
  }

  /**
   * Save learned commands to localStorage (using SaveManager scoped keys)
   */
  saveLearnedCommands() {
    const commands = Array.from(this.learnedCommands);
    const key = this.getScopedKey('cheatsheet_learned');
    localStorage.setItem(key, JSON.stringify(commands));
  }

  /**
   * Load learned commands from localStorage
   */
  loadLearnedCommands() {
    try {
      const key = this.getScopedKey('cheatsheet_learned');
      const saved = localStorage.getItem(key);
      if (saved) {
        const commands = JSON.parse(saved);
        this.learnedCommands = new Set(commands);
        this.renderCommands();
      }
    } catch (e) {
      console.warn('[CheatSheet] Failed to load learned commands:', e);
    }
  }

  /**
   * Get scoped localStorage key (per level)
   */
  getScopedKey(key) {
    // Use same scoping as SaveManager for level-specific data
    const levelIndex = parseInt(localStorage.getItem('game_levelIndex') || '1', 10);
    return `game_level${levelIndex}_${key}`;
  }

  /**
   * Set learned commands from external state (for snapshot restoration)
   * @param {Array<string>} commandIds - Array of command IDs to set as learned
   */
  setLearnedCommands(commandIds) {
    if (!Array.isArray(commandIds)) {
      console.warn('[CheatSheet] setLearnedCommands: invalid input', commandIds);
      return;
    }

    this.learnedCommands = new Set(commandIds);
    this.saveLearnedCommands();
    this.renderCommands();
  }

  /**
   * Get current learned commands as array (for snapshot saving)
   * @returns {Array<string>} Array of learned command IDs
   */
  getLearnedCommands() {
    return Array.from(this.learnedCommands);
  }

  /**
   * Reset all learned commands (for testing)
   */
  reset() {
    this.learnedCommands.clear();
    this.saveLearnedCommands();
    this.renderCommands();
  }

  /**
   * Dispose
   */
  dispose() {
    console.log('[CheatSheetUI] Disposed');
  }
}
