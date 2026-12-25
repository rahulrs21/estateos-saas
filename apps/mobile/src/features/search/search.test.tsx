import type { MobileContact, MobileInventoryItem, MobileLeadSummary } from "@estateos/shared/mobile";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import SearchScreen from "@/app/(app)/search";
import { demoInventoryItems } from "@/mocks";

import { nothingFound, searchListItems, type SearchSource, type SearchSources } from "./search-model";

const mockPush = jest.fn();
const mockRemember = jest.fn();
const mockAsked: { list: string; search: string; enabled: boolean }[] = [];
type Query = { data?: { pages: Record<string, unknown>[] }; isPending: boolean; isError: boolean; error: unknown; hasNextPage: boolean; isFetchingNextPage: boolean; refetch: jest.Mock; fetchStatus?: string; isPlaceholderData?: boolean; fetchNextPage: jest.Mock };
let mockLeads: Query;
let mockContacts: Query;
let mockProperties: Query;
let mockRecent: string[] = [];

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({ router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() }, useFocusEffect: () => undefined }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "AGENT" } }) }));
jest.mock("@/api/leads", () => ({
  ...jest.requireActual("@/api/leads"),
  useLeadList: (_company: string, filters: { search: string }, enabled: boolean) => { mockAsked.push({ list: "leads", search: filters.search, enabled }); return mockLeads; },
}));
jest.mock("@/api/contacts", () => ({ useContacts: (_company: string, search: string, enabled: boolean) => { mockAsked.push({ list: "contacts", search, enabled }); return mockContacts; } }));
jest.mock("@/api/inventory", () => ({
  ...jest.requireActual("@/api/inventory"),
  useInventory: (_company: string, filters: { search: string }, enabled: boolean) => { mockAsked.push({ list: "properties", search: filters.search, enabled }); return mockProperties; },
}));
jest.mock("@/api/inbox", () => ({ useFileSource: () => ({ data: undefined }) }));
jest.mock("@/features/search/recent-searches", () => ({ useRecentSearches: () => ({ terms: mockRecent, remember: mockRemember, clear: jest.fn() }) }));
jest.mock("@shopify/flash-list", () => ({ FlashList: jest.requireActual("react-native").FlatList }));

const lead = (id: string, name: string): MobileLeadSummary => ({
  id, name, phone: null, email: null, status: "NEW", stage: "New", priority: "NORMAL", assignee: null, interest: null, budget: null, location: null,
  channel: null, campaign: null, followUpAt: null, createdAt: "2026-12-01T06:00:00.000Z", archived: false, contactId: null, topBudget: null,
});
const omar: MobileContact = {
  id: "p1", name: "Omar Haddad", email: "omar@example.test", phone: null, alternatePhone: null, nationality: null, language: null, notes: null,
  createdAt: "2026-12-01T06:00:00.000Z", updatedAt: "2026-12-01T06:00:00.000Z",
};
const property: MobileInventoryItem = demoInventoryItems[0]!;
const fourLeads = ["Omar A", "Omar B", "Omar C", "Omar D"].map((name, index) => lead(`l${index}`, name));

const source = <T,>(items: T[], overrides: Partial<SearchSource<T>> = {}): SearchSource<T> => ({ items, total: items.length, loading: false, error: null, hidden: false, ...overrides });
const sources = (overrides: Partial<SearchSources> = {}): SearchSources => ({ leads: source(fourLeads), contacts: source([omar]), properties: source([property]), ...overrides });

describe("Search model", () => {
  it("shows the first three of each kind in one order, with See All only when there are more", () => {
    const items = searchListItems("all", sources());
    expect(items.map(item => item.type)).toEqual(["header", "lead", "lead", "lead", "header", "contact", "header", "property"]);
    expect(items.filter(item => item.type === "header").map(item => [item.title, item.total, item.more])).toEqual([["Leads", 4, true], ["Contacts", 1, false], ["Properties", 1, false]]);
  });

  it("keeps a place for a list still answering, and says which one failed without hiding the rest", () => {
    const items = searchListItems("all", sources({ leads: source<MobileLeadSummary>([], { loading: true, total: null }), contacts: source<MobileContact>([], { error: "Offline", total: null }) }));
    expect(items.map(item => item.type)).toEqual(["header", "loading", "header", "error", "header", "property"]);
  });

  it("leaves out kinds with no match and lists the member may not read", () => {
    const some = sources({ contacts: source<MobileContact>([]), properties: source<MobileInventoryItem>([], { hidden: true }) });
    expect(searchListItems("all", some).map(item => item.type)).toEqual(["header", "lead", "lead", "lead"]);
    expect(nothingFound("all", some)).toBe(false);
    expect(nothingFound("contacts", some)).toBe(true);
    expect(nothingFound("all", { ...some, leads: source<MobileLeadSummary>([]) })).toBe(true);
    // A list that is still answering or failed is not "nothing found".
    expect(nothingFound("all", { ...some, leads: source<MobileLeadSummary>([], { loading: true }) })).toBe(false);
    expect(nothingFound("all", { ...some, leads: source<MobileLeadSummary>([], { error: "Offline" }) })).toBe(false);
  });

  it("shows everything of one kind", () => {
    expect(searchListItems("leads", sources())).toHaveLength(4);
  });
});

