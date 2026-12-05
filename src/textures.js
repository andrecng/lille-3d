import * as THREE from "three";

function makeCanvasTexture(width, height, drawFn, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function drawRealisticFacade(ctx, w, h, palette) {
  ctx.fillStyle = palette.wall;
  ctx.fillRect(0, 0, w, h);

  // Organic masonry / weathered plaster variation
  if (palette.brick) {
    for (let y = 0; y < h; y += 8) {
      const offset = (y / 8) % 2 === 0 ? 0 : 10;
      for (let x = -10; x < w; x += 20) {
        const n = ((x * 31 + y * 17) % 24) - 12;
        ctx.fillStyle = `rgba(${palette.br + n}, ${palette.bg + Math.round(n * 0.5)}, ${palette.bb + Math.round(n * 0.4)}, 0.34)`;
        ctx.fillRect(x + offset, y + 1, 18, 6);
      }
      ctx.fillStyle = "rgba(218, 206, 192, 0.16)";
      ctx.fillRect(0, y, w, 1);
    }
  } else {
    // Weathered limestone blocks
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 64) {
        const n = ((x * 13 + y * 29) % 14) - 7;
        ctx.fillStyle = n > 0 ? `rgba(255,250,242,${n * 0.008})` : `rgba(40,35,30,${-n * 0.009})`;
        ctx.fillRect(x, y, 64, 32);
      }
      ctx.fillStyle = "rgba(60, 55, 48, 0.15)";
      ctx.fillRect(0, y, w, 1.5);
    }
  }

  // Subtle vertical weathering streaks under ledges
  const streakGrad = ctx.createLinearGradient(0, 0, 0, 48);
  streakGrad.addColorStop(0, "rgba(20, 18, 16, 0.2)");
  streakGrad.addColorStop(1, "rgba(20, 18, 16, 0)");
  ctx.fillStyle = streakGrad;
  ctx.fillRect(0, 10, w, 40);
  ctx.fillRect(0, h / 2 + 4, w, 36);

  // Carved stone stringcourses / cornices
  ctx.fillStyle = palette.trim;
  ctx.fillRect(0, 0, w, 11);
  ctx.fillRect(0, h / 2 - 4, w, 8);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fillRect(0, 11, w, 4);
  ctx.fillRect(0, h / 2 + 4, w, 3);

  // Windows (2 rows x 4 cols) with realistic recessed depth
  const cols = 4;
  const rows = 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = c * (w / cols) + 18;
      const wy = r * (h / rows) + 26;
      const ww = w / cols - 36;
      const wh = h / rows - 54;

      // Cast drop shadow from stone surround
      ctx.fillStyle = "rgba(12, 10, 9, 0.32)";
      ctx.fillRect(wx - 4, wy - 4, ww + 11, wh + 13);

      // Stone casing + lintel + sill
      ctx.fillStyle = palette.trim;
      ctx.fillRect(wx - 5, wy - 7, ww + 10, wh + 13);
      ctx.fillRect(wx - 8, wy - 10, ww + 16, 6);
      ctx.fillRect(wx - 7, wy + wh + 3, ww + 14, 5);

      // Deep dark interior behind glass (PMREM sky reflections will shine on top!)
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, "#101720");
      grad.addColorStop(0.5, "#192433");
      grad.addColorStop(1, "#0d1219");
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Subtle interior curtain / room depth hint
      if ((r * 5 + c * 3) % 3 === 0) {
        ctx.fillStyle = "rgba(190, 178, 160, 0.14)";
        ctx.fillRect(wx + 2, wy + 2, ww * 0.28, wh - 4);
      }

      // Window frame & mullions
      ctx.fillStyle = palette.mullion;
      ctx.fillRect(wx, wy, ww, 3);
      ctx.fillRect(wx, wy + wh - 3, ww, 3);
      ctx.fillRect(wx, wy, 3, wh);
      ctx.fillRect(wx + ww - 3, wy, 3, wh);
      ctx.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);
      ctx.fillRect(wx, wy + wh * 0.36, ww, 2.5);
      ctx.fillRect(wx, wy + wh * 0.68, ww, 2);

      // Wrought iron balcony guard rail
      if (palette.balcony) {
        ctx.fillStyle = "#171a1f";
        ctx.fillRect(wx - 4, wy + wh - 20, ww + 8, 3);
        ctx.fillRect(wx - 4, wy + wh - 3, ww + 8, 3);
        for (let bx = wx - 2; bx <= wx + ww + 2; bx += 7) {
          ctx.fillRect(bx, wy + wh - 20, 2, 18);
        }
      }
    }
  }
}

