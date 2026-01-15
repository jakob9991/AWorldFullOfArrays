const SAVE_SLOTS_KEY = 'saveSlots';
const ACTIVE_SLOT_KEY = 'activeSaveSlot';
const MAX_SLOTS = 3;

export const SaveManager = {
  getSlots() {
    const stored = localStorage.getItem(SAVE_SLOTS_KEY);
    if (!stored) return [];
    try {
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      console.error('[SaveManager] Failed to parse save slots:', err);
      return [];
    }
  },

  saveSlots(slots) {
    localStorage.setItem(SAVE_SLOTS_KEY, JSON.stringify(slots));
  },

  getActiveSlotId() {
    return localStorage.getItem(ACTIVE_SLOT_KEY);
  },

  setActiveSlotId(slotId) {
    if (!slotId) return;
    localStorage.setItem(ACTIVE_SLOT_KEY, slotId);
  },

  getActiveSlot() {
    const slotId = this.getActiveSlotId();
    if (!slotId) return null;
    return this.getSlots().find(slot => slot.id === slotId) || null;
  },

  hasAnySlot() {
    return this.getSlots().length > 0;
  },

  createSlot({ name } = {}) {
    const slots = this.getSlots();
    if (slots.length >= MAX_SLOTS) {
      return null;
    }

    const id = `slot_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const slotName = name || `Abenteuer ${slots.length + 1}`;
    const now = Date.now();
    const slot = { id, name: slotName, createdAt: now, updatedAt: now };

    slots.push(slot);
    this.saveSlots(slots);
    this.setActiveSlotId(id);
    return slot;
  },

  touchSlot(slotId) {
    if (!slotId) return;
    const slots = this.getSlots();
    const index = slots.findIndex(slot => slot.id === slotId);
    if (index === -1) return;
    slots[index] = { ...slots[index], updatedAt: Date.now() };
    this.saveSlots(slots);
  },

  ensureActiveSlot() {
    let slotId = this.getActiveSlotId();
    if (slotId) return slotId;
    const slots = this.getSlots();
    if (slots.length > 0) {
      this.setActiveSlotId(slots[0].id);
      return slots[0].id;
    }
    const slot = this.createSlot();
    return slot ? slot.id : null;
  },

  getStoragePrefix() {
    const slotId = this.getActiveSlotId();
    if (!slotId) return '';
    return `${slotId}__`;
  },

  scopedKey(key) {
    return `${this.getStoragePrefix()}${key}`;
  },

  getStoragePrefixForSlot(slotId) {
    return slotId ? `${slotId}__` : '';
  },

  scopedKeyForSlot(slotId, key) {
    return `${this.getStoragePrefixForSlot(slotId)}${key}`;
  },

  deleteSlot(slotId) {
    if (!slotId) return;
    const slots = this.getSlots();
    const nextSlots = slots.filter(slot => slot.id !== slotId);
    this.saveSlots(nextSlots);

    const prefix = this.getStoragePrefixForSlot(slotId);
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        localStorage.removeItem(key);
      }
    }

    const active = this.getActiveSlotId();
    if (active === slotId) {
      if (nextSlots.length > 0) {
        this.setActiveSlotId(nextSlots[0].id);
      } else {
        localStorage.removeItem(ACTIVE_SLOT_KEY);
      }
    }
  }
};
