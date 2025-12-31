/**
 * HintSystem - Progressive 3-Level Hint Management
 *
 * Implementiert forschungsbasiertes Hint-System mit:
 * - 3 Stufen: Conceptual → Syntax → Example
 * - Progressive Auto-Reveal (15s/30s/45s)
 * - Click-to-Reveal wenn verfügbar
 * - Visual States: locked, available, revealed
 */
export class HintSystem {
  constructor(overlaySelector = '#hint-overlay') {
    this.overlay = document.querySelector(overlaySelector);
    this.hintContainerEl = document.querySelector('#hint-container');
    this.hintsBtn = document.querySelector('#hints-btn');
    this.hintsBadge = document.querySelector('#hints-badge');

    if (!this.overlay || !this.hintContainerEl) {
      console.error('[HintSystem] Container not found:', overlaySelector);
      return;
    }

    // State
    this.hints = {}; // { level1: { text, revealAfter, type, state, timer } }
    this.timers = [];

    console.log('[HintSystem] Initialized (Modal Mode)');
  }

  /**
   * Lädt Hints aus Quest-Config und startet Timer
   * @param {Object} hintConfig - { level1: {...}, level2: {...}, level3: {...} }
   */
  loadHints(hintConfig) {
    if (!hintConfig || Object.keys(hintConfig).length === 0) {
      console.warn('[HintSystem] No hints provided');
      return;
    }

    // Reset existing state
    this.reset();

    // Parse hint config
    this.hints = {};
    Object.keys(hintConfig).forEach(level => {
      this.hints[level] = {
        ...hintConfig[level],
        state: 'locked' // locked | available | revealed
      };
    });

    console.log(`[HintSystem] Loaded ${Object.keys(this.hints).length} hints`);

    // Render hint cards
    this.renderAllHints();

    // Start timers for auto-reveal
    this.startAllTimers();
  }

  /**
   * Rendert alle Hint-Cards in den Container
   */
  renderAllHints() {
    this.hintContainerEl.innerHTML = '';

    Object.keys(this.hints).forEach(level => {
      const hint = this.hints[level];
      const card = this.createHintCard(level, hint);
      this.hintContainerEl.appendChild(card);
    });
  }

  /**
   * Erstellt einzelne Hint-Card DOM
   * @param {string} level - 'level1', 'level2', 'level3'
   * @param {Object} hint - Hint-Objekt mit text, type, state
   * @returns {HTMLElement} Hint-Card Element
   */
  createHintCard(level, hint) {
    const card = document.createElement('div');
    card.className = `hint-card hint-${hint.state}`;
    card.dataset.level = level;

    // Header mit Icon
    const header = document.createElement('div');
    header.className = 'hint-header-row';

    const icon = this.getIconForType(hint.type);
    const levelNum = level.replace('level', '');

    header.innerHTML = `
      <span class="hint-icon">${icon}</span>
      <span class="hint-title">Hint ${levelNum}: ${this.getTypeLabel(hint.type)}</span>
      <span class="hint-state-indicator">${this.getStateIcon(hint.state)}</span>
    `;

    card.appendChild(header);

    // Content (hidden wenn locked)
    const content = document.createElement('div');
    content.className = 'hint-content';

    if (hint.state === 'revealed') {
      content.textContent = hint.text;
      content.classList.add('visible');
    } else if (hint.state === 'available') {
      content.textContent = '🔓 Click to reveal hint';
      content.classList.add('hint-prompt');
    } else {
      content.textContent = '⏳ Unlocks in a moment...';
      content.classList.add('hint-locked-msg');
    }

    card.appendChild(content);

    // Click handler für available hints
    if (hint.state === 'available') {
      card.style.cursor = 'pointer';
      card.addEventListener('click', () => this.revealHint(level));
    }

    return card;
  }

  /**
   * Icon basierend auf Hint-Type
   */
  getIconForType(type) {
    const icons = {
      'conceptual': '💡',
      'syntax': '📝',
      'example': '✨'
    };
    return icons[type] || '❓';
  }

  /**
   * Label basierend auf Hint-Type
   */
  getTypeLabel(type) {
    const labels = {
      'conceptual': 'Concept',
      'syntax': 'Syntax',
      'example': 'Example'
    };
    return labels[type] || 'Help';
  }

  /**
   * State Icon
   */
  getStateIcon(state) {
    const icons = {
      'locked': '🔒',
      'available': '🔓',
      'revealed': '✓'
    };
    return icons[state] || '';
  }

  /**
   * Startet alle Timer für progressive Auto-Reveal
   */
  startAllTimers() {
    Object.keys(this.hints).forEach(level => {
      const hint = this.hints[level];
      if (hint.revealAfter && hint.revealAfter > 0) {
        this.startTimer(level, hint.revealAfter);
      }
    });
  }

