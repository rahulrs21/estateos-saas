import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { AccessibilityInfo, View } from "react-native";

import { useFinish } from "@/lib/action-done";
import { setSuccessHold } from "@/lib/action-hold";

import { ActionButton } from "./action-button";
import { SheetHero } from "./rich-form";

const mockToast = jest.fn();
jest.mock("./toast", () => ({ useToast: () => mockToast }));
jest.mock("@/lib/status-bar", () => ({ useLightStatusBar: () => undefined }));

const leave = jest.fn();
let settle: (worked: boolean) => void;

/** A sheet as the app writes them: it saves, and says how that went. */
function Sheet({ message = "Note added", goneAfter = false }: { message?: string; /** The page changes and the button with it, as soon as it has worked. */ goneAfter?: boolean }) {
  const finish = useFinish();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const save = () => {
    setBusy(true);
    setError(null);
    settle = worked => {
      setBusy(false);
      if (!worked) { setError("The note could not be saved."); return; }
      finish(message, leave);
      if (goneAfter) setGone(true);
    };
  };
  return (
    <View>
      <SheetHero title="Add Note" subtitle="For Layla" onClose={leave} />
      {gone ? null : <ActionButton title="Add Note" busyLabel="Saving" busy={busy} failed={Boolean(error)} onPress={save} />}
    </View>
  );
}

const button = () => screen.getByRole("button", { name: "Add Note" });
/** The words on the button; they come in letter by letter. */
const words = () => {
  const read = (node: ReturnType<typeof button> | string): string => (typeof node === "string" ? node : node.children.map(child => read(child as ReturnType<typeof button>)).join(""));
  return read(button()).replace(/\u00A0/g, " ");
};

beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); setSuccessHold(950); });
afterEach(() => { jest.useRealTimers(); setSuccessHold(0); });

describe("Action Button", () => {
  it("says it is working, then that it worked, and only then does the screen move on", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
    await render(<Sheet />);
    expect(words()).toBe("Add Note");
    await fireEvent.press(button());
    expect(words()).toBe("Saving");
    expect(button()).toBeBusy();
    expect(button()).toBeDisabled();

    await act(async () => { settle(true); });
    expect(words()).toBe("Note added");
    expect(announce).toHaveBeenCalledWith("Note added");
    expect(button()).toBeDisabled();
    expect(leave).not.toHaveBeenCalled();
    await act(async () => { jest.advanceTimersByTime(949); });
    expect(leave).not.toHaveBeenCalled();
    await act(async () => { jest.advanceTimersByTime(1); });
    expect(leave).toHaveBeenCalledTimes(1);
    // The button said it, so no message on top as well.
    expect(mockToast).not.toHaveBeenCalled();
    await act(async () => { jest.advanceTimersByTime(1000); });
    expect(words()).toBe("Add Note");
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it("offers another try after a failure, and its own name again once pressed", async () => {
    await render(<Sheet />);
    await fireEvent.press(button());
    await act(async () => { settle(false); });
    expect(words()).toBe("Try Again");
    expect(button()).toBeEnabled();
    await fireEvent.press(button());
    expect(words()).toBe("Saving");
  });

  it("keeps its name when the form itself refused, since nothing was tried", async () => {
    await render(<ActionButton title="Add Note" failed onPress={() => undefined} />);
    await fireEvent.press(button());
    expect(words()).toBe("Add Note");
  });

  it("moves on at once when the sheet is closed while it says so, and only once", async () => {
    await render(<Sheet />);
    await fireEvent.press(button());
    await act(async () => { settle(true); });
    await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
    expect(leave).toHaveBeenCalledTimes(1);
    await act(async () => { jest.advanceTimersByTime(3000); });
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it("does nothing more when the screen is already gone", async () => {
    const { unmount } = await render(<Sheet />);
    await fireEvent.press(button());
    await act(async () => { settle(true); });
    await unmount();
    await act(async () => { jest.advanceTimersByTime(3000); });
    expect(leave).not.toHaveBeenCalled();
  });

  it("still moves on, with a message, when the page under it changes first", async () => {
    await render(<Sheet goneAfter />);
    await fireEvent.press(button());
    await act(async () => { settle(true); });
    await act(async () => { jest.advanceTimersByTime(10); });
    expect(leave).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenCalledWith("Note added");
  });

  it("says Done when the message is too long for a button, and leaves the words to a toast", async () => {
    await render(<Sheet message="Lead added and linked to the conversation" />);
    await fireEvent.press(button());
    await act(async () => { settle(true); });
    expect(words()).toBe("Done");
    expect(mockToast).not.toHaveBeenCalled();
    await act(async () => { jest.advanceTimersByTime(950); });
    expect(mockToast).toHaveBeenCalledWith("Lead added and linked to the conversation");
  });
});
