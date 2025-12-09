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

// Scale Multiplier - erh\u00f6ht die Darstellungsgr\u00f6\u00dfe von allem
export const SCALE = 2; // Erh\u00f6he dies f\u00fcr gr\u00f6\u00dfere Darstellung (z.B. 1.5, 2, 2.5, 3)

// Config
const mapFile = '/maps/schlafzimmer.tmj';
const tilesetFolder = '/tileset/';

// Tileset-Bilder (Reihenfolge muss zu firstgid in TMJ passen!)
const tilesetImages = [
  { file: 'boden_waende.png', columns: 17, tileWidth: 32, tileHeight: 32 },
  { file: 'interiors_2.png', columns: 8, tileWidth: 32, tileHeight: 32 },
  { file: 'interiors.png', columns: 16, tileWidth: 32, tileHeight: 32 },
];

// Layer-Konfiguration
const layerConfig = {
  'Floor': { visible: true, collision: false },
  'Walls': { visible: true, collision: false },
  'M\u00f6bel': { visible: true, collision: false },
  'Gegenst\u00e4nde': { visible: true, collision: false },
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

  // Pr\u00fcfe alle Object-Layer, ob Objekte \u00fcber die Map hinausgehen
  state.mapData.layers.forEach(layer => {
    if (layer.type === 'objectgroup' && layer.objects) {
      layer.objects.forEach(obj => {
        const objRight = obj.x + (obj.width || 0);
        const objBottom = obj.y;

        if (objRight > maxWidth) maxWidth = objRight;
        if (objBottom > maxHeight) maxHeight = objBottom;
      });
    }
  });
 
  const viewportWidth = Math.min(640, maxWidth * SCALE * 0.7);
  const viewportHeight = Math.min(480, maxHeight * SCALE * 0.7);
  state.canvas.width = viewportWidth;
  state.canvas.height = viewportHeight;

  await loadTilesetImages(tilesetImages, tilesetFolder);

  // Kollisions-Rechtecke laden (aus Object-Layer)
  loadCollisionRects();

  // Interaktive Objekte laden
  loadInteractiveObjects();

  state.adam = new Character(200, 200);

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
  // Initiales Panel-Rendering
  updateArrayPanelIfNeeded(true);
  gameLoop();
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

    // E oder Enter für Interaktion mit Objekten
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


