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
| `GET /api/mobile/leads/[leadId]/insights` | The rule-based score, next step and best match, plus the last Claude analysis and the next viewing's brief as stored (`lead-insights.ts`). No AI call. |
| `GET /api/mobile/leads/quiet` | Up to three open leads with no next follow-up and nothing recorded for 14 days, read as the member (`quiet-leads.ts`). |
| `GET /api/mobile/pipeline-summary` | The member's own last pipeline summary, as stored (`sales-ai.ts`). |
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
| Design system | `src/design/` | Text, Button, TextField, ListSection/ListRow, Badge, Avatar, Skeleton, Empty/Error/Blocking states, OfflineBanner, and Icon (SF Symbols on iOS, Material Symbols on Android). All components follow Dynamic Type (up to 2x, see Accessibility), have 44 pt or larger targets, carry screen-reader labels, and use start/end spacing. |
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
- In the 2026-12-15 redesign the Tasks tab became **Agenda**, opened from Today. It uses the same endpoint and completion rules (see [Apple-style redesign](#apple-style-redesign-2026-12-15)).

## Push notifications (M5)

**What a push carries.** Only a fixed title for the kind of notification ("A lead was assigned to you", `PUSH_TITLES` in `src/modules/mobile/notifications.ts`), "Open EstateOS to see it.", and IDs (`notificationId`, `organizationId`, `type`, `leadId`). No customer name or message text goes to Google or the lock screen. Tapping one opens the lead, the inbox, Approvals (a request that waits for a decision, even when it names a lead) or the Notifications screen; the record loads through the normal authorized endpoints. A push for another company says so instead of opening.

**Source.** Push delivers the existing `InAppNotification` rows, which the server writes in the same transaction as the change (lead and conversation assignment, approvals, workflows, lead ads, AI calls). There is no second notification path. Members get their own (`MEMBER`); `ADMIN` notifications go to every active owner and administrator.

**Phones.** `MobileDevice` (schema `dataconnect/schema/mobile.gql`): one row per phone, keyed by an id the server derives from the FCM token (`deviceId()`), for one member of one company. `POST /api/mobile/devices` registers (`RegisterMobileDevice`, as the member: the membership comes from the signed-in identity, and registering again anywhere moves the one row); `DELETE /api/mobile/devices` removes it on sign-out (`UnregisterMobileDevice`, only the registration's own member). The token is read only by the server-only worker operations.

**Delivery.** A step in the automation worker tick (`deliverPushNotifications()` in `src/modules/mobile/server/push.ts`; locally `dev:local` ticks every 5 seconds; on staging the Cloud Scheduler job `estateos-staging-tick` ticks every minute). It reads unpushed notifications from the last 15 minutes (`PendingPushNotifications`), marks them as handed over before sending (`InAppNotification.pushedAt`: a push is a hint, sent at most once), sends through firebase-admin messaging, and removes phones FCM reports as unregistered. The rules are in `src/modules/mobile/push-delivery.ts`, tested without Firebase.

**App.** `@react-native-firebase/messaging` (with its config plugin; Android declares `POST_NOTIFICATIONS`, iOS `remote-notification` and `aps-environment`). It loads only in builds that contain it (`features/push/messaging.ts`). Permission is asked only when the person taps "Turn on" on Home's card, never at launch; once allowed, the phone registers for the active company, again when FCM replaces the token or the company changes, and is removed on sign-out. Messages that arrive while the app is open show a toast and refresh the company's data.

**Notifications screen.** The bell on Home (with the unread count) opens the web bell's own list (`GET /api/lead-distribution/notifications`), newest first; tapping one marks it read and opens its lead, the inbox or Approvals; "Read all" uses `.../read-all`.

**iPhones** need an APNs authentication key uploaded to the Firebase project (Apple Developer account, owner action) before FCM can deliver to them.

### Photos

`lib/photos.ts` takes a photo or opens the phone's own picker. Every photo is written again as a JPEG, at most 2560 px on its longest side: that keeps it under WhatsApp's 5 MB, turns iPhone's HEIC into something browsers show, and drops the place where it was taken. The camera permission is asked for on the first Take Photo, never at launch; choosing photos needs none on Android.

- **Chat:** Take Photo under +, only where the conversation accepts media. It is sent like a picked file (`useSendFile`).
- **Property:** Add Photos, for the roles the server allows to change inventory (`canAddPhotos`, owner and administrator; the server checks again). It uses the web's `POST /api/inventory/media`, one photo at a time. One bad photo does not stop the others; a refusal that would meet every photo does.
- **Known:** if Android closes EstateOS while the camera is open (little memory), the photo is lost and has to be taken again.

### Shortcuts and widget

Android only so far.

- **Icon shortcuts** (`plugins/with-app-shortcuts.js`): New Lead, Search, Ask AI and Agenda, written into the app at build time as links to its own screens. A signed-out member lands on the welcome screen.
- **Today widget** (`features/widget/`, `expo-widgets`): the member's task counts from the dashboard Today already loads. Anyone holding the phone can read it, so it shows counts and the company's name, never a customer or a task title; with App Lock on it shows no figures. Signing out, losing the company or switching it clears them. It updates only while the app is open, so it carries the time of its figures. After the phone changes between light and dark, its colours may follow only at the next update.
- `today-widget.tsx` runs outside the app: its `"widget"` function may use only its arguments and Expo UI components. Changing its look needs no new build; changing its size or name in `app.config.ts` does.
- `plugins/with-android-widget.js` and `expo.autolinking` in `package.json` keep the widget library out of the iPhone app until there is an iPhone widget.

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

- **Text size:** all text follows the phone's setting up to 200%; titles, large numbers and tab names have lower caps (`src/lib/text-scale.tsx`). From 130%, `useLargeText()` is true and rows, tiles and buttons that sit side by side stack instead, and one-line text may take two lines.
- **Contrast:** `src/design/contrast.test.ts` checks every text and surface pair in light and dark mode against WCAG's 4.5:1. The brand gradient's light end was deepened (`#0b866b` to `#065f4f`) so white button text passes. Known gap: the light amber tile is 4.48:1; it is the web's `--tile-amber-fg` token, to be changed there first.
- **Screen readers:** buttons have roles and names; list rows read as one element, except that a row's `control` (a switch) stays separately reachable; confirmations are announced; headings are marked.
- **Motion and transparency:** animations respect Reduce Motion; glass surfaces turn solid with Reduce Transparency (iOS).
- **Performance:** long lists use FlashList. Screens poll the server on a timer only while they are showing (`useIsFocused`), since tabs stay loaded; data refreshes when the app or the screen comes back. The Android bundle is 4.6 MB of Hermes bytecode.

### Welcome screen

`src/app/welcome.tsx` is the app's version of the website's landing page (`src/modules/marketing/components/landing`): the same headline ("Your agency, connected."), four of its messages as swipeable cards, **Sign in**, and **Learn more about EstateOS**, which opens the website (the origin of the API address) in the in-app browser. It is the first screen of the signed-out group in `src/app/_layout.tsx`, so it shows on first launch and after signing out (with the sign-out reason, if any); the EstateOS mark on the sign-in form leads back to it, as the website's logo leads to its landing page. There is no sign-up in the app: companies join on the website or by invitation (store rules on steering people to sign up or pay outside the app). `src/design/brand-mark.tsx` draws the EstateOS mark from the web's `icon.svg` grid.

### Apple-style redesign (2026-12-15)

The owner's new design replaces the earlier UI completely. Its source of truth is [`estateos-mobile-design/DESIGN_SPEC.md`](../estateos-mobile-design/DESIGN_SPEC.md), with a screenshot and the exact markup for each of the 11 screens. It follows Apple's Human Interface Guidelines: large titles, inset grouped lists, the system font, native controls, and the EstateOS green as the one brand colour.

- **Tokens:** `apps/mobile/src/theme/tokens.ts` holds every colour, type style, size, radius and inset. The light values are the spec's, value for value. Dark mode is not in the spec, so it uses the matching iOS dark system colours and a lighter green (`#2FBF98`), because `#0A7C62` on a dark card is only about 3.3:1. `src/theme/tokens.test.ts` checks that every text colour reaches 4.5:1 on its backgrounds. `useColors()` in `src/theme` follows the phone, or the Appearance choice in Account. The one exception is placeholder text: the spec's `#8A8A8E` is about 3.4:1 on white, and is kept as designed.
- **Navigation** (`src/app/(app)`):
  - **Tabs:** native tabs (Today, Leads, Inbox, Inventory and Ask AI), each a native stack with an iOS large title. Today is the `(today)` group, so it is `/`.
  - **Pushed over the tabs:** Agenda, Lead detail (`/lead/[leadId]`), Chat (`/chat/[conversationId]`) and Property detail (`/property/[propertyId]`) are pushed on the signed-in stack, which hides the tab bar as the design shows. Their back buttons show the tab's name: the tabs layout gives its route the active tab's title.
  - **Modal and sheet:** Account opens as a modal with Done, and New Lead as a form sheet with a grabber.
  - **Header styles** live in `src/navigation/options.ts`. Large titles are iOS-only (`headerLargeTitleEnabled` in SDK 58; `headerLargeTitle` is deprecated).
- **Removed:** NativeWind and Tailwind, React Native Reusables (`src/components`), the Dashboard and its Skia charts (`@shopify/react-native-skia`, `victory-native`), `@gorhom/bottom-sheet`, the floating + menu and the swipe rows. `src/design` stays until the kept modals and the signed-out screens are restyled.
- **Added packages (a new development build is needed):** `@react-native-segmented-control/segmented-control` and `react-native-maps`.
  - **iPhone maps:** Apple Maps, no key needed.
  - **Android maps:** Google Maps, which needs a Maps SDK for Android key restricted to the app ID, given to the build as `GOOGLE_MAPS_ANDROID_API_KEY`. Without it, `extra.androidMaps` is false and Android shows the place name instead of a map.
- **Shared components** (`apps/mobile/src/components/ui`, section 3 of the spec):
  - **Screens and lists:** `LargeTitleScreen` and `LargeTitleHeader`, `GroupedSection` (with `Separator`), and `ListRow`. `ListRow` covers value, chevron, pop-up menu, icon tile, avatar with subtitle, tinted and destructive text, centred, overline and inline switch.
  - **Avatars and labels:** `IconTile`, `Monogram` and `StageLabel`.
  - **Controls:** `SegmentedControl` (UISegmentedControl on iPhone, drawn from the tokens on Android), `SearchField`, `PrimaryButton`, `TintedButton` and `HeaderButton`.
  - **Today and Lead detail:** `StatWidget`, `BarSparkline` and `ActionTile`.
  - **Chat and Ask AI:** `Bubble`, `PropertyCardBubble`, `SuggestedReplyChip`, `SuggestionChip` and `Composer` (Chat and Ask AI variants).
  - **Basics:** `Photo` (expo-image slots), `Text` (the type scale) and `Glyph` (SF Symbols, with Material Symbols on Android).
  - **`LargeTitleScreen` header modes:**
    - `largeTitle`: the native iOS large title, drawn in the content on Android.
    - `plain`: a native bar for buttons, with the title drawn in the content.
    - `none`: no bar (Today, whose eyebrow date and avatar cannot sit in a native header).
  - **Touch targets** are 44 pt or more (hit slop on the 36 pt composer buttons).
  - **Tests:** `components.test.tsx`.
- **Component gallery** (temporary, development builds only): `src/app/(app)/gallery.tsx`, linked from Today. It shows every component with the design's demo data, and works like the design: the stage advances, the suggested reply sends and the switch toggles. Other builds redirect it home.
- **Demo data:** `src/mocks/` holds the design's demo data, word for word. It is for the component gallery and tests only; screens read the server.
- **Interested leads** on Property detail are not served yet. Reading shortlists from the property's side needs a new SQL Connect query and a connector deploy.

### Adding and editing properties and listings

Owners and administrators add and edit properties; they and agents add and edit listings (agents only their own, until approved). Managers have no inventory, as on the web.

- **Screens:** `property-form.tsx` (Add Property on the Inventory list; Edit Property under More on a property) and `listing-form.tsx` (Add Listing and Edit Listing on the property's Listings card). The card also takes a listing's next step; closing and archiving ask first.
- **Saves use the web's own endpoints:** `POST /api/inventory/{properties|listings}`, `PATCH …/[id]` and `POST /api/inventory/listings/[id]/status`. The one addition is `GET /api/mobile/inventory/options`: the member's own membership, and for owners and administrators the active agents.
- **An edit never overwrites other people's work.** The web's PATCH takes the whole record, so the app reads it again just before saving and changes only the fields the member changed (`mergeChanges` in `src/modules/mobile/inventory-forms.ts`). A field someone else changed meanwhile is not overwritten: the form says which.
- **Status steps** come from `src/modules/inventory/transitions.ts`, which the server, the web and the app all read.
- **Stays on the web:** the map pin, amenities, features, payment plans, projects and buildings, and archiving a property. An address edited on the phone does not move the pin.
- `tests/mobile-inventory-forms.test.ts` holds the form's rules to the server's schemas.

### Deals

Account → Shortcuts → Deals, and a Deals card on every lead and on a property that has one. The rules are the website's ([DEALS_PLAN.md](DEALS_PLAN.md)); deals record money owed and paid, they never move money.

- **Reading:** four addresses for the app over the web's own readers (`src/modules/mobile/server/deals.ts`): `/api/mobile/deals`, `/api/mobile/deals/[dealId]`, `/api/mobile/leads/[leadId]/deals` and `/api/mobile/inventory/properties/[propertyId]/deals`. Owners and administrators see every deal; others see the deals they are responsible for or have a share in.
- **Changing:** the web's endpoints (`/api/deals...`) only, with the version the member saw. The app offers the moves the rules allow (`tests/mobile-deals.test.ts` compares them with `planMove`), and the server decides again.
- **Missing papers** never stop a deal: the server names them (`DOCUMENTS_MISSING`), the app asks, and "Move Anyway" sends `acceptMissing`.
- **In words:** history, papers and the lost reason are sent as text, so a new kind on the web never breaks an installed app. The history never names a file.
- **Commission:** owners and administrators see the fees and every share, anyone else only their own share. View only; fees and shares are changed on the website.
- **Documents** (`deal-documents.tsx`): the checklist by stage, then other papers. Owners, administrators and the responsible agent can take a photo, pick one or pick a PDF, open a file, mark a paper as not needed and remove a file; only an administrator deletes one for good, with a reason. A colleague with a share sees the checklist without files. Uploads, checks and downloads go through the web's own private addresses (`/api/deals/[dealId]/documents...`).
- **Documents on the phone:** one file at a time is kept in a private cache folder (`lib/private-files.ts`). It is emptied before the next file, when the page closes and on sign-out, and the full-size copies the camera and the pickers leave are deleted. A photo opens in the app; a PDF opens in the app the member chooses, which may keep its own copy.

### Inventory (reading)

- `GET /api/mobile/inventory?view=properties|listings&search=&propertyStatus=&listingStatus=&page=` returns one page of one segment, and both segments' counts (the other segment is counted with a one-row read).
- `GET /api/mobile/inventory/properties/[propertyId]` returns Property detail.

Both are built from the web's own inventory reads (`src/modules/inventory/server`), so tenant scope and role rules are unchanged; managers are refused, as on the web. `src/modules/mobile/inventory.ts` holds the schemas the app parses, shared through `@estateos/shared/mobile`. Unknown query parameters are refused, so a client cannot name an organization. Internal notes, raw coordinates and Google place IDs never leave the server. The location is the web's mode-aware display location: exact for owners and admins or when the property shows it exactly, an area when approximate, and nothing when hidden. Photos load from the existing `/api/inventory/media/[id]/content` with the bearer token. Tests: `tests/mobile-inventory.test.ts`.

#### The Inventory map

- `GET /api/mobile/inventory/map?view=&search=&propertyStatus=&listingStatus=[&south&north&west&east]` returns up to 500 pins through the web's own map read (`listInventoryMapPins`): the same tenant scope, roles, rate limit and display modes. Hidden locations are only counted, and approximate ones arrive as an area. The app asks again for the visible area only when `hasMore` says one answer could not carry every pin.
- **Drawing:** MapLibre GL in the web view the app already has, so it needs no Google key and no new build. The background is OpenFreeMap (OpenStreetMap's data), because its place names come in English and Arabic. It is free, needs no key and allows business use, but promises no uptime; when it does not load, the pins still work and the map says so. `MAP_HOST` in `map-model.ts` is the one place to change it. The phone asks OpenFreeMap for the area on screen; no property, customer or sign-in is sent to it.
- **The page** (`map-page.ts`) runs only code that ships in the app. `map-library.ts` is generated: after updating MapLibre, its right-to-left text plugin or Supercluster, run `node apps/mobile/scripts/build-map-library.mjs`.
- **Offline and large text:** areas already seen still draw. A part that does not load is said on the map and tried again every 8 seconds; a new search without internet says so instead of keeping the old pins. The app measures what floats over the map and tells the page (`setSpace`), so it stays clear of the pins at any text size.
- **Screen readers** use Show List, which has the same results.

### Shortlist, viewings and contact changes

These use the web's endpoints directly (`src/modules/mobile/lead-properties.ts` and `contacts.ts` hold the shapes and build the requests with the web's schemas):

- `GET` and `POST /api/leads/[leadId]/properties` read and change the shortlist. A change to an existing entry, also a removed one, sends the `updatedAt` it was based on, exactly as received; the server refuses an older one.
- `PATCH /api/leads/[leadId]/viewings/[viewingId]` records a viewing's result. "Did not attend" is a completed viewing with the outcome `NO_SHOW`. Only a scheduled viewing can be changed.
- `POST /api/contacts` and `PATCH /api/contacts/[contactId]` add and change contacts, for owners and administrators.

### Video calls

The web's video calls, in the same rooms: [VIDEO_CALLS.md](VIDEO_CALLS.md#phone-app). Account → Shortcuts → Video Calls, and a card on each lead and contact. Joining needs a build with LiveKit's native library (any built after 2026-12-25).

### Reports and Marketing

View only (`src/modules/mobile/reports.ts`, `server/reports.ts`). The figures and who may see them are the web's own; the phone's shapes only leave out what it does not show.

- `GET /api/mobile/reports/leads?from=&to=&assignedMembershipId=&sourceId=&pipelineStageId=`: the lead report, from `getLeadAnalytics()`. Owners and administrators see the company, everyone else the leads assigned to them. Spend is there only when the web shows it (owners and administrators, no filters).
- `GET /api/communications/reports`: calls and meetings, the web's own endpoint. At most 92 days, so the app offers no year there.
- `GET /api/mobile/campaigns?from=&to=&status=&platform=` and `GET /api/mobile/campaigns/detail?key=&from=&to=`: from `getCampaignsPage()` and `getCampaignPage()`, for owners, administrators and managers. Ad platform IDs are not sent.

Periods are Dubai calendar days (`reportDates()`). Money arrives as text in its own currency and is never converted; a cost across two currencies is left out.

### Team

For owners and administrators; the server refuses everyone else, and the app does not ask.

- `GET /api/mobile/team?view=members|invitations&search=&status=&page=`: the web's own lists (`getTeamPage()`, 25 a page). Each row says what this member may do (`canManage`, `canRenew`, `canReinvite`); `tests/mobile-team.test.ts` compares that with the server's permission rules for every pair of roles.
- Changes use the web's routes: `POST /api/team/invitations`, `/api/team/invitations/{reissue,revoke,reinvite}`, `PATCH /api/team/members/role`, `POST /api/team/members/suspend`. The server checks every rule again.
- An invitation link is a secret. The app keeps it only while its question is open and passes it to the phone's share sheet when the member asks. Invitations are accepted on the website.

### Motion

The design asks for no unnecessary animation. Press feedback: rows highlight with `rowPressed` and buttons dim to 70% (`PRESSED_OPACITY`). Native navigation, sheets and controls keep the platform's own motion. `src/lib/motion.ts` and `src/design/motion.tsx` remain for the screens not yet restyled. Everything respects Reduce Motion, and iPhones run animations at 120 fps (`CADisableMinimumFrameDurationOnPhone`).

### UI flows (Maestro)

`apps/mobile/.maestro/` drives the real app on a phone: `01-sign-in` (a wrong password is refused, then sign-in reaches Home), `02-leads` (a new test lead: create, note, schedule and complete a follow-up, change stage, find it in the list), `03-inbox` (filters, open a conversation and its Details; sends nothing), `04-tasks` (filters) and `05-account` (security and app details, then sign out). They run in that order and stop at the first failure.

- **Run:** install the Maestro CLI, then in `apps/mobile`, with the phone on USB, `npm run dev:local` and `npm run mobile:start:usb` running: `maestro test .maestro -e MAESTRO_EMAIL=<test account> -e MAESTRO_PASSWORD=<its password>`. The account's details are never stored in files.
- **The test account:** an email-and-password member of a test company in the development project, with the app lock off (Maestro cannot pass a fingerprint check). The flows write to the local development database only.
- **Other builds:** `-e APP_ID=com.estateos.app.staging -e SCHEME=estateos-staging` (no Metro step for non-development builds).
- **How they find things:** visible text and accessibility labels, stable IDs where text repeats (`field-<label>` on every text field, `lead-row`, `conversation-row`), and links (`estateos-dev://leads`) to switch tabs, since tab names also appear on Home.

### AI Content

The web's Content Studio on the phone (Account, Shortcuts; also More on a lead or property, and Write with AI on a project). It uses the web's own endpoints under `/api/ai/content` ([AI_CONTENT_STUDIO.md](AI_CONTENT_STUDIO.md)), so there is no server or database change. The server decides who may see, edit or approve a draft, which records can be used, and the AI allowance.

- **Shared code:** `@estateos/shared/content` exports the web's catalog (types, purposes, fields, record rules) and `src/modules/mobile/ai-content.ts` (answers, requests, reading and editing a draft). `tests/mobile-ai-content.test.ts` checks the phone's requests, length limits and status changes against the server's own schemas and rules.
- **Writing** (`useWriteContent`) reads the generation stream like Ask AI. Nothing is written before the member taps Write Draft or Rewrite Draft. Stop, or leaving the screen, ends the request and nothing is saved. The screen stays on while Claude writes.
- **Editing** sends the whole draft with the revision it was based on; the server refuses an older one and runs its checks again. Lists are edited as one item per line.
- **Sharing** opens the phone's share sheet with one text or the whole draft. EstateOS sends nothing itself.
- **On the web only:** brand settings and company templates (templates can be chosen on the phone), and a listing's own page.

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
