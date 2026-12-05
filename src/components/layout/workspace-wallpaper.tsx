"use client";

import Image from "next/image";
import { WALLPAPER_IMAGES } from "@/modules/preferences/wallpaper-images";
import { findWallpaper } from "@/modules/preferences/wallpapers";

/**
 * The personal wallpaper behind the page area. It stays still while the page
 * scrolls; the sidebar and every card stay solid on top of it. Photos sit under
 * a theme-coloured shade so page titles and text keep their contrast. Purely
 * decorative: hidden from assistive technology and never interactive.
 */
export function WorkspaceWallpaper({id}: {id: string | null}) {
  const wallpaper = findWallpaper(id);
  if (!wallpaper) return null;
  if (wallpaper.kind === "colour") {
    return <div aria-hidden="true" data-testid="workspace-wallpaper" data-wallpaper-id={wallpaper.id}
      className="pointer-events-none fixed inset-0 -z-10 bg-(--wallpaper-light) transition-colors duration-500 dark:bg-(--wallpaper-dark)"
      style={{"--wallpaper-light": wallpaper.light, "--wallpaper-dark": wallpaper.dark} as React.CSSProperties} />;
  }
  return <PhotoLayer id={wallpaper.id} />;
}

function PhotoLayer({id}: {id: string}) {
  const image = WALLPAPER_IMAGES[id as keyof typeof WALLPAPER_IMAGES];
  if (!image) return null;
  return <div aria-hidden="true" data-testid="workspace-wallpaper" data-wallpaper-id={id} className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background">
    {/* The blurred placeholder shows at once and sharpens when the photo arrives. */}
    <Image src={image} alt="" fill sizes="100vw" placeholder="blur" className="object-cover" />
    {/* The shade: lighter page colour in light mode, darker in dark mode, a little stronger on phones. */}
    <div className="absolute inset-0 bg-background/[0.84] sm:bg-background/[0.76] dark:bg-background/[0.76] sm:dark:bg-background/[0.64]" />
  </div>;
}
