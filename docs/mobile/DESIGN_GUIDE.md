# EstateOS Mobile: design and motion guide

> **Superseded on 2026-12-15** by the Apple-style design in [`estateos-mobile-design/DESIGN_SPEC.md`](../../estateos-mobile-design/DESIGN_SPEC.md). NativeWind and React Native Reusables were removed. This guide is kept for its history.

The owner's design and motion guide for the app (2026-12-14). Every new or reworked screen follows it.
The first section records how it applies in this repository; the guide itself follows unchanged in
substance.

## How this guide applies here (decisions, 2026-12-14)

- **Styling: NativeWind 4.2.7 with Tailwind CSS 3.4 and React Native Reusables** (owner's choice over keeping
  the earlier StyleSheet design system). Screens move over one at a time; until a screen is migrated it keeps
  using `src/design`. New and reworked screens use `className` with the token classes only.
- **Tokens:** `apps/mobile/src/global.css` is generated from the web's `src/app/globals.css` by
  `node apps/mobile/scripts/build-theme.mjs` (light and dark, chart, series and tile colours, as RGB channels so
  opacity modifiers work). Skia drawings need colour values in JavaScript: take them from
  `@estateos/shared/tokens` (`colors`, `tiles`, `series`), which mirror the same file. Never hard-code a colour.
- **Font:** the web uses the system font (`--font-estate-sans`: Segoe UI, -apple-system), so the app uses the
  phone's system font and loads none.
- **Components:** React Native Reusables live in `src/components/ui`, added from its registry. Its CLI runs
  `npx shadcn@latest`, which was broken on 2026-12-14 (a missing file in shadcn 4.24.1); until that is fixed,
  run `npx shadcn@4.23.1 add --yes https://reactnativereusables.com/r/nativewind/<name>.json` in `apps/mobile`.
  `components.json` maps the aliases to `@/components`, `@/components/ui` and `@/lib/utils`.
- **Motion:** constants in `src/lib/motion.ts`; components in `src/components/motion` (`PressableScale`,
  `CountUp`, `Shimmer`, `Reveal`, `FloatingOrbs`, `Shine`, `PulseDot`). Animated views take `className` through
  `src/lib/nativewind-interop.ts`.
- **Versions:** `victory-native` is pinned to 42.0.1, the last release that works with the
  `@shopify/react-native-skia` version Expo SDK 58 ships (2.14); 43 and later need the renamed `react-native-skia`.
- **Data:** the app reads and changes data only through the EstateOS server (`/api/mobile/*` and the web's own
  endpoints) with the member's Firebase ID token, so every request is authorized on the server. It never reads
  Firebase or SQL Connect directly. "The same Firebase project" means the same sign-in.
- **Screens without server data yet** (deal record and commission, deal values on the pipeline): the owner chose
  to build them with sample data. Sample data appears only in development builds
  (`appConfig().variant === "development"`), is labelled "Sample data" on screen, never ships in staging or
  production builds, and is replaced by real endpoints as soon as the server has them (AGENTS.md: no fake
  backend in shipped code).
- **Onboarding:** the app has no sign-up. The last onboarding step says "Sign in", not "Create your workspace":
  the stores restrict sending people to sign up or pay outside the app, and companies join on the website or by
  invitation.
- **Native packages** (Skia, maps, Lottie, bottom sheet, keyboard controller) need a new development build each
  time one is added; check `npx expo install` picks the SDK's version.

- **Motion follows Emil Kowalski's `animate-expo` standard** (owner's decision, 2026-12-14; the skills from
  github.com/emilkowalski/skills are installed in `~/.claude/skills`; use `animate-expo` for anything that moves
  and `review-animations` to check it). Where this guide's motion sections disagree, the standard wins:
  - **Frequency first.** Tab switches and screens opened all day (Dashboard, Leads, Inbox, Tasks) do not animate:
    no section entrances, no numbers counting up, no ambient light, no auto-advancing or looping decoration.
    Delight is for rare screens (welcome).
  - **Never an entrance on a virtualized list row** (FlashList, SectionList): rows are recycled and would replay it.
  - **Tab bar: the platform's `NativeTabs`**, not a custom bar with a sliding indicator.
  - **Press feedback: 0.97 in 120 ms, ease-out**, as a Reanimated CSS transition (`PressableScale`), no spring,
    one scale everywhere.
  - **Easing:** `EASE_OUT` (0.23, 1, 0.32, 1) for entering and responding, `EASE_IN_OUT` (0.77, 0, 0.175, 1) for
    on-screen movement, linear for constant motion; never ease-in. UI motion stays under 300 ms.
  - **Springs only where a finger lets go**, in Apple's form `{ duration, dampingRatio, velocity }` (`SNAP_BACK`).
  - **Haptics mark commits** (a step, a snap, a success, a menu opening), never a plain tap or a tab switch.
  - Data (KPIs, the donut, bars) is shown at its value. The chart draws in (300 ms) only after the person changes
    the period, to show the change. Constants: `src/lib/motion.ts`.

