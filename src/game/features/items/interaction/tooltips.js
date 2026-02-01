import { state } from '../../../core/state/state.js';
import { getNearbyObjects } from './objectDetection.js';

/**
 * Tooltip Renderer
 * Zeichnet Tooltips für Objekte
 */

export function drawObjectTooltips() {
  const nearbyObjects = getNearbyObjects(state.adam.x, state.adam.y, state.adam.width, state.adam.height, 50);

  // Sortiere nach Y-Position (weiter unten = später gezeichnet = über anderen)
  // Dadurch werden überlappende Tooltips korrekt übereinander angezeigt
  const sortedObjects = [...nearbyObjects].sort((a, b) => a.y - b.y);
  const placedTooltips = [];
  const intersectsAny = (rect) => placedTooltips.some(other => (
    rect.x < other.x + other.w &&
    rect.x + rect.w > other.x &&
    rect.y < other.y + other.h &&
    rect.y + rect.h > other.y
  ));

  sortedObjects.forEach(obj => {
    // Don't show tooltips for invisible objects
    if (obj.visible === false) {
      return;
    }
    const tooltipX = obj.x + obj.width / 2;
    let tooltipY = obj.y - 10; // Etwas über dem Objekt

    // Text-Properties - Pixel-Art Stil
    const text = (obj.name || 'Item').toUpperCase(); // Großbuchstaben für Retro-Look
    state.ctx.font = '8px "Press Start 2P"'; // Pixel-Font
    state.ctx.textAlign = 'center';
    state.ctx.textBaseline = 'bottom';

    // Text-Größe messen
    const metrics = state.ctx.measureText(text);
    const textWidth = metrics.width;
    const textHeight = 8;
    const padding = 6;

    // Hintergrund - Eckig für Pixel-Art
    const bgX = Math.floor(tooltipX - textWidth / 2 - padding);
    let bgY = Math.floor(tooltipY - textHeight - padding);
    const bgWidth = Math.ceil(textWidth + padding * 2);
    const bgHeight = textHeight + padding * 2;

    // Avoid overlapping tooltips by stacking them upward when needed
    let attempts = 0;
    while (attempts < 6 && intersectsAny({ x: bgX, y: bgY, w: bgWidth, h: bgHeight })) {
      bgY -= (bgHeight + 4);
      tooltipY = bgY + textHeight + padding;
      attempts += 1;
    }

    placedTooltips.push({ x: bgX, y: bgY, w: bgWidth, h: bgHeight });

    // Hintergrund zeichnen - Spiel-Farben
    // Hauptfarbe: #d4b896 (--bg-medium)
    state.ctx.fillStyle = 'rgba(212, 184, 150, 0.95)';
    state.ctx.fillRect(bgX, bgY, bgWidth, bgHeight);

    // Äußerer Rand - Dunkelbraun (#5c3a1e)
    state.ctx.strokeStyle = 'rgb(92, 58, 30)';
    state.ctx.lineWidth = 2;
    state.ctx.strokeRect(bgX, bgY, bgWidth, bgHeight);

    // Innerer Lichtkante (3D-Effekt) - Hellere Farbe oben/links
    state.ctx.strokeStyle = 'rgba(244, 228, 193, 0.8)'; // --text-light
    state.ctx.lineWidth = 1;
    state.ctx.beginPath();
    state.ctx.moveTo(bgX + 1, bgY + bgHeight - 1);
    state.ctx.lineTo(bgX + 1, bgY + 1);
    state.ctx.lineTo(bgX + bgWidth - 1, bgY + 1);
    state.ctx.stroke();

    // Schatten unten/rechts für 3D-Effekt
    state.ctx.strokeStyle = 'rgba(92, 58, 30, 0.5)';
    state.ctx.beginPath();
    state.ctx.moveTo(bgX + bgWidth - 1, bgY + 1);
    state.ctx.lineTo(bgX + bgWidth - 1, bgY + bgHeight - 1);
    state.ctx.lineTo(bgX + 1, bgY + bgHeight - 1);
    state.ctx.stroke();

    // Text zeichnen - Dunkle Farbe (#2c1810)
    state.ctx.fillStyle = 'rgb(44, 24, 16)';
    state.ctx.fillText(text, Math.floor(tooltipX), Math.floor(tooltipY));
  });
}
