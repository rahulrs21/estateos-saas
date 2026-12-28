import {
  contentStatusSchema, decodeContentLines, draftAnswerSchema, draftListAnswerSchema, sourceOptionsSchema, templatesAnswerSchema, versionAnswerSchema,
  type ContentEvent, type ContentType, type DraftAnswer, type DraftList, type DraftStatus, type DraftView, type LocaleContent, type SourceKind,
} from "@estateos/shared/content";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";

import { useSession } from "@/auth/session";
import { SAVES } from "@/lib/haptics";

import { ApiError } from "./client";
import { copilotKeys } from "./copilot";
import { isLeadId, queryString } from "./leads";

/*
 * AI Content through the web Content Studio's endpoints (docs/AI_CONTENT_STUDIO.md): the server
 * checks the member's access to each record, their allowance and who may approve. Keys start with
 * the company ID, so switching company drops them.
 */

export const contentKeys = {
  all: (companyId: string) => [companyId, "ai-content"] as const,
  status: (companyId: string) => [companyId, "ai-content", "status"] as const,
  lists: (companyId: string) => [companyId, "ai-content", "drafts"] as const,
  list: (companyId: string, filters: DraftFilters) => [companyId, "ai-content", "drafts", filters] as const,
  draft: (companyId: string, draftId: string) => [companyId, "ai-content", "draft", draftId] as const,
  version: (companyId: string, draftId: string, versionNumber: number) => [companyId, "ai-content", "draft", draftId, "version", versionNumber] as const,
};

export interface DraftFilters { search: string; view: DraftView; scope: "MINE" | "COMPANY" }

const PAGE = 20;
const path = (draftId: string) => {
  if (!isLeadId(draftId)) throw new ApiError(0, "INVALID_PATH", "This draft is unavailable.");
  return `/api/ai/content/drafts/${draftId}`;
};

export function useContentStatus(companyId: string) {
  const { api } = useSession();
  return useQuery({
    queryKey: contentKeys.status(companyId),
    queryFn: ({ signal }) => api.request("/api/ai/content/status", { schema: contentStatusSchema, signal }),
    staleTime: 60_000,
  });
}

export function useDrafts(companyId: string, filters: DraftFilters) {
  const { api } = useSession();
  return useInfiniteQuery({
    queryKey: contentKeys.list(companyId, filters),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => api.request(
      `/api/ai/content/drafts?${queryString({ limit: PAGE, offset: pageParam, view: filters.view, scope: filters.scope, search: filters.search || null })}`,
      { schema: draftListAnswerSchema, signal },
    ),
    getNextPageParam: (last: DraftList, _pages, offset) => (last.hasNext ? offset + PAGE : undefined),
    placeholderData: keepPreviousData,
  });
}

export function useDraft(companyId: string, draftId: string) {
  const { api } = useSession();
  return useQuery({
    queryKey: contentKeys.draft(companyId, draftId),
    enabled: isLeadId(draftId),
    queryFn: ({ signal }) => api.request(path(draftId), { schema: draftAnswerSchema, signal }),
  });
}

export function useDraftVersion(companyId: string, draftId: string, versionNumber: number) {
  const { api } = useSession();
  return useQuery({
    queryKey: contentKeys.version(companyId, draftId, versionNumber),
    enabled: isLeadId(draftId) && Number.isInteger(versionNumber) && versionNumber > 0,
    queryFn: ({ signal }) => api.request(`${path(draftId)}/versions/${versionNumber}`, { schema: versionAnswerSchema, signal }),
  });
}

/** Records to write about, from the same lists and role rules as the rest of the CRM. */
export function useSourceOptions(companyId: string, kind: SourceKind, search: string, enabled: boolean) {
  const { api } = useSession();
  return useQuery({
    queryKey: [...contentKeys.all(companyId), "sources", kind, search],
    enabled,
    queryFn: ({ signal }) => api.request(`/api/ai/content/sources?${queryString({ kind, search: search || null })}`, { schema: sourceOptionsSchema, signal }),
  });
}

/** The one record the form was opened on; the server answers 404 when the member may not use it. */
export function useSourceOption(companyId: string, kind: SourceKind, id: string) {
  const { api } = useSession();
  return useQuery({
    queryKey: [...contentKeys.all(companyId), "source", kind, id],
    enabled: isLeadId(id),
    queryFn: async ({ signal }) => (await api.request(`/api/ai/content/sources?${queryString({ kind, id })}`, { schema: sourceOptionsSchema, signal })).options[0] ?? null,
  });
}

