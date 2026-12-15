import { useLocalSearchParams } from "expo-router";

import { Placeholder } from "@/navigation/placeholder";

export default function LeadDetailScreen() {
  const { leadId } = useLocalSearchParams<{ leadId: string }>();
  return <Placeholder name={`Lead detail (${leadId})`} header="plain" links={[{ label: "Edit", href: { pathname: "/lead-form", params: { leadId } } }]} />;
}
