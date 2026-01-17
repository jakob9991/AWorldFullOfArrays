/**
 * World State Manager
 * Verwaltet persistenten Zustand der Spielwelt (Inventar, gesammelte Items, etc.)
 */
import { getItemsArray, setItemsArray } from '../../features/items/systems/itemHelpers.js';
import { SaveManager } from './SaveManager.js';

export class WorldStateManager {
  constructor() {
    this.STORAGE_KEY = 'worldState';
  }

  getStorageKey(mapId) {
    const baseKey = mapId ? `${this.STORAGE_KEY}_${mapId}` : this.STORAGE_KEY;
    return SaveManager.scopedKey(baseKey);
  }

  mergeCollectedItemIds(existingIds, newIds) {
    const merged = new Set([...(existingIds || []), ...(newIds || [])]);
    return Array.from(merged);
  }

  mergeItemCatalog(existingCatalog, newCatalog) {
    const merged = { ...(existingCatalog || {}) };
    const incoming = newCatalog || {};

    Object.entries(incoming).forEach(([itemId, itemData]) => {
      merged[itemId] = { ...(merged[itemId] || {}), ...(itemData || {}) };
    });

    return merged;
  }

  extractItemCatalog(state) {
    const catalog = { ...(state.itemCatalog || {}) };

    (state.interactiveObjects || []).forEach(obj => {
      if (!obj || !obj.removable || !obj.objectId) return;
      if (catalog[obj.objectId]) return;
      catalog[obj.objectId] = {
        id: obj.id,
        name: obj.name,
        objectId: obj.objectId,
        type: obj.type,
        gid: obj.gid,
        width: obj.width,
        height: obj.height,
        properties: obj.properties
      };
    });

    const sources = [...(state.placedItems || [])];
    sources.forEach(item => {
      const itemId = item && item.objectId ? item.objectId : item;
      if (!itemId) return;
      if (!catalog[itemId] && state.itemCatalog?.[itemId]) {
        catalog[itemId] = { ...(state.itemCatalog[itemId] || {}) };
      }
    });

    return catalog;
  }

  extractContainerItems(state) {
    const containers = {};

    (state.interactiveObjects || []).forEach(obj => {
      if (!obj || obj.removable) return;
      if (!obj.objectId) return;
      const items = getItemsArray(obj);
      if (!Array.isArray(items)) return;
      containers[obj.objectId] = items.slice();
    });

    return containers;
  }

