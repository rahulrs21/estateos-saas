"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import { ArrowRight, Bell, Building2, CalendarClock, KeyRound, Menu, MessageCircle, Sparkles, UsersRound, Workflow, X } from "lucide-react";
import { Aurora } from "@/components/ui/aurora";
import { Circles } from "@/components/ui/circles";
import { Fog } from "@/components/ui/fog";
import { ShootingStars } from "@/components/ui/shooting-stars";
import { cn } from "@/lib/utils";
import dashboardPreview from "../../assets/dashboard-preview.jpg";
import { AppFrame, LogoMark } from "./mockups";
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

/**
 * "day" or "night" on the visitor's own clock. An inline script in the page
 * (src/app/(public)/page.tsx) sets it on <html> before the first paint, so the
 * colours never flash; this hook reads it after hydration to start the right
 * animated sky.
 */
function useDaypart() {
  return useSyncExternalStore(() => () => undefined, () => document.documentElement.dataset.daypart === "night" ? "night" : "day", () => null);
}

const TILES = [
  {icon: UsersRound, className: "left-[9%] top-[26%]", depth: 18, delay: 0},
  {icon: MessageCircle, className: "left-[19%] top-[13%]", depth: 10, delay: 0.8},
  {icon: Building2, className: "left-[6%] top-[52%]", depth: 24, delay: 1.6},
  {icon: CalendarClock, className: "left-[17%] top-[66%]", depth: 14, delay: 0.4},
  {icon: Sparkles, className: "right-[9%] top-[22%]", depth: 22, delay: 1.2},
  {icon: Bell, className: "right-[19%] top-[12%]", depth: 10, delay: 0.2},
  {icon: KeyRound, className: "right-[6%] top-[50%]", depth: 18, delay: 2},
  {icon: Workflow, className: "right-[17%] top-[65%]", depth: 12, delay: 1},
];

/** A frosted tile with a product icon: drifts a little with the pointer and floats slowly. Large screens only. */
function Tile({tile, index, mouseX, mouseY}: {tile: (typeof TILES)[number]; index: number; mouseX: MotionValue<number>; mouseY: MotionValue<number>}) {
  const reduce = useReducedMotion();
  const x = useTransform(mouseX, value => value * tile.depth);
  const y = useTransform(mouseY, value => value * tile.depth);
  const Icon = tile.icon;
  return <motion.div aria-hidden="true" style={reduce ? undefined : {x, y}} className={cn("absolute hidden size-14 lg:block xl:size-16", tile.className)}
    initial={reduce ? false : {opacity: 0, scale: 0.85}} animate={{opacity: 1, scale: 1}} transition={{duration: 1, delay: 0.5 + index * 0.07, ease: EASE}}>
    <motion.div animate={reduce ? undefined : {y: [0, -8, 0]}} transition={{duration: 7 + (index % 3), repeat: Infinity, ease: "easeInOut", delay: tile.delay}}
      className="flex size-full items-center justify-center rounded-2xl border border-white/20 bg-white/[0.08] text-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_18px_40px_-22px_rgba(0,25,20,0.7)]">
      <Icon className="size-[38%]" strokeWidth={1.6} />
    </motion.div>
  </motion.div>;
}

/**
 * The hero: the EstateOS teal sky with soft light beams and frosted product
 * tiles. By day a light mist rises from the bottom; by night the sky deepens
 * and an aurora and shooting stars appear. Below sits a real screenshot of
 * the EstateOS dashboard that settles flat as you scroll.
 */
