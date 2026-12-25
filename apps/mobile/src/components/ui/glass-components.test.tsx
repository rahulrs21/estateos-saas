import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Alert, Platform, Pressable } from "react-native";

import { ask } from "@/lib/ask";
import { currentOpener, openingFrom, type Rect } from "@/lib/opener";
import { setGlass } from "@/theme/glass";

import { useActionSheet } from "./action-sheet";
import { DialogHost } from "./glass-dialog";
import { CLOSE_MS, placePane } from "./glass-popup";
import { SlideToConfirm } from "./slide-to-confirm";
import { Text } from "./text";
import { entryAt, Wheel } from "./wheel";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 30, bottom: 20, left: 0, right: 0 }) }));

const WINDOW = { width: 400, height: 800 };
const INSETS = { top: 30, bottom: 20 };
const place = (button: Rect, height: number, side: "beside" | "over" = "beside") => placePane(button, { width: 248, height }, WINDOW, INSETS, side);

beforeEach(() => { jest.useFakeTimers(); jest.replaceProperty(Platform, "OS", "android"); });
afterEach(async () => {
  await act(async () => setGlass(false));
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("Where a pane lies", () => {
  it("opens under its button, lined up with the button's outer edge", () => {
    expect(place({ x: 340, y: 60, width: 44, height: 44 }, 300)).toEqual({ x: 136, y: 112, width: 248, height: 300 });
    expect(place({ x: 20, y: 60, width: 44, height: 44 }, 300)).toMatchObject({ x: 20, y: 112 });
  });

  it("opens above a button near the bottom", () => {
    expect(place({ x: 340, y: 700, width: 48, height: 48 }, 200)).toMatchObject({ y: 492, height: 200 });
  });

  it("never leaves the screen: a long list gets the room there is, and scrolls", () => {
    for (const side of ["beside", "over"] as const) {
      for (const y of [40, 390, 740]) {
        const pane = place({ x: 380, y, width: 44, height: 44 }, 2000, side);
        expect(pane.y).toBeGreaterThanOrEqual(INSETS.top);
        expect(pane.y + pane.height).toBeLessThanOrEqual(WINDOW.height - INSETS.bottom);
        expect(pane.x + pane.width).toBeLessThanOrEqual(WINDOW.width);
        expect(pane.height).toBeGreaterThan(200);
      }
    }
  });
});

describe("The button a menu grows out of", () => {
  const button = { measureInWindow: (then: (x: number, y: number, width: number, height: number) => void) => then(300, 60, 44, 44) };

  it("is known only during its own press", () => {
    const seen: unknown[] = [];
    openingFrom(button, () => seen.push(currentOpener()));
    expect(() => openingFrom(button, () => { throw new Error("no"); })).toThrow("no");
    expect(seen).toEqual([button]);
    expect(currentOpener()).toBeNull();
  });

  function Screen({ onPick, from = button }: { onPick: (label: string) => void; from?: typeof button | null }) {
    const { show, sheet } = useActionSheet();
    const actions = ["All Leads", "Urgent"].map(label => ({ label, selected: label === "Urgent", onPress: () => onPick(label) }));
    return <><Pressable accessibilityRole="button" onPress={() => openingFrom(from, () => show({ title: "Show", actions }))}><Text>Filter</Text></Pressable>{sheet}</>;
  }

  it("opens a menu with a check on the current choice, runs the choice and leaves", async () => {
    await act(async () => setGlass(true));
    const pick = jest.fn();
    await render(<Screen onPick={pick} />);
    await fireEvent.press(screen.getByText("Filter"));
    // The library also counts the check, a letter of the icon font; Android leaves hidden children out.
    expect(screen.getByRole("menuitem", { name: /^Urgent/, selected: true })).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("All Leads"));
    expect(pick).toHaveBeenCalledWith("All Leads");
    await act(async () => { jest.advanceTimersByTime(CLOSE_MS + 20); });
    expect(screen.queryByRole("menuitem")).toBeNull();
  });

  it("keeps the panel from the bottom in the solid look, and when no button opened it", async () => {
    await render(<Screen onPick={jest.fn()} />);
    await fireEvent.press(screen.getByText("Filter"));
    expect(screen.getByText("Cancel")).toBeOnTheScreen();
    await fireEvent.press(screen.getByText("Cancel"));
    await act(async () => setGlass(true));
    await screen.rerender(<Screen onPick={jest.fn()} from={null} />);
    await fireEvent.press(screen.getByText("Filter"));
    expect(screen.getByText("Cancel")).toBeOnTheScreen();
    expect(screen.queryByRole("menuitem")).toBeNull();
  });
});

describe("Questions", () => {
  it("are the phone's own alert in the solid look", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await render(<DialogHost />);
    const signOut = jest.fn();
    ask("Sign out?", "You will need your password.", [{ text: "Cancel", style: "cancel" }, { text: "Sign Out", main: true, onPress: signOut }]);
    expect(alert).toHaveBeenCalledWith("Sign out?", "You will need your password.", [
      { text: "Cancel", style: "cancel", onPress: undefined }, { text: "Sign Out", style: "destructive", onPress: signOut },
    ]);
  });

  it("are a glass dialog in Liquid Glass; Cancel does nothing but close it", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await act(async () => setGlass(true));
    await render(<DialogHost />);
    const signOut = jest.fn();
    const question = () => ask("Sign out?", "You will need your password.", [{ text: "Cancel", style: "cancel" }, { text: "Sign Out", main: true, onPress: signOut }]);
    await act(async () => question());
    await fireEvent.press(screen.getByText("Cancel"));
    await act(async () => { jest.advanceTimersByTime(CLOSE_MS + 20); });
    expect(screen.queryByText("Sign out?")).toBeNull();
    expect(signOut).not.toHaveBeenCalled();
    await act(async () => question());
    await fireEvent.press(screen.getByText("Sign Out"));
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(alert).not.toHaveBeenCalled();
  });
});

