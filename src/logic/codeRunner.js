import { state } from '../game/state/state.js';

export function setupCodeRunner(editorManager, executeButtonId = 'execute-button') {
  const executeBtn = document.getElementById(executeButtonId);
  const outputBox = document.getElementById('code-output-log');
  if (!executeBtn || !editorManager) return;

  executeBtn.addEventListener('click', () => {
    const code = editorManager.getValue();
    const challengeType = editorManager.getChallengeType();

    console.log(`[CodeRunner] Executing challenge type: ${challengeType}`);

    // Route to appropriate handler based on challenge type
    switch (challengeType) {
      case 'predict-output':
        validatePrediction(code, editorManager, outputBox);
        break;

      case 'fill-blank':
      case 'guided-code':
      case 'full-code':
      default:
        executeCode(code, editorManager, outputBox);
        break;
    }
  });
}

/**
 * Execute code and validate output (for fill-blank, guided-code, full-code)
 */
function executeCode(code, editorManager, outputBox) {
  if (!isCodeSafe(code)) {
    console.error('Code enthalt verbotene Sachen.');
    setOutput(outputBox, ['Verbotene Ausdruecke gefunden.'], 'error');
    return;
  }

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
    // ===== VARIABLE INJECTION: Get context from scanned objects =====
    let context = {};
    let paramNames = ['console'];
    let paramValues = [consoleProxy];

    if (state.codeContext) {
      context = state.codeContext.getExecutionContext();
      paramNames = [...Object.keys(context), 'console'];
      paramValues = [...Object.values(context), consoleProxy];

      console.log('[CodeRunner] Injecting variables:', Object.keys(context));
    }
    // ================================================================

    const fn = new Function(
      ...paramNames,
      `"use strict";\n${code}`
    );
    fn(...paramValues);
  } catch (err) {
    console.error('Fehler im User-Code:', err);
    setOutput(outputBox, [`Fehler: ${err.message}`], 'error');
    state.audioManager?.playSoundEffect('error');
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
    } else {
      setOutput(
        outputBox,
        [
          ...outputLog,
          '',
          `Nicht ganz richtig. Erwartet: ${expected}`
        ],
        'error'
      );
      state.audioManager?.playSoundEffect('error');
    }
  }
}

/**
 * Validate user's prediction without executing code (for predict-output)
 */
function validatePrediction(code, editorManager, outputBox) {
  const expected = editorManager.getExpectedOutput();

  if (!expected) {
    console.error('[CodeRunner] No expected output defined for predict-output challenge');
    setOutput(outputBox, ['Fehler: Keine Lösung definiert.'], 'error');
    return;
  }

  // Extract user's prediction from code comment
  // Expected format: // Prediction: <answer>
  const predictionMatch = code.match(/\/\/\s*Prediction:\s*(.+)/i);

  if (!predictionMatch) {
    setOutput(
      outputBox,
      ['Gib deine Vorhersage als Kommentar ein:\n// Prediction: <deine Antwort>'],
      'error'
    );
    return;
  }

  const userPrediction = predictionMatch[1].trim();

  console.log(`[CodeRunner] User prediction: "${userPrediction}", Expected: "${expected}"`);

  // Check if prediction matches expected output
  if (outputsMatch(userPrediction, expected)) {
    setOutput(
      outputBox,
      [
        `✓ Korrekt! Die Ausgabe ist: ${expected}`,
        '',
        'Gut erkannt! Lass uns weitermachen.'
      ],
      'success'
    );
    editorManager.markSuccess();
  } else {
    setOutput(
      outputBox,
      [
        `✗ Nicht ganz richtig.`,
        `Deine Vorhersage: ${userPrediction}`,
        ``,
        `Überlege nochmal... Was gibt der Code aus?`
      ],
      'error'
    );

  }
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
