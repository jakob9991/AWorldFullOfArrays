import { checkWallCollision } from "../utils/collision.js";
import { SCALE } from "../constants/scale.js";
import { state } from "../state/state.js";
import { getPlayerDropZone } from "../../features/quests/interaction/dropZones.js";
import { updateArrayPanelIfNeeded } from "../../features/items/interaction/index.js";
import { moveItem } from "../../features/items/systems/moveItem.js";
export default class Character {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.width = 25;
    this.height = 50; // Visuelle Höhe (für Rendering)
    this.hitboxHeight = 15; // Nur die Füße für Kollision
    this.hitboxOffsetY = 35; // Verschiebung der Hitbox nach unten
    this.speed = 120; // Pixels per second (previously 2 pixels per frame @ 60fps = 120px/s)
    this.direction = 3;

    // --- BILDER LADEN ---
    this.loaded = false;
    this.idleImage = new Image();
    this.idleImage.src = 'src/assets/characters/Adam_idle_16x16.png';
    this.runImage = new Image();
    this.runImage.src = 'src/assets/characters/Adam_run_16x16.png';

    // Warten bis beide Bilder geladen sind
    let imagesLoaded = 0;
    this._imageLoadHandler = () => {
      imagesLoaded++;

      if (imagesLoaded === 2) this.loaded = true;
    };
    this.idleImage.onload = this._imageLoadHandler;
    this.runImage.onload = this._imageLoadHandler;

    // Error handlers to prevent leaks
    this.idleImage.onerror = this._imageLoadHandler;
    this.runImage.onerror = this._imageLoadHandler;

    // --- ANIMATION ---
    this.isMoving = false;
    this.currentFrame = 0;
    this.frameTimer = 0;
    this.frameSpeed = 0.12; // Seconds per frame (previously 7 frames @ 60fps ≈ 0.12s)
    this.framesPerDirection = 6;
  }

  update(keys, deltaTime = 1/60) {
    this.isMoving = false;

    // Velocity berechnen basierend auf Tasteneingabe (deltaTime-basiert)
    let velocityX = 0;
    let velocityY = 0;

    if (keys['w']) { velocityY = -this.speed * deltaTime; this.direction = 1; this.isMoving = true; }
    if (keys['s']) { velocityY = this.speed * deltaTime; this.direction = 3; this.isMoving = true; }
    if (keys['a']) { velocityX = -this.speed * deltaTime; this.direction = 2; this.isMoving = true; }
    if (keys['d']) { velocityX = this.speed * deltaTime; this.direction = 0; this.isMoving = true; }

    // Neue Position berechnen
    const newX = this.x + velocityX;
    const newY = this.y + velocityY;

    // Kollisionsprüfung - X und Y separat prüfen für besseres Sliding
    // Nutze nur die Füße für Kollision (hitboxOffsetY + hitboxHeight)
    if (!checkWallCollision(newX, this.y + this.hitboxOffsetY, this.width, this.hitboxHeight)) {
      this.x = newX;
    }
    if (!checkWallCollision(this.x, newY + this.hitboxOffsetY, this.width, this.hitboxHeight)) {
      this.y = newY;
    }

    // Animation berechnen (deltaTime-basiert)
    if (this.isMoving) {
      this.frameTimer += deltaTime;
      if (this.frameTimer >= this.frameSpeed) {
        this.frameTimer -= this.frameSpeed; // Subtract instead of reset to maintain accuracy
        this.currentFrame++;
        if (this.currentFrame >= this.framesPerDirection) {
          this.currentFrame = 0;
        }
      }
    } else {
      this.currentFrame = 0;
      this.frameTimer = 0;
    }

    // Prüfe ob Spieler auf Drop-Zone steht (automatisches Ablegen)
    this.checkDropZonePlacement();
  }

  checkDropZonePlacement() {
    if (!state.questManager || !state.currentDropZones || state.currentDropZones.length === 0) return;

    const currentPhase = state.questManager.getCurrentPhase();
    if (!currentPhase || currentPhase.type !== 'place_item') return;

    const dropZone = getPlayerDropZone(state.currentDropZones);
    if (!dropZone) return;

    // Spieler steht auf einer Drop-Zone - prüfe ob er das richtige Item hat
    const requiredItemIndex = state.inventory.indexOf(currentPhase.objectId);
    if (requiredItemIndex === -1) return;

    // Item gefunden! Entferne es aus dem Inventar
    const itemId = state.inventory[requiredItemIndex];
    state.inventory.splice(requiredItemIndex, 1);

    const itemData = state.itemCatalog?.[itemId];
    if (!itemData) {
      console.warn('[Character] Item data not found for:', itemId);
      state.inventory.unshift(itemId);
      return;
    }


    // Platziere das Item visuell in der Welt (normales Item-Rendering)
    const itemW = itemData.width || state.mapData.tilewidth;
    const itemH = itemData.height || state.mapData.tileheight;
    moveItem({
      itemId,
      from: 'inventory',
      to: 'world',
      position: {
        x: dropZone.x,
        y: dropZone.y + dropZone.height - itemH
      }
    });

    if (!state.placedItems.includes(itemId)) {
      state.placedItems.push(itemId);
    }

    if (state.worldStateManager) {
      state.worldStateManager.saveWorldState(state, state.mapId);
    }


    // Benachrichtige QuestManager
    state.questManager.onPlaceItem(itemId);

    // Array Panel aktualisieren
    updateArrayPanelIfNeeded(true);
  }

  draw(ctx) {
    if (!this.loaded) return;

    const frameWidth = 16;
    const frameHeight = 32;

    let imgToDraw;
    let srcX = 0;
    let srcY = 0;

    if (this.isMoving) {
      imgToDraw = this.runImage;
      const totalFrameIndex =
        (this.direction * this.framesPerDirection) + this.currentFrame;
      srcX = totalFrameIndex * frameWidth;
    } else {
      imgToDraw = this.idleImage;
      srcX = this.direction * frameWidth;
    }

    ctx.drawImage(
      imgToDraw,
      srcX, srcY, frameWidth, frameHeight,
      this.x, this.y, this.width, this.height
    );

    // Debug: Hitbox visualisieren (nur die Füße)
    ctx.strokeStyle = 'lime';
    ctx.lineWidth = 2 / SCALE; // Anpassen an die Kamera-Skalierung
    ctx.strokeRect(
      this.x,
      this.y + this.hitboxOffsetY,
      this.width,
      this.hitboxHeight
    );
  }

  dispose() {
    // Clean up image event handlers
    if (this.idleImage) {
      this.idleImage.onload = null;
      this.idleImage.onerror = null;
      this.idleImage.src = '';
    }

    if (this.runImage) {
      this.runImage.onload = null;
      this.runImage.onerror = null;
      this.runImage.src = '';
    }

    this._imageLoadHandler = null;
    console.log('[Character] Disposed');
  }
}
