import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireSession } from "@/lib/auth/session";
import { CalendarAccessState } from "@/modules/calendar/components/calendar-access-state";
import { CalendarPage } from "@/modules/calendar/components/calendar-page";
import { getCalendarData } from "@/modules/calendar/server/views";
import type { CalendarData } from "@/modules/calendar/types";
import { WorkspaceError } from "@/modules/organizations/server/errors";

export const metadata: Metadata = { title: "Calendar" };
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Content({ searchParams }: { searchParams: SearchParams }) {
  await requireSession();
  let data: CalendarData;
  try { data = await getCalendarData(await searchParams); }
  catch (error) { if (error instanceof WorkspaceError) return <CalendarAccessState error={error} />; throw error; }
  return <CalendarPage data={data} />;
}
export default function Page({ searchParams }: { searchParams: SearchParams }) {
  return <Suspense fallback={<PageSkeleton />}><Content searchParams={searchParams} /></Suspense>;
}
