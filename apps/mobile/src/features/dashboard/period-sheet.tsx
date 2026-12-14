import { BottomSheetBackdrop, BottomSheetModal, BottomSheetView, type BottomSheetBackdropProps } from "@gorhom/bottom-sheet";
import type { MobileDashboardRange } from "@estateos/shared/mobile";
import * as Haptics from "expo-haptics";
import { useCallback, type RefObject } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PressableScale } from "@/components/motion";
import { Text } from "@/components/ui/text";
import { Icon } from "@/design/icon";
import { useTheme } from "@/design/theme";
import { cn } from "@/lib/utils";

import { RANGE_LABELS, RANGES } from "./ranges";

/** The dashboard's period, chosen from a bottom sheet (docs/mobile/DESIGN_GUIDE.md: sheets for choices). */
export function PeriodSheet({ sheetRef, range, onSelect }: { sheetRef: RefObject<BottomSheetModal | null>; range: MobileDashboardRange; onSelect: (range: MobileDashboardRange) => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const backdrop = useCallback((props: BottomSheetBackdropProps) => <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.45} pressBehavior="close" />, []);
  return (
    <BottomSheetModal
      ref={sheetRef}
      backdropComponent={backdrop}
      backgroundStyle={{ backgroundColor: colors.card }}
      handleIndicatorStyle={{ backgroundColor: colors.input, width: 40 }}
      accessibilityLabel="Choose a period"
    >
      <BottomSheetView style={{ paddingBottom: insets.bottom + 16 }}>
        <View className="gap-1 px-4 pb-2">
          <Text className="text-lg font-bold" accessibilityRole="header">Period</Text>
          <Text className="text-sm text-muted-foreground">The dashboard&apos;s figures and chart cover this period, in Dubai time.</Text>
        </View>
        <View className="px-2">
          {RANGES.map(item => {
            const selected = item === range;
            return (
              <PressableScale
                key={item}
                accessibilityRole="radio"
                accessibilityLabel={RANGE_LABELS[item].long}
                accessibilityState={{ checked: selected }}
                haptic={false}
                onPress={() => {
                  void Haptics.selectionAsync().catch(() => undefined);
                  onSelect(item);
                  sheetRef.current?.dismiss();
                }}
                className={cn("flex-row items-center justify-between rounded-xl px-3 py-3.5", selected ? "bg-primary/10" : null)}
              >
                <Text className={cn("text-base", selected ? "font-bold text-primary" : "font-medium")}>{RANGE_LABELS[item].long}</Text>
                {selected ? <Icon name="check" size={18} color={colors.primary} /> : null}
              </PressableScale>
            );
          })}
        </View>
      </BottomSheetView>
    </BottomSheetModal>
  );
}
