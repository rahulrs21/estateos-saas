import type { StaticImageData } from "next/image";
import abuDhabiCoast from "./assets/wallpapers/abu-dhabi-coast.jpg";
import abuDhabiPalms from "./assets/wallpapers/abu-dhabi-palms.jpg";
import burjAlArabBeach from "./assets/wallpapers/burj-al-arab-beach.jpg";
import downtownBurj from "./assets/wallpapers/downtown-burj.jpg";
import glassTowersEvening from "./assets/wallpapers/glass-towers-evening.jpg";
import marinaReflections from "./assets/wallpapers/marina-reflections.jpg";
import marinaTowers from "./assets/wallpapers/marina-towers.jpg";
import skylineSunset from "./assets/wallpapers/skyline-sunset.jpg";
import type { WallpaperId } from "./wallpapers";

/** Bundled photo files by catalogue id (served optimised by next/image; no third-party requests). */
export const WALLPAPER_IMAGES: Partial<Record<WallpaperId, StaticImageData>> = {
  "downtown-burj": downtownBurj,
  "skyline-sunset": skylineSunset,
  "marina-towers": marinaTowers,
  "marina-reflections": marinaReflections,
  "burj-al-arab-beach": burjAlArabBeach,
  "abu-dhabi-palms": abuDhabiPalms,
  "glass-towers-evening": glassTowersEvening,
  "abu-dhabi-coast": abuDhabiCoast,
};
