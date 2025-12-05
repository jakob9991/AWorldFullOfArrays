// src/logic/codeRunner.js
import GameArray from '../entities/GameArray.js';

export function setupCodeRunner(editor, executeButtonId = 'execute-button') {
  const executeBtn = document.getElementById(executeButtonId);
  if (!executeBtn || !editor) return;

  executeBtn.addEventListener('click', () => {
    const code = editor.state.doc.toString();

    if (!isCodeSafe(code)) {
      console.error('Code enthält verbotene Sachen.');
      return;
    }

    const wardrobe = new GameArray('wardrobe', handleArrayChange);
    const floor = new GameArray('floor', handleArrayChange, [
      'Hut',
      'Jacke',
      'Socke'
    ]);

    try {
      const fn = new Function(
        'wardrobe',
        'floor',
        `"use strict";\n${code}`
      );
      fn(wardrobe, floor);
    } catch (err) {
      console.error('Fehler im User-Code:', err);
    }
  });
}

function handleArrayChange(event) {
  console.log('Array-Event:', event);
  // später: Variable-Panel & Animation
}

function isCodeSafe(code) {
  const forbidden = [
    /\bwindow\b/,
    /\bdocument\b/,
    /\beval\b/,
    /\bFunction\b/,
    /\bfetch\b/,
    /\bXMLHttpRequest\b/,
    /\blocalStorage\b/,
    /\bsessionStorage\b/
  ];

  return !forbidden.some((re) => re.test(code));
}
