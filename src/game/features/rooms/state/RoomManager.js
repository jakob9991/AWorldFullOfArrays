import { RoomConfig } from '../config/RoomConfig.js';
import { SaveManager } from '../../../core/state/SaveManager.js';

/**
 * Room Manager
 * Verwaltet den Zustand aller Räume im Haus
 */
export class RoomManager {
  constructor() {
    this.unlockedRooms = this.loadProgress();
    this.currentRoom = null;

  }

  
  loadProgress() {
    const saved = localStorage.getItem(SaveManager.scopedKey('unlockedRooms'));
    if (saved) {
      try {
        const roomIds = JSON.parse(saved);
        return new Set(roomIds);
      } catch (e) {
        console.error('[RoomManager] Failed to parse saved rooms:', e);
      }
    }

    // Default: Nur Startroom (bedroom01)
    return new Set(['bedroom01']);
  }

  /**
   * Speichert Fortschritt in localStorage
   */
  saveProgress() {
    const roomIds = Array.from(this.unlockedRooms);
    localStorage.setItem(SaveManager.scopedKey('unlockedRooms'), JSON.stringify(roomIds));
    SaveManager.touchSlot(SaveManager.getActiveSlotId());
  }

  
  isRoomUnlocked(roomId) {
    return this.unlockedRooms.has(roomId);
  }

  /**
   * Prueft ob ein Raum sichtbar ist
   * @param {string} roomId - Die Raum-ID
   * @returns {boolean} true wenn sichtbar
   */
  isRoomVisible(roomId) {
    return this.unlockedRooms.has(roomId);
  }

  /**
   * Gibt alle sichtbaren Raeume zurueck
   * @returns {Set<string>} Set von sichtbaren Raum-IDs
   */
  getVisibleRooms() {
    return this.unlockedRooms;
  }

  /**
   * Schaltet einen Raum frei
   * @param {string} roomId - Die Raum-ID
   * @returns {boolean} true wenn erfolgreich freigeschaltet
   */
  unlockRoom(roomId) {
    const room = RoomConfig.getRoom(roomId);
    if (!room) {
      console.error(`[RoomManager] Unknown room: ${roomId}`);
      return false;
    }

    if (this.unlockedRooms.has(roomId)) {
      return false;
    }

    this.unlockedRooms.add(roomId);
    this.saveProgress();

    // Zeige Unlock-Nachricht

    return true;
  }

  /**
   * Schaltet Räume basierend auf Level frei
   * @param {number} level - Das Level
   * @returns {boolean} true wenn Räume freigeschaltet wurden
   */
  unlockRoomByLevel(level) {
    const rooms = RoomConfig.getRoomsForLevel(level);
    let unlocked = false;

    for (const room of rooms) {
      if (!this.unlockedRooms.has(room.id)) {
        this.unlockRoom(room.id);
        unlocked = true;
      }
    }

    return unlocked;
  }

  /**
   * Gibt aktuelles Level zurück (höchstes freigeschaltetes Level)
   * @returns {number} Aktuelles Level
   */
  getCurrentLevel() {
    let maxLevel = 1;
    for (const roomId of this.unlockedRooms) {
      const room = RoomConfig.getRoom(roomId);
      if (room && room.requiredLevel > maxLevel) {
        maxLevel = room.requiredLevel;
      }
    }
    return maxLevel;
  }

  /**
   * Gibt alle freigeschalteten Räume zurück
   * @returns {Array} Array von Raum-Objekten
   */
  getUnlockedRooms() {
 
    return Array.from(this.unlockedRooms).map(id => RoomConfig.getRoom(id));
  }

  /**
   * Findet Raum basierend auf Object-ID
   * @param {string} objectId - Die Objekt-ID
   * @returns {Object|null} Raum-Objekt oder null
   */
  getRoomByObjectId(objectId) {
    return RoomConfig.getRoomByObjectId(objectId);
  }

  /**
   * Setzt aktuellen Raum (für Tracking)
   * @param {string} roomId - Die Raum-ID
   */
  setCurrentRoom(roomId) {
    this.currentRoom = roomId;
  }

  /**
   * Debug: Schaltet alle Räume frei
   */
  unlockAllRooms() {
    RoomConfig.getAllRoomIds().forEach(id => this.unlockRoom(id));
  }

  /**
   * Reset Progress
   */
  reset() {
    this.unlockedRooms = new Set(['bedroom01']);
    this.saveProgress();
  }
}
