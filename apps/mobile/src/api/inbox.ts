import {
  assignmentMessage,
  conversationTemplatesSchema,
  inboxAssigneesSchema,
  linkMessage,
  linkResultSchema,
  mobileConversationSchema,
  mobileInboxListSchema,
  mobileMessagesSchema,
  sendNowMessage,
  sendNowOutcomeSchema,
  type MOBILE_INBOX_VIEWS,
  type MobileConversation,
  type MobileInboxList,
  type MobileMessages,
  type SendNowOutcome,
} from "@estateos/shared/mobile";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { z } from "zod";

import { useIdentity, useSession } from "@/auth/session";
import { useToast } from "@/components/ui/toast";
import { appConfig } from "@/lib/app-config";
import type { PickedFile } from "@/lib/files";
import { SAVES, savesWhen } from "@/lib/haptics";

import { AI_TIMEOUT_MS, ApiError } from "./client";
import { isLeadId, queryString, sameCompany } from "./leads";

/*
 * The inbox in the active company. Keys start with the company ID (see queries.ts):
 * [companyId, "inbox", "list", filters], [companyId, "inbox", "conversation", id] and
 * [companyId, "inbox", "messages", id]. The counts on Home and the tab badge are
 * [companyId, "inbox-counts"] (queries.ts).
 */

export type MobileInboxView = (typeof MOBILE_INBOX_VIEWS)[number];

export interface InboxFilters {
  view: MobileInboxView;
  search: string;
}

/** Push notifications arrive in M5; until then open screens check for new messages on these intervals. */
export const LIST_REFRESH_MS = 30_000;
export const THREAD_REFRESH_MS = 10_000;

/**
 * How long to wait before refreshing a list again. A refresh asks for every page loaded so far, so
 * the wait grows with them: someone reading far back does not multiply the requests, six times the wait at
 * most (a push notification still announces a new message at once).
 */
export const refreshAfter = (everyMs: number, pagesLoaded: number) => everyMs * Math.min(Math.max(pagesLoaded, 1), 6);

export const inboxKeys = {
  all: (companyId: string) => [companyId, "inbox"] as const,
  list: (companyId: string, filters: InboxFilters) => [companyId, "inbox", "list", filters] as const,
  conversation: (companyId: string, id: string) => [companyId, "inbox", "conversation", id] as const,
  messages: (companyId: string, id: string) => [companyId, "inbox", "messages", id] as const,
  emailHtml: (companyId: string, id: string, messageId: string) => [companyId, "inbox", "email-html", id, messageId] as const,
};

export const isConversationId = isLeadId;

function inCompany<T extends { companyId: string }>(view: T, companyId: string, queryClient: QueryClient, uid: string): T {
  if (!sameCompany(view.companyId, companyId)) {
    void queryClient.invalidateQueries({ queryKey: ["me", uid] });
    throw new ApiError(409, "COMPANY_CHANGED", "Your active company changed on another device. Reloading your workspace.");
  }
  return view;
}

/**
 * Development builds also ask for the web's developer-simulator conversations, so the inbox can be
 * tried without a real WhatsApp or email channel. The server includes them only where developer
 * tools are on; staging and production builds never ask.
 */
export const includeSimulated = () => appConfig().variant === "development";

export function inboxListPath(filters: InboxFilters, cursor: string | null, simulated = false) {
  return `/api/mobile/inbox?${queryString({ view: filters.view, search: filters.search.trim(), cursor, includeSimulated: simulated ? "1" : null })}`;
}

/** The newest conversation linked to a lead, for Lead detail's "message" tile (the web inbox's own leadId filter). */
export function leadConversationPath(leadId: string) {
  return `/api/mobile/inbox?${queryString({ view: "ALL", leadId })}`;
}

export function useLeadConversation(companyId: string, leadId: string) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: [...inboxKeys.all(companyId), "for-lead", leadId] as const,
    enabled: isLeadId(leadId),
    queryFn: async ({ signal }) =>
      inCompany(await api.request(leadConversationPath(leadId), { schema: mobileInboxListSchema, signal }), companyId, queryClient, uid),
    select: list => list.conversations[0]?.id ?? null,
    staleTime: 60_000,
  });
}

