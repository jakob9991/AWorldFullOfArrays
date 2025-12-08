import GameArray from '../entities/GameArray.js';

export function setupCodeRunner(editorManager, executeButtonId = 'execute-button') {
  const executeBtn = document.getElementById(executeButtonId);
  const outputBox = document.getElementById('code-output-log');
  if (!executeBtn || !editorManager) return;

  executeBtn.addEventListener('click', () => {
    const code = editorManager.getValue();

    if (!isCodeSafe(code)) {
      console.error('Code enthalt verbotene Sachen.');
      setOutput(outputBox, ['Verbotene Ausdruecke gefunden.'], 'error');
      return;
    }

    const wardrobe = new GameArray('wardrobe', handleArrayChange);
    const floor = new GameArray('floor', handleArrayChange, [
      'Hut',
      'Jacke',
      'Socke'
    ]);

    const outputLog = [];
    const consoleProxy = {
      log: (...args) => {
        const rendered = args.map(formatOutput).join(' ');
        outputLog.push(rendered);
        console.log('[Code Output]', ...args);
      }
    };

    setOutput(outputBox, ['Ausgabe wird berechnet...']);

    try {
      const fn = new Function(
        'console',
        'wardrobe',
        'floor',
        `"use strict";\n${code}`
      );
      fn(consoleProxy, wardrobe, floor);
    } catch (err) {
      console.error('Fehler im User-Code:', err);
      setOutput(outputBox, [`Fehler: ${err.message}`], 'error');
      return;
    }

    if (outputLog.length === 0) {
      setOutput(outputBox, ['Keine Ausgabe. Nutze console.log um Ergebnisse zu sehen.']);
    } else {
      setOutput(outputBox, outputLog);
    }

    const expected = editorManager.getExpectedOutput();
    if (expected) {
      const hasMatch = outputLog.some((line) => outputsMatch(line, expected));
      if (hasMatch) {
        setOutput(outputBox, outputLog, 'success');
        editorManager.markSuccess();
      }
    }
  });
}

function handleArrayChange(event) {
  console.log('Array-Event:', event);
}

function formatOutput(value) {
  if (Array.isArray(value)) {
    return JSON.stringify(value);
  }
  if (value && typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch (err) {
      return '[object]';
    }
  }
  return String(value);
}

function outputsMatch(actual, expected) {
  const normalize = (str) => String(str).replace(/\s+/g, '').trim();
  return normalize(actual) === normalize(expected);
}

function setOutput(box, lines, status = 'default') {
  if (!box) return;
  box.classList.remove('success', 'error');

  if (status === 'success') {
    box.classList.add('success');
  } else if (status === 'error') {
    box.classList.add('error');
  }

  const content = Array.isArray(lines) ? lines.join('\n') : String(lines || '');
  box.textContent = content || 'Keine Ausgabe.';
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
