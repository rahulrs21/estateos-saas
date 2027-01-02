import type { BookingState } from "./booking";
import type { CalendarEntry, CalendarView, WorkingWeek } from "./model";

export interface CalendarPerson { id: string; name: string; you: boolean }
export interface CalendarTask { id: string; title: string; due: string; detail: string | null; href: string }
export interface CalendarData {
  organizationId: string;
  view: CalendarView;
  date: string;
  today: string;
  me: string;
  /** Owners, administrators and agents book viewings; managers don't. */
  canBook: boolean;
  administers: boolean;
  members: CalendarPerson[];
  /** The people shown, in the order of the page. */
  people: CalendarPerson[];
  hours: Record<string, WorkingWeek>;
  myHours: WorkingWeek;
  entries: CalendarEntry[];
  /** Booking requests waiting for this person. */
  requests: BookingView[];
  tasks: CalendarTask[];
  /** There was more than one page can hold, so some appointments are missing. */
  full: boolean;
}

/** A booking link as its agent or an administrator sees it. */
export interface BookingView {
  id: string; leadId: string; client: string; propertyId: string; property: string; agentId: string; agent: string; minutes: number;
  /** Null once it expired. */
  link: string | null; expiresAt: string; step: BookingState["step"]; time: number | null; booked: number | null;
  clientNote: string | null; agentNote: string | null; updatedAt: string;
  /** Messages for the agent to send; EstateOS never sends them by itself. */
  invite: string | null; confirmation: string | null;
}
/** What the client's page receives, and nothing more. */
export interface PublicBooking extends BookingState {
  company: string; agent: string; title: string; place: string; minutes: number; note: string | null; times: number[];
  /** The words of the reminder agreement; null when there is nothing to ask. */
  reminderText: string | null;
}
