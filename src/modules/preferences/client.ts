/** Saves the signed-in person's wallpaper (a catalogue id, or null for none). */
export async function saveWallpaper(wallpaper: string | null): Promise<void> {
  const security = await fetch("/api/auth/csrf", {credentials: "same-origin", cache: "no-store"});
  const token = ((await security.json().catch(() => ({}))) as {csrfToken?: string}).csrfToken;
  if (!security.ok || !token) throw new Error("Could not prepare a secure request. Reload and try again.");
  const response = await fetch("/api/me/wallpaper", {
    method: "PUT", credentials: "same-origin", cache: "no-store",
    headers: {"Content-Type": "application/json", "X-CSRF-Token": token},
    body: JSON.stringify({wallpaper}),
  });
  const result = (await response.json().catch(() => ({}))) as {error?: {message?: string}};
  if (!response.ok || result.error) throw new Error(result.error?.message || "Your wallpaper could not be saved. Please try again.");
}
