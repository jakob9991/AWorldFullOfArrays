/**
 * FurnitureCodeManager
 * Manages per-furniture code storage, allowing each furniture to "remember" its own code
 * Persists to localStorage for cross-session storage
 */

import { SaveManager } from '../../../core/state/SaveManager.js';

export class FurnitureCodeManager {
  constructor(state) {
    this.state = state;
    this.RETENTION_TIME = 30 * 60 * 1000; // 30 minutes in milliseconds
    this.STORAGE_KEY = 'furnitureCodeStorage';

    // Load from localStorage on init
    this.loadFromLocalStorage();
  }

  loadFromLocalStorage() {
    try {
      const stored = localStorage.getItem(SaveManager.scopedKey(this.STORAGE_KEY));
      if (stored) {
        const data = JSON.parse(stored);
        // Convert plain object back to Map
        for (const [furnitureId, entry] of Object.entries(data)) {
          this.state.furnitureCodeStorage.set(furnitureId, entry);
        }
        console.log(`[FurnitureCodeManager] Loaded ${Object.keys(data).length} furniture codes from localStorage`);
      }
    } catch (error) {
      console.error('[FurnitureCodeManager] Failed to load from localStorage:', error);
    }
  }

  saveToLocalStorage() {
    try {
      // Convert Map to plain object for JSON serialization
      const data = {};
      for (const [furnitureId, entry] of this.state.furnitureCodeStorage.entries()) {
        data[furnitureId] = entry;
      }
      localStorage.setItem(SaveManager.scopedKey(this.STORAGE_KEY), JSON.stringify(data));
      SaveManager.touchSlot(SaveManager.getActiveSlotId());
    } catch (error) {
      if (error.name === 'QuotaExceededError') {
        console.warn('[FurnitureCodeManager] localStorage quota exceeded');
      } else {
        console.error('[FurnitureCodeManager] Failed to save to localStorage:', error);
      }
    }
  }

  saveCodeForFurniture(furnitureId, code, variables = {}, meta = null) {
    if (!furnitureId || !code) return;

    this.state.furnitureCodeStorage.set(furnitureId, {
      code,
      variables,
      meta,
      timestamp: Date.now()
    });

    console.log(`[FurnitureCodeManager] Saved code for ${furnitureId}`, { code, variables });

    // Persist to localStorage
    this.saveToLocalStorage();
  }

  loadCodeForFurniture(furnitureId) {
    if (!furnitureId) return null;

    const entry = this.state.furnitureCodeStorage.get(furnitureId);

    if (!entry) {
      console.log(`[FurnitureCodeManager] No saved code for ${furnitureId}`);
      return null;
    }

    // Check if entry is stale
    const age = Date.now() - entry.timestamp;
    if (age > this.RETENTION_TIME) {
      console.log(`[FurnitureCodeManager] Code for ${furnitureId} is stale (${Math.round(age / 60000)} minutes old), removing`);
      this.state.furnitureCodeStorage.delete(furnitureId);
      this.saveToLocalStorage(); // Update localStorage after deletion
      return null;
    }

    console.log(`[FurnitureCodeManager] Loaded code for ${furnitureId}`, entry);
    return entry;
  }

  /**
   * Clear stale entries older than retention time
   */
  clearStaleEntries() {
    const now = Date.now();
    const toDelete = [];

    for (const [furnitureId, entry] of this.state.furnitureCodeStorage.entries()) {
      const age = now - entry.timestamp;
      if (age > this.RETENTION_TIME) {
        toDelete.push(furnitureId);
      }
    }

    toDelete.forEach(id => {
      console.log(`[FurnitureCodeManager] Removing stale entry for ${id}`);
      this.state.furnitureCodeStorage.delete(id);
    });

    if (toDelete.length > 0) {
      console.log(`[FurnitureCodeManager] Cleared ${toDelete.length} stale entries`);
      this.saveToLocalStorage(); // Update localStorage after cleanup
    }
  }

  /**
   * Clear all stored code (useful for debugging or reset)
   */
  clearAll() {
    this.state.furnitureCodeStorage.clear();
    localStorage.removeItem(SaveManager.scopedKey(this.STORAGE_KEY));
    console.log('[FurnitureCodeManager] Cleared all furniture code storage');
  }

  /**
   * Get statistics about stored code
   * @returns {Object} - {count, totalSize, oldestTimestamp}
   */
  getStats() {
    const entries = Array.from(this.state.furnitureCodeStorage.entries());

    return {
      count: entries.length,
      totalSize: entries.reduce((sum, [_, entry]) => sum + entry.code.length, 0),
      oldestTimestamp: entries.reduce((oldest, [_, entry]) =>
        Math.min(oldest, entry.timestamp), Date.now()
      ),
      furniture: entries.map(([id, entry]) => ({
        id,
        codeLength: entry.code.length,
        age: Math.round((Date.now() - entry.timestamp) / 1000) + 's'
      }))
    };
  }
}
