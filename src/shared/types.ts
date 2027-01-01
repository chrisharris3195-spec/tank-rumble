import type { PowerupKind } from "./constants";

export type GameMode = "ffa" | "tdm";
export type RoundPhase = "playing" | "ended";

export interface AABB {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface InputState {
  seq: number;
  mx: number;
  my: number;
  aim: number;
  shoot: boolean;
  mine: boolean;
}

export interface Tank {
  id: string;
  name: string;
  color: string;
  team: number;
  x: number;
  y: number;
  hull: number;
  aim: number;
  hp: number;
  alive: boolean;
  respawnIn: number;
  protectIn: number;
  shieldIn: number;
  tripleIn: number;
  speedIn: number;
  mines: number;
  shootCd: number;
  mineCd: number;
  score: number;
  kills: number;
  deaths: number;
  isBot: boolean;
  connected: boolean;
  lastSeq: number;
  input: InputState;
}

export interface Bullet {
  id: number;
  ownerId: string;
  team: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  bounces: number;
}

export interface Crate {
  id: number;
  x: number;
  y: number;
  hp: number;
}

export interface Pickup {
  id: number;
  kind: PowerupKind;
  x: number;
  y: number;
  life: number;
}

export interface Mine {
  id: number;
  ownerId: string;
  team: number;
  x: number;
  y: number;
  armIn: number;
}

export interface KillEvent {
  id: number;
  killer: string;
  victim: string;
  killerColor: string;
  victimColor: string;
}

export interface ArenaMap {
  seed: number;
  walls: AABB[];
  crates: Crate[];
  spawns: { x: number; y: number }[];
}

export interface World {
  tick: number;
  time: number;
  mode: GameMode;
  phase: RoundPhase;
  timeLeft: number;
  map: ArenaMap;
  tanks: Tank[];
  bullets: Bullet[];
  crates: Crate[];
  pickups: Pickup[];
  mines: Mine[];
  feed: KillEvent[];
  nextId: number;
  teamScore: [number, number];
}
