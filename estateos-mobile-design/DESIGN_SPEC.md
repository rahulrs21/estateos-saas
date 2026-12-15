# EstateOS Mobile: Design Spec (Apple style)

This is the source of truth for the EstateOS mobile app UI. Match it exactly.
The look follows Apple's iOS Human Interface Guidelines: large titles, inset grouped
lists, system font, translucent tab bar, native controls. The one brand colour is the
EstateOS green tint.

- `screenshots/` shows what each screen must look like.
- `screens/` holds the exact markup of each screen. Read it for the exact sizes, colours,
  text, spacing and order of elements. It is design-tool markup (`<x-dc>`, `<sc-for>`,
  `<sc-if>`, `support.js`): **do not port that runtime**. Rebuild each screen in React Native.
- Links inside the screen files use design names. Map them like this:
  `iosToday` → Today, `iosLeads` → Leads, `iosLead` → Lead detail, `iosAgenda` → Agenda,
  `iosInbox` → Inbox, `iosChat` → Chat, `iosAI` → Ask AI, `iosNewLead` → New Lead sheet,
  `iosInventory` → Inventory, `iosProperty` → Property detail, `iosAccount` → Account.

Design frame: iPhone 390 × 844 pt. All numbers below are points (pt), not pixels.

---

## 1. Design tokens

Put these in one theme file (e.g. `src/theme/tokens.ts`) and use only these values.

### Colours

| Token | Value | Use |
|---|---|---|
| `tint` | `#0A7C62` | Brand. Links, nav-bar buttons, active tab, primary buttons, outgoing chat bubbles |
| `tintPressed` | `#075A47` | Pressed state of tint elements |
| `tintFill` | `rgba(10,124,98,0.12)` | Tinted (secondary) buttons, AI action chips |
| `groupedBackground` | `#F2F2F7` | Screen background behind grouped lists |
| `surface` | `#FFFFFF` | Cards, list groups, Inbox and Chat backgrounds |
| `label` | `#000000` | Primary text |
| `secondaryLabel` | `#6C6C70` | Secondary text, section headers, inactive tab labels |
| `placeholder` | `#8A8A8E` | Text-field placeholders |
| `separator` | `rgba(60,60,67,0.29)` | Hairline (`StyleSheet.hairlineWidth`) list separators |
| `fill` | `rgba(118,118,128,0.12)` | Search field and segmented-control track |
| `chevron` | `#C4C4C6` | Disclosure chevrons, empty checkbox ring |
| `monogramBg` / `monogramText` | `#E5E5EA` / `#3A3A3C` | 40 pt list avatars |
| `avatarLargeBg` | `#D1D1D6` (white initials) | 46–96 pt avatars (lead header, inbox, chat) |
| `destructive` | `#D70015` | "Mark as Lost", "Sign Out", Agenda's today circle and "Overdue" heading |
| `overdueText` | `#C4001A` | Overdue dates and lines |
| `successText` | `#1E7D32` | "Won", "Available", match reasons, "WhatsApp" channel label |
| `warningText` | `#B25000` | "Negotiating", "Reserved", "Needs matching" |
| `badge` | `#FF3B30` | Tab badge |
| `switchOn` | `#34C759` | Switch on |
| `chatIncoming` | `#E9E9EB` | Incoming chat bubble |
| `tabBarBg` | `rgba(249,249,249,0.94)` + blur 20 | Tab bar, chat header, bottom action bar |

**Stage dot colours** (8 pt dot before the stage name): New `#007AFF`, Contacted `#8E8E93`,
Qualified `#0A7C62`, Viewing scheduled/completed `#AF52DE`, Negotiation `#FF9500`,
Won `#34C759`, Lost `#C7C7CC`.

**Icon tiles** (Settings-style, white glyph): red `#FF3B30`, purple `#AF52DE`,
blue `#007AFF`, gray `#8E8E93`, orange `#FF9500`, green `#34C759`, indigo `#5856D6`.

### Typography

Use the **system font** (SF Pro on iOS). Do not load a custom font. Keep `allowFontScaling` on.

| Style | Size / line height | Weight | Use |
|---|---|---|---|
| largeTitle | 34 / 41 | 700 | Screen titles: Today, Leads, Inbox, Inventory, Ask AI, Account, December |
| title1 | 28 / 34 | 700 | Lead name, property price |
| title2 | 22 | 700 | "Up Next", inventory hero price, Account name (600) |
| title3 | 20 | 700 | Agenda section headings (Overdue / Today / Completed) |
| headline | 17 | 600 | Row titles with emphasis, button labels |
| body | 17 / 22 | 400 | Rows, chat bubbles, AI answer text |
| subhead | 15 | 400 | Row subtitles, secondary values |
| footnote | 13 | 400 | Section headers (UPPERCASE, +0.02em tracking), footers, small meta |
| caption | 12 | 400–600 | Chart labels, eyebrow text |
| caption2 | 11 | 500–600 | Action-tile labels, info-strip labels (UPPERCASE) |
| tabLabel | 10 | 500 (600 active) | Tab bar labels |

