import { state } from '../../../core/state/state.js';
import { SCALE } from '../../../core/constants/scale.js';

/**
 * Drop Zone Array System
 * Drop zones that function as actual JavaScript arrays
 * Items are added via code (push/pop/shift/unshift) and displayed as textures
 */

const SLOT_SIZE = 16 * SCALE; // Size of each item slot
const PADDING = 4 * SCALE;     // Padding between slots
const SLOTS_PER_ROW = 3;       // Grid layout

/**
 * Drop Zone Array Class
 * Represents a drop zone that holds items in an array
 */
export class DropZoneArray {
  constructor(furnitureId, position, capacity = 6) {
    this.furnitureId = furnitureId;        // Links to furniture object ID
    this.items = [];                        // Array of item IDs (THIS is the array players manipulate)
    this.capacity = capacity;               // Max items this drop zone can hold
    this.position = {                       // World position for rendering
      x: position.x,
      y: position.y
    };
    this.visualSlots = [];                  // Pre-calculated slot positions for rendering
    this.calculateSlots();
  }

  /**
   * Calculate grid positions for item texture slots
   * Creates a grid layout based on capacity
   */
  calculateSlots() {
    this.visualSlots = [];

    const rows = Math.ceil(this.capacity / SLOTS_PER_ROW);

    for (let i = 0; i < this.capacity; i++) {
      const col = i % SLOTS_PER_ROW;
      const row = Math.floor(i / SLOTS_PER_ROW);

      this.visualSlots.push({
        x: this.position.x + col * (SLOT_SIZE + PADDING),
        y: this.position.y + row * (SLOT_SIZE + PADDING),
        width: SLOT_SIZE,
        height: SLOT_SIZE,
        index: i
      });
    }
  }

  /**
   * Render the drop zone and its items as textures in slots
   * @param {CanvasRenderingContext2D} ctx - Canvas context
   * @param {Object} camera - Camera manager for view transformation
   */
  render(ctx, camera) {
    if (!camera.isInView(this.position.x, this.position.y,
        SLOTS_PER_ROW * (SLOT_SIZE + PADDING),
        Math.ceil(this.capacity / SLOTS_PER_ROW) * (SLOT_SIZE + PADDING))) {
      return; // Don't render if not in view
    }

    ctx.save();

    // Render empty slot backgrounds
    this.visualSlots.forEach((slot, index) => {
      // Draw slot background
      ctx.fillStyle = index < this.items.length ? 'rgba(0, 255, 100, 0.2)' : 'rgba(100, 100, 100, 0.3)';
      ctx.fillRect(slot.x, slot.y, slot.width, slot.height);

      // Draw slot border
      ctx.strokeStyle = index < this.items.length ? 'rgba(0, 255, 100, 0.6)' : 'rgba(150, 150, 150, 0.5)';
      ctx.lineWidth = 2;
      ctx.strokeRect(slot.x, slot.y, slot.width, slot.height);

      // Draw slot index number
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.font = '10px monospace';
      ctx.fillText(`[${index}]`, slot.x + 2, slot.y + 12);
    });

    // Render items in slots
    this.items.forEach((itemId, index) => {
      if (index >= this.visualSlots.length) return; // Safety check

      const slot = this.visualSlots[index];
      const itemObject = this.resolveItemObject(itemId);

      if (itemObject && itemObject.image) {
        // Draw item texture centered in slot
        const imgScale = Math.min(
          slot.width / itemObject.width,
          slot.height / itemObject.height
        );
        const imgWidth = itemObject.width * imgScale;
        const imgHeight = itemObject.height * imgScale;
        const imgX = slot.x + (slot.width - imgWidth) / 2;
        const imgY = slot.y + (slot.height - imgHeight) / 2;

        ctx.drawImage(
          itemObject.image,
          itemObject.gid ? 0 : 0,
          itemObject.gid ? 0 : 0,
          itemObject.width,
          itemObject.height,
          imgX,
          imgY,
          imgWidth,
          imgHeight
        );
      } else {
        // Fallback: render item name as text
        ctx.fillStyle = 'white';
        ctx.font = '8px monospace';
        ctx.fillText(itemId, slot.x + 4, slot.y + slot.height / 2);
      }
    });

    ctx.restore();
  }

