import { initialPropertyValues, propertyBody, propertyRecordSchema } from "@estateos/shared/mobile";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { useSaveProperty } from "./inventory-forms";

const mockRequest = jest.fn();
jest.mock("@/auth/session", () => ({ useSession: () => ({ api: { request: (...args: unknown[]) => mockRequest(...args) } }), useIdentity: () => ({ uid: "u1" }) }));

const id = "22222222-2222-4222-8222-222222222222", company = "11111111-1111-4111-8111-111111111111";
const record = (extra = {}) => propertyRecordSchema.parse({
  id, organizationId: company, propertyReference: "P-1", propertyType: "VILLA", marketType: "SECONDARY", areaUnit: "SQFT", latitude: 25.1, longitude: 55.2, mapDisplayMode: "EXACT",
  referencePriceMinor: "100000", occupancyStatus: "VACANT", inventoryStatus: "DRAFT", ...extra,
});
const edited = (price: string) => {
  const form = propertyBody({ ...initialPropertyValues(record()), price });
  if (!form.ok) throw new Error(form.message);
  return form.body;
};
const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity } } });
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const saving = async (price: string) => {
  const { result } = await renderHook(() => useSaveProperty(company), { wrapper });
  let outcome: unknown;
  await act(async () => { outcome = await result.current.mutateAsync({ opened: record(), body: edited(price) }).catch(error => error); });
  return outcome;
};

beforeEach(() => mockRequest.mockReset());

it("reads the property again and sends the member's change on top of it, for this company", async () => {
  mockRequest.mockResolvedValueOnce(record({ internalNotes: "Keys at reception" })).mockResolvedValueOnce({});
  expect(await saving("2000")).toEqual({ id, changed: true });
  const [path, options] = mockRequest.mock.calls[1];
  expect(path).toBe(`/api/inventory/properties/${id}`);
  expect(options).toMatchObject({ method: "PATCH", organizationId: company, body: { referencePriceMinor: "200000", internalNotes: "Keys at reception", latitude: 25.1, longitude: 55.2 } });
});

it("sends nothing when nothing changed, or when someone else changed the same thing", async () => {
  mockRequest.mockResolvedValueOnce(record());
  expect(await saving("1000")).toEqual({ id, changed: false });
  mockRequest.mockResolvedValueOnce(record({ referencePriceMinor: "300000" }));
  expect(await saving("2000")).toMatchObject({ status: 409 });
  expect(mockRequest).toHaveBeenCalledTimes(2);
});
