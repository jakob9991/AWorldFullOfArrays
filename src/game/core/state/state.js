// Zentrale Datenhaltung f\u00fcr die Welt
export const state = {
  canvas: null,
  ctx: null,
  mapData: null,
  mapId: null,
  adam: null,
  camera: null,
  questManager: null,
  dialogueManager: null,

  roomManager: null,
  doorSystem: null,
  codeEditor: null,
  codeContext: null,
  inventoryUI: null, // Visual inventory UI component
  uiControls: null,
  uiQuestLog: null,
  keys: {},
  loadedImages: [],
  tilesetData: [],
  isEditorFocused: false,
  interactiveObjects: [],
  inventory: [], // objectId array
  itemCatalog: {}, // objectId -> { name, objectId, ... } für Anzeige/Lookup nach Reload
  collisionRects: [],
  placedItems: [], // objectId array for items placed on drop-zones
  currentDropZones: null, // Legacy collision-based drop zones
  dropZones: [], // NEW: Array-based drop zones (DropZoneArray instances)
  lastArrayPanelX: null,
  lastArrayPanelY: null,
  lastArrayPanelDirection: null,

  // NEW: Per-furniture code storage
  furnitureCodeStorage: new Map(),  // furnitureId → {code, variables, timestamp}
  furnitureCodeManager: null,  // FurnitureCodeManager instance

  // NEW: Currently active furniture
  activeFurniture: null,  // {furnitureId, variables} or {furnitureIds: [...], variables: {...}}

  // NEW: Previously active furniture (for change detection)
  previousActiveFurniture: null,  // Same structure as activeFurniture

  // NEW: Furniture proximity tracking
  nearbyFurniture: [],  // Array of furnitureIds within scan radius

};

export function resetArrayPanelCache() {
  state.lastArrayPanelX = null;
  state.lastArrayPanelY = null;
  state.lastArrayPanelDirection = null;
}
