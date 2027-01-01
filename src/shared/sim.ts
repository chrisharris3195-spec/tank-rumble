import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BULLET_DAMAGE,
  BULLET_LIFE,
  BULLET_RADIUS,
  BULLET_SPEED,
  CRATE_HP,
  HULL_TURN,
  INTERMISSION_SECONDS,
  MAX_HP,
  MINE_ARM,
  MINE_COOLDOWN,
  MINE_DAMAGE,
  MINE_GRANT,
  MINE_RADIUS,
  MINE_TRIGGER,
  PICKUP_LIFE,
  PICKUP_RADIUS,
  POWERUPS,
  RESPAWN_TIME,
  ROUND_SECONDS,
  SHOOT_COOLDOWN,
  SHIELD_TIME,
  SPAWN_PROTECT,
  SPEED_TIME,
  TANK_RADIUS,
  TANK_SPEED,
  TANK_SPEED_BOOST,
  TICK_DT,
  TRIPLE_SPREAD,
  TRIPLE_TIME,
} from "./constants";
import { generateArena } from "./arena";
import { approachAngle, clamp } from "./math";
import {
  circlesHit,
  crateBox,
  moveCircle,
  separateCircles,
  stepBullet,
  tankSolids,
} from "./physics";
import { mulberry32, pick } from "./rng";
import type { GameMode, InputState, Tank, World } from "./types";

export function emptyInput(seq = 0): InputState {
  return { seq, mx: 0, my: 0, aim: 0, shoot: false, mine: false };
}

export function createTank(partial: {
  id: string;
  name: string;
  color: string;
  team: number;
  x: number;
  y: number;
  isBot?: boolean;
}): Tank {
  return {
    id: partial.id,
    name: partial.name,
    color: partial.color,
    team: partial.team,
    x: partial.x,
    y: partial.y,
    hull: 0,
    aim: 0,
    hp: MAX_HP,
    alive: true,
    respawnIn: 0,
    protectIn: SPAWN_PROTECT,
    shieldIn: 0,
    tripleIn: 0,
    speedIn: 0,
    mines: 0,
    shootCd: 0,
    mineCd: 0,
    score: 0,
    kills: 0,
    deaths: 0,
    isBot: Boolean(partial.isBot),
    connected: true,
    lastSeq: 0,
    input: emptyInput(),
  };
}

export function createWorld(mode: GameMode, seed: number): World {
  const map = generateArena(seed);
  return {
    tick: 0,
    time: 0,
    mode,
    phase: "playing",
    timeLeft: ROUND_SECONDS,
    map,
    tanks: [],
    bullets: [],
    crates: map.crates.map((c) => ({ ...c, hp: CRATE_HP })),
    pickups: [],
    mines: [],
    feed: [],
    nextId: 1,
    teamScore: [0, 0],
  };
}

export function resetRound(world: World, seed: number): void {
  const map = generateArena(seed);
  world.map = map;
  world.crates = map.crates.map((c) => ({ ...c, hp: CRATE_HP }));
  world.bullets = [];
  world.pickups = [];
  world.mines = [];
  world.feed = [];
  world.phase = "playing";
  world.timeLeft = ROUND_SECONDS;
  world.teamScore = [0, 0];
  world.tanks.forEach((tank, i) => {
    const spawn = map.spawns[i % map.spawns.length]!;
    tank.x = spawn.x;
    tank.y = spawn.y;
    tank.hp = MAX_HP;
    tank.alive = true;
    tank.respawnIn = 0;
    tank.protectIn = SPAWN_PROTECT;
    tank.shieldIn = 0;
    tank.tripleIn = 0;
    tank.speedIn = 0;
    tank.mines = 0;
    tank.shootCd = 0;
    tank.score = 0;
    tank.kills = 0;
    tank.deaths = 0;
    tank.input = emptyInput(tank.lastSeq);
  });
}

function nextId(world: World): number {
  return world.nextId++;
}

function solids(world: World) {
  return tankSolids(world.map.walls, world.crates);
}

export function applyTankMotion(tank: Tank, dt: number, world: World): void {
  if (!tank.alive) return;
  let mx = tank.input.mx;
  let my = tank.input.my;
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  const speed = tank.speedIn > 0 ? TANK_SPEED_BOOST : TANK_SPEED;
  const moved = moveCircle(tank.x, tank.y, TANK_RADIUS, mx * speed * dt, my * speed * dt, solids(world));
  tank.x = clamp(moved.x, TANK_RADIUS, ARENA_WIDTH - TANK_RADIUS);
  tank.y = clamp(moved.y, TANK_RADIUS, ARENA_HEIGHT - TANK_RADIUS);
  if (len > 0.05) tank.hull = approachAngle(tank.hull, Math.atan2(my, mx), HULL_TURN * dt);
  tank.aim = tank.input.aim;
}

