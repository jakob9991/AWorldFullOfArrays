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
 * @returns {Object} Detected changes: { itemMoves: [...], errors: [...] }
 */
export function detectChanges(before, after) {
  const itemMoves = [];
  const errors = [];

  // Track all items and where they moved
  const itemLocations = new Map(); // itemName -> [containerName, ...]

  // Analyze each container
  for (const containerName of Object.keys(after)) {
    const beforeItems = before[containerName] || [];
    const afterItems = after[containerName] || [];

    if (!Array.isArray(afterItems)) continue;

    // Find additions (items in after, not in before)
    const additions = afterItems.filter(item => !beforeItems.includes(item));

    // Find removals (items in before, not in after)
    const removals = beforeItems.filter(item => !afterItems.includes(item));

    // Record locations
    afterItems.forEach(item => {
      if (!itemLocations.has(item)) {
        itemLocations.set(item, []);
      }
      itemLocations.get(item).push(containerName);
    });

    // Process additions
    additions.forEach(item => {
      itemMoves.push({
        item,
        to: containerName,
        from: null, // Will be resolved by matching removals
        operation: 'add'
      });
    });

    // Process removals
    removals.forEach(item => {
      itemMoves.push({
        item,
        from: containerName,
        to: null, // Will be resolved by matching additions
        operation: 'remove'
      });
    });
  }

  // Match removals with additions (same item name)
  const matched = new Set();

  for (let i = 0; i < itemMoves.length; i++) {
    const move = itemMoves[i];

    if (move.operation === 'remove' && !matched.has(i)) {
      // Find matching addition
      for (let j = 0; j < itemMoves.length; j++) {
        const other = itemMoves[j];

        if (other.operation === 'add' && other.item === move.item && !matched.has(j)) {
          // Match found! This is a move from -> to
          move.to = other.to;
          move.operation = 'move';
          matched.add(i);
          matched.add(j);
          break;
        }
      }
    }
  }

  // Filter out matched additions (they're merged into moves)
  const finalMoves = itemMoves.filter((move, index) => {
    if (move.operation === 'add' && matched.has(index)) {
      return false; // Skip matched additions
    }
    return true;
  });

  // If item is added to a container and was already in inventory before execution,
  // treat it as a move from inventory even if the user didn't remove it there.
  const inventoryBefore = before.inventory || [];
  finalMoves.forEach(move => {
    if (
      move.operation === 'add' &&
      move.to &&
      move.to !== 'inventory' &&
      !move.from &&
      inventoryBefore.includes(move.item)
    ) {
      move.from = 'inventory';
      move.operation = 'move';
    }
  });

  // Handle unmatched removes: if item is removed but not added anywhere else, it goes to inventory
  finalMoves.forEach(move => {
    if (move.operation === 'remove' && !move.to) {
      move.to = 'inventory';
      move.operation = 'move';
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

    // Validate target container exists (if moving to)
    if (move.to && move.to !== 'inventory') {
      const targetObject = codeContext.resolveFurnitureToObject(move.to);
      if (!targetObject) {
        validation.errors.push(`Container '${move.to}' not found in game state`);
      }
    }

    // Validate source container exists (if moving from)
    if (move.from && move.from !== 'inventory' && move.from !== 'world') {
      const sourceObject = codeContext.resolveFurnitureToObject(move.from);
      if (!sourceObject) {
        validation.errors.push(`Container '${move.from}' not found in game state`);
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
