// src/game/CameraManager.js
import { SCALE } from "../constants/scale.js";

export default class CameraManager {
  constructor(canvas, mapWidth, mapHeight) {
    this.canvas = canvas;
    this.mapWidth = mapWidth; // Logische Map-Breite (ohne SCALE)
    this.mapHeight = mapHeight; // Logische Map-Höhe (ohne SCALE)

    // Kamera-Position (in logischen Koordinaten)
    this.x = 0;
    this.y = 0;

    // Viewport-Größe (in logischen Koordinaten)
    this.viewportWidth = canvas.width / SCALE;
    this.viewportHeight = canvas.height / SCALE;

    // Smooth following
    this.smoothness = 0.1; // Wie schnell die Kamera folgt (0.1 = sanft, 1 = sofort)

    // Puffer - erlaubt Kamera über Map-Grenzen hinaus zu scrollen
    this.padding = 32; 

    // Wenn false: Ziel bleibt immer im Viewport-Zentrum, auch an Map-Rändern (schwarze Bereiche möglich).
    // Wenn true: Kamera wird an Map-Grenzen begrenzt.
    this.clampToMap = false;

    // Target position (wohin die Kamera bewegen soll)
    this.targetX = 0;
    this.targetY = 0;
  }

  // Folgt einem Ziel (z.B. dem Spieler)
  follow(targetX, targetY, targetWidth, targetHeight) {
    // Zentriere die Kamera auf das Ziel
    this.targetX = targetX + targetWidth / 2 - this.viewportWidth / 2;
    this.targetY = targetY + targetHeight / 2 - this.viewportHeight / 2;

    if (this.clampToMap) {
      // Begrenze die Kamera auf die Map MIT Puffer (nur horizontal)
      const minX = -this.padding; // Puffer nach links
      const minY = 0; // Kein Puffer nach oben
      const maxX = this.mapWidth - this.viewportWidth + this.padding; // Puffer nach rechts
      const maxY = Math.max(0, this.mapHeight - this.viewportHeight); // Kein Puffer nach unten

      this.targetX = Math.max(minX, Math.min(this.targetX, maxX));
      this.targetY = Math.max(minY, Math.min(this.targetY, maxY));
    }

    // Smooth interpolation
    this.x += (this.targetX - this.x) * this.smoothness;
    this.y += (this.targetY - this.y) * this.smoothness;
  }

  // Wendet die Kamera-Transformation auf den Canvas-Context an
  apply(ctx) {
    ctx.save();
    ctx.scale(SCALE, SCALE);
    
      ctx.translate(
        -Math.floor(this.x), 
        -Math.floor(this.y)
    );
  }

  // Setzt die Transformation zurück
  reset(ctx) {
    ctx.restore();
  }

  // Konvertiert Bildschirm-Koordinaten zu Welt-Koordinaten
  screenToWorld(screenX, screenY) {
    return {
      x: screenX / SCALE + this.x,
      y: screenY / SCALE + this.y
    };
  }

  // Konvertiert Welt-Koordinaten zu Bildschirm-Koordinaten
  worldToScreen(worldX, worldY) {
    return {
      x: (worldX - this.x) * SCALE,
      y: (worldY - this.y) * SCALE
    };
  }

  // Prüft ob ein Objekt im sichtbaren Bereich ist (Culling)
  isInView(x, y, width, height) {
    return !(
      x + width < this.x ||
      x > this.x + this.viewportWidth ||
      y + height < this.y ||
      y > this.y + this.viewportHeight
    );
  }

  // Aktualisiert die Viewport-Größe (z.B. bei Fenster-Resize)
  updateViewportSize(canvasWidth, canvasHeight) {
    this.viewportWidth = canvasWidth / SCALE;
    this.viewportHeight = canvasHeight / SCALE;
  }
}