---

## Product

EstateOS is the real estate CRM for UAE agencies. The web app is at https://estateos-staging--estateos-staging.us-east4.hosted.app/.
The mobile app must look and feel like the web app (same brand, same tokens, same card style), but be more interactive and tactile, at the level of polish of apps like Careem, Noom and Amazon.

Mobile scope (build these):
- Dashboard: new leads, deals won, tasks due, 30-day performance chart, lead sources by channel
- Leads: list with source tags (WhatsApp, Meta Lead Ad, Website form, Email), lead detail, lead score, next action
- Assign: round-robin view with agent status (Available, Assigned, Away)
- Inbox: unified conversations (WhatsApp, email), chat thread, book a viewing from chat
- Pipeline: kanban with columns Contacted, Viewing, Negotiation, Won, values in AED
- Deal record: lead, listing, viewing, payment plan, status, commission, all in one record
- Listings: developers, projects, units, map view
- Tasks: overdue, today, upcoming, follow-ups
- AI Copilot: chat plus voice mode ("Talk to your CRM"), lead score and next actions
- Notifications, profile, sign in, forgot password

Web only (do not build on mobile): website and landing page builder, workflow and automation builder (mobile may show the list of automations and their status, read only), security and role administration, Content Studio editing.

## Stack

- Expo (latest SDK), Expo Router for navigation, TypeScript
- Styling: NativeWind (or Uniwind) with shadcn-style tokens
- Components: React Native Reusables (https://reactnativereusables.com), added through its CLI, so component code lives in `components/ui` and we own it
- Motion: react-native-reanimated (latest) and react-native-gesture-handler
- Graphics and charts: @shopify/react-native-skia, victory-native (Skia-based charts)
- Lists: @shopify/flash-list
- Sheets: @gorhom/bottom-sheet
- Native feel: expo-haptics, expo-blur, expo-linear-gradient, expo-image
- Illustrations: lottie-react-native (success states, empty states)
- Maps: react-native-maps
- Backend: the same Firebase project as the web app (here: the same sign-in; data goes through the EstateOS server, see above)

Do not add a second UI kit (no Paper, Tamagui, UI Kitten) next to React Native Reusables.

## Design tokens

Copy the CSS variables from the web app's `globals.css` (`--background`, `--foreground`, `--card`, `--card-foreground`, `--primary`, `--primary-foreground`, `--muted`, `--muted-foreground`, `--accent`, `--border`, `--ring`, `--radius`, and the chart colours) into the NativeWind theme, for light and dark. Use the same font as the web app.
Never hard-code a colour in a screen. Always use the token classes (`bg-background`, `text-muted-foreground`, `border-border` and so on).

Layout rules:
- 16 px screen padding, 12 px gap between cards, card radius = `--radius`
- Cards: `bg-card`, 1 px `border-border`, soft shadow on iOS and elevation 1 to 2 on Android
- Money always as `AED 1,250,000` with tabular numbers
- Every screen has a loading skeleton, an empty state and an error state

## Motion principles

- Default spring: `withSpring(value, { damping: 18, stiffness: 180 })`. Default timing: 200 to 250 ms, ease out.
- Screen content enters with staggered `FadeInDown.springify()`, delay `index * 40ms`, capped at 8 items.
- Every Pressable scales to 0.97 on press in, with a spring back. Wrap this in one shared `PressableScale` component.
- Haptics: `selectionAsync` for tabs, chips and toggles; `impactAsync(Light)` for drag pick-up and drop; `notificationAsync(Success)` for a deal won, a task done or a lead assigned.
- Animate only transform and opacity on the UI thread. Never animate layout width or height in JS.
- Respect Reduce Motion: use `useReducedMotion()` and swap springs for simple fades when it is on.
- Skeletons use a shimmer (Skia or Linear Gradient), never a spinner, for content areas.

## Animations by screen

### Onboarding (first launch)
- Four-step carousel that mirrors the web "How it works": Capture, Assign, Engage, Close.
- Each step shows a live mock panel that animates in: enquiries sliding in with source tags; agent avatars rotating through round-robin; chat bubbles typing in; a deal card moving across kanban columns.
- Parallax between the illustration and the text, an animated pagination dot that stretches to the active page, and a button that morphs from "Next" into "Sign in" on the last step (see the decisions above).

### Dashboard
- KPI cards: numbers count up from 0 on first load and on pull to refresh.
- 30-day performance chart: the line draws from left to right (Skia path `end` from 0 to 1); press and drag to scrub with a tooltip and selection haptic.
- Lead sources by channel: bars or donut segments grow in with a stagger.
- Header collapses on scroll: large title shrinks into the nav bar, with a blur background (expo-blur).
- Custom pull to refresh with the EstateOS mark spinning.

### Leads
- List enters with stagger. A new lead arriving in real time slides in at the top with a brief highlight pulse in the primary colour.
- Swipe right: Call and WhatsApp. Swipe left: Assign and Archive. Icons scale in as the swipe passes the threshold, with a haptic at the threshold.
- Source filter chips: the selected chip background slides between chips (shared animated indicator).
- Lead score ring animates from 0 to the score on the detail screen.
- Lead card to lead detail: shared element transition on avatar and name if stable in the current Reanimated version; otherwise a zoom and fade transition.

### Assign (round robin)
- Agent avatars in a row; the "next up" ring rotates to the next agent when a lead is assigned.
- Status dots: Available pulses softly, Away is static and grey.
- Assign confirmation: checkmark Lottie and success haptic.

### Inbox and chat
- Conversation list with unread badges that pop in with a spring.
- Chat bubbles spring up from the composer; typing indicator with three bouncing dots.
- Keyboard-aware composer (react-native-keyboard-controller) that moves with the keyboard, not after it.
- "Book a viewing" opens a bottom sheet with date and time pickers; the booked viewing appears in the thread as a card that expands.

### Pipeline (kanban)
- Columns page horizontally with snapping; column headers show count and AED total.
- Long press a deal card: it lifts (scale 1.04, stronger shadow, light haptic) and can be dragged to another column; the target column highlights.
- On drop, the AED totals of both columns count to their new values.
- Dropping into Won: confetti burst (Skia or Lottie) and success haptic.

### Deal record
- Progress stepper (lead, listing, viewing, payment plan, won) fills step by step on open.
- Sections are collapsible with smooth height animation (Reanimated layout transitions).
- Commission figure counts up.

### Listings and map
- Unit cards with an image carousel and pagination dots; image scale parallax while scrolling.
- Map view: markers drop in with a small bounce; tapping a marker opens a bottom sheet with the unit, which snaps to 25%, 50% and 90%.
- List and map toggle animates with a sliding segmented control.

### Tasks
- Checkbox draws its check (Skia path), the title gets an animated strike-through, then the row collapses out of the list with a layout animation.
- Overdue count badge shakes once when the screen opens if there are overdue tasks.
- Swipe to complete and swipe to snooze.

### AI Copilot
- Voice mode: a glowing orb (Skia shader or radial gradient) that reacts to microphone level; it breathes slowly when idle.
- Answers stream in word by word; suggestion chips fade in after the answer finishes.
- "Next actions" appear as cards that can be tapped to run (call, send WhatsApp template, create task).

### App-wide
- Tab bar: animated indicator that slides between tabs, icon scales on select, selection haptic.
- Floating "+" button that expands into quick actions (New lead, New task, Log call, Book viewing) with a staggered fan-out.
- Toasts slide down from the top and can be swiped away.
- Light and dark mode follow the system setting, with an animated switch in profile.
- Empty states use a small Lottie illustration and one clear action.

## Working rules

- Before building a screen, check React Native Reusables for an existing component and add it from its registry rather than writing one from scratch.
- Put shared motion helpers in `src/lib/motion.ts` (springs, durations, stagger) and `src/components/motion/` (PressableScale, CountUp, Shimmer, AnimatedNumber).
- Build each screen against the server's real data; sample data only as described in the decisions above.
- Test every screen on a real iPhone and a real Android phone through a development build, in light and dark mode, and with Reduce Motion on.
- Keep animations at 60 fps: no heavy work in `useAnimatedStyle`, use FlashList for any list longer than 20 items.

## Reference links

- React Native Reusables: https://reactnativereusables.com
- NativeWind: https://www.nativewind.dev
- Uniwind: https://uniwind.dev
- gluestack-ui and patterns: https://gluestack.io and https://gluestack.io/patterns
- Expo docs: https://docs.expo.dev
- Expo Router: https://docs.expo.dev/router/introduction
- Reanimated: https://docs.swmansion.com/react-native-reanimated
- Gesture Handler: https://docs.swmansion.com/react-native-gesture-handler
- React Native Skia: https://shopify.github.io/react-native-skia
- Victory Native charts: https://nearform.com/open-source/victory-native
- FlashList: https://shopify.github.io/flash-list
- Bottom Sheet: https://gorhom.dev/react-native-bottom-sheet
- Keyboard Controller: https://kirillzyusko.github.io/react-native-keyboard-controller
- Lottie for React Native: https://github.com/lottie-react-native/lottie-react-native
- Moti: https://moti.fyi
- React Native Directory: https://reactnative.directory