export function createCityMaterials() {
  // Shared bump map (recessed windows + protruding ledges)
  const facadeBump = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#949494";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#e0e0e0";
      ctx.fillRect(0, 0, w, 11);
      ctx.fillRect(0, h / 2 - 4, w, 8);
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          const wx = c * (w / 4) + 18;
          const wy = r * (h / 2) + 26;
          const ww = w / 4 - 36;
          const wh = h / 2 - 54;
          ctx.fillStyle = "#d4d4d4";
          ctx.fillRect(wx - 5, wy - 7, ww + 10, wh + 13);
          ctx.fillStyle = "#202020";
          ctx.fillRect(wx, wy, ww, wh);
        }
      }
    },
    { srgb: false }
  );

  // KEY TO REALISM: Roughness map!
  // Matte masonry/brick = 0.88 (#e0e0e0), Window glass = 0.08 (#141414) so glass reflects the PMREM sky!
  const facadeRoughness = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = "#e2e2e2";
      ctx.fillRect(0, 0, w, h);
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          const wx = c * (w / 4) + 20;
          const wy = r * (h / 2) + 28;
          const ww = w / 4 - 40;
          const wh = h / 2 - 58;
          ctx.fillStyle = "#161616";
          ctx.fillRect(wx, wy, ww, wh);
        }
      }
    },
    { srgb: false }
  );

  // Subtle night-only emissive map (warm lit rooms, some dark)
  const windowEmissive = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, w, h);
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        if (rand() > 0.42) {
          const wx = c * (w / 4) + 21;
          const wy = r * (h / 2) + 29;
          const ww = w / 4 - 42;
          const wh = h / 2 - 60;
          const warm = rand() > 0.22;
          ctx.fillStyle = warm ? "#ffbe6b" : "#b5d8ff";
          ctx.fillRect(wx, wy, ww, wh);
          ctx.fillStyle = "#000000";
          ctx.fillRect(wx + ww / 2 - 2, wy, 4, wh);
          ctx.fillRect(wx, wy + wh * 0.36, ww, 3);
        }
      }
    }
  });

  // 1. Muted Northern-France Flemish Brick (natural desaturated tone)
  const brickTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    drawRealisticFacade(ctx, w, h, {
      wall: "#8f4e3c",
      br: 112,
      bg: 54,
      bb: 40,
      trim: "#d8ccb8",
      mullion: "#d5cbb8",
      brick: true,
      balcony: false,
    });
  });

  // 2. Weathered Lille Limestone / Haussmann
  const stoneTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    drawRealisticFacade(ctx, w, h, {
      wall: "#cdc4b4",
      trim: "#dfd7c8",
      mullion: "#c7bfb0",
      brick: false,
      balcony: true,
    });
  });

  // 3. Vieux-Lille Ochre / Sandstone
  const ochreTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    drawRealisticFacade(ctx, w, h, {
      wall: "#b58b5e",
      br: 155,
      bg: 114,
      bb: 74,
      trim: "#dfd4be",
      mullion: "#2c241d",
      brick: true,
      balcony: true,
    });
  });

  // 4. Modern Reflective Glass Tower (Euralille)
  const glassTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#243444");
    grad.addColorStop(0.5, "#33495e");
    grad.addColorStop(1, "#1c2936");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) {
      ctx.fillStyle = "#18212b";
      ctx.fillRect(0, y, w, 10);
    }
    for (let x = 0; x < w; x += 64) {
      ctx.fillStyle = "#151e28";
      ctx.fillRect(x, 0, 5, h);
    }
  });

  // 5. Realistic Ground-floor Shopfront with contact AO gradient at street level
  const shopTex = makeCanvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = "#36322f";
    ctx.fillRect(0, 0, w, h);

    // Stone cornice separating shop from upper floors
    ctx.fillStyle = "#cfc5b4";
    ctx.fillRect(0, 0, w, 24);
    ctx.fillStyle = "rgba(0,0,0,0.34)";
    ctx.fillRect(0, 24, w, 7);

    const bays = 3;
    const shopFrames = ["#24332e", "#382524", "#212b38"];
    for (let i = 0; i < bays; i++) {
      const bx = i * (w / bays) + 12;
      const bw = w / bays - 24;
      ctx.fillStyle = shopFrames[i % shopFrames.length];
      ctx.fillRect(bx, 32, bw, h - 32);

      // Dark reflective glass display window
      const wg = ctx.createLinearGradient(bx, 64, bx, h - 16);
      wg.addColorStop(0, "#141c26");
      wg.addColorStop(0.7, "#24221f");
      wg.addColorStop(1, "#0f1318");
      ctx.fillStyle = wg;
      ctx.fillRect(bx + 10, 68, bw - 20, h - 86);

      // Shop fascia board
      ctx.fillStyle = i === 1 ? "#6b2626" : "#1c232d";
      ctx.fillRect(bx + 6, 40, bw - 12, 22);
      ctx.fillStyle = "#e6d8be";
      ctx.fillRect(bx + 26, 48, bw - 52, 4);
    }

    // Contact Ambient Occlusion at the very bottom where wall meets sidewalk!
    const ao = ctx.createLinearGradient(0, h - 42, 0, h);
    ao.addColorStop(0, "rgba(0,0,0,0)");
    ao.addColorStop(1, "rgba(8,8,10,0.48)");
    ctx.fillStyle = ao;
    ctx.fillRect(0, h - 42, w, 42);
  });

  const shopRoughness = makeCanvasTexture(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#d8d8d8";
      ctx.fillRect(0, 0, w, h);
      const bays = 3;
      for (let i = 0; i < bays; i++) {
        const bx = i * (w / bays) + 22;
        const bw = w / bays - 44;
        ctx.fillStyle = "#141414"; // reflective shopfront glass
        ctx.fillRect(bx, 68, bw, h - 86);
      }
    },
    { srgb: false }
  );

  const shopEmissive = makeCanvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, w, h);
    const bays = 3;
    for (let i = 0; i < bays; i++) {
      const bx = i * (w / bays) + 24;
      const bw = w / bays - 48;
      const g = ctx.createLinearGradient(bx, 74, bx, h - 22);
      g.addColorStop(0, "#5c4226");
      g.addColorStop(0.65, "#ffca7a");
      g.addColorStop(1, "#3b2c1a");
      ctx.fillStyle = g;
      ctx.fillRect(bx, 74, bw, h - 96);
    }
  });

  // 6. Asphalt road with worn aggregate, subtle wheel tracks & markings
  const roadTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#2c3037";
    ctx.fillRect(0, 0, w, h);
    // Subtle lighter tire tracks
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    ctx.fillRect(w * 0.2, 0, w * 0.18, h);
    ctx.fillRect(w * 0.62, 0, w * 0.18, h);
    for (let i = 0; i < 1800; i++) {
      const x = (i * 73) % w;
      const y = (i * 137) % h;
      const v = 38 + (i % 18);
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
      ctx.fillRect(x, y, 2, 2);
    }
    // Stone curbs
    ctx.fillStyle = "#7e828a";
    ctx.fillRect(0, 0, 8, h);
    ctx.fillRect(w - 8, 0, 8, h);
    // Dashed road marking
    ctx.fillStyle = "rgba(232, 236, 240, 0.65)";
    ctx.fillRect(w / 2 - 2.5, 24, 5, 86);
    ctx.fillRect(w / 2 - 2.5, 150, 5, 82);
  });

  // 7. Lille Cobblestones (Grand'Place / Vieux-Lille)
  const cobbleTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#8d8478";
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      const off = (y / 16) % 2 === 0 ? 0 : 8;
      for (let x = -8; x < w; x += 16) {
        const v = 132 + ((x * 11 + y * 17) % 24);
        ctx.fillStyle = `rgb(${v},${v - 5},${v - 11})`;
        ctx.fillRect(x + off + 1, y + 1, 14, 14);
      }
    }
  });

  const roofTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#363c46";
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 12) {
      ctx.fillStyle = "rgba(15, 18, 24, 0.28)";
      ctx.fillRect(0, y, w, 2);
    }
  });

  const groundTex = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#847e75";
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 16) {
        for (let x = 0; x < w; x += 16) {
          const v = 124 + ((x * 7 + y * 13) % 18);
          ctx.fillStyle = `rgb(${v},${v - 3},${v - 8})`;
          ctx.fillRect(x + 1, y + 1, 14, 14);
        }
      }
    },
    { repeatX: 280, repeatY: 280 }
  );

  const brickMat = new THREE.MeshStandardMaterial({
    map: brickTex,
    bumpMap: facadeBump,
    bumpScale: 0.16,
    roughnessMap: facadeRoughness,
    roughness: 1.0,
    metalness: 0.08,
    emissiveMap: windowEmissive,
    emissive: new THREE.Color(0xffc778),
    emissiveIntensity: 0.0,
  });

  const stoneMat = new THREE.MeshStandardMaterial({
    map: stoneTex,
    bumpMap: facadeBump,
    bumpScale: 0.14,
    roughnessMap: facadeRoughness,
    roughness: 1.0,
    metalness: 0.08,
    emissiveMap: windowEmissive,
    emissive: new THREE.Color(0xffc778),
    emissiveIntensity: 0.0,
  });

  const ochreMat = new THREE.MeshStandardMaterial({
    map: ochreTex,
    bumpMap: facadeBump,
    bumpScale: 0.15,
    roughnessMap: facadeRoughness,
    roughness: 1.0,
    metalness: 0.08,
    emissiveMap: windowEmissive,
    emissive: new THREE.Color(0xffc778),
    emissiveIntensity: 0.0,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    map: glassTex,
    emissiveMap: windowEmissive,
    emissive: new THREE.Color(0x9ad4ff),
    emissiveIntensity: 0.0,
    roughness: 0.1,
    metalness: 0.82,
  });

  const shopMat = new THREE.MeshStandardMaterial({
    map: shopTex,
    roughnessMap: shopRoughness,
    roughness: 1.0,
    metalness: 0.12,
    emissiveMap: shopEmissive,
    emissive: new THREE.Color(0xffcc82),
    emissiveIntensity: 0.08,
  });

  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex,
    roughness: 0.85,
    metalness: 0.1,
  });

  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex,
    roughness: 0.72,
    metalness: 0.08,
  });

  const pedestrianMat = new THREE.MeshStandardMaterial({
    map: cobbleTex,
    roughness: 0.84,
    metalness: 0.05,
  });

  const parkMat = new THREE.MeshStandardMaterial({
    color: 0x3f6b3c,
    roughness: 0.96,
    metalness: 0.0,
  });

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x164463,
    roughness: 0.08,
    metalness: 0.75,
  });

  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: 0.9,
    metalness: 0.02,
  });

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x473629, roughness: 0.95 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x356133, roughness: 0.86 });
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x22272f, roughness: 0.45, metalness: 0.75 });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff5db,
    emissive: 0xffc66e,
    emissiveIntensity: 0.3,
    roughness: 0.15,
  });

  return {
    brickMat,
    stoneMat,
    ochreMat,
    glassMat,
    shopMat,
    roofMat,
    roadMat,
    pedestrianMat,
    parkMat,
    waterMat,
    groundMat,
    trunkMat,
    foliageMat,
    lampPoleMat,
    lampBulbMat,
    setNightEmissive(intensity) {
      // Keep windows natural during day/sunset, glowing warmly at dusk/night (triggers HDR bloom!)
      brickMat.emissiveIntensity = intensity;
      stoneMat.emissiveIntensity = intensity;
      ochreMat.emissiveIntensity = intensity;
      glassMat.emissiveIntensity = intensity * 0.8;
      shopMat.emissiveIntensity = Math.max(0.06, intensity * 1.25);
      lampBulbMat.emissiveIntensity = Math.max(0.15, intensity * 3.2);
    },
  };
}

