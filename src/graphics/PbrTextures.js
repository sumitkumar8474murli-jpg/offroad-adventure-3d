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

  const heights = new Float32Array(size * size);
  const aoC = makeCanvas(size);
  const aoCtx = aoC.getContext('2d');
  const aoImg = aoCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = tileFbm(u, v, 4, 3, 101);
      const micro = tileFbm(u, v, 16, 2, 307);
      const grit = hash2d(x, y, 911);
      const pebble = macro * 0.5 + micro * 0.35 + grit * 0.15;
      heights[y * size + x] = pebble;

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

      // Ambient occlusion darkens deep pebble/soil crevices
      const ao = Math.round(THREE.MathUtils.clamp(165 + pebble * 90, 140, 255));
      aoImg.data[i] = ao;
      aoImg.data[i + 1] = ao;
      aoImg.data[i + 2] = ao;
      aoImg.data[i + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  return {
    map: configureTexture(albedoC, { repeatX: repeat, repeatY: repeat, isColor: true }),
    bumpMap: configureTexture(bumpC, { repeatX: repeat, repeatY: repeat, isColor: false }),
    normalMap: heightToNormalTexture(heights, size, 2.2, repeat, repeat),
    roughnessMap: configureTexture(roughC, { repeatX: repeat, repeatY: repeat, isColor: false }),
    aoMap: configureTexture(aoC, { repeatX: repeat, repeatY: repeat, isColor: false }),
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
  const rC = makeCanvas(size);
  const aoC = makeCanvas(size);
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const rCtx = rC.getContext('2d');
  const aoCtx = aoC.getContext('2d');
  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const aoImg = aoCtx.createImageData(size, size);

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

      const r = Math.round(THREE.MathUtils.clamp(192 + val * 58, 175, 252));
      rImg.data[i] = r;
      rImg.data[i + 1] = r;
      rImg.data[i + 2] = r;
      rImg.data[i + 3] = 255;

      const ao = Math.round(THREE.MathUtils.clamp(138 + val * 116, 120, 255));
      aoImg.data[i] = ao;
      aoImg.data[i + 1] = ao;
      aoImg.data[i + 2] = ao;
      aoImg.data[i + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  return {
    map: configureTexture(aC, { repeatX: 2, repeatY: 2, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX: 2, repeatY: 2, isColor: false }),
    roughnessMap: configureTexture(rC, { repeatX: 2, repeatY: 2, isColor: false }),
    aoMap: configureTexture(aoC, { repeatX: 2, repeatY: 2, isColor: false }),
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
 * Multi-layer volumetric headlight cone ShaderMaterial with smooth axial, radial Fresnel,
 * and subtle dust-scintillation depth fade so beams slice visibly through fog, dust, and night air.
 */
export function createHeadlightBeamMaterial(color = '#fff0c4', baseOpacity = 0.2) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: baseOpacity },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vec4 mvPos = viewMatrix * worldPos;
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec3 vWorldPos;
      void main() {
        // Cone apex is at vUv.y = 1.0, wide far end at vUv.y = 0.0
        float axial = pow(smoothstep(0.0, 0.92, vUv.y), 1.35) * smoothstep(1.0, 0.9, vUv.y);
        float edge = pow(abs(dot(vNormalV, vViewDir)), 1.75);
        // Subtle volumetric dust drift inside beam air
        float haze = 0.88 + 0.12 * sin(vWorldPos.z * 0.9 - uTime * 2.4 + vWorldPos.x * 1.4);
        // Fade gently when grazing close to camera or below ground
        float distFade = smoothstep(0.5, 4.0, length(cameraPosition - vWorldPos));
        float alpha = axial * edge * haze * distFade * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });
}

/**
 * High-resolution 512x512 cracked wet asphalt road PBR set (albedo + bump + roughness + normal).
 */
export function createAsphaltPbrSet(repeatX = 1, repeatY = 8) {
  const size = 512;
  const aC = makeCanvas(size);
  const bC = makeCanvas(size);
  const rC = makeCanvas(size);
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const rCtx = rC.getContext('2d');
  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = tileFbm(u, v, 4, 3, 211);
      const grain = tileFbm(u, v, 32, 2, 317);
      const fine = hash2d(x, y, 521);
      const aggregate = grain * 0.55 + fine * 0.45;
      // Wet puddle patches modulate roughness dramatically
      const wetness = THREE.MathUtils.smoothstep(macro, 0.42, 0.72);
      heights[y * size + x] = aggregate * 0.65 + (1 - wetness) * 0.35;

      const base = 36 + aggregate * 34 - wetness * 12;
      const i = (y * size + x) * 4;
      aImg.data[i] = Math.round(base);
      aImg.data[i + 1] = Math.round(base + 1);
      aImg.data[i + 2] = Math.round(base + 4);
      aImg.data[i + 3] = 255;

      const bump = Math.round(aggregate * 255);
      bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = bump;
      bImg.data[i + 3] = 255;

      // Low roughness (glossy wet reflection) in damp patches, gritty high roughness on dry aggregate
      const rough = Math.round(THREE.MathUtils.lerp(228, 32, wetness) * (0.88 + fine * 0.12));
      rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rough;
      rImg.data[i + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Tar-sealed cracks
  aCtx.strokeStyle = 'rgba(12, 13, 15, 0.85)';
  bCtx.strokeStyle = '#0c0c0c';
  rCtx.strokeStyle = '#282828';
  for (let c = 0; c < 14; c++) {
    let cx = hash2d(c, 1, 901) * size;
    let cy = hash2d(c, 2, 901) * size;
    aCtx.lineWidth = bCtx.lineWidth = rCtx.lineWidth = 1.2 + hash2d(c, 3, 901) * 1.4;
    aCtx.beginPath();
    bCtx.beginPath();
    rCtx.beginPath();
    aCtx.moveTo(cx, cy);
    bCtx.moveTo(cx, cy);
    rCtx.moveTo(cx, cy);
    for (let s = 0; s < 6; s++) {
      cx += (hash2d(c, s + 10, 901) - 0.5) * 48;
      cy += (hash2d(c, s + 20, 901) - 0.5) * 48;
      aCtx.lineTo(cx, cy);
      bCtx.lineTo(cx, cy);
      rCtx.lineTo(cx, cy);
    }
    aCtx.stroke();
    bCtx.stroke();
    rCtx.stroke();
  }

  // Painted edge shoulder stripes & weathered amber dashed center line
  aCtx.fillStyle = 'rgba(220, 224, 228, 0.65)';
  aCtx.fillRect(18, 0, 8, size);
  aCtx.fillRect(size - 26, 0, 8, size);
  aCtx.fillStyle = 'rgba(232, 174, 52, 0.78)';
  for (let d = 0; d < 4; d++) {
    aCtx.fillRect(size / 2 - 6, d * 128 + 18, 12, 74);
  }

  return {
    map: configureTexture(aC, { repeatX, repeatY, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX, repeatY, isColor: false }),
    roughnessMap: configureTexture(rC, { repeatX, repeatY, isColor: false }),
    normalMap: heightToNormalTexture(heights, size, 2.2, repeatX, repeatY),
  };
}

/**
 * 512x512 weathered painted old village/city plaster & brick wall PBR set.
 */
export function createPaintedWallPbrSet(tintHex = '#c9a67a') {
  const size = 512;
  const aC = makeCanvas(size);
  const bC = makeCanvas(size);
  const rC = makeCanvas(size);
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const rCtx = rC.getContext('2d');
  const tint = new THREE.Color(tintHex);
  const tr = Math.round(tint.r * 255);
  const tg = Math.round(tint.g * 255);
  const tb = Math.round(tint.b * 255);

  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const brickRow = Math.floor(v * 16);
    const brickEdgeY = (v * 16) % 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const offsetU = (brickRow % 2) * 0.5;
      const brickEdgeX = (u * 8 + offsetU) % 1;
      const isMortar = brickEdgeY < 0.08 || brickEdgeX < 0.05;

      const peel = tileFbm(u, v, 5, 3, 733);
      const grime = Math.pow(Math.max(0, v), 1.8) * 0.38; // Dirt splash along bottom wall
      const micro = hash2d(x, y, 613) * 0.14;
      const exposedBrick = peel > 0.62;

      let r, g, b, bump, rough;
      if (exposedBrick) {
        r = isMortar ? 132 : 122 + micro * 110;
        g = isMortar ? 124 : 68 + micro * 60;
        b = isMortar ? 114 : 52 + micro * 45;
        bump = isMortar ? 55 : 155 + micro * 75;
        rough = 235;
      } else {
        const stain = 1 - grime - micro * 0.8;
        r = tr * stain;
        g = tg * stain;
        b = tb * stain;
        bump = 195 + peel * 35;
        rough = 198 + grime * 45;
      }

      const i = (y * size + x) * 4;
      aImg.data[i] = THREE.MathUtils.clamp(Math.round(r), 0, 255);
      aImg.data[i + 1] = THREE.MathUtils.clamp(Math.round(g), 0, 255);
      aImg.data[i + 2] = THREE.MathUtils.clamp(Math.round(b), 0, 255);
      aImg.data[i + 3] = 255;

      bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = THREE.MathUtils.clamp(Math.round(bump), 0, 255);
      bImg.data[i + 3] = 255;

      rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = THREE.MathUtils.clamp(Math.round(rough), 0, 255);
      rImg.data[i + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return {
    map: configureTexture(aC, { repeatX: 1, repeatY: 1, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX: 1, repeatY: 1, isColor: false }),
    roughnessMap: configureTexture(rC, { repeatX: 1, repeatY: 1, isColor: false }),
  };
}

/**
 * Glowing emissive village/roadside neon sign texture (blooms cleanly with UnrealBloomPass).
 */
export function createNeonSignTexture(title, subtitle = '', colorHex = '#ff9f1c') {
  const w = 512;
  const h = 160;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#0d0f14';
  ctx.fillRect(0, 0, w, h);

  // Outer glowing neon border
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = 18;
  ctx.strokeStyle = colorHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, w / 2, subtitle ? h * 0.42 : h * 0.5, w - 60);

  if (subtitle) {
    ctx.shadowBlur = 12;
    ctx.fillStyle = colorHex;
    ctx.font = '800 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(subtitle, w / 2, h * 0.74, w - 60);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Thin concentric ring texture for rain ground splash ripples.
 */
export function createRainRippleTexture() {
  const size = 64;
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(225, 244, 255, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(32, 32, 22, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200, 235, 255, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(32, 32, 13, 0, Math.PI * 2);
  ctx.stroke();
  return configureTexture(c, { repeatX: 1, repeatY: 1, isColor: true });
}

/**
 * Seamless 256x256 diagonal 2x2 twill Carbon Fiber Weave PBR texture set
 * (map, normalMap, bumpMap, roughnessMap, metalnessMap).
 */
export function createCarbonFiberPbrSet(repeatX = 4, repeatY = 4) {
  const size = 256;
  const aC = makeCanvas(size);
  const bC = makeCanvas(size);
  const rC = makeCanvas(size);
  const mC = makeCanvas(size);
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const rCtx = rC.getContext('2d');
  const mCtx = mC.getContext('2d');
  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const mImg = mCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  const cell = 16; // 16 cells across -> crisp fine weave
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = Math.floor(x / cell);
      const gy = Math.floor(y / cell);
      const lx = (x % cell) / cell;
      const ly = (y % cell) / cell;

      // 2x2 twill weave pattern
      const twill = ((gx + gy) % 4) < 2;
      const strandProfile = twill
        ? Math.sin(ly * Math.PI) * (0.72 + 0.28 * Math.sin(lx * Math.PI))
        : Math.sin(lx * Math.PI) * (0.72 + 0.28 * Math.sin(ly * Math.PI));
      const micro = twill ? Math.sin(ly * Math.PI * 10) * 0.05 : Math.sin(lx * Math.PI * 10) * 0.05;
      const h = THREE.MathUtils.clamp(strandProfile + micro, 0, 1);
      heights[y * size + x] = h;

      const base = twill ? 20 + h * 36 : 12 + h * 26;
      const i = (y * size + x) * 4;
      aImg.data[i] = Math.round(base);
      aImg.data[i + 1] = Math.round(base + 1);
      aImg.data[i + 2] = Math.round(base + 3);
      aImg.data[i + 3] = 255;

      const bump = Math.round(h * 255);
      bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = bump;
      bImg.data[i + 3] = 255;

      // Glossy clearcoat resin with subtle alternating weave anisotropy
      const rough = Math.round(twill ? 64 + (1 - h) * 70 : 88 + (1 - h) * 75);
      rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rough;
      rImg.data[i + 3] = 255;

      const metal = Math.round(twill ? 165 : 130);
      mImg.data[i] = mImg.data[i + 1] = mImg.data[i + 2] = metal;
      mImg.data[i + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  mCtx.putImageData(mImg, 0, 0);

  return {
    map: configureTexture(aC, { repeatX, repeatY, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX, repeatY, isColor: false }),
    roughnessMap: configureTexture(rC, { repeatX, repeatY, isColor: false }),
    metalnessMap: configureTexture(mC, { repeatX, repeatY, isColor: false }),
    normalMap: heightToNormalTexture(heights, size, 2.8, repeatX, repeatY),
  };
}

/**
 * High-res 512x512 deep mud-terrain off-road tire tread & sidewall PBR texture set.
 */
export function createOffRoadTirePbrSet() {
  const w = 512;
  const h = 512;
  const aC = makeCanvas(w);
  const bC = makeCanvas(w);
  const rC = makeCanvas(w);
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const rCtx = rC.getContext('2d');

  // Deep vulcanized rubber channels
  aCtx.fillStyle = '#0e0f11';
  aCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#141414';
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#ececec';
  rCtx.fillRect(0, 0, w, h);

  const rows = 16;
  const rowH = h / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const alt = r % 2 === 0 ? 0 : rowH * 0.42;

    // Aggressive shoulder blocks + siping grooves
    const drawBlock = (x, yy, bw, bh, tone, bump) => {
      aCtx.fillStyle = tone;
      bCtx.fillStyle = bump;
      rCtx.fillStyle = '#b4b4b4';
      const wrapY = ((yy % h) + h) % h;
      aCtx.fillRect(x, wrapY, bw, bh);
      bCtx.fillRect(x, wrapY, bw, bh);
      rCtx.fillRect(x, wrapY, bw, bh);
      // Sipe micro-slit across rubber block
      aCtx.fillStyle = '#121316';
      bCtx.fillStyle = '#383838';
      aCtx.fillRect(x + 6, wrapY + bh * 0.5, bw - 12, 2.5);
      bCtx.fillRect(x + 6, wrapY + bh * 0.5, bw - 12, 2.5);
    };

    // Left & right staggered shoulder lugs
    drawBlock(14, y + alt, 102, rowH * 0.62, '#24262b', '#f2f2f2');
    drawBlock(w - 116, y + (rowH * 0.42 - alt), 102, rowH * 0.62, '#24262b', '#f2f2f2');

    // Center interlocking chevron lugs
    drawBlock(136, y + 3, 98, rowH * 0.56, '#2a2d33', '#e6e6e6');
    drawBlock(278, y + rowH * 0.36, 98, rowH * 0.56, '#2a2d33', '#e6e6e6');

    // Subtle trail dust inside deep recesses
    aCtx.fillStyle = 'rgba(116, 92, 62, 0.14)';
    aCtx.fillRect(0, y + rowH * 0.72, w, 4);
  }

  // Build normal map from bump canvas
  const bData = bCtx.getImageData(0, 0, w, h).data;
  const heights = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) heights[i] = bData[i * 4] / 255;

  return {
    map: configureTexture(aC, { repeatX: 1, repeatY: 1, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX: 1, repeatY: 1, isColor: false }),
    roughnessMap: configureTexture(rC, { repeatX: 1, repeatY: 1, isColor: false }),
    normalMap: heightToNormalTexture(heights, w, 3.8, 1, 1),
  };
}

/**
 * Sleek grooved racing semi-slick tire PBR texture set for Kawasaki Ninja H2R.
 */
export function createSportTirePbrSet() {
  const size = 256;
  const aC = makeCanvas(size);
  const bC = makeCanvas(size);
  const rC = makeCanvas(size);
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const rCtx = rC.getContext('2d');

  // Smooth high-grip racing compound rubber
  aCtx.fillStyle = '#18191d';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#d4d4d4';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#a4a4a4';
  rCtx.fillRect(0, 0, size, size);

  // Subtle diagonal sport water-evacuation grooves
  aCtx.strokeStyle = '#090a0c';
  bCtx.strokeStyle = '#202020';
  rCtx.strokeStyle = '#ececec';
  aCtx.lineWidth = bCtx.lineWidth = rCtx.lineWidth = 6;
  for (let i = 0; i < 8; i++) {
    const y = (i / 8) * size;
    aCtx.beginPath();
    aCtx.moveTo(size * 0.44, y);
    aCtx.quadraticCurveTo(size * 0.25, y + 14, size * 0.08, y + 26);
    aCtx.moveTo(size * 0.56, y + 16);
    aCtx.quadraticCurveTo(size * 0.75, y + 30, size * 0.92, y + 42);
    aCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(size * 0.44, y);
    bCtx.quadraticCurveTo(size * 0.25, y + 14, size * 0.08, y + 26);
    bCtx.moveTo(size * 0.56, y + 16);
    bCtx.quadraticCurveTo(size * 0.75, y + 30, size * 0.92, y + 42);
    bCtx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(size * 0.44, y);
    rCtx.quadraticCurveTo(size * 0.25, y + 14, size * 0.08, y + 26);
    rCtx.moveTo(size * 0.56, y + 16);
    rCtx.quadraticCurveTo(size * 0.75, y + 30, size * 0.92, y + 42);
    rCtx.stroke();
  }

  // Slight centerline wear sheen strip
  aCtx.fillStyle = 'rgba(255,255,255,0.04)';
  aCtx.fillRect(size * 0.46, 0, size * 0.08, size);

  const bData = bCtx.getImageData(0, 0, size, size).data;
  const heights = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) heights[i] = bData[i * 4] / 255;

  return {
    map: configureTexture(aC, { repeatX: 1, repeatY: 1, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX: 1, repeatY: 1, isColor: false }),
    roughnessMap: configureTexture(rC, { repeatX: 1, repeatY: 1, isColor: false }),
    normalMap: heightToNormalTexture(heights, size, 2.5, 1, 1),
  };
}

/**
 * Brushed metal & raised diamond-plate tread PBR texture set
 * for Gladiator ribbed bed liner and Thar side footsteps.
 */
export function createDiamondPlatePbrSet(repeatX = 3, repeatY = 3, dark = false) {
  const size = 256;
  const aC = makeCanvas(size);
  const bC = makeCanvas(size);
  const rC = makeCanvas(size);
  const mC = makeCanvas(size);
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const rCtx = rC.getContext('2d');
  const mCtx = mC.getContext('2d');

  aCtx.fillStyle = dark ? '#20242a' : '#8b939d';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#484848';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = dark ? '#a8a8a8' : '#7a7a7a';
  rCtx.fillRect(0, 0, size, size);
  mCtx.fillStyle = dark ? '#7a7a7a' : '#e6e6e6';
  mCtx.fillRect(0, 0, size, size);

  // Horizontal brushed aluminum grain lines
  for (let y = 0; y < size; y += 2) {
    const shade = (hash2d(y, 1, 333) - 0.5) * 18;
    aCtx.fillStyle = shade > 0 ? `rgba(255,255,255,${shade / 240})` : `rgba(0,0,0,${-shade / 240})`;
    aCtx.fillRect(0, y, size, 1.5);
  }

  // Alternating raised 45deg diamond-plate lugs
  const step = 32;
  for (let gy = 0; gy < size / step; gy++) {
    for (let gx = 0; gx < size / step; gx++) {
      const cx = gx * step + step * 0.5;
      const cy = gy * step + step * 0.5;
      const angle = (gx + gy) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4;

      const drawLug = (ctx, color) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 3.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawLug(aCtx, dark ? '#383e47' : '#c6ced8');
      drawLug(bCtx, '#efefef');
      drawLug(rCtx, dark ? '#787878' : '#404040');
      drawLug(mCtx, dark ? '#a8a8a8' : '#ffffff');
    }
  }

  const bData = bCtx.getImageData(0, 0, size, size).data;
  const heights = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) heights[i] = bData[i * 4] / 255;

  return {
    map: configureTexture(aC, { repeatX, repeatY, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX, repeatY, isColor: false }),
    roughnessMap: configureTexture(rC, { repeatX, repeatY, isColor: false }),
    metalnessMap: configureTexture(mC, { repeatX, repeatY, isColor: false }),
    normalMap: heightToNormalTexture(heights, size, 3.0, repeatX, repeatY),
  };
}

/**
 * Stitched perforated dark leather PBR texture set for seats visible through glass windshields.
 */
export function createPerforatedLeatherPbrSet(repeatX = 2, repeatY = 2) {
  const size = 256;
  const aC = makeCanvas(size);
  const bC = makeCanvas(size);
  const rC = makeCanvas(size);
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const rCtx = rC.getContext('2d');

  aCtx.fillStyle = '#24201f';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#d8d8d8';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#a8a8a8';
  rCtx.fillRect(0, 0, size, size);

  // Subtle leather grain speckles
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const n = hash2d(x, y, 709);
      const a = Math.round(n * 18);
      aCtx.fillStyle = `rgba(255,245,235,${a / 255})`;
      aCtx.fillRect(x, y, 2, 2);
    }
  }

  // Perforated pinhole grid
  for (let y = 8; y < size; y += 14) {
    const shift = ((y / 14) % 2) * 7;
    for (let x = 8; x < size; x += 14) {
      aCtx.fillStyle = '#0c0b0b';
      aCtx.beginPath();
      aCtx.arc((x + shift) % size, y, 2.2, 0, Math.PI * 2);
      aCtx.fill();
      bCtx.fillStyle = '#1f1f1f';
      bCtx.beginPath();
      bCtx.arc((x + shift) % size, y, 2.4, 0, Math.PI * 2);
      bCtx.fill();
      rCtx.fillStyle = '#ececec';
      rCtx.beginPath();
      rCtx.arc((x + shift) % size, y, 2.2, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  // Diamond contrast accent stitching
  aCtx.strokeStyle = 'rgba(217, 108, 31, 0.58)';
  aCtx.lineWidth = 2;
  aCtx.setLineDash([6, 4]);
  for (let d = -size; d < size * 2; d += 64) {
    aCtx.beginPath();
    aCtx.moveTo(d, 0);
    aCtx.lineTo(d + size, size);
    aCtx.moveTo(d + size, 0);
    aCtx.lineTo(d, size);
    aCtx.stroke();
  }
  aCtx.setLineDash([]);

  const bData = bCtx.getImageData(0, 0, size, size).data;
  const heights = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) heights[i] = bData[i * 4] / 255;

  return {
    map: configureTexture(aC, { repeatX, repeatY, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX, repeatY, isColor: false }),
    roughnessMap: configureTexture(rC, { repeatX, repeatY, isColor: false }),
    normalMap: heightToNormalTexture(heights, size, 2.2, repeatX, repeatY),
  };
}

/**
 * Hexagonal steel grille mesh backing PBR texture set for Thar & Gladiator front grilles.
 */
export function createGrilleMeshPbrSet(repeatX = 4, repeatY = 2) {
  const size = 128;
  const aC = makeCanvas(size);
  const bC = makeCanvas(size);
  const rC = makeCanvas(size);
  const mC = makeCanvas(size);
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const rCtx = rC.getContext('2d');
  const mCtx = mC.getContext('2d');

  aCtx.fillStyle = '#07080a';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#101010';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#e0e0e0';
  rCtx.fillRect(0, 0, size, size);
  mCtx.fillStyle = '#202020';
  mCtx.fillRect(0, 0, size, size);

  const hex = (ctx, cx, cy, rad, color, lw) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + Math.PI / 6;
      const px = cx + Math.cos(ang) * rad;
      const py = cy + Math.sin(ang) * rad;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  };

  const rad = 11;
  const dx = rad * 1.732;
  const dy = rad * 1.5;
  for (let row = -1; row <= Math.ceil(size / dy) + 1; row++) {
    const ox = (row % 2) * (dx * 0.5);
    for (let col = -1; col <= Math.ceil(size / dx) + 1; col++) {
      const cx = col * dx + ox;
      const cy = row * dy;
      hex(aCtx, cx, cy, rad, '#2e333a', 3);
      hex(bCtx, cx, cy, rad, '#e8e8e8', 3);
      hex(rCtx, cx, cy, rad, '#585858', 3);
      hex(mCtx, cx, cy, rad, '#d8d8d8', 3);
    }
  }

  const bData = bCtx.getImageData(0, 0, size, size).data;
  const heights = new Float32Array(size * size);
  for (let i = 0; i < size * size; i++) heights[i] = bData[i * 4] / 255;

  return {
    map: configureTexture(aC, { repeatX, repeatY, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX, repeatY, isColor: false }),
    roughnessMap: configureTexture(rC, { repeatX, repeatY, isColor: false }),
    metalnessMap: configureTexture(mC, { repeatX, repeatY, isColor: false }),
    normalMap: heightToNormalTexture(heights, size, 3.0, repeatX, repeatY),
  };
}

/**
 * Heat-tinted rainbow weld titanium gradient texture for Kawasaki Ninja H2R exhaust pipe.
 */
export function createTitaniumExhaustTexture() {
  const c = makeCanvas(256);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0.0, '#c8cfd6');
  g.addColorStop(0.28, '#d4b483');
  g.addColorStop(0.52, '#a36fd4');
  g.addColorStop(0.76, '#3b82f6');
  g.addColorStop(0.92, '#c89b6e');
  g.addColorStop(1.0, '#b9c2cc');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle brushed ring weld bands
  for (let x = 24; x < 256; x += 36) {
    ctx.fillStyle = 'rgba(20, 14, 30, 0.22)';
    ctx.fillRect(x, 0, 3, 256);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x + 3, 0, 2, 256);
  }
  return configureTexture(c, { repeatX: 1, repeatY: 1, isColor: true });
}

