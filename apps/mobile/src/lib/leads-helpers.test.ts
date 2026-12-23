import { isLeadId, leadListPath, NO_LEAD_FILTERS, queryString } from "@/api/leads";

import { callUrl, emailUrl, whatsAppUrl } from "./contact";
import { compactTime, dubaiDaysFrom, followUpState } from "./dates";
import { createFollowUpSchema } from "@estateos/shared/leads";

import { dubaiDateTime, FOLLOW_UP_TIMES, followUpDays, followUpPresets } from "./follow-up-presets";

jest.mock("@/auth/session", () => ({}));
jest.mock("@/components/ui/toast", () => ({}));

// 9 Dec 2026, 2:00 PM in Dubai (10:00 UTC).
const now = new Date("2026-12-09T10:00:00.000Z");

describe("contact links", () => {
  it("dials the digits of a number, keeping the plus", () => {
    expect(callUrl("+971 (50) 123-4567")).toBe("tel:+971501234567");
    expect(callUrl("")).toBeNull();
    expect(callUrl(null)).toBeNull();
  });

  it("opens WhatsApp only with a full international number", () => {
    expect(whatsAppUrl("+971 50 123 4567")).toBe("https://wa.me/971501234567");
    expect(whatsAppUrl("050 123 4567")).toBe("https://wa.me/971501234567"); // a recognisable UAE mobile, as the server normalizes it
    expect(whatsAppUrl("0044 20 7946 0958")).toBe("https://wa.me/442079460958");
    expect(whatsAppUrl("12345")).toBeNull(); // no country can be assumed
  });

  it("writes email only to something that looks like an address", () => {
    expect(emailUrl(" omar@example.test ")).toBe("mailto:omar@example.test");
    expect(emailUrl("not an email")).toBeNull();
  });
});

describe("Dubai dates", () => {
  it("counts Dubai calendar days, not UTC days", () => {
    // 11:30 PM on 8 Dec in Dubai is still the day before, although it is 19:30 UTC on the 8th.
    expect(dubaiDaysFrom("2026-12-08T19:30:00.000Z", now)).toBe(-1);
    // 12:30 AM on 9 Dec in Dubai is 20:30 UTC on the 8th: already today.
    expect(dubaiDaysFrom("2026-12-08T20:30:00.000Z", now)).toBe(0);
    expect(dubaiDaysFrom("broken", now)).toBeNull();
  });

  it("shows a compact time for list rows", () => {
    expect(compactTime("2026-12-09T06:41:00.000Z", now)).toBe("10:41 AM");
    expect(compactTime("2026-12-08T06:00:00.000Z", now)).toBe("Yesterday");
    expect(compactTime("2026-12-05T06:00:00.000Z", now)).toBe("Sat");
    expect(compactTime("2026-11-20T06:00:00.000Z", now)).toBe("20 Nov");
    expect(compactTime("2025-11-20T06:00:00.000Z", now)).toBe("20 Nov 2025");
    expect(compactTime(null, now)).toBe("");
  });

  it("knows when a follow-up is overdue, due today or later", () => {
    expect(followUpState("2026-12-09T09:00:00.000Z", now)).toBe("overdue");
    expect(followUpState("2026-12-09T15:00:00.000Z", now)).toBe("today");
    expect(followUpState("2026-12-10T05:00:00.000Z", now)).toBe("upcoming");
    expect(followUpState(null, now)).toBeNull();
  });
});

