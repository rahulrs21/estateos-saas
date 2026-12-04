import { cn } from "@/lib/utils";
import { CAMPAIGN_PLATFORMS, type CampaignPlatform } from "../model";

/** Short platform names for markers and filters (the long names stay in campaign details). */
export const PLATFORM_SHORT_LABELS: Record<CampaignPlatform, string> = {
  meta: "Meta", google: "Google", tiktok: "TikTok", snapchat: "Snapchat", linkedin: "LinkedIn", portal: "Property portal", other: "Other",
};
const TONES: Record<CampaignPlatform, string> = {
  meta: "bg-blue-500", google: "bg-amber-500", tiktok: "bg-zinc-800 dark:bg-zinc-200", snapchat: "bg-yellow-400", linkedin: "bg-sky-600", portal: "bg-violet-500", other: "bg-muted-foreground",
};

const known = (platform: string | null): platform is CampaignPlatform => Boolean(platform) && (CAMPAIGN_PLATFORMS as readonly string[]).includes(platform!);

/** A campaign's platform as a small coloured dot and its short name ("—" when unknown). */
export function PlatformMarker({ platform, className }: { platform: string | null; className?: string }) {
  if (!known(platform)) return <span className={cn("text-muted-foreground", className)}>{platform && platform !== "direct" ? platform : "—"}</span>;
  return <span className={cn("inline-flex items-center gap-1.5", className)}><span aria-hidden className={cn("size-2 shrink-0 rounded-full", TONES[platform])} />{PLATFORM_SHORT_LABELS[platform]}</span>;
}
