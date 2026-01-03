// src/game/world.js
import Character from '../entities/Character.js';
import CameraManager from './managers/CameraManager.js';
import QuestManager from './managers/QuestManager.js';
import DialogueManager from './managers/DialogueManager.js';
import { RoomManager } from './managers/RoomManager.js';
import { DoorSystem } from './managers/DoorSystem.js';
import { state } from './state/state.js';
import { loadTilesetImages, loadCollisionRects, loadInteractiveObjects, loadDoors } from './world/mapLoader.js';
import { updateArrayPanelIfNeeded } from './world/interaction/index.js';
import { setupKeyboard } from './input/setupKeyboard.js';
import { setupResize } from './utils/resize.js';
import { startGameLoop } from './world/gameLoop.js';
import { gameConfig } from './config/gameConfig.js';
import { layerConfig } from './config/layerConfig.js';

export async function initWorld(canvasElement) {
  state.canvas = canvasElement;
  state.ctx = canvasElement.getContext('2d');

  // Map laden
  const response = await fetch(gameConfig.mapFile);

  if (!response.ok) {
    throw new Error(`Failed to load map: ${response.status} ${response.statusText} - ${gameConfig.mapFile}`);
  }

  const text = await response.text();

  try {
    state.mapData = JSON.parse(text);
  } catch (e) {
    console.error('[World] JSON Parse Error:', e);
    console.error('[World] Response was:', text.substring(0, 500));
    throw new Error(`Invalid JSON in map file: ${gameConfig.mapFile}`);
  }

  let maxWidth = state.mapData.width * state.mapData.tilewidth;
  let maxHeight = state.mapData.height * state.mapData.tileheight;

  // Canvas Fullscreen
  state.canvas.width = window.innerWidth;
  state.canvas.height = window.innerHeight;

  // Tilesets automatisch aus der Map-Datei laden
  await loadTilesetImages();

  // MapId setzen (für per-Map Persistenz)
  const mapIdForState = gameConfig.mapFile.split('/').pop().replace('.tmj', '');
  state.mapId = mapIdForState;

  // RoomManager initialisieren (MUSS VOR loadCollisionRects/loadInteractiveObjects sein!)
  state.roomManager = new RoomManager();

  // Kollisions-Rechtecke laden (aus Object-Layer) - NACH RoomManager!
  loadCollisionRects();

  // Interaktive Objekte laden - NACH RoomManager!
  loadInteractiveObjects();

  // Persistenten Weltzustand anwenden (Inventar, eingesammelte Items, platzierte Items)
  if (state.worldStateManager) {
    const worldState = state.worldStateManager.loadWorldState(mapIdForState);
    state.worldStateManager.applyWorldState(state, worldState);
  }

  // DoorSystem initialisieren
  state.doorSystem = new DoorSystem(state.roomManager);

  // Türen laden
  loadDoors();

  // Spawn Charakter in der Mitte der Map (in echten Pixel-Koordinaten)
  state.adam = new Character(gameConfig.spawn.x, gameConfig.spawn.y);

  // Kamera initialisieren
  state.camera = new CameraManager(state.canvas, maxWidth, maxHeight);

  // DialogueManager initialisieren
  state.dialogueManager = new DialogueManager();

  // QuestManager initialisieren
  state.questManager = new QuestManager();

  // Lade Quests für die aktuelle Map
  const mapId = gameConfig.mapFile.split('/').pop().replace('.tmj', '');

  // WICHTIG: Dialogues ZUERST laden, dann Quests
  // (da loadQuests bereits executeCurrentPhase aufruft, das Dialoge benötigt)
  const levelIndex = state.questManager.levelIndex;
  await state.dialogueManager.loadDialogues(levelIndex);
  await state.questManager.loadQuests(mapId);

  setupKeyboard();
  setupResize();
  // Initiales Panel-Rendering
  updateArrayPanelIfNeeded(true);
  startGameLoop(layerConfig);
}

export function setEditorFocused(value) {
  state.isEditorFocused = value;
}
