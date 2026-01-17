import { state } from "./core/state/state";

export class SceneTransition {
  constructor() {
    this.active = false;
    this.type = 'curtains';
    this.progress = 0;
    this.speed = 0.01;
    
    // NEU: Logik für die Wartezeit (Fake Loading)
    this.mode = 'opening'; // 'waiting' oder 'opening'
    this.waitTimer = 0;
    
    // Cache für Grid-Effekte
    this.gridSize = 40;
    this.tiles = [];
  }

  /**
   * Startet die Transition
   * @param {string} type - 'curtains', 'diamond-wave', 'fade'
   * @param {number} speed - Wie schnell es aufgeht (niedriger = langsamer)
   * @param {number} waitDuration - Wie viele Frames (60 = 1sek) es dunkel bleiben soll
   */
  start(type = 'curtains', speed = 0.008, waitDuration = 80) { // 0.008 ist schön langsam, 80 Frames Wartezeit
    this.active = true;
    this.type = type;
    this.speed = speed;
    
    // Wir starten im "Warte-Modus" (Bildschirm zu)
    this.mode = 'waiting';
    this.waitTimer = waitDuration;
    this.progress = 0; // 0 = Komplett zu

    if (type === 'diamond-wave') {
      this.setupDiamondGrid();
    }
  }

  setupDiamondGrid() {
    // ... (Dein Grid Code von vorhin bleibt hier gleich) ...
    // Falls du den Code nicht mehr hast, sag Bescheid, ich füg ihn wieder ein.
    // Für 'curtains' brauchst du das hier aber nicht.
    this.tiles = [];
    if (!state.canvas) return;
    const w = state.canvas.width;
    const h = state.canvas.height;
    const cols = Math.ceil(w / this.gridSize) + 2;
    const rows = Math.ceil(h / this.gridSize) + 2;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const delay = (x + y) / (cols + rows); 
        this.tiles.push({ x: x * this.gridSize, y: y * this.gridSize, delay: delay });
      }
    }
  }

  update() {
    if (!this.active) return;

    // PHASE 1: WARTEN (Fake Loading Screen)
    if (this.mode === 'waiting') {
      this.waitTimer--;
      if (this.waitTimer <= 0) {
        this.mode = 'opening'; // Jetzt geht's los
      }
      return;
    }

    // PHASE 2: ÖFFNEN
    this.progress += this.speed;

    if (this.progress >= 1.2) { // Kleiner Puffer am Ende
      this.progress = 1;
      this.active = false;
    }
  }

  draw(ctx) {
    if (!ctx) return;
    // Wenn inaktiv, nichts zeichnen
    if (!this.active) return;

    const w = ctx.canvas.width;
    const h = ctx.canvas.height;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0); 

    // Hintergrundfarbe (Dein dunkles Braun)
    ctx.fillStyle = '#2c1810';

    // === ZEICHNEN DES EFFEKTS ===

    if (this.type === 'curtains') {
      // Easing für weiche Bewegung
      // Wenn wir warten, ist t = 0. Wenn wir öffnen, wächst t.
      const t = this.mode === 'waiting' ? 0 : Math.min(1, this.progress);
      
      // "Ease In Out" für sehr geschmeidigen Start
      const ease = t < .5 ? 2 * t * t : -1 + (4 - 2 * t) * t;

      const openWidth = (w / 2) * ease;

      // Linker Vorhang
      ctx.fillRect(0 - openWidth, 0, w / 2, h);
      
      // Rechter Vorhang
      ctx.fillRect(w / 2 + openWidth, 0, w / 2, h);

      // Die goldene Kante (nur zeichnen wenn noch nicht ganz offen)
      if (t < 1) {
        ctx.fillStyle = '#c67c3b'; // Accent Orange
        ctx.fillRect((w/2) - openWidth - 4, 0, 4, h); 
        ctx.fillRect((w/2) + openWidth, 0, 4, h);
      }

      // === LADE-TEXT (Nur während der Wartezeit) ===
      if (this.mode === 'waiting') {
        this.drawLoadingText(ctx, w, h);
      }
    } 
    
   
    ctx.restore();
  }

  // Hilfsfunktion für den "Loading..." Text
  drawLoadingText(ctx, w, h) {
    ctx.font = '12px "Press Start 2P"'; // Dein Retro Font
    ctx.fillStyle = '#e8d4a8'; // Dein Hell-Beige
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    // Kleiner Blink-Effekt
    const opacity = (Math.sin(Date.now() / 200) + 1) / 2 * 0.5 + 0.5;
    ctx.globalAlpha = opacity;
    
    ctx.fillText("INITIALIZING WORLD...", w / 2, h - 50); // Unten mittig
    
    // Optional: Kleiner Ladebalken
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#5c3a1e'; // Dunkelbraun Hintergrund
    ctx.fillRect(w/2 - 50, h - 30, 100, 4);
    
    ctx.fillStyle = '#c67c3b'; // Orange Füllung (animiert)
    // Balken füllt sich basierend auf dem waitTimer
    // waitTimer geht von 80 -> 0, wir wollen 0 -> 100 breite
    const percentage = 1 - (this.waitTimer / 80); 
    ctx.fillRect(w/2 - 50, h - 30, 100 * percentage, 4);
  }
}