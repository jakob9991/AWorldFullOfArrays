import { checkWallCollision } from "../utils/collision.js";
import { SCALE } from "../constants/scale.js";
import { state } from "../state/state.js";
import { getPlayerDropZone } from "../../features/quests/interaction/dropZones.js";
import { updateArrayPanelIfNeeded } from "../../features/items/interaction/index.js";
import { moveItem } from "../../features/items/systems/moveItem.js";
import idleSpriteUrl from "../../../assets/characters/Adam_idle_anim_16x16.png";
import runSpriteUrl from "../../../assets/characters/Adam_run_16x16.png";
import phoneSpriteUrl from "../../../assets/characters/Adam_phone_16x16.png";
import sitSpriteUrl from "../../../assets/characters/Adam_sit3_16x16.png";
export default class Character {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.width = 25;
    this.height = 50; // Visuelle Hoehe (fuer Rendering)
    this.hitboxHeight = 15; // Nur die Fuesse fuer Kollision
    this.hitboxOffsetY = 35; // Verschiebung der Hitbox nach unten
    this.speed = 120; // Pixels per second (previously 2 pixels per frame @ 60fps = 120px/s)
    this.direction = 3;
    this.frameWidth = 16;
    this.frameHeight = 32;

    // --- BILDER LADEN ---
    this.loaded = false;
    this.idleImage = new Image();
    this.idleImage.src = idleSpriteUrl;
    this.runImage = new Image();
    this.runImage.src = runSpriteUrl;
    this.phoneImage = new Image();
    this.phoneImage.src = phoneSpriteUrl;
    this.sitImage = new Image();
    this.sitImage.src = sitSpriteUrl;

    // Warten bis alle Bilder geladen sind
    let imagesLoaded = 0;
    const totalImages = 4;
    this._imageLoadHandler = (type) => () => {
      imagesLoaded++;
      this._setFramesFor(type);
      if (imagesLoaded === totalImages) this.loaded = true;
    };
    this.idleImage.onload = this._imageLoadHandler('idle');
    this.runImage.onload = this._imageLoadHandler('run');
    this.phoneImage.onload = this._imageLoadHandler('phone');
    this.sitImage.onload = this._imageLoadHandler('sit');

    // Error handlers to prevent leaks
    this.idleImage.onerror = this._imageLoadHandler('idle');
    this.runImage.onerror = this._imageLoadHandler('run');
    this.phoneImage.onerror = this._imageLoadHandler('phone');
    this.sitImage.onerror = this._imageLoadHandler('sit');

