# EstateOS mobile design system (the "rich look")

One look for every screen of the app in `apps/mobile`. It replaces the older `src/design` components
(removed in Phase 1, 2026-12) and the UI kits tried before (gluestack-ui, Tamagui, NativeWind). New
screens use only what is described here; anything missing is added here first, then used.

## Colours: "Ink and Emerald" (since 2027-01-02)

- **Neutrals** are one green-tinted family, from warm white (`#F3F5F2`) to ink (`#0A0E10`), instead of iOS greys.
- **Emerald** is for actions and the chosen thing. It stays the website's own green (`#087563` light, `#6ED4BA` dark).
- **The top of every screen** is `HeroSurface`: deep emerald with three soft still lights in it. It is dark in both
  modes, so everything on it is white (`onBand`), and the tests check that under every light.
- **Champagne gold** (`goldText`, `onBand.peak`) marks what is being negotiated and the one thing worth a second look,
  such as the best day in the chart. Never an action, never decoration.
- **Green, amber, red and blue** mean won, attention, overdue and information. Each comes with a word or a sign.

## Rules

- Style with `StyleSheet` and the tokens in `src/theme/tokens.ts` (`useColors()`, `useScheme()` from
  `@/theme`). No class names, no UI kits, no hard-coded colours outside the tokens (the one exception
  is white on the green hero).
- Every screen works in light and dark mode. Text meets WCAG 4.5:1 on what it sits on;
  `src/theme/tokens.test.ts` checks each text and background pair, the green hero included.
- Titles and button labels are in title case ("Save Changes"); body text is in sentence case.
- Every screen has loading, empty and error states (`components/ui/states.tsx`).
- Motion follows `docs/mobile/DESIGN_GUIDE.md`: press feedback at 0.97 scale (`PressScale`), no
  entrance animations on screens people open all day, and nothing moves with Reduce Motion on.
- A screen with a text field wraps itself in `KeyboardAvoidingView behavior="padding"`, on Android too:
  the app draws edge to edge, so Android no longer shrinks the window for the keyboard.
- The phone vibrates only when the server accepts a change the member made: put `meta: SAVES`
  (`lib/haptics.ts`) on the mutation. Never call `expo-haptics` from a screen or component.
  One exception: a colleague calling (`features/video/incoming-call.tsx`) vibrates like a phone, until answered or over.
- **Green or dark tops:** a screen whose top is not `HeroHeader` or `SheetHero` calls `useLightStatusBar()`
  (`lib/status-bar.ts`); never set the status bar style directly.
- **A green top that scrolls away** (Today, Account) keeps a `StatusStrip` behind the clock (`useStripScroll`): white clock
  text on a light page cannot be read.
- **Anything that moves** calls only worklets while it moves. A plain function there crashes the app on a phone, never in
  Jest; `lib/worklets.test.ts` looks for it.
- **A new icon** goes in `SYMBOLS` (`glyph.tsx`) and, for Android, in `glyph-codes.ts`.
- **Large text:** never give a box that holds text a fixed `height`; use `minHeight`. Where things sit
  side by side, stack them when `useLargeText()` is true (`src/lib/text-scale.tsx`, from 130%).
  `Text` caps its own growth and lets one-line text take two lines. In a place that cannot grow (a
  wheel, the welcome cards) give the text its own `maxFontSizeMultiplier`.
- **A record that did not open:** `LoadProblem`. It offers Try Again only when that can help.

## Layouts

| Screen kind | Build it with | Examples |
|---|---|---|
| Today | `TodayBand`: greeting, search, period and the new leads with their chart straight on the emerald, then the page's rounded sheet with the four figures | Today |
| Tab screen | `HeroHeader` (green, large title, actions, search) over a rounded sheet; content cards on `groupedBackground` | Leads, Inbox, Inventory |
| Pushed detail or list | `HeroHeader` with `onBack` over the rounded sheet | Contacts, Projects, Notifications |
| Task sheet (form, picker) | `RichSheet`: green top with close, cards, the server's message, the `ActionButton` pinned at the bottom; options `richSheetOptions` | Edit Lead, Assign, Follow-up, Add Note |
| Small choice sheet | native `formSheet` that fits its content, its own title in `title3` | Change Stage, Switch Company |
| Full-screen moment | the green gradient with a soft `AuroraBackground` | App Lock, Copilot voice, Welcome (night) |

