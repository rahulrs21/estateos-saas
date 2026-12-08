"use client";

import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { BadgeCheck, Building2, CalendarClock, FileText, Globe, Mail, MapPin, Megaphone, MessageCircle, Target, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { LogoMark } from "./mockups";
import { Reveal, SectionHeading } from "./primitives";

/* ------------------------------------------------------------------ fanned records */

const RECORDS = [
  {icon: MessageCircle, tone: "bg-[#e5f8ee] text-[#128c4b]", kicker: "New lead · WhatsApp", title: "Layla Al Mansoori", lines: [["Interested in", "2BR, Dubai Marina"], ["Budget", "AED 2.2M – 2.6M"]]},
  {icon: Building2, tone: "bg-[#e6effc] text-[#2b62b8]", kicker: "Listing · For sale", title: "Marina Gate 2, unit 3104", lines: [["Price", "AED 2,450,000"], ["Size", "1,284 sq ft · Sea view"]]},
  {icon: CalendarClock, tone: "bg-[#efecfc] text-[#5b4bc4]", kicker: "Viewing", title: "Thu, 6:30 PM", lines: [["With", "Layla Al Mansoori"], ["Agent", "Rahul Menon"]]},
  {icon: Wallet, tone: "bg-[#fdf1dc] text-[#a35f00]", kicker: "Payment plan", title: "60 / 40 post-handover", lines: [["Down payment", "10% on booking"], ["Handover", "Q4 2027"]]},
  {icon: BadgeCheck, tone: "bg-[#e3f4ef] text-[#087563]", kicker: "Deal · Won", title: "AED 2,400,000", lines: [["Stage", "Closed won"], ["Commission", "2% · AED 48,000"]]},
];

function FanCard({record, index, progress}: {record: (typeof RECORDS)[number]; index: number; progress: MotionValue<number>}) {
  const reduce = useReducedMotion();
  const offset = index - (RECORDS.length - 1) / 2;
  // Stacked at first; fans out into an arc as the section scrolls into view.
  const x = useTransform(progress, [0, 1], [0, offset * 205]);
  const y = useTransform(progress, [0, 1], [index * -6, Math.abs(offset) * 28]);
  const rotate = useTransform(progress, [0, 1], [offset * 2, offset * 9]);
  const Icon = record.icon;
  return <motion.div style={reduce ? {x: offset * 205, y: Math.abs(offset) * 28, rotate: offset * 9} : {x, y, rotate}}
    className="absolute top-0 left-1/2 -ml-[118px] w-[236px] origin-bottom rounded-2xl border border-black/5 bg-white p-4 shadow-[0_30px_60px_-30px_rgba(6,60,50,0.45)]" >
    <span className={cn("flex size-9 items-center justify-center rounded-xl", record.tone)}><Icon className="size-[18px]" aria-hidden="true" /></span>
    <p className="mt-3 text-[11px] font-medium tracking-wide text-[#60717c] uppercase">{record.kicker}</p>
    <p className="mt-0.5 text-[17px] font-semibold tracking-[-0.02em] text-[#0b1f1c]">{record.title}</p>
    <dl className="mt-3 space-y-1.5 border-t border-[#eef2f1] pt-3 text-[12px]">{record.lines.map(([term, value]) => <div key={term} className="flex justify-between gap-2"><dt className="text-[#60717c]">{term}</dt><dd className="font-medium text-[#182c34]">{value}</dd></div>)}</dl>
  </motion.div>;
}

export function Lifecycle() {
  const area = useRef<HTMLDivElement>(null);
  const {scrollYProgress} = useScroll({target: area, offset: ["start 0.95", "center 0.55"]});
  return <section className="overflow-hidden pt-8 pb-24 sm:pt-10 sm:pb-32">
    <SectionHeading eyebrow="One record, start to finish" title={<>Everything about a deal,<br className="hidden sm:block" /> in one place</>}>
      The lead, the listing, the viewing, the payment plan and the commission stay connected, so anyone on the team can pick it up.
    </SectionHeading>
    <div ref={area} className="relative mx-auto mt-16 h-[300px] max-w-6xl" aria-label="A lead, a listing, a viewing, a payment plan and a closed deal, linked together">
      <div className="absolute inset-0 hidden sm:block">{RECORDS.map((record, index) => <FanCard key={record.title} record={record} index={index} progress={scrollYProgress} />)}</div>
      <ul className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-4 sm:hidden">{RECORDS.map(record => <li key={record.title} className="w-[78%] shrink-0 snap-center rounded-2xl border border-black/5 bg-white p-4 shadow-sm">
        <span className={cn("flex size-9 items-center justify-center rounded-xl", record.tone)}><record.icon className="size-[18px]" aria-hidden="true" /></span>
        <p className="mt-3 text-[11px] font-medium tracking-wide text-[#60717c] uppercase">{record.kicker}</p><p className="text-[17px] font-semibold text-[#0b1f1c]">{record.title}</p>
      </li>)}</ul>
    </div>
  </section>;
}