  /**
   * Speichert den aktuellen Weltzustand
   * @param {object} state - Game State
   */
  saveWorldState(state, mapId) {
    const existing = this.loadWorldState(mapId) || {};
    const itemCatalog = this.mergeItemCatalog(existing.itemCatalog, this.extractItemCatalog(state));
    const containers = this.extractContainerItems(state);
    const mergedCollected = this.mergeCollectedItemIds(
      existing.collectedItemIds,
      this.extractCollectedItemIds(state)
    );
    const containerItemIds = new Set();
    Object.values(containers).forEach(items => {
      if (Array.isArray(items)) {
        items.forEach(itemId => containerItemIds.add(itemId));
      }
    });
    const collectedItemIds = mergedCollected.filter(itemId => !containerItemIds.has(itemId));

    const worldState = {
      mapId: mapId || existing.mapId || null,
      inventory: state.inventory || [], // Only store IDs
      collectedItemIds,
      placedItems: state.placedItems || [],
      containers,
      itemCatalog,
      timestamp: Date.now()
    };

    try {
      const key = this.getStorageKey(mapId);
      localStorage.setItem(key, JSON.stringify(worldState));
      SaveManager.touchSlot(SaveManager.getActiveSlotId());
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
        const legacyKey = this.STORAGE_KEY;
        const legacySaved = localStorage.getItem(legacyKey);
        if (legacySaved) {
          try {
            const legacyState = JSON.parse(legacySaved);
            const migrated = { ...legacyState, mapId };
            localStorage.setItem(key, JSON.stringify(migrated));
            localStorage.removeItem(legacyKey);
            saved = JSON.stringify(migrated);
          } catch (e) {
            console.warn('[WorldStateManager] Failed to migrate legacy world state:', e);
          }
        }
      }
      if (saved) {
        const worldState = JSON.parse(saved);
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
        const itemId = item && item.objectId ? item.objectId : item;
        if (itemId) {
          collectedIds.push(itemId);
        }
      });
    }

    // IDs aus platzierten Items (die waren auch mal im Inventar)
    if (state.placedItems) {
      state.placedItems.forEach(item => {
        const itemId = item && item.objectId ? item.objectId : item;
        if (itemId) {
          collectedIds.push(itemId);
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
      state.itemCatalog = this.mergeItemCatalog(state.itemCatalog, worldState.itemCatalog);
    }

    // Inventar wiederherstellen
    if (worldState.inventory) {
      state.inventory = worldState.inventory.map(item => item && item.objectId ? item.objectId : item);
    }

    // Platzierte Items wiederherstellen
    if (worldState.placedItems) {
      state.placedItems = worldState.placedItems.map(item => item && item.objectId ? item.objectId : item);
    }

    // Fallback (z.B. bei Legacy-Saves ohne itemCatalog): aus Inventory/placedItems ableiten
    if (!worldState.itemCatalog) {
      state.itemCatalog = this.extractItemCatalog(state);
    }

    // Container/Storage-Inhalte (z.B. Moebel-Arrays) wiederherstellen
    const containerItemIds = new Set();
    if (worldState.containers) {
      Object.entries(worldState.containers).forEach(([containerId, items]) => {
        const container = state.interactiveObjects.find(o => o.objectId === containerId);
        if (!container) return;

        const normalized = Array.isArray(items) ? items.slice() : [];
        setItemsArray(container, normalized);
        normalized.forEach(itemId => containerItemIds.add(itemId));

        // Move items into the container visually
        normalized.forEach(itemId => {
          const itemObject = state.objectIndex?.getByObjectId(itemId);
          if (!itemObject) return;
          itemObject.parentObject = container.objectId || container.name || null;
          const visibleProp = itemObject.properties?.find(p => p.name === 'visible');
          const showTextureProp = itemObject.properties?.find(p => p.name === 'showTexture');
          const isVisible = visibleProp !== undefined
            ? visibleProp.value === true || visibleProp.value === 'true'
            : itemObject.visible !== false;
          const showTexture = showTextureProp !== undefined
            ? showTextureProp.value === true || showTextureProp.value === 'true'
            : itemObject.showTexture !== false;
          itemObject.visible = isVisible;
          itemObject.showTexture = showTexture;
          const itemW = itemObject.width || state.mapData?.tilewidth || 32;
          const itemH = itemObject.height || state.mapData?.tileheight || 32;
          const isInitialItem = Array.isArray(container._initialItems) &&
            container._initialItems.includes(itemId);
          if (isInitialItem && itemObject._initialX !== undefined && itemObject._initialY !== undefined) {
            itemObject.x = itemObject._initialX;
            itemObject.y = itemObject._initialY;
          } else {
            itemObject.x = container.x + container.width / 2 - itemW / 2;
            itemObject.y = container.y + container.height / 2 - itemH / 2;
          }
        });
      });
    }

    // Gesammelte Items aus der Welt entfernen
    if (worldState.collectedItemIds && worldState.collectedItemIds.length > 0) {
      const filtered = worldState.collectedItemIds.filter(itemId => !containerItemIds.has(itemId));
      this.removeCollectedItemsFromWorld(state, filtered, containerItemIds);
    }

    // Remove container items from inventory to avoid duplicates
    if (containerItemIds.size > 0 && Array.isArray(state.inventory)) {
      state.inventory = state.inventory.filter(itemId => !containerItemIds.has(itemId));
    }
  }

  /**
   * Entfernt alle gesammelten Items aus der interaktiven Objektliste
   * @param {object} state - Game State
   * @param {string[]} collectedIds - Array mit IDs der gesammelten Items
   */
  removeCollectedItemsFromWorld(state, collectedIds, containerItemIds = new Set()) {
    const removedObjects = [];

    state.interactiveObjects.forEach(obj => {
      if (!obj || !obj.objectId) return;
      if (!collectedIds.includes(obj.objectId)) return;
      if (containerItemIds.has(obj.objectId)) return;

      obj.visible = false;
      obj.parentObject = null;
      obj.showTexture = false;
      removedObjects.push(obj);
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

    if (removedObjects.length > 0) {
    }
  }

  /**
   * Löscht den gespeicherten Weltzustand
   */
  clearWorldState(mapId) {
    try {
      const key = this.getStorageKey(mapId);
      localStorage.removeItem(key);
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
