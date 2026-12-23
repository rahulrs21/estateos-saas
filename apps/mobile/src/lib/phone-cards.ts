import { Directory, File, Paths } from "expo-file-system";

/*
 * "Add to Calendar" and "Save to Phone Contacts": EstateOS writes a small standard file (an .ics
 * event, a .vcf contact) and opens it with the phone's own app, where the member saves it. The app
 * therefore never asks for access to the calendar or the contacts, and never reads them.
 */

/** Commas, semicolons, backslashes and line breaks are the formats' own punctuation (RFC 5545, RFC 6350). */
const escape = (value: string) => value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/([,;])/g, "\\$1");

/** Lines longer than 75 bytes continue on the next one after a space, without splitting a character. */
export function fold(line: string): string {
  const parts: string[] = [];
  let part = "", bytes = 0, limit = 75;
  for (const character of line) {
    const point = character.codePointAt(0)!;
    const width = point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
    if (bytes + width > limit) { parts.push(part); part = ""; bytes = 0; limit = 74; }
    part += character;
    bytes += width;
  }
  return [...parts, part].join("\r\n ");
}

const file = (lines: (string | null)[]) => `${lines.filter(line => line !== null).map(line => fold(line)).join("\r\n")}\r\n`;
const utc = (time: number) => new Date(time).toISOString().replace(/[-:]|\.\d{3}/g, "");

export interface CalendarEvent {
  /** Stays the same for the same event, so adding it again updates it where the calendar supports that. */
  id: string; title: string; startsAt: string; minutes: number; location?: string | null; notes?: string | null;
  /** Minutes before to be reminded. */
  reminder?: number;
}

export function calendarFile(event: CalendarEvent, now: Date = new Date()): string {
  const start = Date.parse(event.startsAt);
  return file([
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//EstateOS//Mobile//EN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${event.id}@estateos`, `DTSTAMP:${utc(now.getTime())}`, `DTSTART:${utc(start)}`, `DTEND:${utc(start + event.minutes * 60_000)}`,
    `SUMMARY:${escape(event.title)}`,
    event.location ? `LOCATION:${escape(event.location)}` : null,
    event.notes ? `DESCRIPTION:${escape(event.notes)}` : null,
    ...(event.reminder ? ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escape(event.title)}`, `TRIGGER:-PT${event.reminder}M`, "END:VALARM"] : []),
    "END:VEVENT", "END:VCALENDAR",
  ]);
}

export interface PhoneContact { name: string; phone: string | null; alternatePhone?: string | null; email: string | null }

export function contactFile(contact: PhoneContact): string {
  const words = contact.name.trim().split(/\s+/);
  const given = words[0] ?? "", family = words.slice(1).join(" ");
  return file([
    "BEGIN:VCARD", "VERSION:3.0", `N:${escape(family)};${escape(given)};;;`, `FN:${escape(contact.name.trim())}`,
    contact.phone ? `TEL;TYPE=CELL:${escape(contact.phone)}` : null,
    contact.alternatePhone ? `TEL;TYPE=VOICE:${escape(contact.alternatePhone)}` : null,
    contact.email ? `EMAIL;TYPE=INTERNET:${escape(contact.email)}` : null,
    "END:VCARD",
  ]);
}

/** One file at a time: the next one replaces it, so customers' details do not pile up in the cache. */
async function openWithPhone(name: string, content: string, mimeType: string, title: string) {
  const folder = new Directory(Paths.cache, "phone-cards");
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true, idempotent: true });
  const target = new File(folder, name);
  target.create({ overwrite: true });
  await target.write(content);
  await File.preview(target, { title, mimeType });
}

export const addToCalendar = (event: CalendarEvent) => openWithPhone("event.ics", calendarFile(event), "text/calendar", event.title);
export const saveToContacts = (contact: PhoneContact) => openWithPhone("contact.vcf", contactFile(contact), "text/x-vcard", contact.name);
