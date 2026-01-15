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
  sceneTransition: null,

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
  objectIndex: null, // Fast O(1) lookup for objects (ObjectIndex instance)
  interactiveGrid: null,
  collisionGrid: null,
  spatialCellSize: 128,
  inventory: [], // objectId array
  itemCatalog: {}, // objectId -> { name, objectId, ... } für Anzeige/Lookup nach Reload
  collisionRects: [],
  placedItems: [], // objectId array for items placed on drop-zones
  currentDropZones: null, // Legacy collision-based drop zones
  dropZones: [], // NEW: Array-based drop zones (DropZoneArray instances)
  lastArrayPanelX: null,
  lastArrayPanelY: null,
  lastArrayPanelDirection: null,
  lastCodeContextVersion: null,
  isPaused: false,


  furnitureCodeStorage: new Map(),  // furnitureId → {code, variables, timestamp}
  furnitureCodeManager: null,  // FurnitureCodeManager instance
  activeFurniture: null,  // {furnitureId, variables} - always single furniture
  previousActiveFurniture: null,  // {furnitureId, variables} - always single furniture

  nearbyFurniture: [],  // Array of furnitureIds within scan radius

};

export function resetArrayPanelCache() {
  state.lastArrayPanelX = null;
  state.lastArrayPanelY = null;
  state.lastArrayPanelDirection = null;
}
