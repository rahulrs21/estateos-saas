import type { MobileMessage } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import EmailScreen from "@/app/(app)/email/[conversationId]/[messageId]";

import { ChatMessage } from "./chat-message";

const mockPush = jest.fn();
let mockWebViewAvailable = true;
let mockWebViewProps: Record<string, unknown>[] = [];
let mockEmail: { data?: { html: string | null; removed: boolean }; isPending: boolean; isError: boolean; error: unknown; refetch: jest.Mock };

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() },
  useLocalSearchParams: () => ({ conversationId: "11111111-1111-4111-8111-111111111111", messageId: "22222222-2222-4222-8222-222222222222" }),
  useFocusEffect: () => undefined,
}));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "AGENT" } }) }));
jest.mock("@/api/inbox", () => ({ useEmailHtml: () => mockEmail }));
jest.mock("./attachment-image", () => ({ AttachmentImage: () => null, isPhoto: () => false }));
jest.mock("./email-web-view", () => ({
  ...jest.requireActual("./email-web-view"),
  canShowFormattedEmail: () => mockWebViewAvailable,
  webViewPackage: () => (mockWebViewAvailable
    ? { WebView: (props: Record<string, unknown>) => { mockWebViewProps.push(props); return null; } }
    : null),
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const conversationId = "11111111-1111-4111-8111-111111111111";
const message = (overrides: Partial<MobileMessage> = {}): MobileMessage => ({
  id: "22222222-2222-4222-8222-222222222222", direction: "INBOUND", type: "TEXT", text: "Your weekly listings digest", redacted: false, hasHtml: true,
  deliveryStatus: "DELIVERED", createdAt: "2026-12-17T06:00:00.000Z", author: null, attachments: [], ...overrides,
} as MobileMessage);

beforeEach(() => {
  mockPush.mockClear();
  mockWebViewAvailable = true;
  mockWebViewProps = [];
  mockEmail = { data: { html: '<table><tr><td><img src="https://cdn.example.test/hero.jpg">Hello</td></tr></table>', removed: false }, isPending: false, isError: false, error: null, refetch: jest.fn() };
});

const { emailNavigation } = jest.requireActual<typeof import("./email-web-view")>("./email-web-view");

describe("Email navigation", () => {
  it("loads only its own document, and sends links outside the app", () => {
    expect(emailNavigation("about:blank")).toBe("load");
    expect(emailNavigation("https://example.test/offer")).toBe("open-outside");
    expect(emailNavigation("mailto:agent@example.test")).toBe("open-outside");
    expect(emailNavigation("javascript:alert(1)")).toBe("block");
    expect(emailNavigation("file:///data/secret")).toBe("block");
    expect(emailNavigation("intent://scan#Intent;end")).toBe("block");
  });
});

describe("View email in a chat", () => {
  const renderMessage = (props: Partial<Parameters<typeof ChatMessage>[0]> = {}) => render(
    <ChatMessage message={message()} status={null} conversationId={conversationId} email onOpenFile={jest.fn()} onOpenPhoto={jest.fn()} {...props} />,
  );

  it("opens the email as it was sent", async () => {
    await renderMessage();
    await fireEvent.press(screen.getByRole("button", { name: "View email" }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/email/[conversationId]/[messageId]", params: { conversationId, messageId: message().id } });
  });

  it("offers it for any incoming email, even one whose layout is fetched on first open", async () => {
    await renderMessage({ message: message({ hasHtml: false }) });
    expect(screen.getByRole("button", { name: "View email" })).toBeTruthy();
  });

  it("does not offer it for WhatsApp text, removed content, or an app build without the web view", async () => {
    const { rerender } = await renderMessage({ message: message({ hasHtml: false }), email: false });
    expect(screen.queryByRole("button", { name: "View email" })).toBeNull();
    await rerender(<ChatMessage message={message({ redacted: true })} status={null} conversationId={conversationId} email onOpenFile={jest.fn()} onOpenPhoto={jest.fn()} />);
    expect(screen.queryByRole("button", { name: "View email" })).toBeNull();
    mockWebViewAvailable = false;
    await rerender(<ChatMessage message={message({ text: "Digest" })} status={null} conversationId={conversationId} email onOpenFile={jest.fn()} onOpenPhoto={jest.fn()} />);
    expect(screen.queryByRole("button", { name: "View email" })).toBeNull();
    expect(screen.getByText("Formatted email; update the app to see it here.")).toBeTruthy();
  });
});

describe("Email screen", () => {
  const renderScreen = () => render(<SafeAreaProvider initialMetrics={metrics}><EmailScreen /></SafeAreaProvider>);
  const lastDocument = () => (mockWebViewProps.at(-1)?.source as { html: string }).html;

  it("shows the email with scripts off and remote images held back until asked", async () => {
    await renderScreen();
    const props = mockWebViewProps.at(-1)!;
    expect(props.javaScriptEnabled).toBe(false);
    expect(props.originWhitelist).toEqual(["about:*", "data:*"]);
    expect(lastDocument()).toContain("img-src data: cid:;");
    expect(lastDocument()).toContain('name="viewport"');
    expect(lastDocument()).toContain("Hello");
    expect(screen.getByText("Images are hidden to protect your privacy.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Show the email's images" }));
    expect(lastDocument()).toContain("img-src data: cid: https: http:");
    expect(screen.queryByText("Images are hidden to protect your privacy.")).toBeNull();
  });

  it("explains a removed email, one with no layout, and an app build without the web view", async () => {
    mockEmail = { ...mockEmail, data: { html: null, removed: true } };
    const { rerender } = await renderScreen();
    expect(screen.getByText("This email was removed under your company's retention rules.")).toBeTruthy();
    mockEmail = { ...mockEmail, data: { html: null, removed: false } };
    await rerender(<SafeAreaProvider initialMetrics={metrics}><EmailScreen /></SafeAreaProvider>);
    expect(screen.getByText("This email has no formatted version. Its text is in the conversation.")).toBeTruthy();
    mockEmail = { ...mockEmail, data: { html: "<p>Hi</p>", removed: false } };
    mockWebViewAvailable = false;
    await rerender(<SafeAreaProvider initialMetrics={metrics}><EmailScreen /></SafeAreaProvider>);
    expect(screen.getByText("Update the app to see formatted emails. Its text is in the conversation.")).toBeTruthy();
  });
});
