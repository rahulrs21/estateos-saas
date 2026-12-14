# EstateOS Mobile App

A native iOS and Android app for agents in the field. For the plan, the decisions made, progress and what comes next, see [mobile/PLAN.md](mobile/PLAN.md). It is built with Expo (SDK 58) and React Native, and talks to the same EstateOS server, permissions and tenant rules as the web.

## Status

| Phase | Scope | State |
|---|---|---|
| M0 | Foundation: `apps/mobile`, `packages/shared`, purity guard, app variants, tokens | Done |
| M1 | Server accepts Firebase ID tokens (`Authorization: Bearer`) next to session cookies; public `/api/mobile/config` | Done |
| M2 | App shell: design system, sign-in, company switcher, tabs, API client | Done (verified on an Android phone) |
| M3 | Leads and pipeline: list, lead screen, stages, notes, create and edit, follow-ups, assignment, Home leads card | Done |
| M4 | Inbox (WhatsApp and email) | Done: list, conversation, replies, read marks, assignment, status, notes, lead link, WhatsApp templates and files |
| M5 | Tasks and push notifications (FCM through firebase-admin), including device registration | Done in code: Tasks tab, Notifications screen, device registration and push; iPhone push needs an APNs key |
| M6 | AI Copilot: chat, then voice after a spike | Done in code: chat and live voice; voice not yet tried with the speech services |
| M7 | Hardening, store listings, TestFlight and Play internal testing | In progress: icons and splash, crash reports, app lock, accessibility and performance pass |

## Layout

```
estateos/                  the Next.js web app (repo root, unchanged)
├─ apps/mobile/            Expo app: own package.json, lockfile and node_modules
│  ├─ app.config.ts        variants (development, staging, production)
│  ├─ eas.json             EAS build profiles, one per variant
│  ├─ metro.config.js      lets Metro bundle packages/shared and the web files it re-exports
│  └─ src/
│     ├─ app/              Expo Router screens (routes only)
│     ├─ design/           theme and, from M2, UI primitives
│     └─ lib/              app-config and helpers
└─ packages/shared/        @estateos/shared: pure TypeScript for both apps
   └─ src/{leads,inbox,ai,notifications,tokens}.ts
```

The mobile app is **not** an npm workspace of the root package. Its own `node_modules` keeps React Native's dependencies apart from Next.js's. The root `tsconfig.json` and `eslint.config.mjs` exclude `apps/`.

## Sharing code with the web

`packages/shared/src/*.ts` re-export pure files from `src/modules/...` (for example `leads/types.ts`, `leads/status.ts` and `inbox/model.ts`). Nothing is copied, so the web and the app cannot drift apart.

Import them in the app as `@estateos/shared/<module>`, for example `import { leadStatusLabels } from "@estateos/shared/leads"`.

`scripts/check-shared-purity.mjs` runs in `npm test` (as `test:shared`). It follows every import from the shared entry points, type-only imports included, and fails when a reached file:

- imports any package other than `zod` (such as `react`, `next/*`, `server-only`, `node:*` or `firebase*`),
- uses the `@/` alias, which points at a different folder in each app,
- is a `.tsx` or `.jsx` file, or
- reads `window`, `document`, `localStorage`, `sessionStorage` or `navigator`.

To share another file, first make sure it only uses relative imports and plain TypeScript. Re-export it from the right `packages/shared/src/*.ts`, then run `npm run test:shared`. When a web file mixes UI and logic, move the logic into its own `.ts` file and re-export it from the old place. `leads/status.ts`, re-exported by `components/lead-ui.tsx`, is an example.

Metro resolves packages imported by shared files from `apps/mobile/node_modules`, so the app bundles one copy of `zod`, at its own version.

## The app shell (M2)

**Screens**
- Sign in, and Reset password.
- Home: a Dubai-time greeting, plus today's unread conversations, conversations assigned to you, and open tasks. From M3, a Leads section: new leads today and overdue follow-ups, each opening the Leads tab with that filter on.
- Account: profile, company, build details and sign out.
- A company switcher sheet.
- Blocking screens: no company yet, choose a company, workspace did not load, and update required.

Inbox and Tasks join the native tab bar as they ship (M4 and M5), so no tab opens a placeholder.

## Leads (M3)

