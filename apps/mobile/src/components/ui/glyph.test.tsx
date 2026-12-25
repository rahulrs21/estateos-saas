import { act, render, screen } from "@testing-library/react-native";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Platform } from "react-native";

import { Glyph, SYMBOLS } from "./glyph";
import { GLYPH_CODES } from "./glyph-codes";

jest.mock("expo-font", () => ({ isLoaded: () => false, loadAsync: jest.fn(() => Promise.resolve()) }));

describe("Glyph on Android", () => {
  const os = Platform.OS;
  afterEach(() => { Platform.OS = os; });

  it("keeps its size whatever the phone's text size is", async () => {
    Platform.OS = "android";
    await render(<Glyph name="plus" size={24} color="#fff" />);
    await act(async () => undefined);
    const letter = screen.getByText(String.fromCharCode(GLYPH_CODES.add), { includeHiddenElements: true });
    expect(letter.props.allowFontScaling).toBe(false);
    expect(letter).toHaveStyle({ fontSize: 24, lineHeight: 24 });
  });

  it("uses the installed library's own code for every symbol", () => {
    const table = join(dirname(require.resolve("expo-symbols/package.json")), "build/android/symbols.json");
    const installed = JSON.parse(readFileSync(table, "utf8")) as Record<string, number>;
    for (const { android } of Object.values(SYMBOLS)) expect([android, GLYPH_CODES[android]]).toEqual([android, installed[android]]);
  });
});
