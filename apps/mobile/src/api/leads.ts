import { canonicalUuid, leadStageRequest, type LeadStageChoice, type LeadStageOption, type LeadStatus } from "@estateos/shared/leads";
import {
  createdLeadSchema,
  mobileLeadDetailSchema,
  mobileLeadInsightsSchema,
  mobileLeadFormSchema,
  mobileLeadListSchema,
  quietLeadsSchema,
  type LeadFormRequest,
  type MobileLeadDetail,
  type MobileLeadList,
  type MobileLeadSummary,
} from "@estateos/shared/mobile";
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { z } from "zod";

import { useIdentity, useSession } from "@/auth/session";
import { useToast } from "@/components/ui/toast";
import { SAVES } from "@/lib/haptics";

import { AI_TIMEOUT_MS, ApiError } from "./client";

/*
 * Leads in the active company. Keys start with the company ID (see queries.ts), so switching
 * company drops them all: [companyId, "leads", "list", filters] and [companyId, "leads", "detail", leadId].
 */

export const LEADS_PAGE_SIZE = 25;

export interface LeadListFilters {
  search: string;
  status: LeadStatus | "";
  /** The member whose leads to show ("Assigned to me"), or null for every lead the member may see. */
  assignedTo: string | null;
  overdue: boolean;
  /** Only leads created today (Dubai day). */
  createdToday: boolean;
}

export const NO_LEAD_FILTERS: LeadListFilters = { search: "", status: "", assignedTo: null, overdue: false, createdToday: false };

export const leadKeys = {
  all: (companyId: string) => [companyId, "leads"] as const,
  list: (companyId: string, filters: LeadListFilters) => [companyId, "leads", "list", filters] as const,
  detail: (companyId: string, leadId: string) => [companyId, "leads", "detail", leadId] as const,
  insights: (companyId: string, leadId: string) => [companyId, "leads", "insights", leadId] as const,
  quiet: (companyId: string) => [companyId, "leads", "quiet"] as const,
  count: (companyId: string, filters: LeadListFilters) => [companyId, "leads", "count", filters] as const,
};

/**
 * A query string the API client accepts: every value percent-encoded, including the characters
 * encodeURIComponent leaves alone, and empty values left out.
 */
export function queryString(values: Record<string, string | number | null | undefined>) {
  const encode = (value: string) => encodeURIComponent(value).replace(/[!'()*~]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  return Object.entries(values)
    .filter((entry): entry is [string, string | number] => entry[1] !== null && entry[1] !== undefined && entry[1] !== "")
    .map(([key, value]) => `${encode(key)}=${encode(String(value))}`)
    .join("&");
}

/** The list request for a page, with the web list's filter names. */
export function leadListPath(filters: LeadListFilters, page: number, pageSize: 10 | 25 | 50 = LEADS_PAGE_SIZE) {
  return `/api/mobile/leads?${queryString({
    page,
    pageSize,
    search: filters.search.trim(),
    status: filters.status,
    assignedMembershipId: filters.assignedTo,
    followUp: filters.overdue ? "OVERDUE" : null,
    range: filters.createdToday ? "TODAY" : null,
    sort: filters.overdue ? "FOLLOW_UP_ASC" : "CREATED_DESC",
  })}`;
}

/** Lead IDs are UUIDs; anything else never reaches the server. */
export const isLeadId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(value);

/**
 * The server answers for the company that is active on the server. When that changed elsewhere
 * (on the web, or on another phone), reload who the person is instead of showing it here.
 */
/**
 * Whether two company IDs are the same company. The server's database writes UUIDs without dashes
 * and /api/me with them, so they are compared in one form.
 */
export const sameCompany = (a: string, b: string) => canonicalUuid(a) === canonicalUuid(b);

export function inCompany<T extends { companyId: string }>(view: T, companyId: string, queryClient: QueryClient, uid: string): T {
  if (!sameCompany(view.companyId, companyId)) {
    void queryClient.invalidateQueries({ queryKey: ["me", uid] });
    throw new ApiError(409, "COMPANY_CHANGED", "Your active company changed on another device. Reloading your workspace.");
  }
  return view;
}

export function useLeadList(companyId: string, filters: LeadListFilters, enabled = true) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useInfiniteQuery({
    queryKey: leadKeys.list(companyId, filters),
    enabled,
    initialPageParam: 1,
    queryFn: async ({ pageParam, signal }) =>
      inCompany(await api.request(leadListPath(filters, pageParam), { schema: mobileLeadListSchema, signal }), companyId, queryClient, uid),
    getNextPageParam: (last: MobileLeadList) => (last.hasNext ? last.page + 1 : undefined),
    // Changing a filter keeps the current rows on screen until the new ones arrive.
    placeholderData: keepPreviousData,
  });
}

export function useLead(companyId: string, leadId: string) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: leadKeys.detail(companyId, leadId),
    enabled: isLeadId(leadId),
    queryFn: async ({ signal }) =>
      inCompany(await api.request(`/api/mobile/leads/${leadId}`, { schema: mobileLeadDetailSchema, signal }), companyId, queryClient, uid),
  });
}

