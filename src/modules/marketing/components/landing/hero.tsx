"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import { ArrowRight, Bell, Building2, CalendarClock, KeyRound, Menu, MessageCircle, Sparkles, UsersRound, Workflow, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppFrame, DashboardMock, LogoMark } from "./mockups";
import { EASE, WordsIn } from "./primitives";

const LINKS = [["Platform", "#platform"], ["Features", "#features"], ["AI", "#ai"], ["Automation", "#automation"], ["Security", "#security"]] as const;

/** Floating pill navigation: transparent over the hero, solid glass once the page scrolls. */
export function LandingNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener("scroll", update, {passive: true});
    return () => window.removeEventListener("scroll", update);
  }, []);
  return <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5 sm:pt-4">
    <nav aria-label="Main" className={cn("mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 rounded-full border pr-2 pl-4 transition-[background-color,box-shadow,border-color] duration-300 sm:h-16 sm:pl-5",
      scrolled ? "border-black/5 bg-white/80 shadow-[0_10px_40px_-18px_rgba(6,60,50,0.35)] backdrop-blur-xl" : "border-white/30 bg-white/90 shadow-sm backdrop-blur")}>
      <Link href="/" className="flex items-center gap-2 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#087563]" aria-label="EstateOS home">
        <LogoMark /><span className="text-lg font-semibold tracking-[-0.04em] text-[#0b1f1c]">Estate<span className="text-[#087563]">OS</span></span>
      </Link>
      <ul className="hidden items-center gap-1 lg:flex">{LINKS.map(([label, href]) => <li key={href}>
        <a href={href} className="rounded-full px-3.5 py-2 text-[15px] font-medium text-[#0b1f1c]/75 transition-colors hover:bg-[#0b1f1c]/5 hover:text-[#0b1f1c]">{label}</a>
      </li>)}</ul>
      <div className="flex items-center gap-1.5">
        <Link href="/login" className="hidden rounded-full px-4 py-2 text-[15px] font-medium text-[#0b1f1c]/80 transition-colors hover:text-[#0b1f1c] sm:block">Sign in</Link>
        <Link href="/signup" className="group inline-flex h-10 items-center gap-1.5 rounded-full bg-[#087563] pr-3 pl-4 text-[15px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(8,117,99,0.8)] transition-[background-color,transform] hover:bg-[#06604f] active:scale-[0.97] sm:h-11 sm:pl-5">
          Get started<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
        <button type="button" onClick={() => setOpen(value => !value)} aria-expanded={open} aria-controls="landing-mobile-menu" aria-label={open ? "Close menu" : "Open menu"}
          className="flex size-10 items-center justify-center rounded-full text-[#0b1f1c] hover:bg-black/5 lg:hidden">{open ? <X className="size-5" /> : <Menu className="size-5" />}</button>
      </div>
    </nav>
    {open && <motion.div id="landing-mobile-menu" initial={{opacity: 0, y: -8, scale: 0.98}} animate={{opacity: 1, y: 0, scale: 1}} transition={{duration: 0.25, ease: EASE}}
      className="mx-auto mt-2 max-w-6xl origin-top rounded-3xl border border-black/5 bg-white/95 p-3 shadow-xl backdrop-blur-xl lg:hidden">
      {LINKS.map(([label, href]) => <a key={href} href={href} onClick={() => setOpen(false)} className="block rounded-2xl px-4 py-3 text-base font-medium text-[#0b1f1c] hover:bg-black/5">{label}</a>)}
      <Link href="/login" className="mt-1 block rounded-2xl px-4 py-3 text-base font-medium text-[#087563] hover:bg-black/5">Sign in</Link>
    </motion.div>}
  </header>;
}

const FLOATERS = [
  {icon: UsersRound, className: "left-[7%] top-[22%] size-16", depth: 26, delay: 0},
  {icon: MessageCircle, className: "left-[19%] top-[12%] size-12", depth: 14, delay: 0.6},
  {icon: Building2, className: "left-[4%] top-[48%] size-20", depth: 34, delay: 1.2},
  {icon: CalendarClock, className: "left-[17%] top-[60%] size-12", depth: 18, delay: 0.3},
  {icon: Sparkles, className: "right-[8%] top-[14%] size-20", depth: 30, delay: 0.9},
  {icon: KeyRound, className: "right-[4%] top-[40%] size-16", depth: 22, delay: 0.2},
  {icon: Workflow, className: "right-[18%] top-[56%] size-12", depth: 16, delay: 1.5},
  {icon: Bell, className: "right-[21%] top-[24%] size-11", depth: 12, delay: 0.4},
];

