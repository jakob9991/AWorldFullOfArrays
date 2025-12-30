/**
 * Interaction Module Barrel Export
 * Zentraler Export aller Interaction-Funktionen
 */



export { getObjectInFront, getNearbyObjects } from './objectDetection.js';
export { handleInteraction } from './interactionHandler.js';

export { placeFirstInventoryItem } from './inventory.js';
export { updateArrayPanelIfNeeded, updateArrayPanel } from './arrayPanel.js';
export { drawObjectTooltips } from './tooltips.js';
