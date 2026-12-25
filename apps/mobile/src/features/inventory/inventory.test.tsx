import type { MobileInventoryList } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ActionSheetIOS } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import type { InventoryFilters } from "@/api/inventory";
import InventoryScreen from "@/app/(app)/(tabs)/inventory/index";
import { demoInventoryItems } from "@/mocks";

import { heroLines, inventoryFilters, inventoryListItems, priceOf, rowLines, statusOf } from "./inventory-model";

const mockPush = jest.fn();
let mockRole = "AGENT";
let mockFilters: InventoryFilters[] = [];
let mockList: Record<string, unknown> & { data?: { pages: MobileInventoryList[] }; isPending: boolean; isError: boolean; error: unknown; refetch: jest.Mock };

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({ router: { push: (...args: unknown[]) => mockPush(...args) }, Stack: { Screen: () => null }, useFocusEffect: () => undefined }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: mockRole } }) }));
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
  });

  it("filters both segments from the status menu", () => {
    expect(inventoryFilters("properties", "available", "yas")).toEqual({ view: "properties", search: "yas", propertyStatus: "AVAILABLE", listingStatus: "ACTIVE" });
    expect(inventoryFilters("listings", "all", "")).toEqual({ view: "listings", search: "", propertyStatus: null, listingStatus: null });
  });

  it("makes the first result the hero and the rest cards", () => {
    expect(inventoryListItems(demoInventoryItems).map(item => item.type)).toEqual(["hero", "row", "row"]);
    expect(inventoryListItems([])).toEqual([]);
  });
});

describe("Inventory screen", () => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  const renderInventory = () => render(<SafeAreaProvider initialMetrics={metrics}><InventoryScreen /></SafeAreaProvider>);
  const base = { isPending: false, isError: false, error: null, hasNextPage: false, isFetchingNextPage: false, refetch: jest.fn(), fetchNextPage: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    mockRole = "AGENT";
    mockFilters = [];
    mockList = { ...base, data: { pages: [page()] } };
  });

  it("shows the counts, the hero and the cards, and opens a property", async () => {
    await renderInventory();
    expect(screen.getByText("30 properties · 22 listings")).toBeOnTheScreen();
    expect(screen.getByText("OFF PLAN · YAS ISLAND")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "AED 1,335,000, Qasr Majaz Lakeside · 2 bd, Reserved" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/property/[propertyId]", params: { propertyId: "demo-p-009" } });
  });

  it("tells an agent why the list is empty, and everyone else where to add", async () => {
    mockList = { ...base, data: { pages: [{ ...page([]), total: 0 }] } };
    const { unmount } = await renderInventory();
    expect(screen.getByText("Properties and listings appear here once they are assigned to you.")).toBeOnTheScreen();
    await unmount();
    mockRole = "OWNER";
    await renderInventory();
    expect(screen.getByText("Properties and listings are added on the EstateOS web app.")).toBeOnTheScreen();
  });

  it("says inventory is closed to a manager instead of offering to try again", async () => {
    mockRole = "MANAGER";
    mockList = { ...base, data: undefined, isError: true, error: new ApiError(403, "FORBIDDEN", "Inventory access requires a verified branch.") };
    await renderInventory();
    expect(screen.getByText("Not Available")).toBeOnTheScreen();
    expect(screen.getByText(/not open to managers yet/)).toBeOnTheScreen();
    expect(screen.queryByText("Try Again")).toBeNull();
  });

  it("says there is no internet instead of passing the last results off as a new search's", async () => {
    mockList = { ...mockList, fetchStatus: "paused", isPlaceholderData: true };
    const waiting = await renderInventory();
    expect(screen.getByText("No Internet")).toBeOnTheScreen();
    expect(screen.queryByText("AED 2,810,000")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockList.refetch).toHaveBeenCalled();
    await waiting.unmount();
    // The right results that could not be refreshed stay, with a note.
    mockList = { ...mockList, isPlaceholderData: false };
    await renderInventory();
    expect(screen.getByText("AED 2,810,000")).toBeOnTheScreen();
    expect(screen.getByText("No internet. This is what loaded last.")).toBeOnTheScreen();
  });

  it("switches to listings from the pills", async () => {
    await renderInventory();
    expect(mockFilters.at(-1)?.view).toBe("properties");
    expect(screen.getByRole("tab", { name: "Properties, 30" })).toBeSelected();
    await fireEvent.press(screen.getByRole("tab", { name: "Listings, 22" }));
    expect(mockFilters.at(-1)?.view).toBe("listings");
  });

  it("filters by status from the filter button's sheet", async () => {
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation(() => undefined);
    await renderInventory();
    expect(screen.getByText("Showing: Available")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Status, Available" }));
    expect(sheet.mock.calls[0]?.[0].options).toEqual(["Available", "Reserved", "Sold", "Rented", "All", "Cancel"]);
    await act(async () => { sheet.mock.calls[0]?.[1](1); });
    expect(mockFilters.at(-1)).toMatchObject({ propertyStatus: "RESERVED", listingStatus: "UNDER_OFFER" });
    expect(screen.getByText("Showing: Reserved")).toBeOnTheScreen();
  });

  it("explains an empty inventory, and the server's reason when it is refused", async () => {
    mockList = { ...base, data: { pages: [page([])] } };
    const { rerender } = await renderInventory();
    expect(screen.getByText("No Properties Yet")).toBeOnTheScreen();
    mockList = { ...base, data: undefined, isError: true, error: new Error("forbidden") };
    await rerender(<SafeAreaProvider initialMetrics={metrics}><InventoryScreen /></SafeAreaProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockList.refetch).toHaveBeenCalled();
  });
});