Stat numbers: 44/48 bold (New Leads), 34/40 bold (small widgets).

### Shape and spacing

- Screen side padding: **16**.
- Inset grouped list: radius **12**, white, rows ≥ **44** tall, row padding 11 vertical / 16 horizontal.
- Rows with a 40 pt avatar: padding 10 / 16; separator inset 68.
- Rows with a 29–30 pt icon tile (radius 7): separator inset 58–59.
- Widget cards (Today): radius **20**, padding 14–16. Inventory hero card: radius 16.
- Gap between groups: 18–22. Section header sits 6 above its group, inset 16.
- Buttons: primary filled 50 tall, radius 12. Inline buttons 44 tall, radius 12. Chips 34–40 tall, fully rounded.
- Segmented control: track `fill`, radius 9, padding 2; selected segment white, radius 7, shadow `0 3 8 rgba(0,0,0,0.12)`; 32 tall (28 inside forms).
- Search field: 36 tall, radius 10, `fill` background, magnifier icon + "Search".
- Touch targets: never smaller than **44 × 44**.
- Nav bar: 44 tall below the safe area. Tab bar: 49 + home-indicator safe area.

### Icons

Use **SF Symbols** on iOS (`expo-symbols`, `SymbolView`), with a matching fallback on Android
(e.g. `@expo/vector-icons` Ionicons). Filled symbol for the active tab, outline for inactive.

| Where | SF Symbol |
|---|---|
| Tabs | `house` / `person.2` / `bubble.left` / `building.2` / `sparkles` |
| Add | `plus` · Filter `line.3.horizontal.decrease.circle` · Compose `square.and.pencil` |
| Map | `map` · Share `square.and.arrow.up` · More `ellipsis` · Back `chevron.left` |
| Lead actions | `message.fill`, `phone.fill`, `envelope.fill`, `calendar` |
| Rows | `chevron.right`, `clock`, `checkmark.circle.fill`, `circle`, `mic`, `flag.fill` (urgent) |

---

## 2. Navigation

```
Tabs (native iOS tab bar, translucent, badge on Inbox)
├─ Today        → Agenda (push), Lead detail (push), Account (modal), New Lead (form sheet)
├─ Leads        → Lead detail → Chat / Property detail / Agenda
├─ Inbox        → Chat → Lead detail / Property detail
├─ Inventory    → Property detail → Chat (share) / Agenda (book viewing)
└─ Ask AI       → Property detail / Chat / Agenda (from answer actions)
```

- Use a **native stack** with **large titles** (`headerLargeTitle: true`) and the
  **native search bar** (`headerSearchBarOptions`) where screens show one.
- Back buttons show `chevron.left` + the previous screen's title ("Leads", "Today").
- New Lead opens as a **form sheet** (`presentation: 'formSheet'`, grabber visible),
  with Cancel / "New Lead" / Add in its header.
- Account opens as a modal with a "Done" button.
- Chat and Lead detail hide the tab bar.

---

## 3. Shared components to build first

1. `LargeTitleScreen`: grouped background, large title, optional eyebrow ("TUESDAY, 15 DECEMBER") and subtitle.
2. `GroupedSection`: optional UPPERCASE header and footer, white rounded group, hairline separators between rows.
3. `ListRow`: variants for value-on-right, chevron, icon tile, avatar + subtitle, tinted action text, destructive text, with an inline switch.
4. `IconTile` (29–30 pt, radius 7) and `Monogram` avatar (40 pt list, 46/48 pt inbox and chat, 96 pt lead header).
5. `SegmentedControl` (`@react-native-segmented-control/segmented-control` on iOS).
6. `SearchField` (or the native header search bar).
7. `StatWidget` + `BarSparkline` (30 thin bars; highest bar `tint`, other non-zero days `#5FB89E`, zero days `#E5E5EA` at 3 pt).
8. `ActionTile` (white, radius 12, 62 tall: icon + 11 pt label), as in Contacts.
9. `PrimaryButton` (filled tint) and `TintedButton` (`tintFill` background, tint text).
10. Chat: `Bubble` (incoming / outgoing, radius 18, max 75% width), `PropertyCardBubble`, `SuggestedReplyChip`, `Composer`.
11. `StageLabel`: dot + stage name, used in lists.

---

## 4. Screens

Build in this order. Check each one against its screenshot before moving on.

**01 Today** (tab). Eyebrow date + large title "Today"; "+" (opens New Lead) and "RD" avatar (opens Account) on the right.
New Leads widget: 67, "2.2 per day", 30-day bar chart, labels "16 Nov / Best day: 17 Nov, 50 leads / 15 Dec".
Two small widgets: Won 2 (3% win rate), Negotiating 3 (4.5% of leads).
"Up Next" + "See All" → Agenda. Grouped rows with icon tiles: Share new listings (overdue, red), Book a second viewing, Assign 62 new leads.

