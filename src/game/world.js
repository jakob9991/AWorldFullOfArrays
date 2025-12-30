// src/game/world.js
import Character from '../entities/Character.js';
import CameraManager from './CameraManager.js';
import QuestManager from './QuestManager.js';
import DialogueManager from './DialogueManager.js';
import { state } from './world/state.js';
import { loadTilesetImages, loadCollisionRects, loadInteractiveObjects } from './world/mapLoader.js';
import { renderLayers, drawCollisionBoxes } from './world/rendering.js';
import {
  getObjectInFront as getObjectInFrontInternal,
  handleInteraction,
  updateArrayPanelIfNeeded,
  placeFirstInventoryItem,
  drawObjectTooltips
} from './world/interaction.js';

// Scale Multiplier 
export const SCALE = 1.5;

// Config
const mapFile = '/maps/Haus.tmj';

// Layer-Konfiguration
const layerConfig = {
  'Floor': { visible: true, collision: false },
  'Walls': { visible: true, collision: false },
  'Moebel': { visible: true, collision: false },
  'Gegenstaende': { visible: true, collision: false },
  'Roof': { visible: true, collision: false },
  'Collision': { visible: false, collision: true },
};

export async function initWorld(canvasElement) {
  state.canvas = canvasElement;
  state.ctx = canvasElement.getContext('2d');

  // Map laden
  const response = await fetch(mapFile);
  state.mapData = await response.json();

  let maxWidth = state.mapData.width * state.mapData.tilewidth;
  let maxHeight = state.mapData.height * state.mapData.tileheight;


 
  // Canvas Fullscreen
  state.canvas.width = window.innerWidth;
  state.canvas.height = window.innerHeight;

  // Tilesets automatisch aus der Map-Datei laden
  await loadTilesetImages();

  // Kollisions-Rechtecke laden (aus Object-Layer)
  loadCollisionRects();

  // Interaktive Objekte laden
  loadInteractiveObjects();

  // Spawn Charakter in der Mitte der Map (in echten Pixel-Koordinaten)
  const spawnX = 100;
  const spawnY = 100;
  state.adam = new Character(spawnX, spawnY);

  // Kamera initialisieren
  state.camera = new CameraManager(state.canvas, maxWidth, maxHeight);

  // DialogueManager initialisieren
  state.dialogueManager = new DialogueManager();
  window.dialogueManager = state.dialogueManager; // Global f\u00fcr QuestManager

  // QuestManager initialisieren
  state.questManager = new QuestManager();
  window.questManager = state.questManager; // Global f\u00fcr Code-Editor und Dialogue-Manager

  // Lade Quests f\u00fcr die aktuelle Map
  const mapId = mapFile.split('/').pop().replace('.tmj', ''); // z.B. "schlafzimmer"

  // Warte bis sowohl Quests als auch Dialogues geladen sind
  await Promise.all([
    state.questManager.loadQuests(mapId),
    state.dialogueManager.loadDialogues()
  ]);

  // Starte Auto-Start Quests
  const autoStartQuests = state.questManager.quests.filter(q => q.autoStart);
  if (autoStartQuests.length > 0) {
    state.questManager.startQuest(autoStartQuests[0].id);
  }

  setupKeyboard();
  setupResize();
  // Initiales Panel-Rendering
  updateArrayPanelIfNeeded(true);
  gameLoop();
}

function setupResize() {
  window.addEventListener('resize', () => {
    state.canvas.width = window.innerWidth;
    state.canvas.height = window.innerHeight;

    if (state.camera) {
      state.camera.viewportWidth = window.innerWidth;
      state.camera.viewportHeight = window.innerHeight;
    }
  });
}

export function setEditorFocused(value) {
  state.isEditorFocused = value;
}

export function getWorldState() {
  return {
    canvas: state.canvas,
    ctx: state.ctx,
    mapData: state.mapData,
    adam: state.adam,
    keys: state.keys,
    collisionRects: state.collisionRects,
    interactiveObjects: state.interactiveObjects
  };
}

// Pr\u00fcft ob eine Position mit einem Kollisions-Rechteck kollidiert
export function checkWallCollision(x, y, width, height) {
  for (const rect of state.collisionRects) {
    // AABB Collision Check
    if (x < rect.x + rect.width &&
      x + width > rect.x &&
      y < rect.y + rect.height &&
      y + height > rect.y) {

      return true;
    }
  }
  return false;
}

export function getObjectInFront(x, y, width, height, direction) {
  return getObjectInFrontInternal(x, y, width, height, direction);
}

function setupKeyboard() {
  let lastEnterTime = 0;
  const doubleEnterWindow = 350; // ms

  window.addEventListener('keydown', (e) => {
    state.keys[e.key] = true;

    // E oder Enter f�r Interaktion mit Objekten
    if ((e.key === 'e' || e.key === 'E' || e.key === 'Enter') && !state.isEditorFocused) {
      const now = Date.now();
      const isDoubleEnter = e.key === 'Enter' && (now - lastEnterTime < doubleEnterWindow);
      lastEnterTime = now;

      if (isDoubleEnter) {
        placeFirstInventoryItem();
        return;
      }

      handleInteraction();
    }
  });
  window.addEventListener('keyup', (e) => {
    state.keys[e.key] = false;
  });
}

function gameLoop() {
  if (!state.mapData || !state.camera) return;

  state.ctx.clearRect(0, 0, state.canvas.width, state.canvas.height);

  // Kamera folgt dem Spieler
  if (state.adam) {
    state.camera.follow(state.adam.x, state.adam.y, state.adam.width, state.adam.height);
  }

  // Kamera-Transformation anwenden
  state.camera.apply(state.ctx);

  renderLayers(layerConfig, state.camera);

  if (state.adam) {
    if (!state.isEditorFocused) {
      state.adam.update(state.keys);
    }
    state.adam.draw(state.ctx);

    // Array-Panel nur bei Bewegung/Blickrichtungswechsel aktualisieren
    updateArrayPanelIfNeeded();

    // Tooltips f\u00fcr nahe Objekte zeichnen
    drawObjectTooltips();
  }

  // Kollisionsobjekte rot umranden (Debug)
  drawCollisionBoxes(SCALE);

  // Kamera-Transformation zur\u00fccksetzen
  state.camera.reset(state.ctx);

  requestAnimationFrame(gameLoop);
}


