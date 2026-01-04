import gsap from 'gsap';
import { state } from '../../state/state.js';
import { getObjectsWithArraysInRadius, getNearbyObjects } from './objectDetection.js';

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

    // Always inject inventory
    state.codeContext.registerScannedObject('inventory', {
      items: state.inventory || []
    });
    scannedIds.add('inventory');

    // Inject scanned furniture objects
    objectsWithArrays.forEach(obj => {
      const id = obj.properties?.find(p => p.name === 'id')?.value;
      const items = obj.properties?.find(p => p.name === 'items')?.value;

      if (id && items) {
        // Parse items array if it's a JSON string
        let itemsArray = items;
        if (typeof items === 'string') {
          try {
            itemsArray = JSON.parse(items);
          } catch (e) {
            itemsArray = [];
          }
        }

        state.codeContext.registerScannedObject(id, {
          items: itemsArray
        });
        scannedIds.add(id);
      }
    });

    // Register nearby items (pasta, stift, etc.) as individual variables
    nearbyItems.forEach(item => {
      state.codeContext.registerItem(item);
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
