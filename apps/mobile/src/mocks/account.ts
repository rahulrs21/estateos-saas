import type { TileColor } from "@/theme/tokens";

export const demoAccount = {
  initials: "RD",
  name: "Rahul DXB",
  subtitle: "Owner · Profile, phone line, notifications",
  workspace: "Demo Realty",
  rows: [
    { id: "contacts", label: "Contacts", tile: "gray", icon: "person.crop.rectangle.fill", value: null },
    { id: "agents", label: "Agents", tile: "blue", icon: "person.2.fill", value: null },
    { id: "projects", label: "Projects & Developers", tile: "orange", icon: "building.2.fill", value: null },
    { id: "tasks", label: "Tasks", tile: "red", icon: "checkmark", value: "1" },
    { id: "calls", label: "Calls", tile: "green", icon: "phone.fill", value: "08:00–21:00" },
    { id: "reports", label: "Reports", tile: "purple", icon: "chart.bar.fill", value: null },
    { id: "approvals", label: "Approvals", tile: "indigo", icon: "checkmark.shield.fill", value: "None" },
  ] satisfies { id: string; label: string; tile: TileColor; icon: string; value: string | null }[],
  signOut: "Sign Out",
  footer: "Websites, landing pages, automations and finance are on the EstateOS web app.",
} as const;
