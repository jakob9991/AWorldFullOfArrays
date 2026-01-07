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
  // NEW: Scan all objects with arrays in radius (not just in front)
  const objectsWithArrays = getObjectsWithArraysInRadius(
    state.adam.x,
    state.adam.y,
    state.adam.width,
    state.adam.height,
    100 // Scan radius in pixels
  );

  // NEW: Scan nearby removable items (pasta, etc.) in smaller radius
  const nearbyItems = getNearbyObjects(
    state.adam.x,
    state.adam.y,
    state.adam.width,
    state.adam.height,
    80 // Slightly smaller radius for items
  );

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

    // Build inventory from state.inventory (objectId array)
    const inventoryNames = [];
    const inventoryIds = Array.isArray(state.inventory) ? state.inventory : [];
    const getItemName = (itemId) => {
      if (!itemId) return null;
      return state.itemCatalog?.[itemId]?.name ||
        state.interactiveObjects.find(o => o.objectId === itemId)?.name ||
        itemId;
    };

    inventoryIds.forEach(itemId => {
      const itemName = getItemName(itemId);
      if (itemName && !inventoryNames.includes(itemName)) {
        inventoryNames.push(itemName);
      }
    });

    state.codeContext.registerScannedObject('inventory', {
      items: inventoryNames
    });
    scannedIds.add('inventory');

    // Register inventory items for name resolution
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

    // Collect all items that are already in furniture arrays
    const itemsInFurniture = new Set();
    objectsWithArrays.forEach(obj => {
      const itemsProp = obj.properties?.find(p => p.name === 'items');
      if (itemsProp) {
        const itemIdsArray = getItemsArray(obj);
        itemIdsArray.forEach(itemId => itemsInFurniture.add(itemId));
      }
    });

    // Register nearby items (pasta, stift, etc.) as individual variables
    // BUT only if they're NOT already in a furniture array
    nearbyItems.forEach(item => {
      // Skip items that are already in furniture
      if (itemsInFurniture.has(item.objectId)) {
        return;
      }

      state.codeContext.registerItem(item);

      // VISUAL FEEDBACK: Register item object for name resolution
      const varName = state.codeContext.sanitizeVarName(item.name);
      state.codeContext.registerItemObject(varName, item);

      scannedIds.add(item.name); // Use name for cleanup tracking
    });

    // Clean up stale variables (objects no longer in range)
    state.codeContext.cleanupStaleVariables(scannedIds);

    // AUTO-INJECT: Update code editor with variable declarations
    if (state.codeEditor && state.codeEditor.updateVariableDeclarations) {
      const context = state.codeContext.getExecutionContext();
      state.codeEditor.updateVariableDeclarations(context);
    }
  }
  // ===================================================

  // Scanner UI removed - all data now auto-injected into code editor
  // No more visual scanner panel rendering needed
}
