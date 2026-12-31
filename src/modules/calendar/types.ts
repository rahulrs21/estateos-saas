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
  tasks: CalendarTask[];
  /** There was more than one page can hold, so some appointments are missing. */
  full: boolean;
}
