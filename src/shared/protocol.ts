import type { GameMode } from "./types";
import type { PowerupKind } from "./constants";

export interface HelloMessage {
  type: "hello";
  name: string;
  color: string;
  mode?: GameMode;
  room?: string;
  quick?: boolean;
  create?: boolean;
  token?: string;
}

export interface InputMessage {
  type: "input";
  seq: number;
  mx: number;
  my: number;
  aim: number;
  shoot: boolean;
  mine: boolean;
}

export type ClientMessage = HelloMessage | InputMessage | { type: "ping"; t: number };

export interface PublicTank {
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
  shield: boolean;
  triple: boolean;
  speed: boolean;
  mines: number;
  score: number;
  kills: number;
  deaths: number;
  isBot: boolean;
  connected: boolean;
  lastSeq: number;
}

export interface SnapshotMessage {
  type: "snapshot";
  tick: number;
  time: number;
  phase: "playing" | "ended";
  timeLeft: number;
  mode: GameMode;
  room: string;
  you: string;
  ack: number;
  tanks: PublicTank[];
  bullets: { id: number; x: number; y: number; vx: number; vy: number; ownerId: string }[];
  crates: { id: number; x: number; y: number; hp: number }[];
  pickups: { id: number; kind: PowerupKind; x: number; y: number }[];
  mines: { id: number; x: number; y: number; armed: boolean; ownerId: string }[];
  feed: { id: number; killer: string; victim: string; killerColor: string; victimColor: string }[];
  teamScore: [number, number];
  winner: string | null;
}

export interface WelcomeMessage {
  type: "welcome";
  playerId: string;
  token: string;
  room: string;
  mode: GameMode;
  seed: number;
  walls: { x: number; y: number; w: number; h: number }[];
}

export interface MapMessage {
  type: "map";
  seed: number;
  walls: { x: number; y: number; w: number; h: number }[];
  mode: GameMode;
  room: string;
}

export interface ErrorMessage {
  type: "error";
  message: string;
}

export type ServerMessage =
  | WelcomeMessage
  | SnapshotMessage
  | MapMessage
  | ErrorMessage
  | { type: "pong"; t: number };