describe("Search screen", () => {
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
  const query = (page: Record<string, unknown> | null): Query => ({
    data: page ? { pages: [page] } : undefined, isPending: !page, isError: false, error: null, hasNextPage: false, isFetchingNextPage: false, refetch: jest.fn(), fetchNextPage: jest.fn(),
  });
  const refused = (error: unknown): Query => ({ ...query(null), isPending: false, isError: true, error });
  const search = async (text: string) => {
    await fireEvent.changeText(screen.getByLabelText("Search leads, contacts and properties"), text);
    await act(async () => { jest.advanceTimersByTime(400); });
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockAsked.length = 0;
    mockRecent = [];
    mockLeads = query({ leads: fourLeads, total: 12 });
    mockContacts = query({ contacts: [omar], total: 1 });
    mockProperties = query({ items: [property], total: 1 });
  });
  afterEach(() => jest.useRealTimers());
  const open = () => render(<SafeAreaProvider initialMetrics={metrics}><SearchScreen /></SafeAreaProvider>);

  it("asks for nothing until there are two letters, and offers recent searches", async () => {
    mockRecent = ["marina"];
    await open();
    expect(screen.getByText("Search Everything")).toBeOnTheScreen();
    await search("o");
    expect(mockAsked.every(asked => !asked.enabled)).toBe(true);
    await search("");
    await fireEvent.press(screen.getByRole("button", { name: "Search marina" }));
    await act(async () => { jest.advanceTimersByTime(400); });
    expect(mockAsked.slice(-3)).toEqual(["leads", "contacts", "properties"].map(list => ({ list, search: "marina", enabled: true })));
  });

  it("finds all three, opens a result and remembers the search", async () => {
    await open();
    await search("omar");
    expect(screen.getByRole("header", { name: "Leads, 12" })).toBeOnTheScreen();
    expect(screen.queryByText("Omar D")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: /^Omar Haddad/ }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/contact/[contactId]", params: { contactId: "p1" } });
    expect(mockRemember).toHaveBeenCalledWith("omar");
    await fireEvent.press(screen.getByRole("button", { name: /^Omar A/ }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/lead/[leadId]", params: { leadId: "l0", from: "card" } });
  });

  it("shows every lead from See All", async () => {
    await open();
    await search("omar");
    await fireEvent.press(screen.getByRole("button", { name: "See all leads" }));
    expect(screen.getByRole("tab", { name: "Leads, 12" })).toBeSelected();
    expect(screen.getByText("Omar D")).toBeOnTheScreen();
    expect(screen.queryByText("Omar Haddad")).toBeNull();
  });

  it("leaves out a list the server refuses this member, and retries one that failed", async () => {
    mockProperties = refused(new ApiError(403, "FORBIDDEN", "You cannot see inventory."));
    mockContacts = refused(new ApiError(0, "OFFLINE", "You are offline."));
    await open();
    await search("omar");
    expect(screen.queryByRole("tab", { name: /^Properties/ })).toBeNull();
    expect(screen.queryByText("You cannot see inventory.")).toBeNull();
    expect(screen.getByText("You are offline.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockContacts.refetch).toHaveBeenCalled();
  });

  it("says there is no internet once, and never shows the last search's results as this one's", async () => {
    const waiting = (from: Query): Query => ({ ...from, fetchStatus: "paused", isPlaceholderData: true });
    mockLeads = waiting(mockLeads); mockContacts = waiting(mockContacts); mockProperties = waiting(mockProperties);
    const all = await open();
    await search("emma");
    expect(screen.getAllByText("No Internet")).toHaveLength(1);
    expect(screen.queryByText("Omar A")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    for (const list of [mockLeads, mockContacts, mockProperties]) expect(list.refetch).toHaveBeenCalled();
    await all.unmount();
    // One kind already answered: it shows, and the others say why they do not.
    mockLeads = query({ leads: fourLeads, total: 12 });
    await open();
    await search("omar");
    expect(screen.getByText("Omar A")).toBeOnTheScreen();
    expect(screen.queryByText("Omar Haddad")).toBeNull();
  });

  it("says when nothing matches", async () => {
    mockLeads = query({ leads: [], total: 0 });
    mockContacts = query({ contacts: [], total: 0 });
    mockProperties = query({ items: [], total: 0 });
    await open();
    await search("zzz");
    expect(screen.getByText("No Results")).toBeOnTheScreen();
  });
});
