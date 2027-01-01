import { ARENA_HEIGHT, ARENA_WIDTH, CELL, TANK_RADIUS } from "../shared/constants";
import type { AABB } from "../shared/types";
import type { PublicTank, SnapshotMessage } from "../shared/protocol";

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

export function resizeCanvas(canvas: HTMLCanvasElement): { w: number; h: number; dpr: number } {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
  return { w, h, dpr };
}

function drawTank(ctx: CanvasRenderingContext2D, tank: PublicTank, local: boolean): void {
  if (!tank.alive) return;
  ctx.save();
  ctx.translate(tank.x, tank.y);
  ctx.rotate(tank.hull);
  ctx.fillStyle = "#1a1d16";
  ctx.fillRect(-18, -14, 36, 8);
  ctx.fillRect(-18, 6, 36, 8);
  ctx.fillStyle = tank.color;
  roundRect(ctx, -15, -12, 30, 24, 5);
  ctx.fill();
  ctx.fillStyle = "#0004";
  ctx.fillRect(-10, -6, 20, 12);
  ctx.restore();

  ctx.save();
  ctx.translate(tank.x, tank.y);
  ctx.rotate(tank.aim);
  ctx.fillStyle = shade(tank.color, -20);
  ctx.fillRect(0, -3, 24, 6);
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fillStyle = shade(tank.color, 18);
  ctx.fill();
  ctx.restore();

  if (tank.shield) {
    ctx.beginPath();
    ctx.arc(tank.x, tank.y, TANK_RADIUS + 8, 0, Math.PI * 2);
    ctx.strokeStyle = "#9be7ff";
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (local) {
    ctx.beginPath();
    ctx.arc(tank.x, tank.y, TANK_RADIUS + 12, 0, Math.PI * 2);
    ctx.strokeStyle = "#ffffff55";
    ctx.stroke();
  }

  ctx.fillStyle = "#f3ead2";
  ctx.font = "12px Trebuchet MS, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(tank.name, tank.x, tank.y - 26);
  ctx.fillStyle = "#0008";
  ctx.fillRect(tank.x - 16, tank.y + 20, 32, 4);
  ctx.fillStyle = tank.hp > 40 ? "#7dce6a" : "#e85d4c";
  ctx.fillRect(tank.x - 16, tank.y + 20, 32 * (tank.hp / 100), 4);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shade(hex: string, amt: number): string {
  const n = hex.replace("#", "");
  const num = parseInt(n, 16);
  const r = Math.max(0, Math.min(255, (num >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (num & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

export function drawWorld(
  ctx: CanvasRenderingContext2D,
  view: { w: number; h: number; dpr: number },
  cam: { x: number; y: number; scale: number },
  walls: AABB[],
  snap: SnapshotMessage,
  tanks: PublicTank[],
  you: string,
  particles: Particle[],
): void {
  const { w, h, dpr } = view;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#1a2114";
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(cam.scale, cam.scale);
  ctx.translate(-cam.x, -cam.y);

  ctx.fillStyle = "#24301c";
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
  ctx.strokeStyle = "#2c3822";
  ctx.lineWidth = 1;
  for (let x = 0; x <= ARENA_WIDTH; x += CELL) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, ARENA_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= ARENA_HEIGHT; y += CELL) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(ARENA_WIDTH, y);
    ctx.stroke();
  }

  for (const wall of walls) {
    ctx.fillStyle = "#5c5648";
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
    ctx.fillStyle = "#6e6756";
    ctx.fillRect(wall.x + 3, wall.y + 3, wall.w - 6, wall.h - 6);
    ctx.strokeStyle = "#3d392f";
    ctx.strokeRect(wall.x + 0.5, wall.y + 0.5, wall.w - 1, wall.h - 1);
  }

  for (const crate of snap.crates) {
    ctx.fillStyle = crate.hp > 1 ? "#a56b32" : "#7a4a22";
    ctx.fillRect(crate.x, crate.y, 36, 36);
    ctx.strokeStyle = "#5a3416";
    ctx.strokeRect(crate.x + 2, crate.y + 2, 32, 32);
    ctx.beginPath();
    ctx.moveTo(crate.x + 6, crate.y + 6);
    ctx.lineTo(crate.x + 30, crate.y + 30);
    ctx.moveTo(crate.x + 30, crate.y + 6);
    ctx.lineTo(crate.x + 6, crate.y + 30);
    ctx.stroke();
  }

  for (const pickup of snap.pickups) {
    ctx.beginPath();
    ctx.arc(pickup.x, pickup.y, 12, 0, Math.PI * 2);
    ctx.fillStyle =
      pickup.kind === "shield" ? "#7ad7ff" : pickup.kind === "triple" ? "#f0a202" : pickup.kind === "speed" ? "#7dce6a" : "#e85d4c";
    ctx.fill();
    ctx.fillStyle = "#1a1408";
    ctx.font = "10px Trebuchet MS, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(pickup.kind[0]!.toUpperCase(), pickup.x, pickup.y + 3);
  }

  for (const mine of snap.mines) {
    ctx.beginPath();
    ctx.arc(mine.x, mine.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = mine.armed ? "#e85d4c" : "#8a6a3a";
    ctx.fill();
  }

  for (const bullet of snap.bullets) {
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#ffe08a";
    ctx.fill();
  }

  for (const tank of tanks) drawTank(ctx, tank, tank.id === you);

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

export function burst(particles: Particle[], x: number, y: number, color: string, n = 10): void {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 40 + Math.random() * 90;
    particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.45 + Math.random() * 0.3,
      color,
      size: 2 + Math.random() * 3,
    });
  }
}

export function stepParticles(particles: Particle[], dt: number): void {
  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    if (particles[i]!.life <= 0) particles.splice(i, 1);
  }
}
