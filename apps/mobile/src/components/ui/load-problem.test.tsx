import { fireEvent, render, screen } from "@testing-library/react-native";

import { ApiError } from "@/api/client";

import { isUnavailable, LoadProblem } from "./load-problem";

describe("LoadProblem", () => {
  it.each([403, 404, 400])("says a record is unavailable after a %s, without a retry that cannot help", async status => {
    await render(<LoadProblem record="lead" error={new ApiError(status, "X", "You do not have permission to access this company data.")} onRetry={jest.fn()} />);
    expect(screen.getByText("This lead is unavailable")).toBeOnTheScreen();
    expect(screen.getByText("It may have been removed, or it is not available to you.")).toBeOnTheScreen();
    expect(screen.queryByText("Try Again")).toBeNull();
  });

  it("offers to try again when the server or the connection failed", async () => {
    const retry = jest.fn();
    await render(<LoadProblem record="call" error={new ApiError(0, "OFFLINE", "You are offline.")} onRetry={retry} />);
    expect(screen.getByText("You are offline.")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("treats a broken link as unavailable and an unknown failure as worth another try", async () => {
    await render(<LoadProblem record="property" missing error={null} onRetry={jest.fn()} />);
    expect(screen.getByText("This property is unavailable")).toBeOnTheScreen();
    expect(isUnavailable(new Error("boom"))).toBe(false);
  });
});
