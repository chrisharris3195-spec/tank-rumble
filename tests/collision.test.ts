import { describe, expect, it } from "vitest";
import { BULLET_DAMAGE, MAX_HP, TANK_RADIUS, TICK_DT } from "../src/shared/constants";
import { circlesHit, moveCircle, resolveCircleAabb } from "../src/shared/physics";
import { createTank, createWorld, resolveTankCollisions, stepWorld } from "../src/shared/sim";

describe("collisions", () => {
  it("pushes a circle out of an overlapping wall", () => {
    const resolved = resolveCircleAabb(100, 100, 16, { x: 90, y: 80, w: 40, h: 40 });
    expect(resolved).not.toBeNull();
    expect(circlesHit(resolved!.x, resolved!.y, 16, 110, 100, 0)).toBe(false);
    const stillInside =
      resolved!.x > 90 - 16 &&
      resolved!.x < 130 + 16 &&
      resolved!.y > 80 - 16 &&
      resolved!.y < 120 + 16 &&
      resolved!.x > 90 &&
      resolved!.x < 130 &&
      resolved!.y > 80 &&
      resolved!.y < 120;
    expect(stillInside).toBe(false);
  });

  it("separates two overlapping tanks", () => {
    const world = createWorld("ffa", 5);
    world.map.walls = [];
    world.crates = [];
    const a = createTank({ id: "a", name: "A", color: "#e85d4c", team: -1, x: 200, y: 200 });
    const b = createTank({ id: "b", name: "B", color: "#3d8bfd", team: -1, x: 210, y: 200 });
    world.tanks = [a, b];

    resolveTankCollisions(world);

    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    expect(dist).toBeGreaterThanOrEqual(TANK_RADIUS * 2 - 0.01);
  });

  it("lets a bullet destroy a tank after enough hits", () => {
    const world = createWorld("ffa", 9);
    world.map.walls = [];
    world.crates = [];
    const shooter = createTank({ id: "s", name: "Shooter", color: "#e85d4c", team: -1, x: 160, y: 200 });
    const target = createTank({ id: "t", name: "Target", color: "#3d8bfd", team: -1, x: 260, y: 200 });
    target.protectIn = 0;
    shooter.protectIn = 0;
    shooter.input = { seq: 1, mx: 0, my: 0, aim: 0, shoot: true, mine: false };
    world.tanks = [shooter, target];

    for (let i = 0; i < 90; i++) stepWorld(world, TICK_DT);

    expect(target.alive).toBe(false);
    expect(target.hp).toBe(0);
    expect(shooter.kills).toBe(1);
    expect(MAX_HP / BULLET_DAMAGE).toBeGreaterThan(2);
  });

  it("blocks tank movement against a crate", () => {
    const moved = moveCircle(100, 100, 16, 40, 0, [{ x: 120, y: 80, w: 36, h: 36 }]);
    expect(moved.x + 16).toBeLessThanOrEqual(120.5);
  });
});
