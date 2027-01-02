import { actionShape, apartAt, mergedAt } from "./action-shape";

const H = 56;
const closed = (path: string) => path.split("M").length - 1;

describe("the Action Button's outline", () => {
  it("is two shapes while the droplet floats apart, and one from the moment they touch", () => {
    const { left, right, drop } = apartAt(360, H, 10);
    expect(closed(actionShape(left, right, drop, H))).toBe(2);
    // The droplet leans in under the finger: a neck joins them long before they overlap.
    expect(closed(actionShape(left, right, drop - 8, H))).toBe(1);
    const merged = mergedAt(360, H, 90);
    expect(closed(actionShape(merged.left, merged.right, merged.drop, H))).toBe(1);
  });

  it("never breaks on the way from one to the other", () => {
    const from = apartAt(360, H, 10);
    const to = mergedAt(360, H, 90);
    for (let step = 0; step <= 200; step += 1) {
      const t = step / 200;
      const at = (key: "left" | "right" | "drop") => from[key] + (to[key] - from[key]) * t;
      const path = actionShape(at("left"), at("right"), at("drop"), H);
      expect(path).not.toMatch(/NaN|Infinity|undefined/);
      // Nothing is drawn above or below the button.
      const numbers = [...path.matchAll(/C([^A]+)/g)].flatMap(match => match[1]!.trim().split(" ").filter((_, index) => index % 2 === 1).map(Number));
      for (const y of numbers) { expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(H); }
    }
  });

  it("closes around its words in the middle of the row, and never grows past it", () => {
    const short = mergedAt(360, H, 60);
    expect(short.left).toBeCloseTo(360 - short.right);
    const long = mergedAt(360, H, 900);
    expect([long.left, long.right]).toEqual([0, 360]);
    // A very narrow button keeps a whole pill.
    expect(apartAt(90, 46, 8).right).toBeGreaterThanOrEqual(46);
  });
});
