import {
  copilotConversationSchema,
  copilotConversationsSchema,
  copilotStatusSchema,
  decodeCopilotLines,
  type CopilotCard,
  type CopilotConversation,
  type CopilotStreamEvent,
} from "@estateos/shared/mobile";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SAVES } from "@/lib/haptics";
import { useCallback, useRef, useState } from "react";
import { z } from "zod";

import { useSession } from "@/auth/session";

import { ApiError } from "./client";
import { isLeadId } from "./leads";

/*
 * The AI Copilot through the web's own endpoints (docs/AI_COPILOT.md): every question runs as the
 * signed-in member, with their role and record permissions, allowances and rate limits on the server.
 * Keys: [companyId, "copilot", ...].
 */

export const copilotKeys = {
  status: (companyId: string) => [companyId, "copilot", "status"] as const,
  conversations: (companyId: string) => [companyId, "copilot", "conversations"] as const,
  conversation: (companyId: string, id: string) => [companyId, "copilot", "conversation", id] as const,
};

export function useCopilotStatus(companyId: string) {
  const { api } = useSession();
  return useQuery({
    queryKey: copilotKeys.status(companyId),
    queryFn: ({ signal }) => api.request("/api/ai/status", { schema: copilotStatusSchema, signal }),
    staleTime: 60_000,
  });
}

export function useCopilotConversations(companyId: string) {
  const { api } = useSession();
  return useQuery({
    queryKey: copilotKeys.conversations(companyId),
    queryFn: ({ signal }) => api.request("/api/ai/conversations?limit=50", { schema: copilotConversationsSchema, signal }),
  });
}

export function useCopilotConversation(companyId: string, id: string | null) {
  const { api } = useSession();
  return useQuery({
    queryKey: copilotKeys.conversation(companyId, id ?? "none"),
    enabled: id !== null && isLeadId(id),
    queryFn: ({ signal }) => api.request(`/api/ai/conversations/${id}`, { schema: copilotConversationSchema, signal }),
  });
}

/** Fetches a conversation fresh (to show the exchanges spoken in voice mode as chat messages). */
export function useCopilotConversationLoader(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useCallback((id: string) => {
    if (!isLeadId(id)) return Promise.reject(new ApiError(0, "INVALID_PATH", "This conversation is unavailable."));
    return queryClient.fetchQuery({
      queryKey: copilotKeys.conversation(companyId, id),
      queryFn: ({ signal }) => api.request(`/api/ai/conversations/${id}`, { schema: copilotConversationSchema, signal }),
      staleTime: 0,
    });
  }, [api, companyId, queryClient]);
}

export function useDeleteCopilotConversation(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  return useMutation({
    meta: SAVES,
    mutationFn: (id: string) => {
      if (!isLeadId(id)) throw new ApiError(0, "INVALID_PATH", "This conversation is unavailable.");
      return api.request(`/api/ai/conversations/${id}`, { method: "DELETE", schema: z.unknown(), organizationId: companyId });
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: copilotKeys.conversations(companyId) }),
  });
}

export interface CopilotTool {
  id: string;
  label: string;
  state: "running" | "done" | "failed";
}

export interface CopilotItem {
  key: string;
  role: "user" | "assistant";
  text: string;
  cards: CopilotCard[];
  tools: CopilotTool[];
  /** streaming while the answer arrives; done once saved; stopped or failed (not saved). */
  status: "streaming" | "done" | "stopped" | "failed";
  error: { message: string; retryable: boolean } | null;
}

/** A conversation's stored messages as chat items. */
export function itemsFromHistory(conversation: CopilotConversation): CopilotItem[] {
  return conversation.messages.map(message => ({
    key: message.id,
    role: message.role === "USER" ? "user" : "assistant",
    text: message.content,
    cards: message.cards,
    tools: [],
    status: "done",
    error: null,
  }));
}

