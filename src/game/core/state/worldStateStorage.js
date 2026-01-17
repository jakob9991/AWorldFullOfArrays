// worldStateStorage.js - Persistiert Inventar und aufgesammelte Items

import { state } from './state.js';
import { SaveManager } from './SaveManager.js';

const STORAGE_KEY_PREFIX = 'worldState_';

/**
 * Speichert den aktuellen World-State (Inventar, aufgesammelte Items, etc.)
 */
export function saveWorldState() {
  if (!state.mapId) return;

  const worldState = {
    inventory: state.inventory || [],
    itemCatalog: state.itemCatalog || {},
    collectedItems: getCollectedItems(), // Items die aus der Welt entfernt wurden
    timestamp: Date.now()
  };

  const key = SaveManager.scopedKey(STORAGE_KEY_PREFIX + state.mapId);

  try {
    localStorage.setItem(key, JSON.stringify(worldState));
    SaveManager.touchSlot(SaveManager.getActiveSlotId());
  } catch (error) {
    console.error('[worldStateStorage] Failed to save world state:', error);
  }
}

/**
 * Lädt den gespeicherten World-State
 */
export function loadWorldState() {
  if (!state.mapId) return null;

  const key = SaveManager.scopedKey(STORAGE_KEY_PREFIX + state.mapId);
  const stored = localStorage.getItem(key);

  if (!stored) return null;

  try {
    const worldState = JSON.parse(stored);
    return worldState;
  } catch (error) {
    console.error('[worldStateStorage] Failed to load world state:', error);
    return null;
  }
}

/**
 * Wendet den geladenen World-State auf die aktuelle Welt an
 */
export function applyWorldState(worldState) {
  if (!worldState) return;

  // Restore inventory
  if (worldState.inventory) {
    state.inventory = [...worldState.inventory];
  }

  // Restore item catalog
  if (worldState.itemCatalog) {
    state.itemCatalog = { ...worldState.itemCatalog };
  }

  // Remove collected items from world
  if (worldState.collectedItems) {
    worldState.collectedItems.forEach(itemId => {
      // OPTIMIZED: Fast O(1) lookup instead of O(n) find
      const itemObject = state.objectIndex?.getByObjectId(itemId);
      if (itemObject) {
        itemObject.visible = false;
        itemObject.showTexture = false;
        itemObject.x = -9999;
        itemObject.y = -9999;
      }
    });
  }

  console.log('[worldStateStorage] World state restored:', {
    inventory: state.inventory.length,
    collectedItems: worldState.collectedItems?.length || 0
  });
}

/**
 * Gibt alle Items zurück die aus der Welt aufgesammelt wurden
 * (Items die im Inventar sind, aber nicht mehr in der Welt sichtbar sein sollten)
 */
function getCollectedItems() {
  const collectedItems = [];

  state.inventory.forEach(itemId => {
    // OPTIMIZED: Fast O(1) lookup instead of O(n) find
    const itemObject = state.objectIndex?.getByObjectId(itemId);
    // Item ist im Inventar und wurde aus der Welt entfernt (nicht sichtbar)
    if (itemObject && !itemObject.visible) {
      collectedItems.push(itemId);
    }
  });

  return collectedItems;
}

/**
 * Löscht den gespeicherten World-State (z.B. bei Level-Reset)
 */
export function clearWorldState() {
  if (!state.mapId) return;

  const key = SaveManager.scopedKey(STORAGE_KEY_PREFIX + state.mapId);
  localStorage.removeItem(key);
  console.log('[worldStateStorage] World state cleared for map:', state.mapId);
}
