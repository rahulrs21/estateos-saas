import "server-only";

import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getFirebaseAdminAuth } from "@/lib/firebase/admin";
import { authCookies } from "@/modules/auth/server/config";
import { classifyAuthConfigurationError } from "@/modules/auth/server/configuration-error";
import { requestCredential } from "@/modules/auth/server/credentials";
import { authServiceUnavailable, verifyRequestCredential } from "@/modules/auth/server/session-core";

/**
 * The verified caller: the web's session cookie, or the mobile app's Firebase ID token
 * (`Authorization: Bearer`). With an Authorization header the cookie is ignored entirely.
 * React cache only deduplicates within one server render, never across users.
 */
export const getSession = cache(async () => {
  // Verification checks expiry against the current time, so it can only run at request time, never while prerendering.
  await connection();
  const [cookieStore, headerList] = await Promise.all([cookies(), headers()]);
  const credential = requestCredential(headerList.get("authorization"), cookieStore.get(authCookies().session.name)?.value);
  if (credential.kind === "cookie" ? !credential.cookie : !credential.idToken) return null;
  try {
    return await verifyRequestCredential(credential, getFirebaseAdminAuth());
  } catch (error) {
    // Fail closed; configuration/service failures must never authenticate a visitor.
    throw classifyAuthConfigurationError(error) ?? authServiceUnavailable();
  }
});

/** Every protected page and operation must call this, not only a parent layout. */
export async function requireSession() {
  await connection();
  const user = await getSession();
  if (!user) redirect("/login?next=%2Fworkspace%2Fdashboard");
  return user;
}