/** Lead detail's AI card and Best Match (rule-based score, next step, best property match). */
export function useLeadInsights(companyId: string, leadId: string) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: leadKeys.insights(companyId, leadId),
    enabled: isLeadId(leadId),
    queryFn: async ({ signal }) =>
      inCompany(await api.request(`/api/mobile/leads/${leadId}/insights`, { schema: mobileLeadInsightsSchema, signal }), companyId, queryClient, uid),
    staleTime: 60_000,
  });
}

/**
 * Asks Claude for a new analysis of the lead (the web's endpoint; it counts against the company's
 * AI allowance, so only ever on a tap). The server stores it; the insights are read again either
 * way, because it may have finished after the phone lost the connection.
 */
export function useAnalyzeLead(companyId: string, leadId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.request(`/api/ai/sales/leads/${leadId}/analyze`, { method: "POST", body: {}, schema: z.unknown(), organizationId: companyId, timeoutMs: AI_TIMEOUT_MS }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: leadKeys.insights(companyId, leadId) }),
  });
}

/** Asks Claude to prepare the member for a viewing, like useAnalyzeLead. */
export function useViewingBrief(companyId: string, leadId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (viewingId: string) => {
      if (!isLeadId(viewingId)) throw new ApiError(0, "INVALID_PATH", "This viewing is unavailable.");
      return api.request(`/api/ai/sales/viewings/${viewingId}/brief`, { method: "POST", body: { leadId }, schema: z.unknown(), organizationId: companyId, timeoutMs: AI_TIMEOUT_MS });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: leadKeys.insights(companyId, leadId) }),
  });
}

/** Leads that have gone quiet, for Today when nothing is due (GET /api/mobile/leads/quiet). */
export function useQuietLeads(companyId: string, enabled: boolean) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: leadKeys.quiet(companyId),
    enabled,
    queryFn: async ({ signal }) => inCompany(await api.request("/api/mobile/leads/quiet", { schema: quietLeadsSchema, signal }), companyId, queryClient, uid),
    staleTime: 5 * 60_000,
  });
}

/** How many leads match the filters (for Home). Only the total is kept; the smallest page is asked for. */
export function useLeadCount(companyId: string, filters: LeadListFilters) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: leadKeys.count(companyId, filters),
    queryFn: async ({ signal }) =>
      inCompany(await api.request(leadListPath(filters, 1, 10), { schema: mobileLeadListSchema, signal }), companyId, queryClient, uid),
    select: list => list.total,
  });
}

/** The lead's row from any loaded list page (or a contact's leads), to show its name and stage while the full record loads. */
export function useLeadPreview(companyId: string, leadId: string): MobileLeadSummary | undefined {
  const queryClient = useQueryClient();
  for (const [, data] of queryClient.getQueriesData<InfiniteData<MobileLeadList>>({ queryKey: [companyId, "leads", "list"] })) {
    const found = data?.pages.flatMap(page => page.leads).find(lead => lead.id === leadId);
    if (found) return found;
  }
  for (const [, leads] of queryClient.getQueriesData<MobileLeadSummary[]>({ queryKey: [companyId, "contacts", "leads"] })) {
    const found = leads?.find(lead => lead.id === leadId);
    if (found) return found;
  }
  return undefined;
}

