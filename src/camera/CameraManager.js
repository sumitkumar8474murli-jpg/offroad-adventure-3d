import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export const CAMERA_MODES = ['FOLLOW', 'COCKPIT', 'ORBIT'];

const MODE_LABELS = {
  FOLLOW: 'Follow',
  COCKPIT: 'Cockpit',
  ORBIT: 'Orbit',
};

/**
 * Manages smooth switching between Third-Person Follow, Cockpit View, and Free Orbit cameras.
 */
export class CameraManager {
  /**
   * @param {THREE.PerspectiveCamera} camera
   * @param {HTMLElement} domElement
   * @param {import('../physics/Terrain.js').Terrain} terrain
   */
  constructor(camera, domElement, terrain) {
    this.camera = camera;
    this.domElement = domElement;
    this.terrain = terrain;

    this.modeIndex = 0;
    this.mode = CAMERA_MODES[this.modeIndex];
    this.showroomMode = null; // null | 'menu' | 'garage'
    this.showroomAngle = 0.65;
    this.shakeAmount = 0;

    // Smooth blend factor when switching camera modes
    this.transitionProgress = 1;
    this.transitionDuration = 0.45;
    this._transitionStartPos = new THREE.Vector3();
    this._transitionStartQuat = new THREE.Quaternion();

    // Free OrbitControls (active only in ORBIT mode)
    this.orbitControls = new OrbitControls(this.camera, this.domElement);
    this.orbitControls.enabled = false;
    this.orbitControls.enableDamping = true;
    this.orbitControls.dampingFactor = 0.08;
    this.orbitControls.enablePan = false;
    this.orbitControls.minDistance = 4.0;
    this.orbitControls.maxDistance = 24.0;
    this.orbitControls.maxPolarAngle = Math.PI * 0.47;
    this.orbitControls.minPolarAngle = 0.14;

    // Reusable math temporaries
    this._vehiclePos = new THREE.Vector3();
    this._vehicleQuat = new THREE.Quaternion();
    this._prevVehiclePos = new THREE.Vector3();
    this._hasPrevPos = false;
    this._desiredPos = new THREE.Vector3();
    this._desiredLook = new THREE.Vector3();
    this._smoothPos = new THREE.Vector3(0, 4.5, -8.5);
    this._smoothLook = new THREE.Vector3(0, 1.4, 2);
    this._tempMatrix = new THREE.Matrix4();
    this._targetQuat = new THREE.Quaternion();
    this._upVec = new THREE.Vector3(0, 1, 0);
    this._forwardVec = new THREE.Vector3();
    this._headOffset = new THREE.Vector3();
    this._cockpitLookOffset = new THREE.Vector3();
  }

  getModeLabel() {
    return MODE_LABELS[this.mode] || this.mode;
  }

  /**
   * Switches between driving camera modes and cinematic turntable showroom modes ('menu' | 'garage' | null).
   */
  setShowroomMode(mode) {
    this._transitionStartPos.copy(this.camera.position);
    this._transitionStartQuat.copy(this.camera.quaternion);
    this.transitionProgress = 0;
    this.showroomMode = mode;
    this.orbitControls.enabled = !mode && this.mode === 'ORBIT';
  }

  setSensitivity(val) {
    const clamped = Math.max(0.4, Math.min(2.0, Number(val) || 1.0));
    this.sensitivity = clamped;
    this.orbitControls.rotateSpeed = clamped;
    this.orbitControls.zoomSpeed = Math.max(0.6, clamped * 0.9);
  }

  addShake(intensity = 0.5) {
    this.shakeAmount = Math.min(0.45, Math.max(this.shakeAmount, intensity * 0.28));
  }

  /**
   * Cycles smoothly to the next camera mode: Follow -> Cockpit -> Orbit -> Follow.
   */
  cycleMode() {
    this._transitionStartPos.copy(this.camera.position);
    this._transitionStartQuat.copy(this.camera.quaternion);
    this.transitionProgress = 0;

    this.modeIndex = (this.modeIndex + 1) % CAMERA_MODES.length;
    this.mode = CAMERA_MODES[this.modeIndex];

    const isOrbit = this.mode === 'ORBIT';
    this.orbitControls.enabled = isOrbit && !this.showroomMode;

    if (isOrbit) {
      // Seed orbit target and camera position nicely behind the vehicle
      this.orbitControls.target.copy(this._vehiclePos).add(new THREE.Vector3(0, 1.1, 0));
      this._forwardVec.set(0, 0, 1).applyQuaternion(this._vehicleQuat).setY(0).normalize();
      const orbitPos = this._vehiclePos
        .clone()
        .addScaledVector(this._forwardVec, -8.2)
        .add(new THREE.Vector3(3.2, 4.2, 0));
      this._desiredPos.copy(orbitPos);
      this.camera.position.copy(orbitPos);
      this.orbitControls.update();
    } else if (this.mode === 'FOLLOW') {
      // Re-prime smoothed follow position from current vehicle heading
      this._forwardVec.set(0, 0, 1).applyQuaternion(this._vehicleQuat).setY(0).normalize();
      this._smoothPos
        .copy(this._vehiclePos)
        .addScaledVector(this._forwardVec, -7.8)
        .add(new THREE.Vector3(0, 3.6, 0));
      this._smoothLook.copy(this._vehiclePos).addScaledVector(this._forwardVec, 3.0);
    }

    return this.mode;
  }

