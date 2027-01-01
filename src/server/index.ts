import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer, type WebSocket } from "ws";
import { TICK_HZ } from "../shared/constants";
import { parseClientMessage } from "../shared/validate";
import { RoomManager, type Room } from "./rooms";

const __dirname = resolve(fileURLToPath(new URL(".", import.meta.url)));
const rootDir = __dirname.endsWith(`${sep}dist`) ? resolve(__dirname, "..") : resolve(__dirname, "../..");
const clientDir = resolve(rootDir, "dist/client");
const publicDir = resolve(rootDir, "public");
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === "production";

const rooms = new RoomManager();
const sockets = new Map<WebSocket, { room: Room; playerId: string }>();

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".woff2": "font/woff2",
};

async function serveFile(res: ServerResponse, filePath: string): Promise<boolean> {
  try {
    const info = await stat(filePath);
    if (!info.isFile()) return false;
    const body = await readFile(filePath);
    res.writeHead(200, { "content-type": MIME[extname(filePath)] || "application/octet-stream" });
    res.end(body);
    return true;
  } catch {
    return false;
  }
}

function safeJoin(base: string, reqPath: string): string | null {
  const decoded = decodeURIComponent(reqPath.split("?")[0] || "/");
  const cleaned = normalize(decoded).replace(/^(\.\.(\/|\\|$))+/, "");
  const full = resolve(base, `.${cleaned.startsWith("/") ? cleaned : `/${cleaned}`}`);
  if (full !== base && !full.startsWith(base + sep)) return null;
  return full;
}

async function handleHttp(req: IncomingMessage, res: ServerResponse, vite?: { middlewares: (req: IncomingMessage, res: ServerResponse, next: () => void) => void; transformIndexHtml: (url: string, html: string) => Promise<string> }): Promise<void> {
  const url = req.url || "/";
  if (url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, rooms: rooms.rooms.size }));
    return;
  }

  if (vite) {
    await new Promise<void>((done) => {
      vite.middlewares(req, res, () => done());
    });
    if (res.writableEnded) return;
    const indexPath = resolve(rootDir, "index.html");
    const raw = await readFile(indexPath, "utf8");
    const html = await vite.transformIndexHtml(url, raw);
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }

  const publicPath = safeJoin(publicDir, url);
  if (publicPath && (await serveFile(res, publicPath))) return;

  const clientPath = safeJoin(clientDir, url === "/" ? "/index.html" : url);
  if (clientPath && (await serveFile(res, clientPath))) return;

  const index = join(clientDir, "index.html");
  if (await serveFile(res, index)) return;
  res.writeHead(404, { "content-type": "text/plain" });
  res.end("Not found");
}

function sendError(ws: WebSocket, message: string): void {
  if (ws.readyState === 1) ws.send(JSON.stringify({ type: "error", message }));
}

async function main(): Promise<void> {
  let vite:
    | {
        middlewares: (req: IncomingMessage, res: ServerResponse, next: () => void) => void;
        transformIndexHtml: (url: string, html: string) => Promise<string>;
      }
    | undefined;

  if (!isProd) {
    const { createServer: createVite } = await import("vite");
    vite = await createVite({
      root: rootDir,
      server: { middlewareMode: true },
      appType: "spa",
    });
  }

  const server = createServer((req, res) => {
    handleHttp(req, res, vite).catch(() => {
      if (!res.headersSent) {
        res.writeHead(500, { "content-type": "text/plain" });
        res.end("Server error");
      }
    });
  });

  const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 2048 });

  wss.on("connection", (ws) => {
    let joined = false;
    ws.on("message", (data) => {
      const text = typeof data === "string" ? data : data.toString("utf8");
      const msg = parseClientMessage(text);
      if (!msg) {
        sendError(ws, "Invalid message");
        return;
      }
      if (msg.type === "ping") {
        ws.send(JSON.stringify({ type: "pong", t: msg.t }));
        return;
      }
      if (msg.type === "hello") {
        if (joined) return;
        let room: Room | null | undefined;
        if (msg.room) room = rooms.get(msg.room);
        else if (msg.create) room = rooms.create(msg.mode ?? "ffa");
        else room = rooms.quickMatch(msg.mode ?? "ffa");
        if (!room) {
          sendError(ws, msg.room ? "Room not found" : "No room available");
          return;
        }
        const seat = room.addHuman(msg, ws);
        if (!seat) {
          sendError(ws, "Room is full");
          return;
        }
        joined = true;
        sockets.set(ws, { room, playerId: seat.id });
        room.welcome(seat);
        return;
      }
      if (msg.type === "input") {
        const session = sockets.get(ws);
        if (!session) return;
        session.room.handleInput(session.playerId, msg);
      }
    });
    ws.on("close", () => {
      const session = sockets.get(ws);
      if (!session) return;
      sockets.delete(ws);
      session.room.disconnect(session.playerId);
    });
  });

  setInterval(() => rooms.tickAll(), 1000 / TICK_HZ);

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Tank Rumble listening on ${PORT}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