export function resolveTankCollisions(world: World): void {
  const tanks = world.tanks.filter((t) => t.alive);
  for (let i = 0; i < tanks.length; i++) {
    for (let j = i + 1; j < tanks.length; j++) {
      const a = tanks[i]!;
      const b = tanks[j]!;
      const sep = separateCircles(a.x, a.y, TANK_RADIUS, b.x, b.y, TANK_RADIUS);
      if (!sep) continue;
      a.x = sep.ax;
      a.y = sep.ay;
      b.x = sep.bx;
      b.y = sep.by;
    }
  }
  const boxes = solids(world);
  for (const tank of tanks) {
    const moved = moveCircle(tank.x, tank.y, TANK_RADIUS, 0, 0, boxes);
    tank.x = moved.x;
    tank.y = moved.y;
  }
}

function spawnBullet(world: World, tank: Tank, angle: number): void {
  const muzzle = TANK_RADIUS + 10;
  world.bullets.push({
    id: nextId(world),
    ownerId: tank.id,
    team: tank.team,
    x: tank.x + Math.cos(angle) * muzzle,
    y: tank.y + Math.sin(angle) * muzzle,
    vx: Math.cos(angle) * BULLET_SPEED,
    vy: Math.sin(angle) * BULLET_SPEED,
    life: BULLET_LIFE,
    bounces: 0,
  });
}

function tryShoot(world: World, tank: Tank): void {
  if (!tank.alive || !tank.input.shoot || tank.shootCd > 0) return;
  tank.shootCd = SHOOT_COOLDOWN;
  if (tank.tripleIn > 0) {
    spawnBullet(world, tank, tank.aim - TRIPLE_SPREAD);
    spawnBullet(world, tank, tank.aim);
    spawnBullet(world, tank, tank.aim + TRIPLE_SPREAD);
  } else {
    spawnBullet(world, tank, tank.aim);
  }
}

function tryMine(world: World, tank: Tank): void {
  if (!tank.alive || !tank.input.mine || tank.mines <= 0 || tank.mineCd > 0) return;
  tank.mines -= 1;
  tank.mineCd = MINE_COOLDOWN;
  world.mines.push({
    id: nextId(world),
    ownerId: tank.id,
    team: tank.team,
    x: tank.x,
    y: tank.y,
    armIn: MINE_ARM,
  });
}

function sameTeam(world: World, a: Tank, b: Tank): boolean {
  return world.mode === "tdm" && a.team === b.team && a.id !== b.id;
}

export function applyDamage(world: World, target: Tank, amount: number, attackerId: string | null): boolean {
  if (!target.alive || target.protectIn > 0) return false;
  const attacker = attackerId ? world.tanks.find((t) => t.id === attackerId) : undefined;
  if (attacker && world.mode === "tdm" && attacker.team === target.team && attacker.id !== target.id) {
    return false;
  }
  if (target.shieldIn > 0) {
    target.shieldIn = 0;
    return false;
  }
  target.hp -= amount;
  if (target.hp > 0) return false;
  target.hp = 0;
  target.alive = false;
  target.deaths += 1;
  target.respawnIn = RESPAWN_TIME;
  const killer = attacker;
  if (killer && killer.id !== target.id) {
    killer.kills += 1;
    killer.score += 1;
    if (world.mode === "tdm" && (killer.team === 0 || killer.team === 1)) {
      world.teamScore[killer.team] += 1;
    }
  }
  world.feed.unshift({
    id: nextId(world),
    killer: killer && killer.id !== target.id ? killer.name : target.name,
    victim: target.name,
    killerColor: killer && killer.id !== target.id ? killer.color : target.color,
    victimColor: target.color,
  });
  world.feed = world.feed.slice(0, 6);
  return true;
}

function dropPickup(world: World, x: number, y: number): void {
  const rng = mulberry32((world.map.seed + world.tick * 17 + world.nextId * 13) >>> 0);
  if (rng() > 0.72) return;
  world.pickups.push({
    id: nextId(world),
    kind: pick(rng, POWERUPS),
    x,
    y,
    life: PICKUP_LIFE,
  });
}

function grantPickup(tank: Tank, kind: (typeof POWERUPS)[number]): void {
  if (kind === "shield") tank.shieldIn = SHIELD_TIME;
  if (kind === "triple") tank.tripleIn = TRIPLE_TIME;
  if (kind === "speed") tank.speedIn = SPEED_TIME;
  if (kind === "mines") tank.mines = Math.min(6, tank.mines + MINE_GRANT);
}

