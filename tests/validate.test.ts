import { describe, expect, it } from "vitest";
import { parseInput, sanitizeName, sanitizeRoom } from "../src/shared/validate";
import { generateArena } from "../src/shared/arena";

describe("input validation", () => {
  it("clamps movement axes and rejects bad sequence numbers", () => {
    const ok = parseInput({ type: "input", seq: 4, mx: 8, my: -3, aim: 1.2, shoot: true, mine: false });
    expect(ok).not.toBeNull();
    expect(Math.hypot(ok!.mx, ok!.my)).toBeLessThanOrEqual(1.0001);
    expect(parseInput({ type: "input", seq: -1, mx: 0, my: 0, aim: 0, shoot: false, mine: false })).toBeNull();
    expect(parseInput({ type: "input", seq: 1.5, mx: 0, my: 0, aim: 0, shoot: false, mine: false })).toBeNull();
  });

  it("sanitizes names and room codes", () => {
    expect(sanitizeName("  Ace<script>  ")).toBe("Acescript");
    expect(sanitizeName("")).toBe("Tank");
    expect(sanitizeRoom("ab12")).toBe("AB12");
    expect(sanitizeRoom("nope!")).toBeNull();
  });
});

describe("arena", () => {
  it("builds a bordered map with reachable spawns and crates", () => {
    const map = generateArena(42);
    expect(map.walls.length).toBeGreaterThan(4);
    expect(map.spawns.length).toBe(8);
    expect(map.crates.length).toBeGreaterThan(4);
    expect(map.walls.some((w) => w.x === 0 && w.y === 0)).toBe(true);
  });
});
