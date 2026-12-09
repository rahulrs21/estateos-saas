import { z } from "zod";

import { OFFLINE_MESSAGE } from "@/api/client";

/** Sign-in rules the app checks before asking Firebase; the server checks identity again. */
const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});
export type SignInInput = z.infer<typeof signInSchema>;

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

export function validateSignIn(input: { email: string; password: string }):
  | { ok: true; data: SignInInput }
  | { ok: false; errors: FieldErrors<"email" | "password"> } {
  const result = signInSchema.safeParse(input);
  if (result.success) return { ok: true, data: result.data };
  const errors: FieldErrors<"email" | "password"> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if ((field === "email" || field === "password") && !errors[field]) errors[field] = issue.message;
  }
  return { ok: false, errors };
}

export function validateEmail(email: string): { ok: true; email: string } | { ok: false; error: string } {
  const result = emailSchema.safeParse(email);
  return result.success ? { ok: true, email: result.data } : { ok: false, error: result.error.issues[0]?.message ?? "Enter a valid email address." };
}

/** Firebase error codes to plain sentences. Never says whether an account exists. */
export function signInErrorMessage(code: string | undefined): string {
  switch (code) {
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "The email or password is incorrect.";
    case "auth/invalid-email":
      return "Enter a valid email address.";
    case "auth/user-disabled":
      return "This account is turned off. Ask your company administrator for help.";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a few minutes, or reset your password.";
    case "auth/network-request-failed":
      return OFFLINE_MESSAGE;
    default:
      return "Sign-in did not work. Try again.";
  }
}

/** Reset requests always look the same, so the screen cannot reveal who has an account. */
export function passwordResetOutcome(code: string | undefined): { sent: true } | { sent: false; message: string } {
  switch (code) {
    case undefined:
    case "auth/user-not-found":
      return { sent: true };
    case "auth/invalid-email":
      return { sent: false, message: "Enter a valid email address." };
    case "auth/too-many-requests":
      return { sent: false, message: "Too many requests. Wait a few minutes and try again." };
    case "auth/network-request-failed":
      return { sent: false, message: OFFLINE_MESSAGE };
    default:
      return { sent: false, message: "The reset email could not be sent. Try again." };
  }
}

export const UNVERIFIED_EMAIL_NOTICE = "Verify your email first: open the link EstateOS sent you, then sign in again.";
export const SESSION_ENDED_NOTICE = "You were signed out. Sign in again to continue.";

/** A Firebase error's code, if it has one. */
export function errorCode(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error && typeof error.code === "string" ? error.code : undefined;
}