const draftSchema = z.object({ draft: z.string().nullable() });

/**
 * Asks the inbox assistant (Claude, counted against the company's AI allowance) for a reply draft
 * for the message box: an explicit tap only, never on its own. Nothing is saved or sent; the member
 * reads and edits the draft before sending. Owners and admins turn it on in Inbox settings.
 */
export function useDraftReply(companyId: string, id: string) {
  const { api } = useSession();
  return useMutation({
    mutationFn: () => api.request(`/api/inbox/conversations/${id}/assistant`, { method: "POST", body: { target: "composer" }, schema: draftSchema, organizationId: companyId, timeoutMs: AI_TIMEOUT_MS }),
  });
}

export function useInboxList(companyId: string, filters: InboxFilters) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  // Tabs stay loaded when out of sight: refresh on a timer only while this screen is showing.
  const focused = useIsFocused();
  return useInfiniteQuery({
    queryKey: inboxKeys.list(companyId, filters),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam, signal }) =>
      inCompany(await api.request(inboxListPath(filters, pageParam, includeSimulated()), { schema: mobileInboxListSchema, signal }), companyId, queryClient, uid),
    getNextPageParam: (last: MobileInboxList) => last.nextCursor,
    placeholderData: keepPreviousData,
    refetchInterval: query => (focused ? refreshAfter(LIST_REFRESH_MS, query.state.data?.pages.length ?? 1) : false),
  });
}

export function useConversation(companyId: string, id: string) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  const focused = useIsFocused();
  return useQuery({
    queryKey: inboxKeys.conversation(companyId, id),
    enabled: isConversationId(id),
    queryFn: async ({ signal }) =>
      inCompany(await api.request(`/api/mobile/inbox/${id}`, { schema: mobileConversationSchema, signal }), companyId, queryClient, uid),
    refetchInterval: focused ? THREAD_REFRESH_MS * 3 : false,
  });
}

/** Newest page first; each further page is older. The screen shows them newest at the bottom. */
export function useMessages(companyId: string, id: string) {
  const { api } = useSession();
  const focused = useIsFocused();
  return useInfiniteQuery({
    queryKey: inboxKeys.messages(companyId, id),
    enabled: isConversationId(id),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      api.request(`/api/mobile/inbox/${id}/messages${pageParam ? `?${queryString({ cursor: pageParam })}` : ""}`, { schema: mobileMessagesSchema, signal }),
    getNextPageParam: (page: MobileMessages) => page.earlierCursor,
    refetchInterval: query => (focused ? refreshAfter(THREAD_REFRESH_MS, query.state.data?.pages.length ?? 1) : false),
  });
}

/** Marks the conversation read for this member, as opening it on the web does. */
export function useMarkRead(companyId: string, id: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.request(`/api/inbox/conversations/${id}/read`, { method: "POST", body: {}, schema: z.unknown(), organizationId: companyId }),
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: [companyId, "inbox", "list"] }),
      queryClient.invalidateQueries({ queryKey: [companyId, "inbox-counts"] }),
    ]),
  });
}

/**
 * The message box's Send, through the web's own endpoint: the reply is drafted, checked and sent,
 * or goes for approval when the company requires it. Every step and rule is the server's.
 */
/** A reply: written text, or an approved WhatsApp template with its blanks filled. */
export type ReplyBody = { content: string } | { template: { name: string; language: string; values: Record<string, string> } };

/** Sent, or sent for approval; a reply the checks held back is not a save. */
const SENT = savesWhen<SendNowOutcome>(outcome => sendNowMessage(outcome, null).tone === "success");

export function useSendReply(companyId: string, id: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SENT,
    mutationFn: (reply: ReplyBody) =>
      api.request(`/api/inbox/conversations/${id}/replies/send-now`, {
        method: "POST",
        body: "content" in reply ? { content: reply.content.trim() } : reply,
        schema: sendNowOutcomeSchema,
        organizationId: companyId,
      }),
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: inboxKeys.messages(companyId, id) }),
      queryClient.invalidateQueries({ queryKey: inboxKeys.conversation(companyId, id) }),
      queryClient.invalidateQueries({ queryKey: [companyId, "inbox", "list"] }),
    ]),
  });
}

