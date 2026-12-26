import type { MobileContact, MobileContactList, MobileLeadSummary } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { leadsOfContact } from "@/api/contacts";
import ContactScreen from "@/app/(app)/contact/[contactId]";
import ContactsScreen from "@/app/(app)/contacts";

import { contactSubtitle } from "./contact-parts";

const mockPush = jest.fn();
let mockSearches: string[] = [];
let mockList: { data?: { pages: MobileContactList[] }; isPending: boolean; isError: boolean; error: unknown; refetch: jest.Mock; fetchStatus?: string; isPlaceholderData?: boolean; hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: jest.Mock };
let mockContact: MobileContact | undefined;
let mockLeads: MobileLeadSummary[] = [];

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() },
  useLocalSearchParams: () => ({ contactId: "77777777-7777-4777-8777-777777777777" }),
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "AGENT" } }) }));
jest.mock("@/api/calls", () => ({ useCallHistory: () => ({ data: undefined, refetch: jest.fn() }) }));
jest.mock("@/api/meetings", () => ({ useMeetings: () => ({ data: undefined, isError: false, refetch: jest.fn() }) }));
jest.mock("@/api/video-calls", () => ({ useSubjectVideoCalls: () => ({ data: undefined, isError: false, refetch: jest.fn() }) }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => jest.fn() }));
jest.mock("@/api/contacts", () => ({
  ...jest.requireActual("@/api/contacts"),
  useContacts: (_companyId: string, search: string) => { mockSearches.push(search); return mockList; },
  useContact: () => ({ data: mockContact ? { companyId: "c1", role: "AGENT", contact: mockContact } : undefined, isError: false, refetch: jest.fn() }),
  useContactLeads: () => ({ data: mockLeads, isPending: false, isError: false, refetch: jest.fn() }),
}));
jest.mock("@shopify/flash-list", () => ({ FlashList: jest.requireActual("react-native").FlatList }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const contactId = "77777777-7777-4777-8777-777777777777";

const omar: MobileContact = {
  id: contactId, name: "Omar Haddad", email: "omar@example.test", phone: "+971501234567", alternatePhone: null, nationality: "Jordan",
  language: "ar", notes: "Prefers WhatsApp after 6 PM", createdAt: "2026-12-01T06:00:00.000Z", updatedAt: "2026-12-02T06:00:00.000Z",
};
const lead = (id: string, contact: string | null): MobileLeadSummary => ({
  id, name: "Omar Haddad", phone: null, email: null, status: "QUALIFIED", stage: "Qualified", priority: "NORMAL", assignee: null, interest: null,
  budget: null, location: null, channel: null, campaign: null, followUpAt: null, createdAt: "2026-12-01T06:00:00.000Z", archived: false, contactId: contact, topBudget: null,
});
const page = (contacts: MobileContact[], total = contacts.length): MobileContactList => ({ companyId: "c1", role: "AGENT", contacts, total, page: 1, hasNext: false });

beforeEach(() => {
  mockPush.mockClear();
  mockSearches = [];
  mockList = { data: { pages: [page([omar], 31)] }, isPending: false, isError: false, error: null, refetch: jest.fn(), hasNextPage: false, isFetchingNextPage: false, fetchNextPage: jest.fn() };
  mockContact = omar;
  mockLeads = [];
});

describe("Contacts model", () => {
  it("keeps only the leads whose contact is this one, with or without dashes in the ids", () => {
    const found = [lead("a", contactId), lead("b", contactId.replace(/-/g, "")), lead("c", "88888888-8888-4888-8888-888888888888"), lead("d", null)];
    expect(leadsOfContact(found, contactId).map(item => item.id)).toEqual(["a", "b"]);
  });

  it("words the line under a name from the phone and email it has", () => {
    expect(contactSubtitle(omar)).toBe("+971501234567 · omar@example.test");
    expect(contactSubtitle({ phone: null, email: "a@b.test" })).toBe("a@b.test");
    expect(contactSubtitle({ phone: null, email: null })).toBe("No contact details");
  });
});

describe("Contacts list", () => {
  const renderList = () => render(<SafeAreaProvider initialMetrics={metrics}><ContactsScreen /></SafeAreaProvider>);

  it("shows the count and the contacts, and opens one", async () => {
    await renderList();
    expect(screen.getByText("31 contacts")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Omar Haddad, +971501234567 · omar@example.test, Jordan" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/contact/[contactId]", params: { contactId } });
  });

  it("says there is no internet instead of passing the last results off as a new search's", async () => {
    mockList = { ...mockList, fetchStatus: "paused", isPlaceholderData: true };
    const waiting = await renderList();
    expect(screen.getByText("No Internet")).toBeOnTheScreen();
    expect(screen.queryByText("Omar Haddad")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(mockList.refetch).toHaveBeenCalled();
    await waiting.unmount();
    // The right results that could not be refreshed stay, with a note.
    mockList = { ...mockList, isPlaceholderData: false };
    await renderList();
    expect(screen.getByText("Omar Haddad")).toBeOnTheScreen();
    expect(screen.getByText("No internet. This is what loaded last.")).toBeOnTheScreen();
  });

  it("explains an empty list", async () => {
    mockList = { ...mockList, data: { pages: [page([])] } };
    await renderList();
    expect(screen.getByText("No Contacts")).toBeOnTheScreen();
  });
});

describe("Contact", () => {
  const renderContact = () => render(<SafeAreaProvider initialMetrics={metrics}><ContactScreen /></SafeAreaProvider>);

  it("calls, messages on WhatsApp and emails in one tap", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    await renderContact();
    await fireEvent.press(screen.getByRole("button", { name: "Call Omar Haddad" }));
    await fireEvent.press(screen.getByRole("button", { name: "WhatsApp Omar Haddad" }));
    await fireEvent.press(screen.getByRole("button", { name: "Email Omar Haddad" }));
    expect(openURL.mock.calls.map(call => call[0])).toEqual(["tel:+971501234567", "https://wa.me/971501234567", "mailto:omar@example.test"]);
    openURL.mockRestore();
  });

  it("shows the details and notes, and turns actions off when there is nothing to call or write to", async () => {
    mockContact = { ...omar, phone: null, email: null };
    await renderContact();
    expect(screen.getByText("Prefers WhatsApp after 6 PM")).toBeOnTheScreen();
    expect(screen.getByText("No phone or email")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Call Omar Haddad" })).toBeDisabled();
  });

  it("lists the contact's leads and opens one, or says there are none to see", async () => {
    mockLeads = [lead("33333333-3333-4333-8333-333333333333", contactId)];
    await renderContact();
    await fireEvent.press(screen.getByRole("button", { name: /^Omar Haddad, Qualified/ }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/lead/[leadId]", params: { leadId: "33333333-3333-4333-8333-333333333333", from: "card" } });
  });

  it("says when there are no leads this member can see", async () => {
    await renderContact();
    expect(screen.getByText("No leads you can see for this contact.")).toBeOnTheScreen();
  });
});