interface StageMove {
  choice: Pick<LeadStageChoice, "usesStageIds">;
  option: LeadStageOption;
}

/**
 * Moves a lead to another stage. The screen changes at once; if the server refuses, it goes back
 * and says why. The server checks the member's access to the lead again.
 */
export function useMoveLeadStage(companyId: string, leadId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const key = leadKeys.detail(companyId, leadId);
  return useMutation({
    meta: SAVES,
    mutationFn: ({ choice, option }: StageMove) => {
      const move = leadStageRequest(choice, option);
      return api.request(`/api/leads/${leadId}/${move.path}`, { method: move.method, body: move.body, schema: z.unknown(), organizationId: companyId });
    },
    onMutate: async ({ choice, option }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<MobileLeadDetail>(key);
      if (previous) {
        queryClient.setQueryData<MobileLeadDetail>(key, {
          ...previous,
          lead: {
            ...previous.lead,
            status: option.status,
            stage: option.name,
            pipelineStageId: choice.usesStageIds ? option.id : previous.lead.pipelineStageId,
          },
        });
      }
      return { previous };
    },
    onError: (error, _move, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      toast(error instanceof ApiError ? error.message : "The stage could not be changed. Try again.", "error");
    },
    onSuccess: (_data, { option }) => toast(`Moved to ${option.name}`),
    // The lists and this lead reload from the server, which also records the change in the timeline.
    onSettled: () => queryClient.invalidateQueries({ queryKey: leadKeys.all(companyId) }),
  });
}

/** The form's choices, and the lead's values when editing. Fetched fresh each time the form opens. */
export function useLeadForm(companyId: string, leadId: string | undefined, fromConversationId?: string) {
  const { api } = useSession();
  const { uid } = useIdentity();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: [companyId, "leads", "form", leadId ?? "new", fromConversationId ?? null],
    enabled: (leadId === undefined || isLeadId(leadId)) && (fromConversationId === undefined || isLeadId(fromConversationId)),
    staleTime: 0,
    queryFn: async ({ signal }) =>
      inCompany(
        await api.request(`/api/mobile/lead-form${leadId || fromConversationId ? `?${queryString({ leadId, fromConversationId })}` : ""}`, { schema: mobileLeadFormSchema, signal }),
        companyId,
        queryClient,
        uid,
      ),
  });
}

/** What saving the form told the person: the new lead's ID, and anything worth a second look. */
export interface SavedLead {
  leadId: string | null;
  notice: string | null;
  /** The lead was created from a conversation and linked to it. */
  linkedConversation: boolean;
}

/** Saves the lead form through the web's own endpoints; the server checks access and values again. */
export function useSaveLead(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: async (request: Extract<LeadFormRequest, { ok: true }>): Promise<SavedLead> => {
      if (request.method === "PATCH") {
        await api.request(request.path, { method: "PATCH", body: request.body, schema: z.unknown(), organizationId: companyId });
        return { leadId: null, notice: null, linkedConversation: false };
      }
      const created = await api.request(request.path, { method: "POST", body: request.body, schema: createdLeadSchema, organizationId: companyId });
      const notices = [
        created.possibleDuplicates?.length ? "A contact with the same email or phone already exists; review both records." : null,
        ...(created.warnings ?? []),
      ].filter(Boolean);
      return { leadId: canonicalUuid(created.lead.id), notice: notices.join(" ") || null, linkedConversation: Boolean(created.conversation) };
    },
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: leadKeys.all(companyId) }),
      // A lead created from a conversation is linked to it.
      queryClient.invalidateQueries({ queryKey: [companyId, "inbox"] }),
    ]),
  });
}

