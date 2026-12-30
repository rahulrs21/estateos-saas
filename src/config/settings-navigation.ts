/** The Settings menu. Kept free of React and icons, so its rules can be tested on their own. */
export interface SettingsItem {
  id: "company" | "team" | "commission" | "lead-distribution" | "lead-forms" | "meta-lead-ads" | "integrations" | "property-portals" | "inbox" | "calling" | "ai-content";
  title: string;
  href: string;
  /** Only owners and administrators can open it. The page itself checks this again on the server. */
  adminOnly: boolean;
  /** Opens a page outside Settings. */
  elsewhere?: boolean;
}
export interface SettingsGroup { label: string; items: SettingsItem[] }

export const settingsGroups: SettingsGroup[] = [
  { label: "Company", items: [
    { id: "company", title: "Company profile", href: "/settings/company", adminOnly: false },
    { id: "team", title: "Team", href: "/settings/team", adminOnly: true },
    { id: "commission", title: "Commission", href: "/settings/commission", adminOnly: true },
  ] },
  { label: "Leads", items: [
    { id: "lead-distribution", title: "Lead distribution", href: "/settings/lead-distribution", adminOnly: true },
    { id: "lead-forms", title: "Website lead forms", href: "/settings/lead-forms", adminOnly: true },
    { id: "meta-lead-ads", title: "Meta Lead Ads", href: "/settings/meta-lead-ads", adminOnly: true },
  ] },
  { label: "Channels and apps", items: [
    { id: "integrations", title: "Integrations", href: "/settings/integrations", adminOnly: true },
    { id: "property-portals", title: "Property portals", href: "/settings/property-portals", adminOnly: true },
    { id: "inbox", title: "Inbox", href: "/inbox/settings", adminOnly: false, elsewhere: true },
    { id: "calling", title: "Calling", href: "/communications/settings", adminOnly: false, elsewhere: true },
  ] },
  { label: "AI", items: [
    { id: "ai-content", title: "AI content", href: "/settings/ai-content", adminOnly: false },
  ] },
];

/** The groups a role can use; a group without items is left out. */
export function settingsGroupsFor(role: string | null | undefined): SettingsGroup[] {
  const admin = role === "OWNER" || role === "ADMIN";
  return settingsGroups.map(group => ({ ...group, items: group.items.filter(item => admin || !item.adminOnly) })).filter(group => group.items.length > 0);
}

/** The Settings page a path belongs to, including the pages under it. */
export function settingsItemAt(pathname: string): SettingsItem | null {
  return settingsGroups.flatMap(group => group.items).find(item => pathname === item.href || pathname.startsWith(`${item.href}/`)) ?? null;
}