/** The company's templates for this content type; written and changed on the web. */
export function useContentTemplates(companyId: string, type: ContentType) {
  const { api } = useSession();
  return useQuery({
    queryKey: [...contentKeys.all(companyId), "templates", type],
    queryFn: ({ signal }) => api.request(`/api/ai/content/templates?${queryString({ contentType: type })}`, { schema: templatesAnswerSchema, signal }),
    staleTime: 60_000,
  });
}

export type DraftChange =
  | { action: "save"; expectedRevision: number; title: string; content: { en?: LocaleContent; ar?: LocaleContent } }
  | { action: "status"; expectedRevision: number; status: DraftStatus }
  | { action: "restore"; expectedRevision: number; versionNumber: number };

/** Saves, moves or restores a draft. The server refuses a change based on an older revision. */
export function useChangeDraft(companyId: string, draftId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: ({ action, ...body }: DraftChange) => api.request(action === "save" ? path(draftId) : `${path(draftId)}/${action}`, {
      method: action === "save" ? "PATCH" : "POST", body, schema: draftAnswerSchema, organizationId: companyId,
    }),
    onSuccess: (answer: DraftAnswer) => queryClient.setQueryData(contentKeys.draft(companyId, draftId), answer),
    onError: error => {
      // Changed by someone else meanwhile: show what it is now.
      if (error instanceof ApiError && error.status === 409) void queryClient.invalidateQueries({ queryKey: contentKeys.draft(companyId, draftId), exact: true });
    },
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: contentKeys.lists(companyId) }); },
  });
}

export function useDeleteDraft(companyId: string, draftId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: () => api.request(path(draftId), { method: "DELETE", schema: z.unknown(), organizationId: companyId }),
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: contentKeys.lists(companyId) }); },
  });
}

/** Reads the progress of a draft being written. The saved draft's ID, or the reason there is none. */
export async function readContentStream(body: ReadableStream<Uint8Array>, onEvent: (event: ContentEvent) => void): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let draftId: string | null = null;
  const take = (text: string) => {
    const { events, rest } = decodeContentLines(text);
    for (const event of events) {
      if (event.type === "error") throw new ApiError(event.retryable ? 503 : 400, event.code, event.message);
      if (event.type === "done") draftId = event.draftId;
      onEvent(event);
    }
    return rest;
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer = take(buffer + decoder.decode(value, { stream: true }));
  }
  take(`${buffer}\n`);
  if (!draftId) throw new ApiError(0, "STREAM_INTERRUPTED", "The connection closed before the draft finished. Check your drafts before you try again.");
  return draftId;
}

export interface WritingProgress { stage: "starting" | "writing" | "checking" | "saving"; characters: number }

/**
 * Claude writes a new draft, or a new version of one, and the server saves it. `progress` is null
 * when nothing is being written. Stopping, or leaving the screen, ends the request.
 */
export function useWriteContent(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState<WritingProgress | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  const { mutateAsync } = useMutation({
    meta: SAVES,
    mutationFn: async ({ draftId, body, signal }: { draftId: string | null; body: Record<string, unknown>; signal: AbortSignal }) => {
      const stream = await api.stream(draftId ? `${path(draftId)}/generate` : "/api/ai/content/generate", { body, organizationId: companyId, signal });
      return readContentStream(stream, event => {
        if (event.type === "stage") setProgress(current => current && { ...current, stage: event.stage });
        if (event.type === "progress") setProgress(current => current && { ...current, characters: event.characters });
      });
    },
    onSettled: (_id, _error, { draftId }) => {
      void queryClient.invalidateQueries({ queryKey: contentKeys.lists(companyId) });
      if (draftId) void queryClient.invalidateQueries({ queryKey: contentKeys.draft(companyId, draftId) });
      // The allowance is shared with Ask AI.
      void queryClient.invalidateQueries({ queryKey: contentKeys.status(companyId) });
      void queryClient.invalidateQueries({ queryKey: copilotKeys.status(companyId) });
    },
  });

  /** The saved draft's ID, or null when the member stopped it. Fails with an ApiError otherwise. */
  const write = useCallback(async (draftId: string | null, body: Record<string, unknown>): Promise<string | null> => {
    if (controller.current) return null;
    const abort = new AbortController();
    controller.current = abort;
    setProgress({ stage: "starting", characters: 0 });
    try {
      return await mutateAsync({ draftId, body, signal: abort.signal });
    } catch (error) {
      if (abort.signal.aborted) return null;
      throw error instanceof ApiError ? error : new ApiError(0, "STREAM_INTERRUPTED", "The connection closed before the draft finished. Check your drafts before you try again.");
    } finally {
      controller.current = null;
      setProgress(null);
    }
  }, [mutateAsync]);
  const stop = useCallback(() => controller.current?.abort(), []);

  return { progress, write, stop };
}