  /**
   * Startet einzelnen Timer
   * @param {string} level - 'level1', 'level2', 'level3'
   * @param {number} delayMs - Delay in Millisekunden
   */
  startTimer(level, delayMs) {
    const timer = setTimeout(() => {
      this.makeAvailable(level);
    }, delayMs);

    this.timers.push({ level, timer });

    console.log(`[HintSystem] Timer started for ${level}: ${delayMs}ms`);
  }

  /**
   * Macht Hint verfügbar (clickable)
   * @param {string} level - 'level1', 'level2', 'level3'
   */
  makeAvailable(level) {
    if (!this.hints[level]) return;

    const hint = this.hints[level];
    if (hint.state !== 'locked') return;

    hint.state = 'available';

    console.log(`[HintSystem] Hint ${level} now available`);

    // Update DOM
    this.updateHintCard(level);

    // Show badge notification
    this.showBadge();

    // Optional: Play sound or animation
    this.playAvailableAnimation(level);
  }

  /**
   * Shows notification badge on hints button
   */
  showBadge() {
    if (this.hintsBadge) {
      this.hintsBadge.classList.remove('hidden');
    }
  }

  /**
   * Hides notification badge
   */
  hideBadge() {
    if (this.hintsBadge) {
      this.hintsBadge.classList.add('hidden');
    }
  }

  /**
   * Revealed Hint-Content
   * @param {string} level - 'level1', 'level2', 'level3'
   */
  revealHint(level) {
    if (!this.hints[level]) return;

    const hint = this.hints[level];
    if (hint.state === 'revealed') return;

    hint.state = 'revealed';

    console.log(`[HintSystem] Hint ${level} revealed`);

    // Update DOM
    this.updateHintCard(level);

    // Optional: Play reveal animation
    this.playRevealAnimation(level);
  }

  /**
   * Updated einzelne Hint-Card im DOM
   * @param {string} level - 'level1', 'level2', 'level3'
   */
  updateHintCard(level) {
    const card = this.hintContainerEl.querySelector(`[data-level="${level}"]`);
    if (!card) return;

    const hint = this.hints[level];

    // Update card class
    card.className = `hint-card hint-${hint.state}`;

    // Update state indicator
    const stateIndicator = card.querySelector('.hint-state-indicator');
    if (stateIndicator) {
      stateIndicator.textContent = this.getStateIcon(hint.state);
    }

    // Update content
    const content = card.querySelector('.hint-content');
    if (content) {
      content.className = 'hint-content';

      if (hint.state === 'revealed') {
        content.textContent = hint.text;
        content.classList.add('visible');
      } else if (hint.state === 'available') {
        content.textContent = '🔓 Click to reveal hint';
        content.classList.add('hint-prompt');
      }
    }

    // Update click handler
    if (hint.state === 'available') {
      card.style.cursor = 'pointer';
      card.onclick = () => this.revealHint(level);
    } else {
      card.style.cursor = 'default';
      card.onclick = null;
    }
  }

  /**
   * Animation wenn Hint verfügbar wird (pulsing glow)
   * @param {string} level - 'level1', 'level2', 'level3'
   */
  playAvailableAnimation(level) {
    const card = this.hintContainerEl.querySelector(`[data-level="${level}"]`);
    if (!card) return;

    // Add pulsing class
    card.classList.add('hint-pulse');

    // Remove after 3 seconds
    setTimeout(() => {
      card.classList.remove('hint-pulse');
    }, 3000);
  }

  /**
   * Animation beim Reveal (fade-in)
   * @param {string} level - 'level1', 'level2', 'level3'
   */
  playRevealAnimation(level) {
    const card = this.hintContainerEl.querySelector(`[data-level="${level}"]`);
    if (!card) return;

    const content = card.querySelector('.hint-content');
    if (!content) return;

    // Fade-in animation
    content.style.opacity = '0';
    setTimeout(() => {
      content.style.transition = 'opacity 0.5s ease-in';
      content.style.opacity = '1';
    }, 10);
  }

  /**
   * Reset - Cleanup bei Challenge-Completion
   */
  reset() {
    // Clear all timers
    this.timers.forEach(({ timer }) => clearTimeout(timer));
    this.timers = [];

    // Clear hints
    this.hints = {};

    // Clear DOM
    if (this.hintContainerEl) {
      this.hintContainerEl.innerHTML = '';
    }

    console.log('[HintSystem] Reset complete');
  }

  /**
   * Debug: Reveal all hints sofort
   */
  revealAll() {
    Object.keys(this.hints).forEach(level => {
      this.hints[level].state = 'available';
      this.revealHint(level);
    });
    console.log('[HintSystem] All hints revealed (debug)');
  }
}
