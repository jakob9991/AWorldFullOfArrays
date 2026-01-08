import { state } from '../../../core/state/state.js';
import { captureStateBefore, detectChanges, validateChanges } from './CodeStateDiff.js';
import { moveItem } from '../../items/systems/moveItem.js';

let executeHandler = null;
let executeButton = null;

export function setupCodeRunner(editorManager, executeButtonId = 'execute-button') {
  // Clean up existing handler
  cleanupCodeRunner();

  const executeBtn = document.getElementById(executeButtonId);
  const outputBox = document.getElementById('code-output-log');
  if (!executeBtn || !editorManager) return;

  executeButton = executeBtn;
  executeHandler = () => {
    const code = editorManager.getValue();
    const challengeType = editorManager.getChallengeType();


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
  };

  executeBtn.addEventListener('click', executeHandler);
}

export function cleanupCodeRunner() {
  if (executeHandler && executeButton) {
    executeButton.removeEventListener('click', executeHandler);
    executeHandler = null;
    executeButton = null;
  }
}

/**
 * Execute code and validate output (for fill-blank, guided-code, full-code)
 */
function executeCode(code, editorManager, outputBox) {
  // IMPORTANT: Remove auto-generated variable declarations from code
  // These are only for display - the real variables come from function parameters!
  const userCodeMarker = '// === YOUR CODE ===';
  if (code.includes(userCodeMarker)) {
    // Extract only the user's code (everything after the marker)
    code = code.split(userCodeMarker)[1].trim();
  }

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

    }
    // ================================================================

    // ===== VISUAL FEEDBACK SYSTEM: Capture state before execution =====
    // IMPORTANT: Capture BEFORE we pass to function (arrays are passed by reference)
    const stateBefore = captureStateBefore(context);
    // ==================================================================

    // Execute user code
    const fn = new Function(
      ...paramNames,
      `"use strict";\n${code}`
    );
    fn(...paramValues);

    // ===== VISUAL FEEDBACK SYSTEM: Detect and apply changes =====
    // After execution, context arrays have been modified (they're passed by reference!)
    if (state.codeContext) {
      // Context arrays were modified during execution, compare before/after
      const diff = detectChanges(stateBefore, context);

      if (diff.errors.length > 0) {
        // Show validation errors
        diff.errors.forEach(error => {
          outputLog.push(`⚠️ Warning: ${error.message}`);
        });
      }

      if (diff.itemMoves.length > 0) {
        // Validate moves
        const { valid, invalid } = validateChanges(diff.itemMoves, state.codeContext);

        if (invalid.length > 0) {
          // Show validation errors
          invalid.forEach(({ move, errors }) => {
            errors.forEach(error => {
              outputLog.push(`❌ Error: ${error}`);
            });
          });
        }

      if (valid.length > 0) {
          const removeFromInventoryContext = (itemName) => {
            const inventoryArray = context.inventory;
            if (inventoryArray && Array.isArray(inventoryArray)) {
              const idx = inventoryArray.indexOf(itemName);
              if (idx !== -1) {
                inventoryArray.splice(idx, 1);
              }
            }
          };

          const addToInventoryContext = (itemName) => {
            const inventoryArray = context.inventory;
            if (inventoryArray && Array.isArray(inventoryArray) && !inventoryArray.includes(itemName)) {
              inventoryArray.push(itemName);
            }
          };

          // Apply the changes to actual game state
          valid.forEach(move => {
            const itemObject = state.codeContext.resolveItemToObject(move.item);
            if (!itemObject) return;

            const targetContainer = move.to && move.to !== 'inventory'
              ? state.codeContext.resolveFurnitureToObject(move.to)
              : null;
            const sourceContainer = move.from && move.from !== 'inventory' && move.from !== 'world'
              ? state.codeContext.resolveFurnitureToObject(move.from)
              : null;


            if (move.from === 'inventory') {
              const invIndex = state.inventory.indexOf(itemObject.objectId);
              if (invIndex !== -1) {
                state.inventory.splice(invIndex, 1);
              }
              removeFromInventoryContext(move.item);
            }

            const moved = moveItem({
              itemId: itemObject.objectId,
              from: move.from,
              to: move.to,
              fromContainer: sourceContainer || null,
              toContainer: targetContainer || null
            });

            if (moved && move.to === 'inventory') {
              addToInventoryContext(move.item);
            }
          });

          // Refresh the editor to show updated arrays
          if (editorManager) {
            const updatedContext = state.codeContext.getExecutionContext();
            editorManager.updateVariableDeclarations(updatedContext);
          }

          // Add feedback to output
          outputLog.push(''); // Empty line
          outputLog.push(`✨ ${valid.length} item(s) moved`);
        }
      }
    }
    // ===============================================================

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
