import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo, Text } from "react-native";

import { useColors, useGlass } from "@/theme";
import { setGlass, SolidSurfaces, watchSolidSetting } from "@/theme/glass";
import { colors, glassColors } from "@/theme/tokens";

import { parseAppearance } from "./appearance";

function Look({ name }: { name: string }) {
  const palette = useColors();
  return <Text>{`${name}: ${useGlass() ? "glass" : "solid"} ${palette.surface}`}</Text>;
}

describe("Stored appearance", () => {
  it("reads the mode and Liquid Glass, and files written before Liquid Glass", () => {
    expect(parseAppearance('{"mode":"dark","glass":true}')).toEqual({ mode: "dark", glass: true });
    expect(parseAppearance('{"mode":"light"}')).toEqual({ mode: "light", glass: false });
  });

  it("falls back to the phone's mode without glass when the file is missing or damaged", () => {
    for (const text of [null, "", "{", "null", '"dark"', '{"mode":"neon","glass":"yes"}']) {
      expect(parseAppearance(text)).toEqual({ mode: "system", glass: false });
    }
  });
});

describe("Liquid Glass", () => {
  afterEach(() => act(() => setGlass(false)));

  it("changes every screen at once, except what floats over them", async () => {
    await render(<><Look name="Screen" /><SolidSurfaces value><Look name="Menu" /></SolidSurfaces></>);
    expect(screen.getByText(`Screen: solid ${colors.light.surface}`)).toBeOnTheScreen();
    await act(async () => setGlass(true));
    expect(screen.getByText(`Screen: glass ${glassColors.light.surface}`)).toBeOnTheScreen();
    expect(screen.getByText(`Menu: solid ${colors.light.surface}`)).toBeOnTheScreen();
  });

  it("gives way to the phone's Reduce Transparency setting", async () => {
    let changed: (on: boolean) => void = () => undefined;
    jest.spyOn(AccessibilityInfo, "isReduceTransparencyEnabled").mockResolvedValue(true);
    jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation(((_event: string, handler: (on: boolean) => void) => {
      changed = handler;
      return { remove: jest.fn() };
    }) as unknown as typeof AccessibilityInfo.addEventListener);
    await render(<Look name="Screen" />);
    await act(async () => { setGlass(true); watchSolidSetting(); });
    expect(screen.getByText(/^Screen: solid/)).toBeOnTheScreen();
    await act(async () => changed(false));
    expect(screen.getByText(/^Screen: glass/)).toBeOnTheScreen();
  });
});
