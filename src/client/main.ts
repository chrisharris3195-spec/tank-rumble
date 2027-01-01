import { ARENA_HEIGHT, ARENA_WIDTH, COLORS, TICK_DT } from "../shared/constants";
import { applyTankMotion, createTank } from "../shared/sim";
import type { AABB, Tank, World } from "../shared/types";
import type { PublicTank, ServerMessage, SnapshotMessage } from "../shared/protocol";
import "./style.css";
import { unlockAudio, sfx } from "./audio";
import { bindInput, sampleControls, wantsScoreboard } from "./input";
import { burst, drawWorld, resizeCanvas, stepParticles, type Particle } from "./render";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const maybeCtx = canvas.getContext("2d");
if (!maybeCtx) throw new Error("Canvas unsupported");
const ctx = maybeCtx;

const lobby = document.getElementById("lobby")!;
const hud = document.getElementById("hud")!;
const statusEl = document.getElementById("lobby-status")!;
const nameInput = document.getElementById("name") as HTMLInputElement;
const codeInput = document.getElementById("code") as HTMLInputElement;
const colorsEl = document.getElementById("colors")!;

let color: string = COLORS[0];
let mode: "ffa" | "tdm" = "ffa";
let ws: WebSocket | null = null;
let playerId = "";
let token = sessionStorage.getItem("tr-token") || "";
let room = "";
let walls: AABB[] = [];
let latest: SnapshotMessage | null = null;
let prev: SnapshotMessage | null = null;
let local: Tank | null = null;
let seq = 1;
let pending: { seq: number; mx: number; my: number; aim: number; shoot: boolean; mine: boolean }[] = [];
let view = resizeCanvas(canvas);
const particles: Particle[] = [];
let lastHp = 100;
let lastBulletCount = 0;
let lastSnapAt = 0;
let prevSnapAt = 0;
let acc = 0;
let lastFrame = performance.now();

nameInput.value = localStorage.getItem("tr-name") || "";
const params = new URLSearchParams(location.search);
if (params.get("room")) codeInput.value = params.get("room")!.toUpperCase();

for (const c of COLORS) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "swatch" + (c === color ? " active" : "");
  b.style.background = c;
  b.addEventListener("click", () => {
    color = c;
    colorsEl.querySelectorAll(".swatch").forEach((el) => el.classList.remove("active"));
    b.classList.add("active");
  });
  colorsEl.appendChild(b);
}

document.querySelectorAll<HTMLButtonElement>(".mode").forEach((btn) => {
  btn.addEventListener("click", () => {
    mode = btn.dataset.mode === "tdm" ? "tdm" : "ffa";
    document.querySelectorAll(".mode").forEach((el) => el.classList.remove("active"));
    btn.classList.add("active");
  });
});

bindInput(canvas);
window.addEventListener("resize", () => {
  view = resizeCanvas(canvas);
});

function setStatus(text: string): void {
  statusEl.textContent = text;
}

