import type { SymbolName } from "@/components/ui/glyph";
import type { TileColor } from "@/theme/tokens";

export const demoToday = {
  eyebrow: "TUESDAY, 15 DECEMBER",
  initials: "RD",
  newLeads: {
    total: 67,
    perDay: "2.2 per day",
    range: "Last 30 days",
    /** One count per day, 16 Nov to 15 Dec 2026. */
    daily: [0, 50, 0, 0, 0, 0, 0, 1, 2, 6, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3, 0, 0, 0, 0, 0, 0, 0],
    startLabel: "16 Nov",
    bestDayLabel: "Best day: 17 Nov, 50 leads",
    endLabel: "15 Dec",
  },
  won: { value: 2, caption: "3% win rate" },
  negotiating: { value: 3, caption: "4.5% of leads" },
  upNext: [
    { id: "t1", title: "Share new listings", subtitle: "Lukas Brandt · 15 days overdue", overdue: true, tile: "red" as TileColor, icon: "clock" as SymbolName },
    { id: "t2", title: "Book a second viewing", subtitle: "Huda Al Kaabi · Yas Gardens", overdue: false, tile: "purple" as TileColor, icon: "calendar" as SymbolName },
    { id: "t3", title: "Assign 62 new leads", subtitle: "Unassigned in the last 30 days", overdue: false, tile: "blue" as TileColor, icon: "personAdd" as SymbolName },
  ],
} as const;
