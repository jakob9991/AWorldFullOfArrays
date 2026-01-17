
export class CodeContext {
  constructor() {
 
    this.availableVariables = new Map();
    this.tempVariables = new Set();

    // Name resolution maps (for visual feedback)
    this.itemNameToObjectMap = new Map(); 
    this.furnitureNameToObjectMap = new Map();
    this.dropZoneNameToObjectMap = new Map(); 

    // Incremented whenever availableVariables changes
    this._version = 0;

  }


  registerScannedObject(objectId, objectData) {
    const varName = this.sanitizeVarName(objectId);
    const items = objectData.items || [];

    // Store the array data
    this.availableVariables.set(varName, items);
    this._version += 1;

  }

  /**
   * Register a single item as a variable (e.g., pasta, stift)
   * Items on the floor are treated as 1-element arrays for consistency
   * @param {Object} item - The item object with name, objectId, etc.
   */
  registerItem(item) {
    if (!item || !item.name) return;

    // Use the item name as variable name (e.g., "pasta" -> var pasta)
    const varName = this.sanitizeVarName(item.name);

    // Store item as 1-element array: ["pasta"]
    // This allows consistent syntax: box.pop() works for both single items and furniture arrays
    this.availableVariables.set(varName, [item.name]);
    this._version += 1;

  }

  /**
   * Unregister a scanned object (when out of range)
   * @param {string} objectId - The object ID to unregister
   */
  unregisterScannedObject(objectId) {
    const varName = this.sanitizeVarName(objectId);

    if (this.availableVariables.has(varName)) {
      this.availableVariables.delete(varName);
      this._version += 1;
    }
  }

  /**
   * Clean up variables that are no longer scanned
   * @param {Set<string>} currentlyScannedIds - Set of currently scanned object IDs
   */
  cleanupStaleVariables(currentlyScannedIds) {
    const currentVarNames = new Set(
      Array.from(currentlyScannedIds).map(id => this.sanitizeVarName(id))
    );
    // Keep temporary variables alive while a quest phase needs them
    this.tempVariables.forEach((varName) => currentVarNames.add(varName));

    // Remove variables that are not in the current scan
    let removed = false;
    for (const varName of this.availableVariables.keys()) {
      if (!currentVarNames.has(varName)) {
        this.availableVariables.delete(varName);
        removed = true;
      }
    }
    if (removed) this._version += 1;
  }

  /**
   * Get current execution context with all available variables
   * IMPORTANT: Returns WRITABLE arrays (not clones) so code can mutate them
   * @returns {Object} Context object with variable names as keys and values (arrays or objects)
   */
  getExecutionContext() {
    const context = {};

    // Add all registered variables (pass by reference for arrays to enable mutation detection)
    for (const [varName, value] of this.availableVariables) {
      if (Array.isArray(value)) {
        context[varName] = value; // Pass by reference - code will mutate this!
      } else if (value && typeof value === 'object') {
        context[varName] = { ...value }; // Clone object
      } else {
        context[varName] = value; // Primitive value
      }
    }

    return context;
  }

  /**
   * Get list of currently available variable names
   * @returns {Array<string>} Array of variable names
   */
  getAvailableVariableNames() {
    return Array.from(this.availableVariables.keys());
  }

  /**
   * Check if a variable is currently available
   * @param {string} varName - Variable name to check
   * @returns {boolean} True if variable is available
   */
  isVariableAvailable(varName) {
    return this.availableVariables.has(varName);
  }

  /**
   * Sanitize object ID to create valid JavaScript variable name
   * @param {string} objectId - Raw object ID
   * @returns {string} Sanitized variable name
   */
  sanitizeVarName(objectId) {
    // Convert to valid JS identifier
    // Replace invalid characters with underscore
    let varName = objectId.replace(/[^a-zA-Z0-9_]/g, '_');

    // Ensure it doesn't start with a number
    if (/^[0-9]/.test(varName)) {
      varName = '_' + varName;
    }

    return varName;
  }

  /**
   * Get display name for variable (original object ID)
   * @param {string} varName - Sanitized variable name
   * @returns {string} Original object ID or variable name
   */
  getDisplayName(varName) {
    // For now, just return the variable name
    // Could be enhanced to map back to original IDs
    return varName;
  }

