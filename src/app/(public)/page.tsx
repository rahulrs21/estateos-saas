import type { Metadata } from "next";
import { LandingPage } from "@/modules/marketing/components/landing/landing-page";

export const metadata: Metadata = {
  title: { absolute: "EstateOS: the real estate CRM for UAE agencies" },
  description: "Capture enquiries from WhatsApp, Meta and your website, route them to the right agent and manage leads, inventory, viewings and deals in one workspace.",
};

export default function HomePage() {
  return <LandingPage />;
}
