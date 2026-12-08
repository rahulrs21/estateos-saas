"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { ArrowRight, Menu, X } from "lucide-react";
import { Aurora } from "@/components/ui/aurora";
import { Fog } from "@/components/ui/fog";
import { ShootingStars } from "@/components/ui/shooting-stars";
import { cn } from "@/lib/utils";
import dashboardPreview from "../../assets/dashboard-preview.jpg";
import skylineDay from "@/modules/preferences/assets/wallpapers/downtown-burj.jpg";
import skylineNight from "@/modules/preferences/assets/wallpapers/skyline-sunset.jpg";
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

/**
 * The hero: a real Dubai skyline under the sky of the moment (drifting fog by
 * day, aurora and shooting stars by night), the headline, and a real
 * screenshot of the EstateOS dashboard that settles flat as you scroll.
 */
export function Hero() {
  const reduce = useReducedMotion();
  const daypart = useDaypart();
  const stage = useRef<HTMLDivElement>(null);
  const {scrollYProgress} = useScroll({target: stage, offset: ["start end", "end start"]});
  const rotateX = useTransform(scrollYProgress, [0, 0.42], [24, 0]);
  const scale = useTransform(scrollYProgress, [0, 0.42], [0.9, 1]);
  const translateY = useTransform(scrollYProgress, [0, 0.42], [30, 0]);
  const photoY = useTransform(scrollYProgress, [0, 1], [0, 90]);

  return <section className="relative isolate overflow-hidden">
    {/* The sky, the skyline and the weather, back to front. Purely decorative. */}
    <div aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-[min(1180px,100%)] overflow-hidden">
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#cfe3ec_0%,#e6f0f1_42%,#f3f7f6_74%,#f7f9f8_100%)] night:bg-[linear-gradient(180deg,#01070c_0%,#041820_38%,#08302f_72%,#0d3d39_100%)]" />
      {daypart === "night" && <>
        <Aurora className="absolute inset-0 bg-transparent" colors={["#19b98a", "#19d3c5", "#3d7fd9", "#7b6cff"]} height={0.5} intensity={0.75} layers={2} reach={0.45} fade="bottom" interactive={false} />
        <ShootingStars className="absolute inset-0 bg-transparent" haze={0.25} hazeColor="#0f8a74" starDensity={1.1} frequency={1.2} trailColor="#7ff2c8" interactive={false} />
      </>}
      <motion.div style={reduce ? undefined : {y: photoY}} className="absolute inset-x-0 top-[44%] h-[60%] sm:top-[47%]">
        <Image src={skylineDay} alt="" fill priority sizes="100vw" placeholder="blur"
          className="object-cover object-[50%_70%] [mask-image:linear-gradient(to_bottom,transparent,#000_28%,#000_62%,transparent)] night:hidden" />
        <Image src={skylineNight} alt="" fill sizes="100vw" placeholder="blur"
          className="hidden object-cover object-bottom opacity-80 brightness-[0.28] saturate-[0.6] [mask-image:linear-gradient(to_bottom,transparent,#000_35%,#000_70%,transparent)] night:block" />
      </motion.div>
      {daypart === "day" && <Fog className="absolute inset-0 bg-transparent" colors={["#ffffff", "#f1f6f7", "#dce8ec"]} height={0.5} density={0.95} layers={4} holes={0.55} light={0.75} lightColor="#ffd7b5" drift={0.8} interactive={false} />}
      <div className="absolute inset-x-0 bottom-0 h-56 bg-linear-to-b from-transparent to-[#f7f9f8]" />
    </div>

    <div className="relative mx-auto max-w-5xl px-5 pt-32 text-center sm:pt-44">
      <div className="landing-rise inline-flex items-center gap-2 rounded-full border border-[#0b1f1c]/10 bg-white/70 px-4 py-1.5 text-[13px] font-medium text-[#0b1f1c]/80 backdrop-blur night:border-white/20 night:bg-white/10 night:text-white">
        <span className="size-1.5 rounded-full bg-[#10b981] night:bg-[#7ff2c8]" aria-hidden="true" />The real estate CRM for UAE agencies
      </div>
      <h1 className="mt-6 text-[2.75rem] leading-[0.98] font-semibold tracking-[-0.055em] text-balance text-[#0b1f1c] sm:text-7xl lg:text-[5.4rem] night:text-white">
        <WordsIn text="Your agency," delay={0.1} /><br className="hidden sm:block" /> <WordsIn text="connected." delay={0.3} className="text-[#087563] night:text-[#7ff2c8]" />
      </h1>
      <p style={{animationDelay: "0.55s"}} className="landing-rise mx-auto mt-6 max-w-2xl text-base leading-7 text-pretty text-[#33463f] sm:text-xl sm:leading-8 night:text-white/80">
        Enquiries from WhatsApp, Meta and your website land in one place, reach the right agent automatically and move through a pipeline your whole team can see.
      </p>
      <div style={{animationDelay: "0.7s"}} className="landing-rise mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link href="/signup" className="group inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#087563] px-7 text-base font-semibold text-white shadow-[0_14px_30px_-12px_rgba(8,117,99,0.7)] transition-transform hover:-translate-y-0.5 active:scale-[0.97] sm:w-auto night:bg-white night:text-[#075f50]">
          Start with EstateOS<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
        <a href="#platform" className="inline-flex h-12 w-full items-center justify-center rounded-full border border-[#0b1f1c]/15 bg-white/60 px-7 text-base font-semibold text-[#0b1f1c] backdrop-blur transition-colors hover:bg-white sm:w-auto night:border-white/30 night:bg-white/5 night:text-white night:hover:bg-white/10">See how it works</a>
      </div>
    </div>

    <div ref={stage} className="relative mx-auto mt-14 max-w-6xl px-3 pb-10 sm:mt-24 sm:px-8 lg:mt-56 [perspective:1600px]">
      <motion.div style={reduce ? undefined : {rotateX, scale, y: translateY, transformOrigin: "50% 100%"}}>
        <AppFrame className="rounded-[14px] sm:rounded-[22px]" label="EstateOS · Dashboard">
          <Image src={dashboardPreview} alt="The EstateOS dashboard for a sample agency: new leads, deals won, tasks due, lead performance over 30 days and lead sources by channel"
            priority placeholder="blur" sizes="(min-width: 1200px) 1100px, 100vw" className="h-auto w-full" />
        </AppFrame>
      </motion.div>
    </div>
  </section>;
}
