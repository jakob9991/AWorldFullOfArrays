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
    const currentQuest = state.questManager?.currentQuest;
    const currentPhase = state.questManager?.getCurrentPhase?.();
    const shouldBlur = currentQuest?.blurScannedVariables === true || currentPhase?.blurScannedVariables === true;
    state.codeEditor.updateVariableDeclarations(context, shouldBlur);
  }

}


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

  // Determine START position (from source container or drop zone)
  let sourceContainer = null;
  let sourceDropZone = null;

  console.log(`[VisualItemMover] Setting start position for ${move.item}, from="${move.from}", to="${move.to}"`);
  console.log(`[VisualItemMover] Player position: (${state.adam?.x}, ${state.adam?.y}), Item current position: (${itemObject.x}, ${itemObject.y})`);

  if (move.from === 'inventory') {
    // PUSH: Item coming FROM inventory - start at player position
    // NOTE: Position is already set by codeRunner, just verify it's visible
    if (!state.adam) {
      console.error('[VisualItemMover] state.adam is undefined! Cannot position item at player.');
      animatingItems.delete(itemObject.objectId);
      return;
    }
    if (move.startX !== undefined && move.startY !== undefined) {
      itemObject.x = move.startX;
      itemObject.y = move.startY;
    } else {
      itemObject.x = state.adam.x + state.adam.width / 2;
      itemObject.y = state.adam.y + state.adam.height / 2;
    }
  } else if (move.from && move.from !== 'inventory') {
    // Check if source is a drop zone
    if (codeContext.isDropZone && codeContext.isDropZone(move.from)) {
      sourceDropZone = codeContext.resolveDropZoneToObject(move.from);
      if (sourceDropZone && move.fromIndex !== undefined) {
        const slotPos = sourceDropZone.getSlotPosition(move.fromIndex);
        if (slotPos) {
          itemObject.x = slotPos.x + slotPos.width / 2;
          itemObject.y = slotPos.y + slotPos.height / 2;
        }
      }
    } else {
      // Regular furniture container
      sourceContainer = codeContext.resolveFurnitureToObject(move.from);
      if (sourceContainer) {
        // Start animation from container position
        itemObject.x = sourceContainer.x + sourceContainer.width / 2;
        itemObject.y = sourceContainer.y + sourceContainer.height / 2;
      }
    }
  }

  // Determine target position
  let targetX, targetY;
  let targetContainer = null;
  let targetDropZone = null;
  let isInventory = false;

  if (move.to === 'inventory') {
    // Moving to inventory: animate to player, then hide
    targetX = state.adam.x + state.adam.width / 2;
    targetY = state.adam.y + state.adam.height / 2;
    isInventory = true;
  } else if (move.to && codeContext.isDropZone && codeContext.isDropZone(move.to)) {
    // NEW: Moving to drop zone - animate to specific slot
    targetDropZone = codeContext.resolveDropZoneToObject(move.to);
    if (!targetDropZone) {
      console.error(`[VisualItemMover] Target drop zone not found: ${move.to}`);
      animatingItems.delete(itemObject.objectId);
      return;
    }

    // Get target slot position based on index
    const targetIndex = move.toIndex !== undefined ? move.toIndex : targetDropZone.items.length;
    const slotPos = targetDropZone.getSlotPosition(targetIndex);

    if (!slotPos) {
      console.error(`[VisualItemMover] No slot available in drop zone: ${move.to}`);
      animatingItems.delete(itemObject.objectId);
      return;
    }

    targetX = slotPos.x + slotPos.width / 2;
    targetY = slotPos.y + slotPos.height / 2;
  } else if (move.to) {
    // Moving to furniture
    targetContainer = codeContext.resolveFurnitureToObject(move.to);
    if (!targetContainer) {
      console.error(`[VisualItemMover] Target container not found: ${move.to}`);
      animatingItems.delete(itemObject.objectId);
      return;
    }
    const itemW = itemObject.width || state.mapData?.tilewidth || 32;
    const itemH = itemObject.height || state.mapData?.tileheight || 32;
    targetX = targetContainer.x + targetContainer.width / 2 - itemW / 2;
    targetY = targetContainer.y + targetContainer.height / 2 - itemH / 2;
    console.log(`[VisualItemMover] Target is FURNITURE: (${targetX}, ${targetY})`);
  } else {
    // Just removing from container (no target)
    console.warn('[VisualItemMover] No target for move, skipping animation');
    animatingItems.delete(itemObject.objectId);
    return;
  }

  // Make item visible for animation (if it was hidden in container)
  const wasVisible = itemObject.visible;
  itemObject.visible = true;
  itemObject.showTexture = true; // Also set showTexture for rendering

  console.log(`[VisualItemMover] ANIMATION START: Item at (${itemObject.x}, ${itemObject.y}) -> Target (${targetX}, ${targetY})`);

  // NEW: Special handling for shift/unshift operations
  // These operations require items to slide within the drop zone
  if (targetDropZone && (move.operation === 'unshift' || move.operation === 'shift')) {
    return handleShiftUnshiftAnimation(move, itemObject, targetDropZone, sourceDropZone, resolve => {
      animatingItems.delete(itemObject.objectId);
      resolve();
    });
  }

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
        // NOTE: State updates are now handled by codeRunner BEFORE animation
        // This function only handles animation completion

        // Hide item if it moved to inventory
        if (isInventory) {
          itemObject.visible = false;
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

/**
 * Handle shift/unshift animations
 * These operations show items sliding within the drop zone grid
 * @param {Object} move - Move operation details
 * @param {Object} itemObject - Item being moved
 * @param {Object} targetDropZone - Target drop zone (can be same as source)
 * @param {Object} sourceDropZone - Source drop zone (can be same as target)
 * @param {Function} onComplete - Callback when animation completes
 * @returns {Promise} Animation promise
 */
function handleShiftUnshiftAnimation(move, itemObject, targetDropZone, sourceDropZone, onComplete) {
  return new Promise((resolve) => {
    // Play sound effect
    if (state.audioManager) {
      state.audioManager.playSoundEffect('item_move');
    }

    if (move.operation === 'unshift') {
      // UNSHIFT: Item added at beginning (index 0)
      // 1. Animate new item sliding in from left
      // 2. Visually, existing items appear to shift right (handled by drop zone rendering)

      const targetSlot = targetDropZone.getSlotPosition(0);
      if (!targetSlot) {
        console.error('[VisualItemMover] No slot for unshift animation');
        onComplete(resolve);
        return;
      }

      // Start item off-screen to the left
      itemObject.x = targetSlot.x - 100;
      itemObject.y = targetSlot.y + targetSlot.height / 2;

      // Slide into first slot
      gsap.to(itemObject, {
        x: targetSlot.x + targetSlot.width / 2,
        y: targetSlot.y + targetSlot.height / 2,
        duration: 0.6,
        ease: "power2.out",
        onComplete: () => {
          console.log(`[VisualItemMover] unshift animation complete for ${move.item}`);
          onComplete(resolve);
        },
        onInterrupt: () => {
          onComplete(resolve);
        }
      });

    } else if (move.operation === 'shift') {
      // SHIFT: Item removed from beginning (index 0)
      // 1. Animate first item sliding out to left
      // 2. Visually, remaining items appear to shift left (handled by drop zone rendering)

      if (!sourceDropZone) {
        console.error('[VisualItemMover] No source drop zone for shift animation');
        onComplete(resolve);
        return;
      }

      const sourceSlot = sourceDropZone.getSlotPosition(move.fromIndex || 0);
      if (!sourceSlot) {
        console.error('[VisualItemMover] No slot for shift animation');
        onComplete(resolve);
        return;
      }

      // Start at current slot position
      itemObject.x = sourceSlot.x + sourceSlot.width / 2;
      itemObject.y = sourceSlot.y + sourceSlot.height / 2;

      // Determine final position based on move.to
      let finalX, finalY;

      if (move.to === 'inventory') {
        // Slide to player
        finalX = state.adam.x + state.adam.width / 2;
        finalY = state.adam.y + state.adam.height / 2;
      } else {
        // Slide off-screen to the left
        finalX = sourceSlot.x - 100;
        finalY = sourceSlot.y + sourceSlot.height / 2;
      }

      // Slide out
      gsap.to(itemObject, {
        x: finalX,
        y: finalY,
        duration: 0.6,
        ease: "power2.in",
        onComplete: () => {
          if (move.to === 'inventory') {
            itemObject.visible = false; // Hide when reaching inventory
          }
          console.log(`[VisualItemMover] shift animation complete for ${move.item}`);
          onComplete(resolve);
        },
        onInterrupt: () => {
          onComplete(resolve);
        }
      });
    }
  });
}
