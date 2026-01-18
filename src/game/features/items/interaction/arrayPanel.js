import gsap from 'gsap';
import { state } from '../../../core/state/state.js';
import { scanNearbyObjects } from './objectDetection.js';
import { getItemsArray } from '../systems/itemHelpers.js';
import { perfCountArrayPanelUpdate } from '../../../core/utils/perf.js';

/**
 * Array Panel Manager
 * Verwaltet das Array Visualisierungs-Panel
 */

export function updateArrayPanelIfNeeded(force = false) {
  if (!state.adam) return;

  const moved = force ||
    state.adam.x !== state.lastArrayPanelX ||
    state.adam.y !== state.lastArrayPanelY ||
    state.adam.direction !== state.lastArrayPanelDirection;

  if (!moved) return;

  updateArrayPanel();

  state.lastArrayPanelX = state.adam.x;
  state.lastArrayPanelY = state.adam.y;
  state.lastArrayPanelDirection = state.adam.direction;
}

// ===== HELPER FUNCTIONS =====

function getItemName(itemId) {
  if (!itemId) return null;
  // OPTIMIZED: Fast O(1) lookup instead of O(n) find
  return state.itemCatalog?.[itemId]?.name ||
    state.objectIndex?.getByObjectId(itemId)?.name ||
    itemId;
}

function getItemObject(itemId) {
  // OPTIMIZED: Fast O(1) lookup instead of O(n) find
  return state.objectIndex?.getByObjectId(itemId) ||
    state.itemCatalog?.[itemId];
}

function getFurnitureId(furniture) {
  // PERFORMANCE: Cache furniture ID on object (already cached by ObjectIndex during rebuild)
  if (furniture._furnitureId !== undefined) {
    return furniture._furnitureId;
  }

  const id = furniture.properties?.find(p => p.name === 'id')?.value;
  furniture._furnitureId = id;
  return id;
}

function getItemsProperty(furniture) {
  // PERFORMANCE: Cache items property lookup
  if (furniture._itemsProperty !== undefined) {
    return furniture._itemsProperty;
  }

  const itemsProp = furniture.properties?.find(p => p.name === 'items');
  furniture._itemsProperty = itemsProp || null;
  return itemsProp;
}

function getItemsInFurniture(objectsWithArrays) {
  const itemsInFurniture = new Set();

  objectsWithArrays.forEach(obj => {
    const itemsProp = getItemsProperty(obj);
    if (itemsProp) {
      const itemIdsArray = getItemsArray(obj);
      itemIdsArray.forEach(itemId => itemsInFurniture.add(itemId));
    }
  });

  return itemsInFurniture;
}

/**
 * Checks if an item belongs to ANY furniture in the scene (not just nearby ones)
 * This prevents items on furniture from being registered as standalone arrays
 * when the player is closer to the item than to the furniture
 */
function isItemInAnyFurniture(itemId) {
  // Get all furniture with arrays from the object index
  const allFurniture = state.objectIndex?.withArrays;
  if (!allFurniture) return false;

  for (const furniture of allFurniture) {
    const itemsArray = getItemsArray(furniture);
    if (itemsArray.includes(itemId)) {
      return true;
    }
  }
  return false;
}

function processQuestTracking(objectsWithArrays, nearbyItems) {
  if (!state.questManager) return;

  objectsWithArrays.forEach(obj => {
    const id = getFurnitureId(obj);
    if (id) {
      state.questManager.onObjectScanned(id);
    }
  });

  nearbyItems.forEach(item => {
    if (item?.objectId) {
      state.questManager.onObjectScanned(item.objectId);
    }
  });
}

