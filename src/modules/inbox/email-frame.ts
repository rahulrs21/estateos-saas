/*
 * The document an email's cleaned HTML is shown in (docs/INBOX_SECURITY.md#safe-rendering),
 * shared by the web (a sandboxed iframe) and the mobile app (a web view with scripts off), so
 * both apply the same content policy. Pure string code: no React, browser or server APIs.
 *
 * No scripts can run (the policy has no script source), forms cannot submit, nothing loads
 * from the network except, when the member asks, remote images (often tracking pixels).
 */

/** The email refers to remote images or backgrounds, which load only when the member asks. */
export const REMOTE_EMAIL_CONTENT = /\s(src|background)\s*=\s*"https?:|url\(\s*['"]?https?:/i;

export function hasRemoteEmailContent(html: string | null | undefined): boolean {
  return Boolean(html && REMOTE_EMAIL_CONTENT.test(html));
}

/** The content policy for an email document: images from the email itself, and from the web only when asked. */
export function emailFramePolicy(showImages: boolean): string {
  const images = showImages ? "data: cid: https: http:" : "data: cid:";
  return `default-src 'none'; style-src 'unsafe-inline'; img-src ${images}; font-src data:${showImages ? " https:" : ""}; base-uri 'none'; form-action 'none'`;
}

/**
 * The full document around an email's cleaned HTML. `phone` adds a viewport so a phone lays the
 * email out at screen width (a 600-pixel newsletter shrinks to fit, as mail apps do).
 */
export function emailFrameDocument(html: string, showImages: boolean, options: { phone?: boolean } = {}): string {
  const viewport = options.phone ? `<meta name="viewport" content="width=device-width, initial-scale=1">` : "";
  return `<!doctype html><html><head><meta charset="utf-8">${viewport}<meta http-equiv="Content-Security-Policy" content="${emailFramePolicy(showImages)}"><meta name="referrer" content="no-referrer"><base target="_blank">
<style>html,body{margin:0;padding:0;background:#ffffff;color:#202124}body{padding:12px 14px;font:14px/1.55 Arial,Helvetica,sans-serif;overflow-wrap:anywhere;word-break:break-word}img{max-width:100%;height:auto}table{max-width:100%}a{color:#1a73e8}pre{white-space:pre-wrap}</style>
</head><body>${html}</body></html>`;
}
