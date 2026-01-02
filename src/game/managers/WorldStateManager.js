/**
 * World State Manager
 * Verwaltet persistenten Zustand der Spielwelt (Inventar, gesammelte Items, etc.)
 */

export class WorldStateManager {
  constructor() {
    this.STORAGE_KEY = 'worldState';
    console.log('[WorldStateManager] Initialized');
  }

  getStorageKey(mapId) {
    return mapId ? `${this.STORAGE_KEY}_${mapId}` : this.STORAGE_KEY;
  }

  mergeCollectedItemIds(existingIds, newIds) {
    const merged = new Set([...(existingIds || []), ...(newIds || [])]);
    return Array.from(merged);
  }

  mergeItemCatalog(existingCatalog, newCatalog) {
    return { ...(existingCatalog || {}), ...(newCatalog || {}) };
  }

  extractItemCatalog(state) {
    const catalog = {};
    const sources = [...(state.inventory || []), ...(state.placedItems || [])];

    sources.forEach(item => {
      if (!item || !item.objectId) return;
      catalog[item.objectId] = {
        name: item.name,
        objectId: item.objectId,
        type: item.type,
        gid: item.gid,
        width: item.width,
        height: item.height,
        properties: item.properties
      };
    });

    return catalog;
  }

  extractContainerItems(state) {
    const containers = {};

    (state.interactiveObjects || []).forEach(obj => {
      if (!obj || obj.removable) return;
      if (!obj.objectId) return;
      if (!Array.isArray(obj.items)) return;
      containers[obj.objectId] = obj.items.slice();
    });

    return containers;
  }

  /**
   * Speichert den aktuellen Weltzustand
   * @param {object} state - Game State
   */
  saveWorldState(state, mapId) {
    const existing = this.loadWorldState(mapId) || {};
    const collectedItemIds = this.mergeCollectedItemIds(
      existing.collectedItemIds,
      this.extractCollectedItemIds(state)
    );
    const itemCatalog = this.mergeItemCatalog(existing.itemCatalog, this.extractItemCatalog(state));
    const containers = this.extractContainerItems(state);

    const worldState = {
      mapId: mapId || existing.mapId || null,
      inventory: state.inventory || [],
      collectedItemIds,
      placedItems: state.placedItems || [],
      containers,
      itemCatalog,
      timestamp: Date.now()
    };

    try {
      const key = this.getStorageKey(mapId);
      localStorage.setItem(key, JSON.stringify(worldState));
      console.log('[WorldStateManager] World state saved:', { key, ...worldState });
    } catch (err) {
      console.error('[WorldStateManager] Failed to save world state:', err);
    }
  }

  /**
   * Lädt den gespeicherten Weltzustand
   * @returns {object|null} - Gespeicherter Weltzustand oder null
   */
  loadWorldState(mapId) {
    try {
      const key = this.getStorageKey(mapId);
      let saved = localStorage.getItem(key);

      // Migration: älterer globaler Key -> per-Map Key
      if (!saved && mapId) {
        const legacyKey = this.getStorageKey();
        const legacySaved = localStorage.getItem(legacyKey);
        if (legacySaved) {
          try {
            const legacyState = JSON.parse(legacySaved);
            const migrated = { ...legacyState, mapId };
            localStorage.setItem(key, JSON.stringify(migrated));
            localStorage.removeItem(legacyKey);
            console.warn('[WorldStateManager] Migrated legacy world state:', { from: legacyKey, to: key });
            saved = JSON.stringify(migrated);
          } catch (e) {
            console.warn('[WorldStateManager] Failed to migrate legacy world state:', e);
          }
        }
      }
      if (saved) {
        const worldState = JSON.parse(saved);
        console.log('[WorldStateManager] World state loaded:', { key, ...worldState });
        return worldState;
      }
    } catch (err) {
      console.error('[WorldStateManager] Failed to load world state:', err);
    }
    return null;
  }

  /**
   * Extrahiert alle IDs der gesammelten Items aus dem Inventar
   * @param {object} state - Game State
   * @returns {string[]} - Array mit Item-IDs
   */
  extractCollectedItemIds(state) {
    const collectedIds = [];

    // IDs aus Inventar
    if (state.inventory) {
      state.inventory.forEach(item => {
        if (item.objectId) {
          collectedIds.push(item.objectId);
        }
      });
    }

    // IDs aus platzierten Items (die waren auch mal im Inventar)
    if (state.placedItems) {
      state.placedItems.forEach(item => {
        if (item.objectId) {
          collectedIds.push(item.objectId);
        }
      });
    }

    return collectedIds;
  }

