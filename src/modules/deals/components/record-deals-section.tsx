import { WorkspaceError } from "@/modules/organizations/server/errors";
import type { DealCard, LeadDealsData } from "../types";
import { getLeadDeals, getPropertyDeals } from "../server/views";
import { LeadDealsCard, PropertyDealsCard } from "./record-deals";

/* The deals of a lead or property, loaded on their own: a problem here leaves the rest of the page working. */

const Unavailable = ({ message }: { message: string }) => <p id="deals" role="alert" className="rounded-xl border px-5 py-4 text-sm text-muted-foreground">Deals couldn&apos;t be loaded. {message}</p>;

export async function LeadDealsSection({ leadId }: { leadId: string }) {
  let data: LeadDealsData;
  try { data = await getLeadDeals(leadId); }
  catch (error) { if (error instanceof WorkspaceError) return <Unavailable message={error.message} />; throw error; }
  return <LeadDealsCard data={data} />;
}
export async function PropertyDealsSection({ propertyId }: { propertyId: string }) {
  let deals: DealCard[];
  try { deals = await getPropertyDeals(propertyId); }
  catch (error) { if (error instanceof WorkspaceError) return <Unavailable message={error.message} />; throw error; }
  return <PropertyDealsCard deals={deals} />;
}
