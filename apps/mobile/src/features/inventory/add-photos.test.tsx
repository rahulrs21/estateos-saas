import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ActionSheetIOS } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ApiError } from "@/api/client";
import { canAddPhotos } from "@/api/inventory";

import { AddPhotosButton, addedMessage } from "./add-photos";

const mockRequest = jest.fn();
const mockToast = jest.fn();
const mockTake = jest.fn();
const mockChoose = jest.fn();
let mockAvailable = true;

jest.mock("@/auth/session", () => ({ useSession: () => ({ api: { request: mockRequest } }) }));
jest.mock("@/components/ui/toast", () => ({ useToast: () => mockToast }));
jest.mock("@/lib/photos", () => ({ photosAvailable: () => mockAvailable, takePhoto: () => mockTake(), choosePhotos: () => mockChoose() }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
const photo = (name: string) => ({ file: { arrayBuffer: async () => new ArrayBuffer(3) }, name, mimeType: "image/jpeg", size: 3 });
const show = (role: "OWNER" | "ADMIN" | "MANAGER" | "AGENT" = "ADMIN") => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } } })}>
    <SafeAreaProvider initialMetrics={metrics}><AddPhotosButton companyId="c1" role={role} propertyId="p1" /></SafeAreaProvider>
  </QueryClientProvider>,
);

/** Opens the choices and picks one (0: Take Photo, 1: Choose from Phone). */
async function pick(index: number) {
  const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation(() => undefined);
  await fireEvent.press(screen.getByRole("button", { name: "Add Photos" }));
  expect(sheet.mock.calls[0]?.[0].options).toEqual(["Take Photo", "Choose from Phone", "Cancel"]);
  await act(async () => { sheet.mock.calls[0]?.[1](index); });
}

describe("Add Photos", () => {
  beforeEach(() => { jest.restoreAllMocks(); jest.clearAllMocks(); mockAvailable = true; mockRequest.mockReset(); });

  it("is for owners and administrators, as on the server, in builds that can take photos", async () => {
    expect((["OWNER", "ADMIN", "MANAGER", "AGENT"] as const).filter(canAddPhotos)).toEqual(["OWNER", "ADMIN"]);
    const agent = await show("AGENT");
    expect(screen.queryByRole("button", { name: "Add Photos" })).toBeNull();
    await agent.unmount();
    mockAvailable = false;
    await show("OWNER");
    expect(screen.queryByRole("button", { name: "Add Photos" })).toBeNull();
  });

  it("sends each chosen photo to the property for the company on screen", async () => {
    mockChoose.mockResolvedValue({ status: "ok", photos: [photo("a.jpg"), photo("b.jpg")] });
    mockRequest.mockResolvedValue({ id: "m1" });
    await show();
    await pick(1);
    expect(mockRequest).toHaveBeenCalledTimes(2);
    expect(mockRequest).toHaveBeenLastCalledWith("/api/inventory/media", expect.objectContaining({
      method: "POST",
      organizationId: "c1",
      raw: expect.objectContaining({
        contentType: "image/jpeg",
        headers: { "x-inventory-parent-type": "properties", "x-inventory-parent-id": "p1", "x-inventory-media-kind": "PROPERTY_PHOTO", "x-file-name": "b.jpg" },
      }),
    }));
    expect(mockToast).toHaveBeenCalledWith("2 photos added", undefined);
    expect(screen.getByRole("button", { name: "Add Photos" })).toBeEnabled();
  });

  it("carries on past one bad photo, but stops when every photo would be refused", async () => {
    mockChoose.mockResolvedValue({ status: "ok", photos: [photo("a.jpg"), photo("b.jpg"), photo("c.jpg")] });
    mockRequest.mockRejectedValueOnce(new ApiError(415, "FILE_SIGNATURE_MISMATCH", "The file is not a photo.")).mockResolvedValue({ id: "m1" });
    const first = await show();
    await pick(1);
    expect(mockRequest).toHaveBeenCalledTimes(3);
    expect(mockToast).toHaveBeenCalledWith("2 photos added, 1 not added. The file is not a photo.", "error");
    await first.unmount();

    mockRequest.mockReset().mockRejectedValue(new ApiError(403, "FORBIDDEN", "You cannot change inventory."));
    await show();
    await pick(1);
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockToast).toHaveBeenLastCalledWith("The photos were not added. You cannot change inventory.", "error");
  });

  it("stays quiet when the camera is closed, and words a single photo", async () => {
    mockTake.mockResolvedValue({ status: "cancelled" });
    await show();
    await pick(0);
    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockToast).not.toHaveBeenCalled();
    expect(addedMessage({ added: 1, failed: 0, reason: null })).toEqual({ text: "1 photo added" });
    expect(addedMessage({ added: 0, failed: 1, reason: null })).toEqual({ text: "The photo was not added. Try again.", tone: "error" });
  });
});