  /**
   * Reset all variables (except always-available)
   */
  reset() {
    this.availableVariables.clear();
    this.itemNameToObjectMap.clear();
    this.furnitureNameToObjectMap.clear();
    this.dropZoneNameToObjectMap.clear();
    this.tempVariables.clear();
    this._version += 1;
  }

  /**
   * Register temporary variables that should persist during a quest phase.
   * @param {Object} variables - { name: arrayValue }
   */
  setTempVariables(variables) {
    if (!variables || typeof variables !== 'object') return;

    Object.entries(variables).forEach(([name, value]) => {
      const varName = this.sanitizeVarName(name);
      if (Array.isArray(value)) {
        this.availableVariables.set(varName, value);
        this.tempVariables.add(varName);
        this._version += 1;
      }
    });
  }

  /**
   * Clear temporary variables registered for a quest phase.
   */
  clearTempVariables() {
    if (this.tempVariables.size === 0) return;
    this.tempVariables.forEach((varName) => {
      this.availableVariables.delete(varName);
    });
    this.tempVariables.clear();
    this._version += 1;
  }

  /**
   * Resolve item name to full object from game state
   * @param {string} itemName - Item name (e.g., "pasta")
   * @returns {Object|null} Full item object or null if not found
   */
  resolveItemToObject(itemName) {
    return this.itemNameToObjectMap.get(itemName) || null;
  }

  /**
   * Resolve furniture name to full object from game state
   * @param {string} furnitureName - Furniture variable name (e.g., "bedroom01_wardrobe_01")
   * @returns {Object|null} Full furniture object or null if not found
   */
  resolveFurnitureToObject(furnitureName) {
    return this.furnitureNameToObjectMap.get(furnitureName) || null;
  }

  /**
   * Register item object for name resolution
   * @param {string} itemName - Item name
   * @param {Object} itemObject - Full item object from state.interactiveObjects
   */
  registerItemObject(itemName, itemObject) {
    this.itemNameToObjectMap.set(itemName, itemObject);
  }

  /**
   * Register furniture object for name resolution
   * @param {string} furnitureName - Furniture variable name
   * @param {Object} furnitureObject - Full furniture object from state.interactiveObjects
   */
  registerFurnitureObject(furnitureName, furnitureObject) {
    this.furnitureNameToObjectMap.set(furnitureName, furnitureObject);
  }

  /**
   * Register a drop zone as an available variable
   * @param {Object} dropZone - DropZoneArray instance
   */
  registerDropZone(dropZone) {
    if (!dropZone || !dropZone.furnitureId) {
      console.warn('[CodeContext] Invalid drop zone - missing furnitureId');
      return;
    }

    const varName = this.sanitizeVarName(dropZone.furnitureId) + '_dropzone';

    // IMPORTANT: Register the dropZone.items array BY REFERENCE
    // This allows code to mutate it directly (push/pop/shift/unshift)
    this.availableVariables.set(varName, dropZone.items);
    this._version += 1;

    // Store drop zone instance for resolution
    this.dropZoneNameToObjectMap.set(varName, dropZone);

    console.log(`[CodeContext] Registered drop zone: ${varName} (capacity: ${dropZone.capacity})`);
  }

  /**
   * Unregister a drop zone
   * @param {string} furnitureId - Furniture object ID
   */
  unregisterDropZone(furnitureId) {
    const varName = this.sanitizeVarName(furnitureId) + '_dropzone';

    if (this.availableVariables.has(varName)) {
      this.availableVariables.delete(varName);
      this._version += 1;
    }

    if (this.dropZoneNameToObjectMap.has(varName)) {
      this.dropZoneNameToObjectMap.delete(varName);
    }
  }

  /**
   * Resolve drop zone variable name to DropZoneArray instance
   * @param {string} dropZoneName - Drop zone variable name (e.g., "bedroom01_wardrobe_02_dropzone")
   * @returns {Object|null} DropZoneArray instance or null if not found
   */
  resolveDropZoneToObject(dropZoneName) {
    return this.dropZoneNameToObjectMap.get(dropZoneName) || null;
  }

  /**
   * Check if a variable name represents a drop zone
   * @param {string} varName - Variable name
   * @returns {boolean} True if variable is a drop zone
   */
  isDropZone(varName) {
    return varName.endsWith('_dropzone') && this.dropZoneNameToObjectMap.has(varName);
  }

  getVersion() {
    return this._version;
  }
}