On Android, a task sheet is a modal: it fills the screen and `RichSheet` makes room for the status bar.
A form with unsaved work asks before closing through `useDiscardGuard` (`lib/use-discard-guard.ts`).
Such a sheet must not be a form sheet on Android, which can always be dragged away
(see New Lead in `app/(app)/_layout.tsx`).

## Liquid Glass (Account, under Appearance; off by default)

A second look for every screen, in light and dark mode: see-through cards with a lit rim over soft
coloured light, glass buttons that swell, and a choice that travels as a drop. Its rules come from
Liquid Glass UI (liquidglass.onemorethink.dev, MIT; the skill is in `.claude/skills/liquid-glass`).
That library draws with WebGL on web pages and cannot run in this app, so the look is rebuilt here
with React Native's own gradients and outlines. The skill is for a web page, not for `apps/mobile`.

- **Nothing to do in a screen** that uses the tokens: `useColors()` returns the glass palettes
  (`glassColors` in `tokens.ts`) while it is on. Three habits keep that true:
  - the sheet or page behind cards: `style={[styles.sheet, groundStyle(colors)]}`;
  - a card's shadow: `cardEdge(colors, dark ? null : styles.shadow)`. Never `elevation` on its own:
    Android draws it through see-through cards. Never a blurred `boxShadow` on glass: with one on
    every card, Leads took 77 ms a frame on a Galaxy A73; the drawn rim takes 29, the solid look 22
    (development build);
  - a field or box that lies on a card: `colors.inset`, not `colors.groupedBackground`.
- **What floats over other content is a glass pane that is almost solid** (menus, popovers, dialogs,
  toasts, Quick Look): `useGlassPane()`. Its face is 98.5% solid so the text stays readable, and the
  tests check that. A bar over a scrolling page stays fully solid: `useSolidColors()`, or
  `SolidSurfaces` around it.
- A sheet inside a scrolling page grows to the page's end (`flexGrow: 1` on the page and the sheet,
  the bottom padding on the sheet), so the coloured light never stops short.
- Controls swell (`PressScale swellTo`); cards never do. Reduce Motion stops both.
- The glass stays off while the phone asks for solid surfaces (Reduce Transparency on iPhone, High
  contrast text on Android); Account says so.
- `tokens.test.ts` checks every text colour over the lights as they are drawn across the screen.
- Cards do not blur what is behind them: the ground is already soft, and one live blur per card
  would slow long lists. Bending the background at the rim would need a new native package.

### Glass components

They appear only while Liquid Glass is on; the solid look keeps the plain version. On iPhone, menus,
questions and switches stay Apple's own. A screen calls the same thing in both looks:

| Use | For | In Liquid Glass |
| --- | --- | --- |
| `useActionSheet` (`selected: true` on the current choice) | a list of choices | a menu that grows out of the button that opened it, up or down |
| `usePopover` (`popover.tsx`) | a short explanation of a number or label | a pane out of that label (lead score) |
| `ask` (`lib/ask.ts`), never `Alert.alert` | a question or a message | a dialog; `slide` on an answer asks for a slide instead of a tap |
| `SlideToConfirm` | something that cannot be undone | the slide (deleting an Ask AI conversation) |
| `Toggle`, `SwitchRow` | on or off | a glass switch |
| `WhenPicker` (`features/leads/when-picker.tsx`) | a day and an hour | one chip that unfolds into two wheels |
| `HeroActions`, `FrostedGroup` | two or more round header buttons | one glass body around them |
| `FloatingTabBar` (Android) | the footer menu | clear at the rim, the page visible around it, and a drop over the open tab that can be dragged to another |

- A menu or popover grows out of the button that was pressed, so open it from a `PressScale` or a
  button in `buttons.tsx`: they tell `lib/opener.ts` where they are. Anything else gets the bottom panel.
- On iPhone with iOS 26, round header buttons are made of Apple's own glass: `AppleGlass` and `useAppleGlass`
  (`apple-glass.tsx`). Android and older iPhones draw theirs. How to build with it: the skill in
  `.claude/skills/liquid-glass-native`.
- The footer's labels lie on `glassBar.veil`, which the tests check over a black and a white page. Make the bar
  clearer at its edge, never by thinning the veil.
- Wheels belong in a pane, never in a scrolling page: scrolling past them there changed the date.
- Light, dark and system go through `setScheme` (`theme/index.ts`), never `Appearance.setColorScheme`:
  it tells every screen in the same step, where React Native alone showed half a page in the old mode.
- The Action Button (below) is the same in both looks.
- Not used, on purpose: the kit's slider, accordion, page sweep and "New" badge (no screen needs them)
  and its checkbox (`SelectRow` has one).

