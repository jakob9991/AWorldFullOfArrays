/**
 * CodeStateDiff - State Snapshot & Diff System
 * Detects changes to arrays after code execution
 */

/**
 * Capture state snapshot before code execution
 * @param {Object} context - Execution context with all variables
 * @returns {Object} Snapshot of array states
 */
export function captureStateBefore(context) {
  const snapshot = {};

  for (const [varName, value] of Object.entries(context)) {
    if (Array.isArray(value)) {
      // IMPORTANT: Clone array contents for comparison
      // We need to snapshot the CURRENT state of the array
      snapshot[varName] = [...value];
    }
    // Ignore string variables (items) - they don't change
  }

  return snapshot;
}

/**
 * Detect changes between before/after snapshots
 * @param {Object} before - State before execution
 * @param {Object} after - State after execution
 * @param {Object} gameState - Optional game state (for inventory access)
 * @returns {Object} Detected changes: { itemMoves: [...], errors: [...] }
 */
export function detectChanges(before, after, gameState = null) {
  const itemMoves = [];
  const errors = [];

  // Track all items and where they moved
  const itemLocations = new Map(); // itemName -> [containerName, ...]

  // Analyze each container
  for (const containerName of Object.keys(after)) {
    const beforeItems = before[containerName] || [];
    const afterItems = after[containerName] || [];

    if (!Array.isArray(afterItems)) continue;

    // PERFORMANCE OPTIMIZATION: Use Sets for O(1) lookup instead of O(n) includes
    const beforeSet = new Set(beforeItems);
    const afterSet = new Set(afterItems);

    // Find additions (items in after, not in before)
    const additions = afterItems.filter(item => !beforeSet.has(item));

    // Find removals (items in before, not in after)
    const removals = beforeItems.filter(item => !afterSet.has(item));

    // NEW: Detect operation type by analyzing index positions
    // This helps distinguish between push/pop/shift/unshift
    let operationType = 'unknown';

    if (additions.length === 1 && removals.length === 0) {
      const addedItem = additions[0];
      const addedIndex = afterItems.indexOf(addedItem);

      if (addedIndex === afterItems.length - 1) {
        operationType = 'push'; // Added at end
      } else if (addedIndex === 0) {
        operationType = 'unshift'; // Added at beginning
      } else {
        operationType = 'add'; // Added at arbitrary position
      }
    } else if (removals.length === 1 && additions.length === 0) {
      const removedItem = removals[0];
      const removedIndex = beforeItems.indexOf(removedItem);

      if (removedIndex === beforeItems.length - 1) {
        operationType = 'pop'; // Removed from end
      } else if (removedIndex === 0) {
        operationType = 'shift'; // Removed from beginning
      } else {
        operationType = 'remove'; // Removed from arbitrary position
      }
    }

    // Record locations
    afterItems.forEach(item => {
      if (!itemLocations.has(item)) {
        itemLocations.set(item, []);
      }
      itemLocations.get(item).push(containerName);
    });

    // Process additions
    additions.forEach((item, idx) => {
      itemMoves.push({
        item,
        to: containerName,
        from: null, // Will be resolved by matching removals
        operation: (additions.length === 1 && removals.length === 0) ? operationType : 'add',
        toIndex: afterItems.indexOf(item) // Track index for animations
      });
    });

    // Process removals
    removals.forEach((item, idx) => {
      itemMoves.push({
        item,
        from: containerName,
        to: null, // Will be resolved by matching additions
        operation: (removals.length === 1 && additions.length === 0) ? operationType : 'remove',
        fromIndex: beforeItems.indexOf(item) // Track index for animations
      });
    });
  }

  // PERFORMANCE OPTIMIZATION: Match removals with additions using Map instead of nested loop
  // O(n²) → O(n)
  const matched = new Set();
  const additionsByItem = new Map(); // item → array of {index, move}

  // Build index of additions
  itemMoves.forEach((move, index) => {
    if (move.operation === 'add') {
      if (!additionsByItem.has(move.item)) {
        additionsByItem.set(move.item, []);
      }
      additionsByItem.get(move.item).push({ index, move });
    }
  });

  // Match removals with additions in O(n) time
  itemMoves.forEach((move, i) => {
    if (move.operation === 'remove' && !matched.has(i)) {
      const additions = additionsByItem.get(move.item);

      if (additions && additions.length > 0) {
        // Find first unmatched addition
        const match = additions.find(a => !matched.has(a.index));

        if (match) {
          // Match found! This is a move from -> to
          move.to = match.move.to;
          move.operation = 'move';
          matched.add(i);
          matched.add(match.index);
        }
      }
    }
  });

  // Filter out matched additions (they're merged into moves)
  const finalMoves = itemMoves.filter((move, index) => {
    if (move.operation === 'add' && matched.has(index)) {
      return false; // Skip matched additions
    }
    return true;
  });

  // If item is added to a container and was already in inventory before execution,
  // treat it as a move from inventory even if the user didn't remove it there.
  // NOTE: Inventory is no longer in code context, so we check gameState.inventory directly
  let inventoryBefore = [];

  if (gameState && gameState.inventory && gameState.itemCatalog) {
    // Build inventory names from state.inventory (objectIds)
    inventoryBefore = gameState.inventory.map(itemId => {
      return gameState.itemCatalog?.[itemId]?.name ||
             gameState.interactiveObjects?.find(o => o.objectId === itemId)?.name ||
             itemId;
    }).filter(name => name);
  }

  finalMoves.forEach(move => {
    // Check if item was added to a container (push/unshift/add) and came from inventory
    const isAddOperation = move.operation === 'add' || move.operation === 'push' || move.operation === 'unshift';

    if (
      isAddOperation &&
      move.to &&
      move.to !== 'inventory' &&
      !move.from &&
      inventoryBefore.includes(move.item)
    ) {
      move.from = 'inventory';
      // Keep the original operation type (push/unshift/add) for quest validation
    }
  });

  // Handle unmatched removes: if item is removed but not added anywhere else, it goes to inventory
  // Keep pop/shift operation types for quest validation
  finalMoves.forEach(move => {
    if ((move.operation === 'remove' || move.operation === 'pop' || move.operation === 'shift') && !move.to) {
      move.to = 'inventory';
      if (move.operation === 'remove') {
        move.operation = 'move';
      }
    }
  });

  // Validate item duplicates
  for (const [item, locations] of itemLocations) {
    if (locations.length > 1) {
      errors.push({
        type: 'duplicate',
        item,
        locations,
        message: `Item '${item}' appears in multiple containers: ${locations.join(', ')}`
      });
    }
  }


  return {
    itemMoves: finalMoves,
    errors
  };
}