/* ------------------------------------------------------------------ integrations */

const INTEGRATIONS = [
  {label: "WhatsApp Business", icon: MessageCircle, angle: -160, radius: 1},
  {label: "Meta Lead Ads", icon: Megaphone, angle: -115, radius: 0.86},
  {label: "Google Ads", icon: Target, angle: -65, radius: 1},
  {label: "Gmail", icon: Mail, angle: -20, radius: 0.86},
  {label: "Outlook", icon: Mail, angle: 20, radius: 1},
  {label: "Landing pages", icon: FileText, angle: 65, radius: 0.86},
  {label: "Google Maps", icon: MapPin, angle: 115, radius: 1},
  {label: "Website forms", icon: Globe, angle: 160, radius: 0.86},
];

export function Integrations() {
  const reduce = useReducedMotion();
  const area = useRef<HTMLDivElement>(null);
  const {scrollYProgress} = useScroll({target: area, offset: ["start end", "end start"]});
  const spin = useTransform(scrollYProgress, [0, 1], [-18, 18]);
  // Keeps the pills upright while the ring turns.
  const upright = useTransform(spin, latest => -latest);
  return <section className="py-24 sm:py-32">
    <SectionHeading eyebrow="Connected" title={<>Works with the channels<br className="hidden sm:block" /> your leads already use</>}>
      Connect your WhatsApp Business number, ad accounts and mailboxes once. Every enquiry and reply then lands on the right lead.
    </SectionHeading>
    <ul className="mx-auto mt-10 flex max-w-md flex-wrap justify-center gap-2 px-5 sm:hidden">{INTEGRATIONS.map(item => <li key={item.label} className="flex items-center gap-2 rounded-full border border-black/5 bg-white py-1.5 pr-3.5 pl-1.5 text-[13px] font-semibold text-[#0b1f1c] shadow-sm">
      <span className="flex size-6 items-center justify-center rounded-full bg-[#e9f3ef] text-[#087563]"><item.icon className="size-3" aria-hidden="true" /></span>{item.label}</li>)}</ul>
    <div ref={area} className="relative mx-auto mt-14 hidden aspect-[16/9] w-full max-w-4xl sm:block">
      <svg className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {[34, 46].map(r => <ellipse key={r} cx="50" cy="50" rx={r} ry={r * 0.82} fill="none" stroke="#087563" strokeOpacity="0.14" strokeDasharray="1 1.6" vectorEffect="non-scaling-stroke" />)}
      </svg>
      <motion.div style={reduce ? undefined : {rotate: spin}} className="absolute inset-0">
        {INTEGRATIONS.map((item, index) => {
          const radians = (item.angle * Math.PI) / 180;
          const left = 50 + Math.cos(radians) * 44 * item.radius;
          const top = 50 + Math.sin(radians) * 38 * item.radius;
          return <motion.div key={item.label} style={{left: `${left}%`, top: `${top}%`, rotate: reduce ? 0 : upright}} className="absolute -translate-x-1/2 -translate-y-1/2"
            initial={reduce ? false : {opacity: 0, scale: 0.5}} whileInView={{opacity: 1, scale: 1}} viewport={{once: true}} transition={{type: "spring", bounce: 0, duration: 0.7, delay: index * 0.06}}>
            <span className="flex items-center gap-2 rounded-full border border-black/5 bg-white py-2 pr-4 pl-2 text-[13px] font-semibold whitespace-nowrap text-[#0b1f1c] shadow-[0_14px_30px_-16px_rgba(6,60,50,0.45)]">
              <span className="flex size-7 items-center justify-center rounded-full bg-[#e9f3ef] text-[#087563]"><item.icon className="size-3.5" aria-hidden="true" /></span>{item.label}
            </span>
          </motion.div>;
        })}
      </motion.div>
      <Reveal className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="relative flex size-28 items-center justify-center rounded-[30px] bg-[#087563] shadow-[0_30px_60px_-20px_rgba(8,117,99,0.7)] sm:size-36">
          <span className="absolute inset-0 rounded-[30px] bg-[#087563] motion-safe:animate-ping [animation-duration:3s] opacity-20" aria-hidden="true" />
          <LogoMark className="size-16 rounded-2xl bg-white/15 p-4 sm:size-20" />
        </div>
      </Reveal>
    </div>
  </section>;
}