/**
 * Seamless terracotta / slate sloped roof tile PBR set (albedo + bump + roughness maps).
 */
export function createRoofTilePbrSet(repeatX = 3, repeatY = 2, tintHex = '#8d3b2e') {
  const size = 256;
  const albedo = makeCanvas(size);
  const bump = makeCanvas(size);
  const rough = makeCanvas(size);
  const aCtx = albedo.getContext('2d');
  const bCtx = bump.getContext('2d');
  const rCtx = rough.getContext('2d');

  const base = new THREE.Color(tintHex);
  const br = Math.round(base.r * 255);
  const bg = Math.round(base.g * 255);
  const bb = Math.round(base.b * 255);

  aCtx.fillStyle = `rgb(${br}, ${bg}, ${bb})`;
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#555555';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 8;
  const rowH = size / rows;
  const colW = size / cols;

  for (let row = 0; row < rows; row++) {
    const y = row * rowH;
    const offset = row % 2 === 0 ? 0 : colW * 0.5;
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offset;
      const v = ((row * 17 + col * 31) & 15) - 7;
      aCtx.fillStyle = `rgb(${Math.max(20, Math.min(245, br + v * 2))}, ${Math.max(20, Math.min(245, bg + v))}, ${Math.max(20, Math.min(245, bb + v))})`;
      aCtx.fillRect(x + 1, y + 1, colW - 2, rowH - 3);

      // Curved barrel highlight
      const grad = bCtx.createLinearGradient(x, y, x + colW, y);
      grad.addColorStop(0.0, '#383838');
      grad.addColorStop(0.5, '#eaeaea');
      grad.addColorStop(1.0, '#383838');
      bCtx.fillStyle = grad;
      bCtx.fillRect(x + 1, y + 1, colW - 2, rowH - 3);

      // Shadowed overlap lip
      aCtx.fillStyle = 'rgba(18, 12, 10, 0.35)';
      aCtx.fillRect(x, y + rowH - 3, colW, 3);
      bCtx.fillStyle = '#181818';
      bCtx.fillRect(x, y + rowH - 3, colW, 3);

      const rg = Math.max(130, Math.min(230, 185 + v * 4));
      rCtx.fillStyle = `rgb(${rg}, ${rg}, ${rg})`;
      rCtx.fillRect(x + 1, y + 1, colW - 2, rowH - 3);
    }
  }

  return {
    map: configureTexture(albedo, { repeatX, repeatY, isColor: true }),
    bumpMap: configureTexture(bump, { repeatX, repeatY, isColor: false }),
    roughnessMap: configureTexture(rough, { repeatX, repeatY, isColor: false }),
  };
}

