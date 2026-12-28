import type { ContentType, SourceKind } from "@estateos/shared/content";
import { router } from "expo-router";

/** Opens the form on a record. Nothing is written until the member taps Write Draft. */
export function writeAbout(type: ContentType, purpose: string, kind: SourceKind, id: string) {
  router.push({ pathname: "/ai-content-new", params: { type, purpose, kind, id } });
}
