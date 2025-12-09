import { basicSetup } from 'codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView } from '@codemirror/view';
import { EditorState } from '@codemirror/state';
import { setEditorFocused } from '../game/world.js';

class CodeEditorManager {
  constructor(containerId = 'code-editor', initialCode = '// write your code here') {
    this.container = document.getElementById(containerId);
    this.area = document.getElementById('code-editor-area');
    this.readOnly = false;
    this.currentChallenge = null;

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

    // Editor erst bei Bedarf anzeigen
    this.hideEditor();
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

  loadChallenge({ code = '', expectedOutput = null, hints = [], readOnly = false, onSuccess = null }) {
    this.currentChallenge = { expectedOutput, hints, onSuccess };
    this.setCode(code, { readOnly });
    this.resetOutput();
    this.showEditor();
    this.focus();
  }

  getValue() {
    return this.view?.state.doc.toString() || '';
  }

  getExpectedOutput() {
    return this.currentChallenge?.expectedOutput;
  }

  getHints() {
    return this.currentChallenge?.hints || [];
  }

  markSuccess() {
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

  hideEditor() {
    if (this.area) {
      this.area.classList.add('hidden');
    }
  }

  showEditor() {
    if (this.area) {
      this.area.classList.remove('hidden');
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
