// Zentrale Datenhaltung f\u00fcr die Welt
export const state = {
  canvas: null,
  ctx: null,
  mapData: null,
  adam: null,
  camera: null,
  questManager: null,
  dialogueManager: null,
  roomManager: null,
  doorSystem: null,
  codeEditor: null,
  uiControls: null,
  keys: {},
  loadedImages: [],
  tilesetData: [],
  isEditorFocused: false,
  interactiveObjects: [],
  inventory: [],
  collisionRects: [],
  placedItems: [], // Items die auf Drop-Zonen platziert wurden
  lastArrayPanelX: null,
  lastArrayPanelY: null,
  lastArrayPanelDirection: null,

};

export function resetArrayPanelCache() {
  state.lastArrayPanelX = null;
  state.lastArrayPanelY = null;
  state.lastArrayPanelDirection = null;
}
