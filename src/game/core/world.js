// src/game/world.js
import Character from './actors/Character.js';
import CameraManager from './systems/CameraManager.js';
import QuestManager from '../features/quests/state/QuestManager.js';
import DialogueManager from '../features/dialogue/state/DialogueManager.js';
import { RoomManager } from '../features/rooms/state/RoomManager.js';
import { DoorSystem } from '../features/rooms/systems/DoorSystem.js';
import { state } from './state/state.js';
import { loadTilesetImages, loadCollisionRects, loadInteractiveObjects, loadDoors } from '../features/world/systems/mapLoader.js';
import { updateArrayPanelIfNeeded } from '../features/items/interaction/index.js';
import { setupKeyboard } from './input/setupKeyboard.js';
import { setupResize } from './utils/resize.js';
import { startGameLoop } from '../features/world/render/gameLoop.js';
import { gameConfig } from './config/gameConfig.js';
import { InventoryUI } from '../../ui/InventoryUI.js';
import { FurnitureCodeManager } from '../features/code/systems/FurnitureCodeManager.js';
import { loadWorldState, applyWorldState } from './state/worldStateStorage.js';
import { ObjectIndex } from './state/objectIndexing.js';
import { rebuildInteractiveGrid } from './utils/spatialIndex.js';
import { SaveManager } from './state/SaveManager.js';
import { RoomConfig, LevelQuestMapping } from '../features/rooms/config/RoomConfig.js';
import { SceneTransition } from '../SceneTransition.js';

function getSpawnPosition(levelIndex) {
  const spawnRoomId = LevelQuestMapping[levelIndex];
  const spawnRoom = spawnRoomId ? RoomConfig.getRoom(spawnRoomId) : null;
  if (spawnRoom && spawnRoom.position) {
    return spawnRoom.position;
  }
  console.log("Spawning ", gameConfig.spawn)
  return gameConfig.spawn;
}

function logMapLayerSummary(mapData) {
  if (!mapData || !Array.isArray(mapData.layers)) {
    console.log('[World] Map layers: none');
    return;
  }

  const parts = mapData.layers.map((layer) => {
    const name = layer.name || 'unnamed';
    if (layer.type === 'group') {
      const children = (layer.layers || []).map((child) => {
        const childName = child.name || 'unnamed';
        const flags = [];
        if (child.data) flags.push('data');
        if (child.objects) flags.push('objects');
        const suffix = flags.length ? `,${flags.join('|')}` : '';
        return `${childName}(${child.type}${suffix})`;
      });
      return `${name}(group)[${children.join(', ')}]`;
    }

    const flags = [];
    if (layer.data) flags.push('data');
    if (layer.objects) flags.push('objects');
    const suffix = flags.length ? `,${flags.join('|')}` : '';
    return `${name}(${layer.type}${suffix})`;
  });

  console.log('[World] Map layers:', parts.join(' | '));
}

