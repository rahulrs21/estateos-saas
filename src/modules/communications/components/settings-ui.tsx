"use client";

import type { ComponentProps, ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/*
 * Building blocks for the calling settings pages: a card per topic, rows with
 * the label and explanation on the left and the fields on the right (stacked
 * on phones), and an on/off switch that is a real checkbox so forms read it
 * with FormData.
 */

export function SettingsCard({title, description, action, children, className, footer}: {
  title: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; footer?: ReactNode;
}) {
  return <Card className={cn("gap-0 py-0 shadow-xs ring-border", className)}>
    <CardHeader className="border-b px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72 space-y-1"><CardTitle role="heading" aria-level={2} className="flex flex-wrap items-center gap-2 text-base">{title}</CardTitle>
          {description && <CardDescription className="max-w-3xl leading-6">{description}</CardDescription>}</div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </CardHeader>
    <CardContent className="px-5 py-0">{children}</CardContent>
    {footer && <div className="flex flex-wrap items-center justify-end gap-3 border-t bg-muted/30 px-5 py-3">{footer}</div>}
  </Card>;
}

/** One setting group: title and help on the left, its fields on the right. */
export function SettingsRow({title, description, children, className}: {title: string; description?: ReactNode; children: ReactNode; className?: string}) {
  return <div className={cn("grid gap-4 border-b py-5 last:border-b-0 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:gap-8", className)}>
    <div className="space-y-1"><h3 className="text-sm font-medium">{title}</h3>{description && <p className="text-xs leading-5 text-muted-foreground">{description}</p>}</div>
    <div className="min-w-0 space-y-4">{children}</div>
  </div>;
}

/** A native checkbox drawn as a switch: keeps form submission, keyboard and screen reader behaviour. */
export function SwitchInput({className, ...props}: Omit<ComponentProps<"input">, "type">) {
  return <input type="checkbox" role="switch" {...props} className={cn(
    "relative h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-input transition-colors outline-none checked:bg-primary",
    "before:absolute before:top-0.5 before:left-0.5 before:size-4 before:rounded-full before:bg-background before:shadow-sm before:transition-transform checked:before:translate-x-4",
    "focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/80", className)} />;
}

/** A switch with its label and an optional explanation underneath. */
export function SwitchField({id, label, description, ...props}: Omit<ComponentProps<"input">, "type" | "id"> & {id: string; label: ReactNode; description?: ReactNode}) {
  return <div className="flex items-start gap-3">
    <SwitchInput id={id} aria-describedby={description ? `${id}-help` : undefined} className="mt-0.5" {...props} />
    <div className="min-w-0 space-y-0.5"><label htmlFor={id} className="text-sm font-medium">{label}</label>
      {description && <p id={`${id}-help`} className="text-xs leading-5 text-muted-foreground">{description}</p>}</div>
  </div>;
}

/** Empty state inside a card. */
export function SettingsEmpty({children}: {children: ReactNode}) {
  return <p className="my-5 rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export interface SettingsNavItem<K extends string> { key: K; label: string; description: string; icon: React.ComponentType<{className?: string}>; meta?: ReactNode }

/** Section menu: a list on the left on wide screens, one scrolling row on phones. */
export function SettingsNav<K extends string>({items, current, onSelect}: {items: SettingsNavItem<K>[]; current: K; onSelect: (key: K) => void}) {
  return <nav aria-label="Calling settings sections" className="-mx-3 overflow-x-auto px-3 no-scrollbar lg:sticky lg:top-4 lg:mx-0 lg:self-start lg:overflow-visible lg:px-0">
    <ul className="flex min-w-max gap-1.5 lg:min-w-0 lg:flex-col lg:gap-0.5">
      {items.map(item => {
        const active = item.key === current;
        return <li key={item.key}>
          <a href={`?section=${item.key}`} aria-current={active ? "page" : undefined}
            onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return; event.preventDefault(); onSelect(item.key); }}
            className={cn("flex items-start gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring lg:border-transparent lg:py-2.5",
              active ? "border-primary/30 bg-primary/5 text-foreground lg:border-transparent lg:bg-muted" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground")}>
            <item.icon className={cn("mt-0.5 size-4 shrink-0", active ? "text-primary" : "text-muted-foreground/80")} />
            <span className="min-w-0">
              <span className="flex items-center gap-2 font-medium whitespace-nowrap">{item.label}{item.meta}</span>
              <span className="hidden text-xs leading-5 font-normal text-muted-foreground lg:block">{item.description}</span>
            </span>
          </a>
        </li>;
      })}
    </ul>
  </nav>;
}
