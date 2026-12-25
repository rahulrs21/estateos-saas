import type { MobileLeadForm } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import LeadFormScreen from "@/app/(app)/lead-form";

const mockSave = jest.fn();
let mockForm: { data?: MobileLeadForm; isPending: boolean; isError: boolean; error: unknown; refetch: jest.Mock };

jest.mock("@/auth/session", () => ({}));
jest.mock("@/components/ui/toast", () => ({ useToast: () => jest.fn() }));
jest.mock("expo-router", () => ({
  useFocusEffect: () => undefined,
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ leadId: "44444444-4444-4444-8444-444444444444" }),
  usePreventRemove: () => () => undefined,
  Stack: { Screen: () => null },
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "OWNER" } }) }));
jest.mock("@/api/leads", () => ({ useLeadForm: () => mockForm, useSaveLead: () => ({ mutate: mockSave, isPending: false, isSuccess: false }) }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const lead: NonNullable<MobileLeadForm["lead"]> = {
  id: "44444444-4444-4444-8444-444444444444", status: "QUALIFIED", archived: false, fullName: "Karim Mansour", email: "karim@example.net",
  phone: "+447700900050", alternatePhone: null, nationality: "Egyptian", sourceId: "22222222-2222-4222-8222-222222222222", source: null,
  propertyInterest: null, preferredLocation: "Dubai Hills Estate", propertyType: "Villa", transactionType: "BUY", budgetMin: 6_260_000, budgetMax: 9_010_000,
  currency: "AED", bedroomPreference: "4", priority: "NORMAL", branchId: null, assignedMembershipId: null,
};
const form: MobileLeadForm = {
  companyId: "c1", membershipId: "11111111-1111-4111-8111-111111111111", role: "OWNER", canManageAssignments: true,
  sources: [{ id: "22222222-2222-4222-8222-222222222222", name: "Website", sourceType: "MANUAL" }], branches: [],
  assignees: [{ id: "33333333-3333-4333-8333-333333333333", name: "Bany Cart" }], campaigns: [], fromConversation: null, lead,
};
const renderForm = () => render(<SafeAreaProvider initialMetrics={metrics}><LeadFormScreen /></SafeAreaProvider>);

beforeEach(() => {
  mockSave.mockClear();
  mockForm = { data: form, isPending: false, isError: false, error: null, refetch: jest.fn() };
});

describe("Edit Lead", () => {
  it("shows the lead's details in the rich sheet and saves them to the web's endpoint", async () => {
    await renderForm();
    expect(screen.getByText("Edit Lead")).toBeTruthy();
    expect(screen.getByDisplayValue("Karim Mansour")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Lead source, Website" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Assigned agent, Unassigned" })).toBeTruthy();
    await fireEvent.changeText(screen.getByDisplayValue("Egyptian"), "Jordanian");
    await fireEvent.press(screen.getByRole("button", { name: "Save Changes" }));
    const request = mockSave.mock.calls[0]?.[0];
    expect(request).toMatchObject({ method: "PATCH" });
    expect(request.body).toMatchObject({ fullName: "Karim Mansour", nationality: "Jordanian", budgetMin: 6_260_000 });
  });

  it("explains a refused value under its field instead of sending", async () => {
    await renderForm();
    await fireEvent.changeText(screen.getByDisplayValue("Karim Mansour"), "");
    await fireEvent.press(screen.getByRole("button", { name: "Save Changes" }));
    expect(mockSave).not.toHaveBeenCalled();
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
  });

  it("explains an archived lead and an unavailable one", async () => {
    mockForm = { ...mockForm, data: { ...form, lead: { ...lead, archived: true } } };
    const { rerender } = await renderForm();
    expect(screen.getByText("Archived leads cannot be edited")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save Changes" })).toBeNull();
    mockForm = { data: undefined, isPending: false, isError: true, error: new (jest.requireActual("@/api/client").ApiError)(404, "NOT_FOUND", "Not found"), refetch: jest.fn() };
    await rerender(<SafeAreaProvider initialMetrics={metrics}><LeadFormScreen /></SafeAreaProvider>);
    expect(screen.getByText("This lead is unavailable")).toBeTruthy();
  });
});
