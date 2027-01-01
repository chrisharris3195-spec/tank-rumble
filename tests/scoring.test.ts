import { describe, expect, it } from "vitest";
import { BULLET_DAMAGE } from "../src/shared/constants";
import { applyDamage, createTank, createWorld, winnerLabel } from "../src/shared/sim";

describe("scoring", () => {
  it("awards a free-for-all kill to the attacker", () => {
    const world = createWorld("ffa", 2);
    const killer = createTank({ id: "k", name: "Killer", color: "#e85d4c", team: -1, x: 100, y: 100 });
    const victim = createTank({ id: "v", name: "Victim", color: "#3d8bfd", team: -1, x: 180, y: 100 });
    victim.protectIn = 0;
    world.tanks = [killer, victim];

    applyDamage(world, victim, 40, killer.id);
    expect(victim.alive).toBe(true);
    expect(killer.score).toBe(0);

    applyDamage(world, victim, BULLET_DAMAGE * 3, killer.id);
    expect(victim.alive).toBe(false);
    expect(victim.deaths).toBe(1);
    expect(killer.kills).toBe(1);
    expect(killer.score).toBe(1);
    expect(world.feed[0]?.killer).toBe("Killer");
    expect(world.feed[0]?.victim).toBe("Victim");
  });

  it("adds team score in team deathmatch and ignores friendly fire", () => {
    const world = createWorld("tdm", 4);
    const blue = createTank({ id: "b", name: "Blue", color: "#3d8bfd", team: 0, x: 100, y: 100 });
    const mate = createTank({ id: "m", name: "Mate", color: "#4cc9f0", team: 0, x: 140, y: 100 });
    const red = createTank({ id: "r", name: "Red", color: "#e85d4c", team: 1, x: 220, y: 100 });
    mate.protectIn = 0;
    red.protectIn = 0;
    world.tanks = [blue, mate, red];

    applyDamage(world, mate, 200, blue.id);
    expect(mate.alive).toBe(true);
    expect(blue.score).toBe(0);
    expect(world.teamScore[0]).toBe(0);

    applyDamage(world, red, 200, blue.id);
    expect(red.alive).toBe(false);
    expect(blue.score).toBe(1);
    expect(world.teamScore[0]).toBe(1);
    expect(world.teamScore[1]).toBe(0);
  });

  it("does not award a point for a self kill", () => {
    const world = createWorld("ffa", 8);
    const tank = createTank({ id: "s", name: "Solo", color: "#e85d4c", team: -1, x: 100, y: 100 });
    tank.protectIn = 0;
    world.tanks = [tank];
    applyDamage(world, tank, 200, tank.id);
    expect(tank.alive).toBe(false);
    expect(tank.score).toBe(0);
    expect(tank.kills).toBe(0);
    expect(tank.deaths).toBe(1);
  });

  it("names the free-for-all winner from score", () => {
    const world = createWorld("ffa", 1);
    const a = createTank({ id: "a", name: "Alpha", color: "#e85d4c", team: -1, x: 80, y: 80 });
    const b = createTank({ id: "b", name: "Bravo", color: "#3d8bfd", team: -1, x: 120, y: 80 });
    a.score = 4;
    b.score = 2;
    world.tanks = [a, b];
    world.phase = "ended";
    expect(winnerLabel(world)).toBe("Alpha");
  });
});
