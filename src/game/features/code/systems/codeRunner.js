// codeRunner.js
import { state } from '../../../core/state/state.js';
import { captureStateBefore, detectChanges, validateChanges } from './CodeStateDiff.js';
import { moveItem } from '../../items/systems/moveItem.js';
import { applyVisualChanges } from '../../items/render/VisualItemMover.js';

let executeHandler = null;
let executeButton = null;
let keyboardHandler = null;

export function setupCodeRunner(editorManager, executeButtonId = 'execute-button') {
  cleanupCodeRunner();

  const executeBtn = document.getElementById(executeButtonId);
  const outputBox = document.getElementById('code-output-log');
  if (!executeBtn || !editorManager) return;

  executeButton = executeBtn;

  executeHandler = () => {
    if (state.dialogueManager?.isShowing) {
      setOutput(outputBox, ['Bitte beende zuerst den Dialog, bevor du Code ausfuehrst.'], 'error');
      state.audioManager?.playSoundEffect('error');
      return;
    }
    // IMPORTANT: Only execute user code (no header / scanned variables)
    const code = editorManager.getUserCode();
    const challengeType = editorManager.getChallengeType();

    switch (challengeType) {
      case 'predict-output':
        validatePrediction(code, editorManager, outputBox);
        break;
      default:
        executeCode(code, editorManager, outputBox);
        break;
    }
  };

  executeBtn.addEventListener('click', executeHandler);

  // Strg+Enter Shortcut fuer Code-Ausfuehrung
  keyboardHandler = (e) => {
    if (e.ctrlKey && e.key === 'Enter') {
      e.preventDefault();
      executeHandler();
    }
  };
  document.addEventListener('keydown', keyboardHandler);
}

export function cleanupCodeRunner() {
  if (executeHandler && executeButton) {
    executeButton.removeEventListener('click', executeHandler);
  }
  if (keyboardHandler) {
    document.removeEventListener('keydown', keyboardHandler);
  }
  executeHandler = null;
  executeButton = null;
  keyboardHandler = null;
}

/**
 * Execute code and validate output (fill-blank, guided-code, full-code)
 */
function executeCode(code, editorManager, outputBox) {
  if (!isCodeSafe(code)) {
    setOutput(outputBox, ['Verbotene Ausdruecke gefunden.'], 'error');
    return;
  }

  const outputLog = [];
  const consoleProxy = {
    log: (...args) => outputLog.push(args.map(formatOutput).join(' '))
  };

  setOutput(outputBox, ['Ausgabe wird berechnet...']);

  try {
    const { context, paramNames, paramValues } = buildExecutionContext(consoleProxy);

    // Capture BEFORE execution (arrays by reference)
    const stateBefore = captureStateBefore(context);

    runUserCode(code, paramNames, paramValues);

    const resultLog = handleVisualDiffAndMoves(stateBefore, context, outputLog, editorManager);
    finishOutput(editorManager, outputBox, resultLog);

  } catch (err) {
    console.error('Fehler im User-Code:', err);
    setOutput(outputBox, [`Fehler: ${err.message}`], 'error');
    state.audioManager?.playSoundEffect('error');
  }
}

function buildExecutionContext(consoleProxy) {
  let context = {};
  let paramNames = ['console'];
  let paramValues = [consoleProxy];

  if (state.codeContext) {
    context = state.codeContext.getExecutionContext();
    paramNames = [...Object.keys(context), 'console'];
    paramValues = [...Object.values(context), consoleProxy];
  }

  return { context, paramNames, paramValues };
}

function runUserCode(code, paramNames, paramValues) {
  const fn = new Function(...paramNames, `"use strict";\n${code}`);
  fn(...paramValues);
}

function handleVisualDiffAndMoves(stateBefore, context, outputLog, editorManager) {
  if (!state.codeContext) return outputLog;

  const diff = detectChanges(stateBefore, context, state);

  if (diff.errors.length > 0) {
    diff.errors.forEach(error => outputLog.push(`⚠️ Warning: ${error.message}`));
  }

  if (diff.itemMoves.length === 0) return outputLog;

  const { valid, invalid } = validateChanges(diff.itemMoves, state.codeContext);

  if (invalid.length > 0) {
    invalid.forEach(({ errors }) => {
      errors.forEach(error => outputLog.push(`❌ Error: ${error}`));
    });
  }

  if (valid.length > 0) {
    applyMovesToGameState(valid, context, outputLog);
    refreshEditorDeclarations(editorManager);
  }

  return outputLog;
}

