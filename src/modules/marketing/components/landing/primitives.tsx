"use client";

import { useRef, type ReactNode } from "react";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { cn } from "@/lib/utils";

/*
 * Motion building blocks for the landing page. Springs are critically damped
 * (no bounce) unless something is thrown; entrances fade and lift once; scroll
 * effects are tied to scroll position, never to a timer. With "reduce motion"
 * set, everything renders in its final state.
 */

export const EASE = [0.16, 1, 0.3, 1] as const;

/** Fades and lifts its children once, when they first scroll into view. */
export function Reveal({children, delay = 0, y = 24, className, as = "div"}: {children: ReactNode; delay?: number; y?: number; className?: string; as?: "div" | "li" | "section"}) {
  const reduce = useReducedMotion();
  const Component = as === "li" ? motion.li : as === "section" ? motion.section : motion.div;
  return <Component className={className} initial={reduce ? false : {opacity: 0, y}} whileInView={{opacity: 1, y: 0}}
    viewport={{once: true, margin: "0px 0px -12% 0px"}} transition={{duration: 0.8, delay, ease: EASE}}>
    {children}
  </Component>;
}

/**
 * A headline whose words rise out of a blur one after another, on load. Plain
 * CSS animation, so it starts at first paint, before the page has hydrated.
 */
export function WordsIn({text, className, delay = 0, stagger = 0.06}: {text: string; className?: string; delay?: number; stagger?: number}) {
  return <span className={className}>
    {text.split(" ").map((word, index) => <span key={`${word}-${index}`} className="inline-block whitespace-pre">
      <span className="landing-rise inline-block" style={{animationDelay: `${delay + index * stagger}s`}}>{word}</span>{" "}
    </span>)}
  </span>;
}

function ScrollWord({word, range, progress}: {word: string; range: [number, number]; progress: MotionValue<number>}) {
  const opacity = useTransform(progress, range, [0.16, 1]);
  return <motion.span style={{opacity}} className="inline-block">{word}&nbsp;</motion.span>;
}

/** Large text that fills in, word by word, as the reader scrolls through it. */
export function ScrollWords({text, className}: {text: string; className?: string}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduce = useReducedMotion();
  const {scrollYProgress} = useScroll({target: ref, offset: ["start 0.85", "end 0.45"]});
  const words = text.split(" ");
  if (reduce) return <p ref={ref} className={className}>{text}</p>;
  return <p ref={ref} className={className} aria-label={text}>
    <span aria-hidden="true">{words.map((word, index) => <ScrollWord key={`${word}-${index}`} word={word} progress={scrollYProgress} range={[index / words.length, (index + 1) / words.length]} />)}</span>
  </p>;
}

/** The small rounded label above a section heading. */
export function Eyebrow({children, tone = "light"}: {children: ReactNode; tone?: "light" | "dark"}) {
  return <span className={cn("inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-medium",
    tone === "light" ? "border-[#0b1f1c]/10 bg-white text-[#0b1f1c]/80" : "border-white/25 bg-white/10 text-white backdrop-blur")}>
    <span className={cn("size-1.5 rounded-full", tone === "light" ? "bg-[#10b981]" : "bg-[#7ff2c8]")} aria-hidden="true" />{children}
  </span>;
}

/** Eyebrow, heading and one line of context, centred. */
export function SectionHeading({eyebrow, title, children, tone = "light", className}: {eyebrow: string; title: ReactNode; children?: ReactNode; tone?: "light" | "dark"; className?: string}) {
  return <div className={cn("mx-auto max-w-3xl px-5 text-center sm:px-8", className)}>
    <Reveal><Eyebrow tone={tone}>{eyebrow}</Eyebrow></Reveal>
    <Reveal delay={0.05}><h2 className={cn("mt-5 text-[2.35rem] leading-[1.04] font-semibold tracking-[-0.045em] text-balance sm:text-5xl lg:text-[3.6rem]", tone === "light" ? "text-[#0b1f1c]" : "text-white")}>{title}</h2></Reveal>
    {children && <Reveal delay={0.1}><p className={cn("mx-auto mt-5 max-w-xl text-base leading-7 text-pretty sm:text-lg", tone === "light" ? "text-[#4a5b58]" : "text-white/80")}>{children}</p></Reveal>}
  </div>;
}

/** An endless, slow row of items; pauses on hover. Decorative copies are hidden from assistive tech. */
export function Marquee({children, className, duration = 40}: {children: ReactNode; className?: string; duration?: number}) {
  return <div className={cn("group relative flex overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_8%,#000_92%,transparent)]", className)}>
    {[0, 1].map(copy => <div key={copy} aria-hidden={copy === 1 ? true : undefined}
      className="flex shrink-0 animate-[landing-marquee_var(--marquee-duration)_linear_infinite] items-center gap-3 pr-3 group-hover:[animation-play-state:paused] motion-reduce:animate-none"
      style={{"--marquee-duration": `${duration}s`} as React.CSSProperties}>{children}</div>)}
  </div>;
}