**Screens**
- Leads tab: search (name, email or phone), filter chips (Mine, Today, Overdue, and each pipeline stage), the total, pull-to-refresh, infinite scroll (25 per page), skeleton rows, and empty and error states. Rows show the stage colour, High and Urgent priority, overdue or due-today follow-ups, and the assignee.
- Lead screen: the header with the stage, quick actions (Call, WhatsApp, Email, Note), the next follow-up, the enquiry message, requirements, contact, lead details, follow-ups and the activity timeline (latest 25).
- Change stage: a native sheet. The screen updates at once and goes back, with a message, if the server refuses.
- Add note: a modal with the web's 4,000-character limit.
- New lead (the + on the Leads tab) and Edit (on the lead screen): one form with the web's fields and rules. Quick chips for buy/rent/invest, property type, bedrooms, priority and existing campaigns; pickers for source, branch and agent; a first follow-up from Dubai-time presets (later today, tomorrow, in 3 days, next week) and a first note when creating. Errors show on their fields, and leaving with unsaved changes asks first. Agents (and managers editing) save leads as their own, as on the web.
- Follow-ups on the lead screen: pending ones have a round button that completes them at once (and comes back, with the reason, if the server refuses); overdue and due-today ones are marked. "Schedule a follow-up" opens a form with a title, quick times (later today, tomorrow, in 3 days, next week) and a custom day (next 30) and half-hour time from 7 AM to 10 PM, all in Dubai time and checked with the web's `createFollowUpSchema`. It uses `POST /api/leads/[leadId]/follow-ups` (adds, never replaces) and `POST .../follow-ups/[followUpId]/complete`, as on the web.
- Assign lead (owners, admins and managers): tap "Assigned to" on the lead screen. Pick an agent or Unassigned, give a reason (default "Manual assignment"), and, on a closed lead, owners and admins can turn on the explicit override. Uses `PATCH /api/leads/[leadId]/assignment` and the shared `leadAssignmentInputSchema`. Agents see the assignee only; the lead response carries the agent list only for members who manage assignments.
- Toasts confirm changes ("Moved to Qualified", "Note added").

**Server**

| Endpoint | Returns |
|---|---|
| `GET /api/mobile/leads` | One page of leads plus filter choices, built by `toMobileLeadList()` from the web list's `getLeadsPageData()`. Same filters and validation as the web (`search`, `status`, `assignedMembershipId`, `followUp`, `sort`, `page`, `pageSize` of 10, 25 or 50); the date range defaults to all time. |
| `GET /api/mobile/leads/[leadId]` | One lead, built by `toMobileLeadDetail()` from the web's `getLeadDetailData()`. Timeline entries carry the web's titles and descriptions. |
| `GET /api/mobile/lead-form` (`?leadId=` to edit) | The form's choices (sources, branches, agents, campaigns) and the lead's values, built by `toMobileLeadForm()` from the web's `getLeadFormData()`. |

The shapes and their zod schemas live in `src/modules/mobile/leads.ts` and `lead-form.ts` (shared with the app). `leadFormRequest()` builds the save request exactly like the web's form and checks it with the web's `createLeadSchema` and `updateLeadSchema` before it is sent to `POST /api/leads` or `PATCH /api/leads/[leadId]`. Contact notes and other fields the app does not show stay on the server. Changes go through the web's own endpoints (`/api/leads/[leadId]/stage`, `/status` and `/notes`) with the `x-estateos-organization` check.

**Shared rules**
- `leads/stage-options.ts`: which stages a lead can move to, and through which endpoint. The web's pipeline control and the app both use it.
- `leads/activity.ts`: timeline titles, actors and descriptions, used by the web's lead page and the mobile endpoint.
- `leads/assignment.ts`: who may reassign a lead and who may override a closed one, used by the web's assignment form and the app.
- `leads/normalization.ts` (`normalizePhone`): WhatsApp links get the same international number the server stores; local numbers with no known country get no WhatsApp link.

Each response carries `companyId`. If it differs from the company the app shows (the active company changed on the web or another phone), the app reloads `/api/me` instead of showing the other company's leads.

