import { draftParts, type ContentLocale, type ContentType, type DraftPart, type LocaleContent } from "@estateos/shared/content";
import { StyleSheet, View } from "react-native";

import { ChipButton } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { useColors } from "@/theme";

/** One language of a draft, to read: a card for each text, each shared on its own when `onShare` is given. */
export function DraftParts({ type, locale, content, onShare }: { type: ContentType; locale: ContentLocale; content: LocaleContent; onShare?: (part: DraftPart) => void }) {
  const colors = useColors();
  const parts = draftParts(type, content);
  const direction = locale === "ar" ? styles.rtl : null;
  if (!parts.length) return <RichCard><Text variant="subhead" color="secondaryLabel">This version is empty.</Text></RichCard>;
  return parts.map(part => (
    <RichCard key={part.key} title={part.title} accessory={onShare ? <ChipButton label="Share" accessibilityLabel={`Share ${part.title}`} onPress={() => onShare(part)} /> : undefined}>
      {part.blocks.map((block, index) => (
        <View key={index} style={styles.block}>
          {block.label ? <Text variant="footnote" weight="600" color="secondaryLabel">{block.label}</Text> : null}
          {block.bullets ? block.bullets.map((item, line) => (
            <View key={line} style={[styles.line, locale === "ar" ? styles.reverse : null]}>
              <View style={[styles.dot, { backgroundColor: colors.tint }]} />
              <Text variant="body" selectable style={[styles.grow, direction]}>{item}</Text>
            </View>
          )) : <Text variant="body" selectable style={direction}>{block.text}</Text>}
        </View>
      ))}
    </RichCard>
  ));
}

const styles = StyleSheet.create({
  block: { gap: 6 },
  line: { flexDirection: "row", gap: 10 },
  reverse: { flexDirection: "row-reverse" },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 9 },
  grow: { flex: 1, minWidth: 0 },
  rtl: { writingDirection: "rtl", textAlign: "right" },
});
