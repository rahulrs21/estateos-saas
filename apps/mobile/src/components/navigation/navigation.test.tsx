import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { SegmentedControl } from "@/components/motion/segmented-control";
import { swipeAccessibility, type SwipeAction } from "@/components/motion/swipe-row";
import { parseAppearance } from "@/features/appearance/appearance";

import { QuickActions } from "./quick-actions";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
describe("quick actions", () => {
  it("open from the +, offer only what the phone can do, and close", async () => {
    mockPush.mockClear();
    await render(<SafeAreaProvider initialMetrics={metrics}><QuickActions bottomOffset={100} /></SafeAreaProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Quick actions" }));
    expect(screen.getByRole("button", { name: "New lead" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Ask AI" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Talk to your CRM" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/copilot", params: { voice: "1" } });
    expect(screen.queryByRole("button", { name: "New lead" })).toBeNull();
  });
});

describe("segmented control and appearance", () => {
  it("chooses one option, read as radio buttons", async () => {
    const onChange = jest.fn();
    await render(<SegmentedControl label="Appearance" value="system" onChange={onChange} options={[{ value: "system", label: "System" }, { value: "dark", label: "Dark" }]} />);
    expect(screen.getByRole("radio", { name: "System" })).toHaveProp("accessibilityState", { checked: true });
    await fireEvent.press(screen.getByRole("radio", { name: "Dark" }));
    expect(onChange).toHaveBeenCalledWith("dark");
  });

  it("reads the stored appearance, and anything odd is the phone's setting", () => {
    expect(parseAppearance(JSON.stringify({ mode: "dark" }))).toBe("dark");
    for (const text of [null, "", "nope", "{}", JSON.stringify({ mode: "sepia" })]) expect(parseAppearance(text)).toBe("system");
  });
});

describe("swipe actions", () => {
  it("are offered to screen readers as actions on the row", () => {
    const call = jest.fn();
    const actions: SwipeAction[] = [{ key: "call", label: "Call", icon: "phone", className: "", textClassName: "", iconColor: "#fff", onPress: call }];
    const accessibility = swipeAccessibility(actions);
    expect(accessibility.accessibilityActions).toEqual([{ name: "call", label: "Call" }]);
    accessibility.onAccessibilityAction({ nativeEvent: { actionName: "call" } });
    expect(call).toHaveBeenCalled();
  });
});
