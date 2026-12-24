import type { MobileCompany } from "@estateos/shared/mobile";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, type StyleProp, type ViewStyle } from "react-native";

import { canAddPhotos, useAddPropertyPhotos, type PhotosAdded } from "@/api/inventory";
import { useActionSheet } from "@/components/ui/action-sheet";
import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { useToast } from "@/components/ui/toast";
import { explainCameraAccess } from "@/lib/camera-access";
import { choosePhotos, photosAvailable, takePhoto, type PhotosOutcome } from "@/lib/photos";

const count = (photos: number) => `${photos} ${photos === 1 ? "photo" : "photos"}`;

/** What to say when the upload has finished. */
export function addedMessage({ added, failed, reason }: PhotosAdded): { text: string; tone?: "error" } {
  if (!failed) return { text: `${count(added)} added` };
  const why = reason ? ` ${reason}` : " Try again.";
  return { text: added ? `${count(added)} added, ${failed} not added.${why}` : `The ${failed === 1 ? "photo was" : "photos were"} not added.${why}`, tone: "error" };
}

interface Props { companyId: string; role: MobileCompany["role"]; propertyId: string; style?: StyleProp<ViewStyle> }

/**
 * "Add Photos" over the property's photos: take one, or choose several from the phone. Only for the
 * roles the server lets change inventory, and only in builds that can take photos.
 */
export function AddPhotosButton(props: Props) {
  return canAddPhotos(props.role) && photosAvailable() ? <AddPhotos {...props} /> : null;
}

function AddPhotos({ companyId, propertyId, style }: Props) {
  const toast = useToast();
  const { show, sheet } = useActionSheet();
  const upload = useAddPropertyPhotos(companyId, propertyId);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const add = async (source: () => Promise<PhotosOutcome>) => {
    try {
      const outcome = await source();
      if (outcome.status === "denied") explainCameraAccess(outcome.settings);
      if (outcome.status !== "ok") return;
      const total = outcome.photos.length;
      setProgress({ done: 0, total });
      // Awaited, so the result is told even when the member has moved on to another screen.
      const message = addedMessage(await upload.mutateAsync({ photos: outcome.photos, onProgress: done => setProgress({ done, total }) }));
      toast(message.text, message.tone);
    } catch {
      toast("The photo could not be used. Try another one.", "error");
    } finally {
      setProgress(null);
    }
  };

  const label = progress ? (progress.total > 1 ? `Adding ${progress.done + 1} of ${progress.total}…` : "Adding photo…") : "Add Photos";
  return (
    <>
      <PressScale
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: Boolean(progress), busy: Boolean(progress) }}
        accessibilityLiveRegion="polite"
        disabled={Boolean(progress)}
        hitSlop={6}
        onPress={() => show({
          title: "Add Photos",
          actions: [
            { label: "Take Photo", onPress: () => { void add(takePhoto); } },
            { label: "Choose from Phone", onPress: () => { void add(() => choosePhotos()); } },
          ],
        })}
        style={[styles.button, style]}
      >
        {progress ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Glyph name="camera" size={15} color="#FFFFFF" />}
        <Text variant="footnote" weight="600" style={styles.text}>{label}</Text>
      </PressScale>
      {sheet}
    </>
  );
}

const styles = StyleSheet.create({
  // Over photos of any brightness: dark enough for white text on a white wall.
  button: { minHeight: 32, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: "rgba(0,0,0,0.6)" },
  text: { color: "#FFFFFF" },
});
