import { parseMarkdown, type Block, type Inline } from "@estateos/shared/ai";
import { router } from "expo-router";
import { Fragment, useMemo, type ReactNode } from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";

import { Text } from "@/components/ui/text";
import { useColors } from "@/theme";

const LEAD_LINK = /^\/leads\/([0-9a-f-]{36})$/;
const PROPERTY_LINK = /^\/properties\/([0-9a-f-]{36})$/;

/** Where a link in an answer goes: leads and properties open in the app, https in the browser; other web pages stay text. */
export function linkAction(href: string, external: boolean): (() => void) | null {
  if (external) return () => { void Linking.openURL(href); };
  const lead = LEAD_LINK.exec(href);
  if (lead) return () => router.navigate({ pathname: "/lead/[leadId]", params: { leadId: lead[1]! } });
  const property = PROPERTY_LINK.exec(href);
  if (property) return () => router.navigate({ pathname: "/property/[propertyId]", params: { propertyId: property[1]! } });
  return null;
}

function Inlines({ nodes }: { nodes: Inline[] }): ReactNode {
  const colors = useColors();
  return nodes.map((node, index) => {
    switch (node.type) {
      case "text": return <Fragment key={index}>{node.text}</Fragment>;
      case "strong": return <Text key={index} weight="700"><Inlines nodes={node.children} /></Text>;
      case "em": return <Text key={index} style={styles.em}><Inlines nodes={node.children} /></Text>;
      case "code": return <Text key={index} style={[styles.code, { backgroundColor: colors.fill }]}>{node.text}</Text>;
      case "link": {
        const action = linkAction(node.href, node.external);
        if (!action) return <Fragment key={index}><Inlines nodes={node.children} /></Fragment>;
        return <Text key={index} color="tint" weight="600" accessibilityRole="link" onPress={action} suppressHighlighting={false}><Inlines nodes={node.children} /></Text>;
      }
      default: return null;
    }
  });
}

function BlockView({ block }: { block: Block }) {
  const colors = useColors();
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
              <Text color="secondaryLabel" style={styles.bullet}>{block.ordered ? `${block.start + index}.` : "•"}</Text>
              <Text selectable style={styles.listText}><Inlines nodes={item} /></Text>
            </View>
          ))}
        </View>
      );
    case "code":
      return (
        <ScrollView horizontal style={[styles.codeBlock, { backgroundColor: colors.fill }]}>
          <Text selectable style={styles.mono}>{block.text}</Text>
        </ScrollView>
      );
    case "quote":
      return (
        <View style={[styles.quote, { borderStartColor: colors.tint }]}>
          {block.children.map((line, index) => <Text key={index} color="secondaryLabel" selectable><Inlines nodes={line} /></Text>)}
        </View>
      );
    case "table":
      return (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={[styles.table, { borderColor: colors.separator }]}>
            <View style={[styles.row, { backgroundColor: colors.fill }]}>
              {block.header.map((cell, index) => <Text key={index} variant="footnote" weight="700" style={styles.cell}><Inlines nodes={cell} /></Text>)}
            </View>
            {block.rows.map((row, rowIndex) => (
              <View key={rowIndex} style={[styles.row, { borderTopColor: colors.separator, borderTopWidth: StyleSheet.hairlineWidth }]}>
                {row.map((cell, index) => <Text key={index} variant="footnote" style={styles.cell} selectable><Inlines nodes={cell} /></Text>)}
              </View>
            ))}
          </View>
        </ScrollView>
      );
    case "rule":
      return <View style={[styles.rule, { backgroundColor: colors.separator }]} />;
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
  blocks: { gap: 10 },
  em: { fontStyle: "italic" },
  code: { fontFamily: "monospace", fontSize: 13 },
  mono: { fontFamily: "monospace", fontSize: 13 },
  list: { gap: 4 },
  listItem: { flexDirection: "row", gap: 8 },
  bullet: { minWidth: 18 },
  listText: { flex: 1 },
  codeBlock: { borderRadius: 10, padding: 12 },
  quote: { borderStartWidth: 3, paddingStart: 12, gap: 2 },
  table: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, overflow: "hidden" },
  row: { flexDirection: "row" },
  cell: { width: 140, padding: 8 },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: 4 },
});
