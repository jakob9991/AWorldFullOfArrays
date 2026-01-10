import gsap from 'gsap';
import { state } from '../../../core/state/state.js';
import { getObjectsWithArraysInRadius, getNearbyObjects } from './objectDetection.js';
import { getItemsArray } from '../systems/itemHelpers.js';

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

export function updateArrayPanel() {
  // Note: We'll save code at the END of this function, after determining new activeFurniture

  // NEW: Scan all objects with arrays in radius (not just in front)
  // WITH DIRECTIONAL BIAS: Extended range in looking direction
  const objectsWithArrays = getObjectsWithArraysInRadius(
    state.adam.x,
    state.adam.y,
    state.adam.width,
    state.adam.height,
    50, // Base scan radius in pixels
    state.adam.direction, // Player direction (0=right, 1=up, 2=left, 3=down)
    20 // Extra range in looking direction
  );

  // IMPORTANT: Collect all items that are IN furniture arrays FIRST
  // These items should NOT be scanned as individual variables
  const itemsInFurniture = new Set();
  objectsWithArrays.forEach(obj => {
    const itemsProp = obj.properties?.find(p => p.name === 'items');
    if (itemsProp) {
      const itemIdsArray = getItemsArray(obj);
      itemIdsArray.forEach(itemId => itemsInFurniture.add(itemId));
    }
  });

  // NEW: Scan nearby removable items (pasta, etc.) with directional bias
  // BUT EXCLUDE items that are already in furniture arrays
  const allNearbyItems = getNearbyObjects(
    state.adam.x,
    state.adam.y,
    state.adam.width,
    state.adam.height,
    50, // Base radius
    state.adam.direction, // Player direction
    20 // Directional bonus
  );

  // Filter out items that are in furniture - only keep items on the floor
  const nearbyItems = allNearbyItems.filter(item => {
    return !itemsInFurniture.has(item.objectId);
  });

  // Quest-Tracking: Objekte wurden gescannt (im Scanner angezeigt)
  if (objectsWithArrays.length > 0 && state.questManager) {
    objectsWithArrays.forEach(obj => {
      const id = obj.properties?.find(p => p.name === 'id')?.value;
      if (id) {
        state.questManager.onObjectScanned(id);
      }
    });
  }

  // ===== CODE CONTEXT: Variable Injection System =====
  if (state.codeContext) {
    const scannedIds = new Set();

    // UPDATE INVENTORY UI (no longer register with CodeContext)
    // Inventory is now a visual UI element, not a code array
    const inventoryIds = Array.isArray(state.inventory) ? state.inventory : [];

    if (state.inventoryUI) {
      state.inventoryUI.updateItems(inventoryIds, state.itemCatalog);
    }

    // Helper function to get item name from ID
    const getItemName = (itemId) => {
      if (!itemId) return null;
      return state.itemCatalog?.[itemId]?.name ||
        state.interactiveObjects.find(o => o.objectId === itemId)?.name ||
        itemId;
    };

    // Register inventory items for name resolution (for visual feedback)
    inventoryIds.forEach(itemId => {
      const itemName = getItemName(itemId);
      if (!itemName) return;

      const itemObject =
        state.interactiveObjects.find(o => o.objectId === itemId) ||
        state.itemCatalog?.[itemId];

      if (itemObject) {
        const itemVarName = state.codeContext.sanitizeVarName(itemName);
        state.codeContext.registerItemObject(itemVarName, itemObject);
      }
    });

    // Inject scanned furniture objects
    objectsWithArrays.forEach(obj => {
      const id = obj.properties?.find(p => p.name === 'id')?.value;
      const itemsProp = obj.properties?.find(p => p.name === 'items');

      if (id && itemsProp) {
        const itemIdsArray = getItemsArray(obj);
     
        // Convert item IDs to display names (e.g., "bedroom_pasta_01" -> "pasta")
        // IMPORTANT: Only include items that are VISIBLE (not moved to inventory)
        const itemNamesArray = itemIdsArray
          .map(itemId => {
            const itemObj = state.interactiveObjects.find(o => o.objectId === itemId);
            const itemName = itemObj ? itemObj.name : itemId;
            const isVisible = itemObj?.visible !== false;

            return { name: itemName, itemObj, isVisible };
          })
          .filter(item => item.isVisible) // Only include visible items
          .map(item => {
            // VISUAL FEEDBACK: Register item object (only for visible items in container)
            if (item.itemObj) {
              const itemVarName = state.codeContext.sanitizeVarName(item.itemObj.name);
              state.codeContext.registerItemObject(itemVarName, item.itemObj);
            }
            return item.name; // Extract just the name
          });

        // Use furniture name (not ID) as variable name
        const furnitureName = obj.name || id; // Use "Kommode" instead of "bedroom01_wardrobe_01"
        const varName = state.codeContext.sanitizeVarName(furnitureName);

        state.codeContext.registerScannedObject(varName, {
          items: itemNamesArray // Store names, not IDs
        });

        // VISUAL FEEDBACK: Register furniture object for name resolution
        // Map both the display name AND the ID to the same object
        state.codeContext.registerFurnitureObject(varName, obj);
        state.codeContext.registerFurnitureObject(state.codeContext.sanitizeVarName(id), obj);

        scannedIds.add(varName);
        scannedIds.add(id); // Keep ID for cleanup tracking
      }
    });

    // Register nearby items (pasta, stift, etc.) as individual variables
    // NOTE: nearbyItems is already filtered to exclude items in furniture
    nearbyItems.forEach(item => {
      state.codeContext.registerItem(item);

      // VISUAL FEEDBACK: Register item object for name resolution
      const varName = state.codeContext.sanitizeVarName(item.name);
      state.codeContext.registerItemObject(varName, item);

      scannedIds.add(item.name); // Use name for cleanup tracking
    });

    // Clean up stale variables (objects no longer in range)
    state.codeContext.cleanupStaleVariables(scannedIds);

    // ===== ACTIVE FURNITURE TRACKING =====
    // Track nearby furniture for per-furniture code storage
    state.nearbyFurniture = objectsWithArrays.map(obj => {
      const id = obj.properties?.find(p => p.name === 'id')?.value;
      return id;
    }).filter(id => id);

    // Determine active furniture
    const furnitureWithArrays = objectsWithArrays.filter(obj => {
      const itemsProp = obj.properties?.find(p => p.name === 'items');
      return itemsProp; // Only furniture with array support
    });

    if (furnitureWithArrays.length === 1) {
      // Single furniture: set as active
      const furniture = furnitureWithArrays[0];
      const furnitureId = furniture.properties?.find(p => p.name === 'id')?.value;
      const furnitureName = furniture.name || furnitureId;
      const varName = state.codeContext.sanitizeVarName(furnitureName);

      state.activeFurniture = {
        furnitureId,
        variables: {
          [varName]: state.codeContext.getExecutionContext()[varName] || []
        }
      };
    } else if (furnitureWithArrays.length > 1) {
      // Multiple furniture: merge variables
      const furnitureIds = [];
      const mergedVariables = {};

      furnitureWithArrays.forEach(furniture => {
        const furnitureId = furniture.properties?.find(p => p.name === 'id')?.value;
        const furnitureName = furniture.name || furnitureId;
        const varName = state.codeContext.sanitizeVarName(furnitureName);

        furnitureIds.push(furnitureId);
        mergedVariables[varName] = state.codeContext.getExecutionContext()[varName] || [];
      });

      state.activeFurniture = {
        furnitureIds,
        variables: mergedVariables
      };
    } else {
      // No furniture nearby: clear active and reset user code
      state.activeFurniture = null;

      // Reset user code when out of range of all arrays
      if (state.codeEditor) {
        state.codeEditor.setUserCode('');
      }
    }

    // AUTO-INJECT: Update code editor with variable declarations
    if (state.codeEditor && state.codeEditor.updateVariableDeclarations) {
      const context = state.codeContext.getExecutionContext();
      state.codeEditor.updateVariableDeclarations(context);
    }

    // ===== SAVE & LOAD FURNITURE CODE =====
    // Compare furniture IDs only (not variables, which change frequently)
    const previousId = state.previousActiveFurniture?.furnitureId;
    const previousIds = state.previousActiveFurniture?.furnitureIds;
    const currentId = state.activeFurniture?.furnitureId;
    const currentIds = state.activeFurniture?.furnitureIds;

    // Check if furniture actually changed (by ID comparison)
    const furnitureChanged =
      (previousId !== currentId) ||
      (JSON.stringify(previousIds) !== JSON.stringify(currentIds));

    if (furnitureChanged) {
      // SAVE: Store code from previous furniture
      if (state.previousActiveFurniture && state.codeEditor && state.furnitureCodeManager) {
        const userCode = state.codeEditor.getUserCode();

        if (Array.isArray(previousIds)) {
          state.furnitureCodeManager.saveCodeForMultipleFurniture(
            previousIds,
            userCode,
            state.previousActiveFurniture.variables
          );
        } else if (previousId) {
          state.furnitureCodeManager.saveCodeForFurniture(
            previousId,
            userCode,
            state.previousActiveFurniture.variables
          );
        }
      }

      // LOAD: Retrieve code for new furniture
      if (state.activeFurniture && state.furnitureCodeManager && state.codeEditor) {
        let savedCode = '';

        if (currentId) {
          savedCode = state.furnitureCodeManager.getActiveCode([currentId]);
        } else if (Array.isArray(currentIds)) {
          savedCode = state.furnitureCodeManager.getActiveCode(currentIds);
        }

        // Update editor with saved code
        if (savedCode) {
          state.codeEditor.setUserCode(savedCode);
        }
      }

      // Update previous furniture for next cycle
      state.previousActiveFurniture = state.activeFurniture ?
        { furnitureId: currentId, furnitureIds: currentIds, variables: state.activeFurniture.variables } : null;
    }
  }
  // ===================================================

  // Scanner UI removed - all data now auto-injected into code editor
  // No more visual scanner panel rendering needed
}
