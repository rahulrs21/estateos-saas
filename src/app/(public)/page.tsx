import type { Metadata } from "next";
import { LandingPage } from "@/modules/marketing/components/landing/landing-page";

export const metadata: Metadata = {
  title: { absolute: "EstateOS: the real estate CRM for UAE agencies" },
  description: "Capture enquiries from WhatsApp, Meta and your website, route them to the right agent and manage leads, inventory, viewings and deals in one workspace.",
};

/* Day (6 AM to 6 PM on the visitor's clock) or night, set before the first paint so the hero's sky never flashes. */
const DAYPART = `try{var h=new Date().getHours();document.documentElement.dataset.daypart=h>=6&&h<18?"day":"night"}catch(e){}`;

export default function HomePage() {
  return <>
    <script dangerouslySetInnerHTML={{__html: DAYPART}} />
    <LandingPage />
  </>;
}
