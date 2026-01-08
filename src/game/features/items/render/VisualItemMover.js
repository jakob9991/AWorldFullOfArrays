import gsap from 'gsap';
import { state } from '../../../core/state/state.js';
import { moveItem } from '../systems/moveItem.js';

// Track items currently being animated to prevent race conditions
const animatingItems = new Set();

export async function applyVisualChanges(itemMoves, codeContext) {
  if (!itemMoves || itemMoves.length === 0) {
    return;
  }


  // Execute all moves (animations run in parallel)
  const animationPromises = itemMoves.map(move => {
    return executeItemMove(move, codeContext);
  });

  // Wait for all animations to complete
  await Promise.all(animationPromises);


  // Refresh editor variable declarations to show updated arrays
  if (state.codeEditor) {
    const context = state.codeContext.getExecutionContext();
    state.codeEditor.updateVariableDeclarations(context);
  }

  // NOTE: We do NOT save to WorldState - code changes are temporary!
  // Only quest-specific changes should be persisted
}

/**
 * Execute a single item move with animation
 * @param {Object} move - Move object: { item, from, to, operation }
 * @param {Object} codeContext - CodeContext instance
 * @returns {Promise} Resolves when animation completes
 */
async function executeItemMove(move, codeContext) {

  // Resolve item object
  const itemObject = codeContext.resolveItemToObject(move.item);
  if (!itemObject) {
    console.error(`[VisualItemMover] Item not found: ${move.item}`);
    return;
  }

  // Prevent race condition: don't animate if already animating
  if (animatingItems.has(itemObject.objectId)) {
    console.warn(`[VisualItemMover] Item ${itemObject.objectId} is already animating, skipping`);
    return;
  }

  // Mark as animating
  animatingItems.add(itemObject.objectId);

  // Determine START position (from source container)
  if (move.from && move.from !== 'inventory') {
    const sourceContainer = codeContext.resolveFurnitureToObject(move.from);
    if (sourceContainer) {
      // Start animation from container position
      itemObject.x = sourceContainer.x + sourceContainer.width / 2;
      itemObject.y = sourceContainer.y + sourceContainer.height / 2;
    }
  }

  // Determine target position
  let targetX, targetY;
  let targetContainer = null;
  let isInventory = false;

  if (move.to === 'inventory') {
    // Moving to inventory: animate to player, then hide
    targetX = state.adam.x + state.adam.width / 2;
    targetY = state.adam.y + state.adam.height / 2;
    isInventory = true;
  } else if (move.to) {
    // Moving to furniture
    targetContainer = codeContext.resolveFurnitureToObject(move.to);
    if (!targetContainer) {
      console.error(`[VisualItemMover] Target container not found: ${move.to}`);
      return;
    }
    targetX = targetContainer.x + targetContainer.width / 2;
    targetY = targetContainer.y + targetContainer.height / 2;
  } else {
    // Just removing from container (no target)
    console.warn('[VisualItemMover] No target for move, skipping animation');
    return;
  }

  // Make item visible for animation (if it was hidden in container)
  const wasVisible = itemObject.visible;
  itemObject.visible = true;

  // Animate item
  return new Promise((resolve) => {
    // Play sound effect
    if (state.audioManager) {
      state.audioManager.playSoundEffect(isInventory ? 'pickup' : 'item_move');
    }

    gsap.to(itemObject, {
      x: targetX,
      y: targetY,
      duration: 0.5,
      ease: "power2.inOut",
      onUpdate: () => {
        // Force render update during animation
        // (gameLoop will pick up the changed x/y automatically)
      },
      onComplete: () => {
        // Update state after animation
        if (isInventory) {
          moveItem({
            itemId: itemObject.objectId,
            from: move.from,
            to: 'inventory',
            fromContainer: sourceContainer || null
          });

          // Add item NAME to CodeContext inventory
          const inventoryArray = codeContext.availableVariables.get('inventory');
          if (inventoryArray && !inventoryArray.includes(move.item)) {
            inventoryArray.push(move.item);
          }

        } else if (targetContainer) {
          moveItem({
            itemId: itemObject.objectId,
            from: move.from,
            to: move.to,
            fromContainer: sourceContainer || null,
            toContainer: targetContainer
          });

          // Add item NAME to target container's CodeContext array
          const targetVarName = codeContext.sanitizeVarName(move.to);
          const targetArray = codeContext.availableVariables.get(targetVarName);
          if (targetArray && !targetArray.includes(move.item)) {
            targetArray.push(move.item);
          }

        }

        // Remove from source container if specified
        if (move.from && move.from !== 'inventory') {
          // Remove item NAME from source CodeContext array (already done by shift/pop)
          if (sourceContainer) {
          }
        } else if (move.from === 'inventory') {
          // Remove item NAME from CodeContext inventory (already done by code)
        }

        // Animation complete - remove from tracking set
        animatingItems.delete(itemObject.objectId);

        resolve();
      },
      onInterrupt: () => {
        // If animation is interrupted, also clean up
        animatingItems.delete(itemObject.objectId);
      }
    });
  });
}

/**
 * Show item in world (make visible)
 * @param {Object} itemObject - Item to show
 */
export function showItem(itemObject) {
  if (itemObject) {
    itemObject.visible = true;
  }
}

/**
 * Hide item from world (make invisible)
 * @param {Object} itemObject - Item to hide
 */
export function hideItem(itemObject) {
  if (itemObject) {
    itemObject.visible = false;
  }
}