// Fjord-flight-inspired procedural atmospheric sky dome with cumulus/cirrus clouds, sun glare & ground bounce
export function createSkyDome() {
  const geo = new THREE.SphereGeometry(920, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color(0x1f3a66) },
      uMidColor: { value: new THREE.Color(0x52739e) },
      uHorizonSun: { value: new THREE.Color(0xf0a068) },
      uHorizonAway: { value: new THREE.Color(0x7c93b0) },
      uGroundBounce: { value: new THREE.Color(0x3a322d) },
      uSunColor: { value: new THREE.Color(0xffe1aa) },
      uCloudLit: { value: new THREE.Color(0xffdec2) },
      uCloudShade: { value: new THREE.Color(0x5a687d) },
      uSunDir: { value: new THREE.Vector3(0.6, 0.25, 0.5).normalize() },
      uGlowStrength: { value: 1.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonSun;
      uniform vec3 uHorizonAway;
      uniform vec3 uGroundBounce;
      uniform vec3 uSunColor;
      uniform vec3 uCloudLit;
      uniform vec3 uCloudShade;
      uniform vec3 uSunDir;
      uniform float uGlowStrength;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.13 + vec2(17.1, 31.7);
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 rd = normalize(vDir);
        vec3 sunDir = normalize(uSunDir);
        float up = max(rd.y, 0.0);

        vec2 flatDir = normalize(rd.xz + vec2(1e-5, 0.0));
        vec2 sunFlat = normalize(sunDir.xz + vec2(1e-5, 0.0));
        float side = pow(max(dot(flatDir, sunFlat) * 0.5 + 0.5, 0.0), 3.0);

        vec3 horizon = mix(uHorizonAway, uHorizonSun, side);
        vec3 col = mix(horizon, uMidColor, smoothstep(0.0, 0.24, up));
        col = mix(col, uZenithColor, smoothstep(0.08, 0.78, up));

        // Soft sun glare & HDR core (triggers selective bloom!)
        float mu = max(dot(rd, sunDir), 0.0);
        float glare = pow(mu, 6.0) * 0.22 + pow(mu, 32.0) * 0.45 + pow(mu, 260.0) * 1.8;
        col += uSunColor * glare * uGlowStrength;
        col += uSunColor * exp(-up * 12.0) * side * 0.18 * uGlowStrength;

        // Fair-weather cumulus clouds lit toward the sun
        if (rd.y > 0.01) {
          vec2 proj = rd.xz / (up + 0.14);
          vec2 p = proj * 0.45 + vec2(uTime * 0.008, uTime * 0.004);
          float d0 = fbm(p);
          float d1 = fbm(p + sunFlat * 0.08);
          float body = smoothstep(0.50, 0.74, d0);
          float lit = clamp((d0 - d1) * 5.5 + 0.52, 0.0, 1.0);
          vec3 cloudCol = mix(uCloudShade, uCloudLit, lit);
          cloudCol += uSunColor * pow(mu, 10.0) * body * (1.0 - body) * 2.2 * uGlowStrength;
          float fade = smoothstep(0.015, 0.22, up);
          col = mix(col, cloudCol, body * fade * 0.82);
        } else {
          // Ground bounce for lower hemisphere (used by PMREM environment map!)
          col = mix(horizon, uGroundBounce, smoothstep(0.0, -0.35, rd.y));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}
