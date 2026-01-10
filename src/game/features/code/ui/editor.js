import { basicSetup } from 'codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { setEditorFocused } from '../../../core/world.js';
import { HintSystem } from '../../../../ui/HintSystem.js';

function buildHeaderFromContext(context, marker) {
  let header = '// === SCANNED VARIABLES (AUTO-GENERATED) ===\n';

  for (const [varName, value] of Object.entries(context || {})) {
    if (Array.isArray(value)) {
      const formattedItems = value
        .map(item => {
          if (typeof item === 'string') return `"${item}"`;
          if (item && typeof item === 'object' && item.name) return `"${item.name}"`;
          return JSON.stringify(item);
        })
        .join(', ');
      header += `const ${varName} = [${formattedItems}];\n`;
    } else if (typeof value === 'string') {
      header += `const ${varName} = "${value}";\n`;
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      header += `const ${varName} = ${value};\n`;
    } else {
      header += `const ${varName} = ${JSON.stringify(value)};\n`;
    }
  }

  header += `\n${marker}\n`;
  return header;
}

class CodeEditorManager {
  constructor(containerId = 'code-editor', initialUserCode = '// write Dein code here') {
    this.container = document.getElementById(containerId);
    this.bottomPanel = document.getElementById('bottom-panel');

    this.marker = '// === Dein CODE ===';

    this.readOnly = false;
    this.currentChallenge = null;
    this.hintSystem = null;

    this.headerCode = `// === SCANNED VARIABLES (AUTO-GENERATED) ===\n\n${this.marker}\n`;
    this.userCode = initialUserCode || '';

    if (!this.container) {
      console.error('Editor Container nicht gefunden!');
      return;
    }

    this.baseExtensions = [basicSetup, javascript(), oneDark];

    this._handlers = {
      focusin: () => setEditorFocused(true),
      focusout: () => setEditorFocused(false),
      reset: () => this.resetUserCode()
    };

    this.view = new EditorView({
      state: this.createState(this.composeDoc()),
      parent: this.container
    });

    this.container.addEventListener('focusin', this._handlers.focusin);
    this.container.addEventListener('focusout', this._handlers.focusout);

    this.resetBtn = document.getElementById('reset-input');
    if (this.resetBtn) this.resetBtn.addEventListener('click', this._handlers.reset);

    this.showEditor();
  }

  composeDoc() {
    return `${this.headerCode}${this.userCode || ''}`;
  }

  getUserStart(doc) {
    const text = doc.toString();
    const i = text.indexOf(this.marker);
    if (i === -1) return 0;
    const after = i + this.marker.length;
    const nl = text.indexOf('\n', after);
    return nl === -1 ? text.length : nl + 1;
  }

  createState(doc) {
    const extensions = [...this.baseExtensions];

    if (this.readOnly) {
      extensions.push(EditorState.readOnly.of(true));
      extensions.push(EditorView.editable.of(false));
    }

    // Lock everything above marker (prevents edits in scanned variables + marker line)
    extensions.push(
      EditorState.transactionFilter.of(tr => {
        if (!tr.docChanged) return tr;
        const userStart = this.getUserStart(tr.startState.doc);
        let blocked = false;

        tr.changes.iterChanges((fromA, toA) => {
          if (fromA < userStart || toA < userStart) blocked = true;
        });

        return blocked ? [] : tr;
      })
    );

    // Keep userCode in sync when typing
    extensions.push(
      EditorView.updateListener.of(update => {
        if (!update.docChanged) return;
        const userStart = this.getUserStart(update.state.doc);
        this.userCode = update.state.doc.toString().slice(userStart);
      })
    );

    // Stable editor height (no jumping)
    extensions.push(
      EditorView.theme({
        '&': { height: '260px' },
        '.cm-scroller': { overflow: 'auto' }
      })
    );

    return EditorState.create({ doc, extensions });
  }

  setCode(fullDoc, options = {}) {
    this.readOnly = options.readOnly === true;

    // If someone passes full doc, we still accept it, but we keep our model consistent:
    // Extract userCode from it based on marker; header becomes everything up to userStart.
    const userStart = this.getUserStart(fullDoc);
    this.headerCode = fullDoc.slice(0, userStart);
    this.userCode = fullDoc.slice(userStart);

    this.view.setState(this.createState(this.composeDoc()));
  }

  getValue() {
    return this.view?.state.doc.toString() || '';
  }

  getUserCode() {
    return this.userCode || '';
  }

  setUserCode(userCode) {
    this.userCode = userCode || '';
    this.view.setState(this.createState(this.composeDoc()));
  }

  updateVariableDeclarations(context) {
    this.headerCode = buildHeaderFromContext(context, this.marker);
    this.view.setState(this.createState(this.composeDoc()));
  }

  resetUserCode() {
    this.userCode = '';
    this.view.setState(this.createState(this.composeDoc()));
  }

  loadChallenge({
    code = '',
    expectedOutput = null,
    hints = {},
    challengeType = 'fill-blank',
    readOnly = false,
    onSuccess = null
  }) {
    this.currentChallenge = { expectedOutput, hints, challengeType, onSuccess };
    this.readOnly = readOnly === true;

    // Challenge code should be USER area template
    this.userCode = code || '';

    this.view.setState(this.createState(this.composeDoc()));
    this.resetOutput();

    if (hints && Object.keys(hints).length > 0) this.initHintSystem(hints);
    else this.hideHintPanel();

    this.showEditor();
    this.focus();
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
    if (this.hintSystem) {
      this.hintSystem.reset();
      this.hideHintPanel();
    }

    if (this.currentChallenge?.onSuccess) this.currentChallenge.onSuccess();
    this.currentChallenge = null;
  }

  focus() {
    this.view?.focus();
  }

  initHintSystem(hints) {
    let hintConfig = hints;

    if (Array.isArray(hints)) {
      hintConfig = {
        level1: { text: hints[0] || 'No hint available', revealAfter: 10000, type: 'conceptual' },
        level2: { text: hints[1] || 'No hint available', revealAfter: 20000, type: 'syntax' },
        level3: { text: hints[2] || 'No hint available', revealAfter: 30000, type: 'example' }
      };
    }

    if (!this.hintSystem) this.hintSystem = new HintSystem('#hint-overlay');
    this.hintSystem.loadHints(hintConfig);
  }

  hideHintPanel() {
    this.hintSystem?.hideBadge?.();
  }

  hideEditor() {
    this.bottomPanel?.classList.add('closed');
  }

  showEditor() {
    this.bottomPanel?.classList.remove('closed');
  }

  resetOutput() {
    const box = document.getElementById('code-output-log');
    if (!box) return;
    box.classList.remove('success', 'error');
    box.textContent = 'Noch nichts ausgefuehrt.';
  }

  dispose() {
    this.container?.removeEventListener('focusin', this._handlers.focusin);
    this.container?.removeEventListener('focusout', this._handlers.focusout);
    this.resetBtn?.removeEventListener('click', this._handlers.reset);

    this.view?.destroy();
    this.view = null;
  }
}

export function initEditor(containerId = 'code-editor', initialUserCode = '// write Dein code here') {
  return new CodeEditorManager(containerId, initialUserCode);
}
