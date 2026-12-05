/**
 * Words Deepgram should listen for in voice mode (keyterm prompting). The
 * company's own project, developer and community names come first, then
 * common UAE real-estate terms. Deepgram allows about 500 tokens of keyterms
 * per connection, so the list is capped well below that. Only inventory
 * names are used: never people's names, contact details or notes.
 */

/** Common UAE real-estate words that general speech models often get wrong. */
export const UAE_KEYTERMS = [
  "JVC", "JLT", "JVT", "Dubai Marina", "Downtown Dubai", "Business Bay", "Palm Jumeirah", "Dubai Hills Estate", "Arabian Ranches",
  "Dubai Creek Harbour", "Jumeirah Village Circle", "Jumeirah Lake Towers", "Al Barsha", "Al Furjan", "Damac Hills", "Town Square",
  "Meydan", "Mohammed Bin Rashid City", "Dubai South", "Emaar", "Damac", "Sobha", "Nakheel", "Meraas", "Aldar", "Ellington",
  "Binghatti", "Azizi", "Danube", "Abu Dhabi", "Sharjah", "Ajman", "Ras Al Khaimah", "Saadiyat", "Yas Island", "Al Reem Island", "Al Marjan Island",
  "off-plan", "handover", "payment plan", "townhouse", "penthouse", "studio", "dirhams", "AED", "Ejari", "DLD", "RERA",
] as const;

/** At most this many terms, and this many characters in total (a safe margin under 500 tokens). */
export const MAX_KEYTERMS = 110;
export const MAX_KEYTERM_CHARS = 1_200;
/** The company's own names may use at most this many places, so the UAE terms always fit too. */
export const MAX_COMPANY_KEYTERMS = 60;
export const MAX_COMPANY_KEYTERM_CHARS = 700;

const ALLOWED = /^[\p{L}\p{N}][\p{L}\p{N} &'.-]{0,39}$/u;

/** A name as a keyterm: one line, at most 40 characters, letters, digits and simple punctuation only. */
export function cleanKeyterm(value: string | null | undefined) {
  const text = (value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return ALLOWED.test(text) && text.length >= 2 ? text : null;
}

/** Company names first, then the UAE list; cleaned, de-duplicated (ignoring case) and capped. */
export function buildKeyterms(companyNames: Array<string | null | undefined>, fixed: readonly string[] = UAE_KEYTERMS) {
  const terms: string[] = [];
  const seen = new Set<string>();
  let chars = 0;
  const add = (raw: string | null | undefined, limit: number, maxChars: number) => {
    const term = cleanKeyterm(raw);
    if (!term || terms.length >= limit || chars + term.length > maxChars) return;
    const key = term.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    terms.push(term);
    chars += term.length;
  };
  for (const name of companyNames) add(name, MAX_COMPANY_KEYTERMS, MAX_COMPANY_KEYTERM_CHARS);
  for (const term of fixed) add(term, MAX_KEYTERMS, MAX_KEYTERM_CHARS);
  return terms;
}
