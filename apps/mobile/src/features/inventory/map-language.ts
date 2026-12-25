import { File, Paths } from "expo-file-system";
import { useState } from "react";

/* The language of the place names on the Inventory map: English by default, kept on this phone. */

export const MAP_LANGUAGES = [
  { value: "en", label: "English", name: "Place names in English" },
  { value: "ar", label: "العربية", name: "Place names in Arabic" },
] as const;
export type MapLanguage = (typeof MAP_LANGUAGES)[number]["value"];

const file = () => new File(Paths.document, "map-language.json");

export function parseMapLanguage(text: string | null): MapLanguage {
  try {
    const value: unknown = text ? JSON.parse(text) : null;
    return MAP_LANGUAGES.find(known => known.value === value)?.value ?? "en";
  } catch {
    return "en";
  }
}

function read(): MapLanguage {
  try {
    const stored = file();
    return parseMapLanguage(stored.exists ? stored.textSync() : null);
  } catch {
    return "en";
  }
}

export function useMapLanguage(): [MapLanguage, (language: MapLanguage) => void] {
  const [language, setLanguage] = useState(read);
  const choose = (next: MapLanguage) => {
    setLanguage(next);
    // Not kept this time if the write fails; the map still follows the choice.
    try { file().write(JSON.stringify(next)); } catch { /* ignore */ }
  };
  return [language, choose];
}
