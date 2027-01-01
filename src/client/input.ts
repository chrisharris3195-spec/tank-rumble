export interface ControlState {
  mx: number;
  my: number;
  aim: number;
  shoot: boolean;
  mine: boolean;
}

const keys = new Set<string>();
let mouseX = 0;
let mouseY = 0;
let mouseShoot = false;
let mineQueued = false;
let usingTouch = false;

const moveStick = { active: false, id: -1, x: 0, y: 0, cx: 0, cy: 0 };
const aimStick = { active: false, id: -1, x: 0, y: 0, cx: 0, cy: 0 };

export function bindInput(canvas: HTMLCanvasElement): void {
  window.addEventListener("keydown", (e) => {
    keys.add(e.key.toLowerCase());
    if (e.key.toLowerCase() === "e") mineQueued = true;
  });
  window.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
  canvas.addEventListener("mousemove", (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;
  });
  canvas.addEventListener("mousedown", (e) => {
    if (e.button === 0) mouseShoot = true;
    if (e.button === 2) mineQueued = true;
  });
  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) mouseShoot = false;
  });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  const moveEl = document.getElementById("stick-move");
  const aimEl = document.getElementById("stick-aim");
  const touchRoot = document.getElementById("touch");
  if (!moveEl || !aimEl || !touchRoot) return;

  const startStick = (stick: typeof moveStick, el: HTMLElement, touch: Touch) => {
    const rect = el.getBoundingClientRect();
    stick.active = true;
    stick.id = touch.identifier;
    stick.cx = rect.left + rect.width / 2;
    stick.cy = rect.top + rect.height / 2;
    stick.x = touch.clientX;
    stick.y = touch.clientY;
    usingTouch = true;
    touchRoot.classList.remove("hidden");
  };

  window.addEventListener(
    "touchstart",
    (e) => {
      usingTouch = true;
      touchRoot.classList.remove("hidden");
      for (const touch of Array.from(e.changedTouches)) {
        if (touch.clientX < window.innerWidth / 2) startStick(moveStick, moveEl, touch);
        else startStick(aimStick, aimEl, touch);
      }
    },
    { passive: true },
  );
  window.addEventListener(
    "touchmove",
    (e) => {
      for (const touch of Array.from(e.changedTouches)) {
        if (touch.identifier === moveStick.id) {
          moveStick.x = touch.clientX;
          moveStick.y = touch.clientY;
        }
        if (touch.identifier === aimStick.id) {
          aimStick.x = touch.clientX;
          aimStick.y = touch.clientY;
        }
      }
    },
    { passive: true },
  );
  window.addEventListener("touchend", (e) => {
    for (const touch of Array.from(e.changedTouches)) {
      if (touch.identifier === moveStick.id) moveStick.active = false;
      if (touch.identifier === aimStick.id) {
        if (Math.hypot(aimStick.x - aimStick.cx, aimStick.y - aimStick.cy) > 28) mineQueued = true;
        aimStick.active = false;
      }
    }
  });
}

function stickVec(stick: typeof moveStick): { x: number; y: number } {
  if (!stick.active) return { x: 0, y: 0 };
  let x = (stick.x - stick.cx) / 48;
  let y = (stick.y - stick.cy) / 48;
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }
  const knob = document.querySelector(stick === moveStick ? "#stick-move span" : "#stick-aim span") as HTMLElement | null;
  if (knob) {
    knob.style.transform = `translate(${x * 28}px, ${y * 28}px)`;
  }
  return { x, y };
}

export function sampleControls(
  tankX: number,
  tankY: number,
  camX: number,
  camY: number,
  scale: number,
  viewW: number,
  viewH: number,
): ControlState {
  let mx = 0;
  let my = 0;
  if (keys.has("a") || keys.has("arrowleft")) mx -= 1;
  if (keys.has("d") || keys.has("arrowright")) mx += 1;
  if (keys.has("w") || keys.has("arrowup")) my -= 1;
  if (keys.has("s") || keys.has("arrowdown")) my += 1;

  const pad = navigator.getGamepads?.()[0];
  if (pad) {
    const lx = Math.abs(pad.axes[0] ?? 0) > 0.18 ? pad.axes[0]! : 0;
    const ly = Math.abs(pad.axes[1] ?? 0) > 0.18 ? pad.axes[1]! : 0;
    if (lx || ly) {
      mx = lx;
      my = ly;
    }
  }

  if (usingTouch) {
    const mv = stickVec(moveStick);
    if (mv.x || mv.y) {
      mx = mv.x;
      my = mv.y;
    }
  }

  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }

  const screenX = (tankX - camX) * scale + viewW / 2;
  const screenY = (tankY - camY) * scale + viewH / 2;
  let aim = Math.atan2(mouseY - screenY, mouseX - screenX);
  let shoot = mouseShoot || keys.has(" ");

  if (pad) {
    const rx = pad.axes[2] ?? 0;
    const ry = pad.axes[3] ?? 0;
    if (Math.hypot(rx, ry) > 0.22) aim = Math.atan2(ry, rx);
    if ((pad.buttons[7]?.value ?? 0) > 0.3 || pad.buttons[0]?.pressed) shoot = true;
    if (pad.buttons[1]?.pressed || pad.buttons[5]?.pressed) mineQueued = true;
  }

  if (usingTouch && aimStick.active) {
    const av = stickVec(aimStick);
    if (Math.hypot(av.x, av.y) > 0.25) {
      aim = Math.atan2(av.y, av.x);
      shoot = true;
    }
  }

  const mine = mineQueued;
  mineQueued = false;
  return { mx, my, aim, shoot, mine };
}

export function wantsScoreboard(): boolean {
  return keys.has("tab");
}
