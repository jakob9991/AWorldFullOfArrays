/**
 * Raum-Konfiguration für das Haus
 * Definiert alle Räume, ihre IDs, und Freischalt-Bedingungen
 */
export const RoomConfig = {
  rooms: {
    bedroom01: {
      id: 'bedroom01',
      name: 'Schlafzimmer 1',
      objectPrefix: 'bedroom01_',
      requiredLevel: 1,
      doorId: null, // Startroom, keine Tür
      unlockMessage: 'Willkommen in deinem Zimmer!',
      position: { x: 96, y: 96 } // Spawn-Position
    },
    kitchen: {
      id: 'kitchen',
      name: 'Küche',
      objectPrefix: 'kitchen_',
      requiredLevel: 2,
      doorId: 'kitchen_door01',
      unlockMessage: 'Die Küchentür ist nun offen!',
      position: { x: 800, y: 800 }
    },
    bathroom: {
      id: 'bathroom',
      name: 'Badezimmer',
      objectPrefix: 'bathroom_',
      requiredLevel: 3,
      doorId: 'bathroom_door01',
      unlockMessage: 'Das Badezimmer ist zugänglich!',
      position: { x: 1200, y: 600 }
    },
    hallway: {
      id: 'hallway',
      name: 'Flur',
      objectPrefix: 'hallway_',
      requiredLevel: 2,
      doorId: null, // Kein eigener Eingang - wird durch andere Raeume freigeschaltet
      unlockMessage: 'Der Flur ist nun begehbar!',
      position: { x: 600, y: 1100 }
    },
    foyer: {
      id: 'foyer',
      name: 'Foyer',
      objectPrefix: 'foyer_',
      requiredLevel: 5,
      doorId: 'foyer_door01',
      unlockMessage: 'Das Foyer ist nun zugänglich!',
      position: { x: 700, y: 900 }
    },
    livingRoom: {
      id: 'livingRoom',
      name: 'Wohnzimmer',
      objectPrefix: 'livingRoom_',
      requiredLevel: 6,
      doorId: 'livingRoom_door01',
      unlockMessage: 'Willkommen im Wohnzimmer!',
      position: { x: 1000, y: 1200 }
    },
    catroom: {
      id: 'catroom',
      name: 'Katzenzimmer',
      objectPrefix: 'catroom_',
      requiredLevel: 7,
      doorId: 'catroom_door01',
      unlockMessage: 'Das Katzenzimmer ist jetzt offen!',
      position: { x: 400, y: 1600 }
    },
    bedroom02: {
      id: 'bedroom02',
      name: 'Schlafzimmer 2',
      objectPrefix: 'bedroom02_',
      requiredLevel: 8,
      doorId: 'bedroom02_door01',
      unlockMessage: 'Schlafzimmer 2 freigeschaltet!',
      position: { x: 1400, y: 400 }
    },
    bedroom03: {
      id: 'bedroom03',
      name: 'Schlafzimmer 3',
      objectPrefix: 'bedroom03_',
      requiredLevel: 9,
      doorId: 'bedroom03_door01',
      unlockMessage: 'Schlafzimmer 3 freigeschaltet!',
      position: { x: 1400, y: 800 }
    }
  },

  /**
   * Gibt Raum-Konfiguration zurück
   * @param {string} roomId - Die Raum-ID
   * @returns {Object|null} Raum-Objekt oder null
   */
  getRoom(roomId) {
    return this.rooms[roomId] || null;
  },

  /**
   * Gibt alle Räume für ein bestimmtes Level zurück
   * @param {number} level - Das Level
   * @returns {Array} Array von Raum-Objekten
   */
  getRoomsForLevel(level) {
    return Object.values(this.rooms).filter(room => room.requiredLevel <= level);
  },

  /**
   * Findet Raum basierend auf Object-ID Präfix
   * @param {string} objectId - Die Objekt-ID
   * @returns {Object|null} Raum-Objekt oder null
   */
  getRoomByObjectId(objectId) {
    for (const room of Object.values(this.rooms)) {
      if (objectId.startsWith(room.objectPrefix)) {
        return room;
      }
    }
    return null;
  },

  /**
   * Gibt alle Raum-IDs zurück
   * @returns {Array<string>} Array von Raum-IDs
   */
  getAllRoomIds() {
    return Object.keys(this.rooms);
  }
};

/**
 * Level-Quest Zuordnung
 * Welche Quest-Datei für welches Level
 */
export const LevelQuestMapping = {
  1: 'bedroom01',  // Level 1 = Schlafzimmer Quests
  2: 'kitchen',    // Level 2 = Küchen Quests
  3: 'bathroom',   // Level 3 = Bad Quests
  4: 'hallway',    // Level 4 = Flur Quests
  5: 'foyer',      // Level 5 = Foyer Quests
  6: 'livingRoom', // Level 6 = Wohnzimmer Quests
  7: 'catroom',    // Level 7 = Katzenzimmer Quests
  8: 'bedroom02',  // Level 8 = Schlafzimmer 2 Quests
  9: 'bedroom03'   // Level 9 = Schlafzimmer 3 Quests
};