function handleQuestAutoInteraction(scanResults) {
  if (!state.questManager) return;

  const currentQuest = state.questManager.getCurrentQuest?.();
  const currentPhase = state.questManager.getCurrentPhase?.();

  if (currentPhase && currentPhase.type === 'wait_for_interaction') {
    const targetId = currentPhase.objectId;
    if (targetId) {
      const inFrontMatch = scanResults.inFront.find(obj => obj.objectId === targetId);
      const nearbyMatch = scanResults.objectsWithArrays.find(obj => obj.objectId === targetId);
      const target = inFrontMatch || nearbyMatch;
      if (target) {
        state.questManager.onInteractWithObject(target.objectId);
      }
    }
  }

  if (!currentQuest) {
    const questTrigger = scanResults.inFront.find(obj => !obj.removable && obj.objectId) ||
      scanResults.objectsWithArrays.find(obj => obj.objectId);
    if (questTrigger) {
      state.questManager.startQuestByObject(questTrigger.objectId);
    }
  }
}

function registerInventoryItems(inventoryIds) {
  inventoryIds.forEach(itemId => {
    const itemName = getItemName(itemId);
    if (!itemName) return;

    const itemObject = getItemObject(itemId);
    if (itemObject) {
      const itemVarName = state.codeContext.sanitizeVarName(itemName);
      state.codeContext.registerItemObject(itemVarName, itemObject);
    }
  });
}

function getVisibleItemsInFurniture(furniture) {
  const itemIdsArray = getItemsArray(furniture);
  const visibleItems = [];

  itemIdsArray.forEach(itemId => {
    // OPTIMIZED: Fast O(1) lookup instead of O(n) find
    const itemObj = state.objectIndex?.getByObjectId(itemId);
    if (!itemObj && !state.itemCatalog?.[itemId]) return;
    const itemName = getItemName(itemId);

    if (!itemName) return;

    // Skip items that are marked hidden in their properties (kept out of arrays)
    if (itemObj) {
      const visibleProp = itemObj.properties?.find(p => p.name === 'visible');
      const isVisible = visibleProp !== undefined
        ? visibleProp.value === true || visibleProp.value === 'true'
        : itemObj.visible !== false;
      if (!isVisible) return;
    }

    if (itemObj) {
      const itemVarName = state.codeContext.sanitizeVarName(itemName);
      state.codeContext.registerItemObject(itemVarName, itemObj);
    }

    visibleItems.push(itemName);
  });

  return visibleItems;
}

function registerFurniture(furniture, scannedIds) {
  const id = getFurnitureId(furniture);
  const itemsProp = getItemsProperty(furniture);

  if (!id || !itemsProp) return;

  const itemNamesArray = getVisibleItemsInFurniture(furniture);
  const furnitureName = furniture.name || id;
  const varName = state.codeContext.sanitizeVarName(furnitureName);

  state.codeContext.registerScannedObject(varName, { items: itemNamesArray });
  state.codeContext.registerFurnitureObject(varName, furniture);
  state.codeContext.registerFurnitureObject(state.codeContext.sanitizeVarName(id), furniture);

  scannedIds.add(varName);
  scannedIds.add(id);
}

function registerNearbyItems(nearbyItems, scannedIds) {
  nearbyItems.forEach(item => {
    state.codeContext.registerItem(item);

    const varName = state.codeContext.sanitizeVarName(item.name);
    state.codeContext.registerItemObject(varName, item);

    scannedIds.add(item.name);
  });
}

function determineFurnitureActivation(furnitureWithArrays) {
  if (furnitureWithArrays.length > 0) {
    // Always take the first furniture only
    const furniture = furnitureWithArrays[0];
  
    const furnitureId = getFurnitureId(furniture);
   
    const furnitureName = furniture.name || furnitureId;
    const varName = state.codeContext.sanitizeVarName(furnitureName);

    state.activeFurniture = {
      furnitureId,
      variables: {
        [varName]: state.codeContext.getExecutionContext()[varName] || []
      }
    };
  } else {
    state.activeFurniture = null;
    
  }
}

