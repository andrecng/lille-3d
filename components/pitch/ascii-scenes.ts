// Pure ASCII scene generators for the live pitch (/pitch).
// Every function takes a frame counter `t` (≈20 fps) and returns plain text,
// so scenes stay deterministic, cheap and readable on a projector.

export function hash(x: number, y: number, s = 0): number {
  const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

function smooth(a: number) {
  return a * a * (3 - 2 * a);
}

export function noise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

function grid(cols: number, rows: number, fill = " "): string[][] {
  return Array.from({ length: rows }, () => Array<string>(cols).fill(fill));
}

function put(g: string[][], x: number, y: number, text: string) {
  if (y < 0 || y >= g.length) return;
  for (let i = 0; i < text.length; i++) {
    const xx = x + i;
    if (xx >= 0 && xx < g[y].length && text[i] !== "\u0000") g[y][xx] = text[i];
  }
}

const join = (g: string[][]) => g.map((r) => r.join("")).join("\n");

/* ------------------------------------------------------------------ */
/* Starfield                                                           */
/* ------------------------------------------------------------------ */

export function starfield(t: number, cols = 140, rows = 44): string {
  const g = grid(cols, rows);
  const ramp = " .·+*";
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const h = hash(x, y, 3);
      if (h < 0.022) {
        const tw = 0.5 + 0.5 * Math.sin(t * (0.05 + h * 4) + h * 900);
        g[y][x] = ramp[Math.min(ramp.length - 1, Math.floor(tw * ramp.length))];
      }
    }
  }
  // a shooting star every ~6 s
  const cycle = t % 120;
  if (cycle < 26) {
    const sx = Math.floor(10 + cycle * 4.2);
    const sy = Math.floor(4 + cycle * 0.9);
    put(g, sx - 6, sy, "------*");
  }
  return join(g);
}

/* ------------------------------------------------------------------ */
/* Title: ODYSSÉE block letters with a decoding effect                */
/* ------------------------------------------------------------------ */

// "ANSI Shadow"-style banner font, one row of accents on top.
const FONT: Record<string, string[]> = {
  O: ["         ", " ██████╗ ", "██╔═══██╗", "██║   ██║", "██║   ██║", "╚██████╔╝", " ╚═════╝ "],
  D: ["        ", "██████╗ ", "██╔══██╗", "██║  ██║", "██║  ██║", "██████╔╝", "╚═════╝ "],
  Y: ["         ", "██╗   ██╗", "╚██╗ ██╔╝", " ╚████╔╝ ", "  ╚██╔╝  ", "   ██║   ", "   ╚═╝   "],
  S: ["        ", "███████╗", "██╔════╝", "███████╗", "╚════██║", "███████║", "╚══════╝"],
  E: ["        ", "███████╗", "██╔════╝", "█████╗  ", "██╔══╝  ", "███████╗", "╚══════╝"],
  É: ["   ▄█▀  ", "███████╗", "██╔════╝", "█████╗  ", "██╔══╝  ", "███████╗", "╚══════╝"],
};

export function titleWordmark(t: number, word = "ODYSSÉE"): string {
  const rows = 7;
  const glyphs = [...word].map((c) => FONT[c] ?? FONT.O);
  const noise = "#%@*+=:;/\\|";
  const out: string[] = [];
  for (let r = 0; r < rows; r++) {
    let line = "";
    glyphs.forEach((gl, gi) => {
      const resolveAt = 8 + gi * 5;
      for (let c = 0; c < gl[r].length; c++) {
        const ch = gl[r][c];
        if (ch === " ") {
          line += " ";
        } else if (t >= resolveAt + hash(c, r, gi) * 10) {
          line += ch;
        } else {
          line += noise[Math.floor(hash(c + t, r, gi) * noise.length)];
        }
      }
      line += " ";
    });
    out.push(line.trimEnd());
  }
  return out.join("\n");
}

/* ------------------------------------------------------------------ */
/* 1913: the factory school                                            */
/* ------------------------------------------------------------------ */

const KIDS = ["ö", "@", "ò", "&", "ô", "%", "ó", "$", "õ", "ø"];