export function Hero() {
  const reduce = useReducedMotion();
  const daypart = useDaypart();
  const stage = useRef<HTMLDivElement>(null);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, {stiffness: 50, damping: 20});
  const smoothY = useSpring(mouseY, {stiffness: 50, damping: 20});
  const {scrollYProgress} = useScroll({target: stage, offset: ["start end", "end start"]});
  const rotateX = useTransform(scrollYProgress, [0, 0.42], [24, 0]);
  const scale = useTransform(scrollYProgress, [0, 0.42], [0.9, 1]);
  const translateY = useTransform(scrollYProgress, [0, 0.42], [30, 0]);
  // The mist rises gently while the hero scrolls away.
  const fogY = useTransform(scrollYProgress, [0, 1], [0, -120]);

  return <section className="relative isolate overflow-hidden" onPointerMove={event => {
    if (reduce || event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    mouseX.set((event.clientX - rect.left) / rect.width - 0.5);
    mouseY.set((event.clientY - rect.top) / rect.height - 0.5);
  }}>
    {/* The sky: brand gradient, slow light beams, then mist by day or aurora and stars by night. Purely decorative. */}
    <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-[92%] overflow-hidden">
      <div className="absolute inset-0 bg-[linear-gradient(135deg,#05584b_0%,#087563_38%,#0c9a77_70%,#19b98a_100%)] night:bg-[linear-gradient(160deg,#01110e_0%,#03271f_40%,#064a3e_75%,#087563_100%)]" />
      <div className="absolute -top-48 left-1/2 h-[560px] w-[min(1000px,120vw)] -translate-x-1/2 rounded-full bg-[#9ff5d4]/20 blur-3xl night:bg-[#19b98a]/10" />
      {/* Slow concentric rings centred behind the headline, faint so the text stays clear. Day and night. */}
      {daypart && <Circles className="absolute inset-x-0 top-0 h-[min(980px,100%)] bg-transparent" rings={9} size={110} spacing={64} count={2} arc={0.35} lineWidth={1.6} glow={0.8} track={0.5}
        color="#d9fff0" accentColor="#7ff2c8" opacity={daypart === "night" ? 0.42 : 0.34} fade="radial" interactive={false} />}
      {/* By night only: a faint aurora hanging from the top of the sky. */}
      {daypart === "night" && <Aurora className="absolute inset-x-0 top-0 h-[62%] bg-transparent" colors={["#7ff2c8", "#19d3c5", "#3d7fd9", "#8b7cff"]} height={0.5} reach={0.4} amplitude={0.7}
        intensity={0.6} opacity={0.5} layers={2} fade="bottom" quality={0.5} interactive={false} />}
      {daypart === "night" && <>
        <ShootingStars className="absolute inset-0 bg-transparent" haze={0.2} hazeColor="#0f8a74" starDensity={1} frequency={1.1} trailColor="#7ff2c8" interactive={false} />
      </>}
      {/* By day: a soft mist that rises a little as the page scrolls (a GPU-only transform, so scrolling stays smooth).
          The layer reaches 160px below the sky, more than it rises, so its bottom edge never shows as a line. */}
      {daypart === "day" && <motion.div className="absolute inset-x-0 top-0 -bottom-40 will-change-transform" style={reduce ? undefined : {y: fogY}}>
        <Fog className="absolute inset-0 bg-transparent" colors={["#ffffff", "#e9f8f2", "#cdeee3"]} height={0.5} density={0.9} layers={3} holes={0.55} light={0.35} lightColor="#e3fff4" drift={0.6} opacity={0.6} quality={0.5} interactive={false} />
      </motion.div>}
      {/* A long, eased blend from the sky into the page colour, so there is no visible edge. */}
      <div className="absolute inset-x-0 bottom-0 h-80 bg-[linear-gradient(to_bottom,rgb(247_249_248/0)_0%,rgb(247_249_248/0.12)_22%,rgb(247_249_248/0.38)_45%,rgb(247_249_248/0.7)_68%,rgb(247_249_248/0.92)_86%,#f7f9f8_100%)]" />
    </div>

    {TILES.map((tile, index) => <Tile key={index} tile={tile} index={index} mouseX={smoothX} mouseY={smoothY} />)}

    <div className="relative mx-auto max-w-5xl px-5 pt-32 text-center sm:pt-44">
      <div className="landing-rise inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-[13px] font-medium text-white">
        <span className="size-1.5 rounded-full bg-[#7ff2c8]" aria-hidden="true" />The real estate CRM for UAE agencies
      </div>
      <h1 className="mt-6 text-[2.75rem] leading-[0.98] font-semibold tracking-[-0.055em] text-balance text-white sm:text-7xl lg:text-[5.4rem]">
        <WordsIn text="Your agency," delay={0.1} /><br className="hidden sm:block" /> <WordsIn text="connected." delay={0.3} className="text-[#b9f7df]" />
      </h1>
      <p style={{animationDelay: "0.55s"}} className="landing-rise mx-auto mt-6 max-w-2xl text-base leading-7 text-pretty text-white/85 sm:text-xl sm:leading-8">
        Enquiries from WhatsApp, Meta and your website land in one place, reach the right agent automatically and move through a pipeline your whole team can see.
      </p>
      <div style={{animationDelay: "0.7s"}} className="landing-rise mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link href="/signup" className="group inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white px-7 text-base font-semibold text-[#075f50] shadow-[0_14px_30px_-12px_rgba(0,30,25,0.6)] transition-transform hover:-translate-y-0.5 active:scale-[0.97] sm:w-auto">
          Start with EstateOS<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
        <a href="#platform" className="inline-flex h-12 w-full items-center justify-center rounded-full border border-white/35 px-7 text-base font-semibold text-white transition-colors hover:bg-white/10 sm:w-auto">See how it works</a>
      </div>
    </div>

    {/* Bottom padding leaves room for the frame's shadow, which the section would otherwise clip. */}
    <div ref={stage} className="relative mx-auto mt-16 max-w-6xl px-3 pb-28 sm:mt-20 sm:px-8 sm:pb-36 [perspective:1600px]">
      <motion.div className="will-change-transform" style={reduce ? undefined : {rotateX, scale, y: translateY, transformOrigin: "50% 100%"}}>
        <AppFrame className="rounded-[14px] sm:rounded-[22px]" label="EstateOS · Dashboard">
          <Image src={dashboardPreview} alt="The EstateOS dashboard for a sample agency: new leads, deals won, tasks due, lead performance over 30 days and lead sources by channel"
            priority placeholder="blur" sizes="(min-width: 1200px) 1100px, 100vw" className="h-auto w-full" />
        </AppFrame>
      </motion.div>
    </div>
  </section>;
}
