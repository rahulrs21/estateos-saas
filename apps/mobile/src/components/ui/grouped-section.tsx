import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { cardEdge, useColors } from "@/theme";
import { hairline, radius, separatorInset, space } from "@/theme/tokens";

import { Text } from "./text";

/** A hairline that starts where the row's text starts. */
export function Separator({ inset = separatorInset.plain }: { inset?: number }) {
  const colors = useColors();
  return <View testID="separator" style={{ height: hairline, marginLeft: inset, backgroundColor: colors.separator }} />;
}

export interface GroupedSectionProps {
  /** Shown UPPERCASE above the group ("PIPELINE"). */
  header?: string;
  /** Small print under the group. */
  footer?: string;
  /** Where separators start: 16 plain, 59 after an icon tile, 68 after a 40 pt avatar. */
  separatorInset?: number;
  /** The group's own padding, for content that is not a list of rows (the AI card). */
  contentStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** An inset grouped list: white, rounded 12, hairlines between its rows. */
export function GroupedSection({ header, footer, separatorInset: inset = separatorInset.plain, contentStyle, children }: GroupedSectionProps) {
  const colors = useColors();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={styles.section}>
      {header ? <Text variant="sectionHeader" color="secondaryLabel" accessibilityRole="header" style={styles.inset}>{header}</Text> : null}
      <View style={[styles.group, { backgroundColor: colors.surface }, cardEdge(colors, null), contentStyle]}>
        {rows.map((row, index) => (
          <Fragment key={row.key ?? index}>
            {index > 0 ? <Separator inset={inset} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
      {footer ? <Text variant="footnote" color="secondaryLabel" style={styles.inset}>{footer}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.headerGap },
  inset: { marginHorizontal: space.rowHorizontal },
  group: { borderRadius: radius.group, borderCurve: "continuous", overflow: "hidden" },
});
