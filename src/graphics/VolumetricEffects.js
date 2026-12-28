import * as THREE from 'three';
import { createSoftParticleTexture } from './PbrTextures.js';

/**
 * Pooled Practical Lights Manager:
 * Limits dynamic local PointLights to a strict tiny mobile-friendly budget (4 max)
 * and smoothly reassigns them to the nearest active lamps, garage bays, watchtower
 * beacons, storm shelter bays, or research camp floodlights as the vehicle drives.
 */
export class PracticalLightsManager {
  constructor(scene, maxLights = 4) {
    this.scene = scene;
    this.maxLights = maxLights;
    this.sources = [];
    this.enabled = true;
    this.lights = [];
    this.group = new THREE.Group();
    this.group.name = 'PracticalLightsPool';
    for (let i = 0; i < maxLights; i++) {
      const pl = new THREE.PointLight('#ffae52', 0, 28, 1.65);
      pl.castShadow = false; // Zero shadow map overhead — crisp colored bounce only!
      pl.visible = false;
      this.group.add(pl);
      this.lights.push({ light: pl, targetInt: 0 });
    }
    this.scene.add(this.group);
    this._tempBest = [];
  }

  setSources(sources = []) {
    this.sources = Array.isArray(sources) ? sources : [];
  }

  setGraphicsPreset(preset, isMobile = false) {
    this.enabled = preset !== 'low';
    this.activeCount = isMobile
      ? preset === 'medium' ? 2 : preset === 'high' ? 2 : 3
      : preset === 'low' ? 0 : preset === 'medium' ? 2 : 4;
    if (!this.enabled) {
      for (const l of this.lights) {
        l.light.intensity = 0;
        l.light.visible = false;
      }
    }
  }

  update(vehiclePos, dt, elapsed, { isDark = false, dustIntensity = 0 } = {}) {
    if (!this.enabled || !vehiclePos || this.sources.length === 0) {
      for (const l of this.lights) {
        l.light.intensity = 0;
        l.light.visible = false;
      }
      return;
    }
    const powerScale = isDark ? 1.0 : dustIntensity > 0.25 ? 0.85 : 0.22;
    const maxDistSq = 95 * 95;
    this._tempBest.length = 0;
    for (let i = 0; i < this.sources.length; i++) {
      const s = this.sources[i];
      const dx = s.x - vehiclePos.x;
      const dz = s.z - vehiclePos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > maxDistSq) continue;
      this._tempBest.push({ s, dSq });
    }
    this._tempBest.sort((a, b) => a.dSq - b.dSq);
    const limit = Math.min(this.activeCount ?? this.maxLights, this.lights.length);
    for (let i = 0; i < this.lights.length; i++) {
      const slot = this.lights[i];
      if (i < limit && i < this._tempBest.length) {
        const { s, dSq } = this._tempBest[i];
        const fade = Math.max(0, 1 - Math.sqrt(dSq) / 95);
        const pulse = s.blink ? 0.55 + Math.abs(Math.sin(elapsed * 3.8)) * 0.65 : 1.0;
        slot.light.visible = true;
        slot.light.color.set(s.color || '#ffae52');
        slot.light.distance = s.distance || 26;
        slot.light.position.set(s.x, s.y, s.z);
        const target = (s.intensity || 16) * powerScale * fade * pulse;
        slot.light.intensity = THREE.MathUtils.lerp(slot.light.intensity, target, Math.min(1, dt * 6));
      } else {
        slot.light.intensity = THREE.MathUtils.lerp(slot.light.intensity, 0, Math.min(1, dt * 6));
        if (slot.light.intensity < 0.08) slot.light.visible = false;
      }
    }
  }

  dispose() {
    this.sources.length = 0;
    this.scene.remove(this.group);
  }
}

/**
 * Pooled Volumetric Steam / Exhaust Plume / Ambient Mist / 3D Sun Light Shafts system.
 * Uses soft radial billboard sprites & additive depth-faded shafts with zero GC churn.
 */