function applyMovesToGameState(validMoves, context, outputLog) {
  const removeFromInventoryContext = (itemName) => {
    const arr = context.inventory;
    if (!Array.isArray(arr)) return;
    const idx = arr.indexOf(itemName);
    if (idx !== -1) arr.splice(idx, 1);
  };

  const addToInventoryContext = (itemName) => {
    const arr = context.inventory;
    if (!Array.isArray(arr)) return;
    if (!arr.includes(itemName)) arr.push(itemName);
  };

  validMoves.forEach(move => {
    const itemObject = state.codeContext.resolveItemToObject(move.item);
    if (!itemObject) return;

    const isSingleItemArray = move.from === move.item || move.to === move.item;

    const targetContainer = move.to && move.to !== 'inventory' && !isSingleItemArray
      ? state.codeContext.resolveFurnitureToObject(move.to)
      : null;

    const sourceContainer = move.from && move.from !== 'inventory' && move.from !== 'world' && !isSingleItemArray
      ? state.codeContext.resolveFurnitureToObject(move.from)
      : null;

    if (move.from === 'inventory') {
      const invIndex = state.inventory.indexOf(itemObject.objectId);
      if (invIndex !== -1) state.inventory.splice(invIndex, 1);
      removeFromInventoryContext(move.item);

      if (state.adam) {
        itemObject.x = state.adam.x + state.adam.width / 2;
        itemObject.y = state.adam.y + state.adam.height / 2;
        itemObject.visible = true;
        move.startX = itemObject.x;
        move.startY = itemObject.y;
      }
    }

    const actualFrom = isSingleItemArray && move.from === move.item ? 'world' : move.from;
    const actualTo = isSingleItemArray && move.to === null ? 'inventory' : move.to;

    const moved = moveItem({
      itemId: itemObject.objectId,
      from: actualFrom,
      to: actualTo,
      fromContainer: sourceContainer || null,
      toContainer: targetContainer || null
    });

    if (moved && (actualTo === 'inventory' || move.to === 'inventory')) {
      if (!state.inventory.includes(itemObject.objectId)) {
        state.inventory.push(itemObject.objectId);
      }
      addToInventoryContext(move.item);
    }

    if (moved && state.questManager) {
      const questSource = move.originalFrom || move.from;
      const affectedContainer = move.to !== 'inventory' ? move.to : questSource;
      if (affectedContainer && affectedContainer !== 'inventory' && affectedContainer !== 'world') {
        state.questManager.onArrayChange(affectedContainer, move.item, move.operation);
      }
    }
  });

  // Check collect_item quests: validate if target item is now in inventory
  if (state.questManager) {
    validMoves.forEach(move => {
      const itemObject = state.codeContext.resolveItemToObject(move.item);
      if (itemObject && state.inventory.includes(itemObject.objectId)) {
        state.questManager.onCollectObject(itemObject.objectId);
      }
    });
  }

  // Check array_manipulation quests: validate if target item is now in target container
  if (state.questManager) {
    const currentPhase = state.questManager.getCurrentPhase();
    if (currentPhase && currentPhase.type === 'array_manipulation' && currentPhase.objectId) {
      // OPTIMIZED: Fast O(1) lookup by furniture ID instead of O(n²) nested find
      const targetFurniture = state.objectIndex?.getByObjectId(currentPhase.objectId);

      if (targetFurniture) {
        // Get items property from furniture
        const itemsProperty = targetFurniture.properties?.find(p => p.name === 'items');
        if (itemsProperty) {
          let itemsArray = [];
          try {
            itemsArray = JSON.parse(itemsProperty.value || '[]');
          } catch (e) {
            console.error('[codeRunner] Failed to parse items array:', e);
          }

          const targetItemId = currentPhase.targetItem; // e.g., "box"
          const targetItemObject = state.codeContext.resolveItemToObject(targetItemId);
          const operation = currentPhase.operation; // 'push', 'pop', 'shift', 'unshift'

          // Try to validate using item object ID, or fallback to checking validMoves
          let validationPassed = false;

          if (targetItemObject) {
            // Primary validation: check if item object ID is in container
            const isInContainer = itemsArray.includes(targetItemObject.objectId);

            if (operation === 'push' || operation === 'unshift') {
              validationPassed = isInContainer;
            } else if (operation === 'pop' || operation === 'shift') {
              validationPassed = !isInContainer;
            }
          } else {
            // Fallback: Check if validMoves contains a move matching the expected operation
            // This handles cases where item is not in itemNameToObjectMap (e.g., box = ["box"])
            const matchingMove = validMoves.find(move => {
              const itemNameMatches = move.item?.toLowerCase() === targetItemId?.toLowerCase();
              const operationMatches = move.operation === operation;
              const containerMatches = move.from === currentPhase.targetContainer ||
                                       move.from === targetItemId; // Self-referential arrays like box = ["box"]
              return itemNameMatches && operationMatches && containerMatches;
            });

            if (matchingMove) {
              validationPassed = true;
            }
          }

          if (validationPassed) {
            state.questManager.onArrayManipulationValidated(currentPhase.objectId, targetItemId, operation);
          }
        }
      }
    }
  }

  // Visual animations + inventory UI after
  applyVisualChanges(validMoves, state.codeContext)
    .then(() => state.inventoryUI?.updateItems(state.inventory, state.itemCatalog))
    .catch(() => state.inventoryUI?.updateItems(state.inventory, state.itemCatalog));

  outputLog.push('');
  outputLog.push(`✨ ${validMoves.length} item(s) moved`);
}

