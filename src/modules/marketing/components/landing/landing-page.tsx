"use client";

import { MotionConfig } from "motion/react";
import { AiSection, AutomationSection } from "./ai-automation";
import { Features } from "./bento";
import { CapabilityTicker, FinalCta, LandingFooter, Security } from "./closing";
import { Hero, LandingNav } from "./hero";
import { Integrations, Lifecycle } from "./showcase";
import { Statement, Tour } from "./tour";

/**
 * The public landing page at "/". It always uses its own light palette (it does
 * not follow the workspace theme), and every animation respects the visitor's
 * reduced-motion setting.
 */
export function LandingPage() {
  return <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-[#f7f9f8] font-sans text-[#0b1f1c] antialiased [color-scheme:light]">
      <LandingNav />
      <main id="main-content">
        <Hero />
        <Statement />
        <Tour />
        <Lifecycle />
        <Features />
        <Integrations />
        <AiSection />
        <AutomationSection />
        <Security />
        <CapabilityTicker />
        <FinalCta />
      </main>
      <LandingFooter />
    </div>
  </MotionConfig>;
}
