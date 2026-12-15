import type { SymbolName } from "@/components/ui/glyph";
import type { TileColor } from "@/theme/tokens";

export const demoAccount = {
  initials: "RD",
  name: "Rahul DXB",
  subtitle: "Owner · Profile, phone line, notifications",
  workspace: "Demo Realty",
  rows: [
    { id: "contacts", label: "Contacts", tile: "gray", icon: "contacts", value: null },
    { id: "agents", label: "Agents", tile: "blue", icon: "peopleFill", value: null },
    { id: "projects", label: "Projects & Developers", tile: "orange", icon: "buildingFill", value: null },
    { id: "tasks", label: "Tasks", tile: "red", icon: "checkmark", value: "1" },
    { id: "calls", label: "Calls", tile: "green", icon: "phone", value: "08:00–21:00" },
    { id: "reports", label: "Reports", tile: "purple", icon: "chart", value: null },
    { id: "approvals", label: "Approvals", tile: "indigo", icon: "shield", value: "None" },
  ] satisfies { id: string; label: string; tile: TileColor; icon: SymbolName; value: string | null }[],
  signOut: "Sign Out",
  footer: "Websites, landing pages, automations and finance are on the EstateOS web app.",
} as const;
