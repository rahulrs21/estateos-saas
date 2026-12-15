import { useLocalSearchParams } from "expo-router";

import { Placeholder } from "@/navigation/placeholder";

export default function PropertyDetailScreen() {
  const { propertyId } = useLocalSearchParams<{ propertyId: string }>();
  return <Placeholder name={`Property (${propertyId})`} header="plain" />;
}
