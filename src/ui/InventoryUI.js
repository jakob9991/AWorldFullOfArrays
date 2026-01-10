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
   */
  render() {
    if (!this.gridContainer) return;

    // Clear existing items
    this.gridContainer.innerHTML = '';

    // Render each item
    this.items.forEach(item => {
      const itemElement = this.createItemElement(item);
      this.gridContainer.appendChild(itemElement);
    });

    // Update count
    if (this.countText) {
      const count = this.items.length;
      this.countText.textContent = `${count} ${count === 1 ? 'item' : 'items'}`;
    }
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

    // Icon container
    const iconDiv = document.createElement('div');
    iconDiv.className = 'inventory-item-icon';

    // Try to use texture/gid if available
    if (item.texture) {
      iconDiv.style.backgroundImage = `url(${item.texture})`;
    } else if (item.gid) {
      // If we have a GID, we'd need to calculate the background position
      // from the tileset - for now just show placeholder
      iconDiv.textContent = '📦';
      iconDiv.style.fontSize = '24px';
      iconDiv.style.display = 'flex';
      iconDiv.style.alignItems = 'center';
      iconDiv.style.justifyContent = 'center';
    } else {
      // Fallback: show emoji placeholder
      iconDiv.textContent = this.getItemEmoji(item.name);
      iconDiv.style.fontSize = '24px';
      iconDiv.style.display = 'flex';
      iconDiv.style.alignItems = 'center';
      iconDiv.style.justifyContent = 'center';
    }

    // Name label
    const nameDiv = document.createElement('div');
    nameDiv.className = 'inventory-item-name';
    nameDiv.textContent = item.name;

    itemDiv.appendChild(iconDiv);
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
