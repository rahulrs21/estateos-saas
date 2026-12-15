export const demoAgenda = {
  month: "December",
  subtitle: "2026 · Dubai time",
  /** Mon 14 to Sun 20 December; today is Tuesday the 15th. */
  week: [
    { dow: "MON", day: 14 }, { dow: "TUE", day: 15 }, { dow: "WED", day: 16 }, { dow: "THU", day: 17 },
    { dow: "FRI", day: 18 }, { dow: "SAT", day: 19 }, { dow: "SUN", day: 20 },
  ],
  todayIndex: 1,
  overdue: [
    { id: "o1", title: "Share new listings", subtitle: "Follow-up with Lukas Brandt", due: "Sun 29 Nov, 17:30" },
  ],
  empty: { title: "No Events", message: "Huda Al Kaabi asked for a second viewing.", action: "Book a Viewing" },
  completed: [
    { id: "c1", title: "Confirm budget", subtitle: "Huda Al Kaabi · done 4 Dec" },
  ],
} as const;
