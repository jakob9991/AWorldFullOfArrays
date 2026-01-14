/**
 * ObjectIndex - Fast O(1) lookup system for game objects
 * Eliminates expensive linear searches through state.interactiveObjects
 */

export class ObjectIndex {
  constructor() {
    // objectId → object (e.g., "bedroom01_box_01" → box object)
    this.byObjectId = new Map();

    // Internal id → object (e.g., 636 → wardrobe object)
    this.byInternalId = new Map();

    // Type → Set<object> (e.g., "furniture" → [wardrobe, table, ...])
    this.byType = new Map();

    // Objects with 'items' property (furniture)
    this.withArrays = new Set();

    // Removable items (can be picked up)
    this.removableItems = new Set();
  }

  /**
   * Rebuild index from interactive objects array
   * Call this after map load or when objects change significantly
   */
  rebuild(interactiveObjects) {
    // Clear existing indices
    this.byObjectId.clear();
    this.byInternalId.clear();
    this.byType.clear();
    this.withArrays.clear();
    this.removableItems.clear();

    if (!interactiveObjects || !Array.isArray(interactiveObjects)) {
      console.warn('[ObjectIndex] rebuild called with invalid objects');
      return;
    }

    // Build all indices in single pass
    interactiveObjects.forEach(obj => {
      if (!obj) return;
      // Index by objectId
      if (obj.objectId) {
        this.byObjectId.set(obj.objectId, obj);
      }

      // Index by internal id
      if (obj.id !== undefined) {
        this.byInternalId.set(obj.id, obj);
      }

      // ALSO index by properties.id (furniture IDs like "bedroom01_wardrobe_01")
      const furnitureId = obj.properties?.find(p => p.name === 'id')?.value;
      if (furnitureId) {
        this.byObjectId.set(furnitureId, obj); // Also index by furniture ID
        // Cache furniture ID on object for fast access
        obj._furnitureId = furnitureId;
      }

      // Index by type
      if (obj.type) {
        if (!this.byType.has(obj.type)) {
          this.byType.set(obj.type, new Set());
        }
        this.byType.get(obj.type).add(obj);
      }

      // Index objects with arrays (furniture)
      const hasItems = obj.properties?.some(p => p.name === 'items');
      if (hasItems) {
        this.withArrays.add(obj);
        // Cache flag on object for fast checks
        obj._hasArrays = true;
      }

      // Index removable items
      if (obj.removable === true) {
        this.removableItems.add(obj);
      }
    });

    console.log(`[ObjectIndex] Rebuilt index: ${this.byObjectId.size} objects, ${this.withArrays.size} furniture, ${this.removableItems.size} items`);
  }

  /**
   * Add a single object to the index
   * Use when spawning new objects dynamically
   */
  add(obj) {
    if (obj.objectId) {
      this.byObjectId.set(obj.objectId, obj);
    }

    if (obj.id !== undefined) {
      this.byInternalId.set(obj.id, obj);
    }

    if (obj.type) {
      if (!this.byType.has(obj.type)) {
        this.byType.set(obj.type, new Set());
      }
      this.byType.get(obj.type).add(obj);
    }

    const hasItems = obj.properties?.some(p => p.name === 'items');
    if (hasItems) {
      this.withArrays.add(obj);
      obj._hasArrays = true;
    }

    if (obj.removable === true) {
      this.removableItems.add(obj);
    }
  }

  /**
   * Remove object from index
   * Use when object is destroyed/collected
   */
  remove(obj) {
    if (obj.objectId) {
      this.byObjectId.delete(obj.objectId);
    }

    if (obj.id !== undefined) {
      this.byInternalId.delete(obj.id);
    }

    if (obj.type && this.byType.has(obj.type)) {
      this.byType.get(obj.type).delete(obj);
    }

    this.withArrays.delete(obj);
    this.removableItems.delete(obj);
  }

  /**
   * Fast O(1) lookup by objectId
   * @param {string} objectId - e.g., "bedroom01_box_01"
   * @returns {object|undefined}
   */
  getByObjectId(objectId) {
    return this.byObjectId.get(objectId);
  }

  /**
   * Fast O(1) lookup by internal id
   * @param {number} id - e.g., 636
   * @returns {object|undefined}
   */
  getByInternalId(id) {
    return this.byInternalId.get(id);
  }

  /**
   * Get all objects of a specific type
   * @param {string} type - e.g., "furniture", "item"
   * @returns {Array<object>}
   */
  getByType(type) {
    const set = this.byType.get(type);
    return set ? Array.from(set) : [];
  }

  /**
   * Get all furniture (objects with items property)
   * @returns {Array<object>}
   */
  getFurniture() {
    return Array.from(this.withArrays);
  }

  /**
   * Get all removable items
   * @returns {Array<object>}
   */
  getRemovableItems() {
    return Array.from(this.removableItems);
  }

  /**
   * Check if object exists by objectId
   * @param {string} objectId
   * @returns {boolean}
   */
  has(objectId) {
    return this.byObjectId.has(objectId);
  }

  /**
   * Get index statistics (for debugging)
   */
  getStats() {
    return {
      totalObjects: this.byObjectId.size,
      byInternalId: this.byInternalId.size,
      types: this.byType.size,
      furniture: this.withArrays.size,
      removableItems: this.removableItems.size
    };
  }
}
