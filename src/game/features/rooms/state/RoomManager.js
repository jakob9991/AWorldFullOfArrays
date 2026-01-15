import { RoomConfig } from '../config/RoomConfig.js';

/**
 * Room Manager
 * Verwaltet den Zustand aller Räume im Haus
 */
export class RoomManager {
  constructor() {
    this.unlockedRooms = this.loadProgress();
    this.visibleRooms = new Set(this.unlockedRooms);
    this.currentRoom = null;

  }

  /**
   * Lädt Fortschritt aus localStorage
   * @returns {Set<string>} Set von freigeschalteten Raum-IDs
   */
  loadProgress() {
    const saved = localStorage.getItem('unlockedRooms');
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
    localStorage.setItem('unlockedRooms', JSON.stringify(roomIds));
  }

  /**
   * Prüft ob ein Raum freigeschaltet ist
   * @param {string} roomId - Die Raum-ID
   * @returns {boolean} true wenn freigeschaltet
   */
  isRoomUnlocked(roomId) {
    return this.unlockedRooms.has(roomId);
  }

  /**
   * Prueft ob ein Raum sichtbar ist
   * @param {string} roomId - Die Raum-ID
   * @returns {boolean} true wenn sichtbar
   */
  isRoomVisible(roomId) {
    return this.visibleRooms.has(roomId);
  }

  /**
   * Gibt alle sichtbaren Raeume zurueck
   * @returns {Set<string>} Set von sichtbaren Raum-IDs
   */
  getVisibleRooms() {
    return this.visibleRooms;
  }

  /**
   * Setzt sichtbare Raeume komplett neu
   * @param {Array<string>} roomIds - Liste der sichtbaren Raum-IDs
   */
  setVisibleRooms(roomIds) {
    this.visibleRooms = new Set(roomIds);
  }

  /**
   * Setzt Sichtbarkeit fuer einzelnen Raum
   * @param {string} roomId - Die Raum-ID
   * @param {boolean} isVisible - Sichtbarkeit
   */
  setRoomVisible(roomId, isVisible) {
    if (isVisible) {
      this.visibleRooms.add(roomId);
    } else {
      this.visibleRooms.delete(roomId);
    }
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
    this.visibleRooms.add(roomId);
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
    this.visibleRooms = new Set(['bedroom01']);
    this.saveProgress();
  }
}
