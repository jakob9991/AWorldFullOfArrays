import { basicSetup } from 'codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView, Decoration, keymap } from '@codemirror/view';
import { EditorState, RangeSetBuilder, StateField } from '@codemirror/state';
import { acceptCompletion } from '@codemirror/autocomplete';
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
  constructor(containerId = 'code-editor', initialUserCode) {
    this.container = document.getElementById(containerId);
    this.bottomPanel = document.getElementById('bottom-panel');

    this.marker = '// === Dein CODE ===';

    this.readOnly = false;
    this.currentChallenge = null;
    this.hintSystem = null;
    this.maxUserLines = 1;
    this.baseUserLines = 1;
    this.shouldBlur = false; // NEW: Track if we should blur scanned variables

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
      reset: () => this.resetUserCode(),
      keydown: (e) => {
        if (!this.view) return;
        const userStart = this.getUserStart(this.view.state.doc);
        const cursorPos = this.view.state.selection.main.head;

        // Block Backspace at the start of user area (would delete into protected zone)
        if (e.key === 'Backspace' && cursorPos <= userStart) {
          e.preventDefault();
          return;
        }

        // Block Delete in protected zone
        if (e.key === 'Delete' && cursorPos < userStart) {
          e.preventDefault();
          return;
        }

        // Handle Enter key
        if (e.key === 'Enter') {
          if (cursorPos < userStart) {
            this.view.dispatch({ selection: { anchor: userStart } });
            e.preventDefault();
            return;
          }

          const maxAllowed = Math.max(this.baseUserLines || 1, this.maxUserLines || 1);
          const userText = this.view.state.doc.sliceString(userStart);
          const userLines = Math.max(1, userText.split('\n').length);
          if (userLines >= maxAllowed) {
            e.preventDefault();
          }
        }
      }
    };

    this.view = new EditorView({
      state: this.createState(this.composeDoc()),
      parent: this.container
    });

    this.initStaticLineNumbers();

    this.container.addEventListener('focusin', this._handlers.focusin);
    this.container.addEventListener('focusout', this._handlers.focusout);
    this.container.addEventListener('keydown', this._handlers.keydown);

    this.resetBtn = document.getElementById('reset-input');
    if (this.resetBtn) this.resetBtn.addEventListener('click', this._handlers.reset);

    this.showEditor();
  }

    initStaticLineNumbers() {
    if (!this.container || this.container.querySelector('.static-line-numbers')) return;

    const staticLines = document.createElement('div');
    staticLines.className = 'static-line-numbers';
    const lines = [];
    for (let i = 1; i <= 20; i++) {
      lines.push(`<div class="static-line">${i}</div>`);
    }
    staticLines.innerHTML = lines.join('');
    this.container.appendChild(staticLines);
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

    // Add Tab key for autocomplete acceptance
    extensions.push(keymap.of([
      { key: 'Tab', run: acceptCompletion }
    ]));

    if (this.readOnly) {
      extensions.push(EditorState.readOnly.of(true));
      extensions.push(EditorView.editable.of(false));
    }

    // Lock everything above marker (prevents edits in scanned variables + marker line)
    extensions.push(
      EditorState.transactionFilter.of(tr => {
        if (!tr.docChanged) return tr;

        // Get the expected header (everything up to and including the marker line)
        const expectedHeader = this.headerCode;

        // Check if the new document still starts with the expected header
        const newDocText = tr.newDoc.toString();
        if (!newDocText.startsWith(expectedHeader)) {
          // The header was modified - block this transaction
          return [];
        }

        // Check line limit for user code
        const userStart = expectedHeader.length;
        const maxAllowed = Math.max(this.baseUserLines || 1, this.maxUserLines || 1);
        const userText = newDocText.slice(userStart);
        const userLines = Math.max(1, userText.split('\n').length);
        if (userLines > maxAllowed) {
          return [];
        }

        return tr;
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

    const userLineHighlightField = StateField.define({
      create: state => this.buildUserLineDecorations(state),
      update: (decorations, tr) => {
        if (!tr.docChanged) return decorations;
        return this.buildUserLineDecorations(tr.state);
      },
      provide: field => EditorView.decorations.from(field)
    });

    extensions.push(userLineHighlightField);

    // Blur StateField - blurs header lines when shouldBlur is true
    const blurHeaderField = StateField.define({
      create: state => this.buildBlurDecorations(state),
      update: (decorations, tr) => {
        return this.buildBlurDecorations(tr.state);
      },
      provide: field => EditorView.decorations.from(field)
    });

    extensions.push(blurHeaderField);

    // Stable editor height (no jumping)
    extensions.push(
      EditorView.theme({
        '&': { height: '260px' },
        '.cm-scroller': { overflow: 'auto' },
        '.cm-gutters': { display: 'none' }
      })
    );

    return EditorState.create({ doc, extensions });
  }

  buildBlurDecorations(state) {
    const builder = new RangeSetBuilder();

    if (!this.shouldBlur) {
      return builder.finish();
    }

    // Find the marker line
    const text = state.doc.toString();
    const markerIndex = text.indexOf(this.marker);
    if (markerIndex === -1) return builder.finish();

    // Blur all lines from line 2 (skip first comment line) until marker
    const markerLine = state.doc.lineAt(markerIndex).number;

    for (let lineNum = 2; lineNum < markerLine; lineNum++) {
      if (lineNum > state.doc.lines) break;
      const line = state.doc.line(lineNum);

      // Only blur lines that contain arrays (lines with "[")
      const lineText = state.doc.sliceString(line.from, line.to);
      if (lineText.includes('[') && lineText.includes('const')) {
        builder.add(
          line.from,
          line.from,
          Decoration.line({ class: 'blurred-variable-line' })
        );
      }
    }

    return builder.finish();
  }

  buildUserLineDecorations(state) {
    const builder = new RangeSetBuilder();
    const userStart = this.getUserStart(state.doc);
    const userText = state.doc.sliceString(userStart);
    const totalUserLines = Math.max(1, userText.split('\n').length);
    const allowedLines = Math.max(1, this.maxUserLines || 1);
    const startLine = state.doc.lineAt(userStart).number;
    const highlightStart = startLine + Math.max(0, totalUserLines - allowedLines);

    for (let i = 0; i < allowedLines; i++) {
      const lineNumber = highlightStart + i;
      if (lineNumber > state.doc.lines) break;
      const line = state.doc.line(lineNumber);
      builder.add(line.from, line.from, Decoration.line({ class: 'user-line-allowed' }));
    }

    return builder.finish();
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
    this.baseUserLines = Math.max(1, this.userCode.split('\n').length);
    this.view.setState(this.createState(this.composeDoc()));
  }

  updateVariableDeclarations(context, shouldBlur = false) {
    const nextHeader = buildHeaderFromContext(context, this.marker);
    const blurChanged = this.shouldBlur !== shouldBlur;
    this.shouldBlur = shouldBlur;

    if (nextHeader === this.headerCode && !blurChanged) return;

    this.headerCode = nextHeader;
    this.view.setState(this.createState(this.composeDoc()));
  }

  resetUserCode() {
    this.userCode = '';
    this.baseUserLines = 1;
    this.view.setState(this.createState(this.composeDoc()));
  }

  loadChallenge({
    code = '',
    expectedOutput = null,
    hints = {},
    challengeType = 'fill-blank',
    readOnly = false,
    maxUserLines = 1,
    onSuccess = null
  }) {
    this.currentChallenge = { expectedOutput, hints, challengeType, onSuccess };
    this.readOnly = readOnly === true;
    this.maxUserLines = Math.max(1, maxUserLines || 1);

    // Challenge code should be USER area template
    this.userCode = code || '';
    this.baseUserLines = Math.max(1, this.userCode.split('\n').length);

    this.view.setState(this.createState(this.composeDoc()));
    this.resetOutput();

    if (hints && Object.keys(hints).length > 0) this.initHintSystem(hints);
    else this.hideHintPanel();

    this.showEditor();
    // Delay focus to allow panel animation to complete
    setTimeout(() => this.focus(), 350);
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
    this.maxUserLines = 1;
    this.userCode = '';
    this.baseUserLines = 1;
    this.view.setState(this.createState(this.composeDoc()));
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
    this.container?.removeEventListener('keydown', this._handlers.keydown);
    this.resetBtn?.removeEventListener('click', this._handlers.reset);

    this.view?.destroy();
    this.view = null;
  }
}

export function initEditor(containerId = 'code-editor', initialUserCode = '// Schreibe deinen Code hier') {
  return new CodeEditorManager(containerId, initialUserCode);
}
