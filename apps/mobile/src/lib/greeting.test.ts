import { dubaiDayLabel, firstName, greeting } from "./greeting";

describe("greeting", () => {
  it("follows the Dubai clock, not the phone's", () => {
    // 04:30 UTC is 08:30 in Dubai.
    expect(greeting(new Date("2026-12-09T04:30:00Z"))).toBe("Good morning");
    expect(greeting(new Date("2026-12-09T09:00:00Z"))).toBe("Good afternoon");
    expect(greeting(new Date("2026-12-09T14:00:00Z"))).toBe("Good evening");
    // 23:30 UTC is 03:30 the next day in Dubai.
    expect(greeting(new Date("2026-12-09T23:30:00Z"))).toBe("Good evening");
  });

  it("names the Dubai day", () => {
    expect(dubaiDayLabel(new Date("2026-12-09T21:00:00Z"))).toBe("Thursday 10 December");
  });

  it("greets by first name only when there is a real one", () => {
    expect(firstName("Aisha Rahman")).toBe("Aisha");
    expect(firstName("  ")).toBeNull();
    expect(firstName(null)).toBeNull();
    expect(firstName("agent@example.test")).toBeNull();
  });
});
