"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { BarChart3, Building2, Check, LayoutTemplate, ListChecks, MapPin, Route } from "lucide-react";
import { cn } from "@/lib/utils";
import { EASE, Reveal, SectionHeading } from "./primitives";

/** A feature card with a soft spotlight that follows the pointer. */
function Card({title, text, icon: Icon, children, className, delay = 0}: {title: string; text: string; icon: typeof Route; children: ReactNode; className?: string; delay?: number}) {
  return <Reveal delay={delay} className={className}>
    <article onPointerMove={event => {
      const rect = event.currentTarget.getBoundingClientRect();
      event.currentTarget.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
      event.currentTarget.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
    }} className="group relative flex h-full flex-col overflow-hidden rounded-[28px] border border-black/5 bg-white p-6 shadow-[0_20px_50px_-35px_rgba(6,60,50,0.5)] transition-[transform,box-shadow] duration-500 hover:-translate-y-1 hover:shadow-[0_30px_60px_-30px_rgba(6,60,50,0.5)] sm:p-7">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100 [background:radial-gradient(380px_circle_at_var(--spot-x)_var(--spot-y),rgba(16,185,129,0.10),transparent_60%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 [background-image:radial-gradient(rgba(11,31,28,0.07)_1px,transparent_1px)] [background-size:16px_16px] [mask-image:linear-gradient(to_bottom,#000,transparent_70%)]" />
      <div className="relative flex flex-1 flex-col justify-center">{children}</div>
      <div className="relative mt-6">
        <span className="flex size-9 items-center justify-center rounded-xl bg-[#e9f3ef] text-[#087563]"><Icon className="size-[18px]" aria-hidden="true" /></span>
        <h3 className="mt-4 text-xl font-semibold tracking-[-0.03em] text-[#0b1f1c]">{title}</h3>
        <p className="mt-1.5 text-[15px] leading-6 text-[#4a5b58]">{text}</p>
      </div>
    </article>
  </Reveal>;
}

function Inventory() {
  const reduce = useReducedMotion();
  const units = ["Unit 1204 · 1BR", "Unit 2608 · 2BR", "Unit 3104 · 2BR", "PH 4501 · 4BR"];
  return <div className="flex h-full flex-col items-center justify-center gap-3 pt-2">
    <span className="rounded-xl border border-[#087563]/25 bg-[#e9f3ef] px-4 py-2 text-[13px] font-semibold text-[#075f50]">Harbour Point Developments</span>
    <motion.span initial={reduce ? false : {scaleY: 0}} whileInView={{scaleY: 1}} viewport={{once: true}} transition={{duration: 0.5, ease: EASE}} className="h-5 w-px origin-top bg-[#087563]/40" />
    <span className="rounded-xl border border-black/5 bg-white px-4 py-2 text-[13px] font-semibold text-[#0b1f1c] shadow-sm">Marina Crest Residences</span>
    <div className="grid w-full grid-cols-2 gap-2">{units.map((unit, index) => <motion.span key={unit} initial={reduce ? false : {opacity: 0, y: 10}} whileInView={{opacity: 1, y: 0}} viewport={{once: true}} transition={{duration: 0.5, delay: 0.3 + index * 0.1, ease: EASE}}
      className="rounded-lg border border-black/5 bg-[#f6f8fa] px-2.5 py-1.5 text-center text-[11px] font-medium text-[#526670]">{unit}</motion.span>)}</div>
  </div>;
}

function Distribution() {
  const reduce = useReducedMotion();
  const agents = [["SK", "Sara"], ["RM", "Rahul"], ["FA", "Fatima"], ["AS", "Ahmed"], ["NJ", "Nadia"]];
  return <div className="flex flex-col items-center gap-5 py-4">
    <div className="flex flex-wrap items-center justify-center gap-2 text-[12px]">
      <span className="rounded-full border border-black/5 bg-white px-3 py-1.5 font-semibold text-[#0b1f1c] shadow-sm">Meta Lead Ads</span>
      <span className="text-[#0b1f1c]/30" aria-hidden="true">→</span>
      <span className="rounded-full border border-black/5 bg-white px-3 py-1.5 font-semibold text-[#0b1f1c] shadow-sm">Sales team</span>
      <span className="text-[#0b1f1c]/30" aria-hidden="true">→</span>
      <span className="rounded-full bg-[#e9f3ef] px-3 py-1.5 font-semibold text-[#075f50]">Round robin</span>
    </div>
    <div className="flex items-end gap-3 sm:gap-5">{agents.map(([short, name], index) => {
      const away = index === 2;
      return <div key={short} className="flex flex-col items-center gap-1.5">
        <motion.span animate={reduce || away ? undefined : {y: [0, -10, 0], boxShadow: ["0 0 0 0 rgba(8,117,99,0)", "0 0 0 5px rgba(8,117,99,0.22)", "0 0 0 0 rgba(8,117,99,0)"]}}
          transition={{duration: 0.9, delay: index * 0.9, repeat: Infinity, repeatDelay: agents.length * 0.9 - 0.9, ease: "easeInOut"}}
          className={cn("flex size-12 items-center justify-center rounded-full border-2 border-white text-[12px] font-semibold shadow-sm sm:size-14", away ? "bg-[#fdf1dc] text-[#a35f00] opacity-55" : "bg-[#e9f3ef] text-[#087563]")}>{short}</motion.span>
        <span className="text-[11px] text-[#60717c]">{away ? "Away" : name}</span>
      </div>;
    })}</div>
  </div>;
}

function MapPins() {
  const reduce = useReducedMotion();
  const pins = [[22, 30], [48, 52], [70, 28], [36, 70], [78, 62], [58, 40]];
  return <div className="relative h-full min-h-40 overflow-hidden rounded-2xl bg-[#e8f0ee]">
    <svg className="absolute inset-0 size-full text-[#087563]/15" aria-hidden="true"><defs><pattern id="landing-map-grid" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" fill="none" stroke="currentColor" /></pattern></defs><rect width="100%" height="100%" fill="url(#landing-map-grid)" /><path d="M0 120 C 80 90, 140 150, 260 100 S 420 60, 520 110" fill="none" stroke="#9cc9e6" strokeWidth="14" opacity="0.7" /></svg>
    {pins.map(([x, y], index) => <motion.span key={index} style={{left: `${x}%`, top: `${y}%`}} className="absolute -translate-x-1/2 -translate-y-full"
      initial={reduce ? false : {opacity: 0, y: -14}} whileInView={{opacity: 1, y: 0}} viewport={{once: true}} transition={{type: "spring", bounce: 0.35, duration: 0.6, delay: 0.1 * index}}>
      <MapPin className="size-6 fill-[#087563] text-white drop-shadow" aria-hidden="true" />
    </motion.span>)}
  </div>;
}

function Builder() {
  const reduce = useReducedMotion();
  return <div className="mx-auto flex h-full max-w-xs flex-col gap-2 rounded-2xl border border-black/5 bg-[#f6f8fa] p-3">
    {["h-14 bg-[#087563]/85", "h-3 w-2/3 bg-[#0b1f1c]/15", "h-3 w-1/2 bg-[#0b1f1c]/10", "h-10 bg-white"].map((block, index) => <motion.span key={index} className={cn("block rounded-lg", block)}
      initial={reduce ? false : {opacity: 0, x: index % 2 ? 16 : -16}} whileInView={{opacity: 1, x: 0}} viewport={{once: true}} transition={{duration: 0.5, delay: 0.12 * index, ease: EASE}} />)}
    <span className="self-start rounded-full bg-[#0b1f1c] px-3 py-1 text-[10px] font-semibold text-white">Book a viewing</span>
  </div>;
}

function Tasks() {
  const reduce = useReducedMotion();
  return <ul className="space-y-2 pt-1">{["Call back Omar Haddad", "Send payment plan to Priya", "Confirm Thursday viewing"].map((task, index) => <li key={task} className="flex items-center gap-2.5 rounded-xl border border-black/5 bg-white px-3 py-2.5 text-[13px] text-[#0b1f1c] shadow-sm">
    <motion.span initial={reduce ? false : {backgroundColor: "#ffffff", borderColor: "rgba(11,31,28,0.25)"}} whileInView={{backgroundColor: "#087563", borderColor: "#087563"}} viewport={{once: true}} transition={{delay: 0.5 + index * 0.45, duration: 0.3}}
      className="flex size-5 shrink-0 items-center justify-center rounded-full border-[1.5px] text-white"><Check className="size-3" strokeWidth={3} aria-hidden="true" /></motion.span>{task}
  </li>)}</ul>;
}

function Reports() {
  const reduce = useReducedMotion();
  const bars = [42, 64, 50, 78, 60, 92, 74];
  return <div className="flex h-full min-h-36 items-end gap-2 pt-2">{bars.map((height, index) => <motion.span key={index} className="flex-1 origin-bottom rounded-t-lg bg-linear-to-t from-[#087563] to-[#19b98a]" style={{height: `${height}%`}}
    initial={reduce ? false : {scaleY: 0}} whileInView={{scaleY: 1}} viewport={{once: true}} transition={{duration: 0.8, delay: index * 0.07, ease: EASE}} />)}</div>;
}

export function Features() {
  return <section id="features" className="scroll-mt-24 bg-white py-24 sm:py-32">
    <SectionHeading eyebrow="Built for agencies" title={<>Everything your team<br className="hidden sm:block" /> works with, every day</>}>
      Inventory, distribution, maps, websites, tasks and reports are part of the same workspace, not separate tools to stitch together.
    </SectionHeading>
    <div className="mx-auto mt-14 grid max-w-6xl gap-4 px-5 sm:px-8 md:grid-cols-6">
      <Card className="md:col-span-4" icon={Route} title="Lead distribution" text="Round-robin or rule-based assignment that respects who is away, with an instant notification to the agent."><Distribution /></Card>
      <Card className="md:col-span-2" delay={0.05} icon={Building2} title="Developers, projects and units" text="Your whole inventory, from developer down to each unit and listing."><Inventory /></Card>
      <Card className="md:col-span-2" icon={MapPin} title="Map view" text="See projects and properties on the map and match them to what a buyer wants."><MapPins /></Card>
      <Card className="md:col-span-2" delay={0.05} icon={LayoutTemplate} title="Websites and landing pages" text="Publish agency pages and campaign landing pages whose forms create leads."><Builder /></Card>
      <Card className="md:col-span-2" delay={0.1} icon={ListChecks} title="Tasks and follow-ups" text="Every agent sees what is overdue, due today and coming next."><Tasks /></Card>
      <Card className="md:col-span-6 lg:col-span-6" icon={BarChart3} title="Reports that answer real questions" text="Lead sources, pipeline value, calls and agent activity, for any period you choose."><Reports /></Card>
    </div>
  </section>;
}
