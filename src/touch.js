// Touch controls: a floating joystick on the left half of the screen, drag to look on the right half, pinch to
// zoom, and big thumb buttons (jump / handbrake, sprint, car). Keyboard and mouse keep working alongside.

export function createTouchControls({ canvas, onLook, onZoom, onCar, onCamera, onTime, onMap }) {
  const state = { moveX: 0, moveY: 0, sprint: false, jump: false, active: false };

  const root = document.createElement("div");
  root.id = "touch-ui";
  root.innerHTML = `
    <div class="joy-base" id="joy-base"><div class="joy-knob" id="joy-knob"></div></div>
    <div class="touch-buttons">
      <button class="tbtn tbtn-car" id="t-car" aria-label="Voiture">🚗</button>
      <button class="tbtn tbtn-sprint" id="t-sprint" aria-label="Sprint">⚡</button>
      <button class="tbtn tbtn-jump" id="t-jump" aria-label="Sauter / frein">⤒</button>
    </div>
    <div class="touch-top">
      <button class="tsmall" id="t-cam" aria-label="Caméra">🎥</button>
      <button class="tsmall" id="t-time" aria-label="Heure">🌗</button>
      <button class="tsmall" id="t-map" aria-label="Carte">🗺️</button>
      <button class="tsmall" id="t-full" aria-label="Plein écran">⛶</button>
    </div>
    <div class="touch-hint" id="touch-hint">Glisse à gauche pour marcher · à droite pour regarder</div>
  `;
  document.body.appendChild(root);
  document.body.classList.add("touch");

  const base = root.querySelector("#joy-base");
  const knob = root.querySelector("#joy-knob");
  const hint = root.querySelector("#touch-hint");
  const R = 58; // joystick travel in px

  let joyId = null;
  let joyX0 = 0, joyY0 = 0;
  const looks = new Map(); // pointerId → {x, y}
  let pinch0 = 0;

  function showJoy(x, y) {
    base.style.left = `${x - 70}px`;
    base.style.top = `${y - 70}px`;
    base.classList.add("on");
  }
  function setKnob(dx, dy) {
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "touch") return;
    state.active = true;
    hint.classList.add("gone");
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // synthetic or already-released pointer: capture is only a nicety
    }
    if (e.clientX < window.innerWidth * 0.45 && joyId === null) {
      joyId = e.pointerId;
      joyX0 = e.clientX;
      joyY0 = e.clientY;
      showJoy(joyX0, joyY0);
      setKnob(0, 0);
    } else {
      looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (looks.size === 2) {
        const [a, b] = [...looks.values()];
        pinch0 = Math.hypot(a.x - b.x, a.y - b.y);
      }
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "touch") return;
    if (e.pointerId === joyId) {
      let dx = e.clientX - joyX0;
      let dy = e.clientY - joyY0;
      const len = Math.hypot(dx, dy);
      if (len > R) {
        dx = (dx / len) * R;
        dy = (dy / len) * R;
      }
      setKnob(dx, dy);
      // small dead zone, then a soft curve for fine control near the centre
      const curve = (v) => {
        const a = Math.max(0, Math.abs(v) - 0.12) / 0.88;
        return Math.sign(v) * Math.pow(a, 1.3);
      };
      state.moveX = curve(dx / R);
      state.moveY = curve(-dy / R);
      return;
    }
    const p = looks.get(e.pointerId);
    if (!p) return;
    if (looks.size === 2) {
      p.x = e.clientX;
      p.y = e.clientY;
      const [a, b] = [...looks.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch0 > 0) onZoom?.((pinch0 - d) * 0.03);
      pinch0 = d;
      return;
    }
    onLook?.(e.clientX - p.x, e.clientY - p.y);
    p.x = e.clientX;
    p.y = e.clientY;
  });

  const end = (e) => {
    if (e.pointerType !== "touch") return;
    if (e.pointerId === joyId) {
      joyId = null;
      state.moveX = 0;
      state.moveY = 0;
      base.classList.remove("on");
    }
    looks.delete(e.pointerId);
    if (looks.size < 2) pinch0 = 0;
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);

  // Buttons: hold for jump/handbrake, toggle for sprint, tap for the rest.
  const hold = (id, on, off) => {
    const el = root.querySelector(id);
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); el.classList.add("down"); on(); });
    const up = () => { el.classList.remove("down"); off?.(); };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", up);
  };
  hold("#t-jump", () => (state.jump = true), () => (state.jump = false));
  hold("#t-sprint", () => {
    state.sprint = !state.sprint;
    root.querySelector("#t-sprint").classList.toggle("lit", state.sprint);
  });
  hold("#t-car", () => onCar?.());
  hold("#t-cam", () => onCamera?.());
  hold("#t-time", () => onTime?.());
  hold("#t-map", () => onMap?.());
  hold("#t-full", async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
        await screen.orientation?.lock?.("landscape").catch(() => {});
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      /* iOS Safari has no fullscreen for pages: the app still plays in the browser */
    }
  });

  // No page scrolling, zooming or long-press menus while playing.
  for (const ev of ["touchstart", "touchmove"]) {
    root.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    canvas.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  }
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  return state;
}
