/**
 * FurnitureCodeManager
 * Manages per-furniture code storage, allowing each furniture to "remember" its own code
 */

export class FurnitureCodeManager {
  constructor(state) {
    this.state = state;
    this.RETENTION_TIME = 30 * 60 * 1000; // 30 minutes in milliseconds
  }

  /**
   * Save code for a specific furniture
   * @param {string} furnitureId - Furniture object ID
   * @param {string} code - User's code for this furniture
   * @param {Object} variables - Snapshot of furniture's arrays at save time
   */
  saveCodeForFurniture(furnitureId, code, variables = {}) {
    if (!furnitureId || !code) return;

    this.state.furnitureCodeStorage.set(furnitureId, {
      code,
      variables,
      timestamp: Date.now()
    });

    console.log(`[FurnitureCodeManager] Saved code for ${furnitureId}`, { code, variables });
  }

  /**
   * Load code for a specific furniture
   * @param {string} furnitureId - Furniture object ID
   * @returns {Object|null} - {code, variables, timestamp} or null if not found
   */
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
      return null;
    }

    console.log(`[FurnitureCodeManager] Loaded code for ${furnitureId}`, entry);
    return entry;
  }

  /**
   * Get active code based on nearby furniture
   * If single furniture: return its code
   * If multiple furniture: return code if all share same code, else return empty
   * @param {Array<string>} nearbyFurnitureIds - Array of furniture IDs within scan radius
   * @returns {string} - Code to display
   */
  getActiveCode(nearbyFurnitureIds) {
    if (!nearbyFurnitureIds || nearbyFurnitureIds.length === 0) {
      return '';
    }

    if (nearbyFurnitureIds.length === 1) {
      // Single furniture: return its code
      const entry = this.loadCodeForFurniture(nearbyFurnitureIds[0]);
      return entry ? entry.code : '';
    }

    // Multiple furniture: check if they all have the same code
    const codes = nearbyFurnitureIds
      .map(id => this.loadCodeForFurniture(id))
      .filter(entry => entry !== null)
      .map(entry => entry.code);

    if (codes.length === 0) {
      return '';
    }

    // Check if all codes are identical
    const allSame = codes.every(code => code === codes[0]);
    if (allSame) {
      return codes[0];
    }

    // Different codes for different furniture - return empty
    console.log('[FurnitureCodeManager] Multiple furniture with different codes, returning empty');
    return '';
  }

  /**
   * Save code for multiple furniture (when standing between them)
   * @param {Array<string>} furnitureIds - Array of furniture IDs
   * @param {string} code - User's code
   * @param {Object} mergedVariables - Merged variables from all furniture
   */
  saveCodeForMultipleFurniture(furnitureIds, code, mergedVariables = {}) {
    if (!furnitureIds || furnitureIds.length === 0) return;

    furnitureIds.forEach(furnitureId => {
      // Save same code for all furniture, but preserve individual variable snapshots
      const individualVariables = this.extractIndividualVariables(furnitureId, mergedVariables);
      this.saveCodeForFurniture(furnitureId, code, individualVariables);
    });

    console.log(`[FurnitureCodeManager] Saved code for ${furnitureIds.length} furniture: ${furnitureIds.join(', ')}`);
  }

  /**
   * Extract individual furniture's variables from merged variables
   * @param {string} furnitureId - Furniture ID
   * @param {Object} mergedVariables - All variables
   * @returns {Object} - Only this furniture's variables
   */
  extractIndividualVariables(furnitureId, mergedVariables) {
    // For now, just return all merged variables
    // In the future, we could track which variable belongs to which furniture
    return mergedVariables;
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
    }
  }

  /**
   * Clear all stored code (useful for debugging or reset)
   */
  clearAll() {
    this.state.furnitureCodeStorage.clear();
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
