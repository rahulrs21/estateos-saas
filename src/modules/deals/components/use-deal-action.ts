"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { leadRequest } from "@/modules/leads/client";

/** One change at a time, with the server's own words when it refuses. The page reloads its data afterwards. */
export function useDealAction(organizationId: string) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function run<T = unknown>(path: string, body: unknown, message: string, method: "POST" | "PATCH" = "POST"): Promise<T | null> {
    if (pending) return null;
    setPending(true); setError("");
    try {
      const result = await leadRequest<T>(path, method, body, organizationId);
      toast.success(message);
      router.refresh();
      return result;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "This change couldn't be saved. Please try again.");
      return null;
    } finally { setPending(false); }
  }
  return { run, pending, error, setError };
}
