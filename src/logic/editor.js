import { basicSetup } from 'codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { setEditorFocused } from '../game/world.js';
import { HintSystem } from '../ui/HintSystem.js';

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

    this.view = new EditorView({
      state: this.createState(initialCode),
      parent: this.container
    });

    // Fokus-Events pausieren die Steuerung im Spiel
    this.container.addEventListener('focusin', () => setEditorFocused(true));
    this.container.addEventListener('focusout', () => setEditorFocused(false));

    // Editor now always visible (replaces scanner UI)
    this.showEditor();
  }

  createState(doc) {
    const extensions = [...this.baseExtensions];

    if (this.readOnly) {
      extensions.push(EditorState.readOnly.of(true));
      extensions.push(EditorView.editable.of(false));
    }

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

    this.setCode(code, { readOnly });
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
   * Update auto-injected variable declarations at the top of the editor
   * @param {Object} context - Context object from CodeContext.getExecutionContext()
   */
  updateVariableDeclarations(context) {
    const userCode = this.getUserCode();

    // Build variable declarations
    let declarations = '// === SCANNED VARIABLES (AUTO-GENERATED) ===\n';

    for (const [varName, value] of Object.entries(context)) {
      if (Array.isArray(value)) {
        // Array: var inventory = ["Stift", "Papier"]
        const formattedItems = value.map(item => {
          if (typeof item === 'string') {
            return `"${item}"`;
          } else if (item && typeof item === 'object' && item.name) {
            return `"${item.name}"`;
          }
          return JSON.stringify(item);
        }).join(', ');
        declarations += `var ${varName} = [${formattedItems}];\n`;
      } else if (typeof value === 'string') {
        // String: var pasta = "Pasta"
        declarations += `var ${varName} = "${value}";\n`;
      } else if (typeof value === 'number' || typeof value === 'boolean') {
        // Number/Boolean: var count = 5
        declarations += `var ${varName} = ${value};\n`;
      } else {
        // Fallback for objects/other types
        declarations += `var ${varName} = ${JSON.stringify(value)};\n`;
      }
    }

    declarations += '\n// === YOUR CODE ===\n';

    // Combine declarations + user code
    const newCode = declarations + userCode;

    // Update editor (preserve cursor position if possible)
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

    console.log('[Editor] Hint system initialized with', Object.keys(hintConfig).length, 'hints');
  }

  /**
   * Show hint panel (deprecated - hints now in modal)
   */
  showHintPanel() {
    // Hints are now shown via modal, no inline panel
    console.log('[Editor] Hints available - click 💡 button to view');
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
}

export function initEditor(containerId = 'code-editor', initialCode = '// write your code here') {
  return new CodeEditorManager(containerId, initialCode);
}
