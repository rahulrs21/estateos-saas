"use client";

import Image from "next/image";
import { Ban, Check, Droplets, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { BACKGROUNDS, type BackgroundId } from "./background";

export function BackgroundPicker({value, busy = false, onChange}: {value: BackgroundId; busy?: boolean; onChange: (id: BackgroundId) => void}) {
  return <div className="space-y-2">
    <p className="text-xs font-medium" id="video-background-label">Background</p>
    <div role="group" aria-labelledby="video-background-label" className="grid grid-cols-3 gap-2">
      {BACKGROUNDS.map(item => {
        const chosen = value === item.id;
        return <button key={item.id} type="button" aria-pressed={chosen} disabled={busy} onClick={() => onChange(item.id)} className="group min-w-0 text-left text-xs outline-none disabled:cursor-wait">
          <span className={cn("relative grid aspect-video place-items-center overflow-hidden rounded-lg border bg-muted text-muted-foreground ring-offset-2 ring-offset-card group-focus-visible:ring-2 group-focus-visible:ring-ring", chosen && "border-primary ring-2 ring-primary")}>
            {"image" in item ? <Image src={item.image} alt="" fill sizes="120px" className="object-cover" /> : item.id === "blur" ? <Droplets className="size-5" aria-hidden="true" /> : <Ban className="size-5" aria-hidden="true" />}
            {chosen && <span className="absolute top-1 right-1 grid size-4 place-items-center rounded-full bg-primary text-primary-foreground">{busy ? <Loader2 className="size-3 animate-spin" aria-hidden="true" /> : <Check className="size-3" aria-hidden="true" />}</span>}
          </span>
          <span className="mt-1 block truncate">{item.label}</span>
        </button>;
      })}
    </div>
  </div>;
}