function wsUrl(): string {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${location.host}/ws`;
}

function connect(hello: Record<string, unknown>): void {
  unlockAudio();
  setStatus("Connecting…");
  ws?.close();
  ws = new WebSocket(wsUrl());
  ws.addEventListener("open", () => {
    ws?.send(JSON.stringify({ type: "hello", ...hello, token: token || undefined }));
  });
  ws.addEventListener("message", (ev) => {
    let msg: ServerMessage;
    try {
      msg = JSON.parse(String(ev.data)) as ServerMessage;
    } catch {
      return;
    }
    onServer(msg);
  });
  ws.addEventListener("close", () => {
    if (playerId && room) {
      setStatus("Reconnecting…");
      lobby.classList.remove("hidden");
      setTimeout(() => connect({ name: nameInput.value, color, room }), 700);
    }
  });
}

function onServer(msg: ServerMessage): void {
  if (msg.type === "error") {
    setStatus(msg.message);
    return;
  }
  if (msg.type === "welcome") {
    playerId = msg.playerId;
    token = msg.token;
    room = msg.room;
    walls = msg.walls;
    sessionStorage.setItem("tr-token", token);
    localStorage.setItem("tr-name", nameInput.value);
    const url = new URL(location.href);
    url.searchParams.set("room", room);
    history.replaceState(null, "", url);
    lobby.classList.add("hidden");
    hud.classList.remove("hidden");
    setStatus("");
    return;
  }
  if (msg.type === "map") {
    walls = msg.walls;
    room = msg.room;
    return;
  }
  if (msg.type === "snapshot") {
    prev = latest;
    prevSnapAt = lastSnapAt;
    latest = msg;
    lastSnapAt = performance.now();
    reconcile(msg);
    updateHud(msg);
  }
}

function worldProxy(snap: SnapshotMessage): World {
  return {
    tick: snap.tick,
    time: snap.time,
    mode: snap.mode,
    phase: snap.phase,
    timeLeft: snap.timeLeft,
    map: { seed: 0, walls, crates: snap.crates.map((c) => ({ ...c })), spawns: [] },
    tanks: [],
    bullets: [],
    crates: snap.crates.map((c) => ({ ...c })),
    pickups: [],
    mines: [],
    feed: [],
    nextId: 1,
    teamScore: snap.teamScore,
  };
}

function reconcile(snap: SnapshotMessage): void {
  const me = snap.tanks.find((t) => t.id === playerId);
  if (!me) return;
  if (!local) {
    local = createTank({ id: me.id, name: me.name, color: me.color, team: me.team, x: me.x, y: me.y });
  }
  local.x = me.x;
  local.y = me.y;
  local.hull = me.hull;
  local.aim = me.aim;
  local.hp = me.hp;
  local.alive = me.alive;
  local.speedIn = me.speed ? 1 : 0;
  local.shieldIn = me.shield ? 1 : 0;
  const world = worldProxy(snap);
  pending = pending.filter((p) => p.seq > snap.ack);
  for (const input of pending) {
    local.input = input;
    applyTankMotion(local, TICK_DT, world);
  }
  if (me.hp < lastHp) {
    sfx.hit();
    burst(particles, me.x, me.y, me.color, 8);
  }
  if (!me.alive && lastHp > 0) sfx.explode();
  lastHp = me.alive ? me.hp : 0;
  if (snap.bullets.length > lastBulletCount) sfx.shoot();
  lastBulletCount = snap.bullets.length;
}

function updateHud(snap: SnapshotMessage): void {
  const timer = document.getElementById("timer")!;
  const roomLabel = document.getElementById("room-label")!;
  const scoreline = document.getElementById("scoreline")!;
  const feed = document.getElementById("feed")!;
  const vitals = document.getElementById("vitals")!;
  const banner = document.getElementById("banner")!;
  const board = document.getElementById("board")!;
  const me = snap.tanks.find((t) => t.id === playerId);
  const m = Math.floor(snap.timeLeft / 60);
  const s = Math.floor(snap.timeLeft % 60)
    .toString()
    .padStart(2, "0");
  timer.textContent = snap.phase === "ended" ? "ROUND OVER" : `${m}:${s}`;
  roomLabel.textContent = `${snap.room} · ${snap.mode === "tdm" ? "Team DM" : "FFA"}`;
  scoreline.textContent =
    snap.mode === "tdm" ? `Blue ${snap.teamScore[0]}  Red ${snap.teamScore[1]}` : `Score ${me?.score ?? 0}`;
  feed.innerHTML = snap.feed
    .map((f) => `<li><span style="color:${f.killerColor}">${escapeHtml(f.killer)}</span> ▸ <span style="color:${f.victimColor}">${escapeHtml(f.victim)}</span></li>`)
    .join("");
  vitals.textContent = me
    ? `HP ${Math.ceil(me.hp)}   ${me.shield ? "SHIELD " : ""}${me.triple ? "TRIPLE " : ""}${me.speed ? "SPEED " : ""}MINES ${me.mines}`
    : "";
  if (snap.phase === "ended") {
    banner.classList.remove("hidden");
    banner.textContent = `${snap.winner ?? "Draw"} wins`;
  } else {
    banner.classList.add("hidden");
  }
  if (wantsScoreboard()) {
    board.classList.remove("hidden");
    const rows = [...snap.tanks].sort((a, b) => b.score - a.score);
    board.innerHTML = `<table>${rows
      .map(
        (t) =>
          `<tr><td style="color:${t.color}">${escapeHtml(t.name)}${t.isBot ? " · bot" : ""}</td><td>${t.kills}</td><td>${t.deaths}</td><td>${t.score}</td></tr>`,
      )
      .join("")}</table>`;
  } else {
    board.classList.add("hidden");
  }
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

function lerpTanks(a: SnapshotMessage, b: SnapshotMessage, t: number): PublicTank[] {
  return b.tanks.map((tank) => {
    if (tank.id === playerId && local?.alive) {
      return { ...tank, x: local.x, y: local.y, hull: local.hull, aim: local.aim };
    }
    const old = a.tanks.find((o) => o.id === tank.id);
    if (!old) return tank;
    return {
      ...tank,
      x: old.x + (tank.x - old.x) * t,
      y: old.y + (tank.y - old.y) * t,
    };
  });
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  stepParticles(particles, dt);
  if (!latest || !ctx) {
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.fillStyle = "#1a2114";
    ctx.fillRect(0, 0, view.w, view.h);
    return;
  }

  const camTarget = local ?? latest.tanks.find((t) => t.id === playerId);
  const scale = Math.min(view.w / 900, view.h / 620, 1.15);
  const cam = {
    x: camTarget?.x ?? ARENA_WIDTH / 2,
    y: camTarget?.y ?? ARENA_HEIGHT / 2,
    scale,
  };

  acc += dt;
  while (acc >= TICK_DT) {
    acc -= TICK_DT;
    if (local?.alive && ws?.readyState === WebSocket.OPEN) {
      const controls = sampleControls(local.x, local.y, cam.x, cam.y, scale, view.w, view.h);
      const input = { seq: seq++, ...controls };
      pending.push(input);
      local.input = input;
      applyTankMotion(local, TICK_DT, worldProxy(latest));
      ws.send(JSON.stringify({ type: "input", ...input }));
    }
  }

  const span = Math.max(16, lastSnapAt - prevSnapAt);
  const t = prev ? Math.min(1, (now - lastSnapAt + 50) / span) : 1;
  const tanks = prev ? lerpTanks(prev, latest, t) : latest.tanks;
  drawWorld(ctx, view, cam, walls, latest, tanks, playerId, particles);
}

document.getElementById("quick")!.addEventListener("click", () => {
  connect({ name: nameInput.value, color, mode, quick: true });
});
document.getElementById("create")!.addEventListener("click", () => {
  connect({ name: nameInput.value, color, mode, create: true });
});
document.getElementById("join")!.addEventListener("click", () => {
  connect({ name: nameInput.value, color, room: codeInput.value });
});
document.getElementById("share")!.addEventListener("click", async () => {
  const url = `${location.origin}${location.pathname}?room=${room}`;
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    prompt("Invite link", url);
  }
});

if (params.get("room") && nameInput.value) {
  connect({ name: nameInput.value, color, room: params.get("room") });
}

requestAnimationFrame(frame);
