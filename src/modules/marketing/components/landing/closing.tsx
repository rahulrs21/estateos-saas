"use client";

import Link from "next/link";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { ArrowRight, Building, FileClock, KeyRound, UserCog } from "lucide-react";
import { LogoMark, PhoneMock } from "./mockups";
import { Marquee, Reveal, SectionHeading } from "./primitives";

const SAFEGUARDS = [
  {icon: Building, title: "Each agency kept separate", text: "Every request is checked against the signed-in person's company on the server. One agency never sees another's data."},
  {icon: UserCog, title: "Roles and record access", text: "Owners, admins, managers and agents each see and change only what their role allows, down to individual leads."},
  {icon: FileClock, title: "Audit trail", text: "Sensitive changes such as assignments, role changes and settings are recorded with who did what and when."},
  {icon: KeyRound, title: "Verified sign-in", text: "Accounts sign in with a verified email address, and every change is protected against cross-site requests."},
];

export function Security() {
  return <section id="security" className="scroll-mt-24 py-24 sm:py-32">
    <SectionHeading eyebrow="Security" title={<>Built for teams,<br className="hidden sm:block" /> safe by design</>}>
      Client details, budgets and conversations are sensitive. EstateOS treats them that way from the first line of code.
    </SectionHeading>
    <ul className="mx-auto mt-14 grid max-w-6xl gap-4 px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">{SAFEGUARDS.map((item, index) => <Reveal as="li" key={item.title} delay={index * 0.06}>
      <div className="h-full rounded-[24px] border border-black/5 bg-white p-6 shadow-[0_20px_50px_-40px_rgba(6,60,50,0.5)]">
        <span className="flex size-10 items-center justify-center rounded-xl bg-[#e9f3ef] text-[#087563]"><item.icon className="size-5" aria-hidden="true" /></span>
        <h3 className="mt-5 text-lg font-semibold tracking-[-0.02em] text-[#0b1f1c]">{item.title}</h3>
        <p className="mt-2 text-[14px] leading-6 text-[#4a5b58]">{item.text}</p>
      </div>
    </Reveal>)}</ul>
  </section>;
}

const CAPABILITIES = ["Lead capture", "Round-robin distribution", "WhatsApp inbox", "Gmail and Outlook", "Meta Lead Ads", "Google Ads reporting", "Kanban pipeline", "Viewings", "Follow-ups", "Developers and projects", "Map view", "Landing pages", "AI Copilot", "Workflow automation", "Reports"];

export function CapabilityTicker() {
  return <section aria-label="Capabilities" className="border-y border-black/5 bg-white py-5">
    <Marquee duration={48}>{CAPABILITIES.map(item => <span key={item} className="flex items-center gap-3 text-[15px] font-medium whitespace-nowrap text-[#0b1f1c]/70">
      <span className="size-1.5 rounded-full bg-[#19b98a]" aria-hidden="true" />{item}
    </span>)}</Marquee>
  </section>;
}

export function FinalCta() {
  const reduce = useReducedMotion();
  const area = useRef<HTMLDivElement>(null);
  const {scrollYProgress} = useScroll({target: area, offset: ["start end", "end start"]});
  const phoneY = useTransform(scrollYProgress, [0, 1], [80, -60]);
  return <section className="px-3 py-10 sm:px-5 sm:py-16">
    <div ref={area} className="relative mx-auto grid max-w-[1240px] items-center gap-10 overflow-hidden rounded-[36px] bg-[linear-gradient(120deg,#0c9a77_0%,#087563_50%,#05584b_100%)] px-6 pt-16 sm:px-14 lg:grid-cols-[1.2fr_1fr] lg:pt-0">
      <div aria-hidden="true" className="absolute -right-24 -bottom-24 size-[420px] rounded-full bg-[#9ff5d4]/20 blur-3xl" />
      <Reveal className="relative lg:py-24">
        <h2 className="text-[2.2rem] leading-[1.05] font-semibold tracking-[-0.045em] text-white text-balance sm:text-5xl">Bring your whole agency into one workspace</h2>
        <p className="mt-5 max-w-lg text-base leading-7 text-white/80 sm:text-lg">Works on desktop and on your phone, so agents can follow up from a viewing as easily as from the office.</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href="/signup" className="group inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white px-7 text-base font-semibold text-[#075f50] transition-transform hover:-translate-y-0.5 active:scale-[0.97]">
            Create your workspace<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
          <Link href="/login" className="inline-flex h-12 items-center justify-center rounded-full border border-white/40 px-7 text-base font-semibold text-white transition-colors hover:bg-white/10">Sign in</Link>
        </div>
      </Reveal>
      <motion.div style={reduce ? undefined : {y: phoneY}} className="relative mx-auto lg:-mb-16"><PhoneMock /></motion.div>
    </div>
  </section>;
}

export function LandingFooter() {
  const columns = [
    {title: "Product", links: [["How it works", "#platform"], ["Features", "#features"], ["AI", "#ai"], ["Automation", "#automation"], ["Security", "#security"]]},
    {title: "Account", links: [["Sign in", "/login"], ["Create an account", "/signup"], ["Forgot password", "/forgot-password"]]},
    {title: "Legal", links: [["Privacy policy", "/privacy"], ["Terms of service", "/terms"], ["Data deletion", "/data-deletion"]]},
  ];
  return <footer className="bg-[linear-gradient(135deg,#05584b_0%,#087563_55%,#0c9a77_100%)] text-white">
    <div className="mx-auto max-w-6xl px-5 pt-16 pb-10 sm:px-8">
      <div className="flex flex-col gap-10 border-b border-white/15 pb-12 lg:flex-row lg:justify-between">
        <div className="max-w-sm">
          <Link href="/" className="flex items-center gap-2"><LogoMark className="size-9 rounded-[10px] ring-1 ring-white/25" /><span className="text-xl font-semibold tracking-[-0.04em]">EstateOS</span></Link>
          <p className="mt-4 text-[15px] leading-7 text-white/75">The real estate CRM for UAE agencies: leads, inventory, conversations and your team in one place.</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-10 sm:grid-cols-3">{columns.map(column => <div key={column.title}>
          <p className="text-sm font-semibold">{column.title}</p>
          <ul className="mt-4 space-y-3">{column.links.map(([label, href]) => <li key={href}>
            {href.startsWith("#") ? <a href={href} className="text-[15px] text-white/75 transition-colors hover:text-white">{label}</a> : <Link href={href} className="text-[15px] text-white/75 transition-colors hover:text-white">{label}</Link>}
          </li>)}</ul>
        </div>)}</nav>
      </div>
      <p className="pt-8 text-sm text-white/60">© EstateOS. All rights reserved.</p>
    </div>
  </footer>;
}
