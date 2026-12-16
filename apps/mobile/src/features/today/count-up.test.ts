import { countAt } from "./count-up";

describe("countAt", () => {
  it("starts at the old figure, ends exactly on the new one, and never overshoots", () => {
    expect(countAt(0, 50, 0)).toBe(0);
    expect(countAt(0, 50, 1)).toBe(50);
    expect(countAt(0, 50, 2)).toBe(50);
    const path = [0.1, 0.3, 0.5, 0.7, 0.9].map(t => countAt(0, 50, t));
    expect(path).toEqual([...path].sort((a, b) => a - b));
    expect(Math.max(...path)).toBeLessThanOrEqual(50);
  });

  it("eases out: most of the way there by halfway, and counts down as well as up", () => {
    expect(countAt(0, 100, 0.5)).toBeGreaterThan(80);
    expect(countAt(50, 20, 1)).toBe(20);
    expect(countAt(50, 20, 0.5)).toBeLessThan(50);
  });
});
