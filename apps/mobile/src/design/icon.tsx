import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ColorValue } from "react-native";

/** The icons the app uses: an SF Symbol on iOS and its Material Symbol on Android. */
export const ICONS = {
  home: { ios: "house", android: "home" },
  dashboard: { ios: "square.grid.2x2", android: "dashboard" },
  account: { ios: "person.crop.circle", android: "account_circle" },
  building: { ios: "building.2", android: "apartment" },
  chevronRight: { ios: "chevron.right", android: "chevron_right" },
  check: { ios: "checkmark", android: "check" },
  chat: { ios: "bubble.left.and.bubble.right", android: "forum" },
  personBadge: { ios: "person.crop.circle.badge.checkmark", android: "assignment_ind" },
  tasks: { ios: "checklist", android: "checklist" },
  offline: { ios: "wifi.slash", android: "wifi_off" },
  warning: { ios: "exclamationmark.triangle", android: "warning" },
  signOut: { ios: "rectangle.portrait.and.arrow.right", android: "logout" },
  eye: { ios: "eye", android: "visibility" },
  eyeSlash: { ios: "eye.slash", android: "visibility_off" },
  update: { ios: "arrow.down.app", android: "system_update" },
  mail: { ios: "envelope", android: "mail" },
  leads: { ios: "person.2", android: "group" },
  phone: { ios: "phone", android: "call" },
  message: { ios: "message", android: "chat" },
  note: { ios: "square.and.pencil", android: "edit_note" },
  calendar: { ios: "calendar", android: "event" },
  clock: { ios: "clock", android: "schedule" },
  flag: { ios: "flag", android: "flag" },
  globe: { ios: "globe", android: "public" },
  megaphone: { ios: "megaphone", android: "campaign" },
  search: { ios: "magnifyingglass", android: "search" },
  clear: { ios: "xmark.circle.fill", android: "cancel" },
  location: { ios: "mappin.and.ellipse", android: "location_on" },
  money: { ios: "banknote", android: "payments" },
  bed: { ios: "bed.double", android: "bed" },
  person: { ios: "person", android: "person" },
  checkCircle: { ios: "checkmark.circle.fill", android: "check_circle" },
  chevronDown: { ios: "chevron.down", android: "expand_more" },
  plus: { ios: "plus", android: "add" },
  send: { ios: "paperplane.fill", android: "send" },
  attachment: { ios: "paperclip", android: "attach_file" },
  lock: { ios: "lock", android: "lock" },
  inbox: { ios: "tray", android: "inbox" },
  template: { ios: "doc.text", android: "description" },
  play: { ios: "play.circle", android: "play_circle" },
  photo: { ios: "photo", android: "image" },
  share: { ios: "square.and.arrow.up", android: "open_in_new" },
  bell: { ios: "bell", android: "notifications" },
  sparkles: { ios: "sparkles", android: "auto_awesome" },
  history: { ios: "clock.arrow.circlepath", android: "history" },
  stop: { ios: "stop.fill", android: "stop" },
  compose: { ios: "square.and.pencil", android: "edit_square" },
  trash: { ios: "trash", android: "delete" },
  mic: { ios: "mic.fill", android: "mic" },
  micOff: { ios: "mic.slash.fill", android: "mic_off" },
  close: { ios: "xmark", android: "close" },
} as const satisfies Record<string, { ios: SymbolViewProps["name"] & string; android: NonNullable<Extract<SymbolViewProps["name"], object>["android"]> }>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color: ColorValue }) {
  return <SymbolView name={ICONS[name]} size={size} tintColor={color} accessibilityElementsHidden importantForAccessibility="no" />;
}
