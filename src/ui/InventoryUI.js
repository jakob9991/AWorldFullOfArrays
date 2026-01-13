/**
 * InventoryUI - Visual Inventory Panel
 * Displays player inventory as visual UI element (not in code editor)
 */

export class InventoryUI {
  constructor(containerId) {
    this.container = document.getElementById(containerId);

    if (!this.container) {
      console.error(`[InventoryUI] Container with id '${containerId}' not found`);
      return;
    }

    this.gridContainer = this.container.querySelector('#inventory-grid');
    this.countText = this.container.querySelector('#inventory-count-text');

    this.items = []; // Array of { name, objectId, texture }

    console.log('[InventoryUI] Initialized');
  }

  /**
   * Update inventory display with new items
   * @param {Array<string>} inventoryIds - Array of item objectIds from state.inventory
   * @param {Object} itemCatalog - state.itemCatalog for name/texture lookup
   */
  updateItems(inventoryIds, itemCatalog) {
    if (!this.container || !this.gridContainer) return;

    // Convert objectIds to display items
    this.items = inventoryIds
      .map(itemId => {
        const itemData = itemCatalog[itemId];
        if (!itemData) {
          console.warn(`[InventoryUI] Item ${itemId} not found in catalog`);
          return null;
        }

        return {
          name: itemData.name || itemId,
          objectId: itemId,
          texture: itemData.texture || null, // Optional: path to texture image
          gid: itemData.gid || null // Tileset GID for rendering
        };
      })
      .filter(item => item !== null); // Remove any missing items

    this.render();
  }

  /**
   * Render inventory items to the grid
   * Always shows 5 slots (empty slots if needed)
   */
  render() {
    if (!this.gridContainer) return;

    // Clear existing items
    this.gridContainer.innerHTML = '';

    const MAX_SLOTS = 5;

    // Render filled slots
    for (let i = 0; i < MAX_SLOTS; i++) {
      let itemElement;

      if (i < this.items.length) {
        // Render actual item
        itemElement = this.createItemElement(this.items[i]);
      } else {
        // Render empty slot
        itemElement = this.createEmptySlot(i);
      }

      this.gridContainer.appendChild(itemElement);
    }

    // Update count
    if (this.countText) {
      const count = this.items.length;
      this.countText.textContent = `${count} ${count === 1 ? 'item' : 'items'}`;
    }
  }

  /**
   * Create an empty inventory slot
   * @param {number} index - Slot index
   * @returns {HTMLElement} Empty slot element
   */
  createEmptySlot(index) {
    const itemDiv = document.createElement('div');
    itemDiv.className = 'inventory-item';
    itemDiv.setAttribute('data-slot-index', index);

    const slotDiv = document.createElement('div');
    slotDiv.className = 'inventory-item-slot inventory-item-slot--empty';
    slotDiv.innerHTML = '<span class="inventory-item-icon">?</span>';

    itemDiv.appendChild(slotDiv);
    return itemDiv;
  }

  /**
   * Create DOM element for a single inventory item
   * @param {Object} item - Item data { name, objectId, texture, gid }
   * @returns {HTMLElement} Item element
   */
  createItemElement(item) {
    const itemDiv = document.createElement('div');
    itemDiv.className = 'inventory-item';
    itemDiv.setAttribute('data-item-id', item.objectId);

    // Slot container
    const slotDiv = document.createElement('div');
    slotDiv.className = 'inventory-item-slot';

    // Icon inside slot
    const iconSpan = document.createElement('span');
    iconSpan.className = 'inventory-item-icon';

    // Try to use texture/gid if available
    if (item.texture) {
      slotDiv.style.backgroundImage = `url(${item.texture})`;
      slotDiv.style.backgroundSize = 'contain';
      slotDiv.style.backgroundRepeat = 'no-repeat';
      slotDiv.style.backgroundPosition = 'center';
    } else if (item.gid) {
      // If we have a GID, show placeholder for now
      iconSpan.textContent = '📦';
    } else {
      // Fallback: show emoji placeholder
      iconSpan.textContent = this.getItemEmoji(item.name);
    }

    slotDiv.appendChild(iconSpan);

    // Name label (hidden in horizontal layout via CSS)
    const nameDiv = document.createElement('div');
    nameDiv.className = 'inventory-item-label';
    nameDiv.textContent = item.name;

    itemDiv.appendChild(slotDiv);
    itemDiv.appendChild(nameDiv);

    return itemDiv;
  }

  /**
   * Get emoji representation for item (fallback)
   * @param {string} itemName - Name of item
   * @returns {string} Emoji
   */
  getItemEmoji(itemName) {
    const lowerName = itemName.toLowerCase();

    if (lowerName.includes('box')) return '📦';
    if (lowerName.includes('pasta')) return '🍝';
    if (lowerName.includes('papier') || lowerName.includes('paper')) return '📄';
    if (lowerName.includes('stift') || lowerName.includes('pen')) return '✏️';
    if (lowerName.includes('buch') || lowerName.includes('book')) return '📚';
    if (lowerName.includes('schlüssel') || lowerName.includes('key')) return '🔑';

    return '📦'; // Default fallback
  }

  /**
   * Clear inventory display
   */
  clear() {
    this.items = [];
    this.render();
  }

  /**
   * Show inventory panel
   */
  show() {
    if (this.container) {
      this.container.classList.remove('hidden');
    }
  }

  /**
   * Hide inventory panel
   */
  hide() {
    if (this.container) {
      this.container.classList.add('hidden');
    }
  }
}
