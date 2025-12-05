// src/ui/editor.js
import { basicSetup } from 'codemirror'; // Nutze lieber das Hauptpaket wenn möglich!
// Falls du beim alten System bleibst, lass den Import so:
// import { basicSetup } from '@codemirror/basic-setup'; 

import { javascript } from '@codemirror/lang-javascript';
import { oneDark } from '@codemirror/theme-one-dark';
import { EditorView } from '@codemirror/view'; // keymap und defaultKeymap nicht nötig, sind in basicSetup
import { EditorState } from '@codemirror/state';
import { setEditorFocused } from '../game/world.js';

export function initEditor(containerId = 'code-editor', initialCode = '// write your code here') {
  const editorContainer = document.getElementById(containerId);
  if (!editorContainer) {
    console.error('Editor Container nicht gefunden!');
    return null;
  }

  // Extensions Array sauber definieren
  const extensions = [
    basicSetup,       // Enthält bereits: keymap, lineNumbers, history, etc.
    javascript(),
    oneDark
  ];

  const startState = EditorState.create({
    doc: initialCode,
    extensions: extensions
  });

  const editor = new EditorView({
    state: startState,
    parent: editorContainer
  });

  // Event Listener für Fokus
  editorContainer.addEventListener('focusin', () => {
    setEditorFocused(true);
  });

  editorContainer.addEventListener('focusout', () => {
    setEditorFocused(false);
  });

  return editor;
}