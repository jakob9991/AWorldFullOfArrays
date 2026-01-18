import { state } from '../../../core/state/state.js';
import { addItemToContainer, removeItemFromContainer } from './itemHelpers.js';
import { saveWorldState } from '../../../core/state/worldStateStorage.js';
import { rebuildInteractiveGrid } from '../../../core/utils/spatialIndex.js';

function persistWorldState() {
  if (state.worldStateManager) {
    state.worldStateManager.saveWorldState(state, state.mapId);
  } else {
    saveWorldState();
  }
}

function ensureItemObject(itemId) {
  if (!itemId) return null;

  const existing = state.interactiveObjects.find(o => o.objectId === itemId);
  if (existing) return existing;

  const data = state.itemCatalog?.[itemId];
  if (!data) return null;

  const tileW = state.mapData?.tilewidth || 32;
  const tileH = state.mapData?.tileheight || 32;

  const itemObject = {
    id: data.id ?? Date.now(),
    objectId: itemId,
    name: data.name,
    type: data.type,
    gid: data.gid,
    width: data.width || tileW,
    height: data.height || tileH,
    x: 0,
    y: 0,
    items: [],
    removable: true,
    interactable: true,
    parentObject: null,
    visible: false,
    properties: data.properties || []
  };

  state.interactiveObjects.push(itemObject);
  return itemObject;
}

function ensureRuntimeMapObject(itemObject, position) {
  if (!state.mapData?.layers) return;

  const layer = state.mapData.layers.find(l =>
    l.type === 'objectgroup' &&
    (l.name === 'Gegenstaende' || l.name === 'Objects')
  );
  if (!layer) return;

  if (!layer.objects) {
    layer.objects = [];
  }

  if (!itemObject.id) {
    itemObject.id = Date.now();
  }

  const existing = layer.objects.find(o => o.id === itemObject.id);
  if (existing) {
    existing.x = position.x;
    existing.y = position.y + (itemObject.height || 0);
    return;
  }

  layer.objects.push({
    id: itemObject.id,
    gid: itemObject.gid,
    width: itemObject.width || state.mapData.tilewidth || 32,
    height: itemObject.height || state.mapData.tileheight || 32,
    x: position.x,
    y: position.y + (itemObject.height || 0),
    name: itemObject.name,
    type: itemObject.type,
    visible: true,
    rotation: 0,
    properties: itemObject.properties || []
  });
}

export function moveItem({ itemId, from, to, fromContainer, toContainer, position }) {
  const itemObject = ensureItemObject(itemId);
  if (!itemObject) {
    console.warn('[moveItem] Item not found:', itemId);
    return null;
  }

  if (state.itemCatalog && itemObject.objectId) {
    const existing = state.itemCatalog[itemObject.objectId] || {};
    state.itemCatalog[itemObject.objectId] = {
      id: existing.id ?? itemObject.id,
      name: existing.name ?? itemObject.name,
      objectId: itemObject.objectId,
      type: existing.type ?? itemObject.type,
      gid: existing.gid ?? itemObject.gid,
      width: existing.width ?? itemObject.width,
      height: existing.height ?? itemObject.height,
      properties: existing.properties ?? itemObject.properties
    };
  }

  if (fromContainer) {
    removeItemFromContainer(fromContainer, itemId);
  }

  if (from === 'inventory') {
    const invIndex = state.inventory.indexOf(itemId);
    if (invIndex !== -1) {
      state.inventory.splice(invIndex, 1);
    }
    persistWorldState();
  }

  if (to === 'inventory') {
    itemObject.visible = false;
    itemObject.parentObject = null;
    if (!state.inventory.includes(itemId)) {
      state.inventory.push(itemId);
    }
    persistWorldState();
    rebuildInteractiveGrid();
    return itemObject;
  }

  if (toContainer) {
    addItemToContainer(toContainer, itemId);
    itemObject.parentObject = toContainer.objectId || toContainer.name || null;
    itemObject.visible = true;
    itemObject.showTexture = true;

    const itemW = itemObject.width || state.mapData?.tilewidth || 32;
    const itemH = itemObject.height || state.mapData?.tileheight || 32;
    itemObject.x = toContainer.x + toContainer.width / 2 - itemW / 2;
    itemObject.y = toContainer.y + toContainer.height / 2 - itemH / 2;

    // Special case: Teller becomes a container when placed on furniture
    if (itemObject.objectId === 'kitchen_plate_01' && !itemObject.items) {
      itemObject.items = [];

      // Add items property to object
      const itemsProp = {
        name: 'items',
        type: 'string',
        value: '[]'
      };

      if (!itemObject.properties) {
        itemObject.properties = [];
      }

      if (!itemObject.properties.find(p => p.name === 'items')) {
        itemObject.properties.push(itemsProp);
      }

      console.log('[moveItem] Teller is now a container!');
    }

    persistWorldState();
    rebuildInteractiveGrid();
    return itemObject;
  }

  if (to === 'world' && position) {
    itemObject.parentObject = null;
    itemObject.visible = true;
    itemObject.showTexture = true;
    itemObject.x = position.x;
    itemObject.y = position.y;
    ensureRuntimeMapObject(itemObject, position);
    persistWorldState();
    rebuildInteractiveGrid();
    return itemObject;
  }

  return null;
}
