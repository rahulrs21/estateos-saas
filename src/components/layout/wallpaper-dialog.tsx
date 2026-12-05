"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Ban, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { saveWallpaper } from "@/modules/preferences/client";
import { WALLPAPER_IMAGES } from "@/modules/preferences/wallpaper-images";
import { WALLPAPERS, findWallpaper } from "@/modules/preferences/wallpapers";
import { useWallpaper } from "./wallpaper-context";

/**
 * Pick a personal wallpaper. A choice applies at once and is saved to the
 * account; if saving fails the previous wallpaper comes back.
 */
export function WallpaperDialog({open, onOpenChange}: {open: boolean; onOpenChange: (open: boolean) => void}) {
  const router = useRouter();
  const {wallpaper, setWallpaper} = useWallpaper();
  const [saving, setSaving] = useState<string | null>(null);
  const current = findWallpaper(wallpaper)?.id ?? null;

  async function choose(id: string | null) {
    if (saving !== null || id === current) return;
    const previous = current;
    setWallpaper(id); setSaving(id ?? "none");
    try {
      await saveWallpaper(id);
      toast.success(id ? `Wallpaper set: ${findWallpaper(id)?.label}.` : "Wallpaper removed.");
      router.refresh();
    } catch (error) {
      setWallpaper(previous);
      toast.error(error instanceof Error ? error.message : "Your wallpaper could not be saved.");
    } finally {
      setSaving(null);
    }
  }

  const photos = WALLPAPERS.filter(item => item.kind === "photo");
  const colours = WALLPAPERS.filter(item => item.kind === "colour");
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Wallpaper</DialogTitle>
        <DialogDescription>Shown behind your workspace pages, only for you. Cards and tables stay solid so everything remains easy to read.</DialogDescription>
      </DialogHeader>
      <div className="space-y-5" data-testid="wallpaper-picker">
        <Section title="None">
          <Tile label="No wallpaper" selected={current === null} saving={saving === "none"} onClick={() => void choose(null)}>
            <span className="flex size-full items-center justify-center bg-background text-muted-foreground"><Ban className="size-5" aria-hidden="true" /></span>
          </Tile>
        </Section>
        <Section title="Photos">
          {photos.map(item => {
            const image = WALLPAPER_IMAGES[item.id];
            return <Tile key={item.id} label={item.label} selected={current === item.id} saving={saving === item.id} onClick={() => void choose(item.id)}>
              {image && <Image src={image} alt="" fill sizes="(min-width: 640px) 160px, 45vw" placeholder="blur" className="object-cover" />}
            </Tile>;
          })}
        </Section>
        <Section title="Colours">
          {colours.map(item => <Tile key={item.id} label={item.label} selected={current === item.id} saving={saving === item.id} onClick={() => void choose(item.id)}>
            <span className="flex size-full">
              <span className="flex-1" style={{background: item.light}} />
              <span className="flex-1" style={{background: item.dark}} />
            </span>
          </Tile>)}
        </Section>
        <p className="text-[11px] text-muted-foreground">Photos from Unsplash: {photos.map(item => item.photographer).join(", ")}.</p>
      </div>
    </DialogContent>
  </Dialog>;
}

function Section({title, children}: {title: string; children: ReactNode}) {
  return <section aria-label={title}>
    <h3 className="mb-2 text-xs font-medium text-muted-foreground">{title}</h3>
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">{children}</div>
  </section>;
}

function Tile({label, selected, saving, onClick, children}: {label: string; selected: boolean; saving: boolean; onClick: () => void; children: ReactNode}) {
  return <button type="button" onClick={onClick} aria-pressed={selected} aria-label={label}
    className={cn("group text-left outline-none", "focus-visible:[&>span:first-child]:ring-2 focus-visible:[&>span:first-child]:ring-ring")}>
    <span className={cn("relative block aspect-[16/10] overflow-hidden rounded-lg border transition-[box-shadow,border-color]",
      selected ? "border-primary ring-2 ring-primary" : "group-hover:border-foreground/30")}>
      {children}
      {(selected || saving) && <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
        {saving ? <Loader2 className="size-3 animate-spin" aria-hidden="true" /> : <Check className="size-3" strokeWidth={3} aria-hidden="true" />}
      </span>}
    </span>
    <span className={cn("mt-1.5 block truncate text-xs", selected ? "font-medium text-foreground" : "text-muted-foreground")}>{label}</span>
  </button>;
}