function respawnTank(world: World, tank: Tank): void {
  const spawn = world.map.spawns[Math.abs(hashId(tank.id)) % world.map.spawns.length]!;
  tank.x = spawn.x;
  tank.y = spawn.y;
  tank.hp = MAX_HP;
  tank.alive = true;
  tank.protectIn = SPAWN_PROTECT;
  tank.shieldIn = 0;
  tank.respawnIn = 0;
}

function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return h;
}

export function winnerLabel(world: World): string | null {
  if (world.phase !== "ended") return null;
  if (world.mode === "tdm") {
    if (world.teamScore[0] === world.teamScore[1]) return "Draw";
    return world.teamScore[0] > world.teamScore[1] ? "Blue Team" : "Red Team";
  }
  const ranked = [...world.tanks].sort((a, b) => b.score - a.score || b.kills - a.kills);
  return ranked[0]?.name ?? "Draw";
}

export function stepWorld(world: World, dt = TICK_DT): void {
  world.tick += 1;
  world.time += dt;

  if (world.phase === "ended") {
    world.timeLeft -= dt;
    if (world.timeLeft <= 0) {
      resetRound(world, (world.map.seed + 97) >>> 0);
    }
    return;
  }

  world.timeLeft -= dt;
  if (world.timeLeft <= 0) {
    world.timeLeft = INTERMISSION_SECONDS;
    world.phase = "ended";
    world.bullets = [];
    return;
  }

  for (const tank of world.tanks) {
    tank.shootCd = Math.max(0, tank.shootCd - dt);
    tank.mineCd = Math.max(0, tank.mineCd - dt);
    tank.protectIn = Math.max(0, tank.protectIn - dt);
    tank.shieldIn = Math.max(0, tank.shieldIn - dt);
    tank.tripleIn = Math.max(0, tank.tripleIn - dt);
    tank.speedIn = Math.max(0, tank.speedIn - dt);
    if (!tank.alive) {
      tank.respawnIn -= dt;
      if (tank.respawnIn <= 0) respawnTank(world, tank);
      continue;
    }
    applyTankMotion(tank, dt, world);
  }

  resolveTankCollisions(world);

  for (const tank of world.tanks) {
    tryShoot(world, tank);
    tryMine(world, tank);
  }

  const liveBullets = [];
  for (const bullet of world.bullets) {
    const result = stepBullet(bullet, dt, world.map.walls, world.crates);
    if (result.hitCrateId != null) {
      const crate = world.crates.find((c) => c.id === result.hitCrateId);
      if (crate && crate.hp > 0) {
        crate.hp -= 1;
        if (crate.hp <= 0) dropPickup(world, crate.x + 18, crate.y + 18);
      }
      continue;
    }
    if (!result.alive) continue;

    let hit = false;
    for (const tank of world.tanks) {
      if (!tank.alive) continue;
      if (!circlesHit(bullet.x, bullet.y, BULLET_RADIUS, tank.x, tank.y, TANK_RADIUS)) continue;
      const owner = world.tanks.find((t) => t.id === bullet.ownerId);
      if (owner && sameTeam(world, owner, tank)) continue;
      applyDamage(world, tank, BULLET_DAMAGE, bullet.ownerId);
      hit = true;
      break;
    }
    if (!hit) liveBullets.push(bullet);
  }
  world.bullets = liveBullets;
  world.crates = world.crates.filter((c) => c.hp > 0);

  for (const mine of world.mines) mine.armIn = Math.max(0, mine.armIn - dt);
  const remainingMines = [];
  for (const mine of world.mines) {
    if (mine.armIn > 0) {
      remainingMines.push(mine);
      continue;
    }
    let exploded = false;
    for (const tank of world.tanks) {
      if (!tank.alive) continue;
      if (!circlesHit(mine.x, mine.y, MINE_TRIGGER, tank.x, tank.y, TANK_RADIUS)) continue;
      const owner = world.tanks.find((t) => t.id === mine.ownerId);
      if (owner && sameTeam(world, owner, tank) && tank.id !== mine.ownerId) continue;
      applyDamage(world, tank, MINE_DAMAGE, mine.ownerId);
      exploded = true;
    }
    if (!exploded) remainingMines.push(mine);
  }
  world.mines = remainingMines;

  const keptPickups = [];
  for (const pickup of world.pickups) {
    pickup.life -= dt;
    if (pickup.life <= 0) continue;
    let taken = false;
    for (const tank of world.tanks) {
      if (!tank.alive) continue;
      if (!circlesHit(pickup.x, pickup.y, PICKUP_RADIUS, tank.x, tank.y, TANK_RADIUS)) continue;
      grantPickup(tank, pickup.kind);
      taken = true;
      break;
    }
    if (!taken) keptPickups.push(pickup);
  }
  world.pickups = keptPickups;
}

export function findTank(world: World, id: string): Tank | undefined {
  return world.tanks.find((t) => t.id === id);
}

export { crateBox, MINE_RADIUS };
