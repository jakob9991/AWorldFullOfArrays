import { basicSetup } from 'codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { setEditorFocused } from '../../../core/world.js';
import { HintSystem } from '../../../../ui/HintSystem.js';

class CodeEditorManager {
  constructor(containerId = 'code-editor', initialCode = '// write your code here') {
    this.container = document.getElementById(containerId);
    this.bottomPanel = document.getElementById('bottom-panel');
    this.readOnly = false;
    this.currentChallenge = null;
    this.hintSystem = null;

    if (!this.container) {
      console.error('Editor Container nicht gefunden!');
      return;
    }

    this.baseExtensions = [
      basicSetup,
      javascript(),
      oneDark
    ];

    this.userCodeMarker = '// === YOUR CODE ===';

    // Store bound handlers for cleanup
    this._handlers = {
      focusin: () => setEditorFocused(true),
      focusout: () => setEditorFocused(false),
      reset: () => this.resetUserCode()
    };

    this.view = new EditorView({
      state: this.createState(initialCode),
      parent: this.container
    });

    // Fokus-Events pausieren die Steuerung im Spiel
    this.container.addEventListener('focusin', this._handlers.focusin);
    this.container.addEventListener('focusout', this._handlers.focusout);

    this.resetBtn = document.getElementById('reset-input');
    if (this.resetBtn) {
      this.resetBtn.addEventListener('click', this._handlers.reset);
    }

    // Editor now always visible (replaces scanner UI)
    this.showEditor();
  }

  getUserCodeStart(doc) {
    const text = doc.toString();
    const markerIndex = text.indexOf(this.userCodeMarker);
    if (markerIndex === -1) return 0;
    const afterMarker = markerIndex + this.userCodeMarker.length;
    const nextLine = text.indexOf('\n', afterMarker);
    if (nextLine === -1) return text.length;
    return nextLine + 1;
  }

  createState(doc) {
    const extensions = [...this.baseExtensions];

    if (this.readOnly) {
      extensions.push(EditorState.readOnly.of(true));
      extensions.push(EditorView.editable.of(false));
    }

    extensions.push(EditorState.transactionFilter.of(tr => {
      if (!tr.docChanged) return tr;
      const userStart = this.getUserCodeStart(tr.startState.doc);
      let blocked = false;
      tr.changes.iterChanges((fromA, toA) => {
        if (fromA < userStart || toA < userStart) {
          blocked = true;
        }
      });
      return blocked ? [] : tr;
    }));

    // Dynamische Höhe basierend auf Zeilen
    const lineCount = doc.split('\n').length;
    const visibleLines = lineCount + 5; // +5 zusätzliche Zeilen
    const lineHeight = 21; // CodeMirror Standard (ca. 21px pro Zeile)
    const dynamicHeight = visibleLines * lineHeight;

    extensions.push(EditorView.theme({
      "&": { height: `${dynamicHeight}px` },
      ".cm-scroller": { overflow: "auto" }
    }));

    return EditorState.create({
      doc,
      extensions
    });
  }

  setCode(code, options = {}) {
    this.readOnly = options.readOnly === true;
    this.view.setState(this.createState(code || ''));
  }

  loadChallenge({
    code = '',
    expectedOutput = null,
    hints = {},
    challengeType = 'fill-blank',
    readOnly = false,
    onSuccess = null
  }) {
    this.currentChallenge = {
      expectedOutput,
      hints,
      challengeType,
      onSuccess
    };

    // IMPORTANT: Preserve scanned variable declarations!
    // Extract current scanned variables from editor (if any)
    const fullCode = this.getValue();
    const lines = fullCode.split('\n');
    const scanMarkerIndex = lines.findIndex(line => line.trim() === '// === SCANNED VARIABLES (AUTO-GENERATED) ===');
    const codeMarkerIndex = lines.findIndex(line => line.trim() === '// === YOUR CODE ===');

    let declarations = '';
    if (scanMarkerIndex !== -1 && codeMarkerIndex !== -1) {
      // Extract the scanned variables section
      declarations = lines.slice(scanMarkerIndex, codeMarkerIndex + 1).join('\n') + '\n';
    }

    // Combine: scanned variables + challenge template code
    const finalCode = declarations ? declarations + code : code;

    this.setCode(finalCode, { readOnly });
    this.resetOutput();

    // Initialize hint system if hints are provided
    if (hints && Object.keys(hints).length > 0) {
      this.initHintSystem(hints);
    } else {
      // Hide hint panel if no hints
      this.hideHintPanel();
    }

    this.showEditor();
    this.focus();
  }

  getValue() {
    return this.view?.state.doc.toString() || '';
  }

  /**
   * Get user code WITHOUT the auto-injected variable declarations
   * @returns {string} User's code without variable declarations
   */
  getUserCode() {
    const fullCode = this.getValue();

    // Remove auto-injected variable declarations (marked with comment)
    const lines = fullCode.split('\n');
    const userCodeStart = lines.findIndex(line => line.trim() === '// === YOUR CODE ===');

    if (userCodeStart !== -1) {
      return lines.slice(userCodeStart + 1).join('\n');
    }

    return fullCode;
  }

