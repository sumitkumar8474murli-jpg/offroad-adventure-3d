import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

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
      // Keep the center Jeep zone crisp & unblurred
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
 * Post-processing pipeline managing UnrealBloomPass (neon signs, string lights,
 * lit windows, moon halo, headlights, brake lights) and speed-based background
 * radial motion blur, toggled cleanly by Graphics Quality presets.
 */
export class PostProcessingPipeline {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.enabled = false;
    this.bloomEnabled = false;
    this.blurEnabled = false;
    this.preset = 'high';

    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);

    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.24, 0.45, 0.85);
    this.composer.addPass(this.bloomPass);

    this.motionBlurPass = new ShaderPass(SpeedMotionBlurShader);
    this.composer.addPass(this.motionBlurPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.blurScale = 1.0;
    this.setGraphicsPreset('high');
  }

  setGraphicsPreset(preset, isMobile = false) {
    this.preset = preset;
    // LOW always uses zero-overhead direct render; mobile keeps composer off on LOW/MEDIUM for locked 60 FPS
    const allowPost = isMobile
      ? preset === 'high' || preset === 'ultra' || preset === 'ultra_high'
      : preset === 'medium' || preset === 'high' || preset === 'ultra' || preset === 'ultra_high';

    if (!allowPost) {
      this.enabled = false;
      this.bloomEnabled = false;
      this.blurEnabled = false;
      this.blurScale = 0.0;
      this.bloomPass.enabled = false;
      this.motionBlurPass.enabled = false;
    } else if (preset === 'medium') {
      // Desktop MEDIUM: lightweight bloom + gently scaled motion blur
      this.enabled = true;
      this.bloomEnabled = true;
      this.blurEnabled = true;
      this.blurScale = 0.42;
      this.bloomPass.enabled = true;
      this.bloomPass.radius = 0.35;
      this.motionBlurPass.enabled = true;
      this.motionBlurPass.uniforms.uSamples.value = 4.0;
    } else if (preset === 'high') {
      this.enabled = true;
      this.bloomEnabled = true;
      this.blurEnabled = true;
      this.blurScale = isMobile ? 0.48 : 0.72;
      this.bloomPass.enabled = true;
      this.bloomPass.radius = isMobile ? 0.38 : 0.48;
      this.motionBlurPass.enabled = true;
      this.motionBlurPass.uniforms.uSamples.value = isMobile ? 4.0 : 6.0;
    } else if (preset === 'ultra_high') {
      this.enabled = true;
      this.bloomEnabled = true;
      this.blurEnabled = true;
      this.blurScale = isMobile ? 0.75 : 1.0;
      this.bloomPass.enabled = true;
      this.bloomPass.radius = isMobile ? 0.45 : 0.65;
      this.motionBlurPass.enabled = true;
      this.motionBlurPass.uniforms.uSamples.value = isMobile ? 6.0 : 10.0;
    } else {
      // ultra
      this.enabled = true;
      this.bloomEnabled = true;
      this.blurEnabled = true;
      this.blurScale = isMobile ? 0.62 : 0.92;
      this.bloomPass.enabled = true;
      this.bloomPass.radius = isMobile ? 0.4 : 0.56;
      this.motionBlurPass.enabled = true;
      this.motionBlurPass.uniforms.uSamples.value = isMobile ? 5.0 : 8.0;
    }
  }

  setSize(w, h, pixelRatio = 1) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  }

  /**
   * Adapts bloom intensity smoothly for Night/Rain emissives and drives radial speed blur.
   */
  render({ speedKmh = 0, isDark = false, rainIntensity = 0, isCockpit = false } = {}) {
    if (!this.enabled) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.bloomEnabled) {
      const targetStrength = isDark ? 0.32 + rainIntensity * 0.09 : 0.12 + rainIntensity * 0.08;
      const targetThreshold = isDark ? 0.76 : 0.92;
      this.bloomPass.strength = THREE.MathUtils.lerp(this.bloomPass.strength, targetStrength, 0.08);
      this.bloomPass.threshold = THREE.MathUtils.lerp(this.bloomPass.threshold, targetThreshold, 0.08);
    }

    if (this.blurEnabled) {
      // Blur ramps in above 32 km/h while masking out center vehicle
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

    this.composer.render();
  }

  dispose() {
    this.bloomPass.dispose?.();
    this.composer.dispose?.();
  }
}
