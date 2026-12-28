import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/**
 * Screen-space Radial Sun / Moon Light Shafts (God Rays) Pass.
 * Samples bright highlights along the vector toward the projected sky light source.
 */
const LightShaftsShader = {
  uniforms: {
    tDiffuse: { value: null },
    uLightPos: { value: new THREE.Vector2(0.5, 0.78) },
    uIntensity: { value: 0.0 },
    uTint: { value: new THREE.Color('#ffe8bc') },
    uSamples: { value: 8.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uLightPos;
    uniform float uIntensity;
    uniform vec3 uTint;
    uniform float uSamples;
    varying vec2 vUv;

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      if (uIntensity < 0.002) {
        gl_FragColor = base;
        return;
      }
      vec2 delta = (uLightPos - vUv) * (0.42 / max(1.0, uSamples));
      vec2 uv = vUv;
      float decay = 1.0;
      float shaft = 0.0;
      for (int i = 0; i < 10; i++) {
        if (float(i) >= uSamples) break;
        uv = clamp(uv + delta, 0.001, 0.999);
        vec3 s = texture2D(tDiffuse, uv).rgb;
        float lum = dot(s, vec3(0.299, 0.587, 0.114));
        shaft += smoothstep(0.68, 1.25, lum) * decay;
        decay *= 0.88;
      }
      float distFade = smoothstep(1.25, 0.12, length(vUv - uLightPos));
      gl_FragColor = vec4(base.rgb + uTint * (shaft / max(1.0, uSamples)) * uIntensity * distFade, base.a);
    }
  `,
};

/**
 * Lightweight Bokeh Depth-of-Field Pass keeping the focal vehicle zone crisp
 * while subtly softening the distant horizon band & extreme lower foreground.
 */
const DepthOfFieldShader = {
  uniforms: {
    tDiffuse: { value: null },
    uStrength: { value: 0.0 },
    uFocusY: { value: 0.45 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uStrength;
    uniform float uFocusY;
    uniform vec2 uResolution;
    varying vec2 vUv;

    void main() {
      if (uStrength < 0.002) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }
      // Sharp central band around the vehicle; gentle bokeh toward horizon & lower edge
      float distY = abs(vUv.y - uFocusY);
      float coc = smoothstep(0.16, 0.48, distY) * uStrength;
      if (coc < 0.01) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }
      vec2 stepPx = (vec2(2.2) / max(vec2(1.0), uResolution)) * coc;
      vec4 sum = texture2D(tDiffuse, vUv) * 0.28;
      sum += texture2D(tDiffuse, clamp(vUv + vec2(stepPx.x, 0.0), 0.001, 0.999)) * 0.12;
      sum += texture2D(tDiffuse, clamp(vUv - vec2(stepPx.x, 0.0), 0.001, 0.999)) * 0.12;
      sum += texture2D(tDiffuse, clamp(vUv + vec2(0.0, stepPx.y), 0.001, 0.999)) * 0.12;
      sum += texture2D(tDiffuse, clamp(vUv - vec2(0.0, stepPx.y), 0.001, 0.999)) * 0.12;
      sum += texture2D(tDiffuse, clamp(vUv + stepPx * 0.72, 0.001, 0.999)) * 0.06;
      sum += texture2D(tDiffuse, clamp(vUv - stepPx * 0.72, 0.001, 0.999)) * 0.06;
      sum += texture2D(tDiffuse, clamp(vUv + vec2(stepPx.x, -stepPx.y) * 0.72, 0.001, 0.999)) * 0.06;
      sum += texture2D(tDiffuse, clamp(vUv + vec2(-stepPx.x, stepPx.y) * 0.72, 0.001, 0.999)) * 0.06;
      gl_FragColor = sum;
    }
  `,
};

/**
 * Custom radial velocity motion blur shader that masks out the center Jeep so the
 * vehicle remains razor-sharp while the surrounding terrain streaks dynamically at high speed.
 */
const SpeedMotionBlurShader = {
  uniforms: {
    tDiffuse: { value: null },
    uStrength: { value: 0.0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.44) },
    uSamples: { value: 8.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uStrength;
    uniform vec2 uCenter;
    uniform float uSamples;
    varying vec2 vUv;

    void main() {
      if (uStrength < 0.001) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }
      vec2 toPixel = vUv - uCenter;
      float dist = length(toPixel);
      float mask = smoothstep(0.18, 0.58, dist);
      vec2 dir = toPixel * (uStrength * mask * 0.028);

      vec4 accum = vec4(0.0);
      float total = 0.0;
      for (int i = 0; i < 10; i++) {
        float fi = float(i);
        if (fi >= uSamples) break;
        float t = fi / max(1.0, uSamples - 1.0);
        float w = 1.0 - t * 0.35;
        vec2 suv = clamp(vUv - dir * t, 0.001, 0.999);
        accum += texture2D(tDiffuse, suv) * w;
        total += w;
      }
      gl_FragColor = accum / max(0.001, total);
    }
  `,
};

/**
 * Filmic Color Grading & Ambient Vignette Pass (pairs cleanly with Bloom!).
 * Dynamically shifts lift/gamma/gain, contrast, saturation & warm/cool split-tone
 * across Day, Golden Sunset, Moonlit Night, Rain, Desert Canyon & Dust Storm.
 */
const ColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.08 },
    uSaturation: { value: 1.08 },
    uTint: { value: new THREE.Color('#fff9f0') },
    uShadowTint: { value: new THREE.Color('#0c1420') },
    uVignette: { value: 0.24 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform vec3 uTint;
    uniform vec3 uShadowTint;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = max(vec3(0.0), tex.rgb);

      // Gentle filmic S-curve contrast around mid-grey
      col = mix(col, smoothstep(0.0, 1.0, col), (uContrast - 1.0) * 1.15);

      // Split-toning: cool/moody lift in shadows, warm highlights
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col += uShadowTint * (1.0 - smoothstep(0.0, 0.45, lum)) * 0.28;
      col *= uTint;

      // Dynamic saturation
      lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(lum), col, uSaturation);

      // Soft screen-edge ambient occlusion vignette
      vec2 centered = vUv - 0.5;
      float vig = 1.0 - dot(centered, centered) * uVignette;
      col *= clamp(vig, 0.65, 1.0);

      gl_FragColor = vec4(max(vec3(0.0), col), tex.a);
    }
  `,
};

/**
 * Full AAA post-processing pipeline:
 *   RenderPass -> UnrealBloomPass -> LightShaftsPass -> DepthOfFieldPass
 *              -> SpeedMotionBlurPass -> ColorGradingPass -> OutputPass
 *
 * Mobile LOW/MEDIUM skip EffectComposer entirely for locked 60 FPS!
 */
export class PostProcessingPipeline {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.enabled = false;
    this.bloomEnabled = false;
    this.shaftsEnabled = false;
    this.dofEnabled = false;
    this.blurEnabled = false;
    this.gradeEnabled = false;
    this.preset = 'high';

    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);

    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.24, 0.45, 0.85);
    this.composer.addPass(this.bloomPass);

    this.lightShaftsPass = new ShaderPass(LightShaftsShader);
    this.composer.addPass(this.lightShaftsPass);

    this.dofPass = new ShaderPass(DepthOfFieldShader);
    this.dofPass.uniforms.uResolution.value.set(w, h);
    this.composer.addPass(this.dofPass);

    this.motionBlurPass = new ShaderPass(SpeedMotionBlurShader);
    this.composer.addPass(this.motionBlurPass);

    this.colorGradingPass = new ShaderPass(ColorGradingShader);
    this.composer.addPass(this.colorGradingPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.blurScale = 1.0;
    this.shaftScale = 1.0;
    this.dofScale = 0.0;
    this._projVec = new THREE.Vector3();
    this._targetTint = new THREE.Color('#fff9f0');
    this._targetShadow = new THREE.Color('#0c1420');
    this.setGraphicsPreset('high');
  }

  setGraphicsPreset(preset, isMobile = false) {
    this.preset = preset;
    // LOW always uses zero-overhead direct render; mobile skips composer on LOW/MEDIUM for 60 FPS
    const allowPost = isMobile
      ? preset === 'high' || preset === 'ultra' || preset === 'ultra_high'
      : preset === 'medium' || preset === 'high' || preset === 'ultra' || preset === 'ultra_high';

    if (!allowPost) {
      this.enabled = false;
      this.bloomEnabled = this.shaftsEnabled = this.dofEnabled = this.blurEnabled = this.gradeEnabled = false;
      this.blurScale = this.shaftScale = this.dofScale = 0.0;
      this.bloomPass.enabled = false;
      this.lightShaftsPass.enabled = false;
      this.dofPass.enabled = false;
      this.motionBlurPass.enabled = false;
      this.colorGradingPass.enabled = false;
    } else if (preset === 'medium') {
      this.enabled = true;
      this.bloomEnabled = true;
      this.gradeEnabled = true;
      this.shaftsEnabled = false;
      this.dofEnabled = false;
      this.blurEnabled = true;
      this.blurScale = 0.42;
      this.shaftScale = 0.0;
      this.dofScale = 0.0;
      this.bloomPass.enabled = true;
      this.bloomPass.radius = 0.35;
      this.lightShaftsPass.enabled = false;
      this.dofPass.enabled = false;
      this.motionBlurPass.enabled = true;
      this.motionBlurPass.uniforms.uSamples.value = 4.0;
      this.colorGradingPass.enabled = true;
    } else if (preset === 'high') {
      this.enabled = true;
      this.bloomEnabled = true;
      this.gradeEnabled = true;
      this.shaftsEnabled = !isMobile;
      this.dofEnabled = false;
      this.blurEnabled = true;
      this.blurScale = isMobile ? 0.48 : 0.72;
      this.shaftScale = isMobile ? 0.0 : 0.32;
      this.dofScale = 0.0;
      this.bloomPass.enabled = true;
      this.bloomPass.radius = isMobile ? 0.38 : 0.48;
      this.lightShaftsPass.enabled = this.shaftsEnabled;
      this.lightShaftsPass.uniforms.uSamples.value = 6.0;
      this.dofPass.enabled = false;
      this.motionBlurPass.enabled = true;
      this.motionBlurPass.uniforms.uSamples.value = isMobile ? 4.0 : 6.0;
      this.colorGradingPass.enabled = true;
    } else if (preset === 'ultra_high') {
      this.enabled = true;
      this.bloomEnabled = true;
      this.gradeEnabled = true;
      this.shaftsEnabled = true;
      this.dofEnabled = !isMobile;
      this.blurEnabled = true;
      this.blurScale = isMobile ? 0.75 : 1.0;
      this.shaftScale = isMobile ? 0.25 : 0.52;
      this.dofScale = isMobile ? 0.0 : 0.55;
      this.bloomPass.enabled = true;
      this.bloomPass.radius = isMobile ? 0.45 : 0.65;
      this.lightShaftsPass.enabled = true;
      this.lightShaftsPass.uniforms.uSamples.value = isMobile ? 5.0 : 10.0;
      this.dofPass.enabled = this.dofEnabled;
      this.motionBlurPass.enabled = true;
      this.motionBlurPass.uniforms.uSamples.value = isMobile ? 6.0 : 10.0;
      this.colorGradingPass.enabled = true;
    } else {
      // ultra
      this.enabled = true;
      this.bloomEnabled = true;
      this.gradeEnabled = true;
      this.shaftsEnabled = !isMobile;
      this.dofEnabled = !isMobile;
      this.blurEnabled = true;
      this.blurScale = isMobile ? 0.62 : 0.92;
      this.shaftScale = isMobile ? 0.0 : 0.42;
      this.dofScale = isMobile ? 0.0 : 0.35;
      this.bloomPass.enabled = true;
      this.bloomPass.radius = isMobile ? 0.4 : 0.56;
      this.lightShaftsPass.enabled = this.shaftsEnabled;
      this.lightShaftsPass.uniforms.uSamples.value = 8.0;
      this.dofPass.enabled = this.dofEnabled;
      this.motionBlurPass.enabled = true;
      this.motionBlurPass.uniforms.uSamples.value = isMobile ? 5.0 : 8.0;
      this.colorGradingPass.enabled = true;
    }
  }

  setSize(w, h, pixelRatio = 1) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.dofPass.uniforms.uResolution.value.set(Math.max(1, w * pixelRatio), Math.max(1, h * pixelRatio));
  }

  /**
   * Adapts Bloom, Sun/Moon Light Shafts, Depth of Field, Speed Motion Blur, and Color Grading.
   */
  render({
    speedKmh = 0,
    isDark = false,
    rainIntensity = 0,
    dustIntensity = 0,
    isDesert = false,
    timeOfDay = 0.32,
    sunDir = null,
    isCockpit = false,
  } = {}) {
    if (!this.enabled) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.bloomEnabled) {
      const targetStrength = isDark
        ? 0.32 + rainIntensity * 0.09
        : 0.13 + rainIntensity * 0.08 + dustIntensity * 0.06;
      const targetThreshold = isDark ? 0.76 : 0.91;
      this.bloomPass.strength = THREE.MathUtils.lerp(this.bloomPass.strength, targetStrength, 0.08);
      this.bloomPass.threshold = THREE.MathUtils.lerp(this.bloomPass.threshold, targetThreshold, 0.08);
    }

    if (this.shaftsEnabled && sunDir && dustIntensity < 0.7 && rainIntensity < 0.7) {
      // Project sky light direction to screen space
      this._projVec.copy(this.camera.position).addScaledVector(sunDir, 220).project(this.camera);
      const inFront = this._projVec.z < 1.0 && this._projVec.z > -1.0;
      const sx = this._projVec.x * 0.5 + 0.5;
      const sy = this._projVec.y * 0.5 + 0.5;
      const onScreen = inFront && sx > -0.35 && sx < 1.35 && sy > -0.25 && sy < 1.35;
      this.lightShaftsPass.uniforms.uLightPos.value.set(sx, sy);
      this.lightShaftsPass.uniforms.uTint.value.set(isDark ? '#9fc5f8' : isDesert ? '#ffd59a' : '#fff0c8');
      const targetInt = onScreen ? this.shaftScale * (isDark ? 0.45 : 1.0) * (1 - rainIntensity * 0.6) : 0.0;
      this.lightShaftsPass.uniforms.uIntensity.value = THREE.MathUtils.lerp(
        this.lightShaftsPass.uniforms.uIntensity.value,
        targetInt,
        0.1
      );
    } else {
      this.lightShaftsPass.uniforms.uIntensity.value = 0.0;
    }

    if (this.dofEnabled) {
      this.dofPass.uniforms.uFocusY.value = isCockpit ? 0.5 : 0.45;
      const speedMod = THREE.MathUtils.clamp(1 - speedKmh / 140, 0.45, 1.0);
      this.dofPass.uniforms.uStrength.value = THREE.MathUtils.lerp(
        this.dofPass.uniforms.uStrength.value,
        this.dofScale * speedMod,
        0.08
      );
    } else {
      this.dofPass.uniforms.uStrength.value = 0.0;
    }

    if (this.blurEnabled) {
      const targetBlur = THREE.MathUtils.clamp((speedKmh - 32) / 68, 0, 1);
      this.motionBlurPass.uniforms.uStrength.value = THREE.MathUtils.lerp(
        this.motionBlurPass.uniforms.uStrength.value,
        targetBlur * this.blurScale,
        0.14
      );
      this.motionBlurPass.uniforms.uCenter.value.set(0.5, isCockpit ? 0.5 : 0.44);
    } else {
      this.motionBlurPass.uniforms.uStrength.value = 0;
    }

    if (this.gradeEnabled) {
      const isGolden = timeOfDay < 0.2 || (timeOfDay >= 0.56 && timeOfDay < 0.78);
      if (dustIntensity > 0.25) {
        this._targetTint.set('#f5c993');
        this._targetShadow.set('#3d2514');
      } else if (isDark) {
        this._targetTint.set('#c4d9f5');
        this._targetShadow.set('#0b1c36');
      } else if (rainIntensity > 0.2) {
        this._targetTint.set('#d5e3ee');
        this._targetShadow.set('#14202c');
      } else if (isGolden) {
        this._targetTint.set('#ffdfc0');
        this._targetShadow.set('#2c1c28');
      } else if (isDesert) {
        this._targetTint.set('#fff1dc');
        this._targetShadow.set('#2e1f14');
      } else {
        this._targetTint.set('#fff9f0');
        this._targetShadow.set('#101d2b');
      }
      const cg = this.colorGradingPass.uniforms;
      cg.uTint.value.lerp(this._targetTint, 0.06);
      cg.uShadowTint.value.lerp(this._targetShadow, 0.06);
      cg.uSaturation.value = THREE.MathUtils.lerp(
        cg.uSaturation.value,
        dustIntensity > 0.25 ? 0.92 : rainIntensity > 0.2 ? 0.88 : isGolden ? 1.16 : isDesert ? 1.1 : 1.07,
        0.06
      );
      cg.uContrast.value = isDark ? 1.16 : 1.09;
      cg.uVignette.value = isDark ? 0.36 : dustIntensity > 0.25 ? 0.42 : 0.22;
    }

    this.composer.render();
  }

  dispose() {
    this.bloomPass.dispose?.();
    this.composer.dispose?.();
  }
}
