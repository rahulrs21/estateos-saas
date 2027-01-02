import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { headers } from "next/headers";
import { connection } from "next/server";
import { ClientBooking } from "@/modules/calendar/components/client-booking";
import { limitBookingPage, publicBooking } from "@/modules/calendar/server/booking";
import type { PublicBooking } from "@/modules/calendar/types";
import { WorkspaceError } from "@/modules/organizations/server/errors";

// The address is the client's key, so it must not leak to other sites or to search engines.
export const metadata: Metadata = { title: "Book a viewing", robots: { index: false, follow: false }, referrer: "no-referrer" };

const Notice = ({ title, children }: { title: string; children: ReactNode }) =>
  <main className="grid min-h-dvh place-items-center bg-muted/40 p-5"><div className="w-full max-w-md space-y-2 rounded-2xl border bg-card p-6 text-center"><h1 className="text-lg font-semibold">{title}</h1><p className="text-sm leading-6 text-muted-foreground">{children}</p></div></main>;

async function Content({ params }: { params: Promise<{ key: string }> }) {
  await connection();
  const { key } = await params;
  let booking: PublicBooking | null;
  try { await limitBookingPage(await headers()); booking = await publicBooking(key); }
  catch (error) { if (error instanceof WorkspaceError) return <Notice title="This page can't be shown right now">Please wait a moment and open the link again.</Notice>; throw error; }
  if (!booking) return <Notice title="This link is not valid">It may have expired or been replaced. Please ask your agent for a new one.</Notice>;
  return <ClientBooking bookingKey={key} booking={booking} />;
}

export default function Page({ params }: { params: Promise<{ key: string }> }) {
  return <Suspense fallback={<main className="grid min-h-dvh place-items-center bg-muted/40 text-sm text-muted-foreground"><p role="status">Loading the available times…</p></main>}><Content params={params} /></Suspense>;
}
