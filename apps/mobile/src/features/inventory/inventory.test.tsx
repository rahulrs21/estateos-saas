import type { MobileInventoryList } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import type { InventoryFilters } from "@/api/inventory";
import InventoryScreen from "@/app/(app)/(tabs)/inventory/index";
import { demoInventoryItems } from "@/mocks";

import { heroLines, inventoryFilters, inventoryListItems, priceOf, rowLines, segmentLabels, statusOf } from "./inventory-model";

const mockPush = jest.fn();
let mockFilters: InventoryFilters[] = [];
let mockList: Record<string, unknown> & { data?: { pages: MobileInventoryList[] }; isPending: boolean; isError: boolean; error: unknown; refetch: jest.Mock };

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({ router: { push: (...args: unknown[]) => mockPush(...args) }, Stack: { Screen: () => null } }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "AGENT" } }) }));
jest.mock("@/api/inventory", () => ({
  ...jest.requireActual("@/api/inventory"),
  useInventory: (_companyId: string, filters: InventoryFilters) => { mockFilters.push(filters); return mockList; },
}));
jest.mock("@/api/inbox", () => ({ useFileSource: () => ({ data: undefined }) }));
jest.mock("@shopify/flash-list", () => ({ FlashList: jest.requireActual("react-native").FlatList }));

const [marisol, marjan, majaz] = demoInventoryItems as [typeof demoInventoryItems[0], typeof demoInventoryItems[0], typeof demoInventoryItems[0]];
const page = (items = demoInventoryItems): MobileInventoryList => ({ companyId: "c1", view: "properties", items, total: 30, page: 1, hasNext: false, counts: { properties: 30, listings: 22 } });

describe("Inventory model", () => {
  it("words the hero card and rows as the design does", () => {
    expect(heroLines(marisol)).toEqual({ eyebrow: "OFF PLAN · YAS ISLAND", price: "AED 2,810,000", detail: "Marisol Yas Gardens · 3 bd · 4 ba · 2,350 sq ft" });
    expect(rowLines(marjan)).toEqual({ price: "AED 2,035,000", detail: "Qasr Marjan Shores · 2 bd" });
    expect(statusOf(marjan)).toEqual({ label: "Available", color: "successText" });
    expect(statusOf(majaz)).toEqual({ label: "Reserved", color: "warningText" });
    expect(priceOf({ price: "AED 120,000", rentalPeriod: "YEARLY" })).toBe("AED 120,000 / year");
    expect(priceOf({ price: null, rentalPeriod: null })).toBe("Price on request");
    expect(segmentLabels({ properties: 30, listings: 22 })).toEqual(["Properties 30", "Listings 22"]);
  });

  it("filters both segments from the status menu", () => {
    expect(inventoryFilters("properties", "available", "yas")).toEqual({ view: "properties", search: "yas", propertyStatus: "AVAILABLE", listingStatus: "ACTIVE" });
    expect(inventoryFilters("listings", "all", "")).toEqual({ view: "listings", search: "", propertyStatus: null, listingStatus: null });
  });

  it("makes the first result the hero and groups the rest", () => {
    expect(inventoryListItems(demoInventoryItems).map(item => (item.type === "hero" ? "hero" : `${item.first ? "first" : ""}${item.last ? "last" : ""}`))).toEqual(["hero", "first", "last"]);
    expect(inventoryListItems([])).toEqual([]);
  });
});

describe("Inventory screen", () => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  const renderInventory = () => render(<SafeAreaProvider initialMetrics={metrics}><InventoryScreen /></SafeAreaProvider>);
  const base = { isPending: false, isError: false, error: null, hasNextPage: false, isFetchingNextPage: false, refetch: jest.fn(), fetchNextPage: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    mockFilters = [];
    mockList = { ...base, data: { pages: [page()] } };
  });

  it("shows the hero and the list, and opens a property", async () => {
    await renderInventory();
    expect(screen.getByText("OFF PLAN · YAS ISLAND")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "AED 1,335,000, Qasr Majaz Lakeside · 2 bd, Reserved" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/property/[propertyId]", params: { propertyId: "demo-p-009" } });
  });

  it("switches to listings from the segments", async () => {
    await renderInventory();
    expect(mockFilters.at(-1)?.view).toBe("properties");
    await fireEvent(screen.getByLabelText("View"), "change", { nativeEvent: { selectedSegmentIndex: 1 } });
    expect(mockFilters.at(-1)?.view).toBe("listings");
  });

  it("explains an empty inventory, and the server's reason when it is refused", async () => {
    mockList = { ...base, data: { pages: [page([])] } };
    const { rerender } = await renderInventory();
    expect(screen.getByText("No Properties")).toBeOnTheScreen();
    mockList = { ...base, data: undefined, isError: true, error: new Error("forbidden") };
    await rerender(<SafeAreaProvider initialMetrics={metrics}><InventoryScreen /></SafeAreaProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockList.refetch).toHaveBeenCalled();
  });
});
