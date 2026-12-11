import { parseMarkdown, type Block, type Inline } from "@estateos/shared/ai";
import { radius, spacing } from "@estateos/shared/tokens";
import { router } from "expo-router";
import { Fragment, useMemo, type ReactNode } from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";

import { Text } from "@/design/text";
import { useTheme } from "@/design/theme";

const LEAD_LINK = /^\/leads\/([0-9a-f-]{36})$/;

/** Where a link in an answer goes: a lead opens in the app, https in the browser; other web pages stay text. */
export function linkAction(href: string, external: boolean): (() => void) | null {
  if (external) return () => { void Linking.openURL(href); };
  const lead = LEAD_LINK.exec(href);
  if (lead) return () => router.navigate({ pathname: "/leads/[leadId]", params: { leadId: lead[1]! } });
  return null;
}

function Inlines({ nodes }: { nodes: Inline[] }): ReactNode {
  const { colors } = useTheme();
  return nodes.map((node, index) => {
    switch (node.type) {
      case "text": return <Fragment key={index}>{node.text}</Fragment>;
      case "strong": return <Text key={index} weight="700"><Inlines nodes={node.children} /></Text>;
      case "em": return <Text key={index} style={styles.em}><Inlines nodes={node.children} /></Text>;
      case "code": return <Text key={index} style={[styles.code, { backgroundColor: colors.muted }]}>{node.text}</Text>;
      case "link": {
        const action = linkAction(node.href, node.external);
        if (!action) return <Fragment key={index}><Inlines nodes={node.children} /></Fragment>;
        return <Text key={index} tone="primary" weight="600" accessibilityRole="link" onPress={action} suppressHighlighting={false}><Inlines nodes={node.children} /></Text>;
      }
      default: return null;
    }
  });
}

function BlockView({ block }: { block: Block }) {
  const { colors } = useTheme();
  switch (block.type) {
    case "heading":
      return <Text variant={block.level === 1 ? "title3" : "headline"} weight="800" accessibilityRole="header"><Inlines nodes={block.children} /></Text>;
    case "paragraph":
      return <Text selectable>{block.children.map((line, index) => <Fragment key={index}>{index > 0 ? "\n" : null}<Inlines nodes={line} /></Fragment>)}</Text>;
    case "list":
      return (
        <View style={styles.list}>
          {block.items.map((item, index) => (
            <View key={index} style={styles.listItem}>
              <Text tone="muted" style={styles.bullet}>{block.ordered ? `${block.start + index}.` : "•"}</Text>
              <Text selectable style={styles.listText}><Inlines nodes={item} /></Text>
            </View>
          ))}
        </View>
      );
    case "code":
      return (
        <ScrollView horizontal style={[styles.codeBlock, { backgroundColor: colors.muted }]}>
          <Text selectable style={styles.mono}>{block.text}</Text>
        </ScrollView>
      );
    case "quote":
      return (
        <View style={[styles.quote, { borderStartColor: colors.primary }]}>
          {block.children.map((line, index) => <Text key={index} tone="muted" selectable><Inlines nodes={line} /></Text>)}
        </View>
      );
    case "table":
      return (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={[styles.table, { borderColor: colors.border }]}>
            <View style={[styles.row, { backgroundColor: colors.muted }]}>
              {block.header.map((cell, index) => <Text key={index} variant="footnote" weight="700" style={styles.cell}><Inlines nodes={cell} /></Text>)}
            </View>
            {block.rows.map((row, rowIndex) => (
              <View key={rowIndex} style={[styles.row, { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
                {row.map((cell, index) => <Text key={index} variant="footnote" style={styles.cell} selectable><Inlines nodes={cell} /></Text>)}
              </View>
            ))}
          </View>
        </ScrollView>
      );
    case "rule":
      return <View style={[styles.rule, { backgroundColor: colors.border }]} />;
    default:
      return null;
  }
}

/** A Copilot answer, rendered natively from the web's own safe Markdown subset (no HTML, safe links only). */
export function MarkdownView({ source }: { source: string }) {
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  return <View style={styles.blocks}>{blocks.map((block, index) => <BlockView key={index} block={block} />)}</View>;
}

const styles = StyleSheet.create({
  blocks: { gap: spacing[2] + 2 },
  em: { fontStyle: "italic" },
  code: { fontFamily: "monospace", fontSize: 13 },
  mono: { fontFamily: "monospace", fontSize: 13 },
  list: { gap: spacing[1] },
  listItem: { flexDirection: "row", gap: spacing[2] },
  bullet: { minWidth: 18 },
  listText: { flex: 1 },
  codeBlock: { borderRadius: radius.md, padding: spacing[3] },
  quote: { borderStartWidth: 3, paddingStart: spacing[3], gap: 2 },
  table: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, overflow: "hidden" },
  row: { flexDirection: "row" },
  cell: { width: 140, padding: spacing[2] },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: spacing[1] },
});