/**
 * Modern village home brick + concrete plaster wall PBR set (albedo + bump + roughness maps).
 */
export function createBrickPlasterPbrSet(repeatX = 2, repeatY = 2, plasterHex = '#e7dfd3', brickHex = '#9e4c3b') {
  const size = 256;
  const albedo = makeCanvas(size);
  const bump = makeCanvas(size);
  const rough = makeCanvas(size);
  const aCtx = albedo.getContext('2d');
  const bCtx = bump.getContext('2d');
  const rCtx = rough.getContext('2d');

  // Plastered upper wall
  aCtx.fillStyle = plasterHex;
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#929292';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  // Subtle trowel stucco micro-grain
  for (let i = 0; i < 650; i++) {
    const px = (i * 73) % size;
    const py = (i * 137) % size;
    const light = i % 2 === 0;
    aCtx.fillStyle = light ? 'rgba(255,255,255,0.06)' : 'rgba(50,40,30,0.06)';
    aCtx.fillRect(px, py, 6, 3);
    bCtx.fillStyle = light ? 'rgba(215,215,215,0.16)' : 'rgba(80,80,80,0.16)';
    bCtx.fillRect(px, py, 5, 3);
  }

  // Exposed brick masonry wainscoting band along bottom 30%
  const bandTop = Math.floor(size * 0.7);
  aCtx.fillStyle = '#c8bfb2'; // Mortar base
  aCtx.fillRect(0, bandTop, size, size - bandTop);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, bandTop, size, size - bandTop);

  const bCol = new THREE.Color(brickHex);
  const rr = Math.round(bCol.r * 255);
  const gg = Math.round(bCol.g * 255);
  const bb = Math.round(bCol.b * 255);
  const bh = 12;
  const bw = 32;
  for (let y = bandTop + 2; y < size; y += bh + 2) {
    const off = (Math.floor((y - bandTop) / (bh + 2)) % 2) * 16;
    for (let x = -16; x < size; x += bw + 2) {
      const shade = (((x * 13 + y * 29) & 15) - 7) * 2;
      aCtx.fillStyle = `rgb(${Math.max(30, Math.min(235, rr + shade))}, ${Math.max(20, Math.min(235, gg + shade))}, ${Math.max(20, Math.min(235, bb + shade))})`;
      aCtx.fillRect(x + off, y, bw, bh);
      bCtx.fillStyle = '#dadada';
      bCtx.fillRect(x + off, y, bw, bh);
      rCtx.fillStyle = '#ebebeb';
      rCtx.fillRect(x + off, y, bw, bh);
    }
  }

  // Crisp concrete trim divider line
  aCtx.fillStyle = '#d1cac0';
  aCtx.fillRect(0, bandTop - 4, size, 5);
  bCtx.fillStyle = '#f0f0f0';
  bCtx.fillRect(0, bandTop - 4, size, 5);

  return {
    map: configureTexture(albedo, { repeatX, repeatY, isColor: true }),
    bumpMap: configureTexture(bump, { repeatX, repeatY, isColor: false }),
    roughnessMap: configureTexture(rough, { repeatX, repeatY, isColor: false }),
  };
}

