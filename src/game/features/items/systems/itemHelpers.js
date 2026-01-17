export function getItemsArray(container) {
  if (!container) return [];
  if (Array.isArray(container.items)) return container.items;

  const itemsProp = container.properties?.find(p => p.name === 'items');
  let items = [];

  if (itemsProp) {
    if (typeof itemsProp.value === 'string') {
      try {
        items = JSON.parse(itemsProp.value);
      } catch (e) {
        console.warn('[itemHelpers] Failed to parse items JSON for container:', container.name || container.objectId, e.message);
        items = [];
      }
    } else if (Array.isArray(itemsProp.value)) {
      items = itemsProp.value;
    }
  }

  container.items = items;
  if (itemsProp) {
    itemsProp.value = JSON.stringify(items);
  }

  return items;
}

export function setItemsArray(container, items) {
  if (!container) return [];
  const normalized = Array.isArray(items) ? items : [];
  container.items = normalized;

  const itemsProp = container.properties?.find(p => p.name === 'items');
  if (itemsProp) {
    itemsProp.value = JSON.stringify(normalized);
  }

  return normalized;
}

export function addItemToContainer(container, itemId) {
  if (!container || !itemId) return;
  const items = getItemsArray(container);
  if (!items.includes(itemId)) {
    items.push(itemId);
    setItemsArray(container, items);
  }
}

export function removeItemFromContainer(container, itemId) {
  if (!container || !itemId) return;
  const items = getItemsArray(container);
  const idx = items.indexOf(itemId);
  if (idx !== -1) {
    items.splice(idx, 1);
    setItemsArray(container, items);
  }
}

/**
 * Sets the visibility of an object in the world
 * @param {string} objectId - The object's ID
 * @param {boolean} visible - true to show, false to hide
 * @param {Object} state - Game state
 * @returns {boolean} - true if successful, false otherwise
 */
export function setObjectVisible(objectId, visible, state) {
  const obj = state.objectIndex?.getByObjectId(objectId);
  if (!obj) {
    console.warn(`[itemHelpers] Object not found: ${objectId}`);
    return false;
  }

  obj.visible = visible;

  // Update visibility property if it exists
  const visibleProp = obj.properties?.find(p => p.name === 'visible');
  if (visibleProp) {
    visibleProp.value = visible;
  }

  const showTextureProp = obj.properties?.find(p => p.name === 'showTexture');
  if (showTextureProp) {
    showTextureProp.value = visible;
  }
  if (Object.prototype.hasOwnProperty.call(obj, 'showTexture')) {
    obj.showTexture = visible;
  }

  // Optional: Trigger re-render or collision grid update
  if (state.objectIndex?.rebuildInteractiveGrid) {
    state.objectIndex.rebuildInteractiveGrid();
  }

  console.log(`[itemHelpers] Set ${objectId} visible=${visible}`);
  return true;
}
