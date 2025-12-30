import { state } from './state.js';

// Track broken images to only log error once per image
const brokenImages = new Set();

export function renderLayers(layerConfig, camera) {
  const tileW = state.mapData.tilewidth;
  const tileH = state.mapData.tileheight;

  const renderOrder = ['Floor', 'Walls', 'Moebel', 'Gegenstaende', 'Roof'];

  renderOrder.forEach((layerName) => {
    const layer = state.mapData.layers.find(l => l.name === layerName);
    if (!layer) return;

    const config = layerConfig[layerName];
    if (!config || !config.visible) return;

    if (layer.type === 'tilelayer' && layer.data) {
      drawTileLayer(layer, tileW, tileH, camera);
    } else if (layer.type === 'objectgroup' && layer.objects) {
      drawObjectLayer(layer, tileW, tileH, camera);
    }
  });
}

function drawTileLayer(layer, tileW, tileH, camera) {
  layer.data.forEach((gid, index) => {
    if (gid === 0) return;

    const FLIPPED_HORIZONTALLY = 0x80000000;
    const FLIPPED_VERTICALLY = 0x40000000;
    const FLIPPED_DIAGONALLY = 0x20000000;

    const flipH = (gid & FLIPPED_HORIZONTALLY) !== 0;
    const flipV = (gid & FLIPPED_VERTICALLY) !== 0;
    const flipD = (gid & FLIPPED_DIAGONALLY) !== 0;

    const cleanID = gid & 0x1fffffff;
    if (cleanID === 0) return;

    const tileset = findTileset(cleanID);
    if (!tileset) return;

    const localID = cleanID - tileset.firstgid;
    const srcCol = localID % tileset.columns;
    const srcRow = Math.floor(localID / tileset.columns);

    const destCol = index % layer.width;
    const destRow = Math.floor(index / layer.width);
    const destX = destCol * tileW;
    const destY = destRow * tileH;

    // Culling: Nur rendern wenn im Sichtbereich
    if (!camera.isInView(destX, destY, tileW, tileH)) return;

    state.ctx.save();
    state.ctx.translate(destX + tileW / 2, destY + tileH / 2);

    if (flipH) state.ctx.scale(-1, 1);
    if (flipV) state.ctx.scale(1, -1);
    if (flipD) {
      state.ctx.rotate(Math.PI / 2);
      state.ctx.scale(1, -1);
    }

    try {
      state.ctx.drawImage(
        tileset.image,
        srcCol * tileW,
        srcRow * tileH,
        tileW,
        tileH,
        -tileW / 2,
        -tileH / 2,
        tileW,
        tileH
      );
    } catch (e) {
      // Bild ist kaputt - zeige Fehler nur einmal pro Image
      if (e.name === 'InvalidStateError') {
        const imageKey = `tileset_${tileset.firstgid}`;
        if (!brokenImages.has(imageKey)) {
          brokenImages.add(imageKey);
          console.error(`[Rendering] Kaputtes Bild in Tileset (firstgid: ${tileset.firstgid}) - wird durch Platzhalter ersetzt`);
        }
        // Zeichne Platzhalter (rosa Rechteck für fehlende Tiles)
        state.ctx.fillStyle = '#ff00ff';
        state.ctx.fillRect(-tileW / 2, -tileH / 2, tileW, tileH);
      } else {
        throw e; // Andere Fehler weiterwerfen
      }
    }

    state.ctx.restore();
  });
}

function drawObjectLayer(layer, tileW, tileH, camera) {
  layer.objects.forEach((obj) => {
    if (!obj.gid) return;

    // Pr\u00fcfen ob dieses Objekt noch existiert (nicht aufgesammelt wurde)
    // Nur f\u00fcr Gegenst\u00e4nde-Layer pr\u00fcfen
    if (layer.name === 'Gegenst\u00e4nde') {
      const stillExists = state.interactiveObjects.some(io => io.id === obj.id);
      if (!stillExists) return; // Objekt wurde aufgesammelt, nicht rendern
    }

    const cleanID = obj.gid & 0x1fffffff;
    const tileset = findTileset(cleanID);
    if (!tileset) return;

    const localID = cleanID - tileset.firstgid;
    const srcCol = localID % tileset.columns;
    const srcRow = Math.floor(localID / tileset.columns);

    const destX = obj.x;
    const destY = obj.y - obj.height;

    // Culling: Nur rendern wenn im Sichtbereich
    if (!camera.isInView(destX, destY, obj.width, obj.height)) return;

    try {
      state.ctx.drawImage(
        tileset.image,
        srcCol * tileW,
        srcRow * tileH,
        tileW,
        tileH,
        destX,
        destY,
        obj.width,
        obj.height
      );
    } catch (e) {
      // Bild ist kaputt - zeige Fehler nur einmal pro Image
      if (e.name === 'InvalidStateError') {
        const imageKey = `object_${cleanID}`;
        if (!brokenImages.has(imageKey)) {
          brokenImages.add(imageKey);
          console.error(`[Rendering] Kaputtes Bild in Object "${obj.name}" (gid: ${cleanID}) - wird durch Platzhalter ersetzt`);
        }
        // Zeichne Platzhalter (rosa Rechteck für fehlende Objekte)
        state.ctx.fillStyle = '#ff00ff';
        state.ctx.fillRect(destX, destY, obj.width, obj.height);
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

export function drawCollisionBoxes(scale) {
  // Kollisions-Rechtecke (rot)
  state.ctx.strokeStyle = 'red';
  state.ctx.lineWidth = 2 / scale;

  state.collisionRects.forEach(rect => {
    state.ctx.strokeRect(
      rect.x,
      rect.y,
      rect.width,
      rect.height
    );
  });
}
