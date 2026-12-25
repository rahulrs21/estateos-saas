import { fireEvent, render, screen } from "@testing-library/react-native";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { NoInternet, OfflineNote, waitsForInternet } from "./offline";

describe("Without internet", () => {
  it("knows a wait for the first answer or a new one from a refresh that could not run", () => {
    expect(waitsForInternet({ fetchStatus: "paused" })).toBe(true);
    expect(waitsForInternet({ fetchStatus: "paused", data: {}, isPlaceholderData: true })).toBe(true);
    expect(waitsForInternet({ fetchStatus: "paused", data: {} })).toBe(false);
    expect(waitsForInternet({ fetchStatus: "fetching" })).toBe(false);
    expect(waitsForInternet({ fetchStatus: "idle", data: {} })).toBe(false);
  });

  it("notes only results that are right but could not be refreshed", async () => {
    const text = "No internet. This is what loaded last.";
    const note = await render(<OfflineNote query={{ fetchStatus: "paused", data: {} }} />);
    expect(screen.getByText(text)).toBeOnTheScreen();
    for (const query of [{ fetchStatus: "idle", data: {} }, { fetchStatus: "fetching", data: {} }, { fetchStatus: "paused" }]) {
      await note.rerender(<OfflineNote query={query} />);
      expect(screen.queryByText(text)).toBeNull();
    }
  });

  it("offers to try again", async () => {
    const onRetry = jest.fn();
    await render(<NoInternet onRetry={onRetry} />);
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    expect(onRetry).toHaveBeenCalled();
  });

  // Offline a refresh waits for the internet, so a spinner that only follows the refresh never stops.
  it("stops the refresh spinner on every screen that can be pulled to refresh", () => {
    const files = ["src/app", "src/features"].flatMap(root => readdirSync(root, { recursive: true, encoding: "utf8" }).map(name => join(root, name)))
      .filter(name => name.endsWith(".tsx") && !name.endsWith(".test.tsx"));
    const refreshing = files.filter(name => readFileSync(name, "utf8").includes("<RefreshControl"));
    expect(refreshing.length).toBeGreaterThan(15);
    expect(refreshing.filter(name => !/refreshing=\{refreshing && \w+\.fetchStatus !== "paused"\}/.test(readFileSync(name, "utf8")))).toEqual([]);
  });
});
