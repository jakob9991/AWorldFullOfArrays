import { state } from '../state/state.js';
import { RoomConfig } from '../config/RoomConfig.js';

/**
 * Door System
 * Verwaltet Türen zwischen Räumen
 */
export class DoorSystem {
  constructor(roomManager) {
    this.roomManager = roomManager;
    this.doors = new Map(); // doorId -> door object
  }

  registerDoor(doorObject) {
    const doorId = doorObject.objectId || doorObject.name;

    if (!doorId) {
      console.warn('[DoorSystem] Door has no ID:', doorObject);
      return;
    }

    this.doors.set(doorId, {
      id: doorId,
      object: doorObject,
      room: doorObject.room, // Speichere Raum-Zuordnung
      locked: true,
      collisionEnabled: true
    });

    console.log(`[DoorSystem] Registered door: ${doorId} (room: ${doorObject.room || 'unknown'})`);
  }

  /**
   * Aktualisiert Tür-Status basierend auf RoomManager
   */
  updateDoors() {
    console.log('[DoorSystem] === Updating Door Status ===');

    const lockedDoors = [];
    const unlockedDoors = [];

    for (const [doorId, door] of this.doors) {
      // Finde welcher Raum diese Tür freischaltet
      const room = this.findRoomForDoor(doorId);

      if (room) {
        const isUnlocked = this.roomManager.isRoomUnlocked(room.id);

        console.log(`[DoorSystem] Door: ${doorId} -> Room: ${room.id} (${room.name}) - Unlocked: ${isUnlocked}`);

        if (isUnlocked && door.locked) {
          this.unlockDoor(doorId);
          unlockedDoors.push(doorId);
        } else if (!isUnlocked && !door.locked) {
          this.lockDoor(doorId);
          lockedDoors.push(doorId);
        } else if (door.locked) {
          // Tür ist bereits locked, stelle sicher dass Collision existiert
          this.addDoorCollision(door);
          lockedDoors.push(doorId);
        } else {
          unlockedDoors.push(doorId);
        }
      } else {
        console.warn(`[DoorSystem] Door ${doorId} has no matching room in RoomConfig`);
      }
    }

    console.log(`[DoorSystem] 🔒 Locked doors (${lockedDoors.length}):`, lockedDoors);
    console.log(`[DoorSystem] 🔓 Unlocked doors (${unlockedDoors.length}):`, unlockedDoors);
    console.log('[DoorSystem] === Update Complete ===');
  }

  /**
   * Findet Raum der zu einer Tür gehört
   * @param {string} doorId - Die Tür-ID
   * @returns {Object|null} Raum-Objekt oder null
   */
  findRoomForDoor(doorId) {
    for (const room of Object.values(RoomConfig.rooms)) {
      if (room.doorId === doorId) {
        return room;
      }
    }
    return null;
  }

  /**
   * Sperrt eine Tür
   * @param {string} doorId - Die Tür-ID
   */
  lockDoor(doorId) {
    const door = this.doors.get(doorId);
    if (!door) return;

    door.locked = true;
    door.collisionEnabled = true;

    // Füge Collision hinzu
    this.addDoorCollision(door);

    console.log(`[DoorSystem] 🔒 Door locked: ${doorId}`);
  }

  /**
   * Entsperrt eine Tür
   * @param {string} doorId - Die Tür-ID
   */
  unlockDoor(doorId) {
    const door = this.doors.get(doorId);
    if (!door) return;

    door.locked = false;
    door.collisionEnabled = false;

    // Entferne Collision
    this.removeDoorCollision(door);

    console.log(`[DoorSystem] 🔓 Door unlocked: ${doorId}`);
  }

  /**
   * Fügt Collision zu Tür hinzu
   * @param {Object} door - Tür-Objekt
   */
  addDoorCollision(door) {
    // Prüfe ob Collision-Rect schon existiert
    const existingIndex = state.collisionRects.findIndex(
      rect => rect.doorId === door.id
    );

    if (existingIndex >= 0) {
      // Schon vorhanden
      return;
    }

    // Erstelle Collision-Rect
    const collisionRect = {
      x: door.object.x,
      y: door.object.y,
      width: door.object.width || 32,
      height: door.object.height || 32,
      doorId: door.id,
      room: door.room, // Speichere Raum-Zuordnung
      isDoor: true,
      name: `Door: ${door.id}`
    };

    state.collisionRects.push(collisionRect);
  }

  /**
   * Entfernt Collision von Tür
   * @param {Object} door - Tür-Objekt
   */
  removeDoorCollision(door) {
    const index = state.collisionRects.findIndex(
      rect => rect.doorId === door.id
    );

    if (index >= 0) {
      state.collisionRects.splice(index, 1);
    }
  }

  /**
   * Prüft ob Spieler an gesperrter Tür steht
   * @param {number} playerX - X-Position des Spielers
   * @param {number} playerY - Y-Position des Spielers
   * @param {number} playerWidth - Breite des Spielers
   * @param {number} playerHeight - Höhe des Spielers
   * @returns {Object|null} Tür-Objekt oder null
   */
  checkPlayerAtLockedDoor(playerX, playerY, playerWidth, playerHeight) {
    for (const [doorId, door] of this.doors) {
      if (!door.locked) continue;

      // Einfache AABB Collision
      const doorObj = door.object;
      if (
        playerX < doorObj.x + (doorObj.width || 32) &&
        playerX + playerWidth > doorObj.x &&
        playerY < doorObj.y + (doorObj.height || 32) &&
        playerY + playerHeight > doorObj.y
      ) {
        return door;
      }
    }
    return null;
  }

  /**
   * Zeigt Nachricht wenn Spieler gegen gesperrte Tür läuft
   * @param {string} doorId - Die Tür-ID
   */
  showLockedDoorMessage(doorId) {
    const room = this.findRoomForDoor(doorId);
    if (room) {
      console.log(`🔒 Diese Tür führt zu: ${room.name}`);
      console.log(`   Benötigt Level ${room.requiredLevel}`);

      // Optional: Zeige In-Game Nachricht
      // if (state.dialogueManager) {
      //   state.dialogueManager.showNotification(`Tür verschlossen! ${room.name} benötigt Level ${room.requiredLevel}`);
      // }
    }
  }

  /**
   * Gibt alle Türen zurück
   * @returns {Array} Array von Tür-Objekten
   */
  getAllDoors() {
    return Array.from(this.doors.values());
  }

  /**
   * Gibt gesperrte Türen zurück
   * @returns {Array} Array von gesperrten Tür-Objekten
   */
  getLockedDoors() {
    return Array.from(this.doors.values()).filter(door => door.locked);
  }
}
