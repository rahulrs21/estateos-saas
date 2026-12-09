"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { ArrowDown, Bot, GripVertical, Mic, PenLine, Plus, RotateCcw, Sparkles, Target } from "lucide-react";
import { cn } from "@/lib/utils";
import { EASE, Reveal, SectionHeading } from "./primitives";

/* ------------------------------------------------------------------ AI */

const QUESTION = "Which leads should I call first today?";
const ANSWER = "Three leads need you first: Omar Haddad asked for a second viewing and is in negotiation at AED 6.8M; Priya Nair opened the payment plan twice this morning; Layla Al Mansoori has a viewing tomorrow and no confirmation yet.";

/** Types the answer out once the card is on screen. */
function useTypewriter(text: string, start: boolean) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!start || reduce) return;
    const timer = setInterval(() => setShown(count => {
      if (count >= text.length) { clearInterval(timer); return count; }
      return count + 2;
    }), 22);
    return () => clearInterval(timer);
  }, [start, reduce, text]);
  return reduce ? text : text.slice(0, shown);
}

function CopilotDemo() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, {once: true, margin: "-20% 0px"});
  const answer = useTypewriter(ANSWER, inView);
  const reduce = useReducedMotion();
  return <div ref={ref} className="rounded-[28px] border border-white/10 bg-white/[0.04] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] sm:p-6">
    <div className="flex items-center gap-2 text-[13px] font-semibold text-white"><span className="flex size-7 items-center justify-center rounded-lg bg-[#19b98a]/20 text-[#7ff2c8]"><Bot className="size-4" aria-hidden="true" /></span>AI Copilot</div>
    <div className="mt-5 space-y-3">
      <motion.p initial={reduce ? false : {opacity: 0, y: 8}} animate={inView ? {opacity: 1, y: 0} : undefined} transition={{duration: 0.5, ease: EASE}}
        className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-[#19b98a] px-4 py-2.5 text-[14px] text-[#04241d]">{QUESTION}</motion.p>
      <p className="max-w-[92%] rounded-2xl rounded-bl-md bg-white/[0.07] px-4 py-3 text-[14px] leading-6 text-white/85" aria-live="off">
        {answer}{answer.length < ANSWER.length && <span className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-[#7ff2c8]" aria-hidden="true" />}
      </p>
    </div>
    <div className="mt-5 flex items-center gap-3 rounded-2xl border border-white/10 bg-black/20 px-4 py-3">
      <Mic className="size-4 text-[#7ff2c8]" aria-hidden="true" />
      <div className="flex h-6 flex-1 items-center gap-[3px]" aria-hidden="true">{Array.from({length: 36}, (_, index) => <motion.span key={index} className="w-[3px] rounded-full bg-[#7ff2c8]/70"
        animate={reduce ? undefined : {height: ["20%", `${30 + ((index * 37) % 70)}%`, "20%"]}} transition={{duration: 1.1, repeat: Infinity, delay: (index % 9) * 0.08, ease: "easeInOut"}} style={{height: "30%"}} />)}</div>
      <span className="text-[12px] text-white/60">Voice mode</span>
    </div>
  </div>;
}

export function AiSection() {
  const items = [
    {icon: Target, title: "Lead score and next actions", text: "See which leads are warm and what to do next, with the reasons spelled out."},
    {icon: PenLine, title: "Content Studio", text: "Draft WhatsApp follow-ups, emails and client proposals from the lead's own details."},
    {icon: Mic, title: "Talk to your CRM", text: "Ask the Copilot in plain language, by typing or by voice, and open the records it finds."},
  ];
  return <section id="ai" className="relative scroll-mt-24 overflow-hidden bg-[#06201b] py-24 text-white sm:py-32">
    <div aria-hidden="true" className="absolute -top-32 left-1/2 h-[480px] w-[880px] -translate-x-1/2 rounded-full bg-[#19b98a]/15 blur-3xl" />
    <div className="relative">
      <SectionHeading tone="dark" eyebrow="AI built in" title={<>An assistant that knows<br className="hidden sm:block" /> your pipeline</>}>
        EstateOS AI works on your company&apos;s own records and respects each person&apos;s access. It suggests; your team decides.
      </SectionHeading>
      <div className="mx-auto mt-14 grid max-w-6xl items-center gap-10 px-5 sm:px-8 lg:grid-cols-[1.15fr_1fr]">
        <Reveal><CopilotDemo /></Reveal>
        <ul className="space-y-4">{items.map((item, index) => <Reveal as="li" key={item.title} delay={0.08 * index}>
          <div className="flex gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5 transition-colors hover:bg-white/[0.06]">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#19b98a]/15 text-[#7ff2c8]"><item.icon className="size-5" aria-hidden="true" /></span>
            <div><h3 className="text-lg font-semibold tracking-[-0.02em]">{item.title}</h3><p className="mt-1 text-[15px] leading-6 text-white/70">{item.text}</p></div>
          </div>
        </Reveal>)}</ul>
      </div>
    </div>
  </section>;
}

/* ------------------------------------------------------------------ automation */

const STEP_CHIPS = ["New lead arrives", "Assign by round robin", "Send WhatsApp template", "Wait 1 day", "Create follow-up task", "Notify the manager", "Move to Contacted", "Lead becomes overdue"];
const SLOTS = 5;

/**
 * A playful workflow builder: click a step, or drag it onto the board, to add
 * it to the workflow. Purely illustrative; real workflows are built and
 * approved inside EstateOS.
 */
export function AutomationSection() {
  const reduce = useReducedMotion();
  const board = useRef<HTMLDivElement>(null);
  const [steps, setSteps] = useState<string[]>(["New lead arrives", "Assign by round robin"]);
  const add = (chip: string) => setSteps(current => current.length >= SLOTS || current.includes(chip) ? current : [...current, chip]);
  // Motion reports the drop point in page coordinates (scroll included); the board's box is in window coordinates.
  const droppedOnBoard = (point: {x: number; y: number}) => {
    const rect = board.current?.getBoundingClientRect();
    const x = point.x - window.scrollX, y = point.y - window.scrollY;
    return !!rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  };

  return <section id="automation" className="scroll-mt-24 px-3 py-6 sm:px-5 sm:py-10">
    <div className="relative mx-auto max-w-[1240px] overflow-hidden rounded-[36px] bg-[linear-gradient(135deg,#05584b_0%,#087563_45%,#19b98a_100%)] px-5 py-20 sm:px-10 sm:py-24">
      <div aria-hidden="true" className="absolute inset-0 opacity-40 [background:repeating-linear-gradient(105deg,transparent_0_80px,rgba(255,255,255,0.07)_80px_130px,transparent_130px_240px)]" />
      <div className="relative">
        <SectionHeading tone="dark" eyebrow="Automation" title="Your playbook, on autopilot">
          Turn the way your agency already works into workflows: assign, remind, message and escalate, with approval before anything goes live.
        </SectionHeading>
        <div className="mx-auto mt-12 grid max-w-5xl gap-5 lg:grid-cols-2">
          {/* Above the board, so a step dragged over it (below, on phones) stays visible until it is dropped. */}
          <Reveal className="relative z-10 rounded-[28px] border border-white/20 bg-white/10 p-5 backdrop-blur sm:p-6">
            <p className="flex items-center gap-2 text-[13px] font-medium text-white/85"><GripVertical className="size-4" aria-hidden="true" />Click or drag a step onto the workflow</p>
            <div className="mt-4 flex flex-wrap gap-2">{STEP_CHIPS.map(chip => {
              const used = steps.includes(chip);
              return <motion.button key={chip} type="button" disabled={used || steps.length >= SLOTS} onClick={() => add(chip)}
                drag={!reduce && !used} dragSnapToOrigin dragElastic={0.6} whileDrag={{scale: 1.06, rotate: -2, zIndex: 20}} whileTap={{scale: 0.96}}
                onDragEnd={(_, info) => { if (droppedOnBoard(info.point)) add(chip); }}
                className={cn("relative cursor-grab touch-none rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-[#0b1f1c] shadow-[0_10px_20px_-12px_rgba(0,0,0,0.5)] transition-opacity active:cursor-grabbing disabled:cursor-default", used && "opacity-35")}>
                {chip}
              </motion.button>;
            })}</div>
          </Reveal>
          <Reveal delay={0.08}>
            <div ref={board} className="rounded-[28px] bg-white p-5 shadow-[0_30px_60px_-30px_rgba(0,30,25,0.6)] sm:p-6">
              <div className="flex items-center justify-between"><p className="text-[13px] font-semibold text-[#0b1f1c]">New lead routine</p>
                <button type="button" onClick={() => setSteps(["New lead arrives", "Assign by round robin"])} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] text-[#526670] hover:bg-black/5"><RotateCcw className="size-3" aria-hidden="true" />Reset</button></div>
              <ol className="mt-4 space-y-1.5">{Array.from({length: SLOTS}, (_, index) => {
                const step = steps[index];
                return <li key={index}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    {step ? <motion.div key={step} layout initial={reduce ? false : {opacity: 0, scale: 0.9, y: -6}} animate={{opacity: 1, scale: 1, y: 0}} transition={{type: "spring", bounce: 0.2, duration: 0.45}}
                      className="flex items-center gap-3 rounded-xl border border-[#087563]/20 bg-[#e9f3ef] px-3.5 py-2.5 text-[13px] font-semibold text-[#075f50]">
                      <span className="flex size-6 items-center justify-center rounded-full bg-white text-[11px] text-[#087563]">{index + 1}</span>{step}
                      {index === 0 && <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#526670]">Trigger</span>}
                    </motion.div>
                      : <motion.div key={`empty-${index}`} className="flex items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-[#0b1f1c]/12 py-2.5 text-[12px] text-[#0b1f1c]/35"><Plus className="size-3.5" aria-hidden="true" />Add a step</motion.div>}
                  </AnimatePresence>
                  {index < SLOTS - 1 && <ArrowDown className="mx-auto my-0.5 size-3 text-[#0b1f1c]/20" aria-hidden="true" />}
                </li>;
              })}</ol>
              <p className="mt-4 flex items-center gap-1.5 text-[12px] text-[#526670]"><Sparkles className="size-3.5 text-[#087563]" aria-hidden="true" />Workflows are reviewed and approved before they run.</p>
            </div>
          </Reveal>
        </div>
      </div>
    </div>
  </section>;
}
