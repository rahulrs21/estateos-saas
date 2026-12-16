import { countOf } from "./count";

describe("countOf", () => {
  it("uses the singular for one and the plural otherwise", () => {
    expect(countOf(1, "lead")).toBe("1 lead");
    expect(countOf(0, "lead")).toBe("0 leads");
    expect(countOf(67, "lead")).toBe("67 leads");
  });

  it("takes an irregular plural and groups thousands", () => {
    expect(countOf(1, "property", "properties")).toBe("1 property");
    expect(countOf(1250, "property", "properties")).toBe("1,250 properties");
  });
});
