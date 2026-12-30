import { redirect } from "next/navigation";

/** Deals moved to /deals when the module was built (docs/DEALS_PLAN.md). */
export default function LegacyDealsPage() { redirect("/deals"); }
