/** "Read-only answers from Demo Realty's CRM · 58 of 300 this month". */
export function allowanceLine(companyName: string, usage: { used: number; limit: number } | null) {
  const base = `Read-only answers from ${companyName}'s CRM`;
  return usage ? `${base} · ${usage.used.toLocaleString("en-US")} of ${usage.limit.toLocaleString("en-US")} this month` : base;
}
