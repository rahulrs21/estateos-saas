import {
  activeShortlist, awaitsResult, INTEREST_LABELS, isOffered, leadPropertyTitle, viewingsForCard, viewingState,
  type LeadProperties, type LeadViewing, type ShortlistItem,
} from "@estateos/shared/mobile";
import type { UseQueryResult } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/client";
import type { useActionSheet } from "@/components/ui/action-sheet";
import { TintedButton } from "@/components/ui/buttons";
import { Glyph } from "@/components/ui/glyph";
import { ListRow } from "@/components/ui/list-row";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { PropertyPhoto } from "@/features/inventory/inventory-parts";
import { dueLabel } from "@/lib/dates";
import { useColors } from "@/theme";
import { PRESSED_OPACITY, size } from "@/theme/tokens";

import { RichCard } from "./lead-detail-rich";

/** How many rows a card shows before "Show All". */
export const ROWS_SHOWN = 3;

type Query = Pick<UseQueryResult<LeadProperties>, "data" | "isError" | "error" | "refetch">;

/** No access to inventory (managers) or an archived lead: the cards are not there at all. */
const refused = (error: unknown) => error instanceof ApiError && (error.status === 403 || error.status === 404);

/** The properties saved for this customer, what they thought of each, and "Add Property". */
export function ShortlistCard({ query, leadId, leadName, onRemove, show }: {
  query: Query; leadId: string; leadName: string; onRemove: (item: ShortlistItem) => void; show: ReturnType<typeof useActionSheet>["show"];
}) {
  const [all, setAll] = useState(false);
  if (!query.data) {
    return query.isError && !refused(query.error) ? (
      <RichCard title="Shortlist" symbol="building">
        <ListRow title="Try Again" subtitle="The shortlist did not load." subtitleVariant="footnote" titleColor="tint" accessory="none" onPress={() => { void query.refetch(); }} />
      </RichCard>
    ) : null;
  }
  const items = activeShortlist(query.data);
  const more = (item: ShortlistItem) => () => show({
    title: leadPropertyTitle(item.property),
    actions: [
      { label: "Interest and Feedback", onPress: () => router.push({ pathname: "/lead-shortlist-item", params: { leadId, propertyId: item.propertyId } }) },
      ...(isOffered(item.property) ? [{
        label: "Book Viewing",
        onPress: () => router.push({ pathname: "/book-viewing", params: { propertyId: item.propertyId, title: leadPropertyTitle(item.property), leadId, leadName } }),
      }] : []),
      { label: "Remove from Shortlist", destructive: true, onPress: () => onRemove(item) },
    ],
  });
  return (
    <RichCard title="Shortlist" symbol="building" accessory={items.length ? <Text variant="footnote" color="secondaryLabel">{String(items.length)}</Text> : null}>
      {items.length ? (all ? items : items.slice(0, ROWS_SHOWN)).map(item => <ShortlistRow key={item.propertyId} item={item} onMore={more(item)} />) : (
        <Text variant="subhead" color="secondaryLabel">No properties saved for this customer yet.</Text>
      )}
      {!all && items.length > ROWS_SHOWN ? <TintedButton title={`Show All ${items.length}`} size="inline" onPress={() => setAll(true)} /> : null}
      <TintedButton title="Add Property" size="inline" onPress={() => router.push({ pathname: "/lead-shortlist-add", params: { leadId } })} />
    </RichCard>
  );
}

