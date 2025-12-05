export default class Character {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 32;  // Hochskaliert von 16px
        this.height = 32;
        this.speed = 2;
        
        // 0:Rechts, 1:Oben, 2:Links, 3:Unten
        this.direction = 3; 

        // --- BILDER LADEN ---
        this.loaded = false;
        
        this.idleImage = new Image();
        this.idleImage.src = './Characters_free/Adam_idle_16x16.png'; // Pfad prüfen!

        this.runImage = new Image();
        this.runImage.src = './Characters_free/Adam_run_16x16.png'; // Pfad prüfen!

        // Warten bis beide Bilder geladen sind
        let imagesLoaded = 0;
        const onImageLoad = () => {
            imagesLoaded++;
            if (imagesLoaded === 2) this.loaded = true;
        };
        this.idleImage.onload = onImageLoad;
        this.runImage.onload = onImageLoad;

        // --- ANIMATION ---
        this.isMoving = false;
        this.currentFrame = 0;   
        this.frameTimer = 0;     
        this.frameSpeed = 7; // Geschwindigkeit der Animation
        this.framesPerDirection = 6; // Frames pro Laufrichtung im Sprite
    }

    update(keys) {
        this.isMoving = false;

        // WASD Steuerung
        if (keys['w']) { this.y -= this.speed; this.direction = 1; this.isMoving = true; }
        if (keys['s']) { this.y += this.speed; this.direction = 3; this.isMoving = true; }
        if (keys['a']) { this.x -= this.speed; this.direction = 2; this.isMoving = true; }
        if (keys['d']) { this.x += this.speed; this.direction = 0; this.isMoving = true; }

        // Animation berechnen
        if (this.isMoving) {
            this.frameTimer++;
            if (this.frameTimer > this.frameSpeed) {
                this.frameTimer = 0;
                this.currentFrame++;
                if (this.currentFrame >= this.framesPerDirection) {
                    this.currentFrame = 0;
                }
            }
        } else {
            this.currentFrame = 0;
            this.frameTimer = 0;
        }
    }

    draw(ctx) {
        if (!this.loaded) return;

        const frameSize = 16; 
        let imgToDraw;
        let srcX;

        if (this.isMoving) {
            imgToDraw = this.runImage;
            // Berechnung: (Richtung * AnzahlFrames + AktuellerFrame) * PixelGröße
            const totalFrameIndex = (this.direction * this.framesPerDirection) + this.currentFrame;
            srcX = totalFrameIndex * frameSize;
        } else {
            imgToDraw = this.idleImage;
            // Idle: Einfache Berechnung nach Richtung
            srcX = this.direction * frameSize;
        }

        ctx.drawImage(
            imgToDraw,
            srcX, 0, frameSize, frameSize, // Quelle
            this.x, this.y, this.width, this.height // Ziel
        );
    }
}