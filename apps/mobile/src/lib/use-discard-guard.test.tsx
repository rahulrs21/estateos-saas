import { act, fireEvent, screen } from "@testing-library/react-native";
import { router, Stack, type Href } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import { useState } from "react";
import { Alert, Pressable, Text } from "react-native";

import { useDiscardGuard } from "./use-discard-guard";

/** A form as the app's sheets use the guard, on the real router. */
function Form() {
  const [dirty, setDirty] = useState(false);
  const guard = useDiscardGuard(dirty, { title: "Discard this lead?", message: "What you entered will not be saved." });
  return (
    <>
      <Text>{guard.guarding ? "guarding" : "free"}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Type" onPress={() => setDirty(true)} />
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} />
      <Pressable accessibilityRole="button" accessibilityLabel="Saved" onPress={() => { guard.leave(); router.back(); }} />
    </>
  );
}

const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));

describe("useDiscardGuard", () => {
  let alert: jest.SpyInstance;
  let warn: jest.SpyInstance;

  beforeEach(async () => {
    alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    await renderRouter({ _layout: () => <Stack />, index: () => <Text>Home</Text>, form: Form }, { initialUrl: "/" });
    await act(async () => { router.push("/form" as Href); });
  });
  afterEach(() => jest.restoreAllMocks());

  const staleWarnings = () => warn.mock.calls.filter(([message]) => String(message).includes("preventRemove"));

  it("closes at once when nothing was entered", async () => {
    await press("Close");
    expect(alert).not.toHaveBeenCalled();
    expect(screen).toHavePathname("/");
  });

  it("asks when there is unsaved work, stays on Keep Editing, and leaves on Discard without a router warning", async () => {
    await press("Type");
    expect(screen.getByText("guarding")).toBeOnTheScreen();
    await press("Close");
    expect(alert).toHaveBeenCalledTimes(1);
    expect(screen).toHavePathname("/form");

    const buttons = alert.mock.calls[0]?.[2] as { text: string; onPress?: () => void }[];
    expect(buttons.map(button => button.text)).toEqual(["Keep Editing", "Discard"]);
    await act(async () => { buttons[1]?.onPress?.(); });
    expect(screen).toHavePathname("/");
    expect(staleWarnings()).toEqual([]);
  });

  it("leaves without asking once the work is saved, without a router warning", async () => {
    await press("Type");
    await press("Saved");
    expect(alert).not.toHaveBeenCalled();
    expect(screen).toHavePathname("/");
    expect(staleWarnings()).toEqual([]);
  });
});
