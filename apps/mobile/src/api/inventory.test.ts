import { DEFAULT_INVENTORY_FILTERS, inventoryListPath, inventoryMediaPath, isPropertyId } from "./inventory";
import { sameCompany } from "./leads";

jest.mock("@/auth/session", () => ({}));

describe("inventory requests", () => {
  it("ask for a segment, both statuses, a search and a page", () => {
    expect(inventoryListPath(DEFAULT_INVENTORY_FILTERS, 1)).toBe("/api/mobile/inventory?view=properties&propertyStatus=AVAILABLE&listingStatus=ACTIVE&page=1");
    expect(inventoryListPath({ view: "listings", search: " yas ", propertyStatus: null, listingStatus: null }, 2)).toBe("/api/mobile/inventory?view=listings&search=yas&page=2");
  });

  it("only send property IDs that are UUIDs", () => {
    expect(isPropertyId("22222222-2222-4222-8222-222222222222")).toBe(true);
    expect(isPropertyId("../leads")).toBe(false);
  });

  it("encode media IDs in the photo address", () => {
    expect(inventoryMediaPath("a/b")).toBe("/api/inventory/media/a%2Fb/content");
  });
});

describe("company checks", () => {
  it("treat the same company ID with or without dashes as one company", () => {
    // The server's database writes UUIDs without dashes; /api/me writes them with dashes.
    expect(sameCompany("11111111111141118111111111111111", "11111111-1111-4111-8111-111111111111")).toBe(true);
    expect(sameCompany("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222")).toBe(false);
  });
});
