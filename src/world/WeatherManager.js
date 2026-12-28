import * as THREE from 'three';
import { createRainRippleTexture } from '../graphics/PbrTextures.js';

export const TIME_PRESETS = {
  sunrise: { label: 'Sunrise', t: 0.08 },
  day: { label: 'Day', t: 0.32 },
  sunset: { label: 'Sunset', t: 0.68 },
  night: { label: 'Night', t: 0.90 },
};

export const WEATHER_MODES = {
  clear: { label: 'Clear / Sunny', rain: 0, snow: 0, fogScale: 1.0, cloudDark: 0.0, wetGrip: 1.0 },
  cloudy: { label: 'Cloudy', rain: 0, snow: 0, fogScale: 1.35, cloudDark: 0.25, wetGrip: 0.96 },
  rain: { label: 'Rain', rain: 0.55, snow: 0, fogScale: 1.65, cloudDark: 0.38, wetGrip: 0.78 },
  heavy_rain: { label: 'Heavy Rain', rain: 1.0, snow: 0, fogScale: 2.15, cloudDark: 0.52, wetGrip: 0.64 },
  snow: { label: 'Snowfall', rain: 0, snow: 1.0, fogScale: 1.85, cloudDark: 0.32, wetGrip: 0.72 },
  fog: { label: 'Dense Fog', rain: 0, snow: 0, fogScale: 3.1, cloudDark: 0.28, wetGrip: 0.92 },
  dust_storm: { label: 'Dust Storm', rain: 0, snow: 0, dust: 1.0, fogScale: 5.2, cloudDark: 0.58, wetGrip: 0.78 },
};

/**
 * Manages the dynamic Day/Night lighting cycle, sky dome colors, stars,
 * weather modes (Clear, Cloudy, Rain, Heavy Rain, Snowfall, Fog),
 * particle precipitation around the camera, and road wetness grip factors.
 */
export class WeatherManager {
  /**
   * @param {THREE.Scene} scene
   * @param {THREE.DirectionalLight} sunLight
   * @param {THREE.HemisphereLight} hemiLight
   * @param {THREE.Mesh} skyDome
   */
  constructor(scene, sunLight, hemiLight, skyDome, renderer = null) {
    this.scene = scene;
    this.sunLight = sunLight;
    this.hemiLight = hemiLight;
    this.skyDome = skyDome;
    this.renderer = renderer;

    this.timeMode = 'day'; // 'auto' | 'sunrise' | 'day' | 'sunset' | 'night'
    this.weatherMode = 'clear';
    this.timeOfDay = TIME_PRESETS.day.t; // 0..1 cycle
    this.autoCycleSpeed = 0.012; // ~83s full cycle when Auto is on
    this.drawFogBase = 0.0034;

    this.isDark = false;
    this.wetGripFactor = 1.0;
    this.rainIntensity = 0.0;
    this.snowIntensity = 0.0;
    this._currentParticleCap = 1.0;
    this._pmrem = null;
    this._envRT = null;
    this._lastEnvTime = -1;
    this._lastEnvWeather = '';
    this._envScene = null;
    this._envDome = null;

    this._initEnvGenerator();
    this._initStars();
    this._initPrecipitation();
    this._applyLighting(1.0);
  }

