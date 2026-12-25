import type { MobileInventoryItem, MobileInventoryMap } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { DEFAULT_INVENTORY_FILTERS, inventoryMapPath, type InventoryBounds } from "@/api/inventory";
import { demoInventoryItems } from "@/mocks";

import { InventoryMap } from "./inventory-map";
import { parseMapLanguage } from "./map-language";
import { mapNavigation, mapSpots, mapStatus, pageMessage, pagePins, shortPrice } from "./map-model";
import { mapDocument, pageCall } from "./map-page";

const mockInject = jest.fn();
const mockAsked: (InventoryBounds | null)[] = [];
let mockMap: Record<string, unknown>;
let mockHasWebView = true;
let mockSend: (message: unknown) => void;

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-file-system", () => ({ Paths: { document: "" }, File: class { exists = false; write() {} } }));
jest.mock("@/lib/app-config", () => ({ appConfig: () => ({ apiUrl: "https://staging.example.com" }) }));
jest.mock("@/api/inbox", () => ({ useFileSource: () => ({ data: undefined }) }));
jest.mock("@/api/inventory", () => ({
  ...jest.requireActual("@/api/inventory"),
  useInventoryMap: (_company: string, _filters: unknown, bounds: InventoryBounds | null, enabled = true) => { if (enabled) mockAsked.push(bounds); return mockMap; },
}));
jest.mock("@/features/inbox/email-web-view", () => {
  const { useImperativeHandle } = jest.requireActual("react");
  const { View } = jest.requireActual("react-native");
  function WebView({ ref, onMessage, testID }: { ref: unknown; onMessage: (event: unknown) => void; testID: string }) {
    useImperativeHandle(ref, () => ({ injectJavaScript: mockInject }));
    mockSend = message => onMessage({ nativeEvent: { data: JSON.stringify(message) } });
    return <View testID={testID} />;
  }
  return { webViewPackage: () => (mockHasWebView ? { WebView } : null) };
});

const [first, second, third] = demoInventoryItems as [MobileInventoryItem, MobileInventoryItem, MobileInventoryItem];
const area = { precision: "APPROXIMATE" as const, latitude: 24.495, longitude: 54.605, radiusMeters: 800 };
const point = { precision: "EXACT" as const, latitude: 25.2, longitude: 55.3, radiusMeters: null };
const pins: MobileInventoryMap["pins"] = [{ item: first, location: area }, { item: second, location: area }, { item: third, location: point }];
const result: MobileInventoryMap = { companyId: "c1", view: "properties", pins, total: 5, mapped: 3, hasMore: false };
const base = { data: result, isError: false, error: null, isFetching: false, fetchStatus: "idle", isPlaceholderData: false, refetch: jest.fn() };

describe("Inventory map model", () => {
  it("puts the units of one project in one place, and never mixes an area with a point", () => {
    const spots = mapSpots([...pins, { item: third, location: { ...area, precision: "EXACT", radiusMeters: null } }]);
    expect(spots.map(spot => [spot.items.length, spot.approximate])).toEqual([[2, true], [1, false], [1, false]]);
    expect(pagePins(mapSpots(pins), "properties").map(pin => pin.label)).toEqual(["2", "1.34M"]);
    expect(pagePins(mapSpots(pins), "properties")[0]?.name).toBe("2 properties, Yas Island");
  });

  it("shortens prices for a pin", () => {
    expect([shortPrice("AED 2,035,000"), shortPrice("AED 120,000"), shortPrice("AED 999,900"), shortPrice("AED 950"), shortPrice(null)]).toEqual(["2.04M", "120K", "1M", "950", null]);
  });

  it("says how many are shown and why some are not", () => {
    expect(mapStatus({ ...result, shown: 3 })).toBe("3 on the map · 2 without a location");
    expect(mapStatus({ view: "listings", total: 800, mapped: 800, hasMore: true, shown: 500 })).toBe("Showing 500 of 800. Zoom in for more");
  });

  it("trusts only messages it knows, and opens only the map's credits outside", () => {
    expect(pageMessage("nonsense")).toBeNull();
    expect(pageMessage('{"type":"open","url":"https://example.com"}')).toBeNull();
    expect(pageMessage('{"type":"move","bounds":{"south":"1","west":2,"north":3,"east":4}}')).toBeNull();
    expect(pageMessage('{"type":"move","bounds":{"south":-95,"west":2,"north":3,"east":4}}')).toEqual({ type: "move", bounds: { south: -90, west: 2, north: 3, east: 4 } });
    const page = "https://staging.example.com";
    expect(mapNavigation(`${page}/`, page)).toBe("load");
    expect(mapNavigation(`${page}/workspace`, page)).toBe("block");
    expect(mapNavigation("https://www.openstreetmap.org/copyright", page)).toBe("open-outside");
    expect(mapNavigation("https://www.openstreetmap.org.example.com/", page)).toBe("block");
  });

  it("starts in English and keeps only a language it has", () => {
    expect([parseMapLanguage(null), parseMapLanguage('"ar"'), parseMapLanguage('"fr"'), parseMapLanguage("{")]).toEqual(["en", "ar", "en", "en"]);
  });

  it("asks the server for the list's filters, with the area only when there is one", () => {
    expect(inventoryMapPath(DEFAULT_INVENTORY_FILTERS, null)).toBe("/api/mobile/inventory/map?view=properties&propertyStatus=AVAILABLE&listingStatus=ACTIVE");
    expect(inventoryMapPath(DEFAULT_INVENTORY_FILTERS, { south: 24, north: 25.5, west: 54, east: 55 })).toContain("south=24.0000&north=25.5000&west=54.0000&east=55.0000");
  });

  it("lets the page load the map and nothing else", () => {
    const html = mapDocument({ dark: true, tint: "#6ED4BA", onTint: "#000000", surface: "red;}</style><script>", label: "#FFFFFF", ground: "#000000", top: 100, bottom: 80, bottomWithCard: 200, textScale: 2 }, false);
    expect(html).toContain("connect-src https://tiles.openfreemap.org;");
    expect(html).not.toContain("red;}");
    expect(html).toContain(".pin{font:600 26px/1");
    expect(html.match(/<script>/g)).toHaveLength(3);
    expect(html.match(/<\/script>/g)).toHaveLength(3);
    expect(pageCall("showPins", [{ name: "a\u2028b" }], true)).toBe('window.showPins&&window.showPins([{"name":"a\\u2028b"}],true);true;');
  });
});