describe("lead requests", () => {
  it("encodes every value so the API client accepts the path", () => {
    expect(queryString({ search: "o'neil (jr)! & co", empty: "", none: null, page: 2 })).toBe("search=o%27neil%20%28jr%29%21%20%26%20co&page=2");
    expect(leadListPath({ ...NO_LEAD_FILTERS, search: "o'neil (jr)" }, 1)).toMatch(/^\/api\/[A-Za-z0-9/_\-.?=&%]*$/);
  });

  it("asks for today's leads with the web's date range, and any page size the server allows", () => {
    expect(leadListPath({ ...NO_LEAD_FILTERS, createdToday: true }, 1, 10)).toBe("/api/mobile/leads?page=1&pageSize=10&range=TODAY&sort=CREATED_DESC");
  });

  it("asks for the web list's filters, and sorts overdue leads by follow-up", () => {
    expect(leadListPath(NO_LEAD_FILTERS, 1)).toBe("/api/mobile/leads?page=1&pageSize=25&sort=CREATED_DESC");
    expect(leadListPath({ search: " Omar ", status: "QUALIFIED", assignedTo: "member-1", overdue: true, createdToday: false }, 3)).toBe(
      "/api/mobile/leads?page=3&pageSize=25&search=Omar&status=QUALIFIED&assignedMembershipId=member-1&followUp=OVERDUE&sort=FOLLOW_UP_ASC",
    );
  });

  it("only sends real lead IDs to the server", () => {
    expect(isLeadId("33333333-3333-4333-8333-333333333333")).toBe(true);
    expect(isLeadId("33333333333343338333333333333333")).toBe(true);
    expect(isLeadId("../me")).toBe(false);
    expect(isLeadId(undefined)).toBe(false);
  });
});

describe("follow-up presets", () => {
  it("offers later today on the hour, then 10 AM Dubai tomorrow, in 3 days and next week", () => {
    const presets = followUpPresets(now); // 2:00 PM in Dubai
    expect(presets.map(preset => preset.key)).toEqual(["LATER_TODAY", "TOMORROW", "IN_3_DAYS", "NEXT_WEEK"]);
    expect(presets.map(preset => preset.at)).toEqual([
      "2026-12-09T11:00:00.000Z", // 3:00 PM Dubai
      "2026-12-10T06:00:00.000Z", // 10:00 AM Dubai
      "2026-12-12T06:00:00.000Z",
      "2026-12-16T06:00:00.000Z",
    ]);
    expect(presets[1]?.when).toBe("10 Dec, 10:00 AM");
  });

  it("drops later today in the evening, and counts days from the Dubai date after midnight", () => {
    // 9:30 PM on 9 Dec in Dubai.
    expect(followUpPresets(new Date("2026-12-09T17:30:00.000Z")).map(preset => preset.key)).toEqual(["TOMORROW", "IN_3_DAYS", "NEXT_WEEK"]);
    // 12:30 AM on 10 Dec in Dubai (still 9 Dec in UTC): tomorrow is 11 Dec.
    expect(followUpPresets(new Date("2026-12-09T20:30:00.000Z")).find(preset => preset.key === "TOMORROW")?.at).toBe("2026-12-11T06:00:00.000Z");
  });
});

describe("custom follow-up times", () => {
  it("lists Dubai days from today, with weekday and date after tomorrow", () => {
    const days = followUpDays(now, 5);
    expect(days.map(day => day.label)).toEqual(["Today", "Tomorrow", "Fri 11 Dec", "Sat 12 Dec", "Sun 13 Dec"]);
  });

  it("offers half hours from 7 AM to 10 PM", () => {
    expect(FOLLOW_UP_TIMES[0]).toEqual({ minutes: 420, label: "7:00 AM" });
    expect(FOLLOW_UP_TIMES.find(time => time.minutes === 750)?.label).toBe("12:30 PM");
    expect(FOLLOW_UP_TIMES.at(-1)).toEqual({ minutes: 1320, label: "10:00 PM" });
  });

  it("turns a Dubai day and time into the instant the server stores", () => {
    expect(dubaiDateTime(1, 10 * 60, now)).toBe("2026-12-10T06:00:00.000Z");
    expect(dubaiDateTime(0, 21 * 60 + 30, now)).toBe("2026-12-09T17:30:00.000Z");
  });

  it("produces what the web's follow-up schema accepts", () => {
    const leadId = "33333333-3333-4333-8333-333333333333";
    const dueAt = dubaiDateTime(2, 9 * 60);
    expect(createFollowUpSchema.safeParse({ leadId, title: "Call back", dueAt }).success).toBe(true);
    expect(createFollowUpSchema.safeParse({ leadId, title: "Call back", dueAt: "2020-01-01T06:00:00.000Z" }).success).toBe(false);
    expect(createFollowUpSchema.safeParse({ leadId, title: " ", dueAt }).success).toBe(false);
  });
});