/**
 * Validate detected changes against game state
 * @param {Array} itemMoves - Detected item moves
 * @param {Object} codeContext - CodeContext instance for resolution
 * @returns {Object} { valid: [...], invalid: [...] }
 */
export function validateChanges(itemMoves, codeContext) {
  const valid = [];
  const invalid = [];

  for (const move of itemMoves) {
    // Check if item exists in the game (not a made-up string)
    const itemObject = codeContext.resolveItemToObject(move.item);

    if (!itemObject) {
      // Item doesn't exist in the game - reject this move
      invalid.push({
        move,
        errors: [`Item '${move.item}' does not exist. You can only move real items that exist in the game!`]
      });
      continue;
    }

    // Item exists as visual object - validate containers
    const validation = {
      move,
      errors: []
    };

    // IMPORTANT: Check if this is an invalid "add" operation (item appeared from nowhere)
    if (move.operation === 'add' && !move.from) {
      if (move.to === 'inventory') {
        // Allow picking up a visible world item into inventory
        move.from = 'world';
        move.operation = 'move';
      } else {
        // Item was added but didn't come from anywhere
        validation.errors.push(`Cannot add item '${move.item}' - it must come from inventory or another container first!`);
      }
    }

    // NEW: Check if target is a drop zone and validate capacity
    if (move.to && codeContext.isDropZone && codeContext.isDropZone(move.to)) {
      const dropZone = codeContext.resolveDropZoneToObject(move.to);

      if (dropZone) {
        // Check if drop zone is full
        if (dropZone.isFull()) {
          validation.errors.push(`Drop zone '${move.to}' is full! (capacity: ${dropZone.capacity})`);
        }
      } else {
        validation.errors.push(`Drop zone '${move.to}' not found`);
      }
    }
    // Validate target container exists (if moving to)
    else if (move.to && move.to !== 'inventory') {
      const targetObject = codeContext.resolveFurnitureToObject(move.to);
      if (!targetObject) {
        validation.errors.push(`Container '${move.to}' not found in game state`);
      }
    }

    // NEW: Check if source is a drop zone
    if (move.from && codeContext.isDropZone && codeContext.isDropZone(move.from)) {
      const dropZone = codeContext.resolveDropZoneToObject(move.from);

      if (!dropZone) {
        validation.errors.push(`Drop zone '${move.from}' not found`);
      }
    }
    // Validate source container exists (if moving from)
    else if (move.from && move.from !== 'inventory' && move.from !== 'world') {
      // SPECIAL CASE: Single-item arrays (items on floor)
      // If move.from === move.item, this is a single-item array like const box = ["box"]
      // In this case, treat as picking up from world, not a container
      const isSingleItemArray = move.from === move.item;

      if (!isSingleItemArray) {
        const sourceObject = codeContext.resolveFurnitureToObject(move.from);
        if (!sourceObject) {
          validation.errors.push(`Container '${move.from}' not found in game state`);
        }
      } else {
        move.originalFrom = move.from;
        // Single-item array: treat as world pickup
        move.from = 'world';
      }
    }

    if (validation.errors.length === 0) {
      valid.push(move);
    } else {
      invalid.push(validation);
    }
  }


  return { valid, invalid };
}