/** A frosted icon tile that drifts with the pointer and bobs gently. */
function Floater({item, mouseX, mouseY, index}: {item: (typeof FLOATERS)[number]; mouseX: MotionValue<number>; mouseY: MotionValue<number>; index: number}) {
  const reduce = useReducedMotion();
  const x = useTransform(mouseX, value => value * item.depth);
  const y = useTransform(mouseY, value => value * item.depth);
  const Icon = item.icon;
  return <motion.div aria-hidden="true" style={reduce ? undefined : {x, y}} className={cn("absolute hidden md:block", item.className)}
    initial={reduce ? false : {opacity: 0, scale: 0.6}} animate={{opacity: 1, scale: 1}} transition={{duration: 0.9, delay: 0.4 + index * 0.08, ease: EASE}}>
    <motion.div animate={reduce ? undefined : {y: [0, -10, 0]}} transition={{duration: 6 + (index % 3), repeat: Infinity, ease: "easeInOut", delay: item.delay}}
      className="flex size-full items-center justify-center rounded-[28%] border border-white/35 bg-white/15 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_20px_40px_-20px_rgba(0,40,30,0.5)] backdrop-blur-md">
      <Icon className="size-[42%]" strokeWidth={1.6} />
    </motion.div>
  </motion.div>;
}

/** The hero: brand gradient with light beams, floating tiles, the headline and a dashboard that flattens as you scroll. */
export function Hero() {
  const reduce = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, {stiffness: 60, damping: 20});
  const smoothY = useSpring(mouseY, {stiffness: 60, damping: 20});
  const {scrollYProgress} = useScroll({target: stage, offset: ["start end", "end start"]});
  // The dashboard starts tilted back and settles flat as it reaches the middle of the screen.
  const rotateX = useTransform(scrollYProgress, [0, 0.42], [28, 0]);
  const scale = useTransform(scrollYProgress, [0, 0.42], [0.88, 1]);
  const translateY = useTransform(scrollYProgress, [0, 0.42], [40, 0]);

  return <section className="relative isolate overflow-hidden" onPointerMove={event => {
    if (reduce || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    mouseX.set((event.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((event.clientY - rect.top) / rect.height - 0.5);
  }}>
    {/* Brand gradient, soft light beams and a fade into the page below. */}
    <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-[92%] bg-[linear-gradient(135deg,#05584b_0%,#087563_38%,#0c9a77_70%,#19b98a_100%)]">
      <div className="absolute inset-0 opacity-50 [background:repeating-linear-gradient(105deg,transparent_0_70px,rgba(255,255,255,0.09)_70px_120px,transparent_120px_220px)] [mask-image:linear-gradient(to_bottom,#000,transparent_85%)] motion-safe:animate-[landing-beams_18s_linear_infinite]" />
      <div className="absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full bg-[#9ff5d4]/20 blur-3xl" />
      <div className="absolute inset-x-0 bottom-0 h-48 bg-linear-to-b from-transparent to-[#f7f9f8]" />
    </div>

    {FLOATERS.map((item, index) => <Floater key={index} item={item} index={index} mouseX={smoothX} mouseY={smoothY} />)}

    <div className="relative mx-auto max-w-5xl px-5 pt-36 text-center sm:pt-44">
      <div className="landing-rise inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-1.5 text-[13px] font-medium text-white backdrop-blur">
        <span className="size-1.5 rounded-full bg-[#7ff2c8]" aria-hidden="true" />The real estate CRM for UAE agencies
      </div>
      <h1 className="mt-6 text-[2.9rem] leading-[0.98] font-semibold tracking-[-0.055em] text-white text-balance sm:text-7xl lg:text-[5.6rem]">
        <WordsIn text="Your agency," delay={0.1} /><br className="hidden sm:block" /> <WordsIn text="connected." delay={0.3} className="text-[#b9f7df]" />
      </h1>
      <p style={{animationDelay: "0.55s"}} className="landing-rise mx-auto mt-6 max-w-2xl text-base leading-7 text-white/85 text-pretty sm:text-xl sm:leading-8">
        Enquiries from WhatsApp, Meta and your website land in one place, reach the right agent automatically and move through a pipeline your whole team can see.
      </p>
      <div style={{animationDelay: "0.7s"}} className="landing-rise mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link href="/signup" className="group inline-flex h-12 items-center gap-2 rounded-full bg-white px-7 text-base font-semibold text-[#075f50] shadow-[0_14px_30px_-12px_rgba(0,30,25,0.6)] transition-transform hover:-translate-y-0.5 active:scale-[0.97]">
          Start with EstateOS<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
        <a href="#platform" className="inline-flex h-12 items-center rounded-full border border-white/40 px-7 text-base font-semibold text-white transition-colors hover:bg-white/10">See how it works</a>
      </div>
    </div>

    <div ref={stage} className="relative mx-auto mt-16 max-w-6xl px-4 pb-10 sm:mt-20 sm:px-8 [perspective:1600px]">
      <motion.div style={reduce ? undefined : {rotateX, scale, y: translateY, transformOrigin: "50% 100%"}}
        initial={reduce ? false : {opacity: 0}} animate={{opacity: 1}} transition={{duration: 1, delay: 0.5, ease: EASE}}>
        <AppFrame className="rounded-[22px]"><DashboardMock /></AppFrame>
      </motion.div>
    </div>
  </section>;
}
