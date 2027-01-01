import { randomBytes, randomUUID } from "node:crypto";
import type { WebSocket } from "ws";
import {
  COLORS,
  MAX_PLAYERS,
  MAX_ROOMS,
  RECONNECT_SECONDS,
  TARGET_FIGHTERS,
  TICK_DT,
} from "../shared/constants";
import type { GameMode, Tank, World } from "../shared/types";
import type { HelloMessage, InputMessage, ServerMessage, SnapshotMessage } from "../shared/protocol";
import { createTank, createWorld, findTank, stepWorld, winnerLabel } from "../shared/sim";
import { thinkBot } from "./bot";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const BOT_NAMES = ["Rivet", "Havoc", "Mortar", "Pike", "Sable", "Quarry", "Vesper", "Knurl"];

interface Seat {
  id: string;
  token: string;
  name: string;
  color: string;
  ws: WebSocket | null;
  disconnectedAt: number | null;
  lastInputAt: number;
  inputTimes: number[];
}

export class Room {
  readonly id: string;
  readonly mode: GameMode;
  world: World;
  seats = new Map<string, Seat>();
  private botSeq = 1;
  private seed: number;

  constructor(id: string, mode: GameMode) {
    this.id = id;
    this.mode = mode;
    this.seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    this.world = createWorld(mode, this.seed);
    this.ensureBots();
  }

  humanCount(): number {
    return [...this.seats.values()].filter((s) => s.ws || s.disconnectedAt).length;
  }

  openSeats(): number {
    return MAX_PLAYERS - this.world.tanks.filter((t) => !t.isBot).length;
  }

  addHuman(hello: HelloMessage, ws: WebSocket): Seat | null {
    if (hello.token) {
      const existing = [...this.seats.values()].find((s) => s.token === hello.token);
      if (existing) {
        existing.ws = ws;
        existing.disconnectedAt = null;
        existing.name = hello.name;
        const tank = findTank(this.world, existing.id);
        if (tank) {
          tank.connected = true;
          tank.isBot = false;
          tank.name = hello.name;
          tank.color = hello.color;
        }
        return existing;
      }
    }

    if (this.world.tanks.filter((t) => !t.isBot).length >= MAX_PLAYERS) return null;
    this.dropBotIfNeeded(true);

    const id = randomUUID();
    const token = randomBytes(16).toString("hex");
    const team = this.mode === "tdm" ? this.nextTeam() : -1;
    const spawn = this.world.map.spawns[this.world.tanks.length % this.world.map.spawns.length]!;
    const tank = createTank({
      id,
      name: hello.name,
      color: hello.color,
      team,
      x: spawn.x,
      y: spawn.y,
    });
    this.world.tanks.push(tank);
    const seat: Seat = {
      id,
      token,
      name: hello.name,
      color: hello.color,
      ws,
      disconnectedAt: null,
      lastInputAt: Date.now(),
      inputTimes: [],
    };
    this.seats.set(id, seat);
    this.ensureBots();
    return seat;
  }

  handleInput(playerId: string, input: InputMessage): void {
    const seat = this.seats.get(playerId);
    const tank = findTank(this.world, playerId);
    if (!seat || !tank || tank.isBot) return;
    const now = Date.now();
    seat.inputTimes = seat.inputTimes.filter((t) => now - t < 1000);
    if (seat.inputTimes.length > 45) return;
    seat.inputTimes.push(now);
    if (input.seq <= tank.lastSeq) return;
    tank.lastSeq = input.seq;
    tank.input = {
      seq: input.seq,
      mx: input.mx,
      my: input.my,
      aim: input.aim,
      shoot: input.shoot,
      mine: input.mine,
    };
    seat.lastInputAt = now;
  }

  disconnect(playerId: string): void {
    const seat = this.seats.get(playerId);
    const tank = findTank(this.world, playerId);
    if (!seat) return;
    seat.ws = null;
    seat.disconnectedAt = Date.now();
    if (tank) {
      tank.connected = false;
      tank.input.shoot = false;
      tank.input.mine = false;
      tank.input.mx = 0;
      tank.input.my = 0;
    }
  }

  tick(): void {
    const now = Date.now();
    for (const seat of [...this.seats.values()]) {
      if (seat.disconnectedAt && now - seat.disconnectedAt > RECONNECT_SECONDS * 1000) {
        this.removeSeat(seat.id);
      } else if (seat.disconnectedAt) {
        const tank = findTank(this.world, seat.id);
        if (tank) {
          tank.isBot = true;
          tank.input = thinkBot(tank, this.world, ++this.botSeq);
        }
      } else if (now - seat.lastInputAt > 400) {
        const tank = findTank(this.world, seat.id);
        if (tank) {
          tank.input.mx = 0;
          tank.input.my = 0;
          tank.input.shoot = false;
          tank.input.mine = false;
        }
      }
    }

    for (const tank of this.world.tanks) {
      if (tank.isBot && !this.seats.has(tank.id)) {
        tank.input = thinkBot(tank, this.world, ++this.botSeq);
      }
    }

    const prevPhase = this.world.phase;
    const prevSeed = this.world.map.seed;
    stepWorld(this.world, TICK_DT);
    if (prevPhase === "ended" && this.world.phase === "playing" && this.world.map.seed !== prevSeed) {
      this.broadcastMap();
    }
    this.broadcastSnapshots();
  }

  welcome(seat: Seat): void {
    this.send(seat, {
      type: "welcome",
      playerId: seat.id,
      token: seat.token,
      room: this.id,
      mode: this.mode,
      seed: this.world.map.seed,
      walls: this.world.map.walls,
    });
  }

  isEmpty(): boolean {
    return this.humanCount() === 0;
  }