/**
 * Glossy churned tropical mud PBR texture set (albedo + bump + normal + roughness + crevice AO).
 */
export function createMudPbrSet(repeatX = 4, repeatY = 4) {
  const size = 256;
  const aC = makeCanvas(size);
  const bC = makeCanvas(size);
  const rC = makeCanvas(size);
  const aoC = makeCanvas(size);
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const rCtx = rC.getContext('2d');
  const aoCtx = aoC.getContext('2d');
  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const aoImg = aoCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = tileFbm(u, v, 4, 3, 521);
      const ruts = Math.sin(u * Math.PI * 6 + macro * 2.4) * 0.5 + 0.5;
      const micro = tileFbm(u, v, 14, 2, 709);
      const h = macro * 0.52 + ruts * 0.25 + micro * 0.23;
      heights[y * size + x] = h;
      const puddle = h < 0.42 ? 1 - h / 0.42 : 0;
      const i = (y * size + x) * 4;
      aImg.data[i] = Math.round(54 + h * 46 - puddle * 18);
      aImg.data[i + 1] = Math.round(39 + h * 34 - puddle * 14);
      aImg.data[i + 2] = Math.round(24 + h * 20 - puddle * 8);
      aImg.data[i + 3] = 255;

      const b = Math.round(h * 255);
      bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = b;
      bImg.data[i + 3] = 255;

      // Low roughness in wet puddles -> glossy specular sheen; rough on clod peaks
      const rough = Math.round(THREE.MathUtils.clamp(210 - puddle * 165 + (micro - 0.5) * 40, 34, 240));
      rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rough;
      rImg.data[i + 3] = 255;

      const ao = Math.round(THREE.MathUtils.clamp(142 + h * 112, 128, 255));
      aoImg.data[i] = aoImg.data[i + 1] = aoImg.data[i + 2] = ao;
      aoImg.data[i + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  return {
    map: configureTexture(aC, { repeatX, repeatY, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX, repeatY, isColor: false }),
    normalMap: heightToNormalTexture(heights, size, 2.8, repeatX, repeatY),
    roughnessMap: configureTexture(rC, { repeatX, repeatY, isColor: false }),
    aoMap: configureTexture(aoC, { repeatX, repeatY, isColor: false }),
  };
}

/**
 * Mossy wet jungle rock PBR texture set (albedo + bump + normal + roughness + crevice AO).
 */
export function createWetRockPbrSet(repeatX = 2, repeatY = 2) {
  const size = 256;
  const aC = makeCanvas(size);
  const bC = makeCanvas(size);
  const rC = makeCanvas(size);
  const aoC = makeCanvas(size);
  const aCtx = aC.getContext('2d');
  const bCtx = bC.getContext('2d');
  const rCtx = rC.getContext('2d');
  const aoCtx = aoC.getContext('2d');
  const aImg = aCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const aoImg = aoCtx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const strata = Math.sin(v * Math.PI * 8 + tileFbm(u, v, 3, 2, 137) * 3.1) * 0.5 + 0.5;
      const detail = tileFbm(u, v, 10, 3, 409);
      const mossMask = THREE.MathUtils.clamp((tileFbm(u, v, 6, 2, 829) - 0.54) * 3.2, 0, 1);
      const val = strata * 0.34 + detail * 0.66;
      heights[y * size + x] = val;
      const i = (y * size + x) * 4;
      const baseLum = 78 + val * 84;
      aImg.data[i] = Math.round(THREE.MathUtils.lerp(baseLum * 0.92, 46 + val * 36, mossMask));
      aImg.data[i + 1] = Math.round(THREE.MathUtils.lerp(baseLum * 0.98, 92 + val * 52, mossMask));
      aImg.data[i + 2] = Math.round(THREE.MathUtils.lerp(baseLum * 0.96, 40 + val * 26, mossMask));
      aImg.data[i + 3] = 255;

      const b = Math.round(val * 255);
      bImg.data[i] = bImg.data[i + 1] = bImg.data[i + 2] = b;
      bImg.data[i + 3] = 255;

      // Wet dark stone has glossy lower roughness; mossy patches stay matte
      const rough = Math.round(THREE.MathUtils.lerp(92 + val * 76, 224, mossMask));
      rImg.data[i] = rImg.data[i + 1] = rImg.data[i + 2] = rough;
      rImg.data[i + 3] = 255;

      const ao = Math.round(THREE.MathUtils.clamp(124 + val * 130, 110, 255));
      aoImg.data[i] = aoImg.data[i + 1] = aoImg.data[i + 2] = ao;
      aoImg.data[i + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  return {
    map: configureTexture(aC, { repeatX, repeatY, isColor: true }),
    bumpMap: configureTexture(bC, { repeatX, repeatY, isColor: false }),
    normalMap: heightToNormalTexture(heights, size, 2.5, repeatX, repeatY),
    roughnessMap: configureTexture(rC, { repeatX, repeatY, isColor: false }),
    aoMap: configureTexture(aoC, { repeatX, repeatY, isColor: false }),
  };
}



