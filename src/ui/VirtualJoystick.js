import { state } from '../game/core/state/state.js';

/**
 * Virtual Joystick for Mobile
 * Touch-based movement control
 */
export class VirtualJoystick {
  constructor() {
    this.joystick = document.getElementById('virtual-joystick');
    this.outer = this.joystick?.querySelector('.joystick-outer');
    this.inner = this.joystick?.querySelector('.joystick-inner');

    this.active = false;
    this.startX = 0;
    this.startY = 0;
    this.currentX = 0;
    this.currentY = 0;
    this.maxDistance = 35; // Max distance from center

    this.direction = { x: 0, y: 0 }; // Normalized direction

    this._handlers = {
      touchStart: (e) => this.handleTouchStart(e),
      touchMove: (e) => this.handleTouchMove(e),
      touchEnd: (e) => this.handleTouchEnd(e),
      resize: () => this.updateVisibility()
    };

    this.init();
  }

  init() {
    if (!this.joystick || !this.outer || !this.inner) return;

    this.updateVisibility();

    // Add touch event listeners
    this.outer.addEventListener('touchstart', this._handlers.touchStart, { passive: false });
    document.addEventListener('touchmove', this._handlers.touchMove, { passive: false });
    document.addEventListener('touchend', this._handlers.touchEnd, { passive: false });
    window.addEventListener('resize', this._handlers.resize);
    window.addEventListener('orientationchange', this._handlers.resize);

    console.log('[VirtualJoystick] Initialized');
  }

  handleTouchStart(e) {
    e.preventDefault();
    this.active = true;
    this.clearEditorFocus();

    const rect = this.outer.getBoundingClientRect();
    this.startX = rect.left + rect.width / 2;
    this.startY = rect.top + rect.height / 2;
  }

  handleTouchMove(e) {
    if (!this.active) return;
    e.preventDefault();
    this.clearEditorFocus();

    const touch = e.touches[0];
    const deltaX = touch.clientX - this.startX;
    const deltaY = touch.clientY - this.startY;

    // Calculate distance from center
    const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
    const clampedDistance = Math.min(distance, this.maxDistance);

    // Calculate angle
    const angle = Math.atan2(deltaY, deltaX);

    // Calculate clamped position
    this.currentX = Math.cos(angle) * clampedDistance;
    this.currentY = Math.sin(angle) * clampedDistance;

    // Update inner circle position
    this.inner.style.transform = `translate(${this.currentX}px, ${this.currentY}px)`;

    // Calculate normalized direction (-1 to 1)
    this.direction.x = this.currentX / this.maxDistance;
    this.direction.y = this.currentY / this.maxDistance;

    // Update game state with movement direction
    this.updatePlayerMovement();
  }

  handleTouchEnd(e) {
    if (!this.active) return;
    e.preventDefault();

    this.active = false;

    // Reset position
    this.inner.style.transform = 'translate(0, 0)';
    this.currentX = 0;
    this.currentY = 0;
    this.direction = { x: 0, y: 0 };

    // Stop player movement
    this.stopPlayerMovement();
  }

  updatePlayerMovement() {
    if (!state.adam) return;

    // Apply movement based on joystick direction
    // Use same speed as character (120 pixels per second)
    const speed = 120;

    // Update Adam's velocity or position
    // Both X and Y are applied simultaneously for diagonal movement
    if (state.adam.moveWithJoystick) {
      state.adam.moveWithJoystick(this.direction.x * speed, this.direction.y * speed);
    } else {
      // Fallback: Simulate keyboard input
      if (Math.abs(this.direction.x) > 0.2 || Math.abs(this.direction.y) > 0.2) {
        // Determine primary direction
        const absX = Math.abs(this.direction.x);
        const absY = Math.abs(this.direction.y);

        if (absX > absY) {
          // Horizontal movement
          if (this.direction.x > 0) {
            state.adam.targetX = state.adam.x + speed;
          } else {
            state.adam.targetX = state.adam.x - speed;
          }
        } else {
          // Vertical movement
          if (this.direction.y > 0) {
            state.adam.targetY = state.adam.y + speed;
          } else {
            state.adam.targetY = state.adam.y - speed;
          }
        }
      }
    }
  }

  stopPlayerMovement() {
    // Stop player movement when joystick is released
    if (state.adam && state.adam.stopMovement) {
      state.adam.stopMovement();
    }
  }

  clearEditorFocus() {
    if (!state.isEditorFocused) return;

    state.isEditorFocused = false;

    const activeElement = document.activeElement;
    if (activeElement && typeof activeElement.closest === 'function') {
      const isEditorElement = activeElement.closest('#code-editor') || activeElement.closest('#bottom-panel');
      if (isEditorElement && typeof activeElement.blur === 'function') {
        activeElement.blur();
        return;
      }
    }

    if (state.codeEditor?.view?.dom && typeof state.codeEditor.view.dom.blur === 'function') {
      state.codeEditor.view.dom.blur();
    }
  }

  /**
   * Show joystick (e.g., on orientation change)
   */
  show() {
    if (this.joystick) {
      this.joystick.classList.remove('hidden');
    }
  }

  /**
   * Hide joystick
   */
  hide() {
    if (this.joystick) {
      this.joystick.classList.add('hidden');
    }
  }

  updateVisibility() {
    if (!this.joystick) return;

    const isMobile = window.innerWidth <= 1023;
    const isLandscape = window.innerWidth > window.innerHeight;
    const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    if (isMobile && isLandscape && hasTouch) {
      this.show();
    } else {
      this.hide();
    }
  }

  /**
   * Cleanup
   */
  dispose() {
    if (this.outer) {
      this.outer.removeEventListener('touchstart', this._handlers.touchStart);
    }
    document.removeEventListener('touchmove', this._handlers.touchMove);
    document.removeEventListener('touchend', this._handlers.touchEnd);
    window.removeEventListener('resize', this._handlers.resize);
    window.removeEventListener('orientationchange', this._handlers.resize);

    console.log('[VirtualJoystick] Disposed');
  }
}
