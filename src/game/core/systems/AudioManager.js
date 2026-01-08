/**
 * Audio Manager
 * Verwaltet Hintergrundmusik und Sound-Effekte
 */

import successSfxUrl from '../../../assets/sounds/success.mp3?url';
import partSuccessSfxUrl from '../../../assets/sounds/part_success.mp3?url';
import getItemSfxUrl from '../../../assets/sounds/getItem.mp3?url';
import backingMusicUrl from '../../../assets/sounds/background/backing.mp3?url';
import errorSfxUrl from '../../../assets/sounds/error.mp3?url';
export class AudioManager {
  constructor() {
    // Background Music
    this.backgroundMusic = null;
    this.isMusicPlaying = false;
    this.musicVolume = 0.15; // 15% Lauststärke für Musik

    // Sound Effects
    this.soundEffects = new Map();
    this.brokenSounds = new Set();
    this.sfxVolume = 0.5; // 50% Lautstärke für Sound-Effekte

    // Master Volume
    this.masterVolume = 1.0;
    this.isMuted = false;

    this._audioUnlockHandler = null;
    this._fadeAnimationFrameId = null;
    this._activeClones = new Set();

  }

  /**
   * Lädt einen Sound-Effekt
   * @param {string} name - Name des Sound-Effekts
   * @param {string} path - Pfad zur Audio-Datei
   */
  loadSoundEffect(name, path) {
    const audio = new Audio(path);
    audio.volume = this.sfxVolume * this.masterVolume;
    audio.preload = 'auto';
    audio.addEventListener('error', () => {
      this.brokenSounds.add(name);
      console.warn(`[AudioManager] Sound effect failed to load: ${name}`);
    });
    this.soundEffects.set(name, audio);
  }

  /**
   * Spielt einen Sound-Effekt ab
   * @param {string} name - Name des Sound-Effekts
   */
  playSoundEffect(name) {
    if (this.isMuted) return;
    if (this.brokenSounds.has(name)) return;

    const sound = this.soundEffects.get(name);
    if (sound) {
      // Klone das Audio-Element, damit es mehrfach gleichzeitig abgespielt werden kann
      const soundClone = sound.cloneNode();
      soundClone.volume = this.sfxVolume * this.masterVolume;

      // Track the clone
      this._activeClones.add(soundClone);

      // Clean up when finished
      soundClone.addEventListener('ended', () => {
        this._activeClones.delete(soundClone);
      });

      soundClone.addEventListener('error', () => {
        this._activeClones.delete(soundClone);
      });

      soundClone.play().catch(err => {
        this._activeClones.delete(soundClone);
        if (!this.brokenSounds.has(name)) {
          this.brokenSounds.add(name);
          console.warn(`[AudioManager] Sound effect disabled (playback failed): ${name}`);
        }
        console.warn(`[AudioManager] Failed to play sound effect ${name}:`, err);
      });
    } else {
      console.warn(`[AudioManager] Sound effect not found: ${name}`);
    }
  }

  /**
   * Lädt Hintergrundmusik
   * @param {string} path - Pfad zur Audio-Datei
   */
  loadBackgroundMusic(path) {
    this.backgroundMusic = new Audio(path);
    this.backgroundMusic.loop = true;
    this.backgroundMusic.volume = this.musicVolume * this.masterVolume;
    this.backgroundMusic.preload = 'auto';
  }

  /**
   * Startet die Hintergrundmusik
   */
  playBackgroundMusic() {
    if (this.isMuted) return;

    if (this.backgroundMusic && !this.isMusicPlaying) {
      this.backgroundMusic.play().then(() => {
        this.isMusicPlaying = true;
      }).catch(err => {
        console.warn('[AudioManager] Failed to play background music:', err);
      });
    }
  }

  tryAutoplayBackgroundMusic() {
    if (!this.backgroundMusic || this.isMusicPlaying) return;

    const tryStart = async () => {
      if (!this.backgroundMusic) return;

      // Versuch 1: normal (hörbar)
      try {
        this.backgroundMusic.muted = false;
        await this.backgroundMusic.play();
        this.isMusicPlaying = true;
        return;
      } catch (err) {
        console.warn('[AudioManager] Autoplay blocked, retrying muted/unlock:', err);
      }

      // Versuch 2: muted autoplay (oft erlaubt), danach bei User-Geste unmute + fade-in
      try {
        this.backgroundMusic.muted = true;
        await this.backgroundMusic.play();
        this.isMusicPlaying = true;
      } catch (err) {
        console.warn('[AudioManager] Muted autoplay blocked, waiting for user gesture:', err);
      }

      this.installAudioUnlock();
    };

    tryStart();
  }

