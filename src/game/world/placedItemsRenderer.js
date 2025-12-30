import { state } from '../state/state.js';

/**
 * Rendert Items die auf Drop-Zonen platziert wurden
 */
export function drawPlacedItems(camera) {
  if (!state.placedItems || state.placedItems.length === 0) return;

  state.placedItems.forEach(item => {
    if (!item.gid) return;

    // Culling: Nur rendern wenn im Sichtbereich
    if (!camera.isInView(item.x, item.y, item.width, item.height)) return;

    // Finde das Tileset für dieses Item
    const cleanID = item.gid & 0x1fffffff;
    const tileset = findTileset(cleanID);
    if (!tileset) return;

    const tileW = state.mapData.tilewidth;
    const tileH = state.mapData.tileheight;

    const localID = cleanID - tileset.firstgid;
    const srcCol = localID % tileset.columns;
    const srcRow = Math.floor(localID / tileset.columns);

    const destY = item.y - item.height; // Tiled objects have y at bottom

    try {
      state.ctx.drawImage(
        tileset.image,
        srcCol * tileW,
        srcRow * tileH,
        tileW,
        tileH,
        item.x,
        destY,
        item.width,
        item.height
      );
    } catch (e) {
      if (e.name === 'InvalidStateError') {
        console.warn(`[PlacedItems] Kaputtes Bild für Item "${item.objectId}"`);
        // Zeichne Platzhalter
        state.ctx.fillStyle = '#00ff00';
        state.ctx.fillRect(item.x, destY, item.width, item.height);
      } else {
        throw e;
      }
    }
  });
}

function findTileset(gid) {
  for (let i = state.mapData.tilesets.length - 1; i >= 0; i--) {
    if (gid >= state.mapData.tilesets[i].firstgid && state.tilesetData[i]) {
      return state.tilesetData[i];
    }
  }
  return null;
}
