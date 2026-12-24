import { LONGEST_SIDE, photoName, photosAvailable, targetSize, type Photo } from "./photos";

const mockPicker = { requestCameraPermissionsAsync: jest.fn(), launchCameraAsync: jest.fn(), launchImageLibraryAsync: jest.fn() };
const mockResize = jest.fn();
let mockInstalled = true;

jest.mock("expo", () => ({ requireOptionalNativeModule: () => (mockInstalled ? {} : null) }));
jest.mock("expo-image-picker", () => mockPicker);
jest.mock("expo-file-system", () => ({ File: class { size = 900_000; uri: string; constructor(uri: string) { this.uri = uri; } } }));
jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg" },
  ImageManipulator: {
    manipulate: (uri: string) => ({ resize: mockResize, renderAsync: async () => ({ saveAsync: async (options: unknown) => ({ uri: `${uri}#${JSON.stringify(options)}` }) }) }),
  },
}));

const load = () => {
  let loaded!: typeof import("./photos");
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- a fresh copy, so each test decides what the build includes
  jest.isolateModules(() => { loaded = require("./photos"); });
  return loaded;
};
const asset = (uri: string, width = 4000, height = 3000) => ({ uri, width, height });

describe("photos", () => {
  beforeEach(() => { jest.clearAllMocks(); mockInstalled = true; });

  it("makes large photos smaller on their longest side and never enlarges one", () => {
    expect(targetSize({ width: 4000, height: 3000 })).toEqual({ width: LONGEST_SIDE, height: null });
    expect(targetSize({ width: 3000, height: 4000 })).toEqual({ width: null, height: LONGEST_SIDE });
    expect(targetSize({ width: LONGEST_SIDE, height: 1000 })).toBeNull();
  });

  it("names photos by their Dubai time, in characters a request header can carry", () => {
    const now = new Date("2026-12-24T20:05:09Z");
    expect(photoName(now)).toBe("photo-20261225-000509.jpg");
    expect(photoName(now, 2)).toBe("photo-20261225-000509-3.jpg");
  });

  it("writes the camera's photo again as a smaller JPEG, which leaves its location behind", async () => {
    mockPicker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
    mockPicker.launchCameraAsync.mockResolvedValue({ canceled: false, assets: [asset("file:///camera.heic")] });
    const outcome = await load().takePhoto();
    expect(outcome.status).toBe("ok");
    const [photo] = (outcome as { photos: Photo[] }).photos;
    expect(photo).toMatchObject({ mimeType: "image/jpeg", size: 900_000 });
    expect(photo?.file.uri).toBe('file:///camera.heic#{"format":"jpeg","compress":0.8}');
    expect(mockResize).toHaveBeenCalledWith({ width: LONGEST_SIDE, height: null });
  });

  it("does not open the camera without permission, and says when only Settings can help", async () => {
    mockPicker.requestCameraPermissionsAsync.mockResolvedValueOnce({ granted: false, canAskAgain: true }).mockResolvedValueOnce({ granted: false, canAskAgain: false });
    const photos = load();
    expect(await photos.takePhoto()).toEqual({ status: "denied", settings: false });
    expect(await photos.takePhoto()).toEqual({ status: "denied", settings: true });
    expect(mockPicker.launchCameraAsync).not.toHaveBeenCalled();
  });

  it("keeps to the limit when choosing, even on phones that ignore it, and treats closing as cancelling", async () => {
    mockPicker.launchImageLibraryAsync.mockResolvedValueOnce({ canceled: false, assets: [asset("a"), asset("b"), asset("c")] }).mockResolvedValueOnce({ canceled: true, assets: null });
    const photos = load();
    const outcome = await photos.choosePhotos(2);
    expect((outcome as { photos: Photo[] }).photos).toHaveLength(2);
    expect(await photos.choosePhotos()).toEqual({ status: "cancelled" });
  });

  it("is not offered by a build without the photo libraries", async () => {
    mockInstalled = false;
    const photos = load();
    expect(photos.photosAvailable()).toBe(false);
    expect(await photos.takePhoto()).toEqual({ status: "cancelled" });
    expect(typeof photosAvailable).toBe("function");
  });
});
