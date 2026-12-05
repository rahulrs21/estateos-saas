"use client";

import { createContext, useContext } from "react";

/** The wallpaper on screen and a setter the picker uses to apply a choice at once. */
export const WallpaperContext = createContext<{wallpaper: string | null; setWallpaper: (id: string | null) => void}>({wallpaper: null, setWallpaper: () => undefined});

export const useWallpaper = () => useContext(WallpaperContext);
