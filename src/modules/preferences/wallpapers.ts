import { z } from "zod";

/*
 * Personal workspace wallpapers: a fixed catalogue. The database stores only
 * the id; the server accepts only ids listed here, so a profile can never point
 * the page at an arbitrary URL. Photos are bundled (wallpaper-images.ts) and
 * credited in assets/wallpapers/README.md. An id that is no longer listed is
 * treated as "none".
 */

export interface PhotoWallpaper { id: string; kind: "photo"; label: string; alt: string; photographer: string }
export interface ColourWallpaper { id: string; kind: "colour"; label: string; light: string; dark: string }
export type Wallpaper = PhotoWallpaper | ColourWallpaper;

const photo = (id: string, label: string, alt: string, photographer: string): PhotoWallpaper => ({id, kind: "photo", label, alt, photographer});
const colour = (id: string, label: string, light: string, dark: string): ColourWallpaper => ({id, kind: "colour", label, light, dark});

export const WALLPAPERS = [
  photo("downtown-burj", "Downtown skyline", "Burj Khalifa and the Downtown Dubai skyline at sunrise", "David Rodrigo"),
  photo("skyline-sunset", "Burj at dusk", "Burj Khalifa against a soft sunset sky", "August Togbor"),
  photo("marina-towers", "Marina towers", "Dubai Marina towers seen from the sea", "Emma Harrisova"),
  photo("marina-reflections", "Waterfront", "Towers reflected in a waterfront lake", "Dawid Tkocz"),
  photo("burj-al-arab-beach", "Burj Al Arab", "Aerial view of Burj Al Arab and the beach", "Christoph Schulz"),
  photo("abu-dhabi-palms", "Abu Dhabi skyline", "Abu Dhabi skyline behind palm trees and water", "Jean Carlo Emer"),
  photo("glass-towers-evening", "Glass towers", "Glass towers in a warm evening sky", "Saeed Alsoomehi"),
  photo("abu-dhabi-coast", "Abu Dhabi coast", "Aerial view of the Abu Dhabi coastline and the sea", "Po-Hsuan Huang"),
  colour("sand", "Sand", "#efe7da", "#29241d"),
  colour("sea-mist", "Sea mist", "#dfedee", "#132a2d"),
  colour("sage", "Sage", "#e3ebe1", "#1a2620"),
  colour("slate", "Slate", "#e1e6ed", "#19202a"),
] as const satisfies readonly Wallpaper[];

export type WallpaperId = (typeof WALLPAPERS)[number]["id"];
const IDS = WALLPAPERS.map(item => item.id) as [WallpaperId, ...WallpaperId[]];

/** A catalogue id, or null for no wallpaper. Nothing else is accepted. */
export const wallpaperSchema = z.object({wallpaper: z.enum(IDS).nullable()}).strict();

/** The catalogue entry for a stored id; unknown or empty ids mean no wallpaper. */
export function findWallpaper(id: string | null | undefined): Wallpaper | null {
  return WALLPAPERS.find(item => item.id === id) ?? null;
}
