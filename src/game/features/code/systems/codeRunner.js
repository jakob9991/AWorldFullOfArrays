// codeRunner.js
import { state } from '../../../core/state/state.js';
import { captureStateBefore, detectChanges, validateChanges } from './CodeStateDiff.js';
import { moveItem } from '../../items/systems/moveItem.js';
import { applyVisualChanges } from '../../items/render/VisualItemMover.js';
import { getItemsArray, setObjectVisible } from '../../items/systems/itemHelpers.js';

let executeHandler = null;
let executeButton = null;
let keyboardHandler = null;
const movementKeys = new Set(['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function setupCodeRunner(editorManager, executeButtonId = 'execute-button') {
  cleanupCodeRunner();

  const executeBtn = document.getElementById(executeButtonId);
  const outputBox = document.getElementById('code-output-log');
  if (!executeBtn || !editorManager) return;

  executeButton = executeBtn;

  executeHandler = () => {
    if (state.dialogueManager?.isShowing) {
      const currentPhase = state.questManager?.currentQuest?.phases?.[state.questManager?.currentPhaseIndex ?? -1];
      const shouldClose =
        state.questManager?.shouldAutoCloseDialogueOnExecute?.() ??
        (currentPhase?.type === 'code_challenge');
      if (shouldClose) {
        state.dialogueManager.cancel?.();
      } else {
        setOutput(outputBox, ['Bitte beende zuerst den Dialog, bevor du Code ausfuehrst.'], 'error');
        state.audioManager?.playSoundEffect('error');
        return;
      }
    }
    if (state.keys) {
      movementKeys.forEach(key => {
        state.keys[key] = false;
      });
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
 * Detect which array methods/commands were used and learn them
 */
function detectAndLearnCommands(code) {
  if (!state.cheatSheet) return;

  const commandPatterns = [
    { regex: /console\.log\s*\(/g, id: 'console_log' },
    { regex: /\.length\b/g, id: 'array_length' },
    { regex: /\[\s*0\s*\]/g, id: 'array_index' },
    { regex: /\[\s*\w+\.length\s*-\s*1\s*\]/g, id: 'array_index_last' },
    { regex: /\.pop\s*\(\s*\)/g, id: 'array_pop' },
    { regex: /\.push\s*\(/g, id: 'array_push' },
    { regex: /\.shift\s*\(\s*\)/g, id: 'array_shift' },
    { regex: /\.unshift\s*\(/g, id: 'array_unshift' },
    { regex: /\.indexOf\s*\(/g, id: 'array_indexOf' },
    { regex: /\.includes\s*\(/g, id: 'array_includes' },
    { regex: /\.splice\s*\(/g, id: 'array_splice' },
    { regex: /\.slice\s*\(/g, id: 'array_slice' },
    { regex: /\.join\s*\(/g, id: 'array_join' },
  ];

  const commands = state.cheatSheet.getAllCommands();

  for (const pattern of commandPatterns) {
    if (pattern.regex.test(code)) {
      const command = commands.find(cmd => cmd.id === pattern.id);
      if (command) {
        state.cheatSheet.learnCommand(command);
      }
    }
  }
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

/**
 * Wraps an array with a Proxy that validates arguments for shift() and pop()
 * These methods should not accept any arguments in JavaScript
 */
function createValidatedArray(arr) {
  return new Proxy(arr, {
    get(target, prop) {
      if (prop === 'shift') {
        return function(...args) {
          if (args.length > 0) {
            throw new Error('shift() nimmt keine Argumente! Nutze shift() ohne Parameter.');
          }
          return Array.prototype.shift.call(target);
        };
      }
      if (prop === 'pop') {
        return function(...args) {
          if (args.length > 0) {
            throw new Error('pop() nimmt keine Argumente! Nutze pop() ohne Parameter.');
          }
          return Array.prototype.pop.call(target);
        };
      }
      const value = target[prop];
      if (typeof value === 'function') {
        return value.bind(target);
      }
      return value;
    }
  });
}

function buildExecutionContext(consoleProxy) {
  let context = {};
  let paramNames = ['console'];
  let paramValues = [consoleProxy];

  if (state.codeContext) {
    context = state.codeContext.getExecutionContext();

    // Wrap all arrays with validation proxy
    for (const key of Object.keys(context)) {
      if (Array.isArray(context[key])) {
        context[key] = createValidatedArray(context[key]);
      }
    }

    paramNames = [...Object.keys(context), 'console'];
    paramValues = [...Object.values(context), consoleProxy];
  }

  return { context, paramNames, paramValues };
}

function runUserCode(code, paramNames, paramValues) {
  // REPL-Style: Letzten Ausdruck automatisch ausgeben wenn kein console.log vorhanden
  const hasConsoleLog = /console\.log\s*\(/i.test(code);

  if (!hasConsoleLog) {
    const extracted = extractLastExpression(code);
    if (extracted && extracted.lastExpression) {
      const body = extracted.body;
      const lastExpression = extracted.lastExpression;
      const fn = new Function(
        ...paramNames,
        `"use strict";\nlet __last;\n${body}\n__last = (${lastExpression});\nreturn __last;`
      );
      const result = fn(...paramValues);

      // Wenn Result definiert ist, ausgeben über console
      if (result !== undefined) {
        const consoleProxy = paramValues[paramValues.length - 1]; // Last param is console
        if (consoleProxy && consoleProxy.log) {
          consoleProxy.log(result);
        }
      }
      return;
    }

    // Fallback: normal ausführen (keine automatische Ausgabe möglich)
    const fn = new Function(...paramNames, `"use strict";\n${code}`);
    fn(...paramValues);
    return;
  }

  // Normaler Modus mit console.log
  const fn = new Function(...paramNames, `"use strict";\n${code}`);
  fn(...paramValues);
}

function extractLastExpression(code) {
  if (!code || !code.trim()) return null;

  const lines = code.split('\n');
  while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
    lines.pop();
  }
  if (lines.length === 0) return null;

  let lastLine = lines.pop().trim();
  while (lastLine.startsWith('//') && lines.length > 0) {
    lastLine = lines.pop().trim();
  }
  if (!lastLine) return null;

  const invalidStart = /^(const|let|var|function|class|if|for|while|switch|try|catch|return|throw|break|continue|do)\b/;
  if (invalidStart.test(lastLine)) return null;
  if (lastLine.endsWith('{') || lastLine.endsWith('}')) return null;

  if (lastLine.endsWith(';')) {
    lastLine = lastLine.slice(0, -1).trim();
  }
  if (!lastLine) return null;

  return {
    body: lines.join('\n'),
    lastExpression: lastLine
  };
}

/**
 * Checks for special item combinations and triggers visual swaps
 * @param {Array} validMoves - Array of validated item moves
 */
function checkSpecialCombinations(validMoves) {
  // Check for Pfanne + Ei on Herd → trigger PfanneMitEi visual swap
  const herd = state.objectIndex?.getByObjectId('kitchen_furnace_01');
  if (!herd) return;

  const items = getItemsArray(herd);

  if (items.includes('kitchen_pan_01') && items.includes('kitchen_egg_01')) {
    console.log('[codeRunner] Detected Pfanne + Ei combination on Herd!');

    // Remove both items from herd and inventory
    const pfanneIndex = items.indexOf('kitchen_pan_01');
    if (pfanneIndex !== -1) items.splice(pfanneIndex, 1);

    const eiIndex = items.indexOf('kitchen_egg_01');
    if (eiIndex !== -1) items.splice(eiIndex, 1);

    // Update herd items
    const itemsProp = herd.properties?.find(p => p.name === 'items');
    if (itemsProp) {
      itemsProp.value = JSON.stringify(items);
    }

    // Remove from inventory if present
    const pfanneInInv = state.inventory.indexOf('kitchen_pan_01');
    if (pfanneInInv !== -1) state.inventory.splice(pfanneInInv, 1);

    const eiInInv = state.inventory.indexOf('kitchen_egg_01');
    if (eiInInv !== -1) state.inventory.splice(eiInInv, 1);

    // Show PfanneMitEi
    setObjectVisible('kitchen01_panWithEgg_01', true, state);

    console.log('[codeRunner] ✓ Pfanne + Ei → PfanneMitEi visual swap complete!');
  }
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

      const normalize = (value) => String(value || '').toLowerCase();
      const targetItemName = normalize(currentPhase.targetItem);
      const targetItemObject = state.codeContext?.resolveItemToObject(currentPhase.targetItem);
      const catalog = state.itemCatalog || {};

      const targetItemObjectId = targetItemObject?.objectId ||
        Object.values(catalog).find(entry => normalize(entry?.name) === targetItemName)?.objectId ||
        null;

      const matchesTargetItem = (moveItemName) => {
        const moveName = normalize(moveItemName);
        if (moveName && moveName === targetItemName) return true;

        const moveObject = state.codeContext?.resolveItemToObject(moveItemName);
        if (moveObject) {
          if (targetItemObject && moveObject.objectId === targetItemObject.objectId) return true;
          if (targetItemObjectId && moveObject.objectId === targetItemObjectId) return true;
          if (normalize(moveObject.name) === targetItemName) return true;
        }

        const catalogEntry = Object.values(catalog).find(entry => normalize(entry?.name) === moveName);
        if (catalogEntry && targetItemObjectId && catalogEntry.objectId === targetItemObjectId) return true;

        return false;
      };

      // Validation strategy:
      // 1. If furniture exists → validate via items array (with name→id fallback)
      // 2. If furniture doesn't exist (removable items after pop) → validate via validMoves
      // 3. Fallback: if target item is now in inventory, accept pop/shift quests

      let validationPassed = false;
      const targetItemId = currentPhase.targetItem; // e.g., "milch"
      const operation = currentPhase.operation; // 'push', 'pop', 'shift', 'unshift'

      const isInInventory = targetItemObjectId
        ? Array.isArray(state.inventory) && state.inventory.includes(targetItemObjectId)
        : false;

      if (!validationPassed && isInInventory && (operation === 'pop' || operation === 'shift')) {
        validationPassed = true;
      }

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

          if (targetItemObjectId) {
            // Primary validation: check if item object ID is in container
            const isInContainer = itemsArray.includes(targetItemObjectId);

            if (operation === 'push' || operation === 'unshift') {
              validationPassed = isInContainer;
            } else if (operation === 'pop' || operation === 'shift') {
              validationPassed = !isInContainer;
            }
          } else {
            // Fallback: Check if validMoves contains a move matching the expected operation
            const matchingMove = validMoves.find(move => {
              const itemNameMatches = matchesTargetItem(move.item);
              const operationMatches = move.operation === operation;
              const expectsAdd = operation === 'push' || operation === 'unshift';
              const containerMatches = expectsAdd
                ? move.to === currentPhase.targetContainer
                : move.from === currentPhase.targetContainer || move.from === targetItemId; // Self-referential arrays
              return itemNameMatches && operationMatches && containerMatches;
            });

            if (matchingMove) {
              validationPassed = true;
            }
          }
        }
      } else {
        // Furniture not found (removable item after pop/shift) → validate via validMoves
        const matchingMove = validMoves.find(move => {
          const itemNameMatches = matchesTargetItem(move.item);
          const operationMatches = move.operation === operation;
          const expectsAdd = operation === 'push' || operation === 'unshift';
          // For removable items, check if move.from matches the objectId or targetContainer
          const containerMatches = expectsAdd
            ? move.to === currentPhase.targetContainer
            : move.from === currentPhase.objectId ||
              move.from === currentPhase.targetContainer ||
              move.from === targetItemId;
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

  // Check for special visual swaps (Pfanne + Ei → PfanneMitEi)
  checkSpecialCombinations(validMoves);

  // Visual animations + inventory UI after
  applyVisualChanges(validMoves, state.codeContext)
    .then(() => state.inventoryUI?.updateItems(state.inventory, state.itemCatalog))
    .catch(() => state.inventoryUI?.updateItems(state.inventory, state.itemCatalog));

  outputLog.push('');
  outputLog.push(`✨ ${validMoves.length} item(s) moved`);
}

function refreshEditorDeclarations(editorManager) {
  const updatedContext = state.codeContext.getExecutionContext();

  // Check if current quest or phase has blurScannedVariables flag
  const currentQuest = state.questManager?.currentQuest;
  const currentPhase = state.questManager?.getCurrentPhase?.();
  const shouldBlur = currentQuest?.blurScannedVariables === true || currentPhase?.blurScannedVariables === true;

  editorManager.updateVariableDeclarations(updatedContext, shouldBlur);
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

    // Learn commands used in the code
    const userCode = editorManager.getUserCode();
    detectAndLearnCommands(userCode);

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

  // Flash to show output changed
  box.classList.remove('flash');
  void box.offsetWidth;
  box.classList.add('flash');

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
