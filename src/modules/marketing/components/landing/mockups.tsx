"use client";

import { motion, useReducedMotion } from "motion/react";
import { Bell, Building2, CalendarClock, Check, CheckCheck, Globe, LayoutDashboard, Mail, MapPin, MessageCircle, Phone, Search, Sparkles, UsersRound, Workflow } from "lucide-react";
import { cn } from "@/lib/utils";
import { EASE } from "./primitives";

/*
 * Product illustrations drawn in code with EstateOS's own visual language.
 * The names, prices and times are sample data for illustration only.
 */

export function LogoMark({className}: {className?: string}) {
  return <span aria-hidden="true" className={cn("flex size-8 shrink-0 items-end justify-center gap-[3px] rounded-[9px] bg-[#087563] p-[7px] text-white", className)}>
    <span className="h-2.5 w-[3px] rounded-t-sm bg-current" /><span className="h-[18px] w-[3px] rounded-t-sm bg-current" /><span className="h-3.5 w-[3px] rounded-t-sm bg-current" />
  </span>;
}

const initials = (name: string) => name.split(" ").map(part => part[0]).slice(0, 2).join("");
function Avatar({name, className}: {name: string; className?: string}) {
  return <span className={cn("flex size-6 shrink-0 items-center justify-center rounded-full bg-[#e6f3ef] text-[9px] font-semibold text-[#087563]", className)}>{initials(name)}</span>;
}

const BARS = [38, 52, 44, 66, 58, 74, 62, 88, 70, 82, 94, 78];

