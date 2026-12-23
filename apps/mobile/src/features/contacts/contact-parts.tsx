import type { MobileContact } from "@estateos/shared/mobile";
import { memo } from "react";
import { StyleSheet, View } from "react-native";

import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { leadRowInitials } from "@/features/leads/leads-model";
import { cardEdge, useColors, useScheme } from "@/theme";
import { radius } from "@/theme/tokens";

/** The line under a contact's name: phone and email, whichever it has ("No contact details" when neither). */
export function contactSubtitle(contact: Pick<MobileContact, "phone" | "email">): string {
  return [contact.phone, contact.email].filter(Boolean).join(" · ") || "No contact details";
}

/** A contact in the rich look: a soft card with a mint avatar, the name, phone · email and an arrow. */
export const ContactRowCard = memo(function ContactRowCard({ contact, onPress }: { contact: MobileContact; onPress: (contactId: string) => void }) {
  const colors = useColors();
  const dark = useScheme() === "dark";
  const subtitle = contactSubtitle(contact);
  return (
    <PressScale
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={[contact.name, subtitle, contact.nationality].filter(Boolean).join(", ")}
      onPress={() => onPress(contact.id)}
      style={[styles.card, { backgroundColor: colors.surface }, cardEdge(colors, dark ? null : styles.shadow)]}
    >
      <Monogram initials={leadRowInitials(contact.name)} size={46} tone="soft" />
      <View style={styles.text}>
        <Text variant="headline" numberOfLines={1}>{contact.name}</Text>
        <Text variant="subhead" color="secondaryLabel" numberOfLines={1}>{subtitle}</Text>
        {contact.nationality ? <Text variant="footnote" color="secondaryLabel" numberOfLines={1}>{contact.nationality}</Text> : null}
      </View>
      <View style={[styles.arrow, { backgroundColor: colors.circleFill }]}>
        <Glyph name="arrowRight" size={14} color={colors.tint} weight="semibold" />
      </View>
    </PressScale>
  );
});

const styles = StyleSheet.create({
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: radius.richCard, borderCurve: "continuous" },
  shadow: { shadowColor: "#102A34", shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  text: { flex: 1, minWidth: 0, gap: 1 },
  arrow: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
});
