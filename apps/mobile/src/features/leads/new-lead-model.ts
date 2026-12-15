import { initialLeadFormValues, type MobileLeadForm, type MobileLeadFormValues } from "@estateos/shared/mobile";

/*
 * The New Lead sheet (08 New Lead in DESIGN_SPEC.md). Its fields map onto the web's lead form, and
 * leadFormRequest (shared with the web) builds and checks the request. Pure, so tests cover it.
 */

/** The country codes offered by "+971 ⌄", UAE first. */
export const COUNTRY_CODES = [
  { code: "+971", label: "United Arab Emirates +971" },
  { code: "+966", label: "Saudi Arabia +966" },
  { code: "+974", label: "Qatar +974" },
  { code: "+965", label: "Kuwait +965" },
  { code: "+973", label: "Bahrain +973" },
  { code: "+968", label: "Oman +968" },
  { code: "+44", label: "United Kingdom +44" },
  { code: "+91", label: "India +91" },
  { code: "+7", label: "Russia +7" },
  { code: "+1", label: "United States +1" },
] as const;

export const PROPERTY_TYPES = ["Apartment", "Villa", "Townhouse", "Penthouse", "Office", "Retail", "Land"] as const;

export interface BudgetRange { label: string; min: number | null; max: number | null }

/** Sale prices, or yearly rents for Rent: "AED 2M – 3M". */
export function budgetRanges(transaction: "BUY" | "RENT"): BudgetRange[] {
  return transaction === "RENT"
    ? [
      { label: "Up to AED 50K", min: null, max: 50_000 },
      { label: "AED 50K – 100K", min: 50_000, max: 100_000 },
      { label: "AED 100K – 200K", min: 100_000, max: 200_000 },
      { label: "AED 200K – 400K", min: 200_000, max: 400_000 },
      { label: "Over AED 400K", min: 400_000, max: null },
    ]
    : [
      { label: "Up to AED 1M", min: null, max: 1_000_000 },
      { label: "AED 1M – 2M", min: 1_000_000, max: 2_000_000 },
      { label: "AED 2M – 3M", min: 2_000_000, max: 3_000_000 },
      { label: "AED 3M – 5M", min: 3_000_000, max: 5_000_000 },
      { label: "AED 5M – 10M", min: 5_000_000, max: 10_000_000 },
      { label: "Over AED 10M", min: 10_000_000, max: null },
    ];
}

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const DUBAI_OFFSET_MS = 4 * HOUR_MS;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const dubaiDay = (now: Date) => Math.floor((now.getTime() + DUBAI_OFFSET_MS) / DAY_MS);

/** "16 Dec 2026" for a Dubai day number. */
export function reminderDateLabel(day: number) {
  const date = new Date(day * DAY_MS);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** The next seven Dubai days, for the date pill: "Today", "Tomorrow", then "Thu 17 Dec". */
export function reminderDays(now: Date) {
  const today = dubaiDay(now);
  return Array.from({ length: 7 }, (_, index) => {
    const day = today + index;
    const date = new Date(day * DAY_MS);
    const name = index === 0 ? "Today" : index === 1 ? "Tomorrow" : `${DOW[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
    return { day, label: name };
  });
}

/** Whole hours from 8 AM to 8 PM, for the time pill: "10:00 AM". */
export const REMINDER_HOURS = Array.from({ length: 13 }, (_, index) => {
  const hour = 8 + index;
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return { hour, label: `${twelve}:00 ${hour < 12 ? "AM" : "PM"}` };
});

export const hourLabel = (hour: number) => REMINDER_HOURS.find(option => option.hour === hour)?.label ?? `${hour}:00`;

/** The instant of a Dubai day and hour, as ISO (Dubai has no daylight saving). */
export function reminderIso(day: number, hour: number) {
  return new Date(day * DAY_MS + hour * HOUR_MS - DUBAI_OFFSET_MS).toISOString();
}

/** The default reminder: tomorrow at 10 AM in Dubai, as in the design. */
export const defaultReminder = (now: Date) => ({ day: dubaiDay(now) + 1, hour: 10 });

/** "Huda Al Kaabi" → "Huda" and "Al Kaabi" (a lead from a conversation arrives with one name). */
export function splitName(name: string | null | undefined) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

/** "+971 50 123 4567"; a number typed with its own "+" keeps it. */
export function joinPhone(code: string, number: string) {
  const typed = number.trim();
  if (!typed) return "";
  return typed.startsWith("+") ? typed : `${code} ${typed.replace(/^0+/, "")}`;
}

export interface NewLeadState {
  first: string;
  last: string;
  code: string;
  mobile: string;
  email: string;
  transaction: "BUY" | "RENT";
  propertyType: string;
  budget: BudgetRange | null;
  area: string;
  assignee: string;
  followUp: boolean;
  remind: { day: number; hour: number };
}

/** The web lead form's values from the sheet: the rest keep the web's defaults (manual source, normal priority). */
export function newLeadValues(form: MobileLeadForm, state: NewLeadState): MobileLeadFormValues {
  return {
    ...initialLeadFormValues(form),
    fullName: `${state.first.trim()} ${state.last.trim()}`.trim(),
    phone: joinPhone(state.code, state.mobile),
    email: state.email.trim(),
    transactionType: state.transaction,
    propertyType: state.propertyType,
    budgetMin: state.budget?.min != null ? String(state.budget.min) : "",
    budgetMax: state.budget?.max != null ? String(state.budget.max) : "",
    preferredLocation: state.area.trim(),
    assignedMembershipId: state.assignee,
    initialFollowUpAt: state.followUp ? reminderIso(state.remind.day, state.remind.hour) : null,
  };
}
