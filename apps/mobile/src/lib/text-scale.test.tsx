import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { ListRow } from "@/components/ui/list-row";
import { Text } from "@/components/ui/text";

import { isLargeText, MAX_TEXT_SCALE, TextScaleProvider, textScaleCap } from "./text-scale";

let mockFontScale = 1;
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true, default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));

const at = (fontScale: number, children: React.ReactNode) => {
  mockFontScale = fontScale;
  return render(<TextScaleProvider>{children}</TextScaleProvider>);
};

describe("Text size", () => {
  it("lets reading text double and holds titles and tab names lower", () => {
    expect(textScaleCap("body")).toBe(MAX_TEXT_SCALE);
    expect(textScaleCap("footnote")).toBe(2);
    expect(textScaleCap("largeTitle")).toBeLessThan(textScaleCap("title3"));
    expect(textScaleCap("tabLabel")).toBeLessThan(1.3);
    expect([1, 1.29, 1.3, 2].map(isLargeText)).toEqual([false, false, true, true]);
  });

  it("caps every text, and lets one-line text wrap once it is large", async () => {
    const { unmount } = await at(1, <Text numberOfLines={1}>Karim Mansour</Text>);
    expect(screen.getByText("Karim Mansour").props).toMatchObject({ maxFontSizeMultiplier: 2, numberOfLines: 1 });
    await unmount();
    await at(2, <><Text numberOfLines={1}>Karim Mansour</Text><Text variant="tabLabel" numberOfLines={1}>Leads</Text><Text numberOfLines={1} adjustsFontSizeToFit>AED 2M</Text></>);
    expect(screen.getByText("Karim Mansour").props.numberOfLines).toBe(2);
    // These keep to one line: tab names hardly grow, and figures that shrink to fit already do.
    expect(screen.getByText("Leads").props.numberOfLines).toBe(1);
    expect(screen.getByText("AED 2M").props.numberOfLines).toBe(1);
  });

  it("puts a row's value under its title only at large sizes", async () => {
    // The title's column is the part of the row that grows (flex 1).
    const underTitle = () => {
      for (let node = screen.getByText("Unassigned").parent; node; node = node.parent) {
        if ((StyleSheet.flatten(node.props.style as never) as { flex?: number } | undefined)?.flex === 1) return true;
      }
      return false;
    };
    const { unmount } = await at(1, <ListRow title="Agent" value="Unassigned" />);
    expect(underTitle()).toBe(false);
    await unmount();
    await at(2, <ListRow title="Agent" value="Unassigned" />);
    expect(underTitle()).toBe(true);
  });
});
