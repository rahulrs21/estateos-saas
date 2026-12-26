"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** A secret that is shown a single time, with a copy button. */
export function SecretOnce({ value, label, testId }: { value: string; label: string; testId: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(value); setCopied(true); }
    catch { toast.error("It could not be copied. Select the text and copy it yourself."); }
  }
  return <div className="flex items-center gap-2 rounded-lg border bg-muted/40 p-2">
    <code aria-label={label} className="min-w-0 flex-1 text-xs break-all select-all" data-testid={testId}>{value}</code>
    <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? "Copied" : "Copy"}</Button>
  </div>;
}