| Concern | Where | Notes |
|---|---|---|
| Sign-in | `src/auth/firebase.ts`, `src/auth/session.tsx` | React Native Firebase keeps the sign-in in the platform's secure storage. Unverified emails are signed out with an explanation. Signing out clears every cached query. |
| Sign-in rules and messages | `src/auth/policy.ts` | Messages never reveal whether an account exists, and the reset screen always says "if an account uses…". |
| API client | `src/api/client.ts` | Sends the ID token only to `<apiUrl>/api/...`. On a 401 it retries once with a forced refresh; if that also fails, the session ends. Requests time out after 20 seconds. Every response is checked against the shared zod schemas (`@estateos/shared/mobile`). |
| Data | `src/api/queries.ts` | TanStack Query. Keys are `["me", uid]` and `[companyId, ...]`, so switching company drops the previous company's cache. Queries refetch when the app returns to the foreground and pause while offline. |
| Who am I | `GET /api/me` | Returns the person, their active companies, and the active one, using the web's `resolveCompanyWorkspace` rules. |
| Update gate | `src/app/_layout.tsx` | Builds older than `MOBILE_MIN_SUPPORTED_VERSION` show "Update EstateOS". A failed policy request never blocks the app. |
| Design system | `src/design/` | Text, Button, TextField, ListSection/ListRow, Badge, Avatar, Skeleton, Empty/Error/Blocking states, OfflineBanner, and Icon (SF Symbols on iOS, Material Symbols on Android). All components follow Dynamic Type (capped at 1.6x), have 44 pt or larger targets, carry screen-reader labels, and use start/end spacing. |
| Visual language | `src/design/glass.tsx`, `gradient.tsx`, `native-visuals.ts`, `theme.ts` (`materials`, `shape`, `elevation`) | Apple-style glass: `GlassSurface` uses Liquid Glass on iOS 26 (`expo-glass-effect`), a blur plus a light tint on earlier iOS (`expo-blur`), and a translucent tint elsewhere, always with a bright top rim and a soft shadow (the technique GlassyUI documents, written for this app rather than copied). Screens sit on a cool canvas with a soft brand "aurora" gradient behind the large title (`Aurora`, `expo-linear-gradient`). Primary buttons, chips, quick actions and the team's chat bubbles carry the brand gradient; avatars get a name-keyed gradient; lists are raised cards with continuous corners. Brand colours stay the web's shared tokens; `materials` only adds glass, depth and gradients. |

Deferred: the biometric app lock moves to M7 (hardening). Toasts shipped with the Leads screens (M3).

## Inbox (M4)

