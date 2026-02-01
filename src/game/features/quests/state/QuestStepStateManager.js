import { state } from '../../../core/state/state.js';
import { getItemsArray, setItemsArray } from '../../items/systems/itemHelpers.js';
import { rebuildInteractiveGrid } from '../../../core/utils/spatialIndex.js';
import { updateArrayPanelIfNeeded } from '../../items/interaction/index.js';
import { SaveManager } from '../../../core/state/SaveManager.js';

export class QuestStepStateManager {
  constructor() {
    this._phaseSnapshots = new Map();
    this._loadedFromStorage = false;
    this._loadedSlotId = null;
  }

  reset() {
    this._phaseSnapshots.clear();
    this._persistSnapshots();
  }

  saveSnapshot(questId, phaseIndex) {
    if (!questId || phaseIndex === null || phaseIndex === undefined) return;
    this._loadFromStorage();
    const key = `${questId}:${phaseIndex}`;
    if (this._phaseSnapshots.has(key)) return;
    console.log('[QuestStepState] saveSnapshot', { questId, phaseIndex });

    const containers = {};
    const itemStates = {};
    const player = state.adam
      ? { x: state.adam.x, y: state.adam.y, direction: state.adam.direction }
      : null;

    (state.interactiveObjects || []).forEach(obj => {
      if (!obj || !obj.objectId) return;

      if (obj.removable) {
        itemStates[obj.objectId] = {
          visible: obj.visible !== false,
          showTexture: obj.showTexture !== false,
          parentObject: obj.parentObject || null,
          x: obj.x,
          y: obj.y
        };
        return;
      }

      const items = getItemsArray(obj);
      if (Array.isArray(items)) {
        containers[obj.objectId] = items.slice();
      }
    });

    // Capture CheatSheet learned commands
    const learnedCommands = state.cheatSheet?.getLearnedCommands?.() || [];

    this._phaseSnapshots.set(key, {
      inventory: Array.isArray(state.inventory) ? state.inventory.slice() : [],
      placedItems: Array.isArray(state.placedItems) ? state.placedItems.slice() : [],
      containers,
      itemStates,
      player,
      learnedCommands
    });
    this._persistSnapshots();
    console.log('[QuestStepState] snapshot stored', { key, containers: Object.keys(containers).length, items: Object.keys(itemStates).length, inventory: state.inventory?.length, learnedCommands: learnedCommands.length });
  }

  restoreSnapshot(questId, phaseIndex) {
    if (!questId || phaseIndex === null || phaseIndex === undefined) return;
    this._loadFromStorage();
    const key = `${questId}:${phaseIndex}`;
    const snapshot = this._phaseSnapshots.get(key);
    console.log('[QuestStepState] restoreSnapshot', { questId, phaseIndex, found: !!snapshot });
    if (!snapshot) return;

    state.inventory = Array.isArray(snapshot.inventory) ? snapshot.inventory.slice() : [];
    state.placedItems = Array.isArray(snapshot.placedItems) ? snapshot.placedItems.slice() : [];

    if (snapshot.player && state.adam) {
      state.adam.x = snapshot.player.x;
      state.adam.y = snapshot.player.y;
      if (snapshot.player.direction !== undefined) {
        state.adam.direction = snapshot.player.direction;
      }
    }

    // Restore CheatSheet learned commands
    if (state.cheatSheet?.setLearnedCommands && Array.isArray(snapshot.learnedCommands)) {
      state.cheatSheet.setLearnedCommands(snapshot.learnedCommands);
    }

    const containerItemIds = new Set();
    const itemToContainer = new Map();
    Object.entries(snapshot.containers || {}).forEach(([containerId, items]) => {
      const container = state.objectIndex?.getByObjectId(containerId) ||
        state.interactiveObjects?.find(o => o.objectId === containerId);
      if (!container) return;
      const normalized = Array.isArray(items) ? items.slice() : [];
      setItemsArray(container, normalized);
      normalized.forEach(itemId => {
        containerItemIds.add(itemId);
        itemToContainer.set(itemId, container);
      });
    });

    Object.entries(snapshot.itemStates || {}).forEach(([itemId, itemState]) => {
      const itemObj = state.objectIndex?.getByObjectId(itemId) ||
        state.interactiveObjects?.find(o => o.objectId === itemId);
      if (!itemObj) return;

      if (containerItemIds.has(itemId)) {
        const container = itemToContainer.get(itemId);
        if (container) {
          itemObj.visible = itemState.visible !== false;
          itemObj.showTexture = itemState.showTexture !== false;
          itemObj.parentObject = container.objectId || container.name || null;
          if (itemState.x !== undefined && itemState.y !== undefined) {
            itemObj.x = itemState.x;
            itemObj.y = itemState.y;
          } else {
            const itemW = itemObj.width || state.mapData?.tilewidth || 32;
            const itemH = itemObj.height || state.mapData?.tileheight || 32;
            itemObj.x = container.x + container.width / 2 - itemW / 2;
            itemObj.y = container.y + container.height / 2 - itemH / 2;
          }
          return;
        }
      }

      if (state.inventory.includes(itemId)) {
        itemObj.visible = false;
        itemObj.parentObject = null;
        return;
      }

      itemObj.visible = itemState.visible !== false;
      itemObj.showTexture = itemState.showTexture !== false;
      itemObj.parentObject = itemState.parentObject || null;
      if (itemState.x !== undefined && itemState.y !== undefined) {
        itemObj.x = itemState.x;
        itemObj.y = itemState.y;
      }
    });

    if (Array.isArray(state.inventory)) {
      const visibleItemIds = new Set(
        Object.entries(snapshot.itemStates || {})
          .filter(([, itemState]) => itemState && itemState.visible !== false)
          .map(([itemId]) => itemId)
      );
      state.inventory = state.inventory.filter(id =>
        !containerItemIds.has(id) && !visibleItemIds.has(id)
      );
    }

    if (containerItemIds.size > 0 && Array.isArray(state.inventory)) {
      state.inventory = state.inventory.filter(id => !containerItemIds.has(id));
    }

    rebuildInteractiveGrid();
    updateArrayPanelIfNeeded(true);
    state.inventoryUI?.updateItems(state.inventory || [], state.itemCatalog || {});
    console.log('[QuestStepState] restoreSnapshot done', { inventory: state.inventory?.length, learnedCommands: snapshot.learnedCommands?.length || 0 });
  }

