import Constants from "expo-constants";
import { z } from "zod";

/** Build-time settings from app.config.ts (`extra`). Never put secrets here: they ship inside the app. */
const appConfigSchema = z.object({
  variant: z.enum(["development", "staging", "production"]),
  apiUrl: z.url({ protocol: /^https?$/ }).transform(url => url.replace(/\/+$/, "")),
  /** Whether this build has a Google Maps key, so Android can draw maps (iPhone always can). */
  androidMaps: z.boolean().default(false),
}).refine(config => config.variant === "development" || config.apiUrl.startsWith("https://"), {
  message: "Staging and production builds must talk to the server over https.",
  path: ["apiUrl"],
});

export type AppConfig = z.infer<typeof appConfigSchema>;
export type AppVariant = AppConfig["variant"];

/** Fails loudly on a broken build configuration instead of talking to the wrong server. */
export function parseAppConfig(extra: unknown): AppConfig {
  const result = appConfigSchema.safeParse(extra);
  if (!result.success) throw new Error(`Invalid app configuration: ${z.prettifyError(result.error)}`);
  return result.data;
}

let cached: AppConfig | null = null;

export function appConfig(): AppConfig {
  cached ??= parseAppConfig(Constants.expoConfig?.extra);
  return cached;
}

export const variantLabels: Record<AppVariant, string> = {
  development: "Development",
  staging: "Staging",
  production: "Production",
};
