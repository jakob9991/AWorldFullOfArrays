import { state } from '../../../core/state/state.js';
import { perfCountTilesDrawn, perfCountObjectsDrawn } from '../../../core/utils/perf.js';
import { querySpatialGrid } from '../../../core/utils/spatialIndex.js';

// Track broken images to only log error once per image
const brokenImages = new Set();
let tilesetCache = new Map();
let tilesetCacheKey = '';

export function renderLayers(camera) {
  resetTilesetCacheIfNeeded();
  const tileW = state.mapData.tilewidth;
  const tileH = state.mapData.tileheight;
  const unlockedRooms = state.roomManager?.getVisibleRooms
    ? state.roomManager.getVisibleRooms()
    : null;

  // 1. Render standalone "grass" layer first (base layer)
  const grassLayer = state.mapData.layers.find(layer => layer.name === 'grass' && layer.type === 'tilelayer');
  if (grassLayer && grassLayer.data) {
    console.log('[Rendering] Rendering grass layer with', grassLayer.data.length, 'tiles');
    drawTileLayer(grassLayer, tileW, tileH, camera);
  } else {
    console.warn('[Rendering] Grass layer not found or has no data');
  }

  // 2. Then render all group layers (which may overwrite parts of grass)
  const groups = getRenderGroups();
  groups.forEach(({ group, roomId }) => {
    renderLayerGroup(group, tileW, tileH, camera, unlockedRooms, roomId);
  });
}

function renderLayerGroup(group, tileW, tileH, camera, visibleRooms, roomIdOverride = null) {
  // Prüfe ob die gesamte Gruppe zu einem Raum gehört
  if (visibleRooms) {
    const roomId = roomIdOverride || group.name; 
    if (roomId && !visibleRooms.has(roomId)) {
      return; // Ganze Gruppe nicht rendern
    }
  }
  // Rendere alle Layer in der Gruppe
  group.layers.forEach((layer) => {
    if (layer.type === 'tilelayer' && layer.data) {
      drawTileLayer(layer, tileW, tileH, camera);
    } else if (layer.type === 'objectgroup' && layer.objects) {
      drawObjectLayer(layer, tileW, tileH, camera);
    } 
  });
}

function drawTileLayer(layer, tileW, tileH, camera, offsetX = 0, offsetY = 0) {
  const viewLeft = camera.x - offsetX;
  const viewTop = camera.y - offsetY;
  const viewRight = camera.x + camera.viewportWidth - offsetX;
  const viewBottom = camera.y + camera.viewportHeight - offsetY;

  const startCol = Math.max(0, Math.floor(viewLeft / tileW) - 1);
  const endCol = Math.min(layer.width - 1, Math.ceil(viewRight / tileW) + 1);
  const startRow = Math.max(0, Math.floor(viewTop / tileH) - 1);
  const endRow = Math.min(layer.height - 1, Math.ceil(viewBottom / tileH) + 1);

  for (let row = startRow; row <= endRow; row += 1) {
    const rowOffset = row * layer.width;
    for (let col = startCol; col <= endCol; col += 1) {
      const index = rowOffset + col;
      const gid = layer.data[index];
      if (gid === 0) continue;

      const FLIPPED_HORIZONTALLY = 0x80000000;
      const FLIPPED_VERTICALLY = 0x40000000;
      const FLIPPED_DIAGONALLY = 0x20000000;

      const flipH = (gid & FLIPPED_HORIZONTALLY) !== 0;
      const flipV = (gid & FLIPPED_VERTICALLY) !== 0;
      const flipD = (gid & FLIPPED_DIAGONALLY) !== 0;

      const cleanID = gid & 0x1fffffff;
      if (cleanID === 0) continue;

      const tileset = findTileset(cleanID);
      if (!tileset) continue;

      const localID = cleanID - tileset.firstgid;
      const srcCol = localID % tileset.columns;
      const srcRow = Math.floor(localID / tileset.columns);

      const destX = Math.floor(col * tileW + offsetX);
      const destY = Math.floor(row * tileH + offsetY);

      const needsTransform = flipH || flipV || flipD;

      if (needsTransform) {
        state.ctx.save();
        state.ctx.translate(Math.floor(destX + tileW / 2), Math.floor(destY + tileH / 2));

        if (flipH) state.ctx.scale(-1, 1);
        if (flipV) state.ctx.scale(1, -1);
        if (flipD) {
          state.ctx.rotate(Math.PI / 2);
          state.ctx.scale(1, -1);
        }
      }

      perfCountTilesDrawn();

      try {
        if (needsTransform) {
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
        } else {
          state.ctx.drawImage(
            tileset.image,
            srcCol * tileW,
            srcRow * tileH,
            tileW,
            tileH,
            destX,
            destY,
            tileW,
            tileH
          );
        }
      } catch (e) {
        if (e.name === 'InvalidStateError') {
          const imageKey = `tileset_${tileset.firstgid}`;
          if (!brokenImages.has(imageKey)) {
            brokenImages.add(imageKey);
            console.error(`[Rendering] Kaputtes Bild (firstgid: ${tileset.firstgid})`);
          }
          state.ctx.fillStyle = '#ff00ff';
          if (needsTransform) {
            state.ctx.fillRect(-tileW / 2, -tileH / 2, tileW, tileH);
          } else {
            state.ctx.fillRect(destX, destY, tileW, tileH);
          }
        } else {
          throw e;
        }
      }

      if (needsTransform) {
        state.ctx.restore();
      }
    }
  }
}