  restoreSnapshotForPhaseStart(questId, phaseIndex) {
    if (!questId || phaseIndex === null || phaseIndex === undefined) return;
    this._loadFromStorage();
    const previousIndex = Math.max(phaseIndex - 1, 0);
    const prevKey = `${questId}:${previousIndex}`;
    const currentKey = `${questId}:${phaseIndex}`;

    if (this._phaseSnapshots.has(prevKey)) {
      console.log('[QuestStepState] restoreSnapshotForPhaseStart using prev', { questId, phaseIndex, prevKey });
      this.restoreSnapshot(questId, previousIndex);
      return;
    }
    if (this._phaseSnapshots.has(currentKey)) {
      console.log('[QuestStepState] restoreSnapshotForPhaseStart using current', { questId, phaseIndex, currentKey });
      this.restoreSnapshot(questId, phaseIndex);
    }
  }

  hasSnapshotFor(questId) {
    if (!questId) return false;
    this._loadFromStorage();
    return Array.from(this._phaseSnapshots.keys()).some(key => key.startsWith(`${questId}:`));
  }

  _getStorageKey() {
    if (!state.mapId) return null;
    const levelIndex = state.questManager?.levelIndex || 1;
    return SaveManager.scopedKey(`questStepSnapshots_level${levelIndex}_${state.mapId}`);
  }

  _loadFromStorage() {
    const currentSlotId = SaveManager.getActiveSlotId();
    if (this._loadedFromStorage && this._loadedSlotId === currentSlotId) return;
    if (this._loadedSlotId && this._loadedSlotId !== currentSlotId) {
      this._phaseSnapshots.clear();
      this._loadedFromStorage = false;
    }
    const key = this._getStorageKey();
    if (!key) return;
    const stored = localStorage.getItem(key);
    if (!stored) {
      this._loadedFromStorage = true;
      this._loadedSlotId = currentSlotId;
      return;
    }
    try {
      const parsed = JSON.parse(stored);
      Object.entries(parsed || {}).forEach(([snapshotKey, snapshot]) => {
        if (!this._phaseSnapshots.has(snapshotKey)) {
          this._phaseSnapshots.set(snapshotKey, snapshot);
        }
      });
    } catch (error) {
      console.warn('[QuestStepState] Failed to parse stored snapshots:', error);
    }
    this._loadedFromStorage = true;
    this._loadedSlotId = currentSlotId;
  }

  _persistSnapshots() {
    const key = this._getStorageKey();
    if (!key) return;
    const payload = Object.fromEntries(this._phaseSnapshots.entries());
    try {
      localStorage.setItem(key, JSON.stringify(payload));
      SaveManager.touchSlot(SaveManager.getActiveSlotId());
    } catch (error) {
      if (error.name === 'QuotaExceededError') {
        console.warn('[QuestStepState] localStorage quota exceeded');
      } else {
        console.warn('[QuestStepState] Failed to store snapshots:', error);
      }
    }
  }
}
