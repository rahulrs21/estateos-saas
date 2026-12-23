import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { GuestCall } from "@/modules/video-calls/components/guest-call";
import { publicCall } from "@/modules/video-calls/server/public";

// The address is the invitation, so it must not leak to other sites or to search engines.
export const metadata: Metadata = { title: "Join video call", robots: { index: false, follow: false }, referrer: "no-referrer" };

async function GuestCallContent({ params }: { params: Promise<{ key: string }> }) {
  await connection();
  const { key } = await params;
  const call = await publicCall(key);
  if (!call) return <main className="grid min-h-dvh place-items-center bg-muted/40 p-5"><div className="w-full max-w-md space-y-2 rounded-2xl border bg-card p-6 text-center"><h1 className="text-lg font-semibold">This link is not valid</h1><p className="text-sm text-muted-foreground">The call may be over, or the link was replaced. Ask your agent for a new one.</p></div></main>;
  return <GuestCall callKey={key} call={call} />;
}

export default function GuestCallPage({ params }: { params: Promise<{ key: string }> }) {
  return <Suspense fallback={<main className="grid min-h-dvh place-items-center bg-muted/40 text-sm text-muted-foreground"><p role="status">Opening the call…</p></main>}><GuestCallContent params={params} /></Suspense>;
}