**02 Leads** (tab). Nav buttons filter + "+". Large title, search, segmented "All 67 / New 30 / Qualified 9 / Won 2".
Sections DECEMBER and NOVEMBER. Rows: monogram, name (urgent flag icon when urgent), budget · source, stage dot + stage, chevron.

**03 Lead detail** (push, long scroll). "‹ Leads" / "Edit". Centered 96 pt monogram, name, "Viewing Completed · Urgent".
Four action tiles: message (opens Chat), call, mail, viewing.
Contact group (mobile, email in tint; nationality and language side by side).
PIPELINE: stage row + 7-segment progress; tint button "Move to {next stage}" advances the stage.
REQUIREMENTS: budget, looking for, transaction, location, agent (chevron).
AI card: sparkles "Suggested next step", "Score 70/100", text, "Draft Message" (primary) + "Not Now" (tinted).
BEST MATCH row with photo thumbnail → Property. ACTIVITY: "Add a note" field with mic, then history rows. Footer line.
Last group: "Schedule Follow-up" (tint) and "Mark as Lost" (destructive).

**04 Agenda** (push from Today). "‹ Today" / "+". Large title "December", subtitle "2026 · Dubai time".
Week strip Mon 14 – Sun 20: today circled red, the selected day circled black, tap to select.
Overdue (red heading): Reminders-style row; tapping the circle toggles done. Call button.
Selected-day section: "No Events" empty state with a "Book a Viewing" link. Completed section.

**05 Inbox** (tab, white background). "Filter" / compose. Large title, search, segmented "All / Mine / Unassigned".
Mail-style rows: unread tint dot, 48 pt monogram, name (semibold if unread), time + chevron, 1–2-line preview, channel label (WhatsApp green, Email blue, Website purple, "Needs matching" orange). Separators start at the text.

**06 Chat** (push). Center: 46 pt avatar + name ›, which opens Lead detail. Left: back chevron with unread count. Right: call.
System line: "WhatsApp · Today 09:58 / Reply window open for 21 more hours".
Bubbles: incoming gray, outgoing tint with white text. Shared property card bubble.
"Suggested replies" chips. Tapping the reply sends it as a new outgoing bubble + "Delivered", and the chips hide.
Composer: "+" circle, rounded "WhatsApp" field with mic.

**07 Ask AI** (tab). "History" / new chat. Large title "Ask AI" + footnote "Read-only answers from Demo Realty's CRM · 58 of 300 this month".
User bubble (tint). Answer card with sparkles label, text, property row, text, tinted actions "Send on WhatsApp" / "Book Viewing".
Pinned above the tab bar: horizontally scrolling suggestion chips + rounded input with mic and a tint send button.

**08 New Lead** (form sheet). Fields: First name, Last name, +971 picker + Mobile, Email.
REQUIREMENTS: Buy / Rent segmented, Property type (pop-up menu), Budget, Area (chevrons).
Assign to (menu), "Schedule follow-up" switch (on by default); when on, show "Remind me" with date and time pills.
Footer text. "Add" saves the lead and opens it.

**09 Inventory** (tab). "Available ⌄" status menu; map + "+" buttons. Large title, search, segmented "Properties 30 / Listings 22".
Hero card: photo, "OFF PLAN · YAS ISLAND", AED 2,810,000, specs. Then a grouped list with 56 pt photo thumbnails, price, project · beds, and status colour.

**10 Property detail** (push, long scroll). Full-bleed 360 pt photo; round frosted back / share / more buttons over it.
Status line, price (title1), title, location. App Store-style info strip: BEDS 3 | BATHS 4 | SQ FT 2,350 | AED/SQ FT 1,196 with hairline dividers.
DETAILS rows, INTERESTED LEADS row → Lead, LOCATION map with pin (use `react-native-maps`).
Bottom frosted bar: "Share" (tinted) + "Book Viewing" (primary).

**11 Account** (modal). "Done". Large title. Profile row (60 pt avatar, name, "Owner · …", chevron), Workspace row with a menu.
Settings-style list with icon tiles: Contacts, Agents, Projects & Developers, Tasks (1), Calls (08:00–21:00), Reports, Approvals (None).
"Sign Out" (destructive, centered). Footer: "Websites, landing pages, automations and finance are on the EstateOS web app."

---

## 5. Rules

- Match the screenshots and screen files exactly: copy, order, sizes and colours. Don't add screens, cards, gradients or decoration that isn't in the design.
- Prefer real native iOS components (native stack headers, tab bar, segmented control, switch, context menus, form sheet) over hand-drawn copies, as long as they look the same.
- No hard-coded status bar or home indicator: use safe areas.
- Text contrast at least 4.5:1. Use the tokens above (secondary text is `#6C6C70`, not lighter).
- Pressed states: rows highlight `#D1D1D6`; buttons dim to 70% opacity.
- Photos: the grey boxes are image slots. Use `expo-image` with the listing's photo and the same size and radius.
- Start with the mock data in the design (Huda Al Kaabi, Marisol Yas Gardens C1-33 …) in `src/mocks/`, then swap in the real Firestore data.
- Android uses the same design (Material ripple is fine). The design is iOS first.
