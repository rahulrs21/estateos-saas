import { addRecent, parseRecent, RECENT_LIMIT } from "./recent-searches";

jest.mock("expo-file-system", () => ({ Directory: jest.fn(), File: jest.fn(), Paths: { document: "doc" } }));

describe("Recent searches", () => {
  it("puts the newest term first, tidied, and keeps a term only once whatever its case", () => {
    expect(addRecent(["marina", "Karim"], "  karim   mansour ")).toEqual(["karim mansour", "marina", "Karim"]);
    expect(addRecent(["marina", "Karim"], "KARIM")).toEqual(["KARIM", "marina"]);
  });

  it("ignores a one-letter term and keeps at most the limit", () => {
    expect(addRecent(["marina"], " k ")).toEqual(["marina"]);
    const many = Array.from({ length: RECENT_LIMIT }, (_, index) => `term ${index}`);
    expect(addRecent(many, "newest")).toHaveLength(RECENT_LIMIT);
    expect(addRecent(many, "newest")[0]).toBe("newest");
  });

  it("reads only a list of strings, and nothing from a damaged file", () => {
    expect(parseRecent('["a1", 2, "b2"]')).toEqual(["a1", "b2"]);
    expect(parseRecent("{not json")).toEqual([]);
    expect(parseRecent(null)).toEqual([]);
  });
});
