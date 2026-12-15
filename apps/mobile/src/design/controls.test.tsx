import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { FilterChip } from "@/design/chip";
import { OptionField } from "@/design/option-field";
import { TOAST_DURATION_MS, ToastProvider, useToast } from "@/design/toast";

describe("FilterChip", () => {
  it("is a toggle that reports whether it is on", async () => {
    const onPress = jest.fn();
    await render(<FilterChip label="Mine" selected onPress={onPress} />);
    const chip = screen.getByRole("togglebutton", { name: "Mine" });
    expect(chip).toHaveProp("accessibilityState", { checked: true, disabled: false });
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
  });
});

describe("Toast", () => {
  function Trigger() {
    const toast = useToast();
    return <Pressable accessibilityRole="button" onPress={() => toast("Moved to Qualified")}><Text>Move</Text></Pressable>;
  }

  it("shows a confirmation, then hides it on its own", async () => {
    jest.useFakeTimers();
    const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
    await render(<SafeAreaProvider initialMetrics={metrics}><ToastProvider><Trigger /></ToastProvider></SafeAreaProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Move" }));
    expect(screen.getByRole("alert", { name: "Moved to Qualified" })).toBeOnTheScreen();
    await act(async () => { jest.advanceTimersByTime(TOAST_DURATION_MS + 50); });
    expect(screen.queryByRole("alert")).toBeNull();
    jest.useRealTimers();
  });
});

describe("OptionField", () => {
  it("shows the choice, and picks another from the list", async () => {
    const onChange = jest.fn();
    const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <OptionField label="Assigned agent" value="" emptyLabel="Unassigned" options={[{ value: "m1", label: "Aisha Rahman" }]} onChange={onChange} />
      </SafeAreaProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Assigned agent: Unassigned" }));
    await fireEvent.press(screen.getByRole("radio", { name: "Aisha Rahman" }));
    expect(onChange).toHaveBeenCalledWith("m1");
  });
});
