import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { createApiClient, type ApiClient } from "@/api/client";
import { clearAllRecentSearches } from "@/features/search/recent-searches";
import { clearPrivateFiles } from "@/lib/private-files";
import { appConfig } from "@/lib/app-config";

import { firebaseAuth, type Identity } from "./firebase";
import { errorCode, passwordResetOutcome, SESSION_ENDED_NOTICE, signInErrorMessage, UNVERIFIED_EMAIL_NOTICE } from "./policy";

export type SessionState =
  | { status: "initializing" }
  | { status: "signedOut"; notice: string | null }
  /** `restored`: the sign-in was restored when the app started, not typed in just now (the app lock asks only then). */
  | { status: "signedIn"; identity: Identity; restored: boolean };

interface SessionValue {
  state: SessionState;
  api: ApiClient;
  /** Resolves to an error message, or null when signed in. */
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: (notice?: string | null) => Promise<void>;
  /** Resolves to an error message, or null when the email was sent (or the account does not exist). */
  sendPasswordReset: (email: string) => Promise<string | null>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SessionState>({ status: "initializing" });

  const signOut = useCallback(async (notice: string | null = null) => {
    // Signed out first, so the reason survives Firebase's own sign-out event below.
    setState({ status: "signedOut", notice });
    // No company data may outlive the session on this device.
    queryClient.clear();
    clearAllRecentSearches();
    clearPrivateFiles();
    await firebaseAuth.signOut().catch(() => undefined);
  }, [queryClient]);

  useEffect(() => firebaseAuth.subscribe(identity => {
    if (!identity) {
      queryClient.clear();
      setState(current => current.status === "signedOut" ? current : { status: "signedOut", notice: null });
      return;
    }
    if (!identity.emailVerified) {
      // The server refuses unverified accounts; say why here instead of failing every request.
      void signOut(UNVERIFIED_EMAIL_NOTICE);
      return;
    }
    setState(current => current.status === "signedIn" && current.identity.uid === identity.uid
      ? current
      : { status: "signedIn", identity, restored: current.status === "initializing" });
  }), [queryClient, signOut]);

  const api = useMemo(() => createApiClient({
    baseUrl: appConfig().apiUrl,
    getToken: firebaseAuth.getToken,
    onSessionEnded: () => { void signOut(SESSION_ENDED_NOTICE); },
  }), [signOut]);

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      const identity = await firebaseAuth.signIn(email, password);
      if (!identity.emailVerified) {
        await signOut(UNVERIFIED_EMAIL_NOTICE);
        return UNVERIFIED_EMAIL_NOTICE;
      }
      return null;
    } catch (error) {
      return signInErrorMessage(errorCode(error));
    }
  }, [signOut]);

  const sendPasswordReset = useCallback(async (email: string) => {
    try {
      await firebaseAuth.sendPasswordReset(email);
      return null;
    } catch (error) {
      const outcome = passwordResetOutcome(errorCode(error));
      return outcome.sent ? null : outcome.message;
    }
  }, []);

  const value = useMemo(() => ({ state, api, signIn, signOut, sendPasswordReset }), [state, api, signIn, signOut, sendPasswordReset]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider.");
  return value;
}

/** The signed-in identity; only for screens inside the signed-in part of the app. */
export function useIdentity(): Identity {
  const { state } = useSession();
  if (state.status !== "signedIn") throw new Error("useIdentity needs a signed-in session.");
  return state.identity;
}
