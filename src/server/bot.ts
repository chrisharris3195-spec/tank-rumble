import { ARENA_HEIGHT, ARENA_WIDTH, TANK_RADIUS } from "../shared/constants";
import { circleHitsAabb, tankSolids } from "../shared/physics";
import type { InputState, Tank, World } from "../shared/types";

function losClear(world: World, x0: number, y0: number, x1: number, y1: number): boolean {
  const solids = tankSolids(world.map.walls, world.crates);
  const steps = 12;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = x0 + (x1 - x0) * t;
    const y = y0 + (y1 - y0) * t;
    if (solids.some((box) => circleHitsAabb(x, y, 4, box))) return false;
  }
  return true;
}

function blocked(world: World, x: number, y: number): boolean {
  if (x < TANK_RADIUS + 4 || y < TANK_RADIUS + 4 || x > ARENA_WIDTH - TANK_RADIUS - 4 || y > ARENA_HEIGHT - TANK_RADIUS - 4) {
    return true;
  }
  return tankSolids(world.map.walls, world.crates).some((box) => circleHitsAabb(x, y, TANK_RADIUS + 2, box));
}

export function thinkBot(bot: Tank, world: World, seq: number): InputState {
  const input: InputState = { seq, mx: 0, my: 0, aim: bot.aim, shoot: false, mine: false };
  if (!bot.alive || world.phase !== "playing") return input;

  let target: Tank | null = null;
  let best = Infinity;
  for (const other of world.tanks) {
    if (!other.alive || other.id === bot.id) continue;
    if (world.mode === "tdm" && other.team === bot.team) continue;
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    if (d < best) {
      best = d;
      target = other;
    }
  }

  let goalX = bot.x;
  let goalY = bot.y;
  const nearbyPickup = world.pickups
    .map((p) => ({ p, d: Math.hypot(p.x - bot.x, p.y - bot.y) }))
    .sort((a, b) => a.d - b.d)[0];

  if (nearbyPickup && nearbyPickup.d < 180 && (bot.hp < 70 || nearbyPickup.d < 90)) {
    goalX = nearbyPickup.p.x;
    goalY = nearbyPickup.p.y;
  } else if (target) {
    const dx = target.x - bot.x;
    const dy = target.y - bot.y;
    const dist = Math.hypot(dx, dy) || 1;
    const strafe = Math.sin(world.time * 1.7 + bot.x * 0.01) > 0 ? 1 : -1;
    if (dist > 220) {
      goalX = target.x;
      goalY = target.y;
    } else if (dist < 110) {
      goalX = bot.x - (dx / dist) * 80 + (-dy / dist) * 50 * strafe;
      goalY = bot.y - (dy / dist) * 80 + (dx / dist) * 50 * strafe;
    } else {
      goalX = bot.x + (-dy / dist) * 70 * strafe;
      goalY = bot.y + (dx / dist) * 70 * strafe;
    }
    input.aim = Math.atan2(dy, dx) + Math.sin(world.time * 3 + seq) * 0.04;
    if (losClear(world, bot.x, bot.y, target.x, target.y) && dist < 520) input.shoot = true;
    if (bot.mines > 0 && dist < 90) input.mine = true;
  }

  let mx = goalX - bot.x;
  let my = goalY - bot.y;
  const len = Math.hypot(mx, my);
  if (len > 8) {
    mx /= len;
    my /= len;
  } else {
    mx = 0;
    my = 0;
  }

  const probe = 28;
  if (blocked(world, bot.x + mx * probe, bot.y + my * probe)) {
    const leftX = -my;
    const leftY = mx;
    if (!blocked(world, bot.x + leftX * probe, bot.y + leftY * probe)) {
      mx = leftX;
      my = leftY;
    } else if (!blocked(world, bot.x - leftX * probe, bot.y - leftY * probe)) {
      mx = -leftX;
      my = -leftY;
    } else {
      mx = -mx;
      my = -my;
    }
  }

  input.mx = mx;
  input.my = my;
  if (!target) input.aim = Math.atan2(my || 0.001, mx || 0.001);
  return input;
}
