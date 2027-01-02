import { DEAL_STAGE_LABELS, DEAL_STATUS_LABELS, DEAL_TYPE_LABELS } from "@estateos/shared/deals";
import { dealAmount, type MobileDeal } from "@estateos/shared/mobile";
import { router } from "expo-router";

import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";

export const openDeal = (dealId: string) => router.push({ pathname: "/deal/[dealId]", params: { dealId } });

/** Where a deal stands, in two words: its stage while open, then how it ended. */
export function dealState(deal: Pick<MobileDeal, "status" | "stage" | "winRequested">) {
  if (deal.status !== "OPEN") return { text: DEAL_STATUS_LABELS[deal.status], color: deal.status === "WON" ? "successText" as const : "secondaryLabel" as const };
  return deal.winRequested ? { text: "Needs approval", color: "warningText" as const } : { text: DEAL_STAGE_LABELS[deal.stage], color: "tint" as const };
}

/**
 * One deal. The price leads the small print, because a long property name can fill the rest.
 * `on`: the record whose page it is on, which the row need not name again.
 */
export function DealRow({ deal, on }: { deal: MobileDeal; on?: "lead" | "property" }) {
  const state = dealState(deal);
  // "DEMO-P-030 · Unit 1204, Marisol": on a lead the reference names the row, the rest goes under it.
  const [reference = "", ...place] = deal.property.split(" · ");
  const title = on === "lead" ? reference : deal.client;
  const lines = [
    `${dealAmount(deal)} · ${on === "lead" ? deal.reference : deal.agent}`,
    on === "lead" ? [...place, DEAL_TYPE_LABELS[deal.type]].join(" · ") : on === "property" ? `${DEAL_TYPE_LABELS[deal.type]} · ${deal.reference}` : deal.property,
  ];
  return (
    <ListRow
      title={title}
      titleWeight="600"
      subtitle={lines.join("\n")}
      subtitleVariant="footnote"
      subtitleLines={3}
      accessibilityLabel={[title, state.text, ...lines].join(", ")}
      trailing={<Text variant="footnote" weight="600" color={state.color}>{state.text}</Text>}
      onPress={() => openDeal(deal.id)}
    />
  );
}
