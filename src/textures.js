import * as THREE from "three/webgpu";
import { createFacadeMaterial } from "./facade.js";
import { createHeritageMaterial } from "./heritageMaterial.js";
import { createBasinWater, createGranite } from "./squareMaterials.js";

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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

export function createCityMaterials({ noiseTexture, interiors = true } = {}) {
  const facade = createFacadeMaterial({ noiseTexture, interiors });
  const facadeMat = facade.material;
  const heritageMat = createHeritageMaterial(noiseTexture);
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
  // Carriageway: worn asphalt, granite-sett gutters along both kerbs, faded dashes. U across 0..1, 512 px = 7.5 m along.
  const roadRand = mulberry(331);
  const roadTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#34373b";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 40 + roadRand() * 34;
      ctx.fillStyle = `rgba(${v},${v + 1},${v + 3},0.55)`;
      ctx.fillRect(roadRand() * w, roadRand() * h, 1.5 + roadRand() * 2, 1.5 + roadRand() * 2);
    }
    // patches and repairs
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = `rgba(${roadRand() < 0.5 ? "20,22,25" : "70,72,74"},0.25)`;
      ctx.fillRect(w * (0.15 + roadRand() * 0.6), roadRand() * h, w * (0.08 + roadRand() * 0.2), 30 + roadRand() * 120);
    }
    // tyre polish
    ctx.fillStyle = "rgba(10,10,12,0.12)";
    ctx.fillRect(w * 0.2, 0, w * 0.12, h);
    ctx.fillRect(w * 0.68, 0, w * 0.12, h);
    // gutters: two rows of granite setts each side
    for (const x0 of [0, w - w * 0.07]) {
      for (let y = 0; y < h; y += 9) {
        for (let k = 0; k < 2; k++) {
          const v = 95 + roadRand() * 35;
          ctx.fillStyle = `rgb(${v},${v - 3},${v - 8})`;
          ctx.fillRect(x0 + k * w * 0.035 + 1, y + 1, w * 0.035 - 2, 7);
        }
      }
    }
    // faded centre dashes
    ctx.fillStyle = "rgba(225, 225, 215, 0.55)";
    ctx.fillRect(w / 2 - 3, 40, 6, 170);
    ctx.fillRect(w / 2 - 3, 296, 6, 170);
  });

  // Granite kerbstone, UV in metres (256 px = 1 m)
  const kerbTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#a39f97";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) {
      const v = 120 + roadRand() * 70;
      ctx.fillStyle = `rgba(${v},${v - 2},${v - 6},0.6)`;
      ctx.fillRect(roadRand() * w, roadRand() * h, 2, 2);
    }
    ctx.fillStyle = "rgba(40,38,35,0.5)";
    ctx.fillRect(0, 0, 3, h);
  });

  // Pavement slabs (sidewalks and everything that is not road): 40 × 60 cm concrete flags. 512 px = 3 m.
  const slabTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#6f6c67";
    ctx.fillRect(0, 0, w, h);
    const sw = w / 3 * 0.6, sh = h / 3 * 0.4;
    for (let y = 0, r = 0; y < h; y += sh, r++) {
      for (let x = -(r % 2) * sw / 2; x < w; x += sw) {
        const v = 0.86 + roadRand() * 0.2;
        ctx.fillStyle = `rgb(${158 * v | 0},${153 * v | 0},${145 * v | 0})`;
        ctx.fillRect(x + 1.5, y + 1.5, sw - 3, sh - 3);
      }
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(35,32,28,${0.03 + roadRand() * 0.06})`;
      ctx.beginPath();
      ctx.arc(roadRand() * w, roadRand() * h, 10 + roadRand() * 50, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeatX: 6000, repeatY: 6000 });

  // Pool of lamplight on the ground
  const glowTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,200,130,1)");
    g.addColorStop(0.35, "rgba(255,180,110,0.45)");
    g.addColorStop(1, "rgba(255,170,100,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  glowTex.wrapS = glowTex.wrapT = THREE.ClampToEdgeWrapping;

  // 7. Lille Cobblestones (Grand'Place / Vieux-Lille)
  // Granite setts of the Grand'Place and the Vieux-Lille: ~14 cm stones in rows, dark joints. 1024 px = 7.5 m.
  const settRand = mulberry(211);
  const setts = [];
  {
    const S = 1024, px = S / 7.5; // pixels per metre
    const rowH = 0.15 * px;
    for (let y = 0, r = 0; y < S; y += rowH, r++) {
      let x = -settRand() * 0.15 * px;
      while (x < S) {
        const sw = (0.12 + settRand() * 0.08) * px;
        setts.push({ x, y, w: sw, h: rowH, t: settRand(), d: settRand() });
        x += sw;
      }
    }
  }
  const cobbleTex = makeCanvasTexture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = "#3e3a36";
    ctx.fillRect(0, 0, w, h);
    for (const c of setts) {
      const v = 0.78 + c.t * 0.34;
      const warm = c.d < 0.25 ? [8, 2, -6] : c.d > 0.85 ? [-6, -2, 4] : [0, 0, 0];
      const base = [128 + warm[0], 124 + warm[1], 118 + warm[2]].map((k) => Math.round(k * v));
      ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
      ctx.beginPath();
      ctx.roundRect(c.x + 1.6, c.y + 1.6, c.w - 3.2, c.h - 3.2, 3);
      ctx.fill();
      // polished top catches the light
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.beginPath();
      ctx.roundRect(c.x + c.w * 0.25, c.y + c.h * 0.25, c.w * 0.45, c.h * 0.4, 3);
      ctx.fill();
    }
    // dirt and wear
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(30,26,22,${0.03 + settRand() * 0.05})`;
      ctx.beginPath();
      ctx.arc(settRand() * w, settRand() * h, 20 + settRand() * 90, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const cobbleBump = makeCanvasTexture(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    for (const c of setts) {
      const g = ctx.createRadialGradient(c.x + c.w / 2, c.y + c.h / 2, 1, c.x + c.w / 2, c.y + c.h / 2, Math.max(c.w, c.h) * 0.62);
      g.addColorStop(0, "#e0e0e0");
      g.addColorStop(1, "#505050");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(c.x + 1.6, c.y + 1.6, c.w - 3.2, c.h - 3.2, 3);
      ctx.fill();
    }
  }, { srgb: false });

  const roofTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#363c46";
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 12) {
      ctx.fillStyle = "rgba(15, 18, 24, 0.28)";
      ctx.fillRect(0, y, w, 2);
    }
  });

  const groundTex = slabTex;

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


  // Roofs. UVs are metres: u along the eave, v up the slope. 512 px cover 2 m.
  const slateRand = mulberry(97);
  const slateTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#2f3439";
    ctx.fillRect(0, 0, w, h);
    const rowH = w / 2 * 0.19; // 19 cm courses
    for (let r = 0, y = 0; y < h; r++, y += rowH) {
      const off = (r % 2) * 0.5;
      const sw = w / 2 * 0.3;
      for (let x = -sw; x < w + sw; x += sw) {
        const v = 0.85 + slateRand() * 0.3;
        const base = [74, 82, 92].map((c) => Math.round(c * v));
        ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
        ctx.fillRect(x + off * sw + 1, y + 1, sw - 2, rowH - 1.5);
        // weathering: lighter bottom edge, lichen speck
        ctx.fillStyle = "rgba(160,170,178,0.10)";
        ctx.fillRect(x + off * sw + 1, y + rowH - 4, sw - 2, 2.5);
      }
    }
    // streaks of run-off
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(20,22,24,${0.05 + slateRand() * 0.08})`;
      ctx.fillRect(slateRand() * w, 0, 2 + slateRand() * 6, h);
    }
  }, { repeatX: 0.5, repeatY: 0.5 });
  const slateBump = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#101010";
    ctx.fillRect(0, 0, w, h);
    const rowH = w / 2 * 0.19;
    const g = ctx.createLinearGradient(0, 0, 0, rowH);
    g.addColorStop(0, "#606060");
    g.addColorStop(1, "#d8d8d8");
    for (let r = 0, y = 0; y < h; r++, y += rowH) {
      const off = (r % 2) * 0.5;
      const sw = w / 2 * 0.3;
      ctx.save();
      ctx.translate(0, y);
      ctx.fillStyle = g;
      for (let x = -sw; x < w + sw; x += sw) ctx.fillRect(x + off * sw + 1, 1, sw - 2, rowH - 1.5);
      ctx.restore();
    }
  }, { repeatX: 0.5, repeatY: 0.5, srgb: false });

  const tileRand = mulberry(131);
  const tileTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#5a2a1c";
    ctx.fillRect(0, 0, w, h);
    const rowH = w / 2 * 0.32; // Flemish pantiles, ~32 cm courses
    const tw = w / 2 * 0.22;
    for (let y = 0; y < h; y += rowH) {
      for (let x = 0; x < w; x += tw) {
        const v = 0.82 + tileRand() * 0.32;
        const dirty = tileRand() < 0.18 ? 0.78 : 1;
        const c = [158, 74, 48].map((k) => Math.round(k * v * dirty));
        const grad = ctx.createLinearGradient(x, 0, x + tw, 0);
        grad.addColorStop(0, `rgb(${c[0] * 0.7 | 0},${c[1] * 0.7 | 0},${c[2] * 0.7 | 0})`);
        grad.addColorStop(0.45, `rgb(${c[0]},${c[1]},${c[2]})`);
        grad.addColorStop(1, `rgb(${c[0] * 0.8 | 0},${c[1] * 0.8 | 0},${c[2] * 0.8 | 0})`);
        ctx.fillStyle = grad;
        ctx.fillRect(x, y + 1, tw, rowH - 3);
      }
    }
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = `rgba(40,45,30,${0.05 + tileRand() * 0.07})`;
      ctx.beginPath();
      ctx.arc(tileRand() * w, tileRand() * h, 10 + tileRand() * 40, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeatX: 0.5, repeatY: 0.5 });
  const tileBump = makeCanvasTexture(512, 512, (ctx, w, h) => {
    const rowH = w / 2 * 0.32;
    const tw = w / 2 * 0.22;
    for (let x = 0; x < w; x++) {
      const s = 0.5 + 0.5 * Math.sin(((x % tw) / tw) * Math.PI * 2 - Math.PI / 2);
      const v = Math.round(60 + s * 160);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, 0, 1, h);
    }
    ctx.fillStyle = "rgba(0,0,0,0.85)";
    for (let y = 0; y < h; y += rowH) ctx.fillRect(0, y, w, 3);
  }, { repeatX: 0.5, repeatY: 0.5, srgb: false });

  const slateMat = new THREE.MeshStandardMaterial({
    map: slateTex,
    bumpMap: slateBump,
    bumpScale: 1.2,
    roughness: 0.62,
    metalness: 0.0,
  });
  const tileMat = new THREE.MeshStandardMaterial({
    map: tileTex,
    bumpMap: tileBump,
    bumpScale: 2.0,
    roughness: 0.8,
    metalness: 0.0,
  });


  // Dormer front: a white-framed window in a stone surround (UV 0..1 over the front).
  const dormerTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = "#d9d2c3";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#c9c1b0";
    ctx.fillRect(0, 0, w, 10);
    const x0 = w * 0.17, x1 = w * 0.83, y0 = h * 0.1, y1 = h * 0.86;
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(x0 - 4, y0 - 4, x1 - x0 + 8, y1 - y0 + 8);
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, "#202833");
    g.addColorStop(1, "#11151a");
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    ctx.fillStyle = "#efece5";
    ctx.fillRect(x0, y0, x1 - x0, 6);
    ctx.fillRect(x0, y1 - 6, x1 - x0, 6);
    ctx.fillRect(x0, y0, 6, y1 - y0);
    ctx.fillRect(x1 - 6, y0, 6, y1 - y0);
    ctx.fillRect((x0 + x1) / 2 - 3, y0, 6, y1 - y0);
    ctx.fillRect(x0, y0 + (y1 - y0) * 0.38, x1 - x0, 5);
  }, { srgb: true });
  dormerTex.wrapS = dormerTex.wrapT = THREE.ClampToEdgeWrapping;
  const dormerMat = new THREE.MeshStandardMaterial({ map: dormerTex, roughness: 0.55, metalness: 0.0 });

  // Chimney stacks: Flemish brick, UV in metres (512 px = 1 m).
  const chimRand = mulberry(77);
  const chimneyTex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#b3a594";
    ctx.fillRect(0, 0, w, h);
    const bh = h * 0.065, bw = w * 0.22;
    for (let r = 0, y = 0; y < h; r++, y += bh) {
      for (let x = -(r % 2) * bw / 2; x < w; x += bw) {
        const v = 0.8 + chimRand() * 0.35;
        ctx.fillStyle = `rgb(${147 * v | 0},${72 * v | 0},${52 * v | 0})`;
        ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      }
    }
    const soot = ctx.createLinearGradient(0, 0, 0, h);
    soot.addColorStop(0, "rgba(20,18,16,0.0)");
    soot.addColorStop(1, "rgba(20,18,16,0.0)");
    ctx.fillStyle = soot;
    ctx.fillRect(0, 0, w, h);
  });
  const chimneyMat = new THREE.MeshStandardMaterial({ map: chimneyTex, roughness: 0.9, metalness: 0.0 });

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
    bumpMap: cobbleBump,
    bumpScale: 1.4,
    roughness: 0.78,
    metalness: 0.0,
  });

  const plazaMat = createGranite(noiseTexture);
  const basinMat = createBasinWater();
  const monumentStoneMat = new THREE.MeshStandardMaterial({ color: 0xbfb5a4, roughness: 0.86 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x45473c, roughness: 0.46, metalness: 0.74 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd8a640, roughness: 0.28, metalness: 0.95, emissive: 0x2a1a00, emissiveIntensity: 0.4 });

  const voiceSignTexture = makeCanvasTexture(1024, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = "bold 52px Georgia";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const ink = ctx.createLinearGradient(0, 9, 0, h - 4);
    ink.addColorStop(0, "#373c3b");
    ink.addColorStop(0.52, "#697575");
    ink.addColorStop(1, "#272c2a");
    ctx.fillStyle = "#282c29";
    ctx.fillText("L A   V O I X   D U   N O R D", w / 2 + 3, h / 2 + 3);
    ctx.fillStyle = ink;
    ctx.fillText("L A   V O I X   D U   N O R D", w / 2, h / 2);
  });
  const voiceSignMat = new THREE.MeshStandardMaterial({ map: voiceSignTexture, alphaTest: 0.45, roughness: 0.45, metalness: 0.35 });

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

  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, roughness: 0.75, side: THREE.DoubleSide });
  const bollardMat = new THREE.MeshStandardMaterial({ color: 0x1d2320, roughness: 0.42, metalness: 0.55 });
  const lampGlowMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  lampGlowMat.polygonOffset = true;
  lampGlowMat.polygonOffsetFactor = -4;
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x473629, roughness: 0.95 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x356133, roughness: 0.86 });
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x1b2420, roughness: 0.4, metalness: 0.6 });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff5db,
    emissive: 0xffc66e,
    emissiveIntensity: 0.3,
    roughness: 0.15,
  });

  return {
    facadeMat,
    heritageMat,
    voiceSignMat,
    brickMat,
    stoneMat,
    ochreMat,
    glassMat,
    shopMat,
    roofMat,
    slateMat,
    tileMat,
    dormerMat,
    chimneyMat,
    roadMat,
    pedestrianMat,
    plazaMat,
    basinMat,
    bronzeMat,
    monumentStoneMat,
    goldMat,
    parkMat,
    waterMat,
    groundMat,
    kerbMat,
    bollardMat,
    lampGlowMat,
    trunkMat,
    foliageMat,
    lampPoleMat,
    lampBulbMat,
    setNightEmissive(intensity) {
      facade.lamps.value = intensity;
      // Keep windows natural during day/sunset, glowing warmly at dusk/night (triggers HDR bloom!)
      brickMat.emissiveIntensity = intensity;
      stoneMat.emissiveIntensity = intensity;
      ochreMat.emissiveIntensity = intensity;
      glassMat.emissiveIntensity = intensity * 0.8;
      shopMat.emissiveIntensity = Math.max(0.06, intensity * 1.25);
      lampBulbMat.emissiveIntensity = Math.max(0.05, intensity * 3.2);
      lampGlowMat.opacity = Math.min(1, intensity * 0.45);
      lampGlowMat.visible = intensity > 0.02;
    },
  };
}