/** The workspace dashboard: sidebar, KPI tiles, a lead chart and recent leads. */
export function DashboardMock() {
  return <div className="flex h-full w-full overflow-hidden rounded-[inherit] bg-[#f6f8fa] text-left text-[#182c34]">
    <aside className="hidden w-44 shrink-0 flex-col gap-1 border-r border-[#e3e9ed] bg-white p-3 sm:flex">
      <div className="mb-3 flex items-center gap-2 px-1"><LogoMark className="size-6 rounded-md p-[5px]" /><span className="text-[13px] font-semibold">Estate<span className="text-[#087563]">OS</span></span></div>
      {[[LayoutDashboard, "Dashboard", true], [UsersRound, "Leads"], [MessageCircle, "Inbox"], [Building2, "Projects"], [MapPin, "Map"], [CalendarClock, "Tasks"], [Workflow, "Automation"], [Sparkles, "AI Copilot"]].map(([Icon, label, active]) => {
        const I = Icon as typeof LayoutDashboard;
        return <span key={label as string} className={cn("flex items-center gap-2 rounded-md px-2 py-1.5 text-[11px]", active ? "bg-[#e9f3ef] font-semibold text-[#075f50]" : "text-[#526670]")}><I className="size-3.5" />{label as string}</span>;
      })}
    </aside>
    <div className="min-w-0 flex-1 p-3 sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div><p className="text-[10px] text-[#60717c]">Good morning, Sara</p><p className="text-[13px] font-semibold">Here&apos;s your agency today</p></div>
        <div className="flex items-center gap-1.5"><span className="hidden items-center gap-1.5 rounded-md border border-[#e3e9ed] bg-white px-2 py-1 text-[10px] text-[#60717c] sm:flex"><Search className="size-3" />Search leads, properties…</span><span className="relative flex size-6 items-center justify-center rounded-md border border-[#e3e9ed] bg-white"><Bell className="size-3" /><span className="absolute -top-1 -right-1 flex size-3 items-center justify-center rounded-full bg-[#087563] text-[7px] font-bold text-white">3</span></span></div>
      </div>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {[["New leads", "128", "+18%"], ["Viewings", "34", "+6"], ["In negotiation", "12", "AED 41.2M"], ["Won this month", "7", "AED 18.6M"]].map(([label, value, note]) => <div key={label} className="rounded-lg border border-[#e3e9ed] bg-white p-2.5">
          <p className="text-[9px] text-[#60717c]">{label}</p><p className="mt-0.5 text-lg leading-tight font-semibold tabular-nums">{value}</p><p className="text-[9px] font-medium text-[#0f8a74]">{note}</p>
        </div>)}
      </div>
      <div className="mt-2 grid gap-2 lg:grid-cols-5">
        <div className="rounded-lg border border-[#e3e9ed] bg-white p-2.5 lg:col-span-3">
          <p className="text-[10px] font-semibold">Lead performance</p>
          <div className="mt-3 flex h-24 items-end gap-1.5 sm:h-36">{BARS.map((height, index) => <span key={index} className="flex-1 rounded-t-[3px] bg-[#087563]/80" style={{height: `${height}%`}} />)}</div>
        </div>
        <div className="rounded-lg border border-[#e3e9ed] bg-white p-2.5 lg:col-span-2">
          <p className="text-[10px] font-semibold">Recent leads</p>
          <ul className="mt-2 space-y-2 sm:space-y-2.5">{[["Omar Haddad", "WhatsApp", "9:12 AM"], ["Priya Nair", "Meta ad", "9:40 AM"], ["James Carter", "Website", "10:05 AM"], ["Aisha Rahman", "Landing page", "10:31 AM"], ["Chen Wei", "Email", "11:02 AM"]].map(([name, source, time]) => <li key={name} className="flex items-center gap-1.5 text-[10px]">
            <Avatar name={name} className="size-5 text-[8px]" /><span className="min-w-0 flex-1 truncate font-medium">{name}</span><span className="text-[#60717c]">{source}</span><span className="text-[#60717c] tabular-nums">{time}</span>
          </li>)}</ul>
        </div>
      </div>
    </div>
  </div>;
}

/** Browser-like frame around a mockup. */
export function AppFrame({children, className, label = "EstateOS workspace"}: {children: React.ReactNode; className?: string; label?: string}) {
  return <div className={cn("overflow-hidden rounded-2xl border border-black/5 bg-white shadow-[0_40px_120px_-40px_rgba(6,60,50,0.45)]", className)}>
    <div className="flex h-8 items-center gap-1.5 border-b border-[#e3e9ed] bg-[#fbfcfc] px-3" aria-hidden="true">
      <span className="size-2 rounded-full bg-[#ff5f57]" /><span className="size-2 rounded-full bg-[#febc2e]" /><span className="size-2 rounded-full bg-[#28c840]" />
      <span className="mx-auto rounded-md bg-[#eef2f1] px-6 py-0.5 text-[9px] text-[#60717c]">{label}</span>
    </div>
    <div className="relative">{children}</div>
  </div>;
}

const SOURCES = [
  {label: "WhatsApp", icon: MessageCircle, tone: "bg-[#e5f8ee] text-[#128c4b]"},
  {label: "Meta Lead Ad", icon: Sparkles, tone: "bg-[#e8effd] text-[#2b62b8]"},
  {label: "Website form", icon: Globe, tone: "bg-[#efecfc] text-[#5b4bc4]"},
  {label: "Email", icon: Mail, tone: "bg-[#fdf1dc] text-[#a35f00]"},
];

/** Step 1: enquiries from every channel arrive as leads with their source. */
export function CaptureMock() {
  const reduce = useReducedMotion();
  return <div className="flex h-full flex-col gap-2.5 p-5">
    <p className="text-[11px] font-semibold text-[#60717c] uppercase tracking-wide">Incoming enquiries</p>
    {[["Layla Al Mansoori", "2BR in Dubai Marina, AED 2.4M", 0], ["Daniel Brooks", "Villa in Arabian Ranches", 1], ["Aisha Rahman", "Off-plan, Business Bay", 2], ["Marco Rossi", "Rent a 1BR in JLT", 3]].map(([name, interest, index]) => {
      const source = SOURCES[index as number];
      return <motion.div key={name as string} initial={reduce ? false : {opacity: 0, x: -24}} whileInView={{opacity: 1, x: 0}} viewport={{once: true}} transition={{duration: 0.6, delay: 0.15 * (index as number), ease: EASE}}
        className="flex items-center gap-3 rounded-xl border border-[#e3e9ed] bg-white p-3 shadow-sm">
        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg", source.tone)}><source.icon className="size-4" /></span>
        <div className="min-w-0 flex-1"><p className="truncate text-[13px] font-semibold text-[#182c34]">{name}</p><p className="truncate text-[11px] text-[#60717c]">{interest}</p></div>
        <span className="rounded-full bg-[#f1f4f6] px-2 py-0.5 text-[10px] font-medium text-[#526670]">{source.label}</span>
      </motion.div>;
    })}
  </div>;
}

/** Step 2: a lead is routed to the next available agent. */
export function DistributionMock() {
  const reduce = useReducedMotion();
  const agents = [["Sara Khan", "Available"], ["Rahul Menon", "Available"], ["Fatima Ali", "Away"], ["Ahmed Saeed", "Available"]];
  return <div className="flex h-full flex-col p-5">
    <p className="text-[11px] font-semibold text-[#60717c] uppercase tracking-wide">Lead distribution · Round robin</p>
    <div className="mt-3 rounded-xl border border-[#087563]/30 bg-[#e9f3ef] p-3 text-[12px]"><span className="font-semibold text-[#075f50]">New lead:</span> <span className="text-[#182c34]">Layla Al Mansoori · Meta Lead Ad</span></div>
    <div className="mx-auto h-6 w-px bg-[#087563]/40" />
    <div className="grid grid-cols-2 gap-2">{agents.map(([name, status], index) => {
      const chosen = index === 1;
      return <motion.div key={name} initial={false} animate={chosen && !reduce ? {scale: [1, 1.04, 1], borderColor: ["#e3e9ed", "#087563", "#087563"]} : undefined} transition={{duration: 1.2, delay: 0.6, repeat: Infinity, repeatDelay: 2.4}}
        className={cn("flex items-center gap-2 rounded-xl border bg-white p-2.5", chosen ? "border-[#087563] shadow-[0_0_0_3px_rgba(8,117,99,0.12)]" : "border-[#e3e9ed]", status === "Away" && "opacity-55")}>
        <Avatar name={name} /><div className="min-w-0"><p className="truncate text-[12px] font-semibold text-[#182c34]">{name}</p><p className={cn("text-[10px]", status === "Away" ? "text-[#a35f00]" : "text-[#1d7a3a]")}>{chosen ? "Assigned · notified" : status}</p></div>
      </motion.div>;
    })}</div>
    <p className="mt-auto pt-3 text-[11px] text-[#60717c]">Away agents are skipped. Owners can reassign at any time.</p>
  </div>;
}

/** Step 3: the conversation, with WhatsApp messages and a reply draft. */
export function InboxMock() {
  const reduce = useReducedMotion();
  const messages: Array<[string, boolean, string]> = [
    ["Hi, is the 2 bedroom in Marina Gate still available?", false, "9:14 AM"],
    ["Yes, it is. It's on a high floor with full sea view. Would you like to view it this week?", true, "9:16 AM"],
    ["Thursday evening works for me.", false, "9:21 AM"],
  ];
  return <div className="flex h-full flex-col">
    <div className="flex items-center gap-2 border-b border-[#e3e9ed] px-4 py-2.5"><Avatar name="Layla Al Mansoori" className="size-7" /><div><p className="text-[12px] font-semibold text-[#182c34]">Layla Al Mansoori</p><p className="flex items-center gap-1 text-[10px] text-[#128c4b]"><MessageCircle className="size-3" />WhatsApp</p></div></div>
    <div className="flex flex-1 flex-col gap-2 bg-[#f6f8fa] p-4">{messages.map(([text, mine, time], index) => <motion.div key={index} initial={reduce ? false : {opacity: 0, y: 10}} whileInView={{opacity: 1, y: 0}} viewport={{once: true}} transition={{duration: 0.5, delay: 0.35 * index, ease: EASE}}
      className={cn("max-w-[80%] rounded-2xl px-3 py-2 text-[12px] leading-5", mine ? "self-end rounded-br-md bg-[#087563] text-white" : "self-start rounded-bl-md bg-white text-[#182c34] shadow-sm")}>
      {text}<span className={cn("ml-2 inline-flex items-center gap-0.5 align-bottom text-[9px]", mine ? "text-white/70" : "text-[#60717c]")}>{time}{mine && <CheckCheck className="size-3" />}</span>
    </motion.div>)}
      <motion.div initial={reduce ? false : {opacity: 0}} whileInView={{opacity: 1}} viewport={{once: true}} transition={{delay: 1.3}} className="mt-auto flex items-center gap-2 rounded-xl border border-[#087563]/25 bg-white px-3 py-2 text-[11px] text-[#526670]">
        <CalendarClock className="size-3.5 text-[#087563]" />Viewing booked · Thu 6:30 PM · Marina Gate 2, unit 3104
      </motion.div>
    </div>
  </div>;
}

/** Step 4: the pipeline board. */
export function PipelineMock() {
  const columns: Array<[string, string, Array<[string, string]>]> = [
    ["Contacted", "#f59e0b", [["Priya Nair", "AED 1.9M"], ["James Carter", "AED 3.2M"]]],
    ["Viewing", "#6366f1", [["Layla Al Mansoori", "AED 2.4M"]]],
    ["Negotiation", "#f97316", [["Omar Haddad", "AED 6.8M"]]],
    ["Won", "#10b981", [["Chen Wei", "AED 4.1M"]]],
  ];
  return <div className="grid h-full grid-cols-2 gap-2 p-4 sm:grid-cols-4">{columns.map(([stage, color, cards], columnIndex) => <div key={stage} className="flex flex-col gap-1.5 rounded-xl bg-[#eef2f1] p-2">
    <p className="flex items-center gap-1.5 px-1 text-[11px] font-semibold text-[#182c34]"><span className="size-1.5 rounded-full" style={{background: color}} />{stage}<span className="ml-auto text-[10px] font-normal text-[#60717c]">{cards.length}</span></p>
    {cards.map(([name, value], index) => <motion.div key={name} layout initial={{opacity: 0, y: 8}} whileInView={{opacity: 1, y: 0}} viewport={{once: true}} transition={{duration: 0.5, delay: 0.1 * (columnIndex + index), ease: EASE}}
      className="rounded-lg border border-[#e3e9ed] bg-white p-2 shadow-sm">
      <p className="truncate text-[11px] font-semibold text-[#182c34]">{name}</p><p className="text-[10px] text-[#60717c]">{value}</p>
      {stage === "Won" && <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-medium text-[#1d7a3a]"><Check className="size-3" />Deal closed</p>}
    </motion.div>)}
  </div>)}</div>;
}

/** A phone showing the responsive workspace. */
export function PhoneMock({className}: {className?: string}) {
  return <div className={cn("relative w-[220px] rounded-[2.2rem] border-[7px] border-[#0b1f1c] bg-[#0b1f1c] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.55)]", className)}>
    <div className="overflow-hidden rounded-[1.7rem] bg-[#f6f8fa]">
      <div className="flex items-center justify-between bg-white px-3 pt-3 pb-2"><span className="text-[11px] font-semibold text-[#182c34]">My tasks</span><Avatar name="Sara Khan" className="size-5 text-[7px]" /></div>
      <div className="space-y-1.5 p-2.5">
        <div className="grid grid-cols-2 gap-1.5">{[["Overdue", "2", "text-[#b42336]"], ["Today", "5", "text-[#a35f00]"]].map(([label, value, tone]) => <div key={label} className="rounded-lg bg-white p-2"><p className="text-[8px] text-[#60717c]">{label}</p><p className={cn("text-base font-semibold", tone)}>{value}</p></div>)}</div>
        {[["Call back Omar Haddad", "10:30 AM"], ["Send payment plan to Priya", "12:00 PM"], ["Viewing: Marina Gate 2", "6:30 PM"]].map(([title, time]) => <div key={title} className="flex items-center gap-2 rounded-lg bg-white p-2">
          <span className="size-3 shrink-0 rounded-full border-[1.5px] border-[#087563]/60" /><div className="min-w-0 flex-1"><p className="truncate text-[9px] font-semibold text-[#182c34]">{title}</p><p className="text-[8px] text-[#60717c]">{time}</p></div>
        </div>)}
        <div className="flex items-center gap-2 rounded-lg bg-[#087563] p-2 text-white"><Phone className="size-3" /><span className="text-[9px] font-medium">Call Layla Al Mansoori</span></div>
      </div>
    </div>
  </div>;
}