/** Applies one stream event to the answer being written. */
export function applyEvent(item: CopilotItem, event: CopilotStreamEvent): CopilotItem {
  switch (event.type) {
    case "text": return { ...item, text: item.text + event.text };
    case "tool": {
      const others = item.tools.filter(tool => tool.id !== event.id);
      return { ...item, tools: [...others, { id: event.id, label: event.label, state: event.state }] };
    }
    case "cards": return { ...item, cards: event.cards };
    case "done": return { ...item, status: "done" };
    case "error": return { ...item, status: "failed", error: { message: event.message, retryable: event.retryable } };
    default: return item;
  }
}

/**
 * Reads a Copilot answer stream as it arrives, calling `onEvent` for each event. True when the
 * stream ended properly (with "done" or "error"); false when it was cut off.
 */
export async function readCopilotStream(body: ReadableStream<Uint8Array>, onEvent: (event: CopilotStreamEvent) => void): Promise<boolean> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finished = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const { events, rest } = decodeCopilotLines(buffer);
    buffer = rest;
    for (const event of events) {
      if (event.type === "done" || event.type === "error") finished = true;
      onEvent(event);
    }
  }
  return finished;
}

let nextKey = 0;
const key = (prefix: string) => `${prefix}-${Date.now()}-${(nextKey += 1)}`;

/**
 * One Copilot chat: sends a question, streams the answer as it arrives (text, tool progress and
 * record cards), and keeps the conversation going. As on the web, an answer that is stopped or
 * fails is not saved, and says so.
 */
export function useCopilotChat(companyId: string) {
  const { api } = useSession();
  const queryClient = useQueryClient();
  const [items, setItems] = useState<CopilotItem[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);

  const updateLast = useCallback((change: (item: CopilotItem) => CopilotItem) => {
    setItems(current => current.map((item, index) => (index === current.length - 1 ? change(item) : item)));
  }, []);

  const load = useCallback((conversation: CopilotConversation) => {
    controller.current?.abort();
    setConversationId(conversation.conversation.id);
    setItems(itemsFromHistory(conversation));
  }, []);

  const reset = useCallback(() => {
    controller.current?.abort();
    setConversationId(null);
    setItems([]);
  }, []);

  const send = useCallback(async (message: string) => {
    const question = message.trim();
    if (!question || busy) return;
    setBusy(true);
    const abort = new AbortController();
    controller.current = abort;
    setItems(current => [
      ...current,
      { key: key("q"), role: "user", text: question, cards: [], tools: [], status: "done", error: null },
      { key: key("a"), role: "assistant", text: "", cards: [], tools: [], status: "streaming", error: null },
    ]);
    try {
      const body = await api.stream("/api/ai/chat", {
        body: { message: question, ...(conversationId ? { conversationId } : {}) },
        organizationId: companyId,
        signal: abort.signal,
      });
      await readCopilotStream(body, event => {
        if (event.type === "start" || event.type === "done") setConversationId(event.conversationId);
        updateLast(item => applyEvent(item, event));
      });
      // A stream that ends without "done" or "error" was cut off: nothing was saved.
      updateLast(item => (item.status === "streaming" ? { ...item, status: "failed", error: { message: "The answer was cut off. It was not saved.", retryable: true } } : item));
    } catch (error) {
      if (abort.signal.aborted) {
        updateLast(item => ({ ...item, status: "stopped", error: null }));
      } else {
        updateLast(item => ({
          ...item,
          status: "failed",
          error: { message: error instanceof ApiError ? error.message : "The Copilot could not answer. Try again.", retryable: !(error instanceof ApiError) || error.transient },
        }));
      }
    } finally {
      controller.current = null;
      setBusy(false);
      void queryClient.invalidateQueries({ queryKey: copilotKeys.conversations(companyId) });
      void queryClient.invalidateQueries({ queryKey: copilotKeys.status(companyId) });
    }
  }, [api, busy, companyId, conversationId, queryClient, updateLast]);

  const stop = useCallback(() => controller.current?.abort(), []);

  return { items, conversationId, busy, send, stop, load, reset };
}