/** Members a conversation can be assigned to; only fetched for members who assign others. */
export function useInboxAssignees(companyId: string, enabled: boolean) {
  const { api } = useSession();
  return useQuery({
    queryKey: [companyId, "inbox", "assignees"],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: ({ signal }) => api.request("/api/inbox/assignees", { schema: inboxAssigneesSchema, signal }),
  });
}

/**
 * Changes to a conversation (status, priority, assignment) through the web's endpoints. Each
 * carries the revision the member saw, so a change made meanwhile by someone else is refused
 * rather than overwritten; the conversation then reloads.
 */
function useConversationChange<T>(
  companyId: string,
  id: string,
  run: (data: MobileConversation, change: T) => Promise<unknown>,
  message: (change: T, data: MobileConversation) => string,
  /** The conversation as it will be, shown at once; put back if the server refuses. */
  apply: (conversation: MobileConversation["conversation"], change: T) => MobileConversation["conversation"],
) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const key = inboxKeys.conversation(companyId, id);
  return useMutation({
    meta: SAVES,
    mutationFn: async ({ data, change }: { data: MobileConversation; change: T }) => run(data, change),
    onMutate: async ({ change }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<MobileConversation>(key);
      if (previous) queryClient.setQueryData<MobileConversation>(key, { ...previous, conversation: apply(previous.conversation, change) });
      return { previous };
    },
    onSuccess: (_result, { data, change }) => toast(message(change, data)),
    onError: (error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      toast(error instanceof ApiError ? error.message : "The conversation could not be changed. Try again.", "error");
    },
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: inboxKeys.conversation(companyId, id) }),
      queryClient.invalidateQueries({ queryKey: [companyId, "inbox", "list"] }),
      queryClient.invalidateQueries({ queryKey: [companyId, "inbox-counts"] }),
    ]),
  });
}

export type ConversationState = Pick<MobileConversation["conversation"], "status" | "priority">;

export function useConversationState(companyId: string, id: string) {
  const { api } = useSession();
  return useConversationChange<ConversationState>(
    companyId,
    id,
    (data, state) => api.request(`/api/inbox/conversations/${id}/state`, { method: "POST", body: { expectedRevision: data.conversation.revision, ...state }, schema: z.unknown(), organizationId: companyId }),
    () => "Conversation updated.",
    (conversation, state) => ({ ...conversation, ...state }),
  );
}

export function useAssignConversation(companyId: string, id: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  // The new assignee's name, from the team list the screen loaded; "You" when taking it oneself.
  const nameOf = (membershipId: string, conversation: MobileConversation["conversation"]) =>
    queryClient.getQueryData<{ id: string; name: string }[]>([companyId, "inbox", "assignees"])?.find(member => member.id === membershipId)?.name
      ?? (conversation.assignee?.id === membershipId ? conversation.assignee.name : "You");
  return useConversationChange<string | null>(
    companyId,
    id,
    (data, toMembershipId) => api.request(`/api/inbox/conversations/${id}/assign`, { method: "POST", body: { expectedRevision: data.conversation.revision, toMembershipId }, schema: z.unknown(), organizationId: companyId }),
    (toMembershipId, data) => assignmentMessage(toMembershipId, data.permissions.me),
    (conversation, toMembershipId) => ({ ...conversation, assignee: toMembershipId ? { id: toMembershipId, name: nameOf(toMembershipId, conversation) } : null }),
  );
}

/**
 * The approved templates of the conversation's WhatsApp channel, read from Meta by the server. The
 * server limits how often they are loaded, so they are kept for a few minutes and not retried.
 */
export function useConversationTemplates(companyId: string, id: string, enabled: boolean) {
  const { api } = useSession();
  return useQuery({
    queryKey: [companyId, "inbox", "templates", id],
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: ({ signal }) => api.request(`/api/inbox/conversations/${id}/templates`, { schema: conversationTemplatesSchema, signal }),
  });
}

