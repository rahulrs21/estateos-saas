import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { setGlass } from "@/theme/glass";

import { FloatingTabBar, heldBack, scrollStep, tabAt, type FloatingTab, type ScrollTrack } from "./floating-tab-bar";

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

const TABS: FloatingTab[] = [
  { key: "today", label: "Today", icon: "house", iconSelected: "houseFill" },
  { key: "leads", label: "Leads", icon: "people", iconSelected: "peopleFill" },
  { key: "inbox", label: "Inbox", icon: "bubble", iconSelected: "bubbleFill", badge: "3" },
];

describe("FloatingTabBar", () => {
  it("offers each tab as a tab, with the selected one marked and the unread count read out", async () => {
    await render(<SafeAreaProvider initialMetrics={metrics}><FloatingTabBar tabs={TABS} selected={1} onSelect={jest.fn()} /></SafeAreaProvider>);
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(screen.getByRole("tab", { name: "Leads" })).toBeSelected();
    expect(screen.getByRole("tab", { name: "Today" })).not.toBeSelected();
    expect(screen.getByRole("tab", { name: "Inbox, 3 unread" })).toBeOnTheScreen();
  });

  it("reports the tab that was tapped", async () => {
    const onSelect = jest.fn();
    await render(<SafeAreaProvider initialMetrics={metrics}><FloatingTabBar tabs={TABS} selected={0} onSelect={onSelect} /></SafeAreaProvider>);
    await fireEvent.press(screen.getByRole("tab", { name: "Inbox, 3 unread" }));
    expect(onSelect).toHaveBeenCalledWith(2);
  });
});

describe("scrolling the bar away", () => {
  const fresh = (): ScrollTrack => ({ y: 0, anchor: 0, hidden: false });
  const run = (track: ScrollTrack, positions: number[], max = 2000) => positions.map(y => scrollStep(track, y, max));

  it("hides after a deliberate scroll down into the content, and shows again on the way back up", () => {
    const track = fresh();
    expect(run(track, [10, 60, 80, 120])).toEqual([null, true, null, null]);
    expect(run(track, [118, 115, 105])).toEqual([null, null, false]);
  });

  it("ignores small jitters in either direction", () => {
    const track = fresh();
    run(track, [100, 200]);
    expect(track.hidden).toBe(true);
    expect(run(track, [196, 199, 194])).toEqual([null, null, null]);
    expect(track.hidden).toBe(true);
  });

  it("always shows near the top, and ignores the bounce past either end", () => {
    const track = fresh();
    run(track, [100, 300]);
    expect(scrollStep(track, -20, 2000)).toBeNull();
    expect(scrollStep(track, 2050, 2000)).toBeNull();
    expect(track.hidden).toBe(true);
    expect(scrollStep(track, 20, 2000)).toBe(false);
  });
});

describe("the glass lens", () => {
  it("rests on the nearest tab, or on the one a flick was carrying it to", () => {
    expect(tabAt(70, 0, 70, 5)).toBe(1);
    expect(tabAt(100, 0, 70, 5)).toBe(1);
    expect(tabAt(110, 0, 70, 5)).toBe(2);
    expect(tabAt(70, 900, 70, 5)).toBe(2);
    expect(tabAt(140, -900, 70, 5)).toBe(1);
  });

  it("never lands past either end, nor on nothing before the bar is measured", () => {
    expect(tabAt(-30, -5000, 70, 5)).toBe(0);
    expect(tabAt(290, 5000, 70, 5)).toBe(4);
    expect(tabAt(100, 0, 0, 5)).toBe(0);
  });

  it("follows the finger on the bar, and less and less past its ends", () => {
    expect(heldBack(120, 280)).toBe(120);
    expect(heldBack(300, 280)).toBeGreaterThan(280);
    expect(heldBack(300, 280)).toBeLessThan(300);
    expect(heldBack(-400, 280)).toBeGreaterThan(-40);
  });

  it("keeps every tab a tab in the Liquid Glass look", async () => {
    await act(async () => setGlass(true));
    const onSelect = jest.fn();
    await render(<SafeAreaProvider initialMetrics={metrics}><FloatingTabBar tabs={TABS} selected={1} onSelect={onSelect} /></SafeAreaProvider>);
    expect(screen.getByRole("tab", { name: "Leads" })).toBeSelected();
    await fireEvent.press(screen.getByRole("tab", { name: "Today" }));
    expect(onSelect).toHaveBeenCalledWith(0);
    await act(async () => setGlass(false));
  });
});
