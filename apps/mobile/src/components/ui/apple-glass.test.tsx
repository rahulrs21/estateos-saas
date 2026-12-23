import { act, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";

import { FrostedButton } from "@/features/inventory/property-parts";
import { setGlass } from "@/theme/glass";

import { HeroActions, HeroButton } from "./hero-header";

const mockApi = { design: true, runtime: true };
jest.mock("expo-glass-effect", () => {
  const { View } = jest.requireActual("react-native");
  const { createElement } = jest.requireActual("react");
  return {
    GlassView: (props: object) => createElement(View, { ...props, testID: "apple-glass" }),
    isLiquidGlassAvailable: () => mockApi?.design ?? false,
    isGlassEffectAPIAvailable: () => mockApi?.runtime ?? false,
  };
});
jest.mock("expo-blur", () => {
  const { View } = jest.requireActual("react-native");
  const { createElement } = jest.requireActual("react");
  return { BlurView: () => createElement(View, { testID: "blur" }) };
});
jest.mock("react-native-maps", () => ({ __esModule: true, default: () => null, Circle: () => null, Marker: () => null }));

const glasses = () => screen.queryAllByTestId("apple-glass", { includeHiddenElements: true }).length;
const blurs = () => screen.queryAllByTestId("blur", { includeHiddenElements: true }).length;
const press = () => undefined;
const buttons = (
  <>
    <HeroActions><HeroButton symbol="filter" label="Filter" onPress={press} /><HeroButton symbol="plus" label="New Lead" onPress={press} /></HeroActions>
    <HeroButton symbol="back" label="Back" onPress={press} />
    <FrostedButton symbol="share" label="Share" onPress={press} />
  </>
);

afterEach(async () => { await act(async () => setGlass(false)); jest.restoreAllMocks(); });

describe("Apple's glass on header buttons", () => {
  it("is used on iOS 26 while Liquid Glass is on: one body for a group, one for each button alone", async () => {
    await act(async () => setGlass(true));
    await render(buttons);
    expect(glasses()).toBe(3);
    expect(blurs()).toBe(0);
    expect(screen.getByRole("button", { name: "Filter" })).toBeTruthy();
  });

  it("is not used while the look is off", async () => {
    await render(buttons);
    expect(glasses()).toBe(0);
    expect(blurs()).toBe(1);
  });

  it("is never used on Android, which draws its own", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    await act(async () => setGlass(true));
    await render(buttons);
    expect(glasses()).toBe(0);
    expect(blurs()).toBe(1);
  });

  it("is not used on an iOS version without a working glass API", async () => {
    mockApi.runtime = false;
    await act(async () => setGlass(true));
    await render(buttons);
    expect(glasses()).toBe(0);
    expect(blurs()).toBe(1);
    mockApi.runtime = true;
  });
});