## Building blocks (`src/components/ui`)

- **Text and icons:** `Text` (the type scale in tokens), `Glyph` (SF Symbols on iPhone, Material
  Symbols on Android; add a name to `SYMBOLS` before using it).
- **Forms (`rich-form.tsx`):** `FormCard` (white card, mint icon, title, footer), `FieldBox` (labelled
  grey field: multi-line, password with show/hide, error line, `ref` for "Next"), `ChoiceBox` (opens an
  `useActionSheet` list), `ChoicePills` and `FilterPill choice` (pick one), `SelectRow` (pick one from a
  list, with a round check), `SwitchRow`, `CardRow` (row with icon; `tint` and `destructive` tones),
  `ChipButton` (small tinted button).
- **Buttons:** `ActionButton` (see below; `PrimaryButton` is its older name inside cards), `TintedButton`
  (opens something, or a second choice), `HeroButton` (round, on the green header).
- **Opening a lead from its card:** `openLeadFromCard` (`features/leads/lead-transition.tsx`), so the
  avatar travels into the header.
- **AI on a screen:** `askAbout(kind, name)` (`features/copilot/ask-subject.ts`) from a `sparkles` button
  opens Ask AI over the record; `AiList` (`ai-text.tsx`) shows a titled list the AI wrote. Claude is asked
  only on a tap, the button says it uses the AI allowance, and written text says when it was written and
  to check it. Claude's words never vibrate the phone: nothing of the member's was saved.
- **Lists:** `FilterPill` (filter tabs, with counts), `ListRow`, `GroupedSection`, `StageLabel`,
  `Monogram` (initials avatar).
- **Swipe actions on a row:** `SwipeRow` (`swipe-row.tsx`), never Gesture Handler's own swipeable: it leaves
  an up or down move to the list. Every swipe action also needs a button or a screen reader action.
- **Over the map:** solid colours (`useSolidColors`), also with Liquid Glass on.
- **Feedback:** `useToast` (`toast.tsx`; one short message at the top, swipe or tap to dismiss),
  `EmptyState`, `ErrorState`, `FullScreenLoader`, `BlockingScreen` (`states.tsx`).
- **Brand:** `BrandMark`, `backgrounds/` (day circles and night aurora), `FloatingTabBar` (Liquid
  Glass on Android).

## The Action Button (`action-button.tsx`)

Every main action in the app, after Liquid Glass UI's Action Button (liquidglass.onemorethink.dev, MIT), which
draws with WebGL. Ours is one SVG outline (`action-shape.ts`) moved by Reanimated, so it needs no native package.

| Moment | What it does |
|---|---|
| Waiting | the arrow floats apart as a droplet |
| Under the finger | the droplet leans in and a neck of glass joins the two |
| Working (`busy`) | one pill around `busyLabel`, letter by letter, with a spinner |
| It worked | the glass swells and lights up from its middle, a check draws itself in, and the button says what happened |
| It did not (`failed`) | the droplet splits off again and the button says Try Again |

- A screen says that an action has worked with `useFinish` (`lib/action-done.ts`), not with a toast:
  `onSuccess: () => { guard.leave(); finish("Note added", () => router.back()); }`. The button that was working shows
  the message for just under a second, and then the screen moves on. Without such a button (a menu, a question, a
  page that changed meanwhile) the message is a toast. Messages over 30 letters show "Done", and the toast has the words.
- Closing a sheet during that moment moves on at once. A screen swiped away does nothing more.
- `tone="danger"` (`action: { danger: true }` on a `RichSheet`) is red, for what ends or deletes something: Delete for
  Good, Reject, a deal that fell through. `tone="quiet"` is a tinted one for AI and stage moves beside a main action. One filled button for each screen or card.
- Not for links or for anything instant. It keeps its height, so its words shrink to fit with large text.
- With Reduce Motion the words and signs change without moving. Screen readers hear one button: busy, then the result.
- Tests run without the moment (`setSuccessHold(0)` in `jest.setup.js`); `action-button.test.tsx` turns it on.
  The dev build's Component gallery (bottom of Today) has one that works and one that fails.

## Charts

One measure and one colour: `LeadsChart` on Today (touch or slide along the bars for a day's figure) and plain bars for
leads by stage. The period picker sits above everything it changes. Words are never in the colour of a bar.

## Checking a change

Type check, lint and Jest in `apps/mobile`; then look at the screen on a phone in light and dark mode
before committing (`docs/mobile/PLAN.md` has the USB setup).