  /**
   * Immediately snaps the camera behind the Jeep (used on spawn/hard reset).
   * @param {import('../physics/JeepVehicle.js').JeepVehicle} vehicle
   */
  snapToVehicle(vehicle) {
    vehicle.getWorldTransform(this._vehiclePos, this._vehicleQuat);
    this._prevVehiclePos.copy(this._vehiclePos);
    this._hasPrevPos = true;

    this._forwardVec.set(0, 0, 1).applyQuaternion(this._vehicleQuat).setY(0).normalize();
    this._smoothPos
      .copy(this._vehiclePos)
      .addScaledVector(this._forwardVec, -8.0)
      .add(new THREE.Vector3(0, 3.8, 0));
    this._smoothLook.copy(this._vehiclePos).add(new THREE.Vector3(0, 1.1, 0)).addScaledVector(this._forwardVec, 3.5);

    this.camera.position.copy(this._smoothPos);
    this.camera.lookAt(this._smoothLook);
    this.orbitControls.target.copy(this._vehiclePos).add(new THREE.Vector3(0, 1.1, 0));
    this.transitionProgress = 1;
  }

  /**
   * Updates camera transform each frame based on active camera mode.
   * @param {import('../physics/JeepVehicle.js').JeepVehicle} vehicle
   * @param {number} dt
   * @param {number} elapsedTime
   */
  update(vehicle, dt, elapsedTime) {
    vehicle.getWorldTransform(this._vehiclePos, this._vehicleQuat);

    if (!this._hasPrevPos) {
      this._prevVehiclePos.copy(this._vehiclePos);
      this._hasPrevPos = true;
    }

    // Track delta displacement so OrbitControls rides smoothly alongside the Jeep
    const deltaX = this._vehiclePos.x - this._prevVehiclePos.x;
    const deltaY = this._vehiclePos.y - this._prevVehiclePos.y;
    const deltaZ = this._vehiclePos.z - this._prevVehiclePos.z;
    this._prevVehiclePos.copy(this._vehiclePos);

    // Cinematic showroom orbit while in Main Menu or Garage
    if (this.showroomMode) {
      const isGarage = this.showroomMode === 'garage';
      const isBike = vehicle?.vehicleModelId === 'expedition';
      this.showroomAngle += dt * (isGarage ? 0.28 : 0.18);
      const radius = isGarage ? (isBike ? 4.8 : 6.8) : (isBike ? 5.6 : 7.8);
      const height = isGarage ? (isBike ? 1.55 : 2.55) : (isBike ? 1.95 : 3.0);
      const sinA = Math.sin(this.showroomAngle);
      const cosA = Math.cos(this.showroomAngle);

      this._desiredPos.set(
        this._vehiclePos.x + sinA * radius,
        this._vehiclePos.y + height,
        this._vehiclePos.z + cosA * radius
      );
      // Shift look target toward camera's screen-right so the vehicle sits cleanly centered in the left open viewport
      const shiftRight = isGarage ? (isBike ? 1.0 : 1.45) : 0;
      const rightX = cosA * shiftRight;
      const rightZ = -sinA * shiftRight;
      this._desiredLook.set(
        this._vehiclePos.x + rightX,
        this._vehiclePos.y + (isBike ? 0.25 : 0.72),
        this._vehiclePos.z + rightZ
      );
      this._tempMatrix.lookAt(this._desiredPos, this._desiredLook, this._upVec);
      this._targetQuat.setFromRotationMatrix(this._tempMatrix);
      this._applyWithTransition(this._desiredPos, this._targetQuat, dt);
      return;
    }

    if (this.shakeAmount > 0.002) {
      this.shakeAmount = Math.max(0, this.shakeAmount - dt * 1.4);
    } else {
      this.shakeAmount = 0;
    }

    if (this.mode === 'FOLLOW') {
      // Dynamic chase distance pulls back slightly with speed
      const speedPull = Math.min(2.6, vehicle.speedKmh / 38);
      this._forwardVec.set(0, 0, 1).applyQuaternion(this._vehicleQuat);
      this._forwardVec.y = THREE.MathUtils.clamp(this._forwardVec.y * 0.25, -0.15, 0.2);
      this._forwardVec.normalize();

      this._desiredPos
        .copy(this._vehiclePos)
        .addScaledVector(this._forwardVec, -(7.9 + speedPull))
        .add(new THREE.Vector3(0, 3.45 + speedPull * 0.28, 0));

      // Keep camera comfortably above terrain surface
      const groundAtCam = this.terrain.getHeightAt(this._desiredPos.x, this._desiredPos.z);
      if (this._desiredPos.y < groundAtCam + 1.45) {
        this._desiredPos.y = groundAtCam + 1.45;
      }

      this._desiredLook
        .copy(this._vehiclePos)
        .add(new THREE.Vector3(0, 1.05, 0))
        .addScaledVector(this._forwardVec, 3.8);

      const posLerp = 1 - Math.exp(-6.2 * dt);
      const lookLerp = 1 - Math.exp(-9.5 * dt);
      this._smoothPos.lerp(this._desiredPos, posLerp);
      this._smoothLook.lerp(this._desiredLook, lookLerp);

      // Compute target orientation
      this._tempMatrix.lookAt(this._smoothPos, this._smoothLook, this._upVec);
      this._targetQuat.setFromRotationMatrix(this._tempMatrix);

      // Apply slight FOV punch for exhilarating speed sensation (up to 275+ KM/H)
      const targetFov = 58 + Math.min(16, vehicle.speedKmh * 0.08);
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 4));
        this.camera.updateProjectionMatrix();
      }

      this._applyWithTransition(this._smoothPos, this._targetQuat, dt);
    } else if (this.mode === 'COCKPIT') {
      // Driver eye position inside left front seat (+X) or centered behind windscreen on Ninja H2R
      const isBike = vehicle?.vehicleModelId === 'expedition';
      const rumble = Math.min(1, vehicle.speedKmh / 45) * (vehicle.wheelsOnGround > 0 ? 0.014 : 0.004);
      const bobX = Math.sin(elapsedTime * 21.3) * rumble;
      const bobY = Math.cos(elapsedTime * 17.7) * rumble;

      if (isBike) {
        this._headOffset.set(bobX, 0.96 + bobY, -0.05);
        this._cockpitLookOffset.set(0, 0.56, 5.4);
      } else {
        this._headOffset.set(0.39 + bobX, 1.11 + bobY, -0.34);
        this._cockpitLookOffset.set(0.32, 0.56, 5.4);
      }
      this._headOffset.applyQuaternion(this._vehicleQuat).add(this._vehiclePos);
      this._cockpitLookOffset.applyQuaternion(this._vehicleQuat).add(this._vehiclePos);

      // Use vehicle up vector slightly blended with world up for natural head stabilization
      const localUp = this._forwardVec.set(0, 1, 0).applyQuaternion(this._vehicleQuat).lerp(this._upVec, 0.35).normalize();
      this._tempMatrix.lookAt(this._headOffset, this._cockpitLookOffset, localUp);
      this._targetQuat.setFromRotationMatrix(this._tempMatrix);

      if (Math.abs(this.camera.fov - 72) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 72, Math.min(1, dt * 6));
        this.camera.updateProjectionMatrix();
      }

      this._applyWithTransition(this._headOffset, this._targetQuat, dt);
    } else if (this.mode === 'ORBIT') {
      // Shift both orbit target and camera position with the Jeep so user can orbit freely while driving
      this.orbitControls.target.x += deltaX;
      this.orbitControls.target.y += deltaY;
      this.orbitControls.target.z += deltaZ;
      this.camera.position.x += deltaX;
      this.camera.position.y += deltaY;
      this.camera.position.z += deltaZ;

      this.orbitControls.update();

      // Prevent orbit camera from dipping underneath terrain
      const groundAtCam = this.terrain.getHeightAt(this.camera.position.x, this.camera.position.z);
      if (this.camera.position.y < groundAtCam + 1.1) {
        this.camera.position.y = groundAtCam + 1.1;
      }

      if (Math.abs(this.camera.fov - 56) > 0.05) {
        this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 56, Math.min(1, dt * 4));
        this.camera.updateProjectionMatrix();
      }
    }
  }

  _applyWithTransition(targetPos, targetQuat, dt) {
    if (this.transitionProgress < 1) {
      this.transitionProgress = Math.min(1, this.transitionProgress + dt / this.transitionDuration);
      // Cubic ease-out for silky camera transitions
      const t = 1 - Math.pow(1 - this.transitionProgress, 3);
      this.camera.position.lerpVectors(this._transitionStartPos, targetPos, t);
      this.camera.quaternion.slerpQuaternions(this._transitionStartQuat, targetQuat, t);
    } else {
      this.camera.position.copy(targetPos);
      this.camera.quaternion.copy(targetQuat);
    }

    if (this.shakeAmount > 0.002 && !this.showroomMode) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmount;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmount;
    }
  }

  dispose() {
    this.orbitControls.dispose();
  }
}