export function factory(t: number): string {
  const cols = 76;
  const g = grid(cols, 13);
  const gears = "|/─\\";
  const gear = gears[Math.floor(t / 3) % 4];
  put(g, 22, 0, "  ▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄");
  put(g, 22, 1, "  █                            █");
  put(g, 22, 2, "  █   THE COUNTRY SCHOOL OF    █");
  put(g, 22, 3, "  █     TO-MORROW · 1913       █");
  put(g, 22, 4, "  █                            █");
  put(g, 22, 5, `  █   (${gear})  (${gear})  (${gear})  (${gear})   █`);
  put(g, 22, 6, "  █                            █");
  put(g, 22, 7, "  █▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀█");
  // conveyor belt
  const belt = "═".repeat(cols);
  put(g, 0, 9, belt);
  const off = Math.floor(t / 2) % 5;
  for (let x = -5; x < cols; x += 5) {
    const px = x + off;
    const idx = Math.floor((px - off + 1000) / 5) + Math.floor(t / 10);
    if (px >= 0 && px < 22) {
      put(g, px, 8, KIDS[Math.abs(idx) % KIDS.length]);
    } else if (px > 55 && px < cols) {
      put(g, px, 8, "█");
    }
  }
  put(g, 0, 11, "  des enfants, tous différents");
  put(g, 48, 11, "des travailleurs, identiques");
  return join(g.slice(0, 12));
}

/* ------------------------------------------------------------------ */
/* 2026: the AI executes everything                                   */
/* ------------------------------------------------------------------ */

const TASKS = [
  ["rédiger la dissertation de philo", "0.9 s"],
  ["résoudre le contrôle de maths", "0.4 s"],
  ["coder le site du club de foot", "2.1 s"],
  ["concevoir un pont de 40 m", "3.0 s"],
  ["traduire le cours en 40 langues", "1.2 s"],
  ["réviser le brevet à ta place", "0.6 s"],
];

export function aiTerminal(t: number): { text: string; done: number } {
  const lines: string[] = [];
  const per = 22;
  let done = 0;
  for (let i = 0; i < TASKS.length; i++) {
    const start = i * per;
    if (t < start) break;
    const local = t - start;
    const [task, time] = TASKS[i];
    const typed = task.slice(0, Math.min(task.length, Math.floor(local * 2.2)));
    let line = `  ia@odyssée:~$ ${typed}`;
    const typedDone = typed.length === task.length;
    if (!typedDone) {
      line += Math.floor(t / 4) % 2 ? "█" : " ";
    } else {
      const p = Math.min(1, (local - task.length / 2.2) / 8);
      const bars = Math.round(p * 12);
      line = line.padEnd(54, " ") + "[" + "█".repeat(bars) + "░".repeat(12 - bars) + "]";
      if (p >= 1) {
        line += `  ok ${time}`;
        done++;
      }
    }
    lines.push(line);
  }
  while (lines.length < TASKS.length) lines.push("");
  return { text: lines.join("\n"), done };
}

/* ------------------------------------------------------------------ */
/* Demo preview: Lille → Planet → Space                                */
/* ------------------------------------------------------------------ */

export function lilleMap(t: number): string {
  const cols = 72;
  const rows = 22;
  const g = grid(cols, rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const street = x % 9 === 0 || y % 5 === 0;
      if (street) {
        g[y][x] = x % 9 === 0 && y % 5 === 0 ? "┼" : x % 9 === 0 ? "│" : "─";
      } else {
        const h = hash(x >> 1, y, 7);
        g[y][x] = h < 0.35 ? "▓" : h < 0.7 ? "▒" : h < 0.85 ? "░" : " ";
      }
    }
  }
  // the Deûle, winding through the city
  for (let y = 0; y < rows; y++) {
    const cx = Math.round(24 + 7 * Math.sin(y / 3.2) + y * 0.6);
    for (let k = -2; k <= 2; k++) {
      const flow = (t / 2 + y + k) % 4 < 2 ? "≈" : "~";
      if (cx + k >= 0 && cx + k < cols) g[y][cx + k] = flow;
    }
  }
  const pins: [number, number, string, number][] = [
    [28, 7, "Deûle baignable", 0],
    [46, 4, "Friche de Fives", 9],
    [44, 15, "12 cours d'école", 17],
    [10, 18, "Vieux-Lille", 26],
  ];
  for (const [x, y, label, phase] of pins) {
    const pulse = Math.floor((t + phase) / 4) % 3;
    const ring = ["@", "o", "O"][pulse];
    put(g, x, y, ` ${ring} `);
    put(g, x + 3, y, ` ${label} `);
    if (pulse === 1) {
      put(g, x, y - 1, " · ");
      put(g, x, y + 1, " · ");
    }
  }
  return join(g);
}

