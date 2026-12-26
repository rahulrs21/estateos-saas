import { callPushSchema, pushDataSchema, type PushData } from "@estateos/shared/mobile";
import { useQueryClient } from "@tanstack/react-query";
import Constants from "expo-constants";
import { router } from "expo-router";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import { z } from "zod";

import { useSession } from "@/auth/session";
import { useToast } from "@/components/ui/toast";

import { askPushPermission, messagingModule, pushPermission, pushToken, type PushPermission } from "./messaging";

interface PushValue {
  permission: PushPermission;
  /** Asks for permission (after the person chose to), then registers this phone. */
  enable: () => Promise<boolean>;
  /** Removes this phone from push before signing out. Never throws. */
  unregister: () => Promise<void>;
}

const PushContext = createContext<PushValue | null>(null);

/** Where a tapped notification leads: the approvals, the lead, the inbox, or the notification list. */
export function pushDestination(data: PushData) {
  // Before the lead: a request to reassign a lead names it too, but the decision is what waits.
  if (data.type === "APPROVAL_REQUESTED") return { pathname: "/approvals" as const };
  if (data.type === "VIDEO_CALL") return { pathname: "/video-calls" as const };
  if (data.leadId) return { pathname: "/lead/[leadId]" as const, params: { leadId: data.leadId } };
  if (data.type === "INBOX_MESSAGE" || data.type === "INBOX_ASSIGNED") return { pathname: "/inbox" as const };
  return { pathname: "/notifications" as const };
}

/** What a push is about: a ringing video call, which opens the call, or a notification. */
export function readPush(raw: unknown) {
  const call = callPushSchema.safeParse(raw);
  if (call.success) return { organizationId: call.data.organizationId, ringing: true, destination: { pathname: "/video-call/[callId]" as const, params: { callId: call.data.callId } } };
  const notification = pushDataSchema.safeParse(raw);
  return notification.success ? { organizationId: notification.data.organizationId, ringing: false, destination: pushDestination(notification.data) } : null;
}

/**
 * Push notifications for the active company (docs/MOBILE_APP.md#push): registers this phone once
 * the person allowed notifications, again when FCM replaces the token or the company changes,
 * shows a toast for messages that arrive while the app is open, and opens what a tapped
 * notification is about (the server authorizes the record again when it loads).
 */
export function PushProvider({ companyId, children }: { companyId: string; children: ReactNode }) {
  const { api } = useSession();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [permission, setPermission] = useState<PushPermission>("unavailable");
  const registered = useRef<string | null>(null);

  const register = useCallback(async (token: string) => {
    await api.request("/api/mobile/devices", {
      method: "POST",
      body: { token, platform: Platform.OS === "ios" ? "IOS" : "ANDROID", appVersion: Constants.expoConfig?.version ?? "0.0.0" },
      schema: z.unknown(),
      organizationId: companyId,
    });
    registered.current = token;
  }, [api, companyId]);

  const open = useCallback((raw: unknown) => {
    const push = readPush(raw);
    if (!push) return;
    if (push.organizationId !== companyId) {
      toast("That notification is for another company. Switch company in Account to see it.", "error");
      return;
    }
    router.navigate(push.destination);
  }, [companyId, toast]);

  // Register this phone for the company when notifications are allowed.
  useEffect(() => {
    let active = true;
    void (async () => {
      const status = await pushPermission();
      if (!active) return;
      setPermission(status);
      if (status !== "granted") return;
      const token = await pushToken().catch(() => null);
      if (token && active) await register(token).catch(() => undefined);
    })();
    return () => { active = false; };
  }, [register]);

  // Token changes, messages while open, and taps on notifications.
  useEffect(() => {
    const module = messagingModule();
    if (!module) return;
    const messaging = module.getMessaging();
    const stops = [
      module.onTokenRefresh(messaging, token => { void register(token).catch(() => undefined); }),
      module.onMessage(messaging, message => {
        // A ringing call shows itself (features/video/incoming-call), once the refresh below has read it.
        if (message.notification?.title && !readPush(message.data)?.ringing) toast(message.notification.title);
        void queryClient.invalidateQueries({ predicate: query => query.queryKey[0] === companyId });
      }),
      module.onNotificationOpenedApp(messaging, message => open(message.data)),
    ];
    void module.getInitialNotification(messaging).then(message => { if (message) open(message.data); }).catch(() => undefined);
    return () => stops.forEach(stop => stop());
  }, [companyId, open, queryClient, register, toast]);

  const enable = useCallback(async () => {
    const allowed = await askPushPermission().catch(() => false);
    setPermission(allowed ? "granted" : await pushPermission().catch(() => "denied" as const));
    if (!allowed) return false;
    const token = await pushToken().catch(() => null);
    if (!token) return false;
    await register(token);
    return true;
  }, [register]);

  const unregister = useCallback(async () => {
    const token = registered.current;
    if (!token) return;
    registered.current = null;
    await Promise.race([
      api.request("/api/mobile/devices", { method: "DELETE", body: { token }, schema: z.unknown(), organizationId: companyId }).catch(() => undefined),
      new Promise(resolve => setTimeout(resolve, 4000)),
    ]);
  }, [api, companyId]);

  const value = useMemo(() => ({ permission, enable, unregister }), [permission, enable, unregister]);
  return <PushContext.Provider value={value}>{children}</PushContext.Provider>;
}

export function usePush(): PushValue {
  const value = useContext(PushContext);
  if (!value) throw new Error("usePush must be used inside PushProvider.");
  return value;
}