  /**
   * Resolve item ID to full item object from game state
   * @param {string} itemId - Item ID (e.g., "bedroom01_box_01")
   * @returns {Object|null} Full item object or null if not found
   */
  resolveItemObject(itemId) {
    // Search in interactive objects
    const itemObject = state.interactiveObjects?.find(obj => obj.objectId === itemId);

    if (itemObject) {
      // Ensure item has an image loaded
      if (!itemObject.image && itemObject.gid && state.tileset) {
        // Load image from tileset (if using tileset GID)
        itemObject.image = state.tileset.image;
      }
      return itemObject;
    }

    // Fallback: search in item catalog
    if (state.itemCatalog && state.itemCatalog[itemId]) {
      return state.itemCatalog[itemId];
    }

    return null;
  }

  /**
   * Get item at specific index
   * @param {number} index - Array index
   * @returns {string|undefined} Item ID at that index
   */
  getItemAt(index) {
    return this.items[index];
  }

  /**
   * Get current item count
   * @returns {number} Number of items in drop zone
   */
  getCount() {
    return this.items.length;
  }

  /**
   * Check if drop zone is full
   * @returns {boolean} True if at capacity
   */
  isFull() {
    return this.items.length >= this.capacity;
  }

  /**
   * Check if drop zone is empty
   * @returns {boolean} True if no items
   */
  isEmpty() {
    return this.items.length === 0;
  }

  /**
   * Get visual slot position for an index
   * @param {number} index - Array index
   * @returns {Object|null} Slot position {x, y, width, height}
   */
  getSlotPosition(index) {
    return this.visualSlots[index] || null;
  }
}

/**
 * Create drop zones from furniture objects
 * @param {Array} furnitureObjects - Array of furniture objects that should have drop zones
 * @returns {Array<DropZoneArray>} Array of created drop zones
 */
export function createDropZonesForFurniture(furnitureObjects) {
  const dropZones = [];

  furnitureObjects.forEach(furniture => {
    // Only create drop zones for furniture that has the 'hasDropZone' property
    const hasDropZoneProp = furniture.properties?.find(p => p.name === 'hasDropZone');

    if (hasDropZoneProp && hasDropZoneProp.value === true) {
      // Get capacity from properties (default 6)
      const capacityProp = furniture.properties?.find(p => p.name === 'dropZoneCapacity');
      const capacity = capacityProp ? parseInt(capacityProp.value) : 6;

      // Position drop zone to the right of furniture
      const position = {
        x: furniture.x + furniture.width + PADDING * 2,
        y: furniture.y
      };

      const dropZone = new DropZoneArray(furniture.objectId, position, capacity);
      dropZones.push(dropZone);

      console.log(`[DropZoneArrays] Created drop zone for ${furniture.objectId} at (${position.x}, ${position.y}) with capacity ${capacity}`);
    }
  });

  return dropZones;
}

/**
 * Find drop zone by furniture ID
 * @param {Array<DropZoneArray>} dropZones - Array of drop zones
 * @param {string} furnitureId - Furniture object ID
 * @returns {DropZoneArray|null} Drop zone or null if not found
 */
export function findDropZoneByFurniture(dropZones, furnitureId) {
  return dropZones.find(dz => dz.furnitureId === furnitureId) || null;
}

/**
 * Get sanitized variable name for drop zone
 * @param {string} furnitureId - Furniture object ID
 * @returns {string} Variable name for code context (e.g., "bedroom01_wardrobe_02_dropzone")
 */
export function getDropZoneVariableName(furnitureId) {
  return furnitureId.replace(/[^a-zA-Z0-9_]/g, '_') + '_dropzone';
}
