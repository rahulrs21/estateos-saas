// The shared package must load in the mobile runtime, not only in the web's Node tests.
import { formatLeadDate, leadInitials, leadStatusLabels, leadStatusOptions, leadStatuses } from "@estateos/shared/leads";
import { CHANNEL_LABELS } from "@estateos/shared/inbox";
import { leadStatusDots } from "@estateos/shared/tokens";

describe("@estateos/shared in the mobile app", () => {
  it("has a label and a colour for every pipeline status", () => {
    expect([...leadStatusOptions].sort()).toEqual([...leadStatuses].sort());
    for (const status of leadStatuses) {
      expect(leadStatusLabels[status]).toBeTruthy();
      expect(leadStatusDots[status]).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it("formats dates in Dubai time on the 12-hour clock", () => {
    expect(formatLeadDate("2026-12-08T06:41:00Z", true)).toBe("8 Dec 2026, 10:41 AM");
  });

  it("runs the web's presentation helpers", () => {
    expect(leadInitials("Aisha Rahman")).toBe("AR");
    expect(CHANNEL_LABELS.WHATSAPP).toBe("WhatsApp");
  });
});
