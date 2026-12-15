import type { MobileLeadSummary } from "@estateos/shared/mobile";
import { memo } from "react";
import { StyleSheet, View } from "react-native";

import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { Separator } from "@/components/ui/grouped-section";
import { ListRow } from "@/components/ui/list-row";
import { StageLabel } from "@/components/ui/stage-label";
import { useColors } from "@/theme";
import { radius, separatorInset } from "@/theme/tokens";

import { leadRowInitials, leadSubtitle } from "./leads-model";

export interface LeadListRowProps {
  lead: MobileLeadSummary;
  /** First and last rows of a month round the group's corners. */
  first: boolean;
  last: boolean;
  onPress: (leadId: string) => void;
}

/** A Leads row: avatar, name (a red flag when urgent), budget · where, stage dot and name, chevron. */
export const LeadListRow = memo(function LeadListRow({ lead, first, last, onPress }: LeadListRowProps) {
  const colors = useColors();
  const urgent = lead.priority === "URGENT";
  const subtitle = leadSubtitle(lead);
  return (
    <View style={[styles.cell, { backgroundColor: colors.surface }, first ? styles.first : null, last ? styles.last : null]}>
      <ListRow
        leading={<Monogram initials={leadRowInitials(lead.name)} />}
        title={lead.name}
        titleWeight="600"
        titleAccessory={urgent ? <Glyph name="flag" size={13} color={colors.badge} /> : undefined}
        subtitle={subtitle}
        trailing={<StageLabel status={lead.status} name={lead.stage} />}
        paddingVertical={10}
        onPress={() => onPress(lead.id)}
        accessibilityLabel={[lead.name, urgent ? "urgent" : null, subtitle, lead.stage].filter(Boolean).join(", ")}
      />
      {last ? null : <Separator inset={separatorInset.avatar} />}
    </View>
  );
});

const styles = StyleSheet.create({
  cell: { overflow: "hidden", borderCurve: "continuous" },
  first: { borderTopLeftRadius: radius.group, borderTopRightRadius: radius.group },
  last: { borderBottomLeftRadius: radius.group, borderBottomRightRadius: radius.group },
});
