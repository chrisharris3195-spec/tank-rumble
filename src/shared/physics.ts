import { BULLET_RADIUS, MAX_BOUNCES, TANK_RADIUS } from "./constants";
import { clamp } from "./math";
import type { AABB, Bullet, Crate } from "./types";

export function circleHitsAabb(cx: number, cy: number, r: number, box: AABB): boolean {
  const nx = clamp(cx, box.x, box.x + box.w);
  const ny = clamp(cy, box.y, box.y + box.h);
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

export function circlesHit(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  const rr = ar + br;
  return dx * dx + dy * dy < rr * rr;
}

export function resolveCircleAabb(
  cx: number,
  cy: number,
  r: number,
  box: AABB,
): { x: number; y: number } | null {
  const nearestX = clamp(cx, box.x, box.x + box.w);
  const nearestY = clamp(cy, box.y, box.y + box.h);
  let dx = cx - nearestX;
  let dy = cy - nearestY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= r * r) return null;

  if (distSq === 0) {
    const left = cx - box.x;
    const right = box.x + box.w - cx;
    const top = cy - box.y;
    const bottom = box.y + box.h - cy;
    const m = Math.min(left, right, top, bottom);
    if (m === left) return { x: box.x - r, y: cy };
    if (m === right) return { x: box.x + box.w + r, y: cy };
    if (m === top) return { x: cx, y: box.y - r };
    return { x: cx, y: box.y + box.h + r };
  }

  const dist = Math.sqrt(distSq);
  const push = (r - dist) / dist;
  return { x: cx + dx * push, y: cy + dy * push };
}

export function separateCircles(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): { ax: number; ay: number; bx: number; by: number } | null {
  let dx = bx - ax;
  let dy = by - ay;
  let dist = Math.hypot(dx, dy);
  const min = ar + br;
  if (dist >= min) return null;
  if (dist < 0.0001) {
    dx = 1;
    dy = 0;
    dist = 1;
  }
  const overlap = (min - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  return {
    ax: ax - nx * overlap,
    ay: ay - ny * overlap,
    bx: bx + nx * overlap,
    by: by + ny * overlap,
  };
}

export function moveCircle(
  x: number,
  y: number,
  r: number,
  dx: number,
  dy: number,
  solids: AABB[],
): { x: number; y: number } {
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / Math.max(4, r * 0.45)));
  const sx = dx / steps;
  const sy = dy / steps;
  let nx = x;
  let ny = y;
  for (let i = 0; i < steps; i++) {
    nx += sx;
    for (const box of solids) {
      const resolved = resolveCircleAabb(nx, ny, r, box);
      if (resolved) {
        nx = resolved.x;
        ny = resolved.y;
      }
    }
    ny += sy;
    for (const box of solids) {
      const resolved = resolveCircleAabb(nx, ny, r, box);
      if (resolved) {
        nx = resolved.x;
        ny = resolved.y;
      }
    }
  }
  return { x: nx, y: ny };
}

function wallNormal(px: number, py: number, box: AABB, vx: number, vy: number): { nx: number; ny: number } {
  const left = box.x;
  const right = box.x + box.w;
  const top = box.y;
  const bottom = box.y + box.h;
  let nx = 0;
  let ny = 0;
  if (px <= left) nx = -1;
  else if (px >= right) nx = 1;
  if (py <= top) ny = -1;
  else if (py >= bottom) ny = 1;
  if (nx === 0 && ny === 0) {
    if (Math.abs(vx) >= Math.abs(vy)) nx = vx >= 0 ? -1 : 1;
    else ny = vy >= 0 ? -1 : 1;
  }
  return { nx, ny };
}

export function crateBox(crate: Crate): AABB {
  return { x: crate.x, y: crate.y, w: 36, h: 36 };
}

export interface BulletStepResult {
  alive: boolean;
  bounced: boolean;
  hitCrateId: number | null;
}

export function stepBullet(
  bullet: Bullet,
  dt: number,
  walls: AABB[],
  crates: Crate[],
): BulletStepResult {
  const speed = Math.hypot(bullet.vx, bullet.vy);
  const steps = Math.max(1, Math.ceil((speed * dt) / 4));
  const sdt = dt / steps;
  let bounced = false;

  for (let i = 0; i < steps; i++) {
    const prevX = bullet.x;
    const prevY = bullet.y;
    bullet.x += bullet.vx * sdt;
    bullet.y += bullet.vy * sdt;
    bullet.life -= sdt;
    if (bullet.life <= 0) return { alive: false, bounced, hitCrateId: null };

    for (const crate of crates) {
      if (crate.hp <= 0) continue;
      if (circleHitsAabb(bullet.x, bullet.y, BULLET_RADIUS, crateBox(crate))) {
        return { alive: false, bounced, hitCrateId: crate.id };
      }
    }

    for (const wall of walls) {
      if (!circleHitsAabb(bullet.x, bullet.y, BULLET_RADIUS, wall)) continue;
      const n = wallNormal(prevX, prevY, wall, bullet.vx, bullet.vy);
      if (n.nx !== 0) bullet.vx = Math.abs(bullet.vx) * n.nx;
      if (n.ny !== 0) bullet.vy = Math.abs(bullet.vy) * n.ny;
      bullet.x = prevX + n.nx * 0.8;
      bullet.y = prevY + n.ny * 0.8;
      bullet.bounces += 1;
      bounced = true;
      if (bullet.bounces > MAX_BOUNCES) return { alive: false, bounced, hitCrateId: null };
      break;
    }
  }

  return { alive: true, bounced, hitCrateId: null };
}

export function tankSolids(walls: AABB[], crates: Crate[]): AABB[] {
  const solids = walls.slice();
  for (const crate of crates) {
    if (crate.hp > 0) solids.push(crateBox(crate));
  }
  return solids;
}

export { TANK_RADIUS };
