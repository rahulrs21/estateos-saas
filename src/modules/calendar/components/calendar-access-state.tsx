import Link from "next/link";
import { CircleAlert, LockKeyhole } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { WorkspaceError } from "@/modules/organizations/server/errors";

export function CalendarAccessState({ error }: { error: WorkspaceError }) {
  const setup = error.code === "PROFILE_REQUIRED" || error.code === "ORGANIZATION_REQUIRED";
  return <Card className="py-6 ring-border"><EmptyState icon={error.status === 403 ? LockKeyhole : CircleAlert} title={setup ? "Choose a company first" : error.status === 403 ? "You don't have access to this" : "The calendar couldn't be loaded"} description={error.message} className="min-h-80">
    <Link href={setup ? "/onboarding/company" : "/workspace/dashboard"} className={buttonVariants({ variant: "outline" })}>{setup ? "Choose or create a workspace" : "Back to dashboard"}</Link></EmptyState></Card>;
}
