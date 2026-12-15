import { Placeholder } from "@/navigation/placeholder";

export default function TodayScreen() {
  return (
    <Placeholder
      name="Today"
      links={[
        { label: "New Lead", href: "/new-lead" },
        { label: "Account", href: "/account" },
        { label: "Agenda (See All)", href: "/agenda" },
      ]}
    />
  );
}
