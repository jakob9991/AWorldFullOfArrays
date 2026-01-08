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
