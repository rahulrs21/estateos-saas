import type { MobileTask } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import AgendaScreen from "@/app/(app)/agenda";

import { agendaSections, completedSubtitle, dayTitle, dueDateTime, monthHeading, sameWeekdayIn, todayNumber, weekDays } from "./agenda-model";

const mockPush = jest.fn();
const mockComplete = jest.fn();
let mockTasks: { data?: { tasks: MobileTask[] }; isPending: boolean; isError: boolean; error: unknown; refetch: jest.Mock };

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({ router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() }, useFocusEffect: () => undefined }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "AGENT" } }) }));
jest.mock("@/api/tasks", () => ({ useTasks: () => mockTasks, useCompleteTask: () => ({ mutate: mockComplete }) }));

const now = new Date("2026-12-15T06:00:00.000Z"); // 10 AM, Tuesday 15 December 2026 in Dubai
const lead = "33333333-3333-4333-8333-333333333333";
const task = (overrides: Partial<MobileTask>): MobileTask => ({
  kind: "FOLLOW_UP", id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", title: "Share new listings", dueAt: "2026-11-29T13:30:00.000Z",
  leadId: lead, leadName: "Lukas Brandt", listing: null, queue: false, fromWorkflow: false, ...overrides,
});
const viewing = task({ id: "b", title: "Second viewing", leadName: "Huda Al Kaabi", dueAt: "2026-12-16T07:00:00.000Z" });

describe("Agenda model", () => {
  it("lays out this week Monday to Sunday in Dubai, with today marked", () => {
    const week = weekDays(now);
    expect(week.map(day => `${day.dow} ${day.date}`)).toEqual(["MON 14", "TUE 15", "WED 16", "THU 17", "FRI 18", "SAT 19", "SUN 20"]);
    expect(week.filter(day => day.isToday).map(day => day.label)).toEqual(["Tuesday 15 December"]);
    // 9 PM UTC on Sunday is already Monday in Dubai: a new week.
    expect(weekDays(new Date("2026-12-20T21:00:00.000Z"))[0]?.date).toBe(21);
    expect(weekDays(now, 1)[0]?.date).toBe(21);
  });

  it("names the month, the day and the due time as the design does", () => {
    expect(monthHeading(todayNumber(now))).toEqual({ title: "December", subtitle: "2026 · Dubai time" });
    expect(dayTitle(todayNumber(now), now)).toBe("Today");
    expect(dayTitle(todayNumber(now) + 1, now)).toBe("Wednesday 16");
    expect(dueDateTime("2026-11-29T13:30:00.000Z")).toBe("Sun 29 Nov, 5:30 PM");
  });

  it("keeps the weekday when the strip moves to another week", () => {
    const wednesday = todayNumber(now) + 1;
    expect(weekDays(now, 2).find(day => day.day === sameWeekdayIn(2, wednesday, now))?.dow).toBe("WED");
    expect(sameWeekdayIn(0, wednesday + 14, now)).toBe(wednesday);
  });

  it("puts overdue tasks first and the chosen day's tasks under it", () => {
    const sections = agendaSections([task({}), viewing], todayNumber(now) + 1, now);
    expect(sections.overdue.map(row => [row.title, row.subtitle, row.when])).toEqual([["Share new listings", "Follow-up with Lukas Brandt", "Sun 29 Nov, 5:30 PM"]]);
    expect(sections.day.map(row => [row.title, row.when])).toEqual([["Second viewing", "11:00 AM"]]);
    expect(agendaSections([viewing], todayNumber(now), now).day).toEqual([]);
    const queue = agendaSections([task({ kind: "WORK_TASK", leadId: null, leadName: null, listing: "DEMO-L-007 · Lakeside", queue: true, dueAt: "2026-12-15T10:00:00.000Z" })], todayNumber(now), now);
    expect(queue.day[0]?.subtitle).toBe("DEMO-L-007 · Lakeside · Team queue");
    expect(queue.day[0]?.href).toBeNull();
    expect(completedSubtitle(viewing, now)).toBe("Huda Al Kaabi · done 15 Dec");
  });
});

describe("Agenda screen", () => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  const renderAgenda = () => render(<SafeAreaProvider initialMetrics={metrics}><AgendaScreen /></SafeAreaProvider>);

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now });
    mockTasks = { data: { tasks: [task({}), viewing] }, isPending: false, isError: false, error: null, refetch: jest.fn() };
  });
  afterEach(() => { jest.useRealTimers(); });

  it("shows overdue tasks, and today with nothing else due", async () => {
    await renderAgenda();
    expect(screen.getByRole("header", { name: "December" })).toBeOnTheScreen();
    expect(screen.getByText("2026 · Dubai time")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Overdue" })).toBeOnTheScreen();
    expect(screen.getByText("Sun 29 Nov, 5:30 PM")).toBeOnTheScreen();
    expect(screen.getByText("No Events")).toBeOnTheScreen();
  });

  it("completes a task with its circle and lists it under Completed", async () => {
    await renderAgenda();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Mark done: Share new listings" }));
    expect(mockComplete.mock.calls[0]?.[0]).toMatchObject({ title: "Share new listings" });
    expect(screen.getByRole("header", { name: "Completed" })).toBeOnTheScreen();
    expect(screen.getByRole("checkbox", { name: "Share new listings, done" })).toBeChecked();
    // The server refused: it leaves Completed again.
    await act(async () => { mockComplete.mock.calls[0]?.[1].onError(); });
    expect(screen.queryByRole("header", { name: "Completed" })).toBeNull();
  });

  it("opens the lead from a task row", async () => {
    await renderAgenda();
    await fireEvent.press(screen.getByRole("button", { name: "Share new listings, Follow-up with Lukas Brandt, overdue since Sun 29 Nov, 5:30 PM" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/lead/[leadId]", params: { leadId: lead } });
  });

  it("offers a retry when the tasks do not load", async () => {
    mockTasks = { data: undefined, isPending: false, isError: true, error: new Error("offline"), refetch: jest.fn() };
    await renderAgenda();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockTasks.refetch).toHaveBeenCalled();
  });
});