export function globe(t: number, cols = 72, rows = 26): string {
  const g = grid(cols, rows);
  const cx = cols / 2;
  const cy = rows / 2;
  const R = rows / 2 - 1;
  const land = "%#*+=";
  const sea = "  .:";
  const spin = t * 0.035;
  const light = [-0.55, -0.35, 0.76];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const nx = (x - cx) / (R * 2.1);
      const ny = (y - cy) / R;
      const d = nx * nx + ny * ny;
      if (d > 1) {
        if (d < 1.12 && hash(x, y, 9) < 0.5) g[y][x] = "·";
        continue;
      }
      const nz = Math.sqrt(1 - d);
      const lat = Math.asin(ny);
      const lon = Math.atan2(nx, nz) + spin;
      const n =
        noise2(lon * 1.6 + 10, lat * 2.4 + 5) * 0.7 +
        noise2(lon * 4 + 3, lat * 5) * 0.3;
      const shade = Math.max(0, nx * light[0] + ny * light[1] + nz * light[2]);
      if (n > 0.52) {
        g[y][x] = land[Math.min(land.length - 1, Math.floor((1 - shade) * land.length))];
      } else {
        g[y][x] = sea[Math.min(sea.length - 1, Math.floor(shade * sea.length))];
      }
      // quest beacons at fixed lon/lat
      const beacons = [
        [0.05, -0.85],
        [1.7, -0.3],
        [3.4, 0.25],
        [4.6, -0.1],
        [5.6, 0.5],
      ];
      for (const [blon, blat] of beacons) {
        const dl = Math.abs(((lon - blon) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
        if (dl < 0.07 && Math.abs(lat - blat) < 0.09 && nz > 0.25) {
          g[y][x] = Math.floor(t / 5) % 2 ? "@" : "O";
        }
      }
    }
  }
  return join(g);
}

export function space(t: number, cols = 72, rows = 26): string {
  const g = grid(cols, rows);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++)
      if (hash(x, y, 13) < 0.02) g[y][x] = Math.sin(t * 0.1 + x) > 0 ? "·" : " ";
  const cx = 22;
  const cy = rows / 2;
  // Earth
  put(g, cx - 2, cy - 1, " ▄▄ ");
  put(g, cx - 2, cy, "████");
  put(g, cx - 2, cy + 1, " ▀▀ ");
  put(g, cx - 3, cy + 3, "Terre");
  // Moon orbit
  const ma = t * 0.06;
  for (let a = 0; a < Math.PI * 2; a += 0.25) {
    const ox = Math.round(cx + Math.cos(a) * 11);
    const oy = Math.round(cy + Math.sin(a) * 5);
    if (g[oy]?.[ox] === " ") g[oy][ox] = "·";
  }
  put(g, Math.round(cx + Math.cos(ma) * 11), Math.round(cy + Math.sin(ma) * 5), "o");
  // Mars, far away, pulsing: the last frontier
  const mx = 58;
  const my = 8 + Math.round(Math.sin(t * 0.02) * 2);
  const glow = Math.floor(t / 6) % 2;
  put(g, mx - 2, my - 1, glow ? " ░░ " : "    ");
  put(g, mx - 2, my, "░██░");
  put(g, mx - 2, my + 1, glow ? " ░░ " : "    ");
  put(g, mx - 6, my + 3, "Mars · bonus");
  // trajectory
  const p = (t % 90) / 90;
  for (let i = 0; i < 30; i++) {
    const q = i / 30;
    const x = Math.round(cx + 4 + (mx - cx - 8) * q);
    const y = Math.round(cy - Math.sin(q * Math.PI) * 6 + (my - cy) * q);
    if (q < p) put(g, x, y, "-");
  }
  const sx = Math.round(cx + 4 + (mx - cx - 8) * p);
  const sy = Math.round(cy - Math.sin(p * Math.PI) * 6 + (my - cy) * p);
  put(g, sx, sy, ">");
  return join(g);
}

/* ------------------------------------------------------------------ */
/* Animated frame around the QR code                                  */
/* ------------------------------------------------------------------ */

export function marquee(t: number, text: string, width: number): string {
  const s = (text + "   ·   ").repeat(Math.ceil((width * 2) / text.length) + 2);
  const o = Math.floor(t / 2) % (text.length + 7);
  return s.slice(o, o + width);
}
