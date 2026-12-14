import type { MobileDashboard } from "@estateos/shared/mobile";
import { router } from "expo-router";
import { View } from "react-native";

import { PressableScale, Reveal, Shimmer } from "@/components/motion";
import { Text } from "@/components/ui/text";
import { Icon, type IconName } from "@/design/icon";
import { useTheme, type Theme } from "@/design/theme";
import { compactTime } from "@/lib/dates";
import { cn } from "@/lib/utils";

type Tone = Extract<MobileDashboard["activity"], { status: "ok" }>["data"][number]["tone"];

const TONES: Record<Tone, { icon: IconName; tile: keyof Theme["tiles"]; className: string }> = {
  lead: { icon: "leads", tile: "teal", className: "bg-tile-teal" },
  stage: { icon: "flag", tile: "violet", className: "bg-tile-violet" },
  note: { icon: "note", tile: "blue", className: "bg-tile-blue" },
  task: { icon: "tasks", tile: "amber", className: "bg-tile-amber" },
  property: { icon: "building", tile: "green", className: "bg-tile-green" },
  other: { icon: "sparkles", tile: "teal", className: "bg-tile-teal" },
};

/** "Your activity" from the web dashboard: the latest changes on leads you can see; each opens its lead. */
export function ActivityCard({ dashboard, order = 0 }: { dashboard: MobileDashboard | undefined; order?: number }) {
  const { tiles } = useTheme();
  const activity = dashboard?.activity;
  const now = new Date();
  return (
    <Reveal order={order}>
      <View className="gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm shadow-black/5">
        <Text className="text-base font-bold" accessibilityRole="header">Recent activity</Text>
        {!activity ? (
          [0, 1, 2].map(index => <View key={index} className="flex-row items-center gap-3"><Shimmer width={36} height={36} rounded={12} /><View className="flex-1 gap-2"><Shimmer height={12} width="70%" /><Shimmer height={10} width="40%" /></View></View>)
        ) : activity.status === "error" ? (
          <Text className="text-sm text-destructive">{activity.message}</Text>
        ) : !activity.data.length ? (
          <Text className="text-sm text-muted-foreground">Nothing yet. Changes to leads you can see appear here.</Text>
        ) : activity.data.map((row, index) => {
          const tone = TONES[row.tone];
          return (
            <PressableScale
              key={row.id}
              accessibilityRole="button"
              accessibilityLabel={`${row.title}, ${row.leadName}, by ${row.actor}, ${compactTime(row.createdAt, now)}`}
              onPress={() => router.navigate({ pathname: "/leads/[leadId]", params: { leadId: row.leadId } })}
              className={cn("flex-row items-center gap-3", index > 0 ? "border-t border-border pt-3" : null)}
            >
              <View className={cn("h-9 w-9 items-center justify-center rounded-xl", tone.className)}>
                <Icon name={tone.icon} size={16} color={tiles[tone.tile].fg} />
              </View>
              <View className="flex-1 gap-0.5">
                <Text className="text-sm font-semibold" numberOfLines={1}>{row.title}</Text>
                <Text className="text-xs text-muted-foreground" numberOfLines={1}>{row.leadName} · {row.actor}</Text>
              </View>
              <Text className="text-xs text-muted-foreground">{compactTime(row.createdAt, now)}</Text>
            </PressableScale>
          );
        })}
      </View>
    </Reveal>
  );
}
