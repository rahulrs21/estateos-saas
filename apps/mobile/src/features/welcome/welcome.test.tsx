import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import WelcomeScreen, { CHANNELS, websiteUrl } from "@/app/welcome";
import { dayPart, seededRandom } from "@/lib/day-night";

const mockPush = jest.fn();
const mockOpen = jest.fn(async (_url: string) => ({ type: "opened" }));
let mockNotice: string | null = null;

jest.mock("expo-router", () => ({ useIsFocused: () => true, router: { push: (...args: unknown[]) => mockPush(...args) } }));
jest.mock("expo-web-browser", () => ({ openBrowserAsync: (url: string) => mockOpen(url) }));
jest.mock("@/auth/session", () => ({ useSession: () => ({ state: { status: "signedOut", notice: mockNotice } }) }));
jest.mock("@/lib/app-config", () => ({ appConfig: () => ({ variant: "staging", apiUrl: "https://estateos-staging.example.app/api-root", firebaseProject: "x" }) }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const screenTree = () => <SafeAreaProvider initialMetrics={metrics}><WelcomeScreen /></SafeAreaProvider>;

describe("Welcome screen", () => {
  beforeEach(() => {
    mockPush.mockClear();
    mockOpen.mockClear();
    mockNotice = null;
  });

  it("shows the website's headline, and reads the drifting channels as one line", async () => {
    await render(screenTree());
    expect(screen.getByRole("header", { name: "Your agency, connected." })).toBeOnTheScreen();
    expect(screen.getByLabelText(`Works with ${CHANNELS.join(", ")}`)).toBeOnTheScreen();
  });

  it("goes to sign-in, and offers no sign-up", async () => {
    await render(screenTree());
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
    expect(mockPush).toHaveBeenCalledWith("/sign-in");
    expect(screen.queryByText(/sign up|get started|create (an )?account/i)).toBeNull();
  });

  it("opens the website the app belongs to", async () => {
    expect(websiteUrl()).toBe("https://estateos-staging.example.app/");
    await render(screenTree());
    await fireEvent.press(screen.getByRole("link", { name: "Learn more about EstateOS" }));
    expect(mockOpen).toHaveBeenCalledWith("https://estateos-staging.example.app/");
  });

  it("shows why the person was signed out", async () => {
    mockNotice = "Your session ended. Sign in again.";
    await render(screenTree());
    expect(screen.getByRole("alert")).toHaveTextContent("Your session ended. Sign in again.");
  });
});

describe("day and night", () => {
  const at = (hour: number, minute = 0) => new Date(2026, 11, 16, hour, minute);

  it("is day from 06:00 to 17:59 on the phone's clock, night otherwise", () => {
    expect(dayPart(at(5, 59))).toBe("night");
    expect(dayPart(at(6, 0))).toBe("day");
    expect(dayPart(at(12, 30))).toBe("day");
    expect(dayPart(at(17, 59))).toBe("day");
    expect(dayPart(at(18, 0))).toBe("night");
    expect(dayPart(at(0, 0))).toBe("night");
  });

  it("draws the same decorative layout every time (seeded)", () => {
    const first = seededRandom(7);
    const second = seededRandom(7);
    const values = Array.from({ length: 5 }, () => first());
    expect(Array.from({ length: 5 }, () => second())).toEqual(values);
    expect(values.every(value => value >= 0 && value < 1)).toBe(true);
  });
});
