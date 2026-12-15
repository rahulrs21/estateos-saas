import type { LeadStatus } from "@estateos/shared/leads";

export type DemoLeadRow = {
  id: string;
  initials: string;
  name: string;
  subtitle: string;
  status: LeadStatus;
  stage: string;
  urgent: boolean;
};

export const demoLeadSegments = ["All 67", "New 30", "Qualified 9", "Won 2"] as const;

export const demoLeadSections: { title: string; leads: DemoLeadRow[] }[] = [
  {
    title: "DECEMBER",
    leads: [
      { id: "rahul", initials: "R", name: "Rahul", subtitle: "Up to AED 5M · Meta lead ad", status: "NEW", stage: "New", urgent: false },
    ],
  },
  {
    title: "NOVEMBER",
    leads: [
      { id: "huda", initials: "HA", name: "Huda Al Kaabi", subtitle: "AED 2.25M – 3.23M · Yas Island", status: "VIEWING_COMPLETED", stage: "Viewed", urgent: true },
      { id: "faisal", initials: "FA", name: "Faisal Al Otaibi", subtitle: "AED 1.45M – 2.09M", status: "CONTACTED", stage: "Contacted", urgent: false },
      { id: "emma", initials: "EJ", name: "Emma Johansson", subtitle: "AED 604K – 868K", status: "VIEWING_SCHEDULED", stage: "Viewing", urgent: false },
      { id: "ravi", initials: "RI", name: "Ravi Iyer", subtitle: "AED 1.63M – 2.34M", status: "WON", stage: "Won", urgent: false },
      { id: "karim", initials: "KM", name: "Karim Mansour", subtitle: "AED 6.26M – 9.01M", status: "LOST", stage: "Lost", urgent: false },
    ],
  },
];

/** Lead detail's pipeline, in order; Huda starts at Viewing Completed. */
export const demoPipeline = ["New", "Contacted", "Qualified", "Viewing Scheduled", "Viewing Completed", "Negotiation", "Won"] as const;

export const demoLeadDetail = {
  initials: "HA",
  name: "Huda Al Kaabi",
  stageIndex: 4,
  urgent: true,
  contact: { mobile: "+44 7700 900047", email: "huda.alkaabi.demo@example.net", nationality: "Emirati", language: "Arabic" },
  requirements: [
    { label: "Budget", value: "AED 2.25M – 3.23M" },
    { label: "Looking for", value: "3-bed townhouse" },
    { label: "Transaction", value: "Buy" },
    { label: "Location", value: "Yas Island" },
    { label: "Agent", value: "Unassigned" },
  ],
  ai: {
    title: "Suggested next step",
    score: "Score 70/100",
    text: "She wants a second viewing with family. Send her Marisol Yas Gardens C1-33 and offer two weekend slots.",
  },
  bestMatch: {
    header: "BEST MATCH · 1 OF 22 AVAILABLE",
    price: "AED 2,810,000",
    title: "Marisol Yas Gardens · C1-33",
    reason: "In budget · Yas Island · 3 beds",
  },
  activity: [
    { id: "a1", title: "Moved to Viewing Completed", meta: "7 Dec, 10:44 · Rahul DXB" },
    { id: "a2", title: "Follow-up done: Confirm budget", meta: "4 Dec, 17:28 · Rahul DXB" },
    { id: "a3", title: "“Interested in a second viewing with family.”", meta: "Note · 17 Nov, 11:57 · Rahul DXB" },
  ],
  footer: "Lead created 17 Nov 2026 · Added by hand",
} as const;

export const demoNewLead = {
  countryCode: "+971",
  deal: ["Buy", "Rent"] as const,
  propertyType: "Townhouse",
  budget: "AED 2M – 3M",
  area: "Yas Island",
  assignTo: "Bany Cart",
  remindDate: "16 Dec 2026",
  remindTime: "10:00",
  footer: "The lead lands in Leads as New. EstateOS AI scores it once the details are in.",
} as const;
