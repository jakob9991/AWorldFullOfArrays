const PERF_MAX_SECONDS = 60;
const PERF_TARGET_FPS = 60;
const PERF_MAX_SAMPLES = PERF_MAX_SECONDS * PERF_TARGET_FPS;

const perfState = {
  enabled: false,
  overlayEl: null,
  lastOverlayUpdate: 0,
  samples: [],
  lastFrame: null,
  frame: {
    tilesDrawn: 0,
    objectsDrawn: 0,
    objectsScanned: 0,
    collisionRectsChecked: 0,
    collisionObjectsChecked: 0,
    arrayPanelUpdates: 0
  }
};

function initOverlay() {
  if (perfState.overlayEl) return;
  perfState.overlayEl = document.getElementById('perf-overlay');
}

function setOverlayVisible(visible) {
  if (!perfState.overlayEl) return;
  perfState.overlayEl.classList.toggle('hidden', !visible);
}

export function initPerfControls() {
  initOverlay();
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyP' && event.altKey) {
      togglePerf();
    }
  });

  window.togglePerf = togglePerf;
}

export function togglePerf() {
  initOverlay();
  perfState.enabled = !perfState.enabled;
  perfState.samples = [];
  perfState.lastFrame = null;
  perfState.lastOverlayUpdate = 0;
  setOverlayVisible(perfState.enabled);
}

export function perfFrameStart() {
  if (!perfState.enabled) return;
  const frame = perfState.frame;
  frame.tilesDrawn = 0;
  frame.objectsDrawn = 0;
  frame.objectsScanned = 0;
  frame.collisionRectsChecked = 0;
  frame.collisionObjectsChecked = 0;
  frame.arrayPanelUpdates = 0;
}

export function perfFrameEnd(deltaMs) {
  if (!perfState.enabled) return;
  const frame = perfState.frame;
  const sample = {
    dt: deltaMs,
    tilesDrawn: frame.tilesDrawn,
    objectsDrawn: frame.objectsDrawn,
    objectsScanned: frame.objectsScanned,
    collisionRectsChecked: frame.collisionRectsChecked,
    collisionObjectsChecked: frame.collisionObjectsChecked,
    arrayPanelUpdates: frame.arrayPanelUpdates
  };

  perfState.samples.push(sample);
  perfState.lastFrame = sample;

  if (perfState.samples.length > PERF_MAX_SAMPLES) {
    perfState.samples.shift();
  }

  updateOverlay();
}

export function perfCountTilesDrawn(count = 1) {
  if (!perfState.enabled) return;
  perfState.frame.tilesDrawn += count;
}

export function perfCountObjectsDrawn(count = 1) {
  if (!perfState.enabled) return;
  perfState.frame.objectsDrawn += count;
}

export function perfCountObjectsScanned(count = 1) {
  if (!perfState.enabled) return;
  perfState.frame.objectsScanned += count;
}

export function perfCountCollisionRects(count = 1) {
  if (!perfState.enabled) return;
  perfState.frame.collisionRectsChecked += count;
}

export function perfCountCollisionObjects(count = 1) {
  if (!perfState.enabled) return;
  perfState.frame.collisionObjectsChecked += count;
}

export function perfCountArrayPanelUpdate() {
  if (!perfState.enabled) return;
  perfState.frame.arrayPanelUpdates += 1;
}

function updateOverlay() {
  if (!perfState.overlayEl) return;
  const now = performance.now();
  if (now - perfState.lastOverlayUpdate < 1000) return;
  perfState.lastOverlayUpdate = now;

  const samples = perfState.samples;
  if (samples.length === 0) return;

  const dts = samples.map(s => s.dt);
  const avgDt = average(dts);
  const p95Dt = percentile(dts, 0.95);
  const maxDt = Math.max(...dts);

  const fpsAvg = avgDt > 0 ? 1000 / avgDt : 0;
  const fpsMin = maxDt > 0 ? 1000 / maxDt : 0;

  const avgTiles = average(samples.map(s => s.tilesDrawn));
  const avgObjects = average(samples.map(s => s.objectsDrawn));
  const avgScanned = average(samples.map(s => s.objectsScanned));
  const avgCollisionRects = average(samples.map(s => s.collisionRectsChecked));
  const avgCollisionObjects = average(samples.map(s => s.collisionObjectsChecked));

  const durationSec = (samples.length * avgDt) / 1000;
  const arrayUpdates = samples.reduce((sum, s) => sum + s.arrayPanelUpdates, 0);
  const arrayUpdatesPerSec = durationSec > 0 ? arrayUpdates / durationSec : 0;

  const last = perfState.lastFrame;
  const lines = [
    'PERF (Alt+P to toggle)',
    `samples: ${samples.length} | window: ${PERF_MAX_SECONDS}s`,
    `frame ms avg: ${avgDt.toFixed(2)} | p95: ${p95Dt.toFixed(2)} | max: ${maxDt.toFixed(2)}`,
    `fps avg: ${fpsAvg.toFixed(1)} | min: ${fpsMin.toFixed(1)}`,
    `tiles/frame avg: ${avgTiles.toFixed(1)} | objects/frame avg: ${avgObjects.toFixed(1)}`,
    `scanned/frame avg: ${avgScanned.toFixed(1)} | collision rects avg: ${avgCollisionRects.toFixed(1)}`,
    `collision objs avg: ${avgCollisionObjects.toFixed(1)} | array updates/sec: ${arrayUpdatesPerSec.toFixed(2)}`,
    last
      ? `last frame ms: ${last.dt.toFixed(2)} | tiles: ${last.tilesDrawn} | objects: ${last.objectsDrawn} | scanned: ${last.objectsScanned}`
      : 'last frame: n/a'
  ];

  perfState.overlayEl.textContent = lines.join('\n');
}

function average(values) {
  if (values.length === 0) return 0;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return sum / values.length;
}

function percentile(values, p) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.floor((sorted.length - 1) * p);
  return sorted[idx];
}