**Screens**
- Inbox tab (with the unread count as its badge): All, Unread, Mine and Unassigned (with counts), search, infinite scroll by cursor, pull-to-refresh, and empty and error states. Rows show the channel, unread count, latest message, assignee and linked lead. The list checks for new messages every 30 seconds until push arrives in M5.
- Conversation: the thread, newest at the bottom with Dubai day labels, older messages loaded on scroll, and a check for new messages every 10 seconds. The header shows the channel, number or address, status, assignee, the linked lead (tap to open it) and the ad the customer came from. Opening a conversation marks it read, as on the web.
- Message box: Send goes through the web's own Send (`POST /api/inbox/conversations/[id]/replies/send-now`): the reply is drafted, checked and sent, or goes for approval when the company requires it, and the outcome is shown in the web's words. The box is closed, with the reason, when the customer opted out, when the channel cannot send, or when WhatsApp's 24-hour window has closed (then it offers "Choose a template"). Unsent replies are counted and handled on the web.
- WhatsApp templates (real WhatsApp conversations on a connected channel; the template button beside the message box, or "Choose a template" once the 24-hour window has closed): the channel's approved templates (`GET .../templates`, read from Meta by the server and rate-limited, so kept for five minutes), then one field per blank with quick fills (customer name, first name, your name, company; never a phone number as a name), a live preview of exactly what the customer receives, and Send (or Send for approval) through the same send-now endpoint with `template`. Blanks are checked with the shared `inbox/whatsapp-templates.ts` rules before sending, and again by the server, which reads the template from Meta again. Templates with a photo, video or document header need a file and stay on the web for now; rejected or unsupported ones are listed with the reason.
- Details (top right of a conversation): the customer, status (only the moves the current status allows, `STATUS_ACTIONS`), priority, and assignment: owners, admins and managers pick any member or Unassigned (`GET /api/inbox/assignees`); agents get "Assign to me", also shown in the conversation header. Changes use the web's `POST .../state` and `.../assign` with the conversation's `revision`, so a change made meanwhile by someone else is refused and the conversation reloads.
- Customer (in Details): the linked lead (tap to open it), "Link to a lead" (search the leads the member can access; `POST .../link` with the web's wording about whether the sender's number or email is on the record), "Create a lead from this conversation" for WhatsApp and email (the lead form, prefilled from the conversation through `GET /api/mobile/lead-form?fromConversationId=`; the server links the new lead and gives it the conversation's source), and Unlink.
- Internal notes (in Details): add one (4,000 characters, `POST .../notes`) and read the latest 50, newest first. Notes are never sent to the customer.
- Files: received photos show in the conversation (fetched with the member's sign-in through the authorized attachment route, `?inline=1`, and kept in memory only) and open full screen; documents, videos and voice notes download into the app's cache and open in the phone's own viewer (`File.preview`), with "Open" on a photo doing the same. Files that never arrived say why (`mediaError`). The paperclip (real WhatsApp conversations within the 24-hour window, the web's `mediaAllowed`) attaches one JPEG or PNG photo, MP4 video, or PDF, Word, Excel or PowerPoint document from the system file picker; WhatsApp's limits are checked on the phone with the shared `inbox/outbound-media.ts`, the typed text becomes the caption, and the raw file goes to the web's `POST .../replies/media` (`x-file-name`, `x-caption`, `x-send: 1`), which checks the content again and sends it or sends it for approval. All of this uses `expo-file-system`, which ships with Expo, so it needs no new build. Formatted email stays on the web; taking a photo with the camera needs `expo-image-picker` and a new build.

**Server**

| Endpoint | Returns |
|---|---|
| `GET /api/mobile/inbox` | One page of conversations, built by `toMobileInboxList()` from the web's `listConversations()` (`view`, `channel`, `search`, `cursor`, `includeSimulated`). |
| `GET /api/mobile/inbox/[conversationId]` | The conversation, its permissions and the message box's rules, from the web's `getConversation()` and `listReplies()`. |
| `GET /api/mobile/inbox/[conversationId]/messages` | Up to 30 messages, oldest first, with a cursor to earlier ones, from `listMessages()`. Text removed under retention rules and storage paths never leave the server. |

These reads run as the signed-in member, so the database applies the inbox visibility rule. Shapes and schemas are in `src/modules/mobile/inbox.ts`.

**Trying it locally:** development builds ask for the developer-simulator conversations (`includeSimulated=1`), which the server includes only where developer tools are on. Create them with the simulator in the web inbox; replies to them are delivered to the simulated conversation only.

## Tasks (M5)

- Tasks tab (badge: overdue count): the member's pending lead follow-ups and work tasks, and the team queue (unassigned work tasks) for owners, admins and managers, grouped as on the web (Overdue, Due today, Next 7 days, Later; `classifyDue`, Dubai calendar days, shared through `@estateos/shared/tasks`). Filters: All, Follow-ups, Work tasks, Team queue. Each row shows what the task is about, when it is due ("Today, 3:00 PM · in 1 h") and whether a workflow created it; the round button completes it at once (and puts it back, with the reason, if the server refuses), and the rest opens the lead.
- `GET /api/mobile/tasks`: built by `toMobileTasks()` (`src/modules/mobile/tasks.ts`) from the web's own `listMyTasks()`, which runs as the member, so the database decides what each one sees. Completing uses the web's endpoints: `POST /api/leads/[leadId]/follow-ups/[followUpId]/complete` and `POST /api/tasks/work/[taskId]/complete`.
- Home's "Open tasks" comes from the same list and opens the Tasks tab.

## Push notifications (M5)

**What a push carries.** Only a fixed title for the kind of notification ("A lead was assigned to you", `PUSH_TITLES` in `src/modules/mobile/notifications.ts`), "Open EstateOS to see it.", and IDs (`notificationId`, `organizationId`, `type`, `leadId`). No customer name or message text goes to Google or the lock screen. Tapping one opens the lead, the inbox or the Notifications screen; the record loads through the normal authorized endpoints. A push for another company says so instead of opening.

**Source.** Push delivers the existing `InAppNotification` rows, which the server writes in the same transaction as the change (lead and conversation assignment, approvals, workflows, lead ads, AI calls). There is no second notification path. Members get their own (`MEMBER`); `ADMIN` notifications go to every active owner and administrator.

**Phones.** `MobileDevice` (schema `dataconnect/schema/mobile.gql`): one row per phone, keyed by an id the server derives from the FCM token (`deviceId()`), for one member of one company. `POST /api/mobile/devices` registers (`RegisterMobileDevice`, as the member: the membership comes from the signed-in identity, and registering again anywhere moves the one row); `DELETE /api/mobile/devices` removes it on sign-out (`UnregisterMobileDevice`, only the registration's own member). The token is read only by the server-only worker operations.

**Delivery.** A step in the automation worker tick (`deliverPushNotifications()` in `src/modules/mobile/server/push.ts`; locally `dev:local` ticks every 5 seconds; in staging the tick needs the Cloud Scheduler job described in AUTOMATION_OPERATIONS.md, not provisioned yet). It reads unpushed notifications from the last 15 minutes (`PendingPushNotifications`), marks them as handed over before sending (`InAppNotification.pushedAt`: a push is a hint, sent at most once), sends through firebase-admin messaging, and removes phones FCM reports as unregistered. The rules are in `src/modules/mobile/push-delivery.ts`, tested without Firebase.

**App.** `@react-native-firebase/messaging` (with its config plugin; Android declares `POST_NOTIFICATIONS`, iOS `remote-notification` and `aps-environment`). It loads only in builds that contain it (`features/push/messaging.ts`). Permission is asked only when the person taps "Turn on" on Home's card, never at launch; once allowed, the phone registers for the active company, again when FCM replaces the token or the company changes, and is removed on sign-out. Messages that arrive while the app is open show a toast and refresh the company's data.

**Notifications screen.** The bell on Home (with the unread count) opens the web bell's own list (`GET /api/lead-distribution/notifications`), newest first; tapping one marks it read and opens its lead or the inbox; "Read all" uses `.../read-all`.

**iPhones** need an APNs authentication key uploaded to the Firebase project (Apple Developer account, owner action) before FCM can deliver to them.

## AI Copilot (M6)

- **Where:** "Ask AI" on Home opens the Copilot; the clock icon opens the member's own past conversations (private to them, as on the web), and the pencil starts a new one.
- **Chat:** the web Copilot's own endpoint, `POST /api/ai/chat`, streamed as newline-delimited JSON and read as it arrives through Expo's native fetch (`api.stream()` in `src/api/client.ts`: the same sign-in, path and 401-retry rules as other requests, and Stop really cancels). Each line is checked with the shared schemas in `src/modules/mobile/copilot.ts`; unexpected lines are skipped. The answer shows its tool progress ("Searching leads"), the text as it is written, and record cards (a lead card opens the lead; property, listing and project cards say "On the web"). As on the web, a stopped, failed or cut-off answer is marked as not saved, and a retryable failure offers Try again.
- **Answers** are rendered natively from the web's own safe Markdown subset (`@estateos/shared/ai`'s `parseMarkdown`): headings, paragraphs, lists, bold, code, tables and quotes; lead links open in the app, https links in the browser, other links stay text.
- **Server rules are unchanged:** every question runs as the member with their role and record permissions, the Copilot only reads, and allowances and rate limits apply; the welcome screen shows the questions left this month (`GET /api/ai/status`). When the Copilot is off for the environment, the screen says so.
- **Voice:** live voice mode, as on the web: the Copilot's send button becomes a microphone when the box is empty and the server has voice set up (`/api/ai/status` `voice.enabled`). The phone streams 16 kHz PCM to Deepgram Flux and plays ElevenLabs' 24 kHz speech with `react-native-audio-api` (microphone only; no background audio or foreground service), using the web's turn rules shared through `@estateos/shared/ai`, short-lived tokens from `/api/voice/*`, and `POST /api/ai/chat` with `mode: "voice"`. Leaving the app ends the session. Development builds keep the Voice check (Account → Developer), which tests the microphone and speaker without the speech services. See [mobile/PLAN.md](mobile/PLAN.md).
- `tests/mobile-copilot.test.ts` reads the web's real `encodeEvent()` output (including lines split across chunks) and fails to compile if the web's event or card types stop fitting the app's schemas.

## Hardening (M7)

### Icons and splash

The app icons and splash image are built from the web's EstateOS mark (`src/app/icon.svg`: three white bars on brand teal) by `apps/mobile/scripts/build-icons.mjs` (run `node apps/mobile/scripts/build-icons.mjs` at the repo root; it uses the web's `sharp`). It writes the full-bleed `icon.png`, the Android adaptive layers (bars at 72% so they stay inside the safe circle, plus a monochrome layer for themed icons), the rounded splash mark, and the bars layer of the iOS 26 Liquid Glass icon (`assets/expo.icon`, brand teal as its automatic gradient).

