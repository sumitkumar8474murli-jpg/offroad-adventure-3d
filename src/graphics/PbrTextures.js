import * as THREE from 'three';

function hash2d(x, y, seed = 1337) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/**
 * Tileable periodic value noise (wraps seamlessly at period `p`).
 */
function tileNoise(u, v, p, seed) {
  const x = u * p;
  const y = v * p;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const ix0 = ((x0 % p) + p) % p;
  const iy0 = ((y0 % p) + p) % p;
  const ix1 = (ix0 + 1) % p;
  const iy1 = (iy0 + 1) % p;

  const n00 = hash2d(ix0, iy0, seed);
  const n10 = hash2d(ix1, iy0, seed);
  const n01 = hash2d(ix0, iy1, seed);
  const n11 = hash2d(ix1, iy1, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileFbm(u, v, basePeriod, octaves, seed) {
  let value = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let o = 0; o < octaves; o++) {
    value += tileNoise(u, v, p, seed + o * 71) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return value / norm;
}

function makeCanvas(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

function configureTexture(canvas, { repeatX = 1, repeatY = 1, isColor = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

/**
 * Generates a height-to-tangent-space normal map CanvasTexture from a normalized float buffer.
 */
function heightToNormalTexture(heights, size, strength = 2.4, repeatX = 1, repeatY = 1) {
  const canvas = makeCanvas(size);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      const i = (y * size + x) * 4;
      data[i] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(canvas, { repeatX, repeatY, isColor: false });
}

/**
 * Multi-scale micro-grain PBR texture set blended over Terrain vertex colors
 * so grass, dirt, mud, rock, sand, and snow show tactile natural surface detail.
 */
export function createTerrainPbrSet() {
  const size = 256;
  const repeat = 48;
  const albedoC = makeCanvas(size);
  const bumpC = makeCanvas(size);
  const roughC = makeCanvas(size);
  const aCtx = albedoC.getContext('2d');
  const bCtx = bumpC.getContext('2d');
  const rCtx = roughC.getContext('2d');
  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = tileFbm(u, v, 4, 3, 101);
      const micro = tileFbm(u, v, 16, 2, 307);
      const grit = hash2d(x, y, 911);
      const pebble = macro * 0.5 + micro * 0.35 + grit * 0.15;

      // Subtle neutral albedo multiplier (vertex colors carry the biome hue)
      const lum = Math.round(188 + pebble * 64);
      const warm = Math.round((macro - 0.5) * 14);
      const i = (y * size + x) * 4;
      aImg.data[i] = THREE.MathUtils.clamp(lum + warm, 145, 255);
      aImg.data[i + 1] = THREE.MathUtils.clamp(lum, 145, 255);
      aImg.data[i + 2] = THREE.MathUtils.clamp(lum - warm, 145, 255);
      aImg.data[i + 3] = 255;

      const bump = Math.round(pebble * 255);
      bImg.data[i] = bump;
      bImg.data[i + 1] = bump;
      bImg.data[i + 2] = bump;
      bImg.data[i + 3] = 255;

      // Higher peaks slightly rougher, crevices subtly sheen-reactive
      const rough = Math.round(185 + pebble * 68);
      rImg.data[i] = rough;
      rImg.data[i + 1] = rough;
      rImg.data[i + 2] = rough;
      rImg.data[i + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: configureTexture(albedoC, { repeatX: repeat, repeatY: repeat, isColor: true }),
    bumpMap: configureTexture(bumpC, { repeatX: repeat, repeatY: repeat, isColor: false }),
    roughnessMap: configureTexture(roughC, { repeatX: repeat, repeatY: repeat, isColor: false }),
  };
}

/**
 * Knobby mud-terrain 4x4 tire tread PBR texture set (albedo + bump + roughness).
 */
export function createTireTreadPbrSet() {
  const w = 256;
  const h = 512;
  const aC = document.createElement('canvas');
  const bC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  aC.width = bC.width = rC.width = w;
  aC.height = bC.height = rC.height = h;
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const rCtx = rC.getContext('2d');

  // Deep rubber grooves
  aCtx.fillStyle = '#0d0e10';
  aCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#181818';
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#e8e8e8';
  rCtx.fillRect(0, 0, w, h);

  const rows = 14;
  const rowH = h / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    // Outer chunky shoulder lugs
    aCtx.fillStyle = '#25272b';
    bCtx.fillStyle = '#ebebeb';
    rCtx.fillStyle = '#b4b4b4';

    for (const sx of [6, w - 58]) {
      const offset = r % 2 === 0 ? 0 : rowH * 0.4;
      aCtx.fillRect(sx, (y + offset) % h, 52, rowH * 0.62);
      bCtx.fillRect(sx, (y + offset) % h, 52, rowH * 0.62);
      rCtx.fillRect(sx, (y + offset) % h, 52, rowH * 0.62);
    }

    // Center chevron lugs
    aCtx.fillStyle = '#2b2e33';
    bCtx.fillStyle = '#dcdcdc';
    aCtx.fillRect(72, y + 3, 46, rowH * 0.56);
    aCtx.fillRect(138, (y + rowH * 0.35) % h, 46, rowH * 0.56);
    bCtx.fillRect(72, y + 3, 46, rowH * 0.56);
    bCtx.fillRect(138, (y + rowH * 0.35) % h, 46, rowH * 0.56);

    // Subtle dusty soil inside deep grooves
    aCtx.fillStyle = 'rgba(112, 86, 58, 0.22)';
    aCtx.fillRect(0, y + rowH * 0.72, w, 4);
  }

  return {
    map: configureTexture(aC, { repeatX: 1, repeatY: 1, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX: 1, repeatY: 1, isColor: false }),
    roughnessMap: configureTexture(rC, { repeatX: 1, repeatY: 1, isColor: false }),
  };
}

/**
 * Stratified rocky cliff & boulder PBR texture set.
 */
export function createRockPbrSet() {
  const size = 256;
  const aC = makeCanvas(size);
  const bC = makeCanvas(size);
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const strata = Math.sin(v * Math.PI * 10 + tileFbm(u, v, 3, 2, 19) * 3.5) * 0.5 + 0.5;
      const detail = tileFbm(u, v, 8, 3, 73);
      const val = strata * 0.38 + detail * 0.62;
      const i = (y * size + x) * 4;
      const l = Math.round(118 + val * 96);
      aImg.data[i] = l + 4;
      aImg.data[i + 1] = l + 2;
      aImg.data[i + 2] = l - 2;
      aImg.data[i + 3] = 255;

      const b = Math.round(val * 255);
      bImg.data[i] = b;
      bImg.data[i + 1] = b;
      bImg.data[i + 2] = b;
      bImg.data[i + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    map: configureTexture(aC, { repeatX: 2, repeatY: 2, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX: 2, repeatY: 2, isColor: false }),
  };
}

/**
 * Furrowed wood bark PBR texture set for pine, jungle, and village trees.
 */
export function createBarkPbrSet() {
  const size = 128;
  const aC = makeCanvas(size);
  const bC = makeCanvas(size);
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const ridge = tileNoise(u, v * 0.25, 16, 401);
      const grain = tileFbm(u, v, 8, 2, 509);
      const val = ridge * 0.65 + grain * 0.35;
      const i = (y * size + x) * 4;
      aImg.data[i] = Math.round(52 + val * 44);
      aImg.data[i + 1] = Math.round(37 + val * 30);
      aImg.data[i + 2] = Math.round(24 + val * 20);
      aImg.data[i + 3] = 255;

      const b = Math.round(val * 255);
      bImg.data[i] = b;
      bImg.data[i + 1] = b;
      bImg.data[i + 2] = b;
      bImg.data[i + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  return {
    map: configureTexture(aC, { repeatX: 1, repeatY: 2, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX: 1, repeatY: 2, isColor: false }),
  };
}

/**
 * Weathered wooden plank PBR texture set for bridges, ramps, cabins, and signposts.
 */
export function createWoodPbrSet() {
  const size = 256;
  const aC = makeCanvas(size);
  const bC = makeCanvas(size);
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');

  aCtx.fillStyle = '#5c4128';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const planks = 6;
  const ph = size / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * ph;
    const tone = 82 + ((p * 29) % 28);
    aCtx.fillStyle = `rgb(${tone + 26}, ${tone}, ${Math.max(20, tone - 28)})`;
    aCtx.fillRect(0, y + 2, size, ph - 4);
    bCtx.fillStyle = '#b4b4b4';
    bCtx.fillRect(0, y + 2, size, ph - 4);

    // Fine wood grain streaks
    for (let s = 0; s < 14; s++) {
      const sy = y + 3 + hash2d(p, s, 77) * (ph - 6);
      aCtx.fillStyle = s % 2 === 0 ? 'rgba(30, 18, 8, 0.16)' : 'rgba(220, 185, 135, 0.1)';
      aCtx.fillRect(0, sy, size, 1.5);
      bCtx.fillStyle = s % 2 === 0 ? 'rgba(60, 60, 60, 0.35)' : 'rgba(235, 235, 235, 0.25)';
      bCtx.fillRect(0, sy, size, 1.5);
    }

    // Plank seam
    aCtx.fillStyle = '#24170c';
    aCtx.fillRect(0, y, size, 3);
    bCtx.fillStyle = '#141414';
    bCtx.fillRect(0, y, size, 3);
  }

  return {
    map: configureTexture(aC, { repeatX: 2, repeatY: 3, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX: 2, repeatY: 3, isColor: false }),
  };
}

/**
 * Tileable dual-harmonic organic water normal map for realistic river/lake ripples & sun glints.
 */
export function createWaterNormalMap(repeatX = 16, repeatY = 16) {
  const size = 256;
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const w1 = Math.sin((u * 3 + v * 2) * Math.PI * 2) * 0.22;
      const w2 = Math.cos((u * 5 - v * 4) * Math.PI * 2) * 0.14;
      const n = tileFbm(u, v, 8, 3, 617) * 0.64;
      heights[y * size + x] = w1 + w2 + n;
    }
  }
  return heightToNormalTexture(heights, size, 3.2, repeatX, repeatY);
}

/**
 * Subtle organic foliage bump texture so pines, palms, and jungle canopies avoid flat plastic shading.
 */
export function createFoliageBumpMap() {
  const size = 128;
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = tileFbm(x / size, y / size, 12, 2, 823);
      const val = Math.round(v * 255);
      const i = (y * size + x) * 4;
      img.data[i] = val;
      img.data[i + 1] = val;
      img.data[i + 2] = val;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(c, { repeatX: 3, repeatY: 3, isColor: false });
}

/**
 * Soft radial sprite texture for realistic dust, sand, mud mist, and waterfall spray particles.
 */
export function createSoftParticleTexture() {
  const size = 64;
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,0.96)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.62)');
  g.addColorStop(0.8, 'rgba(255,255,255,0.16)');
  g.addColorStop(1, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return configureTexture(c, { repeatX: 1, repeatY: 1, isColor: true });
}

/**
 * Volumetric additive headlight cone ShaderMaterial with smooth axial & Fresnel edge falloff.
 */
export function createHeadlightBeamMaterial(color = '#fff0c4') {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 0.14 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      void main() {
        // Cone apex is at vUv.y = 1.0, wide far end at vUv.y = 0.0
        float axial = smoothstep(0.0, 0.88, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
        float edge = pow(abs(dot(vNormalV, vViewDir)), 1.5);
        float alpha = axial * edge * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });
}
