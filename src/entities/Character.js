import { checkWallCollision } from "../game/utils/collision.js";
import { SCALE } from "../game/constants/scale.js";
import { state } from "../game/state/state.js";
import { getPlayerDropZone } from "../game/world/dropZones.js";
import { updateArrayPanelIfNeeded } from "../game/world/interaction/index.js";
export default class Character {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.width = 25;
    this.height = 50; // Visuelle Höhe (für Rendering)
    this.hitboxHeight = 15; // Nur die Füße für Kollision
    this.hitboxOffsetY = 35; // Verschiebung der Hitbox nach unten
    this.speed = 2;
    this.direction = 3;

    // --- BILDER LADEN ---
    this.loaded = false;
    this.idleImage = new Image();
    this.idleImage.src = 'src/assets/characters/Adam_idle_16x16.png';
    this.runImage = new Image();
    this.runImage.src = 'src/assets/characters/Adam_run_16x16.png';

    // Warten bis beide Bilder geladen sind
    let imagesLoaded = 0;
    const onImageLoad = () => {
      imagesLoaded++;
   
      if (imagesLoaded === 2) this.loaded = true;
    };
    this.idleImage.onload = onImageLoad;
    this.runImage.onload = onImageLoad;

    // --- ANIMATION ---
    this.isMoving = false;
    this.currentFrame = 0;
    this.frameTimer = 0;
    this.frameSpeed = 7;
    this.framesPerDirection = 6;
  }

  update(keys) {
    this.isMoving = false;
    
    // Velocity berechnen basierend auf Tasteneingabe
    let velocityX = 0;
    let velocityY = 0;

    if (keys['w']) { velocityY = -this.speed; this.direction = 1; this.isMoving = true; }
    if (keys['s']) { velocityY = this.speed; this.direction = 3; this.isMoving = true; }
    if (keys['a']) { velocityX = -this.speed; this.direction = 2; this.isMoving = true; }
    if (keys['d']) { velocityX = this.speed; this.direction = 0; this.isMoving = true; }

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

    // Animation berechnen
    if (this.isMoving) {
      this.frameTimer++;
      if (this.frameTimer > this.frameSpeed) {
        this.frameTimer = 0;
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
    const requiredItemIndex = state.inventory.findIndex(item => item.objectId === currentPhase.objectId);
    if (requiredItemIndex === -1) return;

    // Item gefunden! Entferne es aus dem Inventar
    const item = state.inventory[requiredItemIndex];
    state.inventory.splice(requiredItemIndex, 1);

    console.log(`[Character] Item "${item.objectId}" automatisch auf Drop-Zone abgelegt`);

    // Platziere das Item visuell auf der Drop-Zone
    const placedItem = {
      ...item,
      x: dropZone.x,
      y: dropZone.y + dropZone.height, // y ist am Boden des Objekts
      width: item.width,
      height: item.height,
      gid: item.gid
    };

    // Füge das Item zu placedItems hinzu (wird separat gerendert)
    state.placedItems.push(placedItem);

    if (state.worldStateManager) {
      state.worldStateManager.saveWorldState(state, state.mapId);
    }

    console.log(`[Character] Item visuell platziert bei (${dropZone.x}, ${dropZone.y})`);

    // Benachrichtige QuestManager
    state.questManager.onPlaceItem(item.objectId);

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
}