### Crash reports

Firebase Crashlytics (`@react-native-firebase/crashlytics`, settings in `apps/mobile/firebase.json`) reports native crashes and unhandled JavaScript errors to the variant's Firebase project, development builds included so crashes during phone testing are visible. A screen that fails to render shows "Something went wrong" with Try again (Expo Router's `ErrorBoundary` in the root layout) and is reported through `src/lib/crash-reporting.ts`. Reports carry the error, its stack, the device model and OS, and the app variant; never the member's name, email, company or customer data. Play's Data safety form and Apple's privacy details must list crash logs and diagnostics.

### App lock

Account → Security → App lock (off by default). When on, EstateOS asks for Face ID, a fingerprint or the phone's screen lock (`expo-local-authentication`, device passcode allowed) when it opens on a restored sign-in and when it returns after more than a minute in the background, and covers its screen in the app switcher. Turning it on needs a successful check first. The choice is stored on the phone (`app-settings.json` in the app's documents) for the Firebase user who made it, so another person signing in starts without it; a password typed just now is not asked again. The locked screen offers Sign out. The check happens on the phone; EstateOS never receives biometrics. Rules: `src/features/lock/lock-rules.ts`.

### Accessibility and performance

- **Text size:** all text follows the phone's setting up to 200% (`maxFontSizeMultiplier={2}` in `Text` and `TextField`); a few large numbers and composers keep lower caps so layouts hold.
- **Contrast:** `src/design/contrast.test.ts` checks every text and surface pair in light and dark mode against WCAG's 4.5:1. The brand gradient's light end was deepened (`#0b866b` to `#065f4f`) so white button text passes. Known gap: the light amber tile is 4.48:1; it is the web's `--tile-amber-fg` token, to be changed there first.
- **Screen readers:** buttons have roles and names; list rows read as one element, except that a row's `control` (a switch) stays separately reachable; confirmations are announced; headings are marked.
- **Motion and transparency:** animations respect Reduce Motion; glass surfaces turn solid with Reduce Transparency (iOS).
- **Performance:** long lists use FlashList. Screens poll the server on a timer only while they are showing (`useIsFocused`), since tabs stay loaded; data refreshes when the app or the screen comes back. The Android bundle is 4.6 MB of Hermes bytecode.

