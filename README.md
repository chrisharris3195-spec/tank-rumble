# Tank Rumble

Real-time online multiplayer top-down tank arena. Drive with WASD, aim and shoot with the mouse, and bounce shells off the walls.

## Play

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Pick a callsign and color, then quick match, create a room, or join with a room code. Share the invite link so a second browser can drop into the same arena.

Production:

```bash
npm run build
npm start
```

The server listens on `PORT` (default `3000`) and serves the client plus the WebSocket endpoint at `/ws`.

## Controls

- WASD or arrows: drive
- Mouse: aim and hold to fire
- E or right click: drop a mine
- Tab: scoreboard
- Gamepad: left stick drive, right stick aim, trigger fire
- Touch: dual virtual sticks

## Modes

- Free-for-all
- Team deathmatch

Empty seats fill with simple AI bots. Rooms cap at 8 tanks. Disconnects can reconnect for 20 seconds with the session token stored in the tab.

## Tests

```bash
npm test
```

Simulation tests cover movement, collisions, ricochet, and scoring.