  /**
   * Set user code (preserving auto-injected variable declarations)
   * @param {string} userCode - User's code to set
   */
  setUserCode(userCode) {
    const fullCode = this.getValue();

    // Extract existing variable declarations
    const lines = fullCode.split('\n');
    const scanMarkerIndex = lines.findIndex(line => line.trim() === '// === SCANNED VARIABLES (AUTO-GENERATED) ===');
    const codeMarkerIndex = lines.findIndex(line => line.trim() === '// === YOUR CODE ===');

    let declarations = '';
    if (scanMarkerIndex !== -1 && codeMarkerIndex !== -1) {
      // Preserve the scanned variables section
      declarations = lines.slice(scanMarkerIndex, codeMarkerIndex + 1).join('\n') + '\n';
    } else {
      // No declarations section - create one
      declarations = '// === SCANNED VARIABLES (AUTO-GENERATED) ===\n\n// === YOUR CODE ===\n';
    }

    // Combine declarations + new user code
    const newCode = declarations + userCode;
    this.setCode(newCode, { readOnly: this.readOnly });
  }

  /**
   * Update auto-injected variable declarations at the top of the editor
   * @param {Object} context - Context object from CodeContext.getExecutionContext()
   */
  updateVariableDeclarations(context) {
    const userCode = this.getUserCode();

    // Build variable declarations
    let declarations = '// === SCANNED VARIABLES (AUTO-GENERATED) ===\n';

    for (const [varName, value] of Object.entries(context)) {
      if (Array.isArray(value)) {
        // Array: const inventory = ["Stift", "Papier"]
        const formattedItems = value.map(item => {
          if (typeof item === 'string') {
            return `"${item}"`;
          } else if (item && typeof item === 'object' && item.name) {
            return `"${item.name}"`;
          }
          return JSON.stringify(item);
        }).join(', ');
        declarations += `const ${varName} = [${formattedItems}];\n`;
      } else if (typeof value === 'string') {
        // String: const pasta = "Pasta"
        declarations += `const ${varName} = "${value}";\n`;
      } else if (typeof value === 'number' || typeof value === 'boolean') {
        // Number/Boolean: const count = 5
        declarations += `const ${varName} = ${value};\n`;
      } else {
        // Fallback for objects/other types
        declarations += `const ${varName} = ${JSON.stringify(value)};\n`;
      }
    }

    declarations += '\n// === YOUR CODE ===\n';

    // Combine declarations + user code
    const newCode = declarations + userCode;

    // Update editor (preserve cursor position if possible)
    this.setCode(newCode, { readOnly: this.readOnly });
  }

  resetUserCode() {
    const fullCode = this.getValue();
    const markerIndex = fullCode.indexOf(this.userCodeMarker);
    if (markerIndex === -1) {
      this.setCode('', { readOnly: this.readOnly });
      return;
    }
    const header = fullCode.slice(0, markerIndex + this.userCodeMarker.length);
    const newCode = `${header}\n`;
    this.setCode(newCode, { readOnly: this.readOnly });
  }

  getExpectedOutput() {
    return this.currentChallenge?.expectedOutput;
  }

  getHints() {
    return this.currentChallenge?.hints || [];
  }

  getChallengeType() {
    return this.currentChallenge?.challengeType || 'fill-blank';
  }

  markSuccess() {
    // Cleanup hint system
    if (this.hintSystem) {
      this.hintSystem.reset();
      this.hideHintPanel();
    }

    if (this.currentChallenge?.onSuccess) {
      this.currentChallenge.onSuccess();
    }
    this.currentChallenge = null;
  }

  focus() {
    if (this.view) {
      this.view.focus();
    }
  }

  /**
   * Initialize and display hint system
   * @param {Object} hints - Hint configuration object
   */
  initHintSystem(hints) {
    // Convert old array format to new object format for backward compatibility
    let hintConfig = hints;
    if (Array.isArray(hints)) {
      console.warn('[Editor] Converting old hint array format to new object format');
      hintConfig = {
        level1: {
          text: hints[0] || 'No hint available',
          revealAfter: 10000,
          type: 'conceptual'
        },
        level2: {
          text: hints[1] || 'No hint available',
          revealAfter: 20000,
          type: 'syntax'
        },
        level3: {
          text: hints[2] || 'No hint available',
          revealAfter: 30000,
          type: 'example'
        }
      };
    }

    // Initialize hint system if not already created
    if (!this.hintSystem) {
      this.hintSystem = new HintSystem('#hint-overlay');
    }

    // Load hints (modal will be opened by user clicking hints button)
    this.hintSystem.loadHints(hintConfig);

  }

  /**
   * Show hint panel (deprecated - hints now in modal)
   */
  showHintPanel() {
    // Hints are now shown via modal, no inline panel
  }

  /**
   * Hide hint panel
   */
  hideHintPanel() {
    if (this.hintSystem) {
      this.hintSystem.hideBadge();
    }
  }

  hideEditor() {
    // Editor is now in bottom panel, hide the whole panel
    if (this.bottomPanel) {
      this.bottomPanel.classList.add('closed');
    }
  }

  showEditor() {
    // Show bottom panel when editor is needed
    if (this.bottomPanel) {
      this.bottomPanel.classList.remove('closed');
    }
  }

  resetOutput() {
    const box = document.getElementById('code-output-log');
    if (!box) return;
    box.classList.remove('success', 'error');
    box.textContent = 'Noch nichts ausgefuehrt.';
  }

  /**
   * Cleanup all event listeners
   */
  dispose() {
    if (this.container) {
      this.container.removeEventListener('focusin', this._handlers.focusin);
      this.container.removeEventListener('focusout', this._handlers.focusout);
    }

    if (this.resetBtn) {
      this.resetBtn.removeEventListener('click', this._handlers.reset);
    }

    if (this.view) {
      this.view.destroy();
      this.view = null;
    }

    console.log('[CodeEditorManager] Disposed');
  }
}

export function initEditor(containerId = 'code-editor', initialCode = '// write your code here') {
  return new CodeEditorManager(containerId, initialCode);
}