    // --- ANIMATION ---
    this.isMoving = false;
    this.currentFrame = 0;
    this.frameTimer = 0;
    this.frameSpeed = 0.12; // Seconds per frame (previously 7 frames @ 60fps ~= 0.12s)
    this.idleFrameSpeed = 0.18;
    this.runFramesPerDirection = 6;
    this.idleFramesPerDirection = 1;
    this.phoneFramesPerDirection = 1;
    this.sitFramesPerDirection = 1;
    this.runDirections = 4;
    this.idleDirections = 4;
    this.phoneDirections = 1;
    this.sitDirections = 1;
    this.idleTime = 0;
    this.idleTriggerTime = 2.5;
    this.idleVariantChance = 0.8;
    this.idleVariantMinDuration = 2;
    this.idleVariantMaxDuration = 4;
    this.idleMode = 'idle';
    this.idleModeTimer = 0;
    this.idleVariantCooldown = 1.2;
    this.idleCooldownTimer = 0;
    this.idleVariants = ['phone', 'sit'];
    this.idleVariantHistory = [];
    this.idleVariantHistorySize = 2;
    this.wasMoving = false;
  }

  update(keys, deltaTime = 1/60) {
    this.isMoving = false;

    // Velocity berechnen basierend auf Tasteneingabe (deltaTime-basiert)
    let velocityX = 0;
    let velocityY = 0;

    // Check for joystick input first
    if (this.joystickVelocity) {
      velocityX = this.joystickVelocity.x * deltaTime;
      velocityY = this.joystickVelocity.y * deltaTime;

      // Determine direction based on joystick input
      const absX = Math.abs(this.joystickVelocity.x);
      const absY = Math.abs(this.joystickVelocity.y);

      if (absX > 10 || absY > 10) { // Threshold to prevent micro-movements
        this.isMoving = true;

        // Prioritize the dominant direction
        if (absX > absY) {
          this.direction = this.joystickVelocity.x > 0 ? 0 : 2; // Right : Left
        } else {
          this.direction = this.joystickVelocity.y > 0 ? 3 : 1; // Down : Up
        }
      }
    }

    // WASD und Pfeiltasten fuer Bewegung (override joystick if keys pressed)
    if (keys['w'] || keys['ArrowUp']) { velocityY = -this.speed * deltaTime; this.direction = 1; this.isMoving = true; }
    if (keys['s'] || keys['ArrowDown']) { velocityY = this.speed * deltaTime; this.direction = 3; this.isMoving = true; }
    if (keys['a'] || keys['ArrowLeft']) { velocityX = -this.speed * deltaTime; this.direction = 2; this.isMoving = true; }
    if (keys['d'] || keys['ArrowRight']) { velocityX = this.speed * deltaTime; this.direction = 0; this.isMoving = true; }

    // Neue Position berechnen
    const newX = this.x + velocityX;
    const newY = this.y + velocityY;

    // Kollisionspruefung - X und Y separat pruefen fuer besseres Sliding
    // Nutze nur die Fuesse fuer Kollision (hitboxOffsetY + hitboxHeight)
    if (!checkWallCollision(newX, this.y + this.hitboxOffsetY, this.width, this.hitboxHeight)) {
      this.x = newX;
    }
    if (!checkWallCollision(this.x, newY + this.hitboxOffsetY, this.width, this.hitboxHeight)) {
      this.y = newY;
    }

    // Idle variants when standing still
    if (this.isMoving) {
      this.idleTime = 0;
      this.idleMode = 'idle';
      this.idleModeTimer = 0;
      this.idleCooldownTimer = 0;
    } else {
      this.idleTime += deltaTime;
      if (this.idleMode !== 'idle') {
        this.idleModeTimer -= deltaTime;
        if (this.idleModeTimer <= 0) {
          this.idleMode = 'idle';
          this.idleCooldownTimer = this.idleVariantCooldown;
          this.currentFrame = 0;
          this.frameTimer = 0;
        }
      } else {
        if (this.idleCooldownTimer > 0) {
          this.idleCooldownTimer -= deltaTime;
        }
      }

      if (this.idleMode === 'idle' && this.idleTime >= this.idleTriggerTime && this.idleCooldownTimer <= 0) {
        if (Math.random() < this.idleVariantChance * deltaTime) {
          const nextMode = this.pickIdleVariant();
          if (!nextMode) {
            return;
          }
          this.idleMode = nextMode;
          this.idleModeTimer = this.idleVariantMinDuration
            + Math.random() * (this.idleVariantMaxDuration - this.idleVariantMinDuration);
          this.currentFrame = 0;
          this.frameTimer = 0;
        }
      }
    }

    // Animation berechnen (deltaTime-basiert)
    const framesPerDirection = this._getFramesPerDirection();
    const frameSpeed = this.isMoving ? this.frameSpeed : this.idleFrameSpeed;

    if (this.isMoving !== this.wasMoving) {
      this.currentFrame = 0;
      this.frameTimer = 0;
      this.wasMoving = this.isMoving;
    }

    this.frameTimer += deltaTime;
    if (this.frameTimer >= frameSpeed) {
      this.frameTimer -= frameSpeed; // Subtract instead of reset to maintain accuracy
      this.currentFrame++;
      if (this.currentFrame >= framesPerDirection) {
        this.currentFrame = 0;
      }
    }

    // Pruefe ob Spieler auf Drop-Zone steht (automatisches Ablegen)
    this.checkDropZonePlacement();
  }

  checkDropZonePlacement() {
    if (!state.questManager || !state.currentDropZones || state.currentDropZones.length === 0) return;

    const currentPhase = state.questManager.getCurrentPhase();
    if (!currentPhase || currentPhase.type !== 'place_item') return;

    const dropZone = getPlayerDropZone(state.currentDropZones);
    if (!dropZone) return;

    // Spieler steht auf einer Drop-Zone - pruefe ob er das richtige Item hat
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

  pickIdleVariant() {
    const recent = new Set(this.idleVariantHistory);
    const candidates = this.idleVariants.filter(variant => !recent.has(variant));
    const pool = candidates.length ? candidates : this.idleVariants;
    if (!pool.length) return null;
    const choice = pool[Math.floor(Math.random() * pool.length)];
    this.idleVariantHistory.unshift(choice);
    if (this.idleVariantHistory.length > this.idleVariantHistorySize) {
      this.idleVariantHistory.length = this.idleVariantHistorySize;
    }
    return choice;
  }

  /**
   * Set joystick velocity for mobile controls
   * @param {number} vx - Velocity X component (pixels per second)
   * @param {number} vy - Velocity Y component (pixels per second)
   */
  moveWithJoystick(vx, vy) {
    this.joystickVelocity = { x: vx, y: vy };
  }

  /**
   * Stop joystick movement
   */
  stopMovement() {
    this.joystickVelocity = null;
  }

  draw(ctx) {
    if (!this.loaded) return;

    let imgToDraw;
    let srcX = 0;
    let srcY = 0;

    if (this.isMoving) {
      imgToDraw = this.runImage;
      const totalFrameIndex = this._getFrameIndex('run');
      srcX = totalFrameIndex * this.frameWidth;
    } else {
      if (this.idleMode === 'phone') {
        imgToDraw = this.phoneImage;
        const totalFrameIndex = this._getFrameIndex('phone');
        srcX = totalFrameIndex * this.frameWidth;
      } else if (this.idleMode === 'sit') {
        imgToDraw = this.sitImage;
        const totalFrameIndex = this._getFrameIndex('sit');
        srcX = totalFrameIndex * this.frameWidth;
      } else {
        imgToDraw = this.idleImage;
        const totalFrameIndex = this._getFrameIndex('idle');
        srcX = totalFrameIndex * this.frameWidth;
      }
    }

    ctx.drawImage(
      imgToDraw,
      srcX, srcY, this.frameWidth, this.frameHeight,
      this.x, this.y, this.width, this.height
    );
  }

  _setFramesFor(type) {
    const image = this[`${type}Image`];
    if (!image || !image.width) return;
    const totalFrames = Math.floor(image.width / this.frameWidth);
    let directions = 1;
    let framesPerDirection = Math.max(1, totalFrames);

    if (totalFrames >= 4 && totalFrames % 4 === 0) {
      directions = 4;
      framesPerDirection = Math.max(1, totalFrames / 4);
    }

    if (type === 'run') {
      this.runFramesPerDirection = framesPerDirection;
      this.runDirections = directions;
    }
    if (type === 'idle') {
      this.idleFramesPerDirection = framesPerDirection;
      this.idleDirections = directions;
    }
    if (type === 'phone') {
      this.phoneFramesPerDirection = framesPerDirection;
      this.phoneDirections = directions;
    }
    if (type === 'sit') {
      this.sitFramesPerDirection = framesPerDirection;
      this.sitDirections = directions;
    }
  }

  _getFramesPerDirection() {
    if (this.isMoving) return this.runFramesPerDirection;
    if (this.idleMode === 'phone') return this.phoneFramesPerDirection;
    if (this.idleMode === 'sit') return this.sitFramesPerDirection;
    return this.idleFramesPerDirection;
  }

  _getFrameIndex(type) {
    const directions = this[`${type}Directions`] || 1;
    const framesPerDirection = this[`${type}FramesPerDirection`] || 1;
    if (directions === 1) return this.currentFrame % framesPerDirection;
    return (this.direction * framesPerDirection) + this.currentFrame;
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

    if (this.phoneImage) {
      this.phoneImage.onload = null;
      this.phoneImage.onerror = null;
      this.phoneImage.src = '';
    }

    if (this.sitImage) {
      this.sitImage.onload = null;
      this.sitImage.onerror = null;
      this.sitImage.src = '';
    }

    this._imageLoadHandler = null;
    console.log('[Character] Disposed');
  }
}
