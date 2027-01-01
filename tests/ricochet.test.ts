import { describe, expect, it } from "vitest";
import { BULLET_SPEED, MAX_BOUNCES, TICK_DT } from "../src/shared/constants";
import { stepBullet } from "../src/shared/physics";
import type { Bullet } from "../src/shared/types";

function bullet(partial: Partial<Bullet> = {}): Bullet {
  return {
    id: 1,
    ownerId: "p1",
    team: -1,
    x: 100,
    y: 100,
    vx: BULLET_SPEED,
    vy: 0,
    life: 2,
    bounces: 0,
    ...partial,
  };
}

describe("ricochet", () => {
  it("reflects a bullet off a vertical wall", () => {
    const b = bullet({ x: 180, y: 120, vx: BULLET_SPEED, vy: 0 });
    const walls = [{ x: 220, y: 40, w: 30, h: 200 }];
    let bounced = false;
    for (let i = 0; i < 20; i++) {
      const result = stepBullet(b, TICK_DT, walls, []);
      if (result.bounced) bounced = true;
      if (!result.alive) break;
    }
    expect(bounced).toBe(true);
    expect(b.vx).toBeLessThan(0);
    expect(b.x).toBeLessThan(220);
    expect(b.bounces).toBeGreaterThanOrEqual(1);
  });

  it("reflects a bullet off a horizontal wall", () => {
    const b = bullet({ x: 140, y: 180, vx: 0, vy: BULLET_SPEED });
    const walls = [{ x: 40, y: 230, w: 220, h: 28 }];
    let bounced = false;
    for (let i = 0; i < 20; i++) {
      const result = stepBullet(b, TICK_DT, walls, []);
      if (result.bounced) bounced = true;
    }
    expect(bounced).toBe(true);
    expect(b.vy).toBeLessThan(0);
    expect(b.y).toBeLessThan(230);
  });

  it("destroys a bullet after the bounce limit", () => {
    const b = bullet({ x: 100, y: 100, vx: BULLET_SPEED, vy: 0, bounces: MAX_BOUNCES });
    const walls = [{ x: 130, y: 40, w: 24, h: 140 }];
    let alive = true;
    for (let i = 0; i < 20; i++) {
      const result = stepBullet(b, TICK_DT, walls, []);
      alive = result.alive;
      if (!alive) break;
    }
    expect(alive).toBe(false);
  });

  it("stops a bullet when it hits a crate instead of bouncing", () => {
    const b = bullet({ x: 100, y: 118, vx: BULLET_SPEED, vy: 0 });
    const crates = [{ id: 7, x: 150, y: 100, hp: 2 }];
    let hit: number | null = null;
    let alive = true;
    for (let i = 0; i < 20; i++) {
      const result = stepBullet(b, TICK_DT, [], crates);
      hit = result.hitCrateId;
      alive = result.alive;
      if (!alive) break;
    }
    expect(alive).toBe(false);
    expect(hit).toBe(7);
    expect(b.bounces).toBe(0);
  });
});
