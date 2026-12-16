/**
 * A count with its word, singular for one: "1 lead", "67 leads", "1 property", "30 properties".
 * Numbers use en-GB grouping ("1,250").
 */
export function countOf(count: number, singular: string, plural = `${singular}s`): string {
  return `${count.toLocaleString("en-GB")} ${count === 1 ? singular : plural}`;
}