### Welcome screen

`src/app/welcome.tsx` is the app's version of the website's landing page (`src/modules/marketing/components/landing`): the same headline ("Your agency, connected."), four of its messages as swipeable cards, **Sign in**, and **Learn more about EstateOS**, which opens the website (the origin of the API address) in the in-app browser. It is the first screen of the signed-out group in `src/app/_layout.tsx`, so it shows on first launch and after signing out (with the sign-out reason, if any); the EstateOS mark on the sign-in form leads back to it, as the website's logo leads to its landing page. There is no sign-up in the app: companies join on the website or by invitation (store rules on steering people to sign up or pay outside the app). `src/design/brand-mark.tsx` draws the EstateOS mark from the web's `icon.svg` grid.

### Dashboard and the NativeWind design system

The design rules for every screen are in [mobile/DESIGN_GUIDE.md](mobile/DESIGN_GUIDE.md): NativeWind with the web's tokens (generated into `src/global.css` by `scripts/build-theme.mjs`), React Native Reusables in `src/components/ui`, and the motion principles. Screens move over one at a time; the first is the **Dashboard** tab (formerly Home).

- **Data:** `GET /api/mobile/dashboard?range=today|7d|30d|90d|1y` returns the web dashboard's own figures (`loadDashboard` in `src/modules/dashboard/server/dashboard-data.ts`, with its role rules) in the shape `src/modules/mobile/dashboard.ts` checks; each section fails on its own. Tests: `tests/mobile-dashboard.test.ts`.
- **Screen:** the web's greeting banner (its Unsplash photos, bundled in `assets/images/banner`, cross-fading with a slow drift), KPI cards (new leads, won, tasks due in 7 days, in negotiation) that count up with bars that fill, the 30-day lead performance chart (victory-native on Skia: the line draws in, press and drag to scrub with a tooltip and a tick per day, period tabs with a sliding indicator, the web's four summary figures), lead sources as an animated donut with growing bars, recent activity and recent leads. The hero gives way to a compact blurred bar on scroll, and the EstateOS mark spins while refreshing.

### App-wide interactions

