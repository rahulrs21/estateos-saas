import { router, useLocalSearchParams } from "expo-router";

import { askSubject } from "@/features/copilot/ask-subject";
import { AskAiView } from "@/features/copilot/ask-ai-view";

/**
 * Ask AI about the record that was on screen (a lead, property, contact, project or the pipeline):
 * a new chat pushed over it, so Back returns there. The question is only ready to finish; nothing
 * is sent until the member sends it.
 */
export default function AskAboutScreen() {
  const { kind, name } = useLocalSearchParams<{ kind?: string; name?: string }>();
  return <AskAiView subject={askSubject(kind, name)} onBack={() => router.back()} />;
}