export async function initWorld(canvasElement) {
  state.canvas = canvasElement;
  state.ctx = canvasElement.getContext('2d');
  state.ctx.imageSmoothingEnabled = false;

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

  logMapLayerSummary(state.mapData);

  let maxWidth = state.mapData.width * state.mapData.tilewidth;
  let maxHeight = state.mapData.height * state.mapData.tileheight;

  state.canvas.width = window.innerWidth;
  state.canvas.height = window.innerHeight;
  state.ctx.imageSmoothingEnabled = false;

  await loadTilesetImages();

  const mapIdForState = gameConfig.mapFile.split('/').pop().replace('.tmj', '');
  state.mapId = mapIdForState;
  

  state.roomManager = new RoomManager();
  const storedLevel = localStorage.getItem(SaveManager.scopedKey('levelIndex'));
  const levelIndex = Number.parseInt(storedLevel || '1', 10);
  if (Number.isFinite(levelIndex) && levelIndex > 1) {
    state.roomManager.unlockRoomByLevel(levelIndex);
  }

  loadCollisionRects();

  loadInteractiveObjects();

  // Initialize object index for fast O(1) lookups
  state.objectIndex = new ObjectIndex();
  state.objectIndex.rebuild(state.interactiveObjects);

  // Load and apply saved world state (inventory, collected items, etc.)
  const savedWorldState = state.worldStateManager?.loadWorldState(state.mapId) || loadWorldState();
  if (savedWorldState) {
    if (state.worldStateManager) {
      state.worldStateManager.applyWorldState(state, savedWorldState);
    } else {
      applyWorldState(savedWorldState);
    }
  }

  rebuildInteractiveGrid();

  state.doorSystem = new DoorSystem(state.roomManager);

  loadDoors();

  const spawnPosition = getSpawnPosition(levelIndex);
  console.log("hre", spawnPosition)
  state.adam = new Character(spawnPosition.x, spawnPosition.y);

  state.camera = new CameraManager(state.canvas, maxWidth, maxHeight);
  if (state.adam) {
    state.camera.follow(state.adam.x, state.adam.y, state.adam.width, state.adam.height);
    state.camera.x = state.camera.targetX;
    state.camera.y = state.camera.targetY;
  }

  state.dialogueManager = new DialogueManager();
  if (state.settingsManager) {
    state.dialogueManager.setTypingSpeedMs(state.settingsManager.getTypingSpeedMs());
    state.dialogueManager.setAutoAdvanceDialogue(state.settingsManager.getState().autoAdvanceDialogue);
  }

  state.questManager = new QuestManager();

  // Initialize inventory UI
  state.inventoryUI = new InventoryUI('inventory-panel');

  // Initialize furniture code manager
  state.furnitureCodeManager = new FurnitureCodeManager(state);

  const mapId = gameConfig.mapFile.split('/').pop().replace('.tmj', '');

  const questLevelIndex = state.questManager.levelIndex;

  try {
    await state.dialogueManager.loadDialogues(questLevelIndex);
  } catch (error) {
    console.error(`[World] Failed to load dialogues for level ${questLevelIndex}:`, error);
    throw new Error(`Failed to load dialogues: ${error.message}`);
  }

  try {
    await state.questManager.loadQuests(mapId);
  } catch (error) {
    console.error(`[World] Failed to load quests for map ${mapId}:`, error);
    throw new Error(`Failed to load quests: ${error.message}`);
  }

  setupKeyboard();
  setupResize();
  updateArrayPanelIfNeeded(true);

  // Update inventory UI with initial items
  if (state.inventoryUI) {
    state.inventoryUI.updateItems(state.inventory || [], state.itemCatalog || {});
  }

  // Setup inventory toggle button
  setupInventoryToggle();

  // Inventory should be visible by default
  state.uiControls?.openInventory?.();

  if (!state.sceneTransition) {
    state.sceneTransition = new SceneTransition();
  }
 state.sceneTransition.start('curtains', 0.01, 120);

  startGameLoop();
}

/**
 * Setup inventory toggle button
 */
function setupInventoryToggle() {
  const toggleBtn = document.getElementById('inventory-toggle-btn-nav');
  const inventoryPanel = document.getElementById('inventory-panel');

  if (!toggleBtn || !inventoryPanel) {
    console.warn('[World] Inventory toggle button or panel not found');
    return;
  }

  // Toggle inventory visibility
  toggleBtn.addEventListener('click', () => {
    if (state.uiControls?.toggleInventory) {
      state.uiControls.toggleInventory();
    } else {
      inventoryPanel.classList.toggle('hidden');
      toggleBtn.classList.toggle('active');
    }
  });

  // Keyboard shortcut: I key
  document.addEventListener('keydown', (e) => {
    if (state.isEditorFocused) return; // Don't toggle if editor is focused

    if (e.key === 'i' || e.key === 'I') {
      e.preventDefault();
      if (state.uiControls?.toggleInventory) {
        state.uiControls.toggleInventory();
      } else {
        inventoryPanel.classList.toggle('hidden');
        toggleBtn.classList.toggle('active');
      }
    }
  });

  console.log('[World] Inventory toggle setup complete');
}

export function setEditorFocused(value) {
  state.isEditorFocused = value;
}
