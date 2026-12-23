import { focusManager, MutationCache, onlineManager, QueryClient } from "@tanstack/react-query";
import { addNetworkStateListener } from "expo-network";
import { AppState, type AppStateStatus } from "react-native";

import { vibrateForSave } from "@/lib/haptics";

import { ApiError } from "./client";

declare module "@tanstack/react-query" {
  interface Register {
    /** Given the server's answer, whether the change was made: the phone then vibrates (lib/haptics). */
    mutationMeta: { saves?: (result: unknown) => boolean };
  }
}

/** Retries only failures that may pass on their own; a 4xx answer will not change by retrying. */
export function shouldRetry(failureCount: number, error: unknown) {
  return error instanceof ApiError && error.transient && error.code !== "CANCELLED" && failureCount < 2;
}

export function createQueryClient() {
  return new QueryClient({
    mutationCache: new MutationCache({
      onSuccess: (data, _variables, _onMutateResult, mutation) => { if (mutation.meta?.saves?.(data)) vibrateForSave(); },
    }),
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: 30_000, gcTime: 10 * 60_000 },
      mutations: { retry: false },
    },
  });
}

/** Refetch when the app returns to the foreground, and pause while the phone is offline. */
export function connectQueryLifecycle() {
  const appState = AppState.addEventListener("change", (status: AppStateStatus) => focusManager.setFocused(status === "active"));
  onlineManager.setEventListener(setOnline => {
    const network = addNetworkStateListener(state => setOnline(state.isConnected !== false && state.isInternetReachable !== false));
    return () => network.remove();
  });
  return () => appState.remove();
}