- **Tab bar:** Expo Router's JavaScript tabs (`expo-router/js-tabs`) with the app's own bar (`src/components/navigation/app-tab-bar.tsx`): a pill slides to the selected tab, its icon grows, a selection tick on each switch, and the Inbox (unread) and Tasks (overdue) badges pop in. This replaced the platform's native tab bar, which cannot animate an indicator.
- **Floating +** (`quick-actions.tsx`): on the tabs' own screens (hidden on a lead or conversation opened from them); it turns into a ×, dims the screen and fans out New lead, Talk to your CRM (opens the Copilot in voice mode, `?voice=1`) and Ask AI. Only actions the phone can really do: there is no endpoint yet to create a task, log a call or book a viewing from here.
- **Swipe actions** (`src/components/motion/swipe-row.tsx`, Gesture Handler's `ReanimatedSwipeable`): on a lead, swipe right for Call and WhatsApp, left for Assign (owners, admins, managers) and Archive (owners and admins, after a confirmation, through the web's `POST /api/leads/[id]/archive`); on a task, swipe right to complete with a success tick. The buttons scale in, with a tick when fully open; screen readers get the same actions on the row.
- **Bottom sheets:** `@gorhom/bottom-sheet` (JavaScript only, provider in the root layout); the dashboard's period opens one.
- **Messages** slide down with a spring and can be swiped up or sideways to dismiss.
- **Appearance:** Account → Appearance (System, Light, Dark) with a sliding segmented control; stored on the phone (`appearance.json`) and applied with `Appearance.setColorScheme`, so every screen and NativeWind follow it.
- **Under Jest,** Gesture Handler is replaced by a small stand-in in `jest.setup.js` (its real module starts native bindings that fail there).

### Motion

`src/design/motion.tsx` holds the app's motion, used on the welcome screen and Home: `Reveal` (sections rise in, staggered, the first time they appear), `PressScale` (a spring and a light haptic on press), `CountUp` (numbers count up), `FloatingOrbs` (soft light drifting behind hero areas, like the website's moving sky), `Shine` (a light sweep across the main button) and `PulseDot` ("live" and "needs attention"). Everything is still with Reduce Motion on, nothing delays what a person can do, and decorative pieces are hidden from screen readers. The welcome screen adds the website's word-by-word headline, a live preview of sample notifications and cards that scale as they scroll and move on by themselves; Home has a deep brand header band with the Today card overlapping it. Leads, Inbox and Tasks use the same band (`src/design/brand-header.tsx`, colours in `src/design/brand.ts`) with a solid white search bar and glass filter chips that turn white when selected (`tone="onBrand"` on `SearchField`, `FilterChip` and `IconButton`); Tasks adds overdue, today and this-week counts. Lead, conversation and task rows spring when pressed and the first eight slide in one after another; conversations carry their channel's colour.

### UI flows (Maestro)

`apps/mobile/.maestro/` drives the real app on a phone: `01-sign-in` (a wrong password is refused, then sign-in reaches Home), `02-leads` (a new test lead: create, note, schedule and complete a follow-up, change stage, find it in the list), `03-inbox` (filters, open a conversation and its Details; sends nothing), `04-tasks` (filters) and `05-account` (security and app details, then sign out). They run in that order and stop at the first failure.

- **Run:** install the Maestro CLI, then in `apps/mobile`, with the phone on USB, `npm run dev:local` and `npm run mobile:start:usb` running: `maestro test .maestro -e MAESTRO_EMAIL=<test account> -e MAESTRO_PASSWORD=<its password>`. The account's details are never stored in files.
- **The test account:** an email-and-password member of a test company in the development project, with the app lock off (Maestro cannot pass a fingerprint check). The flows write to the local development database only.
- **Other builds:** `-e APP_ID=com.estateos.app.staging -e SCHEME=estateos-staging` (no Metro step for non-development builds).
- **How they find things:** visible text and accessibility labels, stable IDs where text repeats (`field-<label>` on every text field, `lead-row`, `conversation-row`), and links (`estateos-dev://leads`) to switch tabs, since tab names also appear on Home.

## Firebase setup for device builds

Each variant signs in against its own Firebase project, and the app needs that project's config files. Do this once per variant in the Firebase console (Project settings, then Your apps, then Add app):

| Variant | Firebase project | Android package / iOS bundle ID | Save the files to |
|---|---|---|---|
| development | `estateos-development-f8c93` (the one `npm run dev` uses) | `com.estateos.app.dev` | `apps/mobile/firebase/development/` |
| staging | `estateos-staging` | `com.estateos.app.staging` | `apps/mobile/firebase/staging/` |

Each folder holds `google-services.json` (Android) and `GoogleService-Info.plist` (iOS). The `firebase/` folder is git-ignored. For EAS cloud builds, upload the same files as EAS file environment variables named `GOOGLE_SERVICES_JSON` and `GOOGLE_SERVICE_INFO_PLIST`; `app.config.ts` reads those first. Email and password sign-in needs no SHA fingerprints.

## Variants

