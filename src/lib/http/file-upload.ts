import { AuthRequestError } from "../../modules/auth/server/request-policy";

/** Reading an uploaded file from a request body: never more than the limit, and never trusting the type it claims. */
export async function readBoundedBody(request: Request, maxBytes: number) {
  const tooLarge = () => new AuthRequestError("UPLOAD_TOO_LARGE", 413, `Files must be ${Math.floor(maxBytes / 1024 / 1024)} MB or smaller.`);
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > maxBytes)) throw tooLarge();
  const reader = request.body?.getReader();
  if (!reader) throw new AuthRequestError("EMPTY_UPLOAD", 400, "Choose a file before uploading.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel(); throw tooLarge(); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  if (!total) throw new AuthRequestError("EMPTY_UPLOAD", 400, "Choose a non-empty file before uploading.");
  return Buffer.concat(chunks.map(chunk => Buffer.from(chunk)), total);
}

export function matchesSignature(bytes: Buffer, contentType: string) {
  if (contentType === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (contentType === "image/png") return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (contentType === "image/webp") return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (contentType === "application/pdf") return bytes.subarray(0, 5).toString("ascii") === "%PDF-";
  return false;
}

export function cleanFileName(value: string | null) {
  const name = (value ?? "").replace(/[\\/\u0000-\u001f\u007f]/g, " ").trim().slice(0, 180);
  if (!name || name === "." || name === "..") throw new AuthRequestError("INVALID_FILE_NAME", 400, "The file name is invalid.");
  return name;
}