function ShortlistRow({ item, onMore }: { item: ShortlistItem; onMore: () => void }) {
  const colors = useColors();
  const title = leadPropertyTitle(item.property);
  const state = [INTEREST_LABELS[item.status], isOffered(item.property) ? null : "No longer available"].filter(Boolean).join(" · ");
  const tone = !isOffered(item.property) ? "overdueText" : item.status === "INTERESTED" ? "successText" : "secondaryLabel";
  return (
    <View style={styles.row}>
      <PressScale
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={[title, item.property.propertyReference, state, item.notes].filter(Boolean).join(", ")}
        accessibilityHint="Opens the property"
        onPress={() => router.push({ pathname: "/property/[propertyId]", params: { propertyId: item.propertyId } })}
        containerStyle={styles.flex}
        style={styles.open}
      >
        <PropertyPhoto propertyId={item.propertyId} width={60} height={60} radius={14} />
        <View style={styles.flex}>
          <Text variant="subhead" weight="600" numberOfLines={2}>{title}</Text>
          <Text variant="footnote" weight="600" color={tone}>{state}</Text>
          {item.notes ? <Text variant="footnote" color="secondaryLabel" numberOfLines={2}>{item.notes}</Text> : null}
        </View>
      </PressScale>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`More for ${title}`}
        onPress={onMore}
        style={({ pressed }) => [styles.more, pressed ? styles.pressed : null]}
      >
        <Glyph name="more" size={20} color={colors.secondaryLabel} />
      </Pressable>
    </View>
  );
}

/** Property viewings with this customer: the ones that still need a result first, then the next ones. */
export function ViewingsCard({ query, leadId, now }: { query: Query; leadId: string; now: Date }) {
  const [all, setAll] = useState(false);
  // The shortlist card already says when this did not load; without viewings there is nothing to show.
  if (!query.data?.viewings.length) return null;
  const viewings = viewingsForCard(query.data.viewings, now);
  return (
    <RichCard title="Viewings" symbol="calendarFill" accessory={<Text variant="footnote" color="secondaryLabel">{String(viewings.length)}</Text>}>
      {(all ? viewings : viewings.slice(0, ROWS_SHOWN)).map(viewing => <ViewingRow key={viewing.id} viewing={viewing} leadId={leadId} now={now} />)}
      {!all && viewings.length > ROWS_SHOWN ? <TintedButton title={`Show All ${viewings.length}`} size="inline" onPress={() => setAll(true)} /> : null}
    </RichCard>
  );
}

export const openViewing = (leadId: string, viewingId: string) => router.push({ pathname: "/viewing-update", params: { leadId, viewingId } });

function ViewingRow({ viewing, leadId, now }: { viewing: LeadViewing; leadId: string; now: Date }) {
  const colors = useColors();
  const open = viewing.status === "SCHEDULED";
  const waiting = awaitsResult(viewing, now);
  const title = leadPropertyTitle(viewing.property);
  const when = dueLabel(viewing.scheduledAt, now);
  const state = viewingState(viewing, now);
  const label = [title, when, state, viewing.viewingNotes].filter(Boolean).join(", ");
  const content = (
    <>
      <View style={[styles.icon, { backgroundColor: colors.circleFill }]}><Glyph name="calendar" size={18} color={colors.tint} /></View>
      <View style={styles.flex}>
        <Text variant="subhead" weight="600" numberOfLines={2}>{title}</Text>
        <Text variant="footnote" color="secondaryLabel">{when}</Text>
        <Text variant="footnote" weight="600" color={waiting ? "overdueText" : viewing.outcome === "POSITIVE" ? "successText" : "secondaryLabel"}>{state}</Text>
        {viewing.viewingNotes ? <Text variant="footnote" color="secondaryLabel" numberOfLines={2}>{viewing.viewingNotes}</Text> : null}
      </View>
    </>
  );
  // A result is final on the server, so a closed viewing is only read.
  if (!open) return <View style={styles.viewing} accessible accessibilityLabel={label}>{content}</View>;
  return (
    <PressScale scaleTo={0.98} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={waiting ? "Records how it went" : "Updates this viewing"} onPress={() => openViewing(leadId, viewing.id)} style={styles.viewing}>
      {content}
      <Glyph name="chevronRight" size={12} color={colors.chevron} weight="semibold" />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: "row", alignItems: "center" },
  open: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: size.touch },
  more: { width: size.touch, height: size.touch, alignItems: "center", justifyContent: "center", marginRight: -10 },
  viewing: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: size.touch },
  icon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: PRESSED_OPACITY },
});
