import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Alert } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import AccountScreen from "@/app/(app)/account";

const mockBack = jest.fn();
const mockPush = jest.fn();
const mockSignOut = jest.fn(() => Promise.resolve());
const mockUnregister = jest.fn(() => Promise.resolve());
const mockEnablePush = jest.fn(() => Promise.resolve(true));
const mockSetLock = jest.fn((_next: boolean) => Promise.resolve(null));
const mockSaveAppearance = jest.fn();
let mockPermission = "undetermined";
let mockCompanies = 1;
let mockHeldOff = false;
let mockRole = "OWNER";

jest.mock("expo-router", () => ({
  router: { back: () => mockBack(), push: (...args: unknown[]) => mockPush(...args) },
  useFocusEffect: () => undefined,
}));
jest.mock("@/auth/session", () => ({ useSession: () => ({ signOut: mockSignOut }) }));
jest.mock("@/features/company/active-company", () => ({
  useActiveCompany: () => ({
    company: { id: "c1", name: "Demo Realty", role: mockRole },
    me: {
      user: { uid: "u1", email: "rahul@example.com", displayName: "Rahul DXB" },
      companies: Array.from({ length: mockCompanies }, (_, index) => ({ id: `c${index + 1}`, name: `Company ${index + 1}`, role: "OWNER" })),
      activeCompany: { id: "c1", name: "Demo Realty", role: "OWNER" },
      hasPendingInvitations: false,
    },
  }),
}));
jest.mock("@/api/approvals", () => ({ usePendingApprovalCount: (_company: string, enabled: boolean) => (enabled ? 2 : undefined) }));
jest.mock("@/api/queries", () => ({ useTaskCount: () => ({ data: 3 }) }));
jest.mock("@/features/lock/app-lock", () => ({ useAppLock: () => ({ enabled: false, method: "Face ID", setEnabled: mockSetLock }) }));
jest.mock("@/features/push/push-provider", () => ({ usePush: () => ({ permission: mockPermission, enable: mockEnablePush, unregister: mockUnregister }) }));
jest.mock("@/features/appearance/appearance", () => ({ readAppearance: () => ({ mode: "system", glass: false }), saveAppearance: (choice: unknown) => mockSaveAppearance(choice) }));
jest.mock("@/theme/glass", () => ({ ...jest.requireActual<object>("@/theme/glass"), useGlassHeldOff: () => mockHeldOff }));
jest.mock("@/lib/app-config", () => ({
  appConfig: () => ({ variant: "staging", apiUrl: "https://staging.example.com" }),
  variantLabels: { development: "Development", staging: "Staging", production: "Production" },
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const renderAccount = () => render(<SafeAreaProvider initialMetrics={metrics}><AccountScreen /></SafeAreaProvider>);

describe("Account", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPermission = "undetermined";
    mockCompanies = 1;
    mockHeldOff = false;
    mockRole = "OWNER";
  });

  it("shows who is signed in, and opens tasks and notifications", async () => {
    await renderAccount();
    expect(screen.getByLabelText("Rahul DXB, rahul@example.com, Owner at Demo Realty")).toBeOnTheScreen();
    expect(screen.getByText("You belong to one company.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Tasks and agenda, 3 open" }));
    expect(mockPush).toHaveBeenCalledWith("/agenda");
    await fireEvent.press(screen.getByRole("button", { name: "Notifications" }));
    expect(mockPush).toHaveBeenCalledWith("/notifications");
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(mockBack).toHaveBeenCalled();
  });

  it("opens the approvals that wait, and hides them from agents", async () => {
    const view = await renderAccount();
    await fireEvent.press(screen.getByRole("button", { name: "Approvals, 2 waiting" }));
    expect(mockPush).toHaveBeenCalledWith("/approvals");
    await view.unmount();
    mockRole = "AGENT";
    await renderAccount();
    expect(screen.queryByText("Approvals")).toBeNull();
  });

  it("switches company only when there is another one", async () => {
    mockCompanies = 2;
    await renderAccount();
    await fireEvent.press(screen.getByRole("button", { name: "Demo Realty, Owner" }));
    expect(mockPush).toHaveBeenCalledWith("/switch-company");
  });

  it("changes the appearance, the app lock and notifications", async () => {
    await renderAccount();
    await fireEvent.press(screen.getByRole("tab", { name: "Dark" }));
    expect(mockSaveAppearance).toHaveBeenCalledWith({ mode: "dark", glass: false });
    expect(screen.getByRole("tab", { name: "Dark" })).toBeSelected();
    await fireEvent.press(screen.getByRole("switch", { name: "App lock" }));
    expect(mockSetLock).toHaveBeenCalledWith(true);
    await fireEvent.press(screen.getByRole("button", { name: "Phone notifications, Off" }));
    expect(mockEnablePush).toHaveBeenCalled();
  });

  it("turns Liquid Glass on and off, and keeps it when the mode changes", async () => {
    await renderAccount();
    expect(screen.getByRole("switch", { name: "Liquid Glass" })).not.toBeChecked();
    await fireEvent.press(screen.getByRole("switch", { name: "Liquid Glass" }));
    expect(mockSaveAppearance).toHaveBeenLastCalledWith({ mode: "system", glass: true });
    expect(screen.getByRole("switch", { name: "Liquid Glass" })).toBeChecked();
    await fireEvent.press(screen.getByRole("tab", { name: "Light" }));
    expect(mockSaveAppearance).toHaveBeenLastCalledWith({ mode: "light", glass: true });
    await fireEvent.press(screen.getByRole("switch", { name: "Liquid Glass" }));
    expect(mockSaveAppearance).toHaveBeenLastCalledWith({ mode: "light", glass: false });
  });

  it("says why Liquid Glass is off when the phone asks for solid surfaces", async () => {
    mockHeldOff = true;
    await renderAccount();
    expect(screen.getByRole("switch", { name: "Liquid Glass" })).toBeDisabled();
    expect(screen.getByText(/^Off while Reduce Transparency is on/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("switch", { name: "Liquid Glass" }));
    expect(mockSaveAppearance).not.toHaveBeenCalled();
  });

  it("does not offer turning on notifications when the phone cannot have them", async () => {
    mockPermission = "unavailable";
    await renderAccount();
    expect(screen.queryByRole("button", { name: /Phone notifications/ })).toBeNull();
    expect(screen.getByLabelText("Phone notifications, Not available")).toBeOnTheScreen();
  });

  it("asks before signing out, and removes this phone from push first", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await renderAccount();
    await fireEvent.press(screen.getByRole("button", { name: "Sign Out" }));
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    expect(buttons.map(button => button.text)).toEqual(["Cancel", "Sign Out"]);
    await act(async () => { buttons[1]?.onPress?.(); });
    expect(mockUnregister).toHaveBeenCalled();
    expect(mockSignOut).toHaveBeenCalled();
  });
});