describe("Inventory map", () => {
  const onOpen = jest.fn(), onShowList = jest.fn();
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  const show = () => render(<SafeAreaProvider initialMetrics={metrics}><InventoryMap companyId="c1" filters={DEFAULT_INVENTORY_FILTERS} onOpen={onOpen} onPeek={jest.fn()} onShowList={onShowList} nothing={{ title: "No Listings Yet", message: "They appear here once they are assigned to you." }}><Text>Pills</Text></InventoryMap></SafeAreaProvider>);

  beforeEach(() => { jest.clearAllMocks(); mockAsked.length = 0; mockHasWebView = true; mockMap = { ...base }; });

  it("gives the page the pins once it is ready, then a pin's cards open the property", async () => {
    await show();
    expect(mockInject).not.toHaveBeenCalled();
    await act(async () => { mockSend({ type: "ready" }); });
    expect(mockInject.mock.calls.flat().join("")).toContain('"count":2');
    await act(async () => { mockSend({ type: "select", key: "24.495,54.605,a" }); });
    await fireEvent.press(screen.getByRole("button", { name: /AED 2,810,000/ }));
    expect(onOpen).toHaveBeenCalledWith(first.propertyId);
    await act(async () => { mockSend({ type: "clear" }); });
    expect(screen.queryByRole("button", { name: /AED 2,810,000/ })).toBeNull();
  });

  it("switches the place names between English and Arabic", async () => {
    await show();
    await act(async () => { mockSend({ type: "ready" }); });
    expect(screen.getByRole("radio", { name: "Place names in English" })).toBeChecked();
    await fireEvent.press(screen.getByRole("radio", { name: "Place names in Arabic" }));
    expect(mockInject).toHaveBeenLastCalledWith(expect.stringContaining('setLanguage("ar")'));
    expect(screen.getByRole("radio", { name: "Place names in Arabic" })).toBeChecked();
  });

  it("asks about the area on screen only when one answer cannot carry every pin", async () => {
    const bounds = { south: 24, west: 54, north: 25, east: 55 };
    const { unmount } = await show();
    await act(async () => { mockSend({ type: "move", bounds }); });
    expect(mockAsked.every(asked => asked === null)).toBe(true);
    await unmount();
    mockMap = { ...base, data: { ...result, hasMore: true } };
    await show();
    await act(async () => { mockSend({ type: "move", bounds }); });
    expect(mockAsked).toContainEqual(bounds);
  });

  it("says when it is offline instead of showing the last results as these", async () => {
    mockMap = { ...base, isPlaceholderData: true, fetchStatus: "paused" };
    const { unmount } = await show();
    expect(screen.getByText("No Internet")).toBeOnTheScreen();
    expect(screen.queryByTestId("inventory-map")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(base.refetch).toHaveBeenCalled();
    await unmount();
    // Results it already has stay on the map.
    mockMap = { ...base, fetchStatus: "paused" };
    await show();
    expect(screen.getByTestId("inventory-map")).toBeOnTheScreen();
    await act(async () => { mockSend({ type: "tiles", failed: true }); });
    expect(screen.getByText("Some of the map did not load. Pins still work.")).toBeOnTheScreen();
  });

  it("tells the page how much room the pills and a card really take, before the pins", async () => {
    await show();
    await fireEvent(screen.getByTestId("map-top"), "layout", { nativeEvent: { layout: { height: 140 } } });
    await act(async () => { mockSend({ type: "ready" }); });
    const calls = mockInject.mock.calls.flat() as string[];
    expect(calls[0]).toContain("setSpace(168,");
    expect(calls[1]).toContain("showPins(");
    await act(async () => { mockSend({ type: "select", key: "24.495,54.605,a" }); });
    mockInject.mockClear();
    await fireEvent(screen.getByTestId("map-cards"), "layout", { nativeEvent: { layout: { height: 220 } } });
    expect(mockInject).toHaveBeenCalledWith(expect.stringContaining("setSpace(168,"));
  });

  it("explains itself when there is nothing to draw", async () => {
    mockMap = { ...base, data: { ...result, pins: [], mapped: 0 } };
    const { unmount } = await show();
    expect(screen.getByText("No Locations to Show")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Show List" }));
    expect(onShowList).toHaveBeenCalled();
    await unmount();
    mockMap = { ...base, data: { ...result, pins: [], total: 0, mapped: 0 } };
    const none = await show();
    expect(screen.getByText("They appear here once they are assigned to you.")).toBeOnTheScreen();
    await none.unmount();
    mockMap = { ...base, data: undefined, isError: true, error: new ApiError(403, "FORBIDDEN", "No.") };
    const closed = await show();
    expect(screen.getByText("Not Available")).toBeOnTheScreen();
    await closed.unmount();
    mockMap = { ...base };
    mockHasWebView = false;
    await show();
    expect(screen.getByText("Update the App")).toBeOnTheScreen();
  });
});
