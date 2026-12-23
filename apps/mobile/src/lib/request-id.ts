/**
 * A random UUID (v4) that names one submission, so the server can tell a repeat from a new one.
 * It is not a secret: the server ties it to the signed-in member (stableUuid).
 */
export function requestId(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, slot => {
    const value = Math.floor(Math.random() * 16);
    return (slot === "x" ? value : (value & 0x3) | 0x8).toString(16);
  });
}
