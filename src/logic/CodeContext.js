import { state } from '../game/state/state.js';

/**
 * CodeContext - Variable Injection System
 * Manages available variables for code execution
 * Automatically injects scanned objects as variables in the code editor
 */
export class CodeContext {
  constructor() {
    // Map of variable name -> array data
    this.availableVariables = new Map();

    // Variables that are always available
    this.alwaysAvailable = ['inventory'];

    console.log('[CodeContext] Initialized');
  }

  /**
   * Register a scanned object as an available variable
   * @param {string} objectId - The object ID (e.g., "furniture_bed_01")
   * @param {Object} objectData - The object data with items array OR item object
   */
  registerScannedObject(objectId, objectData) {
    const varName = this.sanitizeVarName(objectId);
    const items = objectData.items || [];

    // Store the array data
    this.availableVariables.set(varName, items);

    console.log(`[CodeContext] Registered variable: ${varName}`, items);
  }

  /**
   * Register a single item as a variable (e.g., pasta, stift)
   * @param {Object} item - The item object with name, objectId, etc.
   */
  registerItem(item) {
    if (!item || !item.name) return;

    // Use the item name as variable name (e.g., "pasta" -> var pasta)
    const varName = this.sanitizeVarName(item.name);

    // Store item as simple string (the name itself)
    this.availableVariables.set(varName, item.name);

    console.log(`[CodeContext] Registered item variable: ${varName} = "${item.name}"`);
  }

  /**
   * Unregister a scanned object (when out of range)
   * @param {string} objectId - The object ID to unregister
   */
  unregisterScannedObject(objectId) {
    const varName = this.sanitizeVarName(objectId);

    // Don't remove always-available variables
    if (this.alwaysAvailable.includes(varName)) {
      return;
    }

    if (this.availableVariables.has(varName)) {
      this.availableVariables.delete(varName);
      console.log(`[CodeContext] Unregistered variable: ${varName}`);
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

    // Remove variables that are not in the current scan and not always available
    for (const varName of this.availableVariables.keys()) {
      if (!currentVarNames.has(varName) && !this.alwaysAvailable.includes(varName)) {
        this.availableVariables.delete(varName);
        console.log(`[CodeContext] Cleaned up stale variable: ${varName}`);
      }
    }
  }

  /**
   * Get current execution context with all available variables
   * @returns {Object} Context object with variable names as keys and values (arrays or objects)
   */
  getExecutionContext() {
    const context = {};

    // Add all registered variables (clone arrays, copy objects)
    for (const [varName, value] of this.availableVariables) {
      if (Array.isArray(value)) {
        context[varName] = [...value]; // Clone array
      } else if (value && typeof value === 'object') {
        context[varName] = { ...value }; // Clone object
      } else {
        context[varName] = value; // Primitive value
      }
    }

    console.log('[CodeContext] Execution context:', context);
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
    console.log('[CodeContext] Resetting all variables');
    this.availableVariables.clear();
  }
}
