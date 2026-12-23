import { calendarFile, contactFile, fold } from "./phone-cards";

const event = { id: "v1", title: "Viewing with Huda, Al Kaabi", startsAt: "2026-12-24T12:00:00.000Z", minutes: 60, notes: "DEMO-P-023; gate 2\nAsk for keys", reminder: 60 };

describe("Files for the phone's own calendar and contacts", () => {
  it("writes an event any calendar reads, with its time in UTC and a reminder", () => {
    const lines = calendarFile(event, new Date("2026-12-23T08:00:00.000Z")).split("\r\n");
    expect(lines).toEqual([
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//EstateOS//Mobile//EN", "METHOD:PUBLISH", "BEGIN:VEVENT",
      "UID:v1@estateos", "DTSTAMP:20261223T080000Z", "DTSTART:20261224T120000Z", "DTEND:20261224T130000Z",
      "SUMMARY:Viewing with Huda\\, Al Kaabi", "DESCRIPTION:DEMO-P-023\\; gate 2\\nAsk for keys",
      "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Viewing with Huda\\, Al Kaabi", "TRIGGER:-PT60M", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR", "",
    ]);
  });

  it("keeps a customer's text from adding lines of its own", () => {
    const text = calendarFile({ ...event, title: "Call\r\nATTENDEE:mailto:x@example.test" });
    expect(text.split("\r\n").some(line => line.startsWith("ATTENDEE"))).toBe(false);
    expect(contactFile({ name: "A\nTEL:1", phone: null, email: null }).split("\r\n").some(line => line.startsWith("TEL"))).toBe(false);
  });

  it("writes a contact with the parts it has", () => {
    expect(contactFile({ name: "Huda Al Kaabi", phone: "+971 50 123 4567", alternatePhone: null, email: "huda@example.test" }).split("\r\n")).toEqual([
      "BEGIN:VCARD", "VERSION:3.0", "N:Al Kaabi;Huda;;;", "FN:Huda Al Kaabi", "TEL;TYPE=CELL:+971 50 123 4567", "EMAIL;TYPE=INTERNET:huda@example.test", "END:VCARD", "",
    ]);
  });

  it("folds long lines by bytes without splitting an Arabic letter", () => {
    const line = `SUMMARY:${"هدى ".repeat(40)}`;
    const folded = fold(line);
    for (const part of folded.split("\r\n")) expect(Buffer.byteLength(part)).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });
});
