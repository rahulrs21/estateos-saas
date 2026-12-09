import { focusManager, onlineManager, QueryClient } from "@tanstack/react-query";
import { addNetworkStateListener } from "expo-network";
import { AppState, type AppStateStatus } from "react-native";

import { ApiError } from "./client";

/** Retries only failures that may pass on their own; a 4xx answer will not change by retrying. */
export function shouldRetry(failureCount: number, error: unknown) {
  return error instanceof ApiError && error.transient && error.code !== "CANCELLED" && failureCount < 2;
}

export function createQueryClient() {
  return new QueryClient({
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
