import { redirect } from "next/navigation";

/** Finance moved to /finance when commission was built (docs/DEALS_PLAN.md). */
export default function LegacyFinancePage() { redirect("/finance"); }