  installAudioUnlock() {
    if (this._audioUnlockHandler) return;

    const handler = () => {
      this.removeAudioUnlock();
      if (!this.backgroundMusic) return;

      // Cancel any existing fade animation
      if (this._fadeAnimationFrameId !== null) {
        cancelAnimationFrame(this._fadeAnimationFrameId);
        this._fadeAnimationFrameId = null;
      }

      // Fade-in auf Ziel-Lautstärke
      const targetVolume = this.musicVolume * this.masterVolume;
      this.backgroundMusic.muted = false;
      this.backgroundMusic.volume = 0;

      // Sicherstellen, dass sie wirklich läuft
      this.backgroundMusic.play().catch(() => {});

      const durationMs = 1200;
      const start = performance.now();
      const tick = (now) => {
        if (!this.backgroundMusic) {
          this._fadeAnimationFrameId = null;
          return;
        }
        const t = Math.min(1, (now - start) / durationMs);
        this.backgroundMusic.volume = targetVolume * t;
        if (t < 1) {
          this._fadeAnimationFrameId = requestAnimationFrame(tick);
        } else {
          this._fadeAnimationFrameId = null;
        }
      };
      this._fadeAnimationFrameId = requestAnimationFrame(tick);
    };

    this._audioUnlockHandler = handler;

    const opts = { passive: true };
    document.addEventListener('pointerdown', handler, opts);
    document.addEventListener('keydown', handler, opts);
    document.addEventListener('touchstart', handler, opts);
    document.addEventListener('click', handler, opts);
  }

  removeAudioUnlock() {
  if (!this._audioUnlockHandler) return;
  const handler = this._audioUnlockHandler;
  this._audioUnlockHandler = null;

  const opts = { passive: true };
  document.removeEventListener('pointerdown', handler, opts);
  document.removeEventListener('keydown', handler, opts);
  document.removeEventListener('touchstart', handler, opts);
  document.removeEventListener('click', handler, opts);
}


  /**
   * Stoppt die Hintergrundmusik
   */
  stopBackgroundMusic() {
    if (this.backgroundMusic && this.isMusicPlaying) {
      this.backgroundMusic.pause();
      this.backgroundMusic.currentTime = 0;
      this.isMusicPlaying = false;
    }
  }

  /**
   * Pausiert die Hintergrundmusik
   */
  pauseBackgroundMusic() {
    if (this.backgroundMusic && this.isMusicPlaying) {
      this.backgroundMusic.pause();
      this.isMusicPlaying = false;
    }
  }

  /**
   * Setzt die Lautstärke der Hintergrundmusik
   * @param {number} volume - Lautstärke (0.0 - 1.0)
   */
  setMusicVolume(volume) {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    if (this.backgroundMusic) {
      this.backgroundMusic.volume = this.musicVolume * this.masterVolume;
    }
  }

  /**
   * Setzt die Lautstärke der Sound-Effekte
   * @param {number} volume - Lautstärke (0.0 - 1.0)
   */
  setSfxVolume(volume) {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
  }

  /**
   * Setzt die Master-Lautstärke
   * @param {number} volume - Lautstärke (0.0 - 1.0)
   */
  setMasterVolume(volume) {
    this.masterVolume = Math.max(0, Math.min(1, volume));

    // Update background music volume
    if (this.backgroundMusic) {
      this.backgroundMusic.volume = this.musicVolume * this.masterVolume;
    }

  }

  /**
   * Schaltet Audio stumm/laut
   */
  toggleMute() {
    this.isMuted = !this.isMuted;

    if (this.isMuted) {
      // Mute all
      if (this.backgroundMusic) {
        this.backgroundMusic.volume = 0;
      }
    } else {
      // Unmute
      if (this.backgroundMusic) {
        this.backgroundMusic.volume = this.musicVolume * this.masterVolume;
      }
    }
  }

  /**
   * Initialisiert Standard-Sound-Effekte
   */
  initDefaultSounds() {
    // Success Sound für Quest-Completion
    this.loadSoundEffect('success', successSfxUrl);
    this.loadSoundEffect('part_success', partSuccessSfxUrl);
    this.loadSoundEffect('error', errorSfxUrl);
    // Get Item Sound für Item-Sammlung
    this.loadSoundEffect('getItem', getItemSfxUrl);

    // Background Music (leise)
    this.loadBackgroundMusic(backingMusicUrl);
    this.setMusicVolume(0.12);
    this.installAudioUnlock();

    // Hier können weitere Standard-Sounds geladen werden:
    // this.loadSoundEffect('click', './src/assets/sounds/click.mp3');
    // this.loadSoundEffect('error', './src/assets/sounds/error.mp3');
  }

  /**
   * Gibt alle geladenen Ressourcen frei
   */
  dispose() {
    this.removeAudioUnlock();

    // Cancel any active fade animation
    if (this._fadeAnimationFrameId !== null) {
      cancelAnimationFrame(this._fadeAnimationFrameId);
      this._fadeAnimationFrameId = null;
    }

    // Stop and cleanup all active sound clones
    this._activeClones.forEach(clone => {
      clone.pause();
      clone.src = '';
    });
    this._activeClones.clear();

    if (this.backgroundMusic) {
      this.stopBackgroundMusic();
      this.backgroundMusic = null;
    }

    this.soundEffects.clear();
  }
}