  /**
   * Wendet den gespeicherten Weltzustand an
   * @param {object} state - Game State
   * @param {object} worldState - Gespeicherter Weltzustand
   */
  applyWorldState(state, worldState) {
    if (!worldState) return;

    if (worldState.itemCatalog) {
      state.itemCatalog = worldState.itemCatalog;
      console.log('[WorldStateManager] Restored item catalog:', Object.keys(state.itemCatalog).length);
    }

    // Inventar wiederherstellen
    if (worldState.inventory) {
      state.inventory = worldState.inventory;
      console.log('[WorldStateManager] Restored inventory:', state.inventory);
    }

    // Platzierte Items wiederherstellen
    if (worldState.placedItems) {
      state.placedItems = worldState.placedItems;
      console.log('[WorldStateManager] Restored placed items:', state.placedItems);
    }

    // Fallback (z.B. bei Legacy-Saves ohne itemCatalog): aus Inventory/placedItems ableiten
    if (!worldState.itemCatalog) {
      state.itemCatalog = this.extractItemCatalog(state);
    }

    // Container/Storage-Inhalte (z.B. Möbel-Arrays) wiederherstellen
    if (worldState.containers) {
      Object.entries(worldState.containers).forEach(([containerId, items]) => {
        const container = state.interactiveObjects.find(o => o.objectId === containerId);
        if (container) {
          container.items = Array.isArray(items) ? items.slice() : [];
        }
      });
    }

    // Gesammelte Items aus der Welt entfernen
    if (worldState.collectedItemIds && worldState.collectedItemIds.length > 0) {
      this.removeCollectedItemsFromWorld(state, worldState.collectedItemIds);
    }
  }

  /**
   * Entfernt alle gesammelten Items aus der interaktiven Objektliste
   * @param {object} state - Game State
   * @param {string[]} collectedIds - Array mit IDs der gesammelten Items
   */
  removeCollectedItemsFromWorld(state, collectedIds) {
    const beforeCount = state.interactiveObjects.length;
    const removedObjects = [];

    // Filter: Behalte nur Objekte, deren objectId NICHT in collectedIds ist
    state.interactiveObjects = state.interactiveObjects.filter(obj => {
      // Wenn kein objectId, behalten
      if (!obj.objectId) return true;

      // Wenn objectId in collectedIds, entfernen
      if (collectedIds.includes(obj.objectId)) {
        console.log(`[WorldStateManager] Removing collected item from world: ${obj.objectId} (${obj.name})`);
        removedObjects.push(obj);
        return false;
      }

      return true;
    });

    // Passend dazu auch Kollisionen entfernen (sonst "unsichtbare Wände")
    if (removedObjects.length > 0 && Array.isArray(state.collisionRects)) {
      const removedNames = new Set(removedObjects.map(o => o.name).filter(Boolean));
      const removedInternalIds = new Set(
        removedObjects.map(o => o.id).filter(id => id !== undefined && id !== null)
      );

      state.collisionRects = state.collisionRects.filter(rect => {
        if (removedInternalIds.has(rect.objectId)) return false;
        if (rect.name && removedNames.has(rect.name)) return false;
        return true;
      });
    }

    const afterCount = state.interactiveObjects.length;
    const removed = beforeCount - afterCount;

    if (removed > 0) {
      console.log(`[WorldStateManager] Removed ${removed} collected item(s) from world`);
    }
  }

  /**
   * Löscht den gespeicherten Weltzustand
   */
  clearWorldState(mapId) {
    try {
      const key = this.getStorageKey(mapId);
      localStorage.removeItem(key);
      console.log('[WorldStateManager] World state cleared:', key);
    } catch (err) {
      console.error('[WorldStateManager] Failed to clear world state:', err);
    }
  }

  /**
   * Gibt den aktuellen Weltzustand zurück (ohne zu speichern)
   * @param {object} state - Game State
   * @returns {object} - Aktueller Weltzustand
   */
  getCurrentWorldState(state) {
    return {
      inventory: state.inventory || [],
      collectedItemIds: this.extractCollectedItemIds(state),
      placedItems: state.placedItems || [],
      containers: this.extractContainerItems(state),
      itemCatalog: this.extractItemCatalog(state),
      timestamp: Date.now()
    };
  }
}