  _initEnvGenerator() {
    if (!this.renderer || typeof THREE.PMREMGenerator !== 'function') return;
    try {
      this._pmrem = new THREE.PMREMGenerator(this.renderer);
      this._pmrem.compileEquirectangularShader();
      this._envScene = new THREE.Scene();
      const domeGeo = new THREE.SphereGeometry(20, 24, 16);
      const domeMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          topColor: { value: new THREE.Color('#2c6aa0') },
          horizonColor: { value: new THREE.Color('#dce3de') },
          groundColor: { value: new THREE.Color('#6b5e4a') },
          sunDir: { value: new THREE.Vector3(0.48, 0.55, 0.68).normalize() },
          sunColor: { value: new THREE.Color('#fff2cf') },
        },
        vertexShader: `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 horizonColor;
          uniform vec3 groundColor;
          uniform vec3 sunDir;
          uniform vec3 sunColor;
          varying vec3 vDir;
          void main() {
            float h = vDir.y;
            vec3 col = mix(horizonColor, topColor, pow(max(h, 0.0), 0.52));
            col = mix(groundColor, col, smoothstep(-0.15, 0.04, h));
            float sunAmt = max(dot(vDir, sunDir), 0.0);
            col += sunColor * pow(sunAmt, 16.0) * 0.45;
            col += sunColor * smoothstep(0.985, 0.999, sunAmt) * 2.1;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      this._envDome = new THREE.Mesh(domeGeo, domeMat);
      this._envScene.add(this._envDome);
    } catch {
      this._pmrem = null;
    }
  }

  _refreshEnvironmentMap(force = false) {
    if (!this._pmrem || !this._envScene || !this._envDome) return;
    if (!force && Math.abs(this.timeOfDay - this._lastEnvTime) < 0.04 && this.weatherMode === this._lastEnvWeather) {
      return;
    }
    this._lastEnvTime = this.timeOfDay;
    this._lastEnvWeather = this.weatherMode;

    const src = this.skyDome.material.uniforms;
    const dst = this._envDome.material.uniforms;
    dst.topColor.value.copy(src.topColor.value);
    dst.horizonColor.value.copy(src.horizonColor.value);
    dst.groundColor.value.copy(src.groundColor.value);
    dst.sunDir.value.copy(src.sunDir.value);
    dst.sunColor.value.copy(src.sunColor.value);

    const nextRT = this._pmrem.fromScene(this._envScene, 0.03);
    if (this._envRT) this._envRT.dispose();
    this._envRT = nextRT;
    this.scene.environment = nextRT.texture;
  }

  _initStars() {
    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 240;
      positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.cos(phi) * r + 15;
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.starsMat = new THREE.PointsMaterial({
      color: '#ffffff',
      size: 1.5,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.stars = new THREE.Points(geo, this.starsMat);
    this.scene.add(this.stars);
  }

  _createSnowSprite() {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(16, 16, 2, 16, 16, 15);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.6, 'rgba(235,246,255,0.75)');
    grad.addColorStop(1, 'rgba(235,246,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(canvas);
  }

  _initPrecipitation() {
    // Rain Streaks (true elongated falling LineSegments — no square dots!)
    this.maxRain = 650;
    this.rainPositions = new Float32Array(this.maxRain * 6); // 2 vertices per streak
    this.rainDrops = [];
    for (let i = 0; i < this.maxRain; i++) {
      const x = (Math.random() - 0.5) * 58;
      const y = Math.random() * 28;
      const z = (Math.random() - 0.5) * 58;
      this.rainDrops.push({ x, y, z, len: 0.95 + Math.random() * 0.65 });
      const b = i * 6;
      this.rainPositions[b] = x;
      this.rainPositions[b + 1] = y;
      this.rainPositions[b + 2] = z;
      this.rainPositions[b + 3] = x + 0.12;
      this.rainPositions[b + 4] = y - 1.1;
      this.rainPositions[b + 5] = z + 0.08;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: '#bfe4f8',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.rainPoints = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainPoints.frustumCulled = false;
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    // Soft circular Snowflakes
    this.maxSnow = 700;
    this.snowPositions = new Float32Array(this.maxSnow * 3);
    for (let i = 0; i < this.maxSnow; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 64;
      this.snowPositions[i * 3 + 1] = Math.random() * 28;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 64;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    this.snowMat = new THREE.PointsMaterial({
      color: '#f4f9fc',
      map: this._createSnowSprite(),
      size: 0.52,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.snowPoints = new THREE.Points(snowGeo, this.snowMat);
    this.snowPoints.frustumCulled = false;
    this.snowPoints.visible = false;
    this.scene.add(this.snowPoints);

    // Object-pooled expanding ground splash ripple rings during rain
    this.rippleTex = createRainRippleTexture();
    this.rippleMat = new THREE.MeshBasicMaterial({
      map: this.rippleTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    });
    const rippleGeo = new THREE.PlaneGeometry(0.9, 0.9);
    rippleGeo.rotateX(-Math.PI / 2);
    this.maxRipples = 32;
    this.ripples = [];
    this.rippleGroup = new THREE.Group();
    this.scene.add(this.rippleGroup);
    for (let i = 0; i < this.maxRipples; i++) {
      const m = new THREE.Mesh(rippleGeo, this.rippleMat.clone());
      m.visible = false;
      this.rippleGroup.add(m);
      this.ripples.push({ mesh: m, life: Math.random(), maxLife: 0.55 + Math.random() * 0.3 });
    }
  }

  setTimeMode(mode) {
    this.timeMode = mode;
    if (TIME_PRESETS[mode]) {
      this.timeOfDay = TIME_PRESETS[mode].t;
    }
    this._applyLighting(1.0);
  }

  setWeatherMode(mode) {
    if (!WEATHER_MODES[mode]) return;
    this.weatherMode = mode;
    const cfg = WEATHER_MODES[mode];
    this.wetGripFactor = cfg.wetGrip;
    this.rainIntensity = cfg.rain;
    this.snowIntensity = cfg.snow;
    this.dustIntensity = cfg.dust || 0;
    this._applyLighting(1.0);
  }

  setGraphicsPreset(preset) {
    if (preset === 'low') {
      this._currentParticleCap = 0.25;
      this.drawFogBase = 0.0046;
    } else if (preset === 'medium') {
      this._currentParticleCap = 0.55;
      this.drawFogBase = 0.0034;
    } else if (preset === 'high') {
      this._currentParticleCap = 0.85;
      this.drawFogBase = 0.0026;
    } else if (preset === 'ultra_high') {
      this._currentParticleCap = 1.0;
      this.drawFogBase = 0.0016;
    } else {
      this._currentParticleCap = 1.0;
      this.drawFogBase = 0.0021;
    }
    this._applyLighting(1.0);
  }

  _applyLighting(blend = 0.08) {
    const wCfg = WEATHER_MODES[this.weatherMode] || WEATHER_MODES.clear;
    const t = this.timeOfDay;

    // Keyframe palette: Sunrise (0.08), Day (0.32), Sunset (0.68), Night (0.90)
    let topCol, horCol, gndCol, sunCol, sunInt, hemiSky, hemiGnd, hemiInt, sunElev;

    if (t < 0.2) {
      // Sunrise
      topCol = new THREE.Color('#3b5998');
      horCol = new THREE.Color('#f4a261');
      gndCol = new THREE.Color('#6e5540');
      sunCol = new THREE.Color('#ffcf91');
      sunInt = 1.65;
      hemiSky = new THREE.Color('#f4c29a');
      hemiGnd = new THREE.Color('#5a4b38');
      hemiInt = 0.72;
      sunElev = 0.22;
    } else if (t < 0.56) {
      // Bright Day
      topCol = new THREE.Color('#2c6aa0');
      horCol = new THREE.Color('#d8e2de');
      gndCol = new THREE.Color('#9c8b70');
      sunCol = new THREE.Color('#fff2d4');
      sunInt = 2.25;
      hemiSky = new THREE.Color('#b9d9f5');
      hemiGnd = new THREE.Color('#6e5e44');
      hemiInt = 0.92;
      sunElev = 0.62;
    } else if (t < 0.78) {
      // Golden Sunset
      topCol = new THREE.Color('#2c3e6b');
      horCol = new THREE.Color('#e07a5f');
      gndCol = new THREE.Color('#523f35');
      sunCol = new THREE.Color('#ff9d6e');
      sunInt = 1.35;
      hemiSky = new THREE.Color('#e09e85');
      hemiGnd = new THREE.Color('#42352d');
      hemiInt = 0.58;
      sunElev = 0.16;
    } else {
      // Crisp Moonlit Night HDRI atmosphere
      topCol = new THREE.Color('#060c1a');
      horCol = new THREE.Color('#13223b');
      gndCol = new THREE.Color('#0b1018');
      sunCol = new THREE.Color('#9ec4f8'); // Silvery-blue moonlight directional
      sunInt = 0.72;
      hemiSky = new THREE.Color('#355282');
      hemiGnd = new THREE.Color('#141c28');
      hemiInt = 0.48;
      sunElev = 0.44;
    }

    // Darken sky slightly under cloudy/stormy weather or tint ochre in Dust Storm
    const dustAmt = this.dustIntensity || 0;
    const overcast = new THREE.Color('#566169');
    if (dustAmt > 0.05) {
      topCol.lerp(new THREE.Color('#8f6137'), 0.72 * dustAmt);
      horCol.lerp(new THREE.Color('#c88b4b'), 0.88 * dustAmt);
      gndCol.lerp(new THREE.Color('#7a522a'), 0.8 * dustAmt);
      sunCol.lerp(new THREE.Color('#ffbe76'), 0.7 * dustAmt);
      sunInt *= 1 - 0.5 * dustAmt;
      hemiInt *= 1 - 0.25 * dustAmt;
    } else if (wCfg.cloudDark > 0) {
      topCol.lerp(overcast, wCfg.cloudDark);
      horCol.lerp(overcast, wCfg.cloudDark * 0.85);
      sunInt *= 1 - wCfg.cloudDark * 0.65;
      hemiInt *= 1 - wCfg.cloudDark * 0.28;
    }

    const uniforms = this.skyDome.material.uniforms;
    uniforms.topColor.value.lerp(topCol, blend);
    uniforms.horizonColor.value.lerp(horCol, blend);
    uniforms.groundColor.value.lerp(gndCol, blend);
    uniforms.sunColor.value.lerp(sunCol, blend);
    const angle = (t - 0.1) * Math.PI * 1.4;
    uniforms.sunDir.value.set(Math.cos(angle) * 0.8, Math.max(0.08, sunElev), Math.sin(angle) * 0.6).normalize();
    if (uniforms.nightAmt) {
      const targetNight = t >= 0.78 ? 1.0 : t >= 0.66 ? (t - 0.66) / 0.12 : t <= 0.08 ? 0.65 : 0.0;
      uniforms.nightAmt.value = THREE.MathUtils.lerp(uniforms.nightAmt.value, targetNight, blend);
    }

    this.sunLight.color.lerp(sunCol, blend);
    this.sunLight.intensity = THREE.MathUtils.lerp(this.sunLight.intensity, sunInt, blend);
    this.hemiLight.color.lerp(hemiSky, blend);
    this.hemiLight.groundColor.lerp(hemiGnd, blend);
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, hemiInt, blend);

    if (this.scene.fog) {
      this.scene.fog.color.lerp(horCol, blend);
      const targetDensity = this.drawFogBase * wCfg.fogScale;
      this.scene.fog.density = THREE.MathUtils.lerp(this.scene.fog.density, targetDensity, blend);
    }

    this.isDark = t >= 0.72 || t <= 0.12 || wCfg.cloudDark >= 0.45 || dustAmt > 0.35;
    this.starsMat.opacity = t >= 0.76 && dustAmt < 0.1 ? Math.max(0, 0.95 - wCfg.cloudDark * 1.4) : 0;
    this._refreshEnvironmentMap(blend >= 0.99);
  }

  /**
   * Advances dynamic day/night clock, clouds, wind-slanted rain streaks,
   * ground splash ripple rings, and snow wrapped around the camera.
   */
  update(cameraPos, dt, elapsed, vehiclePos = null, terrain = null) {
    if (this.timeMode === 'auto') {
      this.timeOfDay = (this.timeOfDay + dt * this.autoCycleSpeed) % 1;
    }
    if (this.skyDome?.material?.uniforms?.uTime) {
      this.skyDome.material.uniforms.uTime.value = elapsed;
    }
    this._applyLighting(Math.min(1, dt * 2.5));

    // Update Wind-Slanted Rain streak LineSegments around camera
    const showRain = this.rainIntensity > 0.05;
    this.rainPoints.visible = showRain;
    if (showRain) {
      const count = Math.floor(this.maxRain * this.rainIntensity * this._currentParticleCap);
      this.rainPoints.geometry.setDrawRange(0, count * 2);
      const speed = 34 + this.rainIntensity * 16;
      const windX = 5.4 + this.rainIntensity * 3.5;
      for (let i = 0; i < count; i++) {
        const drop = this.rainDrops[i];
        drop.y -= speed * dt;
        drop.x += windX * dt;
        if (drop.y < cameraPos.y - 6) {
          drop.x = cameraPos.x + (Math.random() - 0.5) * 56;
          drop.y = cameraPos.y + 18 + Math.random() * 12;
          drop.z = cameraPos.z + (Math.random() - 0.5) * 56;
        }
        const b = i * 6;
        this.rainPositions[b] = drop.x;
        this.rainPositions[b + 1] = drop.y;
        this.rainPositions[b + 2] = drop.z;
        // Elongated slanted rain vector aligned with wind velocity
        this.rainPositions[b + 3] = drop.x + 0.42 + this.rainIntensity * 0.22;
        this.rainPositions[b + 4] = drop.y - drop.len * 1.45;
        this.rainPositions[b + 5] = drop.z + 0.18;
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Update expanding Ground Rain Splash Ripples around Jeep/camera
    if (this.ripples && this.ripples.length > 0) {
      const anchor = vehiclePos || cameraPos;
      const activeRipples = showRain ? Math.floor(this.maxRipples * this.rainIntensity * this._currentParticleCap) : 0;
      for (let i = 0; i < this.maxRipples; i++) {
        const r = this.ripples[i];
        if (i >= activeRipples) {
          r.mesh.visible = false;
          continue;
        }
        r.life += dt;
        if (r.life >= r.maxLife || !r.mesh.visible) {
          r.life = 0;
          r.maxLife = 0.42 + Math.random() * 0.28;
          const rx = anchor.x + (Math.random() - 0.5) * 26;
          const rz = anchor.z + (Math.random() - 0.5) * 26;
          const ry = terrain ? terrain.getHeightAt(rx, rz) + 0.08 : anchor.y;
          r.mesh.position.set(rx, ry, rz);
          r.mesh.visible = true;
        }
        const prog = r.life / r.maxLife;
        r.mesh.scale.setScalar(0.28 + prog * 1.15);
        r.mesh.material.opacity = (1 - prog) * 0.52;
      }
    }

    // Update Snow OR dense horizontal blowing Dust Storm sand particles around camera
    const showDust = (this.dustIntensity || 0) > 0.05;
    const showSnow = this.snowIntensity > 0.05;
    this.snowPoints.visible = showSnow || showDust;
    if (showDust) {
      this.snowMat.color.set('#d99e5e');
      this.snowMat.opacity = 0.72;
      this.snowMat.size = 0.85;
      const count = Math.floor(this.maxSnow * this.dustIntensity * this._currentParticleCap);
      this.snowPoints.geometry.setDrawRange(0, count);
      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        let x = this.snowPositions[idx] + (28 + (i % 7) * 2.2) * dt;
        let y = this.snowPositions[idx + 1] + Math.sin(elapsed * 2.5 + i) * 1.4 * dt;
        let z = this.snowPositions[idx + 2] + 9.0 * dt;
        if (x > cameraPos.x + 32 || z > cameraPos.z + 32 || y < cameraPos.y - 4 || y > cameraPos.y + 18) {
          x = cameraPos.x - 30 + Math.random() * 14;
          y = cameraPos.y - 2 + Math.random() * 16;
          z = cameraPos.z + (Math.random() - 0.5) * 56;
        }
        this.snowPositions[idx] = x;
        this.snowPositions[idx + 1] = y;
        this.snowPositions[idx + 2] = z;
      }
      this.snowPoints.geometry.attributes.position.needsUpdate = true;
    } else if (showSnow) {
      this.snowMat.color.set('#f4f9fc');
      this.snowMat.opacity = 0.88;
      this.snowMat.size = 0.52;
      const count = Math.floor(this.maxSnow * this.snowIntensity * this._currentParticleCap);
      this.snowPoints.geometry.setDrawRange(0, count);
      for (let i = 0; i < count; i++) {
        const idx = i * 3;
        let x = this.snowPositions[idx] + Math.sin(elapsed * 1.4 + i) * 0.9 * dt;
        let y = this.snowPositions[idx + 1] - 3.6 * dt;
        let z = this.snowPositions[idx + 2] + Math.cos(elapsed * 1.1 + i) * 0.6 * dt;
        if (y < cameraPos.y - 5) {
          x = cameraPos.x + (Math.random() - 0.5) * 62;
          y = cameraPos.y + 18 + Math.random() * 10;
          z = cameraPos.z + (Math.random() - 0.5) * 62;
        }
        this.snowPositions[idx] = x;
        this.snowPositions[idx + 1] = y;
        this.snowPositions[idx + 2] = z;
      }
      this.snowPoints.geometry.attributes.position.needsUpdate = true;
    }
  }
}
