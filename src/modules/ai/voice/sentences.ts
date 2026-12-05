/**
 * Voice mode text helpers. Claude's answer streams in as small text deltas; we
 * cut it into whole sentences so text-to-speech can start on the first one,
 * and strip anything that should not be read aloud (Markdown, links, emoji).
 */

/** A sentence ends at . ! ? or … followed by whitespace, or at a line break. Decimals ("1.2") never end one. */
const BOUNDARY = /([.!?…]+["')\]]*)(\s+)|\n+/g;

/** Splits off every complete sentence; `rest` is the unfinished tail to keep buffering. */
export function takeSentences(buffer: string): {sentences: string[]; rest: string} {
  const sentences: string[] = [];
  let start = 0;
  BOUNDARY.lastIndex = 0;
  for (let match = BOUNDARY.exec(buffer); match; match = BOUNDARY.exec(buffer)) {
    const end = match[1] ? match.index + match[1].length : match.index;
    const sentence = buffer.slice(start, end).trim();
    if (sentence) sentences.push(sentence);
    start = match.index + match[0].length;
  }
  return {sentences, rest: buffer.slice(start)};
}

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu;

/** Text as it should be spoken: no Markdown markers, links, URLs, table pipes or emoji. */
export function speechText(text: string) {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/(^|\s)\/(properties|listings|projects|leads|developers)\/\S+/g, "$1")
    .replace(/`+/g, "")
    .replace(/(\*\*|__|\*|~~)/g, "")
    .replace(/^\s{0,3}(#{1,6}\s+|>\s*|[-*+]\s+|\d+[.)]\s+)/gm, "")
    .replace(/^\s*\|?(\s*:?-{3,}:?\s*\|?)+\s*$/gm, "")
    .replace(/\s*\|\s*/g, ", ")
    .replace(EMOJI, "")
    .replace(/\s+/g, " ")
    .replace(/(,\s*){2,}/g, ", ")
    .replace(/^[,\s]+|[,\s]+$/g, "")
    .trim();
}
