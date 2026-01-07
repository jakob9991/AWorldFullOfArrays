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
  currentDropZones: null,
  lastArrayPanelX: null,
  lastArrayPanelY: null,
  lastArrayPanelDirection: null,

};

export function resetArrayPanelCache() {
  state.lastArrayPanelX = null;
  state.lastArrayPanelY = null;
  state.lastArrayPanelDirection = null;
}