describe("Slide to confirm", () => {
  const words = { label: "Slide to Delete", pending: "Deleting…", done: "Deleted", failed: "Not deleted. Slide to try again." };
  const activate = (name: string) => fireEvent(screen.getByRole("button", { name }), "accessibilityAction", { nativeEvent: { actionName: "activate" } });

  it("does nothing on a tap, waits for the work, and says when it is done", async () => {
    let finish: () => void = () => undefined;
    const run = jest.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    const done = jest.fn();
    await render(<SlideToConfirm {...words} run={run} onDone={done} />);
    await fireEvent.press(screen.getByRole("button", { name: "Slide to Delete" }));
    expect(run).not.toHaveBeenCalled();
    await activate("Slide to Delete");
    expect(screen.getByRole("button", { name: "Deleting…", busy: true })).toBeOnTheScreen();
    expect(done).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(screen.getByRole("button", { name: "Deleted" })).toBeOnTheScreen();
    expect(done).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("can be tried again after a refusal", async () => {
    const run = jest.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined);
    await render(<SlideToConfirm {...words} run={run} />);
    await activate("Slide to Delete");
    await activate("Not deleted. Slide to try again.");
    expect(screen.getByRole("button", { name: "Deleted" })).toBeOnTheScreen();
  });
});

describe("Date wheels", () => {
  it("rest on the nearest entry, never past the ends", () => {
    expect([-30, 0, 19, 21, 78, 900].map(offset => entryAt(offset, 4))).toEqual([0, 0, 0, 1, 2, 3]);
  });

  it("can be turned one entry at a time by a screen reader", async () => {
    const change = jest.fn();
    await render(<Wheel label="Viewing time" options={[{ value: 9, label: "9:00 AM" }, { value: 10, label: "10:00 AM" }]} value={9} onChange={change} />);
    const wheel = screen.getByRole("adjustable", { name: "Viewing time" });
    await fireEvent(wheel, "accessibilityAction", { nativeEvent: { actionName: "decrement" } });
    expect(change).not.toHaveBeenCalled();
    await fireEvent(wheel, "accessibilityAction", { nativeEvent: { actionName: "increment" } });
    expect(change).toHaveBeenCalledWith(10);
  });
});
