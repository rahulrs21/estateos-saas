import type { MobilePipelineSummary } from "@estateos/shared/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import PipelineSummarySheet from "@/app/(app)/pipeline-summary";

const mockWrite = jest.fn();
let mockSummary: { data?: MobilePipelineSummary; isError: boolean; error: unknown; refetch: jest.Mock };
let mockWriteState: { isPending: boolean; error: unknown };

jest.mock("@/auth/session", () => ({}));
jest.mock("expo-router", () => ({ router: { back: jest.fn(), push: jest.fn() }, useFocusEffect: () => undefined }));
jest.mock("@/features/company/active-company", () => ({ useActiveCompany: () => ({ company: { id: "c1", name: "Demo Realty", role: "OWNER" } }) }));
jest.mock("@/api/pipeline-summary", () => ({ usePipelineSummary: () => mockSummary, useSummarizePipeline: () => ({ mutate: mockWrite, ...mockWriteState }) }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const show = () => render(<SafeAreaProvider initialMetrics={metrics}><PipelineSummarySheet /></SafeAreaProvider>);

describe("Pipeline summary", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSummary = { data: { companyId: "c1", canSummarize: true, latest: null }, isError: false, error: null, refetch: jest.fn() };
    mockWriteState = { isPending: false, error: null };
  });

  it("writes nothing until asked, and shows the server's reason when it is refused", async () => {
    await show();
    expect(mockWrite).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Summarize Pipeline" }));
    expect(mockWrite).toHaveBeenCalledTimes(1);
    mockWriteState = { isPending: false, error: new ApiError(429, "AI_QUOTA_EXCEEDED", "This month's allowance is used up.") };
    await show();
    expect(screen.getByText("This month's allowance is used up.")).toBeOnTheScreen();
  });

  it("shows the last summary with its scope, and points at figures that are not recorded", async () => {
    mockSummary.data = {
      companyId: "c1", canSummarize: false,
      latest: {
        id: "s1", scope: "Whole company", createdAt: "2026-12-07T07:00:00.000Z", unverifiedFigures: ["42"],
        summary: { headline: "40 open leads, most of them new.", observations: ["12 leads have no follow-up."], suggestedFocus: ["Call the new leads."], dataLimitations: [] },
      },
    };
    await show();
    expect(screen.getByText("40 open leads, most of them new.")).toBeOnTheScreen();
    expect(screen.getByText("Call the new leads.")).toBeOnTheScreen();
    expect(screen.getByText("Check these figures; they are not in your records: 42")).toBeOnTheScreen();
    // AI is off: what was written stays, with no button for more.
    expect(screen.queryByRole("button", { name: "Update Summary" })).toBeNull();
  });

  it("retries when it does not load", async () => {
    mockSummary = { data: undefined, isError: true, error: new Error("offline"), refetch: jest.fn() };
    await show();
    await fireEvent.press(screen.getByRole("button", { name: /^Try Again/ }));
    expect(mockSummary.refetch).toHaveBeenCalled();
  });
});
