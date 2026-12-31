"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { leadRequest, LeadRequestError } from "@/modules/leads/client";
import { CLASH_CODE } from "../model";

/** One change at a time. A caller that shows the result refreshes the page itself afterwards: a refresh rebuilds the lead's section and would close what it shows. A clash is not an error: the form shows it and the person may save anyway. */
export function useCalendarAction(organizationId: string) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [clash, setClash] = useState("");
  async function run(path: string, body: unknown, message: string, onResult?: (result: unknown) => void) {
    if (pending) return false;
    setPending(true); setError(""); setClash("");
    try {
      const result = await leadRequest<unknown>(path, "POST", body, organizationId);
      toast.success(message);
      if (onResult) onResult(result); else router.refresh();
      return true;
    } catch (caught) {
      if (caught instanceof LeadRequestError && caught.code === CLASH_CODE) setClash(caught.message);
      else setError(caught instanceof Error ? caught.message : "This change couldn't be saved. Please try again.");
      return false;
    } finally { setPending(false); }
  }
  /** Another time or person makes an earlier warning meaningless. */
  const reset = () => { setError(""); setClash(""); };
  return { run, pending, error, setError, clash, reset };
}
