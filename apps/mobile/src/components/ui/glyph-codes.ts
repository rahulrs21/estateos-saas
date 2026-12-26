/**
 * Where each Material Symbol the app uses sits in the symbol font (expo-symbols keeps its own table
 * private). glyph.test.tsx compares these with the installed library: add a symbol there and here.
 */
export const GLYPH_CODES = {
  add: 0xe145, apartment: 0xea40, arrow_back: 0xe5c4, arrow_forward: 0xe5c8, arrow_upward: 0xe5d8,
  auto_awesome: 0xe65f, bar_chart: 0xe26b, calendar_today: 0xe935, call: 0xe0b0, cancel: 0xe5c9, chat: 0xe0b7,
  chat_bubble: 0xe0ca, check: 0xe5ca, check_circle: 0xe86c, chevron_right: 0xe5cc, close: 0xe5cd,
  contacts: 0xe0ba, delete: 0xe872, description: 0xe873, domain: 0xe7ee, edit_square: 0xf88d,
  event_available: 0xe614, expand_more: 0xe5cf, filter_list: 0xe152, flag: 0xe153, group: 0xe7ef, home: 0xe88a,
  image: 0xe3f4, location_on: 0xe0c8, lock: 0xe897, mail: 0xe158, map: 0xe55b, mic: 0xe029, mic_off: 0xe02b,
  more_horiz: 0xe5d3, notifications: 0xe7f4, notifications_none: 0xe7f5, person: 0xe7fd, person_add: 0xe7fe,
  photo_camera: 0xe412, play_circle: 0xe1c4, radio_button_unchecked: 0xe836, schedule: 0xe8b5, search: 0xe8b6,
  share: 0xe80d, stop: 0xe047, system_update: 0xe62a, track_changes: 0xe8e1, trending_up: 0xe8e5,
  unfold_more: 0xe5d7, verified: 0xef76, verified_user: 0xe8e8, videocam: 0xe04b, visibility: 0xe8f4,
  visibility_off: 0xe8f5, warning: 0xe002, water_drop: 0xe798, wifi_off: 0xe648,
  back_hand: 0xe764, call_end: 0xe0b1, cameraswitch: 0xefeb, videocam_off: 0xe04c, volume_up: 0xe050,
} as const;
