import {
  ARENA_COLS,
  ARENA_HEIGHT,
  ARENA_ROWS,
  ARENA_WIDTH,
  CELL,
} from "./constants";
import { mulberry32 } from "./rng";
import type { AABB, ArenaMap, Crate } from "./types";

type Cell = 0 | 1 | 2; // empty, wall, crate

function idx(c: number, r: number): number {
  return r * ARENA_COLS + c;
}

function inBounds(c: number, r: number): boolean {
  return c >= 0 && r >= 0 && c < ARENA_COLS && r < ARENA_ROWS;
}

function flood(grid: Cell[], sc: number, sr: number): boolean[] {
  const seen = Array(ARENA_COLS * ARENA_ROWS).fill(false);
  const stack: [number, number][] = [[sc, sr]];
  seen[idx(sc, sr)] = true;
  while (stack.length) {
    const [c, r] = stack.pop()!;
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nc = c + dc;
      const nr = r + dr;
      if (!inBounds(nc, nr)) continue;
      const i = idx(nc, nr);
      if (seen[i] || grid[i] === 1) continue;
      seen[i] = true;
      stack.push([nc, nr]);
    }
  }
  return seen;
}

function carve(grid: Cell[], c0: number, r0: number, c1: number, r1: number): void {
  let c = c0;
  let r = r0;
  while (c !== c1) {
    grid[idx(c, r)] = 0;
    c += c < c1 ? 1 : -1;
  }
  while (r !== r1) {
    grid[idx(c, r)] = 0;
    r += r < r1 ? 1 : -1;
  }
  grid[idx(c1, r1)] = 0;
}

function mergeWalls(grid: Cell[]): AABB[] {
  const walls: AABB[] = [];
  const used = Array(grid.length).fill(false);
  for (let r = 0; r < ARENA_ROWS; r++) {
    for (let c = 0; c < ARENA_COLS; c++) {
      const i = idx(c, r);
      if (grid[i] !== 1 || used[i]) continue;
      let w = 1;
      while (c + w < ARENA_COLS && grid[idx(c + w, r)] === 1 && !used[idx(c + w, r)]) w++;
      let h = 1;
      grow: while (r + h < ARENA_ROWS) {
        for (let k = 0; k < w; k++) {
          if (grid[idx(c + k, r + h)] !== 1 || used[idx(c + k, r + h)]) break grow;
        }
        h++;
      }
      for (let rr = 0; rr < h; rr++) {
        for (let cc = 0; cc < w; cc++) used[idx(c + cc, r + rr)] = true;
      }
      walls.push({ x: c * CELL, y: r * CELL, w: w * CELL, h: h * CELL });
    }
  }
  return walls;
}

export function generateArena(seed: number): ArenaMap {
  const rng = mulberry32(seed || 1);
  const grid: Cell[] = Array(ARENA_COLS * ARENA_ROWS).fill(0);

  for (let c = 0; c < ARENA_COLS; c++) {
    grid[idx(c, 0)] = 1;
    grid[idx(c, ARENA_ROWS - 1)] = 1;
  }
  for (let r = 0; r < ARENA_ROWS; r++) {
    grid[idx(0, r)] = 1;
    grid[idx(ARENA_COLS - 1, r)] = 1;
  }

  const blocks = 10 + Math.floor(rng() * 6);
  for (let i = 0; i < blocks; i++) {
    const w = 1 + Math.floor(rng() * 3);
    const h = 1 + Math.floor(rng() * 3);
    const c = 2 + Math.floor(rng() * (ARENA_COLS - w - 4));
    const r = 2 + Math.floor(rng() * (ARENA_ROWS - h - 4));
    for (let rr = 0; rr < h; rr++) {
      for (let cc = 0; cc < w; cc++) {
        if (rng() > 0.18) grid[idx(c + cc, r + rr)] = 1;
      }
    }
  }

  const pillars = 6 + Math.floor(rng() * 5);
  for (let i = 0; i < pillars; i++) {
    const c = 2 + Math.floor(rng() * (ARENA_COLS - 4));
    const r = 2 + Math.floor(rng() * (ARENA_ROWS - 4));
    grid[idx(c, r)] = 1;
  }

  const spawnCells: { c: number; r: number }[] = [
    { c: 2, r: 2 },
    { c: ARENA_COLS - 3, r: 2 },
    { c: 2, r: ARENA_ROWS - 3 },
    { c: ARENA_COLS - 3, r: ARENA_ROWS - 3 },
    { c: Math.floor(ARENA_COLS / 2), r: 2 },
    { c: Math.floor(ARENA_COLS / 2), r: ARENA_ROWS - 3 },
    { c: 2, r: Math.floor(ARENA_ROWS / 2) },
    { c: ARENA_COLS - 3, r: Math.floor(ARENA_ROWS / 2) },
  ];

  for (const s of spawnCells) {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const c = s.c + dc;
        const r = s.r + dr;
        if (inBounds(c, r) && c > 0 && r > 0 && c < ARENA_COLS - 1 && r < ARENA_ROWS - 1) {
          grid[idx(c, r)] = 0;
        }
      }
    }
  }

  const origin = spawnCells[0]!;
  let reach = flood(grid, origin.c, origin.r);
  for (const s of spawnCells) {
    if (!reach[idx(s.c, s.r)]) {
      carve(grid, origin.c, origin.r, s.c, s.r);
      reach = flood(grid, origin.c, origin.r);
    }
  }

  const open: { c: number; r: number }[] = [];
  for (let r = 2; r < ARENA_ROWS - 2; r++) {
    for (let c = 2; c < ARENA_COLS - 2; c++) {
      if (grid[idx(c, r)] !== 0) continue;
      if (!reach[idx(c, r)]) continue;
      const nearSpawn = spawnCells.some((s) => Math.abs(s.c - c) + Math.abs(s.r - r) < 3);
      if (!nearSpawn) open.push({ c, r });
    }
  }

  const crateCount = Math.min(open.length, 14 + Math.floor(rng() * 8));
  for (let i = open.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = open[i]!;
    open[i] = open[j]!;
    open[j] = tmp;
  }

  const crates: Crate[] = [];
  let crateId = 1;
  for (let i = 0; i < crateCount; i++) {
    const cell = open[i]!;
    grid[idx(cell.c, cell.r)] = 2;
    crates.push({
      id: crateId++,
      x: cell.c * CELL + (CELL - 36) / 2,
      y: cell.r * CELL + (CELL - 36) / 2,
      hp: 2,
    });
  }

  const walls = mergeWalls(grid);
  const spawns = spawnCells.map((s) => ({
    x: s.c * CELL + CELL / 2,
    y: s.r * CELL + CELL / 2,
  }));

  return { seed, walls, crates, spawns };
}

export function arenaBounds(): AABB {
  return { x: 0, y: 0, w: ARENA_WIDTH, h: ARENA_HEIGHT };
}
