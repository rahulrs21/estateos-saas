import Link from "next/link";
import { CircleAlert, LockKeyhole } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { WorkspaceError } from "@/modules/organizations/server/errors";

export function DealAccessState({ error, detail = false, what = "Deals" }: { error: WorkspaceError; detail?: boolean; what?: string }) {
  const setup = error.code === "PROFILE_REQUIRED" || error.code === "ORGANIZATION_REQUIRED";
  const title = setup ? "Choose a company first" : error.status === 404 ? "This deal is not available" : error.status === 403 ? "You don't have access to this" : `${what} couldn't be loaded`;
  return <Card className="py-6 ring-border"><EmptyState icon={error.status === 403 || error.status === 404 ? LockKeyhole : CircleAlert} title={title} description={error.message} className="min-h-80">
    <Link href={setup ? "/onboarding/company" : detail ? "/deals" : "/workspace/dashboard"} className={buttonVariants({ variant: "outline" })}>{setup ? "Choose or create a workspace" : detail ? "Back to deals" : "Back to dashboard"}</Link></EmptyState></Card>;
}