/** Adds a follow-up without replacing others, like the web (POST .../follow-ups, createFollowUpSchema). */
export function useScheduleFollowUp(companyId: string, leadId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    meta: SAVES,
    mutationFn: (input: { title: string; dueAt: string }) =>
      api.request(`/api/leads/${leadId}/follow-ups`, { method: "POST", body: { title: input.title.trim(), dueAt: input.dueAt }, schema: z.unknown(), organizationId: companyId }),
    onSuccess: async () => {
      toast("Follow-up scheduled");
      await queryClient.invalidateQueries({ queryKey: leadKeys.all(companyId) });
    },
  });
}

/** Marks a follow-up done at once; puts it back, with the reason, if the server refuses. */
export function useCompleteFollowUp(companyId: string, leadId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  const key = leadKeys.detail(companyId, leadId);
  return useMutation({
    meta: SAVES,
    mutationFn: (followUpId: string) => {
      if (!isLeadId(followUpId)) throw new ApiError(0, "INVALID_PATH", "This follow-up is unavailable.");
      return api.request(`/api/leads/${leadId}/follow-ups/${followUpId}/complete`, { method: "POST", body: {}, schema: z.unknown(), organizationId: companyId });
    },
    onMutate: async followUpId => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<MobileLeadDetail>(key);
      if (previous) {
        queryClient.setQueryData<MobileLeadDetail>(key, {
          ...previous,
          followUps: previous.followUps.map(followUp => followUp.id === followUpId ? { ...followUp, status: "COMPLETED", completedAt: new Date().toISOString() } : followUp),
        });
      }
      return { previous };
    },
    onError: (error, _id, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      toast(error instanceof ApiError ? error.message : "The follow-up could not be completed. Try again.", "error");
    },
    onSuccess: () => toast("Follow-up completed"),
    // The server moves the lead's next follow-up and records the completion in the timeline.
    onSettled: () => queryClient.invalidateQueries({ queryKey: leadKeys.all(companyId) }),
  });
}

export interface AssignmentChange {
  assignedMembershipId: string | null;
  reason: string;
  overrideClosed: boolean;
}

/** Reassigns a lead (owners, admins and managers), like the web's assignment form. The server checks the role again. */
export function useAssignLead(companyId: string, leadId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    meta: SAVES,
    mutationFn: (change: AssignmentChange) =>
      api.request(`/api/leads/${leadId}/assignment`, { method: "PATCH", body: change, schema: z.unknown(), organizationId: companyId }),
    onSuccess: async (_data, change) => {
      toast(change.assignedMembershipId ? "Lead assignment updated" : "Lead moved to the unassigned queue");
      await queryClient.invalidateQueries({ queryKey: leadKeys.all(companyId) });
    },
  });
}

/** The same limits as the web's note form (leadNoteInputSchema). */
export const NOTE_MAX_LENGTH = 4000;

export function useAddLeadNote(companyId: string, leadId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    meta: SAVES,
    mutationFn: (note: string) =>
      api.request(`/api/leads/${leadId}/notes`, { method: "POST", body: { note: note.trim() }, schema: z.unknown(), organizationId: companyId }),
    onSuccess: async () => {
      toast("Note added");
      await queryClient.invalidateQueries({ queryKey: leadKeys.detail(companyId, leadId) });
    },
  });
}

/**
 * Archives a lead through the web's own endpoint (POST /api/leads/[id]/archive). Only owners and
 * administrators may; the server enforces it. Archived leads leave the list and keep their history.
 */
export function useArchiveLead(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    meta: SAVES,
    mutationFn: (leadId: string) => {
      if (!isLeadId(leadId)) throw new ApiError(0, "INVALID_PATH", "This lead is unavailable.");
      return api.request(`/api/leads/${leadId}/archive`, { method: "POST", body: {}, schema: z.unknown(), organizationId: companyId });
    },
    onSuccess: async () => {
      toast("Lead archived");
      await queryClient.invalidateQueries({ queryKey: leadKeys.all(companyId) });
    },
    onError: error => toast(error instanceof ApiError ? error.message : "The lead could not be archived. Try again.", "error"),
  });
}
