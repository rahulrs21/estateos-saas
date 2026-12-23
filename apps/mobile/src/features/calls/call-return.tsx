import { useCallReturn } from "./place-call";

/** Listens, for the signed-in company, for the member coming back from a call. Draws nothing. */
export function CallReturn({ companyId }: { companyId: string }) {
  useCallReturn(companyId);
  return null;
}
