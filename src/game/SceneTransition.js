import { state } from './core/state/state.js';

export class SceneTransition {
  constructor() {
    this.active = false;
    this.type = 'fade';
    this.progress = 1;
    this.speed = 0.02;
    this.tiles = [];
    this.gridSize = 32;
  }

  start(type = 'tiles', speed = 0.02) {
    this.active = true;
    this.type = type;
    this.progress = 0;
    this.speed = speed;

    if (type === 'tiles') {
      this.setupTiles();
    }
  }

  setupTiles() {
    this.tiles = [];
    if (!state.canvas) return;

    const cols = Math.ceil(state.canvas.width / this.gridSize);
    const rows = Math.ceil(state.canvas.height / this.gridSize);

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        this.tiles.push({ x: x * this.gridSize, y: y * this.gridSize });
      }
    }

    for (let i = this.tiles.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.tiles[i], this.tiles[j]] = [this.tiles[j], this.tiles[i]];
    }
  }

  update() {
    if (!this.active) return;
    this.progress += this.speed;
    if (this.progress >= 1) {
      this.progress = 1;
      this.active = false;
    }
  }

  draw(ctx) {
    if (!ctx) return;
    if (!this.active && this.progress >= 1) return;

    const w = ctx.canvas.width;
    const h = ctx.canvas.height;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#2c1810';

    if (this.type === 'fade') {
      ctx.globalAlpha = 1 - this.progress;
      ctx.fillRect(0, 0, w, h);
    } else if (this.type === 'iris') {
      const maxRadius = Math.sqrt(w * w + h * h) / 1.5;
      const currentRadius = maxRadius * this.progress;
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.arc(w / 2, h / 2, currentRadius, 0, Math.PI * 2, true);
      ctx.fill();
    } else if (this.type === 'scanline') {
      const yPos = h * this.progress;
      ctx.fillRect(0, yPos, w, h - yPos);
      ctx.fillStyle = '#c67c3b';
      ctx.fillRect(0, yPos, w, 4);
      ctx.shadowColor = '#c67c3b';
      ctx.shadowBlur = 20;
      ctx.fillRect(0, yPos, w, 4);
    } else if (this.type === 'tiles') {
      const totalTiles = this.tiles.length;
      const tilesToHide = Math.floor(totalTiles * this.progress);
      for (let i = tilesToHide; i < totalTiles; i += 1) {
        const tile = this.tiles[i];
        ctx.fillRect(tile.x, tile.y, this.gridSize + 1, this.gridSize + 1);
      }
    }

    ctx.restore();
  }
}