function refreshEditorDeclarations(editorManager) {
  const updatedContext = state.codeContext.getExecutionContext();
  editorManager.updateVariableDeclarations(updatedContext);
}

function finishOutput(editorManager, outputBox, outputLog) {
  editorManager.showEditor?.();

  if (outputLog.length === 0) {
    setOutput(outputBox, ['Keine Ausgabe. Nutze console.log um Ergebnisse zu sehen.']);
  } else {
    setOutput(outputBox, outputLog);
  }

  const expected = editorManager.getExpectedOutput();
  if (!expected) return;

  // Check if expected output appears ANYWHERE in the combined output
  const combinedOutput = outputLog.join('\n');
  const hasMatch = outputContainsExpected(combinedOutput, expected);

  if (hasMatch) {
    setOutput(outputBox, outputLog, 'success');
    editorManager.markSuccess();
    editorManager.showEditor?.();
    return;
  }

  if (!isPlayerAtQuestTargetFurniture()) {
  // optional: einfach normale Ausgabe lassen
  setOutput(outputBox, outputLog.length ? outputLog : ['Keine Ausgabe.']);
  return;
}

setOutput(outputBox, [...outputLog, '', `Nicht ganz richtig. Erwartet: ${expected}`], 'error');
state.audioManager?.playSoundEffect('error');
}
/**
 * Validate prediction without executing code (predict-output)
 */
function validatePrediction(code, editorManager, outputBox) {
  const expected = editorManager.getExpectedOutput();
  if (!expected) {
    setOutput(outputBox, ['Fehler: Keine Lösung definiert.'], 'error');
    return;
  }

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

  if (outputsMatch(userPrediction, expected)) {
    setOutput(
      outputBox,
      [`✓ Korrekt! Die Ausgabe ist: ${expected}`, '', 'Gut erkannt! Lass uns weitermachen.'],
      'success'
    );
    editorManager.markSuccess();
    return;
  }

  const shouldShowError = isPlayerAtQuestTargetFurniture();
  setOutput(
    outputBox,
    [`✗ Nicht ganz richtig.`, `Deine Vorhersage: ${userPrediction}`, ``, `Überlege nochmal... Was gibt der Code aus?`],
    'error'
  );
  if (shouldShowError) state.audioManager?.playSoundEffect('error');
}

function formatOutput(value) {
  if (Array.isArray(value)) return JSON.stringify(value);
  if (value && typeof value === 'object') {
    try { return JSON.stringify(value); } catch { return '[object]'; }
  }
  return String(value);
}

function outputsMatch(actual, expected) {
  const normalize = (str) => String(str).replace(/\s+/g, '').trim();
  return normalize(actual) === normalize(expected);
}

function outputContainsExpected(actual, expected) {
  const normalize = (str) => String(str).replace(/\s+/g, '').trim();
  return normalize(actual).includes(normalize(expected));
}

function setOutput(box, lines, status = 'default') {
  if (!box) return;

  box.classList.remove('success', 'error');
  if (status === 'success') box.classList.add('success');
  if (status === 'error') box.classList.add('error');

  box.textContent = (Array.isArray(lines) ? lines.join('\n') : String(lines || '')) || 'Keine Ausgabe.';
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
function isPlayerAtQuestTargetFurniture() {
  const qm = state.questManager;
  if (!qm || !qm.currentQuest) return true;

  const quest = qm.currentQuest;
  const phase = quest.phases?.[qm.currentPhaseIndex];

  // Nur bei code_challenge Feedback einschränken
  if (!phase || phase.type !== 'code_challenge') return true;

  // 1) Best effort: target aus Phase (falls du später mal code_challenge an anderes Objekt binden willst)
  // 2) Fallback: Quest triggerObjectId (dein Fall)
  // 3) Fallback: vorherige Phase (oft wait_for_interaction)
  const prevPhase = quest.phases?.[qm.currentPhaseIndex - 1];

  const targetId =
    phase.objectId ||
    phase.furnitureId ||
    quest.triggerObjectId ||
    prevPhase?.objectId ||
    prevPhase?.furnitureId;

  // Wenn nix definiert ist -> dann nicht blocken
  if (!targetId) return true;

  // Wenn Spieler an keinem Möbel "aktiv" ist -> blocken
  const af = state.activeFurniture;
  if (!af || !af.furnitureId) return false;

  return af.furnitureId === targetId;
}