export class VolumetricEffectsManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'VolumetricEffects';
    this.spriteTex = createSoftParticleTexture();
    this.steamEnabled = true;
    this.shaftsEnabled = true;
    this.densityCap = 1.0;

    // 1. Pooled Vehicle Exhaust Steam & Ambient Rising Vapor (28 billboards max)
    this.maxSteam = 28;
    this.steamPool = [];
    this.steamIdx = 0;
    this._steamAccum = 0;
    this._wispAccum = 0;
    for (let i = 0; i < this.maxSteam; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.spriteTex,
        color: '#e8eff5',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.group.add(sp);
      this.steamPool.push({
        sprite: sp,
        mat,
        life: 0,
        maxLife: 1.0,
        vx: 0,
        vy: 0,
        vz: 0,
        startScale: 0.4,
        endScale: 2.2,
        baseOpacity: 0.25,
      });
    }

    // 2. Volumetric 3D Sun/Moon Diagonal Light Shafts piercing sky haze near player
    this.shaftGroup = new THREE.Group();
    this.shaftMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color('#ffecc4') },
        uOpacity: { value: 0.065 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float horiz = sin(vUv.x * 3.14159265);
          float vert = smoothstep(0.0, 0.28, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
          float alpha = pow(max(horiz, 0.0), 1.8) * vert * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    const shaftGeo = new THREE.PlaneGeometry(18, 92);
    this.shafts = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(shaftGeo, this.shaftMat);
      m.position.set((i - 1.5) * 28, 34, (i % 2 === 0 ? -1 : 1) * 24 - 18);
      m.frustumCulled = true;
      this.shaftGroup.add(m);
      this.shafts.push(m);
    }
    this.group.add(this.shaftGroup);
    this.scene.add(this.group);
    this._tempBack = new THREE.Vector3();
  }

  setGraphicsPreset(preset, isMobile = false) {
    this.steamEnabled = preset !== 'low';
    this.shaftsEnabled = isMobile
      ? preset === 'ultra' || preset === 'ultra_high'
      : preset === 'high' || preset === 'ultra' || preset === 'ultra_high';
    this.densityCap =
      preset === 'low' ? 0 : preset === 'medium' ? 0.5 : preset === 'high' ? 0.8 : 1.0;
    this.shaftGroup.visible = this.shaftsEnabled;
    if (!this.steamEnabled) {
      for (const p of this.steamPool) {
        p.life = 0;
        p.sprite.visible = false;
      }
    }
  }

  _spawnSteam(x, y, z, vx, vy, vz, color, startScale, endScale, maxLife, baseOpacity) {
    const p = this.steamPool[this.steamIdx];
    this.steamIdx = (this.steamIdx + 1) % this.maxSteam;
    p.sprite.position.set(x, y, z);
    p.sprite.scale.setScalar(startScale);
    p.sprite.visible = true;
    p.mat.color.set(color);
    p.mat.opacity = baseOpacity;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.startScale = startScale;
    p.endScale = endScale;
    p.baseOpacity = baseOpacity;
  }

  update(dt, elapsed, vehicle, weatherManager, cameraPos, isDesert = false) {
    // 1. Vehicle Exhaust Steam + ambient valley/desert vapor wisps
    if (this.steamEnabled && vehicle?.chassisBody) {
      const vp = vehicle.chassisBody.position;
      const throttleBoost = vehicle.speedKmh > 6 ? 1.4 : 0.75;
      const emitRate = (weatherManager?.isDark || weatherManager?.rainIntensity > 0.1 ? 0.12 : 0.2) / Math.max(0.4, this.densityCap);
      this._steamAccum += dt * throttleBoost;
      if (this._steamAccum >= emitRate && !vehicle.outOfFuel) {
        this._steamAccum = 0;
        this._tempBack.copy(vehicle._tempForward || new THREE.Vector3(0, 0, 1)).multiplyScalar(-2.25);
        this._spawnSteam(
          vp.x + this._tempBack.x + 0.55,
          vp.y - 0.15,
          vp.z + this._tempBack.z,
          (Math.random() - 0.5) * 0.45,
          0.95 + Math.random() * 0.5,
          (Math.random() - 0.5) * 0.45,
          isDesert ? '#ead8c0' : '#dce8f2',
          0.32,
          1.75 + Math.min(1.1, vehicle.speedKmh * 0.015),
          0.95 + Math.random() * 0.45,
          weatherManager?.isDark ? 0.24 : 0.15
        );
      }

      // Ambient drifting low steam/heat wisps around player
      this._wispAccum += dt;
      if (this._wispAccum >= (isDesert ? 0.42 : 0.55)) {
        this._wispAccum = 0;
        const ang = Math.random() * Math.PI * 2;
        const dist = 16 + Math.random() * 34;
        const wx = vp.x + Math.cos(ang) * dist;
        const wz = vp.z + Math.sin(ang) * dist;
        const wy = (vehicle.terrain?.getHeightAt?.(wx, wz) ?? vp.y - 1) + (isDesert ? 0.6 : 1.1);
        this._spawnSteam(
          wx, wy, wz,
          isDesert ? 2.4 + (weatherManager?.dustIntensity || 0) * 5.0 : 0.4,
          isDesert ? 0.65 : 1.1,
          isDesert ? 0.8 : 0.35,
          isDesert ? '#d7ae82' : '#d8ecf4',
          isDesert ? 4.2 : 3.2,
          isDesert ? 10.5 : 8.5,
          2.6 + Math.random() * 1.2,
          isDesert ? 0.11 + (weatherManager?.dustIntensity || 0) * 0.14 : 0.09
        );
      }

      for (const p of this.steamPool) {
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.sprite.visible = false;
          continue;
        }
        const prog = 1 - p.life / p.maxLife;
        p.sprite.position.x += p.vx * dt;
        p.sprite.position.y += p.vy * dt;
        p.sprite.position.z += p.vz * dt;
        p.sprite.scale.setScalar(THREE.MathUtils.lerp(p.startScale, p.endScale, prog));
        const fade = Math.sin(prog * Math.PI);
        p.mat.opacity = p.baseOpacity * fade;
      }
    }

    // 2. Align 3D Volumetric Sun/Moon Light Shafts smoothly along sky light vector
    if (this.shaftsEnabled && cameraPos && weatherManager) {
      const dust = weatherManager.dustIntensity || 0;
      const rain = weatherManager.rainIntensity || 0;
      const sunDir = weatherManager.skyDome?.material?.uniforms?.sunDir?.value;
      const sunCol = weatherManager.skyDome?.material?.uniforms?.sunColor?.value;
      const show = dust < 0.75 && rain < 0.8;
      this.shaftGroup.visible = show;
      if (show && sunDir) {
        this.shaftGroup.position.set(cameraPos.x, cameraPos.y - 8, cameraPos.z);
        this.shaftMat.uniforms.uColor.value.copy(
          weatherManager.isDark ? new THREE.Color('#9ec4f8') : (sunCol || new THREE.Color('#ffecc4'))
        );
        this.shaftMat.uniforms.uOpacity.value =
          weatherManager.isDark ? 0.032 : isDesert ? 0.055 : 0.048;
        const tiltZ = Math.atan2(sunDir.x, Math.max(0.2, sunDir.y));
        const tiltX = Math.atan2(sunDir.z, Math.max(0.2, sunDir.y));
        for (let i = 0; i < this.shafts.length; i++) {
          const s = this.shafts[i];
          s.rotation.set(tiltX * 0.6, Math.sin(elapsed * 0.08 + i) * 0.25 + i * 0.5, -tiltZ * 0.65);
        }
      }
    }
  }

  dispose() {
    this.group.traverse((o) => {
      if (o.isMesh) {
        o.geometry?.dispose?.();
      }
    });
    for (const p of this.steamPool) p.mat.dispose();
    this.shaftMat.dispose();
    this.spriteTex?.dispose?.();
    this.scene.remove(this.group);
  }
}
