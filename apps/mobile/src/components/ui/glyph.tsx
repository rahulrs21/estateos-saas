import { isLoaded, loadAsync } from "expo-font";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import materialFont from "expo-symbols/androidWeights/regular";
import { useEffect, useState } from "react";
import { Platform, Text, View, type ColorValue } from "react-native";

import { GLYPH_CODES } from "./glyph-codes";

type AndroidSymbol = NonNullable<Extract<SymbolViewProps["name"], object>["android"]> & keyof typeof GLYPH_CODES;

/**
 * The symbols the design uses (DESIGN_SPEC.md, "Icons"): the SF Symbol on iOS, and the closest
 * Material Symbol on Android.
 */
export const SYMBOLS = {
  // Tabs
  house: { ios: "house", android: "home" },
  houseFill: { ios: "house.fill", android: "home" },
  people: { ios: "person.2", android: "group" },
  peopleFill: { ios: "person.2.fill", android: "group" },
  bubble: { ios: "bubble.left", android: "chat_bubble" },
  bubbleFill: { ios: "bubble.left.fill", android: "chat_bubble" },
  building: { ios: "building.2", android: "apartment" },
  buildingFill: { ios: "building.2.fill", android: "apartment" },
  sparkles: { ios: "sparkles", android: "auto_awesome" },
  // Navigation bar
  plus: { ios: "plus", android: "add" },
  filter: { ios: "line.3.horizontal.decrease.circle", android: "filter_list" },
  compose: { ios: "square.and.pencil", android: "edit_square" },
  map: { ios: "map", android: "map" },
  share: { ios: "square.and.arrow.up", android: "share" },
  more: { ios: "ellipsis", android: "more_horiz" },
  back: { ios: "chevron.left", android: "arrow_back" },
  // Lead actions
  message: { ios: "message.fill", android: "chat" },
  phone: { ios: "phone.fill", android: "call" },
  video: { ios: "video.fill", android: "videocam" },
  pin: { ios: "mappin.and.ellipse", android: "location_on" },
  envelope: { ios: "envelope.fill", android: "mail" },
  calendar: { ios: "calendar", android: "calendar_today" },
  // Rows
  chevronRight: { ios: "chevron.right", android: "chevron_right" },
  chevronUpDown: { ios: "chevron.up.chevron.down", android: "unfold_more" },
  chevronDown: { ios: "chevron.down", android: "expand_more" },
  clock: { ios: "clock", android: "schedule" },
  checkCircle: { ios: "checkmark.circle.fill", android: "check_circle" },
  circle: { ios: "circle", android: "radio_button_unchecked" },
  checkmark: { ios: "checkmark", android: "check" },
  mic: { ios: "mic", android: "mic" },
  flag: { ios: "flag.fill", android: "flag" },
  search: { ios: "magnifyingglass", android: "search" },
  clear: { ios: "xmark.circle.fill", android: "cancel" },
  close: { ios: "xmark", android: "close" },
  arrowUp: { ios: "arrow.up", android: "arrow_upward" },
  person: { ios: "person.fill", android: "person" },
  personAdd: { ios: "person.fill.badge.plus", android: "person_add" },
  contacts: { ios: "person.crop.rectangle.fill", android: "contacts" },
  chart: { ios: "chart.bar.fill", android: "bar_chart" },
  shield: { ios: "checkmark.shield.fill", android: "verified_user" },
  trophy: { ios: "checkmark.seal.fill", android: "verified" },
  trendUp: { ios: "chart.line.uptrend.xyaxis.circle.fill", android: "trending_up" },
  bell: { ios: "bell.fill", android: "notifications" },
  bellOutline: { ios: "bell", android: "notifications_none" },
  arrowRight: { ios: "arrow.right", android: "arrow_forward" },
  calendarFill: { ios: "calendar.badge.clock", android: "event_available" },
  houseBig: { ios: "building.2.crop.circle", android: "domain" },
  target: { ios: "scope", android: "track_changes" },
  play: { ios: "play.circle.fill", android: "play_circle" },
  doc: { ios: "doc.fill", android: "description" },
  photo: { ios: "photo.fill", android: "image" },
  camera: { ios: "camera.fill", android: "photo_camera" },
  stop: { ios: "stop.fill", android: "stop" },
  warning: { ios: "exclamationmark.triangle.fill", android: "warning" },
  trash: { ios: "trash", android: "delete" },
  drop: { ios: "drop.fill", android: "water_drop" },
  update: { ios: "arrow.down.app.fill", android: "system_update" },
  offline: { ios: "wifi.slash", android: "wifi_off" },
  lock: { ios: "lock.fill", android: "lock" },
  micOff: { ios: "mic.slash.fill", android: "mic_off" },
  eye: { ios: "eye", android: "visibility" },
  eyeSlash: { ios: "eye.slash", android: "visibility_off" },
  // Video calls
  videoOff: { ios: "video.slash.fill", android: "videocam_off" },
  hangUp: { ios: "phone.down.fill", android: "call_end" },
  hand: { ios: "hand.raised.fill", android: "back_hand" },
  flipCamera: { ios: "arrow.triangle.2.circlepath.camera.fill", android: "cameraswitch" },
  speaker: { ios: "speaker.wave.2.fill", android: "volume_up" },
} as const satisfies Record<string, { ios: SymbolViewProps["name"] & string; android: AndroidSymbol }>;

export type SymbolName = keyof typeof SYMBOLS;

export interface GlyphProps {
  name: SymbolName;
  size?: number;
  color: ColorValue;
  weight?: "light" | "regular" | "medium" | "semibold" | "bold";
}

/** A decorative glyph: hidden from screen readers (the control it sits in carries the label). */
export function Glyph({ name, size = 17, color, weight = "regular" }: GlyphProps) {
  if (Platform.OS === "android") return <MaterialGlyph symbol={SYMBOLS[name].android} size={size} color={color} />;
  return (
    <SymbolView
      name={SYMBOLS[name]}
      size={size}
      tintColor={color}
      weight={weight}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}

/**
 * Material Symbols are letters of a font. expo-symbols lets them grow with the phone's text size
 * inside a box that does not, which cuts every icon off, so the app draws the letter itself.
 */
function MaterialGlyph({ symbol, size, color }: { symbol: keyof typeof GLYPH_CODES; size: number; color: ColorValue }) {
  const [ready, setReady] = useState(() => isLoaded(materialFont.name));
  useEffect(() => {
    if (ready) return;
    let shown = true;
    loadAsync({ [materialFont.name]: materialFont.font }).then(() => { if (shown) setReady(true); }).catch(() => undefined);
    return () => { shown = false; };
  }, [ready]);
  return (
    <View collapsable={false} style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {ready ? (
        <Text allowFontScaling={false} style={{ fontFamily: materialFont.name, color, fontSize: size, lineHeight: size }}>
          {String.fromCharCode(GLYPH_CODES[symbol])}
        </Text>
      ) : null}
    </View>
  );
}
