import { COLORS, MAX_NAME } from "./constants";
import { clamp, finite } from "./math";
import type { GameMode } from "./types";
import type { HelloMessage, InputMessage } from "./protocol";

const NAME_OK = /^[A-Za-z0-9 _\-]+$/;
const ROOM_OK = /^[A-Z0-9]{4,6}$/;

export function sanitizeName(raw: unknown): string {
  const text = typeof raw === "string" ? raw.trim().slice(0, MAX_NAME) : "";
  const cleaned = text.replace(/[^A-Za-z0-9 _\-]/g, "").trim();
  if (!cleaned || !NAME_OK.test(cleaned)) return "Tank";
  return cleaned;
}

export function sanitizeColor(raw: unknown): string {
  if (typeof raw === "string" && (COLORS as readonly string[]).includes(raw)) return raw;
  return COLORS[0];
}

export function sanitizeMode(raw: unknown): GameMode {
  return raw === "tdm" ? "tdm" : "ffa";
}

export function sanitizeRoom(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return ROOM_OK.test(code) ? code : null;
}

export function parseHello(raw: unknown): HelloMessage | null {
  if (!raw || typeof raw !== "object") return null;
  const msg = raw as Record<string, unknown>;
  if (msg.type !== "hello") return null;
  return {
    type: "hello",
    name: sanitizeName(msg.name),
    color: sanitizeColor(msg.color),
    mode: sanitizeMode(msg.mode),
    room: sanitizeRoom(msg.room) ?? undefined,
    quick: Boolean(msg.quick),
    create: Boolean(msg.create),
    token: typeof msg.token === "string" ? msg.token.slice(0, 80) : undefined,
  };
}

export function parseInput(raw: unknown): InputMessage | null {
  if (!raw || typeof raw !== "object") return null;
  const msg = raw as Record<string, unknown>;
  if (msg.type !== "input") return null;
  const seq = finite(msg.seq, -1);
  if (!Number.isInteger(seq) || seq < 0 || seq > 1_000_000_000) return null;
  let mx = clamp(finite(msg.mx), -1, 1);
  let my = clamp(finite(msg.my), -1, 1);
  const len = Math.hypot(mx, my);
  if (len > 1) {
    mx /= len;
    my /= len;
  }
  const aim = finite(msg.aim);
  if (!Number.isFinite(aim)) return null;
  return {
    type: "input",
    seq,
    mx,
    my,
    aim,
    shoot: Boolean(msg.shoot),
    mine: Boolean(msg.mine),
  };
}

export function parseClientMessage(text: string): HelloMessage | InputMessage | { type: "ping"; t: number } | null {
  if (text.length > 2048) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const type = (raw as { type?: unknown }).type;
  if (type === "hello") return parseHello(raw);
  if (type === "input") return parseInput(raw);
  if (type === "ping") {
    const t = finite((raw as { t?: unknown }).t);
    return { type: "ping", t };
  }
  return null;
}
