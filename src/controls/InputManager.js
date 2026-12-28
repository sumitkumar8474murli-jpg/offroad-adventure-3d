/**
 * Unified input controller combining PC keyboard controls and multi-touch mobile controls.
 * Produces normalized driving state every frame: { throttle, brake, steer, handbrake, horn }.
 */
export class InputManager {
  constructor({ onCameraCycle, onReset, onToggleHeadlights, onTogglePause, onToggleMute, onHornChange, onInteract } = {}) {
    this.onCameraCycle = onCameraCycle;
    this.onReset = onReset;
    this.onToggleHeadlights = onToggleHeadlights;
    this.onTogglePause = onTogglePause;
    this.onToggleMute = onToggleMute;
    this.onHornChange = onHornChange;
    this.onInteract = onInteract;

    // When false (menus / paused / garage), driving inputs zero out cleanly.
    this.drivingEnabled = false;

    // Keyboard state
    this.keys = new Set();

    // Active touch button state (keyed by action name -> set of active pointerIds)
    this.touchPointers = {
      left: new Set(),
      right: new Set(),
      gas: new Set(),
      brake: new Set(),
      handbrake: new Set(),
      horn: new Set(),
    };

    // Detect primary touch device
    this.isTouchDevice =
      (typeof window !== 'undefined' &&
        (window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window)) ||
      false;

    // Normalized output consumed by JeepVehicle & SoundManager
    this.state = {
      throttle: 0,
      brake: 0,
      steer: 0, // +1 = left, -1 = right
      handbrake: false,
      horn: false,
    };

    this.virtualWheelSteer = 0; // -1..+1 continuous from Virtual Steering Wheel touch control
    this._lastHorn = false;

    this._boundKeyDown = this._handleKeyDown.bind(this);
    this._boundKeyUp = this._handleKeyUp.bind(this);
    this._boundBlur = this._handleBlur.bind(this);

    window.addEventListener('keydown', this._boundKeyDown, { passive: false });
    window.addEventListener('keyup', this._boundKeyUp);
    window.addEventListener('blur', this._boundBlur);
  }

  setVirtualWheelSteer(val) {
    this.virtualWheelSteer = Math.max(-1, Math.min(1, Number(val) || 0));
  }

  setDrivingEnabled(enabled) {
    this.drivingEnabled = Boolean(enabled);
    if (!this.drivingEnabled) {
      this.virtualWheelSteer = 0;
      this._releaseHornIfActive();
    }
  }

  _releaseHornIfActive() {
    if (this._lastHorn) {
      this._lastHorn = false;
      this.state.horn = false;
      if (this.onHornChange) this.onHornChange(false);
    }
  }

  _handleKeyDown(e) {
    const code = e.code;
    const isGameKey =
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space';

    if (isGameKey && this.drivingEnabled) {
      e.preventDefault();
    }

    // One-shot shortcuts
    if (!e.repeat) {
      if (code === 'Escape' || code === 'KeyP') {
        if (this.onTogglePause) {
          this.onTogglePause();
          return;
        }
      } else if (code === 'KeyM' && this.onToggleMute) {
        this.onToggleMute();
      } else if (this.drivingEnabled) {
        if (code === 'KeyC' && this.onCameraCycle) {
          this.onCameraCycle();
        } else if (code === 'KeyR' && this.onReset) {
          this.onReset(e.shiftKey);
        } else if (code === 'KeyL' && this.onToggleHeadlights) {
          this.onToggleHeadlights();
        } else if ((code === 'KeyE' || code === 'KeyF') && this.onInteract) {
          this.onInteract();
        }
      }
    }

    this.keys.add(code);
  }

  _handleKeyUp(e) {
    this.keys.delete(e.code);
  }

  _handleBlur() {
    this.keys.clear();
    this.virtualWheelSteer = 0;
    for (const set of Object.values(this.touchPointers)) {
      set.clear();
    }
    this._releaseHornIfActive();
  }

  /**
   * Attaches multi-touch-safe pointer listeners to an on-screen control button.
   */
  bindTouchButton(button, action) {
    if (!button || !this.touchPointers[action]) return;

    const activate = (e) => {
      e.preventDefault();
      try {
        button.setPointerCapture(e.pointerId);
      } catch {
        // Fallback if pointer capture is unavailable
      }
      this.touchPointers[action].add(e.pointerId);
      button.classList.add('is-pressed');
      button.setAttribute('aria-pressed', 'true');
    };

    const deactivate = (e) => {
      this.touchPointers[action].delete(e.pointerId);
      if (this.touchPointers[action].size === 0) {
        button.classList.remove('is-pressed');
        button.setAttribute('aria-pressed', 'false');
      }
    };

    button.addEventListener('pointerdown', activate, { passive: false });
    button.addEventListener('pointerup', deactivate);
    button.addEventListener('pointercancel', deactivate);
    button.addEventListener('lostpointercapture', deactivate);
    button.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /**
   * Updates and returns the combined PC + Mobile control state.
   */
  update() {
    if (!this.drivingEnabled) {
      this.state.throttle = 0;
      this.state.brake = 0;
      this.state.steer = 0;
      this.state.handbrake = false;
      this._releaseHornIfActive();
      return this.state;
    }

    const keyGas = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const keyBrake = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const keyLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const keyRight = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const keyHandbrake = this.keys.has('Space');
    const keyHorn = this.keys.has('KeyH');

    const touchGas = this.touchPointers.gas.size > 0;
    const touchBrake = this.touchPointers.brake.size > 0;
    const touchLeft = this.touchPointers.left.size > 0;
    const touchRight = this.touchPointers.right.size > 0;
    const touchHandbrake = this.touchPointers.handbrake.size > 0;
    const touchHorn = this.touchPointers.horn.size > 0;

    const throttle = keyGas || touchGas ? 1 : 0;
    const brake = keyBrake || touchBrake ? 1 : 0;

    let steer = 0;
    if (keyLeft || touchLeft) steer += 1;
    if (keyRight || touchRight) steer -= 1;
    if (steer === 0 && Math.abs(this.virtualWheelSteer) > 0.02) {
      steer = this.virtualWheelSteer;
    }

    const horn = keyHorn || touchHorn;
    if (horn !== this._lastHorn) {
      this._lastHorn = horn;
      if (this.onHornChange) this.onHornChange(horn);
    }

    this.state.throttle = throttle;
    this.state.brake = brake;
    this.state.steer = steer;
    this.state.handbrake = keyHandbrake || touchHandbrake;
    this.state.horn = horn;

    return this.state;
  }

  dispose() {
    window.removeEventListener('keydown', this._boundKeyDown);
    window.removeEventListener('keyup', this._boundKeyUp);
    window.removeEventListener('blur', this._boundBlur);
  }
}
