import type { ReactNode } from "react";

/** The page title block: compact, so the page's own content starts high on the screen. */
export function PageHeader({ title, description, eyebrow, children }: { title: string; description: string; eyebrow?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
      <div className="min-w-0 max-w-2xl">
        {eyebrow && <p className="mb-0.5 truncate text-[11px] font-semibold tracking-[0.12em] text-primary uppercase">{eyebrow}</p>}
        <h1 className="text-xl leading-7 font-semibold tracking-tight sm:text-2xl sm:leading-8">{title}</h1>
        <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{description}</p>
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
