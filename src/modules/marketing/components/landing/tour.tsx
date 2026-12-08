"use client";

import { useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring } from "motion/react";
import { Inbox, KanbanSquare, Route, Waypoints } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppFrame, CaptureMock, DistributionMock, InboxMock, PipelineMock } from "./mockups";
import { EASE, Reveal, ScrollWords, SectionHeading } from "./primitives";

const STEPS = [
  {icon: Waypoints, label: "Capture", title: "Every enquiry, captured", text: "WhatsApp messages, Meta Lead Ads, website and landing-page forms and email all become leads, with the source and campaign recorded.", mock: CaptureMock},
  {icon: Route, label: "Assign", title: "Routed to the right agent", text: "Distribution rules hand each new lead to the next available agent, skip anyone who is away, and notify them straight away.", mock: DistributionMock},
  {icon: Inbox, label: "Engage", title: "Every conversation in one inbox", text: "WhatsApp, Gmail and Outlook threads sit on the lead, with call logs, viewings and follow-ups beside them.", mock: InboxMock},
  {icon: KanbanSquare, label: "Close", title: "A pipeline the whole team can see", text: "Move deals across stages on a board, see budgets at a glance and never lose track of who is next.", mock: PipelineMock},
];

export function Statement() {
  return <section className="mx-auto max-w-5xl px-5 pt-10 pb-24 sm:pt-16 sm:pb-36">
    <ScrollWords className="text-center text-[1.9rem] leading-[1.18] font-semibold tracking-[-0.035em] text-[#0b1f1c] sm:text-5xl sm:leading-[1.12]"
      text="Stop juggling spreadsheets, WhatsApp groups and inboxes. EstateOS brings your enquiries, inventory and team into one calm workspace, so nothing slips through." />
  </section>;
}

/**
 * The product tour. On wide screens the section is pinned while the reader
 * scrolls through four steps; the mockup changes with the active step and a
 * progress line fills. On phones the steps are simply stacked.
 */
export function Tour() {
  const reduce = useReducedMotion();
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const {scrollYProgress} = useScroll({target: track, offset: ["start start", "end end"]});
  const progress = useSpring(scrollYProgress, {stiffness: 120, damping: 30});
  useMotionValueEvent(scrollYProgress, "change", value => setActive(Math.min(STEPS.length - 1, Math.floor(value * STEPS.length))));
  const Mock = STEPS[active].mock;

  return <section id="platform" className="scroll-mt-24">
    <SectionHeading eyebrow="How it works" title={<>From first message<br className="hidden sm:block" /> to signed deal</>}>
      One flow for the whole agency: capture, assign, follow up and close, without copying anything between tools.
    </SectionHeading>

    {/* Wide screens: pinned scrollytelling. */}
    <div ref={track} className="relative mt-10 hidden h-[300vh] lg:block">
      <div className="sticky top-0 flex h-screen items-center">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)] items-center gap-14 px-8">
          <div className="relative">
            <div className="absolute top-2 bottom-2 left-[19px] w-px bg-[#0b1f1c]/10" aria-hidden="true">
              <motion.div className="w-full origin-top bg-[#087563]" style={{height: "100%", scaleY: reduce ? (active + 1) / STEPS.length : progress}} />
            </div>
            <ol className="space-y-7">{STEPS.map((step, index) => {
              const on = index === active;
              return <li key={step.label} className="relative flex gap-5">
                <span className={cn("relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-300",
                  on ? "border-[#087563] bg-[#087563] text-white" : index < active ? "border-[#087563] bg-white text-[#087563]" : "border-[#0b1f1c]/15 bg-white text-[#0b1f1c]/40")}>
                  <step.icon className="size-[18px]" aria-hidden="true" />
                </span>
                <div className={cn("transition-opacity duration-300", on ? "opacity-100" : "opacity-45")}>
                  <p className="text-xs font-semibold tracking-[0.16em] text-[#087563] uppercase">{String(index + 1).padStart(2, "0")} · {step.label}</p>
                  <h3 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#0b1f1c]">{step.title}</h3>
                  <motion.p initial={false} animate={{height: on ? "auto" : 0, opacity: on ? 1 : 0}} transition={{duration: 0.4, ease: EASE}} className="overflow-hidden text-[15px] leading-7 text-[#4a5b58]">
                    <span className="block pt-2">{step.text}</span>
                  </motion.p>
                </div>
              </li>;
            })}</ol>
          </div>
          <AppFrame className="rounded-[22px]" label={`EstateOS · ${STEPS[active].label}`}>
            <div className="relative h-[440px] bg-white">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={active} className="absolute inset-0" initial={reduce ? false : {opacity: 0, y: 24, filter: "blur(6px)"}} animate={{opacity: 1, y: 0, filter: "blur(0px)"}}
                  exit={reduce ? undefined : {opacity: 0, y: -24, filter: "blur(6px)"}} transition={{duration: 0.5, ease: EASE}}>
                  <Mock />
                </motion.div>
              </AnimatePresence>
            </div>
          </AppFrame>
        </div>
      </div>
    </div>

    {/* Phones and tablets: the same steps, stacked. */}
    <ol className="mx-auto mt-12 max-w-2xl space-y-14 px-5 pb-10 lg:hidden">{STEPS.map((step, index) => <Reveal as="li" key={step.label}>
      <p className="text-xs font-semibold tracking-[0.16em] text-[#087563] uppercase">{String(index + 1).padStart(2, "0")} · {step.label}</p>
      <h3 className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-[#0b1f1c]">{step.title}</h3>
      <p className="mt-2 text-[15px] leading-7 text-[#4a5b58]">{step.text}</p>
      <AppFrame className="mt-5 rounded-2xl" label={`EstateOS · ${step.label}`}><div className="h-[380px] bg-white"><step.mock /></div></AppFrame>
    </Reveal>)}</ol>
  </section>;
}
