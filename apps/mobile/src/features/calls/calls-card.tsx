import type { CallSubject, MobileCallHistory } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import { TintedButton } from "@/components/ui/buttons";
import { Glyph } from "@/components/ui/glyph";
import { Text } from "@/components/ui/text";
import { RichCard } from "@/features/leads/lead-detail-rich";
import { compactTime } from "@/lib/dates";
import { useColors } from "@/theme";
import { PRESSED_OPACITY } from "@/theme/tokens";

import { callDirection, callLength, callTitle } from "./call-model";
import { openCall } from "./call-row";

/** How many calls the card shows; "See All" opens the rest. */
export const CALLS_SHOWN = 3;

/** The calls with this customer, whether they may be called, and "Log a Call". Nothing while it loads or when it fails. */
export function CallsCard({ history, subject, phone, now }: { history: MobileCallHistory | undefined; subject: CallSubject; phone: string | null; now: Date }) {
  const colors = useColors();
  if (!history) return null;
  const blocked = history.numbers.some(number => number.doNotCall);
  const noMarketing = !blocked && history.numbers.some(number => number.noMarketing);
  const calls = history.calls.slice(0, CALLS_SHOWN);
  return (
    <RichCard title="Calls" symbol="phone" accessory={history.total ? <Text variant="footnote" color="secondaryLabel">{String(history.total)}</Text> : null}>
      {blocked || noMarketing ? (
        <View style={styles.warning}>
          <Glyph name="warning" size={16} color={colors.overdueText} />
          <Text variant="subhead" weight="600" color="overdueText" style={styles.flex}>{blocked ? "On your company's do-not-call list" : "No marketing calls"}</Text>
        </View>
      ) : null}
      {calls.map(call => {
        const meta = [callDirection(call), callLength(call.durationSeconds), compactTime(call.startedAt, now), call.agent].filter(Boolean).join(" · ");
        return (
          <Pressable
            key={call.id}
            accessibilityRole="button"
            accessibilityLabel={[callTitle(call), meta, call.notes].filter(Boolean).join(", ")}
            accessibilityHint="Opens the call"
            onPress={() => openCall(call.id)}
            style={({ pressed }) => [styles.call, pressed ? styles.pressed : null]}
          >
            <Text variant="body" weight="600">{callTitle(call)}</Text>
            <Text variant="footnote" color="secondaryLabel">{meta}</Text>
            {call.notes ? <Text variant="subhead" numberOfLines={3}>{call.notes}</Text> : null}
          </Pressable>
        );
      })}
      {calls.length ? null : <Text variant="subhead" color="secondaryLabel">No calls logged yet</Text>}
      {history.total > calls.length ? (
        <TintedButton
          title={`See All ${history.total} Calls`}
          size="inline"
          onPress={() => router.push({ pathname: "/calls", params: { kind: subject.kind, id: subject.id, name: history.subject.name } })}
        />
      ) : null}
      {history.subject.archived ? null : (
        <TintedButton
          title="Log a Call"
          size="inline"
          onPress={() => router.push({ pathname: "/log-call", params: { kind: subject.kind, id: subject.id, name: history.subject.name, ...(phone ? { phone } : {}) } })}
        />
      )}
    </RichCard>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  call: { minHeight: 44, justifyContent: "center" },
  pressed: { opacity: PRESSED_OPACITY },
  warning: { flexDirection: "row", alignItems: "center", gap: 8 },
});
