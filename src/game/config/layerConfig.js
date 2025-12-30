/**
 * Layer-Konfiguration für die Map
 * Definiert welche Layer sichtbar sind und Kollision haben
 */
export const layerConfig = {
  'Floor': { visible: true, collision: false },
  'Walls': { visible: true, collision: false },
  'Moebel': { visible: true, collision: false },
  'Gegenstaende': { visible: true, collision: false },
  'Roof': { visible: true, collision: false },
  'Collision': { visible: false, collision: true },
};