function drawObjectLayer(layer, tileW, tileH, camera) {
  const viewRect = {
    x: camera.x,
    y: camera.y,
    width: camera.viewportWidth,
    height: camera.viewportHeight
  };
  const objectIdSet = getLayerObjectIdSet(layer);
  const candidates = state.interactiveGrid
    ? querySpatialGrid(state.interactiveGrid, viewRect)
    : null;

  if (candidates) {
    for (const interactiveObj of candidates) {
      if (!interactiveObj || interactiveObj.id === undefined) continue;
      if (!objectIdSet.has(interactiveObj.id)) continue;
      if (!interactiveObj.gid) continue;
      if (interactiveObj.visible === false) continue;
      if (interactiveObj.showTexture === false) continue;

      const cleanID = interactiveObj.gid & 0x1fffffff;
      const tileset = findTileset(cleanID);
      if (!tileset) continue;

      const localID = cleanID - tileset.firstgid;
      const srcCol = localID % tileset.columns;
      const srcRow = Math.floor(localID / tileset.columns);

      const destX = Math.floor(interactiveObj.x);
      const destY = Math.floor(interactiveObj.y);

      if (!camera.isInView(destX, destY, interactiveObj.width, interactiveObj.height)) continue;

      perfCountObjectsDrawn();

      try {
        state.ctx.drawImage(
          tileset.image,
          srcCol * tileW,
          srcRow * tileH,
          tileW,
          tileH,
          destX,
          destY,
          interactiveObj.width,
          interactiveObj.height
        );
      } catch (e) {
        if (e.name === 'InvalidStateError') {
          const imageKey = `object_${cleanID}`;
          if (!brokenImages.has(imageKey)) {
            brokenImages.add(imageKey);
            console.error(`[Rendering] Kaputtes Objekt Bild (gid: ${cleanID})`);
          }
          state.ctx.fillStyle = '#ff00ff';
          state.ctx.fillRect(destX, destY, interactiveObj.width, interactiveObj.height);
        } else {
          throw e;
        }
      }
    }
    return;
  }

  layer.objects.forEach((obj) => {
    if (!obj || obj.id === undefined) return;
    if (!obj.gid) return;

    const interactiveObj = state.objectIndex?.getByInternalId(obj.id);

    if (!interactiveObj) return;
    if (interactiveObj.visible === false) return;
    if (interactiveObj.showTexture === false) return;

    const cleanID = obj.gid & 0x1fffffff;
    const tileset = findTileset(cleanID);
    if (!tileset) return;

    const localID = cleanID - tileset.firstgid;
    const srcCol = localID % tileset.columns;
    const srcRow = Math.floor(localID / tileset.columns);

    const destX = Math.floor(interactiveObj.x);
    const destY = Math.floor(interactiveObj.y);

    if (!camera.isInView(destX, destY, obj.width, obj.height)) return;

    perfCountObjectsDrawn();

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
      if (e.name === 'InvalidStateError') {
        const imageKey = `object_${cleanID}`;
        if (!brokenImages.has(imageKey)) {
          brokenImages.add(imageKey);
          console.error(`[Rendering] Kaputtes Objekt Bild (gid: ${cleanID})`);
        }
        state.ctx.fillStyle = '#ff00ff';
        state.ctx.fillRect(destX, destY, obj.width, obj.height);
      } else {
        throw e;
      }
    }
  });
}

function getRenderGroups() {
  if (!state.mapData._renderGroups) {
    state.mapData._renderGroups = state.mapData.layers
      .filter(layer => layer.type === 'group' && layer.layers)
      .map(group => ({ group, roomId: group.name || null }));
  }
  return state.mapData._renderGroups;
}

function findTileset(gid) {
  const cached = tilesetCache.get(gid);
  if (cached !== undefined) {
    return cached;
  }

  for (let i = state.mapData.tilesets.length - 1; i >= 0; i--) {
    if (gid >= state.mapData.tilesets[i].firstgid && state.tilesetData[i]) {
      const tileset = state.tilesetData[i];
      tilesetCache.set(gid, tileset);
      return tileset;
    }
  }
  tilesetCache.set(gid, null);
  return null;
}

function resetTilesetCacheIfNeeded() {
  const key = `${state.mapId || ''}:${state.tilesetData.length}`;
  if (key !== tilesetCacheKey) {
    tilesetCacheKey = key;
    tilesetCache = new Map();
  }
}

function getLayerObjectIdSet(layer) {
  const count = layer.objects ? layer.objects.length : 0;
  if (!layer._objectIdSet || layer._objectIdSetCount !== count) {
    const set = new Set();
    if (layer.objects) {
      layer.objects.forEach(obj => {
        if (obj && obj.id !== undefined) {
          set.add(obj.id);
        }
      });
    }
    layer._objectIdSet = set;
    layer._objectIdSetCount = count;
  }
  return layer._objectIdSet;
}

export function drawCollisionBoxes(scale) {
  state.ctx.strokeStyle = 'red';
  state.ctx.lineWidth = 2 / scale;

  state.collisionRects.forEach(rect => {
    state.ctx.strokeRect(
      Math.floor(rect.x), // Auch hier runden
      Math.floor(rect.y),
      rect.width,
      rect.height
    );
  });
}
