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
    return <div aria-hidden="true" data-testid="workspace-wallpaper" data-wallpaper-id={wallpaper.id} data-wallpaper-kind="colour"
      className="pointer-events-none fixed inset-0 -z-10 bg-(--wallpaper-light) transition-colors duration-500 dark:bg-(--wallpaper-dark)"
      style={{"--wallpaper-light": wallpaper.light, "--wallpaper-dark": wallpaper.dark} as React.CSSProperties} />;
  }
  return <PhotoLayer id={wallpaper.id} />;
}

function PhotoLayer({id}: {id: string}) {
  const image = WALLPAPER_IMAGES[id as keyof typeof WALLPAPER_IMAGES];
  if (!image) return null;
  return <div aria-hidden="true" data-testid="workspace-wallpaper" data-wallpaper-id={id} data-wallpaper-kind="photo" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background">
    {/* The blurred placeholder shows at once and sharpens when the photo arrives. */}
    <Image src={image} alt="" fill sizes="100vw" placeholder="blur" className="object-cover" />
    {/* The shade: page colour over the photo, a little stronger on phones. With a photo the
        surfaces turn to frosted glass (globals.css), so the shade is lighter and the photo shows through;
        it is strongest at the top, where page titles sit directly on the photo. */}
    <div className="absolute inset-0 bg-linear-to-b from-background/[0.86] to-background/[0.68] sm:from-background/[0.8] sm:to-background/[0.56] dark:from-background/[0.8] dark:to-background/[0.6] sm:dark:from-background/[0.74] sm:dark:to-background/[0.5]" />
  </div>;
}
