import { state } from '../state/state.js';

const DEFAULT_CELL_SIZE = 128;

export function rebuildInteractiveGrid() {
  state.interactiveGrid = buildSpatialGrid(state.interactiveObjects, DEFAULT_CELL_SIZE);
  state.spatialCellSize = DEFAULT_CELL_SIZE;
}

export function rebuildCollisionGrid() {
  state.collisionGrid = buildSpatialGrid(state.collisionRects, DEFAULT_CELL_SIZE);
  state.spatialCellSize = DEFAULT_CELL_SIZE;
}

export function rebuildSpatialIndexes() {
  rebuildInteractiveGrid();
  rebuildCollisionGrid();
}

export function buildSpatialGrid(items, cellSize = DEFAULT_CELL_SIZE) {
  const grid = {
    cellSize,
    cells: new Map()
  };

  if (!Array.isArray(items) || items.length === 0) {
    return grid;
  }

  for (const item of items) {
    if (!item) continue;
    const x = item.x || 0;
    const y = item.y || 0;
    const width = item.width || 0;
    const height = item.height || 0;

    const minCellX = Math.floor(x / cellSize);
    const minCellY = Math.floor(y / cellSize);
    const maxCellX = Math.floor((x + width) / cellSize);
    const maxCellY = Math.floor((y + height) / cellSize);

    for (let cx = minCellX; cx <= maxCellX; cx += 1) {
      for (let cy = minCellY; cy <= maxCellY; cy += 1) {
        const key = `${cx},${cy}`;
        let bucket = grid.cells.get(key);
        if (!bucket) {
          bucket = [];
          grid.cells.set(key, bucket);
        }
        bucket.push(item);
      }
    }
  }

  return grid;
}

export function querySpatialGrid(grid, rect) {
  if (!grid || !grid.cells || !rect) return [];
  const cellSize = grid.cellSize || DEFAULT_CELL_SIZE;
  const x = rect.x || 0;
  const y = rect.y || 0;
  const width = rect.width || 0;
  const height = rect.height || 0;

  const minCellX = Math.floor(x / cellSize);
  const minCellY = Math.floor(y / cellSize);
  const maxCellX = Math.floor((x + width) / cellSize);
  const maxCellY = Math.floor((y + height) / cellSize);

  const results = [];
  const seen = new Set();

  for (let cx = minCellX; cx <= maxCellX; cx += 1) {
    for (let cy = minCellY; cy <= maxCellY; cy += 1) {
      const key = `${cx},${cy}`;
      const bucket = grid.cells.get(key);
      if (!bucket) continue;
      for (const item of bucket) {
        if (seen.has(item)) continue;
        seen.add(item);
        results.push(item);
      }
    }
  }

  return results;
}
