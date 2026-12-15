import { appConfig } from "@/lib/app-config";
import { Placeholder, type PlaceholderLink } from "@/navigation/placeholder";

export default function TodayScreen() {
  const links: PlaceholderLink[] = [
    { label: "New Lead", href: "/new-lead" },
    { label: "Account", href: "/account" },
    { label: "Agenda (See All)", href: "/agenda" },
  ];
  // The component gallery shows demo data, so only development builds offer it.
  if (appConfig().variant === "development") links.push({ label: "Component gallery", href: "/gallery" });
  return <Placeholder name="Today" links={links} />;
}
