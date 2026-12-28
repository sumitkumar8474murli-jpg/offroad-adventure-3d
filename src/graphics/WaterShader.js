import * as THREE from 'three';

/**
 * Custom animated GLSL Water Shader with:
 *  - Multi-octave procedural value noise & dual-scroll wave distortion
 *  - Analytical surface normals for crisp sun/moon specular shimmer
 *  - Gentle vertex wave displacement (river current swells)
 *  - Beer-Lambert shallow-to-deep color absorption
 *  - Animated bank/rapids foam crests
 *  - Schlick Fresnel reflections + exponential distance fog integration
 */
export function createWaterShaderMaterial({
  shallowColor = '#2ea2b5',
  deepColor = '#0c3b52',
  foamColor = '#e6f7fb',
  flowSpeed = 0.28,
  waveHeight = 0.08,
  baseOpacity = 0.82,
  uvScale = 14.0,
} = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0.0 },
      uShallowColor: { value: new THREE.Color(shallowColor) },
      uDeepColor: { value: new THREE.Color(deepColor) },
      uFoamColor: { value: new THREE.Color(foamColor) },
      uSunDir: { value: new THREE.Vector3(0.55, 0.48, 0.68).normalize() },
      uSunColor: { value: new THREE.Color('#fff5d6') },
      uSkyColor: { value: new THREE.Color('#a6d4f0') },
      uFogColor: { value: new THREE.Color('#cfe3ed') },
      uFogDensity: { value: 0.0028 },
      uFlowSpeed: { value: flowSpeed },
      uWaveHeight: { value: waveHeight },
      uOpacity: { value: baseOpacity },
      uUvScale: { value: uvScale },
      uNightAmt: { value: 0.0 },
      uReflective: { value: 0.0 }, // 1.0 when planar Reflector is active underneath
    },
    vertexShader: `
      uniform float uTime;
      uniform float uFlowSpeed;
      uniform float uWaveHeight;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float wave = sin(pos.x * 0.26 + uTime * 1.45) * 0.55
                   + cos(pos.y * 0.19 - uTime * (1.2 + uFlowSpeed * 2.0)) * 0.45;
        pos.z += wave * uWaveHeight;
        vWave = wave * 0.5 + 0.5;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uFoamColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uFlowSpeed;
      uniform float uOpacity;
      uniform float uUvScale;
      uniform float uNightAmt;
      uniform float uReflective;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.53);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 3; i++) {
          v += a * vnoise(p);
          p = p * 2.03 + vec2(11.3, 7.1);
          a *= 0.48;
        }
        return v;
      }

      float waterHeight(vec2 wp) {
        float t = uTime * uFlowSpeed;
        float h1 = fbm(wp * 0.14 + vec2(t * 0.4, -t * 1.6));
        float h2 = fbm(wp * 0.34 + vec2(-t * 0.85, -t * 2.4));
        return h1 * 0.62 + h2 * 0.38;
      }

      void main() {
        vec2 wp = vWorldPos.xz;
        float e = 0.35;
        float hC = waterHeight(wp);
        float hX = waterHeight(wp + vec2(e, 0.0));
        float hZ = waterHeight(wp + vec2(0.0, e));

        vec3 N = normalize(vec3((hC - hX) * 2.8, 1.0, (hC - hZ) * 2.8));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        // Schlick Fresnel reflection curve
        float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.2);

        // Edge/bank shallow gradient from UV width
        float edgeDist = min(vUv.x, 1.0 - vUv.x) * 2.0;
        float depthAmt = smoothstep(0.0, 0.55, edgeDist);
        vec3 baseCol = mix(uShallowColor, uDeepColor, depthAmt);
        baseCol = mix(baseCol, uSkyColor * (1.0 - uNightAmt * 0.68), fresnel * 0.62);

        // Crisp sun/moon specular glint
        float spec = pow(max(dot(N, H), 0.0), mix(90.0, 150.0, uNightAmt));
        float broad = pow(max(dot(N, H), 0.0), 16.0) * 0.22;
        vec3 lit = baseCol + uSunColor * (spec * (1.35 + uNightAmt * 0.4) + broad);

        // Bank foam & subtle moving crest foam
        float bankFoam = smoothstep(0.24, 0.02, edgeDist + (hC - 0.5) * 0.16);
        float crestFoam = smoothstep(0.74, 0.89, hC + vWave * 0.14);
        float foam = clamp(bankFoam * 0.82 + crestFoam * 0.42, 0.0, 1.0);
        lit = mix(lit, uFoamColor * (1.0 - uNightAmt * 0.45), foam);

        // Exponential depth fog matching scene.fog
        float dist = length(cameraPosition - vWorldPos);
        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        vec3 finalCol = mix(lit, uFogColor, clamp(fogF, 0.0, 1.0));

        // Lower alpha when real-time planar Reflector sits directly beneath river surface
        float alpha = mix(uOpacity, 0.44, uReflective);
        alpha = max(alpha, foam * 0.86);
        gl_FragColor = vec4(finalCol, clamp(alpha, 0.25, 0.94));
      }
    `,
  });
}