/** Adds an internal note (never sent to the customer), as in the web's details panel. */
export function useAddConversationNote(companyId: string, id: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    meta: SAVES,
    mutationFn: (body: string) => api.request(`/api/inbox/conversations/${id}/notes`, { method: "POST", body: { body: body.trim() }, schema: z.unknown(), organizationId: companyId }),
    onSuccess: async () => {
      toast("Note added.");
      await queryClient.invalidateQueries({ queryKey: inboxKeys.conversation(companyId, id) });
    },
  });
}

/**
 * Links the conversation to a lead the member can access, or unlinks it (null). The server checks
 * the lead, records whether the sender's number or email is on its record, and may give a new
 * lead the conversation's source; the lead's assignment never changes.
 */
export function useLinkConversation(companyId: string, id: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    meta: SAVES,
    mutationFn: ({ data, leadId }: { data: MobileConversation; leadId: string | null }) =>
      api.request(`/api/inbox/conversations/${id}/link`, {
        method: "POST",
        body: { expectedRevision: data.conversation.revision, ...(leadId ? { leadId } : {}) },
        schema: linkResultSchema,
        organizationId: companyId,
      }),
    onSuccess: (result, { leadId }) => toast(linkMessage(result, leadId !== null)),
    onError: error => toast(error instanceof ApiError ? error.message : "The conversation could not be linked.", "error"),
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: inboxKeys.all(companyId) }),
      queryClient.invalidateQueries({ queryKey: [companyId, "leads"] }),
    ]),
  });
}

/**
 * Sends one photo, video or document on WhatsApp through the web's own endpoint
 * (POST .../replies/media): drafted, checked by content and sent, or sent for approval, like Send.
 */
export function useSendFile(companyId: string, id: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SENT,
    mutationFn: async ({ picked, caption }: { picked: PickedFile; caption: string }) => {
      const bytes = new Uint8Array(await picked.file.arrayBuffer());
      return api.request(`/api/inbox/conversations/${id}/replies/media`, {
        method: "POST",
        schema: sendNowOutcomeSchema,
        organizationId: companyId,
        raw: {
          bytes,
          contentType: picked.mimeType,
          headers: { "x-file-name": encodeURIComponent(picked.name), "x-caption": encodeURIComponent(caption.trim()), "x-send": "1" },
        },
      });
    },
    onSettled: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: inboxKeys.messages(companyId, id) }),
      queryClient.invalidateQueries({ queryKey: inboxKeys.conversation(companyId, id) }),
      queryClient.invalidateQueries({ queryKey: [companyId, "inbox", "list"] }),
    ]),
  });
}

export const attachmentPath = (conversationId: string, attachmentId: string, inline = false) =>
  `/api/inbox/conversations/${conversationId}/attachments/${attachmentId}${inline ? "?inline=1" : ""}`;

/**
 * The signed-in address of a received file, for the image view. Firebase ID tokens last an hour,
 * so the address is renewed well before then.
 */
export function useFileSource(path: string | null) {
  const { api } = useSession();
  return useQuery({
    queryKey: ["file-source", path],
    enabled: path !== null,
    staleTime: 20 * 60_000,
    gcTime: 30 * 60_000,
    queryFn: () => api.authorized(path!),
  });
}

/** The web's limit for a reply (MAX_OUTBOUND_CHARS). */
export const MAX_REPLY_LENGTH = 4000;

/** An email's formatted version, cleaned on the server (the web's own read; null when it has none). */
export const emailHtmlSchema = z.object({ html: z.string().nullable(), removed: z.boolean() });

export function useEmailHtml(companyId: string, conversationId: string, messageId: string) {
  const { api } = useSession();
  return useQuery({
    queryKey: inboxKeys.emailHtml(companyId, conversationId, messageId),
    enabled: isConversationId(conversationId) && isConversationId(messageId),
    // An email's content does not change once received.
    staleTime: Infinity,
    queryFn: ({ signal }) =>
      api.request(`/api/inbox/conversations/${conversationId}/messages/${messageId}/html`, { schema: emailHtmlSchema, signal, organizationId: companyId }),
  });
}
