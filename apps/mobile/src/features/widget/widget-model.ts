import type { MobileDashboard } from "@estateos/shared/mobile";
import { formatDubaiTime } from "@estateos/shared/leads";

import { colors } from "@/theme/tokens";

/*
 * What the Today widget on the home screen shows. Anyone who picks up the phone can read it, so it
 * holds counts only: never a lead's name, a phone number or a task's title. With the app lock on,
 * the counts stay away as well. Pure, so tests cover it without a phone.
 */

export interface WidgetFigure { label: string; value: string; alert: boolean }

type WidgetColors = Record<"surface" | "label" | "secondary" | "alert" | "button" | "onButton" | "tint" | "tintFill", string>;

/** Everything the layout needs: it runs on its own, outside the app, and can import nothing. */
export type TodayWidgetProps = {
  title: string;
  /** "24 Dec, 9:41 AM": the figures change only when the app has been open, so they carry their time. */
  asOf: string;
  /** Said in place of the figures. */
  message: string;
  figures: WidgetFigure[];
  links: { today: string; agenda: string; newLead: string; askAi: string };
  light: WidgetColors;
  dark: WidgetColors;
};

const widgetColors = (scheme: "light" | "dark"): WidgetColors => {
  const c = colors[scheme];
  return { surface: c.surface, label: c.label, secondary: c.secondaryLabel, alert: c.overdueText, button: c.tint, onButton: c.onTint, tint: c.tint, tintFill: c.circleFill };
};

const DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dubai", day: "numeric", month: "short" });

const base = (scheme: string) => ({
  links: { today: `${scheme}://`, agenda: `${scheme}://agenda`, newLead: `${scheme}://new-lead`, askAi: `${scheme}://ask-ai` },
  light: widgetColors("light"),
  dark: widgetColors("dark"),
});

/** Signed out, no company, or nothing loaded yet: no trace of the last member's work. */
export const emptyWidget = (scheme: string): TodayWidgetProps => ({ ...base(scheme), title: "EstateOS", asOf: "", message: "Open EstateOS to see your day.", figures: [] });

export const lockedWidget = (scheme: string): TodayWidgetProps => ({ ...base(scheme), title: "EstateOS", asOf: "", message: "App Lock is on. Open EstateOS to see your day.", figures: [] });

/** The member's tasks in figures, or null when that part of the dashboard did not load (the widget keeps its last figures). */
export function todayWidget(scheme: string, company: string, dashboard: Pick<MobileDashboard, "tasks">, loadedAt: number): TodayWidgetProps | null {
  if (dashboard.tasks.status !== "ok") return null;
  const { overdue, dueToday, dueNext7Days, truncated } = dashboard.tasks.data;
  // The server counts one page of tasks; past it, the figure is a minimum.
  const figure = (label: string, value: number, alert = false) => ({ label, value: truncated ? `${value}+` : String(value), alert });
  return {
    ...base(scheme),
    title: company,
    asOf: `${DAY.format(new Date(loadedAt))}, ${formatDubaiTime(new Date(loadedAt).toISOString())}`,
    message: "",
    figures: [figure("Overdue", overdue, overdue > 0), figure("Due Today", dueToday), figure("Next 7 Days", dueNext7Days)],
  };
}