| Variant | App name | App ID | Deep-link scheme | Server |
|---|---|---|---|---|
| development | EstateOS Dev | `com.estateos.app.dev` | `estateos-dev` | `http://localhost:3000`, reached from a USB phone through `adb reverse` |
| staging | EstateOS Staging | `com.estateos.app.staging` | `estateos-staging` | estateos-staging App Hosting |
| production | EstateOS | `com.estateos.app` | `estateos` | must be set with `EXPO_PUBLIC_API_URL` (no production backend yet) |

- `APP_VARIANT` selects the variant. EAS sets it per build profile, and it defaults to `development`.
- `EXPO_PUBLIC_API_URL` overrides the server, for example your computer's LAN address when the phone is on Wi-Fi instead of USB.
- A development build reads `extra` (including the server) from Metro when it launches, so changing the server needs a Metro restart, not a new build.
- Staging and production refuse non-https servers, both in `app.config.ts` and at runtime (`src/lib/app-config.ts`).
- **The production app IDs become permanent with the first App Store or Play upload. Confirm them before that.**

## Commands

Run these from the repo root, or use the plain `npm run …` form inside `apps/mobile`:

```bash
npm run mobile:start       # Metro dev server, for a development build
npm run mobile:typecheck
npm run mobile:lint
npm run mobile:test        # jest-expo
```

On Windows PowerShell, set variables first, for example `$env:APP_VARIANT="staging"; npx expo export --platform android`.

`native-visuals.ts` loads gradients, blur and Liquid Glass only when the installed build contains them (`requireOptionalNativeModule`), so an older development build shows plain fills instead of crashing; a new build brings the full look.

The app uses native modules (expo-dev-client now, React Native Firebase from M1 and M2), so it runs in a **development build**, not Expo Go. Build one with `npx eas-cli@latest build --profile development --platform android` (or `ios`). Android can also build locally with `npm run android` if Android Studio is installed. iOS builds run in EAS's cloud, so no Mac is needed.

### Testing on a real Android phone

1. **Once per project:** `npx eas-cli@latest login`, then `npx eas-cli@latest init` in `apps/mobile`, and put the printed project ID in `extra.eas.projectId` in `app.config.ts`.
2. **Once per Firebase file:** upload it as an EAS file variable instead of committing it:
   `npx eas-cli@latest env:set --name GOOGLE_SERVICES_JSON --type file --value ./firebase/development/google-services.json --environment development --visibility secret`
3. **Build** (only when native code or packages change): `npx eas-cli@latest build --profile development --platform android`. Install the APK on the phone from the link or QR code it prints.
4. **Each session, over USB** (USB debugging on): run `npm run dev:local` at the repo root, then `npm run mobile:start:usb`. It runs `adb reverse` for ports 8081 (Metro) and 3000 (the web server), so the phone reaches both as `localhost`. Run it again after reconnecting the cable.
5. **Or over Wi-Fi** (same network): `$env:EXPO_PUBLIC_API_URL="http://<computer's IPv4>:3000"; npm run mobile:start`. Windows Firewall must allow Node.js on private networks for ports 8081 and 3000.

## Security rules for the app

- The app holds no secrets. Everything in `app.config.ts` `extra` and `EXPO_PUBLIC_*` ships inside the app binary.
- The app signs in with Firebase Auth and sends a fresh ID token as `Authorization: Bearer`. The server verifies it, including the revocation check, and derives the organization and role itself, exactly as for the web. Client-supplied organization IDs remain a stale-form check only. The full rules are in [AUTHENTICATION.md](AUTHENTICATION.md#mobile-app-bearer-tokens).
- A request with an `Authorization` header never uses the session cookie. Only such requests skip the browser CSRF token, and the cookie sign-in and logout endpoints refuse them.
- `GET /api/mobile/config` (public) gives the app its version policy. Set `MOBILE_MIN_SUPPORTED_VERSION` to force old builds to update, and `MOBILE_LATEST_VERSION` to suggest it. Both default to `0.1.0`. The app applies them with `updateRequirement()` from `@estateos/shared/mobile`.
- Device registration for push (a `MobileDevice` table) moved from M1 to M5, where push needs it. That keeps schema and connector changes, and a staging migration, out of this branch until they are used.
- Push notification payloads will carry only record IDs and a short title, never lead details. The record is authorized again when it opens.

## Accounts needed before store builds

Store listing drafts, privacy answers and the pre-submission checklist: [mobile/STORE_LISTING.md](mobile/STORE_LISTING.md).

These are paid or console steps, and each needs the owner's approval:

- Apple Developer Program ($99 per year)
- Google Play Console ($25 one-time)
- An Expo account (the EAS free tier to start)
- In the Firebase console (staging project): register the iOS and Android apps, and upload the APNs key
