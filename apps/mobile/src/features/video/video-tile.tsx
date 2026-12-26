import { StyleSheet, View } from "react-native";

import { Monogram } from "@/components/ui/avatar";
import { Glyph } from "@/components/ui/glyph";
import { PressScale } from "@/components/ui/press-scale";
import { Text } from "@/components/ui/text";
import { leadRowInitials } from "@/features/leads/leads-model";
import { colors } from "@/theme/tokens";

import type { VideoLibrary } from "./native";
import type { Tile } from "./room-model";

const night = colors.dark;

/** One person in the call, or what they share: the picture, or their initials while the camera is off. */
export function VideoTile({ tile, library, rear, hand, pinned, compact = false, onPin }: {
  tile: Tile; library: VideoLibrary;
  /** The member's own back camera is on: shown as it is, or text in the room would read backwards. */
  rear: boolean;
  hand: boolean; pinned: boolean; compact?: boolean; onPin?: () => void;
}) {
  const { person, source } = tile;
  const { VideoTrack } = library.native;
  const track = source === "screen" ? person.screen : person.camera;
  const name = `${person.name}${person.local ? " (you)" : ""}`;
  const said = [
    source === "screen" ? `${name} is sharing their screen` : name,
    source === "camera" && !person.micOn ? "microphone off" : null,
    source === "camera" && !person.cameraOn ? "camera off" : null,
    hand && source === "camera" ? "hand raised" : null,
    person.poor ? "weak connection" : null,
  ].filter(Boolean).join(", ");
  return (
    <PressScale
      scaleTo={0.99}
      accessibilityRole={onPin ? "button" : "image"}
      accessibilityLabel={said}
      accessibilityHint={onPin ? (pinned ? "Shows everyone the same size" : "Shows this large") : undefined}
      disabled={!onPin}
      onPress={onPin}
      style={[styles.tile, { backgroundColor: night.surface, borderColor: person.speaking && source === "camera" ? night.tint : "transparent" }, compact ? styles.compact : styles.fill]}
    >
      {track
        ? <VideoTrack key={track.publication.trackSid} trackRef={track} style={styles.video} objectFit={source === "screen" ? "contain" : "cover"} mirror={person.local && source === "camera" && !rear} />
        : <Monogram initials={leadRowInitials(person.name) || null} size={compact ? 40 : 96} tone="soft" />}
      <View style={styles.label}>
        {source === "camera" && !person.micOn ? <Glyph name="micOff" size={13} color={night.destructive} /> : null}
        {hand && source === "camera" ? <Glyph name="hand" size={13} color={night.warningText} /> : null}
        {person.poor ? <Glyph name="offline" size={13} color={night.warningText} /> : null}
        <Text variant="footnote" weight="600" numberOfLines={1} maxFontSizeMultiplier={1.4} style={styles.name}>{source === "screen" ? `${person.name}'s screen` : name}</Text>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: 18, borderCurve: "continuous", borderWidth: 2, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  fill: { flex: 1, minHeight: 150 },
  compact: { width: 96, minHeight: 116 },
  video: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
  label: { position: "absolute", left: 8, bottom: 8, maxWidth: "88%", flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: "rgba(0,0,0,0.62)" },
  name: { color: "#FFFFFF", flexShrink: 1 },
});