  private nextTeam(): number {
    const humans = this.world.tanks.filter((t) => !t.isBot);
    const blue = humans.filter((t) => t.team === 0).length;
    const red = humans.filter((t) => t.team === 1).length;
    return blue <= red ? 0 : 1;
  }

  private dropBotIfNeeded(forceSlot: boolean): void {
    const bots = this.world.tanks.filter((t) => t.isBot && !this.seats.has(t.id));
    if (!bots.length) return;
    if (forceSlot && this.world.tanks.length >= MAX_PLAYERS) {
      this.world.tanks = this.world.tanks.filter((t) => t.id !== bots[0]!.id);
    }
  }

  private ensureBots(): void {
    const target = Math.min(MAX_PLAYERS, Math.max(TARGET_FIGHTERS, this.world.tanks.filter((t) => !t.isBot).length));
    while (this.world.tanks.length > target) {
      const bot = [...this.world.tanks].reverse().find((t) => t.isBot && !this.seats.has(t.id));
      if (!bot) break;
      this.world.tanks = this.world.tanks.filter((t) => t.id !== bot.id);
    }
    let n = 0;
    while (this.world.tanks.length < target) {
      const id = `bot-${this.id}-${n++}-${this.world.tanks.length}`;
      if (this.world.tanks.some((t) => t.id === id)) continue;
      const spawn = this.world.map.spawns[this.world.tanks.length % this.world.map.spawns.length]!;
      const team = this.mode === "tdm" ? (this.world.tanks.filter((t) => t.team === 0).length <= this.world.tanks.filter((t) => t.team === 1).length ? 0 : 1) : -1;
      const color = COLORS[this.world.tanks.length % COLORS.length]!;
      this.world.tanks.push(
        createTank({
          id,
          name: BOT_NAMES[this.world.tanks.length % BOT_NAMES.length]!,
          color,
          team,
          x: spawn.x,
          y: spawn.y,
          isBot: true,
        }),
      );
    }
  }

  private removeSeat(id: string): void {
    this.seats.delete(id);
    this.world.tanks = this.world.tanks.filter((t) => t.id !== id);
    this.ensureBots();
  }

  private snapshotFor(seat: Seat): SnapshotMessage {
    const you = findTank(this.world, seat.id);
    return {
      type: "snapshot",
      tick: this.world.tick,
      time: this.world.time,
      phase: this.world.phase,
      timeLeft: Math.max(0, this.world.timeLeft),
      mode: this.mode,
      room: this.id,
      you: seat.id,
      ack: you?.lastSeq ?? 0,
      tanks: this.world.tanks.map(publicTank),
      bullets: this.world.bullets.map((b) => ({
        id: b.id,
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        ownerId: b.ownerId,
      })),
      crates: this.world.crates.map((c) => ({ id: c.id, x: c.x, y: c.y, hp: c.hp })),
      pickups: this.world.pickups.map((p) => ({ id: p.id, kind: p.kind, x: p.x, y: p.y })),
      mines: this.world.mines.map((m) => ({
        id: m.id,
        x: m.x,
        y: m.y,
        armed: m.armIn <= 0,
        ownerId: m.ownerId,
      })),
      feed: this.world.feed,
      teamScore: this.world.teamScore,
      winner: winnerLabel(this.world),
    };
  }

  private broadcastSnapshots(): void {
    for (const seat of this.seats.values()) {
      if (seat.ws) this.send(seat, this.snapshotFor(seat));
    }
  }

  private broadcastMap(): void {
    for (const seat of this.seats.values()) {
      if (!seat.ws) continue;
      this.send(seat, {
        type: "map",
        seed: this.world.map.seed,
        walls: this.world.map.walls,
        mode: this.mode,
        room: this.id,
      });
    }
  }

  private send(seat: Seat, msg: ServerMessage): void {
    if (!seat.ws || seat.ws.readyState !== 1) return;
    seat.ws.send(JSON.stringify(msg));
  }
}

function publicTank(tank: Tank) {
  return {
    id: tank.id,
    name: tank.name,
    color: tank.color,
    team: tank.team,
    x: tank.x,
    y: tank.y,
    hull: tank.hull,
    aim: tank.aim,
    hp: tank.hp,
    alive: tank.alive,
    shield: tank.shieldIn > 0,
    triple: tank.tripleIn > 0,
    speed: tank.speedIn > 0,
    mines: tank.mines,
    score: tank.score,
    kills: tank.kills,
    deaths: tank.deaths,
    isBot: tank.isBot,
    connected: tank.connected,
    lastSeq: tank.lastSeq,
  };
}

export class RoomManager {
  rooms = new Map<string, Room>();

  create(mode: GameMode): Room | null {
    if (this.rooms.size >= MAX_ROOMS) return null;
    let id = makeCode();
    while (this.rooms.has(id)) id = makeCode();
    const room = new Room(id, mode);
    this.rooms.set(id, room);
    return room;
  }

  get(id: string): Room | undefined {
    return this.rooms.get(id);
  }

  quickMatch(mode: GameMode): Room | null {
    const open = [...this.rooms.values()]
      .filter((r) => r.mode === mode && r.openSeats() > 0)
      .sort((a, b) => b.humanCount() - a.humanCount());
    return open[0] ?? this.create(mode);
  }

  tickAll(): void {
    for (const room of this.rooms.values()) room.tick();
    for (const [id, room] of this.rooms) {
      if (room.isEmpty()) this.rooms.delete(id);
    }
  }
}

function makeCode(): string {
  let out = "";
  const bytes = randomBytes(4);
  for (let i = 0; i < 4; i++) out += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  return out;
}
