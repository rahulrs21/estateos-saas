import { router } from "expo-router";

import { ApiError } from "@/api/client";
import { NoInternet, waitsForInternet } from "@/components/ui/offline";
import { RichSheet } from "@/components/ui/rich-sheet";
import { DetailSkeleton } from "@/components/ui/skeleton";

/** What a deal's sheet shows until its deal is here: loading, no internet, why it failed, or why it cannot be used. */
export function DealSheetLoading({ title, query, refused }: {
  title: string; refused: string | null;
  query: { isError: boolean; error: unknown; isPending: boolean; isFetching: boolean; fetchStatus: "fetching" | "paused" | "idle"; refetch: () => unknown };
}) {
  const message = refused ?? (query.isError ? (query.error instanceof ApiError ? query.error.message : "This did not load.") : null);
  const retry = () => { void query.refetch(); };
  return (
    <RichSheet title={title} subtitle=" " onClose={() => router.back()} message={message} action={message && !refused ? { title: "Try Again", busy: query.isFetching, onPress: retry } : null}>
      {message ? null : waitsForInternet(query) ? <NoInternet onRetry={retry} /> : <DetailSkeleton label="Loading the deal" />}
    </RichSheet>
  );
}