function handleFurnitureCodePersistence() {
  const previousId = state.previousActiveFurniture?.furnitureId;
  const currentId = state.activeFurniture?.furnitureId;

  // Furniture hasn't changed - nothing to do
  if (previousId === currentId) return;

  // SAVE: Previous furniture exists and we're leaving it (changed or gone)
  if (previousId && state.codeEditor && state.furnitureCodeManager) {
    const userCode = state.codeEditor.getUserCode();
    const quest = state.questManager?.getCurrentQuest?.();
    const phase = state.questManager?.getCurrentPhase?.();
    const phaseIndex = state.questManager?.currentPhaseIndex;
    const meta = quest && phase?.type === 'code_challenge'
      ? { questId: quest.id, phaseIndex }
      : null;
    state.furnitureCodeManager.saveCodeForFurniture(
      previousId,
      userCode,
      state.previousActiveFurniture.variables,
      meta
    );
  }

  // LOAD or CLEAR editor
  if (state.codeEditor) {
    if (currentId && state.furnitureCodeManager) {
      // New furniture - load its saved code
      const entry = state.furnitureCodeManager.loadCodeForFurniture(currentId);
      if (entry?.code) {
        state.codeEditor.setUserCode(entry.code);
      } else {
        // No saved code for this furniture - cleardet editor
        state.codeEditor.setUserCode('');
      }
    } else {
      // No furniture - clear editor
      state.codeEditor.setUserCode('');
    }
  }

  // Update tracking for next cycle
  state.previousActiveFurniture = state.activeFurniture ? {
    furnitureId: currentId,
    variables: state.activeFurniture.variables
  } : null;
}

// ===== MAIN FUNCTION =====

export function updateArrayPanel() {
  perfCountArrayPanelUpdate();
  // PERFORMANCE: Consolidated single-pass object detection (3 scans → 1 scan)
  const scanResults = scanNearbyObjects(
    state.adam.x,
    state.adam.y,
    state.adam.width,
    state.adam.height,
    state.adam.direction,
    50,  // nearbyRadius
    50,  // arrayRadius (changed from 100 to match old behavior)
    20   // directionalBonus
  );

  const objectsWithArrays = scanResults.objectsWithArrays;
  const itemsInFurniture = getItemsInFurniture(objectsWithArrays);
  // Filter out items that belong to ANY furniture (not just nearby ones)
  // This prevents items on furniture from being registered as standalone when player is closer to item
  const nearbyItems = scanResults.nearbyItems.filter(item =>
    !itemsInFurniture.has(item.objectId) && !isItemInAnyFurniture(item.objectId)
  );

  processQuestTracking(objectsWithArrays, nearbyItems);
  handleQuestAutoInteraction(scanResults);

  if (!state.codeContext) return;

  const scannedIds = new Set();
  const inventoryIds = Array.isArray(state.inventory) ? state.inventory : [];

  registerInventoryItems(inventoryIds);

  objectsWithArrays.forEach(obj => registerFurniture(obj, scannedIds));
  registerNearbyItems(nearbyItems, scannedIds);

  state.codeContext.cleanupStaleVariables(scannedIds);

  state.nearbyFurniture = objectsWithArrays
    .map(getFurnitureId)
    .filter(id => id);

  const furnitureWithArrays = objectsWithArrays.filter(obj =>
    getItemsProperty(obj)
  );

  determineFurnitureActivation(furnitureWithArrays);

  if (state.codeEditor?.updateVariableDeclarations) {
    const currentVersion = state.codeContext.getVersion?.();
    const currentQuest = state.questManager?.currentQuest;
    const currentPhase = state.questManager?.getCurrentPhase?.();
    const shouldBlur = currentQuest?.blurScannedVariables === true || currentPhase?.blurScannedVariables === true;

    // Check if version OR blur state changed
    const blurChanged = state.lastBlurState !== shouldBlur;

    if (currentVersion !== state.lastCodeContextVersion || blurChanged) {
      const context = state.codeContext.getExecutionContext();
      state.codeEditor.updateVariableDeclarations(context, shouldBlur);
      state.lastCodeContextVersion = currentVersion;
      state.lastBlurState = shouldBlur;
    }
  }

  handleFurnitureCodePersistence();
}
