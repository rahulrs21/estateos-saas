import { clearPrivateFiles, downloadPrivateFile, forgetCacheCopy, pickPdf } from "./private-files";

const mockDeleted: string[] = [];
const mockDownload = jest.fn();
const mockPick = jest.fn();
const mockList = jest.fn((): string[] => []);
jest.mock("expo-file-system", () => {
  const path = (parts: unknown[]) => parts.map(part => (typeof part === "string" ? part : (part as { uri: string }).uri)).join("/").replace(/([^:/])\/+/g, "$1/");
  class Entry { uri: string; exists = true; constructor(...parts: unknown[]) { this.uri = path(parts); } create() {} delete() { mockDeleted.push(this.uri); } }
  class File extends Entry {
    get name() { return decodeURIComponent(this.uri.split("/").pop()!); }
    static downloadFileAsync(...args: unknown[]): unknown { return mockDownload(...args); }
    static pickFileAsync(...args: unknown[]): unknown { return mockPick(...args); }
    static preview = jest.fn();
  }
  return {
    Paths: { cache: { uri: "file:///cache/" } }, File,
    Directory: class extends Entry { list(): unknown { return mockList().map((name: string) => new File(this.uri, name)); } },
  };
});
beforeEach(() => { mockDeleted.length = 0; jest.clearAllMocks(); });

describe("private files", () => {
  it("empties the folder before the next file, and names it by its ID", async () => {
    mockDownload.mockImplementation(async (_url: string, target: { uri: string }) => target);
    const uri = await downloadPrivateFile({ uri: "https://x.test/f", headers: { Authorization: "Bearer t" } }, "abc-1", "../Passport of Huda.PDF");
    expect(uri).toBe("file:///cache/private/abc-1.pdf");
    expect(mockDeleted).toEqual(["file:///cache/private", "file:///cache/picked"]);
  });

  it("deletes copies in the app's cache, never the member's own file", () => {
    forgetCacheCopy("file:///cache/ImagePicker/a.jpg");
    forgetCacheCopy("content://downloads/passport.pdf");
    forgetCacheCopy("file:///storage/emulated/0/Download/passport.pdf");
    expect(mockDeleted).toEqual(["file:///cache/ImagePicker/a.jpg"]);
    clearPrivateFiles();
    expect(mockDeleted).toHaveLength(3);
  });

  it("takes a PDF of up to 20 MB and says why it refuses anything else", async () => {
    const choose = (file: object) => { mockPick.mockResolvedValueOnce({ canceled: false, result: file }); return pickPdf(); };
    expect(await choose({ uri: "file:///inbox/form.pdf", name: "form.pdf", type: "application/pdf", size: 100 })).toMatchObject({ status: "ok", paper: { name: "form.pdf", mimeType: "application/pdf" } });
    expect(await choose({ uri: "file:///inbox/form.docx", name: "form.docx", type: "application/msword", size: 100 })).toEqual({ status: "refused", message: "Choose a PDF file." });
    expect(await choose({ uri: "file:///inbox/big.pdf", name: "big.pdf", type: "application/pdf", size: 21 * 1024 * 1024 })).toEqual({ status: "refused", message: "Files must be 20 MB or smaller." });
    mockPick.mockResolvedValueOnce({ canceled: true });
    expect(await pickPdf()).toEqual({ status: "cancelled" });
  });

  it("reads an Android file from a copy, because only the copy has its name", async () => {
    const copy = jest.fn();
    const choose = (names: string[]) => {
      mockList.mockReturnValueOnce(names);
      mockPick.mockResolvedValueOnce({ canceled: false, result: { uri: "content://downloads/document/msf%3A1000481574", name: "msf:1000481574", type: "application/pdf", size: 100, copy } });
      return pickPdf();
    };
    const outcome = await choose(["Form%20B%20signed.pdf"]);
    expect(outcome).toMatchObject({ status: "ok", paper: { name: "Form B signed.pdf", file: { uri: "file:///cache/picked/Form%20B%20signed.pdf" } } });
    expect(copy).toHaveBeenCalledWith(expect.objectContaining({ uri: "file:///cache/picked" }));
    expect(await choose([])).toMatchObject({ status: "ok", paper: { name: "document.pdf" } });
  });
});
