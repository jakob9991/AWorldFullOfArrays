import { state } from '../../../core/state/state.js';
import { getNearbyObjects } from './objectDetection.js';

/**
 * Tooltip Renderer
 * Zeichnet Tooltips für Objekte
 */

export function drawObjectTooltips() {
  const nearbyObjects = getNearbyObjects(state.adam.x, state.adam.y, state.adam.width, state.adam.height, 50);

  nearbyObjects.forEach(obj => {
    // Don't show tooltips for invisible objects
    if (obj.visible === false) {
      return;
    }
    const tooltipX = obj.x + obj.width / 2;
    const tooltipY = obj.y - 8; // Etwas über dem Objekt

    // Text-Properties
    const text = obj.name || 'Item';
    state.ctx.font = '12px Arial';
    state.ctx.textAlign = 'center';
    state.ctx.textBaseline = 'bottom';

    // Text-Größe messen
    const metrics = state.ctx.measureText(text);
    const textWidth = metrics.width;
    const textHeight = 12;
    const padding = 4;

    // Hintergrund (abgerundetes Rechteck)
    const bgX = tooltipX - textWidth / 2 - padding;
    const bgY = tooltipY - textHeight - padding;
    const bgWidth = textWidth + padding * 2;
    const bgHeight = textHeight + padding * 2;
    const radius = 4;

    // Hintergrund zeichnen
    state.ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    state.ctx.beginPath();
    state.ctx.moveTo(bgX + radius, bgY);
    state.ctx.lineTo(bgX + bgWidth - radius, bgY);
    state.ctx.quadraticCurveTo(bgX + bgWidth, bgY, bgX + bgWidth, bgY + radius);
    state.ctx.lineTo(bgX + bgWidth, bgY + bgHeight - radius);
    state.ctx.quadraticCurveTo(bgX + bgWidth, bgY + bgHeight, bgX + bgWidth - radius, bgY + bgHeight);
    state.ctx.lineTo(bgX + radius, bgY + bgHeight);
    state.ctx.quadraticCurveTo(bgX, bgY + bgHeight, bgX, bgY + bgHeight - radius);
    state.ctx.lineTo(bgX, bgY + radius);
    state.ctx.quadraticCurveTo(bgX, bgY, bgX + radius, bgY);
    state.ctx.closePath();
    state.ctx.fill();

    // Rand zeichnen
    state.ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    state.ctx.lineWidth = 1;
    state.ctx.stroke();

    // Text zeichnen
    state.ctx.fillStyle = 'white';
    state.ctx.fillText(text, tooltipX, tooltipY);
  });
}
