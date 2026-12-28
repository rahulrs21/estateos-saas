import { chooseSource, chosenSources, removeSource, SOURCE_LABELS, sourceKinds, takesListings, MAX_PROPOSAL_LISTINGS, type ContentForm, type SourceKind } from "@estateos/shared/content";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { useSourceOptions } from "@/api/ai-content";
import { ApiError } from "@/api/client";
import { Glyph } from "@/components/ui/glyph";
import { NoInternet, waitsForInternet } from "@/components/ui/offline";
import { FilterPill } from "@/components/ui/pill";
import { ChipButton, FieldBox, FormCard, SelectRow, SwitchRow } from "@/components/ui/rich-form";
import { Text } from "@/components/ui/text";
import { useDebounced } from "@/lib/use-debounced";
import { useColors } from "@/theme";

/** Few enough to stay a short list; searching finds the rest. */
const RESULTS = 6;
const SEARCH_HINT: Record<SourceKind, string> = { property: "Reference, project or area", listing: "Reference or title", project: "Project or developer", lead: "Name, phone or email" };

/** Which records Claude writes from: what is chosen, and one search for each kind this purpose can use. */
export function SourceCard({ companyId, form, hasInventory, loading, notice, onChange }: {
  companyId: string; form: ContentForm; hasInventory: boolean;
  /** The record the form was opened on is still being looked up. */
  loading: boolean;
  notice: string | null;
  onChange: (change: (form: ContentForm) => ContentForm) => void;
}) {
  const colors = useColors();
  const kinds = sourceKinds(form, hasInventory);
  const chosen = chosenSources(form, hasInventory);
  const many = takesListings(form);
  // The next kind that has nothing yet, unless the member picked one. A chosen lead is not asked for again.
  const [picked, setPicked] = useState<SourceKind | null>(null);
  const [text, setText] = useState("");
  const search = useDebounced(text.trim());
  const kind = picked && kinds.includes(picked) ? picked : chosen.length ? null : kinds[0] ?? null;
  const options = useSourceOptions(companyId, kind ?? "lead", search, kind !== null && !loading);
  const rows = (options.data?.options ?? []).slice(0, RESULTS);
  const full = many && form.sources.listings.length >= MAX_PROPOSAL_LISTINGS;
  const isChosen = (id: string) => chosen.some(item => item.kind === kind && item.option.id === id);

  const pick = (next: SourceKind | null) => { setPicked(next); setText(""); };

  return (
    <FormCard symbol="target" title="Write About" footer={many ? `Up to ${MAX_PROPOSAL_LISTINGS} listings, and a lead if it is for one customer.` : "Claude uses only what is recorded in EstateOS. A customer's contact details, budget and notes are not used."}>
      {notice ? <Text variant="footnote" color="secondaryLabel">{notice}</Text> : null}
      {loading ? <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading the record" /> : null}
      {chosen.map(({ kind: from, option }) => (
        <View key={`${from}-${option.id}`} style={styles.row}>
          <View style={styles.grow} accessible accessibilityLabel={[SOURCE_LABELS[from], option.label, option.detail].filter(Boolean).join(", ")}>
            <Text variant="subhead" weight="600" numberOfLines={2}>{`${SOURCE_LABELS[from]}: ${option.label}`}</Text>
            {option.detail ? <Text variant="footnote" color="secondaryLabel" numberOfLines={2}>{option.detail}</Text> : null}
          </View>
          <ChipButton label="Remove" accessibilityLabel={`Remove ${option.label}`} onPress={() => onChange(current => removeSource(current, from, option.id))} />
        </View>
      ))}
      {form.sources.lead && kinds.includes("lead") ? (
        <SwitchRow title="Greet by first name" value={form.useLeadFirstName} onValueChange={useLeadFirstName => onChange(current => ({ ...current, useLeadFirstName }))} />
      ) : null}

      {kinds.length > 1 || chosen.length ? (
        <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel="Kind of record">
          {kinds.map(value => <FilterPill key={value} choice label={SOURCE_LABELS[value]} selected={kind === value} onPress={() => pick(value)} />)}
        </View>
      ) : null}
      {kind && !loading ? (
        <>
          <FieldBox
            label={`Search ${kind === "property" ? "properties" : `${kind}s`}`}
            placeholder={SEARCH_HINT[kind]}
            value={text}
            onChangeText={setText}
            autoCorrect={false}
            autoCapitalize="none"
            maxLength={120}
            returnKeyType="search"
            leading={<Glyph name="search" size={16} color={colors.secondaryLabel} />}
          />
          {full && kind === "listing" ? <Text variant="footnote" color="secondaryLabel">{`You have chosen ${MAX_PROPOSAL_LISTINGS} listings. Remove one to choose another.`}</Text> : null}
          {waitsForInternet(options) ? <NoInternet onRetry={() => { void options.refetch(); }} /> : options.isPending ? (
            <ActivityIndicator color={colors.secondaryLabel} accessibilityLabel="Loading records" />
          ) : options.isError ? (
            <View style={styles.row}>
              <Text variant="footnote" color="secondaryLabel" style={styles.grow}>{options.error instanceof ApiError ? options.error.message : "The records did not load."}</Text>
              <ChipButton label="Try Again" accessibilityLabel="Try loading the records again" onPress={() => { void options.refetch(); }} />
            </View>
          ) : rows.length ? rows.map(option => (
            <SelectRow
              key={option.id}
              many={many && kind === "listing"}
              title={option.label}
              subtitle={option.detail}
              selected={isChosen(option.id)}
              disabled={full && kind === "listing" && !isChosen(option.id)}
              accessibilityLabel={[option.label, option.detail].filter(Boolean).join(", ")}
              onPress={() => {
                const remove = isChosen(option.id);
                onChange(current => (remove ? removeSource(current, kind, option.id) : chooseSource(current, kind, option)));
                // A proposal goes on collecting listings; anything else is done with this kind.
                if (!remove && !(many && kind === "listing")) pick(null);
              }}
            />
          )) : <Text variant="footnote" color="secondaryLabel">{search ? "Nothing you can use matches this search." : "There is nothing you can use here yet."}</Text>}
        </>
      ) : null}
    </FormCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  grow: { flex: 1, minWidth: 0 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
