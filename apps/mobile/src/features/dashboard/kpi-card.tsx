import { View } from "react-native";

import { PressableScale, Shimmer } from "@/components/motion";
import { Text } from "@/components/ui/text";
import { Icon, type IconName } from "@/design/icon";
import { useTheme, type Theme } from "@/design/theme";
import { cn } from "@/lib/utils";

type Tone = keyof Theme["tiles"];

const TILE: Record<Tone, string> = {
  teal: "bg-tile-teal", green: "bg-tile-green", amber: "bg-tile-amber", blue: "bg-tile-blue", violet: "bg-tile-violet", rose: "bg-tile-rose",
};
const BAR: Record<Tone, string> = {
  teal: "bg-tile-teal-fg", green: "bg-tile-green-fg", amber: "bg-tile-amber-fg", blue: "bg-tile-blue-fg", violet: "bg-tile-violet-fg", rose: "bg-tile-rose-fg",
};
const NOTE: Record<"up" | "down" | "neutral" | "alert", string> = {
  up: "text-tile-green-fg", down: "text-destructive", neutral: "text-muted-foreground", alert: "text-destructive",
};

export interface KpiCardProps {
  icon: IconName;
  tone: Tone;
  label: string;
  /** Undefined while loading; null when it could not be loaded. */
  value: number | null | undefined;
  note?: { text: string; tone: "up" | "down" | "neutral" | "alert" } | null;
  /** A bar under the number, 0 to 1, with its caption ("3% won"). */
  progress?: { value: number; label: string; tone?: Tone } | null;
  onPress?: () => void;
}

/**
 * One of the dashboard's headline figures, as on the web: icon, label, the number, its change and a
 * bar. Still: it is data read many times a day, so it is there at once rather than counting up.
 */
export function KpiCard({ icon, tone, label, value, note, progress, onPress }: KpiCardProps) {
  const { tiles } = useTheme();
  const spoken = [label, value === undefined ? "loading" : value === null ? "unavailable" : String(value), note?.text, progress?.label].filter(Boolean).join(", ");
  const body = (
    <View className="min-h-[150px] gap-1.5 rounded-2xl border border-border bg-card p-4 shadow-sm shadow-black/5">
      <View className={cn("mb-1 h-10 w-10 items-center justify-center rounded-xl", TILE[tone])}>
        <Icon name={icon} size={18} color={tiles[tone].fg} />
      </View>
      <Text className="text-sm font-medium text-muted-foreground" numberOfLines={1}>{label}</Text>
      {value === undefined ? <Shimmer width={64} height={28} /> : value === null ? (
        <Text className="text-2xl font-bold">–</Text>
      ) : (
        <Text className="text-2xl font-bold text-foreground" style={{ fontVariant: ["tabular-nums"] }} maxFontSizeMultiplier={1.4}>{(value).toLocaleString("en-US")}</Text>
      )}
      <View className="mt-auto gap-2">
        {note ? <Text className={cn("text-xs font-semibold", NOTE[note.tone])} numberOfLines={2}>{note.text}</Text> : null}
        {progress ? (
          <View className="flex-row items-center gap-2">
            <Bar value={progress.value} className={BAR[progress.tone ?? tone]} />
            <Text className="text-xs text-muted-foreground" numberOfLines={1}>{progress.label}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
  return (
    <View style={{ flexGrow: 1, flexBasis: 150 }}>
      {onPress ? (
        <PressableScale accessibilityRole="button" accessibilityLabel={spoken} onPress={onPress}>{body}</PressableScale>
      ) : (
        <View accessible accessibilityLabel={spoken}>{body}</View>
      )}
    </View>
  );
}

/** A progress bar, at its value. */
function Bar({ value, className }: { value: number; className: string }) {
  const percent = `${Math.round(Math.max(0, Math.min(1, value)) * 1000) / 10}%` as const;
  return (
    <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
      <View className={cn("h-full rounded-full", className)} style={{ width: percent, minWidth: 3 }} />
    </View>
  );
}
