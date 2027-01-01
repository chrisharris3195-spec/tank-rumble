import { describe, expect, it } from "vitest";
import { TANK_RADIUS, TANK_SPEED, TICK_DT } from "../src/shared/constants";
import { applyTankMotion, createTank, createWorld } from "../src/shared/sim";

describe("movement", () => {
  it("moves a tank across open ground at the configured speed", () => {
    const world = createWorld("ffa", 11);
    world.map.walls = [];
    world.crates = [];
    const tank = createTank({
      id: "p1",
      name: "Ace",
      color: "#e85d4c",
      team: -1,
      x: 200,
      y: 200,
    });
    tank.input = { seq: 1, mx: 1, my: 0, aim: 0, shoot: false, mine: false };
    world.tanks = [tank];

    const startX = tank.x;
    for (let i = 0; i < 30; i++) applyTankMotion(tank, TICK_DT, world);

    expect(tank.x).toBeGreaterThan(startX + TANK_SPEED * 0.9);
    expect(tank.x).toBeLessThan(startX + TANK_SPEED * 1.05);
    expect(tank.y).toBeCloseTo(200, 5);
  });

  it("stops a tank at a wall instead of passing through it", () => {
    const world = createWorld("ffa", 11);
    world.map.walls = [{ x: 260, y: 120, w: 40, h: 160 }];
    world.crates = [];
    const tank = createTank({
      id: "p1",
      name: "Ace",
      color: "#e85d4c",
      team: -1,
      x: 200,
      y: 200,
    });
    tank.input = { seq: 1, mx: 1, my: 0, aim: 0, shoot: false, mine: false };
    world.tanks = [tank];

    for (let i = 0; i < 60; i++) applyTankMotion(tank, TICK_DT, world);

    expect(tank.x + TANK_RADIUS).toBeLessThanOrEqual(260.5);
    expect(tank.x).toBeGreaterThan(200);
  });

  it("normalizes diagonal input so speed does not exceed the cap", () => {
    const world = createWorld("ffa", 3);
    world.map.walls = [];
    world.crates = [];
    const tank = createTank({
      id: "p1",
      name: "Ace",
      color: "#e85d4c",
      team: -1,
      x: 300,
      y: 300,
    });
    tank.input = { seq: 1, mx: 1, my: 1, aim: 0, shoot: false, mine: false };
    world.tanks = [tank];

    applyTankMotion(tank, 1, world);
    const dist = Math.hypot(tank.x - 300, tank.y - 300);
    expect(dist).toBeLessThanOrEqual(TANK_SPEED + 0.01);
    expect(dist).toBeGreaterThan(TANK_SPEED - 1);
  });
});
