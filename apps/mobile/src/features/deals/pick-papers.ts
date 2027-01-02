import { useToast } from "@/components/ui/toast";
import { ask } from "@/lib/ask";
import { explainCameraAccess } from "@/lib/camera-access";
import { choosePhotos, photosAvailable, takePhoto } from "@/lib/photos";
import { pickPdf, type Paper } from "@/lib/private-files";

export type PaperSource = "CAMERA" | "PHOTOS" | "PDF";

/** The ways to add a paper on this phone. An older build without the photo packages still takes a PDF. */
export const paperSources = (): { source: PaperSource; label: string }[] => [
  ...(photosAvailable() ? [{ source: "CAMERA" as const, label: "Take Photo" }, { source: "PHOTOS" as const, label: "Choose Photos" }] : []),
  { source: "PDF", label: "Choose PDF" },
];

/** Opens the camera or a picker, and says why when nothing can come from it; null when there is nothing to add. */
export function usePickPapers() {
  const toast = useToast();
  return async (source: PaperSource): Promise<Paper[] | null> => {
    try {
      if (source === "PDF") {
        const outcome = await pickPdf();
        if (outcome.status === "refused") ask("This file cannot be added", outcome.message);
        return outcome.status === "ok" ? [outcome.paper] : null;
      }
      const outcome = source === "CAMERA" ? await takePhoto() : await choosePhotos();
      if (outcome.status === "denied") explainCameraAccess(outcome.settings);
      return outcome.status === "ok" ? outcome.photos : null;
    } catch {
      toast("The file could not be read. Try another one.", "error");
      return null;
    }
  };
}
