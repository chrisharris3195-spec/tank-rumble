export const TICK_HZ = 30;
export const TICK_DT = 1 / TICK_HZ;
export const SNAPSHOT_HZ = 20;

export const ARENA_COLS = 26;
export const ARENA_ROWS = 16;
export const CELL = 52;
export const ARENA_WIDTH = ARENA_COLS * CELL;
export const ARENA_HEIGHT = ARENA_ROWS * CELL;

export const TANK_RADIUS = 16;
export const TANK_SPEED = 148;
export const TANK_SPEED_BOOST = 222;
export const HULL_TURN = 10;

export const BULLET_RADIUS = 4;
export const BULLET_SPEED = 420;
export const BULLET_LIFE = 2.4;
export const MAX_BOUNCES = 3;
export const SHOOT_COOLDOWN = 0.38;
export const TRIPLE_SPREAD = 0.18;

export const MAX_HP = 100;
export const BULLET_DAMAGE = 34;
export const MINE_DAMAGE = 70;
export const RESPAWN_TIME = 2.4;
export const SPAWN_PROTECT = 1.4;

export const CRATE_HP = 2;
export const PICKUP_RADIUS = 16;
export const PICKUP_LIFE = 14;

export const SHIELD_TIME = 7;
export const TRIPLE_TIME = 8;
export const SPEED_TIME = 7;
export const MINE_GRANT = 3;
export const MINE_ARM = 0.55;
export const MINE_RADIUS = 12;
export const MINE_TRIGGER = 28;
export const MINE_COOLDOWN = 0.45;

export const ROUND_SECONDS = 180;
export const INTERMISSION_SECONDS = 8;
export const MAX_PLAYERS = 8;
export const TARGET_FIGHTERS = 6;
export const RECONNECT_SECONDS = 20;

export const MAX_ROOMS = 40;
export const MAX_NAME = 16;
export const INPUT_STALE_MS = 400;

export const COLORS = [
  "#e85d4c",
  "#f0a202",
  "#3bb273",
  "#3d8bfd",
  "#c77dff",
  "#f72585",
  "#4cc9f0",
  "#f4f1de",
] as const;

export type PowerupKind = "shield" | "triple" | "speed" | "mines";
export const POWERUPS: PowerupKind[] = ["shield", "triple", "speed", "mines"];
