# EstateOS Mobile: Plan, Decisions and Progress

This is the handoff document for the mobile app. Read it first, then [../MOBILE_APP.md](../MOBILE_APP.md) for architecture details, and [../AUTHENTICATION.md](../AUTHENTICATION.md#mobile-app-bearer-tokens) for the server-side token rules.

Last updated: 2026-12-10, M3 in progress (M2 verified on an Android phone).

## Goal

A native iOS and Android app for agents in the field, as polished as apps from large tech companies. It reuses the existing EstateOS server, permissions and tenant isolation. The app never decides organization or role.

**v1 scope** (decided with the owner):
1. Leads and pipeline
2. Inbox (WhatsApp and email)
3. Tasks, with push notifications
4. AI Copilot: chat, then voice after a feasibility spike

## Where the work happens

| What | Value |
|---|---|
| Branch | `feature/mobile-app`, created from main at `26a4248`, pushed to GitHub |
| Folder | A normal clone (on the owner's Windows laptop: `C:\Users\Rahul RS\estateos-mobile`) |
| Status | Merged to `main` and live on staging since 2026-12-24 (`209f7d5`). Pushing `main` auto-deploys staging, so each merge needs the owner's approval. |

The owner supplies `.env.local` themselves; read only its variable names, never its values, and never copy secrets.

**Local server for the app:** run `npm run dev:local`, not plain `npm run dev`. It keeps real Firebase Auth (`estateos-development-f8c93`, the project the dev app signs in to) but runs the database locally (SQL Connect emulator, data in the git-ignored `.local-data/`). Plain `npm run dev` targets the hosted database, which is not deployed in the dev project ("Connect your company database").

## Decisions (and why)

1. **Same repo, web stays at the root.** Add `apps/mobile` (Expo) and `packages/shared`. The owner first proposed `EstateOS/EstateOSWeb` and `EstateOSApp` as separate folders. They chose this instead, because separate projects can't share code, and moving the web would change the App Hosting root directory. Moving the web to `apps/web` is an optional later step.
2. **`apps/mobile` is not an npm workspace.** It has its own lockfile and `node_modules`, so each app resolves exactly one React (both are 19.3.0 today). The root `tsconfig.json` and ESLint config exclude `apps/`.
3. **Shared code without moving files.** `packages/shared/src/*.ts` re-export pure web modules. `scripts/check-shared-purity.mjs` (`npm run test:shared`, part of `npm test`) fails if shared code reaches React, Next.js, Node, Firebase, the `@/` alias or browser globals.
   - Allowed packages: `zod` only.
   - When a web file mixes UI and logic, move the logic into a `.ts` file and re-export it from the old place. Example: `leads/status.ts`, re-exported by `components/lead-ui.tsx`.
4. **Stack:**
   - Expo SDK 58 with Expo Router and React Native 0.88.2, using the New Architecture
   - TypeScript strict, with `noUncheckedIndexedAccess`
   - React Native Firebase v27 (Auth now, Messaging and Crashlytics later)
   - TanStack Query
   - Native tabs (`expo-router/native-tabs`), native form sheets (no bottom-sheet library), and `expo-symbols` icons (SF Symbols on iOS, Material Symbols on Android)
   - Tests: jest-expo and React Native Testing Library v14, plus Maestro later
   - Builds: EAS (cloud), so no Mac is needed
5. **Variants:**

   | Variant | App ID | Firebase project | Server |
   |---|---|---|---|
   | development | `com.estateos.app.dev` | `estateos-development-f8c93` | `http://localhost:3000` (USB phone via `adb reverse`) |
   | staging | `com.estateos.app.staging` | `estateos-staging` | staging App Hosting |
   | production | `com.estateos.app` | none yet | must be set with `EXPO_PUBLIC_API_URL` |

   App IDs are **provisional**. The owner must confirm them before the first store upload, after which they are permanent.
6. **Authentication (M1).** The app sends `Authorization: Bearer <Firebase ID token>`.
   - `getSession()` verifies the token (with a revocation check, password sign-in and verified email only) and **never falls back to the cookie** when the header is present.
   - Only bearer requests skip the CSRF token. Cross-site signals are still refused.
   - The cookie-session endpoints (`POST`/`DELETE /api/auth/session`, logout) pass `cookieSessionOnly` and refuse bearer requests.
   - v1 is email and password only, because the SQL Connect `@auth` rules require `sign_in_provider == 'password'`.
7. **Forced updates.** `GET /api/mobile/config` (public) returns the version policy from `MOBILE_MIN_SUPPORTED_VERSION` and `MOBILE_LATEST_VERSION`. The app blocks below the minimum. A failed request never blocks.
8. **Who am I.** `GET /api/me` uses `readCompanyWorkspace()` (split out of the web's `getCompanyWorkspace`) and `toMeView()`. The app validates every response with the zod schemas in `src/modules/mobile/api.ts`.
9. **Tabs appear only when their screens ship.** M2 has Home and Account; Leads, Inbox and Tasks join in M3 to M5. No placeholder tabs.
10. **Deferred:**
    - Device registration (a `MobileDevice` table) moves to M5, to avoid a schema migration before push needs it.
    - The biometric app lock moves to M7.
    - Toasts arrive with the first screen that needs them (M3).
11. **Push payloads (M5) carry IDs and a short title only.** Records are re-authorized on the server when opened.
12. **Visual language (2026-12-11, at the owner's request): Apple-style glass and gradients.** GlassyUI was reviewed; it is copy-in source installed through the shadcn CLI, so its technique (Liquid Glass on iOS 26, blur plus tint plus rim elsewhere) was rebuilt inside `src/design/` instead of adding its 29 components. New native packages: `expo-blur` and `expo-linear-gradient` (official Expo modules; a new development build is needed to see them). `native-visuals.ts` keeps older builds working with plain fills.

## Progress

| Phase | Scope | State | Commit |
|---|---|---|---|
| M0 | Expo app, variants, `packages/shared`, purity guard, design tokens, docs | Done | `4c53e37` |
| M1 | Bearer ID-token auth, `cookieSessionOnly`, `/api/mobile/config`, version policy | Done | `d11d747` |
| M2 | `/api/me`, sign-in and reset, API client, Query setup, native tabs (Home, Account), company switcher, blocking screens, design system | Done; verified on an Android phone (EAS development build) on 2026-12-10 | `825eb71` |
| M3 | Leads and pipeline: list, lead screen, stages, notes, toasts, create and edit, follow-ups, assignment, Home leads card | Done in code; tested by unit and server tests, not yet checked on a phone | `df46c0c`, `ee5c092`, `785b6e2`, `688f302`, and the Home card |
| M4 | Inbox (WhatsApp and email): list, conversation, replies, read marks, assignment, status, notes, lead link, templates, files | Done in code; not yet checked on a phone | `0a62e7b`, `fa28ea9`, `9562a7c`, `35cc4ef`, and files |
| M5 | Tasks, device registration, push (FCM through firebase-admin) | Done in code: Tasks tab, Notifications screen, push; not yet checked on a phone | `2a9bb38`, `6f4248e` |
| M6 | AI Copilot: chat (`expo/fetch` streaming), then voice | Done in code: chat and live voice; voice not yet tried with the speech services | `684eb6b`, `d8d77c7`, `2b04cf3` |
| M7 | Hardening: Crashlytics, accessibility, performance, Maestro, biometric lock, icons and splash, store listings, TestFlight and Play internal testing | **In progress:** icons and splash, Crashlytics, app lock done (needs a new build) | |

**Verified at M2:**
- Web: lint, typecheck, `npm run build`, and the full `npm test` (21 suites) pass.
- The Auth Emulator HTTP suite passes 9 of 9.
- Mobile: `tsc`, `expo lint`, 35 Jest tests, `expo-doctor` (20/20), and Android and iOS `expo export` bundles all pass.

## M3 Leads and pipeline (done)

**Done** (details in [../MOBILE_APP.md](../MOBILE_APP.md#leads-m3)):
- `GET /api/mobile/leads` and `GET /api/mobile/leads/[leadId]`, built from the web's own lead views by `toMobileLeadList()` and `toMobileLeadDetail()` in `src/modules/mobile/leads.ts`, with zod schemas the app parses.
- Shared rules extracted from the web, which now uses them too: `leads/stage-options.ts` (stage choices and the endpoint to use) and `leads/activity.ts` (timeline text). `normalizePhone` is shared for WhatsApp links.
- App: Leads tab (FlashList, search, Mine, Overdue and stage chips, infinite scroll, pull-to-refresh, skeletons, empty and error states), lead screen (quick actions, follow-up, enquiry, requirements, contact, details, follow-ups, timeline), stage sheet with an optimistic update and rollback, note modal, toasts.
- Create and edit: `GET /api/mobile/lead-form` (from `getLeadFormData()`), `leadFormRequest()` in `src/modules/mobile/lead-form.ts` (the web form's body and assignment rule, checked with the shared `createLeadSchema`/`updateLeadSchema`), and the `lead-form` modal with chips, pickers (`design/option-field.tsx`), Dubai follow-up presets and an unsaved-changes guard (`usePreventRemove`).
- Tests: `tests/mobile-leads.test.ts` and `tests/mobile-lead-form.test.ts` (13 server tests: responses parse with the app's schemas, stage rules and form bodies match the web, role rules) and app tests for links, Dubai dates, presets, request paths, the lead row, chips, pickers and toasts.

- Follow-ups: schedule (`lead-follow-up` modal: presets plus a custom Dubai day and half-hour time, a JavaScript picker so times are always Dubai time whatever the phone's time zone) and complete (one tap, optimistic with rollback) through the web's endpoints.

- Assignment: `lead-assign` modal (agents, Unassigned, reason, closed-lead override for owners and admins) through `PATCH /api/leads/[leadId]/assignment`. `leads/assignment.ts` holds the rules for both apps; the lead response includes `assignees` only for members who manage assignments.

- Home: a Leads section with "New leads today" and "Overdue follow-ups", counted by `GET /api/mobile/leads` (`range=TODAY`, `followUp=OVERDUE`, page size 10, total only). Each tile opens the Leads tab with that filter on (`?filter=today|overdue&at=`); the tab also has a Today chip.

**Later, if agents ask:** older timeline entries (`activityPage`) and follow-ups (`followUpPage`).

## M4 Inbox (done)

**Done** (details in [../MOBILE_APP.md](../MOBILE_APP.md#inbox-m4)): `GET /api/mobile/inbox`, `/api/mobile/inbox/[conversationId]` and `/messages`, built from the web inbox's own member-scoped reads by `src/modules/mobile/inbox.ts`; the Inbox tab with a badge; the conversation thread; text replies through the web's Send; read marks. Tests: `tests/mobile-inbox.test.ts` (4) and app tests for the row, bubbles, reply rules and request paths.

- Assignment and status: the `conversation-manage` modal ("Details": status, priority, assignment) and "Assign to me" for agents, through the web's `.../state` and `.../assign` with `expectedRevision`.
- Notes and lead link: Details also shows the customer (link through the `conversation-link` search, unlink, or create a lead from the conversation with the lead form's `fromConversationId`) and internal notes (`.../notes`).

- WhatsApp templates: the `conversation-template` modal (approved templates, blanks with quick fills, live preview) through send-now with `template`; `inbox/whatsapp-templates.ts` is shared. Templates with a file header stay on the web until files are done.

- Files: received photos inline (expo-image with the bearer header, memory cache only) and full screen (`attachment` modal); other files downloaded to the cache and opened with `File.preview`; sending one file with a caption from `File.pickFileAsync` through `.../replies/media` (raw bytes via Expo's native fetch, `api.request({ raw })`). All on `expo-file-system`, so no new native package.

**Later, if agents ask:** camera capture (`expo-image-picker`, a new build), formatted email, templates with a file header, replies waiting for approval on the phone.

## M5 Tasks and push (in progress)

**Done:** the Tasks tab (`GET /api/mobile/tasks` from `listMyTasks()`, grouping with the shared `classifyDue`, completion through the web's endpoints, overdue badge). `dashboard-model.ts` is shared as `@estateos/shared/tasks`.

- Push (details in [../MOBILE_APP.md](../MOBILE_APP.md#push-notifications-m5)): `MobileDevice` table and `InAppNotification.pushedAt` (additive schema change, applied locally by `dev:local` on restart; **staging needs the owner's approval** for `dataconnect:sql:migrate` and the connector deploy), `dataconnect/connector-messaging/mobile.gql`, `POST`/`DELETE /api/mobile/devices`, a push step in the automation worker tick, `@react-native-firebase/messaging` in the app (EAS build), the Home "Turn on" card, the bell and the Notifications screen. Tests: `tests/mobile-push.test.ts` (5) and `tests/sql-connect-mobile.cases.mjs` (6, in the 461-test integration suite), plus app tests.

**Owner actions for push:** an APNs key in Firebase for iPhones; the Cloud Scheduler job for the worker tick in staging (paid service, within the free tier); approving the staging schema migration when merging.

**Later:** push replacing the inbox's 10 and 30 second checks (the screens refresh on each push already); a conversation ID in inbox notifications so a tap opens the conversation itself.

## M6 AI Copilot (done in code)

**Done:** chat (details in [../MOBILE_APP.md](../MOBILE_APP.md#ai-copilot-m6)): the `copilot` and `copilot-history` screens, `api.stream()` with Expo's native fetch, shared stream and card schemas (`src/modules/mobile/copilot.ts`, guarded against drift by `tests/mobile-copilot.test.ts`), and native rendering of the shared Markdown subset. `ai/markdown.ts` needed strict-index guards (no behaviour change; the 143 AI tests pass).

### Voice mode (built; not yet tried end to end)

**Spike result (2026-12-14, Galaxy A73, Voice check):** the microphone delivered 16,000 Hz at 32,327 bytes/s (32,000 expected) in 98 chunks over 9.7 s, 100 ms apart on average and 205 ms at most; 98 queued chunks played back to back (9.8 s of audio in 9.9 s). **Decision: live voice, as on the web.** Not yet checked: Bluetooth earbuds, music playing in another app, and the loudspeaker while the microphone is open (Android's `voiceCommunication` input can route playback to the earpiece on some phones).

**How it works:** the Copilot's send button becomes a microphone when the box is empty and `/api/ai/status` reports `voice.enabled`. `features/voice/voice-engine.ts` is the web's `voice-engine.ts` ported, with the same turn rules shared through `@estateos/shared/ai` (`voice-state.ts`, `sentences.ts`, the Flux and stream-input addresses from `config.ts`): Deepgram Flux end-of-turn detection, eager answers held silently until confirmed, two-word barge-in, filler words removed, the allowance message spoken before ending, a minute of silence and 15 minutes as limits. Its phone side is behind `VoicePorts`: tokens from `POST /api/voice/deepgram-token` and `/tts-token`, the chat through `POST /api/ai/chat` with `mode: "voice"`, React Native's WebSocket, and `features/voice/phone-audio.ts` (`react-native-audio-api`: 16 kHz PCM capture with echo cancellation; ElevenLabs' 24 kHz PCM scheduled back to back like the web's Web Audio). Sending the app to the background, switching company or leaving the screen ends the session. Closing voice mode shows the spoken exchanges in the chat. No server change was needed; the only web change moves the `VoiceState` type into `voice-state.ts` so it can be shared.

**To try it:** the owner's approval and accounts for Deepgram and ElevenLabs, then `DEEPGRAM_API_KEY`, `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` in `.env.local` (restart `dev:local`) and, for staging, App Hosting secrets. The installed development build already includes the audio engine.

**Later, if agents ask:** "Ask about this lead" from the lead screen; inventory screens so property, listing and project cards open on the phone.

All times are shown as Dubai 12-hour time ("10:41 AM"). Use the shared `format-date.ts` helpers.

## M7 Hardening and release (in progress)

**Done (part 1, needs a new development build):** icons and splash from the EstateOS mark (`scripts/build-icons.mjs`), Firebase Crashlytics with a root error screen, and the app lock (`expo-local-authentication`). Details in [../MOBILE_APP.md](../MOBILE_APP.md#hardening-m7). Expo patch updates taken at the same time (`expo` 58.1.3, `expo-router` 58.1.0 and others; expo-doctor 20/20).

**Done (part 2):** accessibility and performance pass (details in [../MOBILE_APP.md](../MOBILE_APP.md#accessibility-and-performance)): text to 200%, a contrast test for both themes, a deeper brand gradient, switches reachable inside list rows, solid glass with Reduce Transparency, and no background polling from hidden screens. Still to do on the phone: a TalkBack walkthrough and the largest text sizes on real screens.

**Done (part 3):** Maestro flows in `apps/mobile/.maestro` for sign-in, leads, inbox, tasks and account (details in [../MOBILE_APP.md](../MOBILE_APP.md#ui-flows-maestro)); written against the screens' labels and validated as YAML, **not yet run** (the Maestro CLI is not installed on this laptop).

**Done (part 4):** store listing drafts in [STORE_LISTING.md](STORE_LISTING.md): names, descriptions and keywords (limits checked by `apps/mobile/scripts/check-store-listing.mjs`), Apple App Privacy and Play Data safety answers, a draft privacy policy addition for the app (not published: it needs the owner and their adviser), review notes, ratings, permissions, graphics and screenshots to make, and the pre-submission checklist.

**Done (part 6, 2026-12-24, JavaScript only, no new build needed for development):** the first hardening round.

- **Largest text:** the redesign had lost the caps, so text grew without limit while rows and buttons had fixed heights. Text now grows to 200% with lower caps for titles, and rows, tiles, dialogs and forms stack from 130% (`src/lib/text-scale.tsx`). Seen on the Galaxy A73 at double size, in dark mode with Liquid Glass.
- **Long lists:** 1,000 made-up leads through a local test proxy: about 250 rows deep, 22 ms for a typical frame in the development build, no repeated rows. Projects, developers and the lead picker now drop repeats between pages (`uniqueById`); the inbox and chats refresh less often the more pages are loaded (`refreshAfter`); Notifications says that only the latest 50 are shown.
- **Roles:** seen as Agent, Manager and Admin by changing the only member's role in the local database, then changed back. A record the member may not open says it is unavailable, without a useless Try Again (`LoadProblem`); Inventory and Projects say they are closed to managers; an agent's empty Inventory says that only assigned properties appear.
- **Second round (2026-12-25, JavaScript only):** checked on the Galaxy A73 with the phone's own text size at 200%, in light mode, and with animations turned off. Found and fixed:
  - Android icons grew with the phone's text size inside boxes that do not, so every icon was cut off. `Glyph` draws them itself at a fixed size (`glyph-codes.ts`, compared with expo-symbols by a test).
  - In light mode the clock and battery were dark on green on the forms and Sign In, and on other screens after some moves between them. Screens with a green top are now counted (`src/lib/status-bar.ts`).
  - Today's dark band follows the height of the new-leads panel; the LIVE dot and the Ask AI field are right in light mode.
  - The footer jumped to Today while a record opened from a tab reached by a link or Quick Access; it stays on the last tab shown.
  - With animations off, screens only fade and nothing moves in between; Today's bars now follow the setting too.
- **Still to check on a phone:** the welcome, sign-in and app lock screens and a chat with messages at large text, the status bar on Sign In, App Lock and Copilot Voice in light mode, a TalkBack walkthrough, and an iPhone.

**Done (part 5):** the welcome screen, the app's version of the website's landing page (details in [../MOBILE_APP.md](../MOBILE_APP.md#welcome-screen)), and the EstateOS mark on the sign-in form.

**Design overhaul (2026-12-14, owner's guide: [DESIGN_GUIDE.md](DESIGN_GUIDE.md)):** NativeWind 4.2.7 + Tailwind 3.4 + React Native Reusables set up (tokens generated from the web's `globals.css`), and the Dashboard rebuilt on it with `GET /api/mobile/dashboard` (Skia charts; needs a new development build). App-wide interactions done (custom tab bar, floating + with quick actions, swipe actions on leads and tasks, bottom sheets, swipeable messages, appearance switch). Next, in order: Leads, Inbox and Tasks moved to NativeWind with the guide's animations, onboarding, Assign, Pipeline, Listings and map, and the Deal record (sample data in development builds only until the server has deals).

**Apple-style redesign (2026-12-15, the owner's [DESIGN_SPEC.md](../../estateos-mobile-design/DESIGN_SPEC.md); details in [../MOBILE_APP.md](../MOBILE_APP.md#apple-style-redesign-2026-12-15)):** it replaces the NativeWind design above.

- **Step 1, done:** the tokens, the new navigation with placeholder screens, the demo data in `src/mocks/`, and the read-only `/api/mobile/inventory` endpoints. NativeWind, Skia, the bottom sheet and the old screens were removed. Segmented control and maps were added, so a new development build is needed.
- **Decisions (owner, 2026-12-15):**
  - Screens use the server's data; mocks are for the gallery and tests only.
  - Dark mode uses iOS dark colours.
  - The flows the design does not show (stage, follow-up, assignment, notes, conversation details and templates, attachments, notifications, company switcher, voice, app lock, sign-in) stay, restyled.
  - Android maps wait for a Google Maps key.
- **Step 2, done:** the shared components (section 3 of the spec) in `src/components/ui`, and a temporary component gallery for development builds.
- **Step 3, screens:**
  - **01 Today, done.** It uses the 30-day dashboard (`/api/mobile/dashboard?range=30d`) for New Leads, Won and Negotiating, and the member's tasks for Up Next.
  - **02 Leads, done.** It has search (the native search bar on iPhone), All, New, Qualified and Won with their counts, and leads grouped by month.
    - **Rows:** each shows the budget with where the lead wants to buy, or else how it came in, plus the stage.
    - **Filter:** a native menu on iPhone and a sheet on Android, with Assigned to Me, Follow-up Overdue and Created Today. Links use `?filter=mine|overdue|today`.
    - **Server:** the list summary gained `budget` (compact, from the shared `leadBudgetCompact`) and `location`, as additive fields that installed apps ignore.
    - **Removed:** the old swipe actions are gone; the design has none.
  - **03 Lead detail, done.** The action tiles work as follows:
    - **message:** opens the lead's latest conversation in Chat (the inbox's `leadId` filter), else WhatsApp.
    - **call and mail:** use the phone's own apps.
    - **viewing:** opens the follow-up sheet prefilled.

    The rest of the screen:
    - **Contact details.**
    - **Pipeline:** the 7-step progress, "Move to …", and the stage list on tap.
    - **Requirements,** with Agent opening Assign.
    - **AI card and Best Match:** from the new `GET /api/mobile/leads/[leadId]/insights`, which uses the web's rule-based score and suggestions and its property matching, with no AI call.
    - **Activity:** an inline note and history.
    - **Schedule Follow-up and Mark as Lost** (with a confirmation).
    - **Server:** the detail gained `budgetShort`, an additive field.
  - **04 Agenda, done.** It reuses `/api/mobile/tasks` and the web's completion endpoints.
    - **Header:** the month and "2026 · Dubai time".
    - **Week strip:** Mon to Sun in Dubai time; today in red and the selected day in black; it swipes through this week and the next eleven.
    - **Sections:** Overdue in red, then the chosen day (with "No Events" when empty), then Completed.
    - **Rows:** Reminders-style; the circle completes the task and the row opens its lead.
    - **Not yet:**
      - The design's "+" (there is no endpoint to create a task).
      - The Call button on a task (tasks do not carry the lead's phone).
      - Earlier completed tasks: the tasks read returns pending ones only, so Completed lists what was done during the visit.
  - **05 Inbox, done.** A white screen with search (native on iPhone), All, Mine and Unassigned, and a Filter.
    - **Filter:** a native menu on iPhone and a sheet on Android, for Unread, Needs Matching, Open, Pending and Resolved.
    - **Rows:** Mail-style, with the unread dot, the 48 pt avatar, the time, a two-line preview, and the channel in colour with "· Unassigned".
    - **Server:** the list summary gained `needsMatching` (no lead and no contact; additive), and the mobile views include the Filter's.
    - **Not yet:**
      - The compose button (the app cannot start a conversation).
      - The lead's stage after the channel ("· Viewing scheduled"; the list query has no lead status, a SQL Connect change).
  - **06 Chat, done.** It reuses the inbox endpoints, with no server change.
    - **Bar:** like Messages, drawn by the screen: back with the unread count, the avatar and name (opening the lead, or the conversation's details), and call for WhatsApp numbers.
    - **Thread:** the WhatsApp line ("WhatsApp · Today 9:58 AM", "Reply window open for 21 more hours"), day labels, bubbles at 75%, inline photos and files, and "Delivered" on the newest sent message.
    - **"+":** a native action sheet (a panel on Android) with photo or video, document, WhatsApp template, Assign to Me and Conversation Details.
    - **Suggested replies:** "Draft a Reply" asks the inbox assistant (AI allowance) only when tapped, and puts the draft in the message box to edit; it is never sent in one tap.
    - **Closed message box:** it says why, with Choose a Template when a template can be sent.
  - **07 Ask AI, done.** It is the web Copilot under the design, with History and New chat.
    - **Header:** "Read-only answers from {company}'s CRM · used of limit this month".
    - **Thread:** question bubbles in the tint, and answer cards ("EstateOS AI", tool progress, Markdown, record rows). Leads and properties open in the app.
    - **Bottom:** the suggestion chips and the message box pinned above the tab bar, with send, stop, and the mic for live voice mode when the server has it.
    - **Server:** the shared `cardRoute` now opens property cards too.
    - **Not yet:**
      - The design's "Send on WhatsApp" and "Book Viewing" pills (answers carry no actions).
      - Photos in answer rows.
      - Restyling the voice overlay and the History sheet.
  - **08 New Lead, done.** A form sheet that creates through `POST /api/leads` with the shared `leadFormRequest`, then opens the new lead.
    - **Fields:** first and last name, "+971 ⌄" and mobile, email, Buy or Rent, property type, a budget picked from ranges (yearly rents for Rent), area, assign to (members who manage assignments), and the follow-up switch with date and time pills in Dubai time (tomorrow at 10 AM by default).
    - **From the inbox:** creating a lead from a conversation opens this sheet, prefilled and linked.
    - **Not yet:** editing a lead still uses the older lead form.
  - **09 Inventory, done.** It uses `GET /api/mobile/inventory`.
    - **Header:** the "Available ⌄" status menu (native on iPhone, an action sheet on Android) filters both segments: Available, Reserved, Sold, Rented or All.
    - **Search and segments:** search (native on iPhone), and Properties and Listings with their counts.
    - **List:** the first result as the hero card with a 170 pt photo, then rows with 56 pt photos, price, project and beds, and the status in colour.
    - **Photos:** they load with the member's sign-in from `/api/inventory/media/[id]/content`.
    - **Not yet:** the "+" button; adding properties is web-only. The map came on 2026-12-25.
  - **10 Property detail, done.** It uses `GET /api/mobile/inventory/properties/[id]`, and draws its own top.
    - **Photos:** full-bleed and swipeable at 360 pt, with frosted back, share and more buttons.
    - **Heading:** the status line in colour, the price, title and place.
    - **Info strip and DETAILS:** the info strip, then Reference, Project, Developer and Agent.
    - **LOCATION:** `react-native-maps`, Apple Maps on iPhone, with a pin, or an area when approximate. Android builds without a Maps key show the place with "Open in Maps".
    - **Bottom bar:** frosted, with Share (the system share sheet, with no private link) and Book Viewing.
    - **Book Viewing:** a new sheet: pick the lead, date and time (Dubai), then `POST /api/leads/[leadId]/viewings` with the member attending.
    - **Not yet:** INTERESTED LEADS (needs a property-side shortlist read in SQL Connect).
- **Rich look and UI kits (2026-12-16, the owner's choice).**
  - **Look:** after the Apple-style screens, the owner asked for a richer, card-based look across the whole app, in the website's exact greens (#087563 light, #6ED4BA dark), in both light and dark mode.
  - **UI kits:**
    - **gluestack-ui v5 on NativeWind v4 and Tailwind 3.4:** set up by hand, because its setup tool does not support Windows. Its provider and palette are in `src/components/gluestack`, and its styles in `globals.css` and `tailwind.config.js`.
    - **Tamagui v3:** `src/theme/tamagui.config.ts`, with the themes typed as the defaults' own type; re-inferring them made type checks take about 50 minutes, against 16 seconds now. The palette comes from the tamagui-theme-generator skill (`theme-builder/`).
    - **Providers:** both are in the root layout.
    - **NativeWindUI:** left out; most of it is paid (needs the owner's licence).
    - **Web peers:** `react-dom` and `react-native-web` are installed only to satisfy gluestack's web peers; Metro does not bundle them for iPhone or Android.
  - **New development build needed:** `react-native-svg` has native code.
  - **Bundle size:** the Android bundle went from 5.9 MB to 8.8 MB.
  - **Today, done in the rich look:**
    - **Top:** a greeting header, and the deep green hero with new leads and daily bars.
    - **Pipeline overview:** with a period chip (today, 7, 30 or 90 days, 12 months).
    - **Quick access:** four round shortcuts.
    - **Up Next.**
    - **Available listings:** a snapping photo carousel.
    - **Ask AI:** the banner.
    - **Motion:** press feedback only; bars settle in 200 ms (animate-expo).
  - **Leads, done in the rich look:**
    - **Header:** the deep green hero header (`HeroHeader`) with "67 leads · 30 new", round filter and "+" buttons, and a white search pill.
    - **Sheet:** a rounded sheet over it holding the stage pills with counts (`FilterPill`).
    - **Cards:** each lead is a soft card (`LeadCard`) with a mint avatar, budget and place, a tinted stage pill, and "Follow-up overdue", "Follow-up today" or the assignee.
    - **Filter:** an action sheet on both platforms; the Android-only filter screen was removed.
  - **Lead detail, done in the rich look:**
    - **Header:** the green header with back and Edit, a white avatar, the name, and stage, urgency and score chips.
    - **Sheet:** a rounded sheet with round actions (message, call, mail, viewing), then cards: the AI suggestion on mint, Contact with icon circles, Pipeline with progress and "Move to …", Requirements as tiles, Best Match, and Activity as a timeline.
    - **Bottom bar:** a pinned green "Schedule Follow-up" bar, with More holding Mark as Lost (the action sheet is the confirmation).
  - **Agenda, done in the rich look:**
    - **Header:** the green header with a back button, the month and "Dubai time".
    - **Week strip:** on the green, with the chosen day in a white pill and a dot under today; it still swipes ahead eleven weeks.
    - **Sheet:** headings with count badges (Overdue in red), and each task as a card with the circle to complete it, a time pill (red when overdue) and an arrow to its lead.
    - **Empty day:** a mint "No Events" card.
  - **Inbox, done in the rich look:**
    - **Header:** the green header with "3 unread" (or "All caught up"), a round filter button and a white search pill.
    - **Sheet:** All / Mine / Unassigned pills, Mine and Unassigned with their counts; a Filter choice shows "Showing: Unread" under them.
    - **Cards:** each conversation is a soft card (`ConversationCard`) with a mint avatar and a green dot when unread, the time, a two-line preview, the channel as a tinted pill, "Unassigned", and the unread count.
    - **Filter:** an action sheet on both platforms; the Android-only filter screen and the old Mail-style row were removed.
  - **Chat, done in the rich look:**
    - **Header:** the green header with a round back button carrying the unread count, the person's white avatar, name and channel (opens the lead or details), and a round call button.
    - **Thread:** on a rounded sheet over the header; incoming bubbles are white cards (grey in dark mode), outgoing ones in the tint, both rounded 20 with a 6 pt tail corner (`bubbleShape`). Day labels and the reply-window line are mint pills.
    - **Message bar:** white with rounded top corners; a round mint "+", a grey text pill, and one round green button that is the mic until there is something to send. "Draft a Reply" is a mint pill with a sparkle; a closed box explains why on a mint card.
  - **Ask AI, done in the rich look:**
    - **Header:** the green header with the allowance line, and round History and New chat buttons (the native bar is hidden).
    - **Empty chat:** a mint welcome card ("How can I help today?") and the starter questions as white cards with an arrow; the chips above the box appear once a chat has started.
    - **Answers:** white cards rounded 24 with a mint sparkle badge, mint tool pills, and records with a soft avatar or photo and a round green arrow. Questions are tint bubbles with a tail corner.
    - **Box:** one floating white pill with the mic and a round green send (Stop while streaming).
    - **Still in the old style:** voice mode's full-screen view and the History sheet.
  - **New Lead, done in the rich look:**
    - **Top:** the sheet draws its own green top (`SheetHero`) with "New Lead", a line, and a round close button (the native bar is hidden; leaving with unsaved input still asks first).
    - **Form:** three white cards (`FormCard`): Contact, Requirements, and Assignment and follow-up. Fields are labelled grey boxes (`FieldBox`, `ChoiceBox`) with a red outline when refused; Buy / Rent are pills; the reminder's date and time are mint chips.
    - **Add:** a pinned green "Add Lead" button with a white arrow, dimmed until there is a first name.
    - The old `TextFieldRow` and `InlineFieldRow` were removed (and `PickerPill` with Book Viewing's restyle).
  - **Inventory, done in the rich look:**
    - **Header:** the green header with "30 properties · 22 listings", a round status filter (white while not "Available") opening an action sheet on both platforms, and the search pill. The native search bar and menu are gone.
    - **Sheet:** Properties / Listings pills with counts, and "Showing: Available" under them.
    - **First result:** a 230 pt photo card rounded 24, the eyebrow and status as pills over the photo, the price and specs in white on a dark fade, and a round white arrow.
    - **The rest:** soft cards with a 76 pt rounded photo, price, "project · beds", a tinted status pill and a round mint arrow.
  - **Property detail, done in the rich look:**
    - **Top:** the photos run to the top (380 pt) under a dark fade, with frosted round back, share and more buttons and the photo counter.
    - **Sheet:** a rounded sheet over the photos with the status as a tinted pill, the price, the title and the place; the facts as four mint tiles; a Details card and a Location card with the map.
    - **Bottom panel:** white with rounded top corners; a round mint Share and a green "Book Viewing" (`GradientButton`, shared with New Lead and Book Viewing).
  - **Book Viewing, done in the rich look:** the sheet's green top with the property's title and a close button; a When card with mint date and time chips; a Lead card with a search box and leads as soft rows with a check circle; a pinned green "Book Viewing" button. `field-row.tsx` was removed.
  - **Account, built in the rich look (it was still a placeholder):**
    - **Top:** the green top with the large title, a round Done button, and the member's white avatar, name, email and "Owner · Demo Realty".
    - **Cards:** Company (opens the company switcher when there is more than one); Shortcuts (Tasks and agenda with the open count, Notifications); Preferences (Appearance as System / Light / Dark pills, phone notifications that asks or opens the phone's Settings, and the app lock switch); This app (environment, server, version; Voice check and the component gallery in development builds).
    - **Sign Out:** a red-outlined button that asks first and removes the phone from push before ending the session.
    - **Left out on purpose:** the design's Contacts, Agents, Projects & Developers, Calls, Reports and Approvals rows. The phone app has none of those screens yet, so the footer points to the web.
    - The rich form pieces moved to `components/ui/rich-form.tsx` (with a new `CardRow`); `navigation/placeholder.tsx` was removed.
  - **Next:** the smaller screens still in the older style: History, voice mode, edit lead, stage, follow-up, assign, note, notifications, switch company and the conversation sheets.
- **Fixed (2026-12-16):** Today, tasks and lead insights were refused as "company changed on another device". `/api/me` sends company IDs with dashes, while the database (and some mobile responses) has them without. Every mobile response now uses the dashed form, and the app compares both forms (`sameCompany`). Also fixed: the Inbox tab showed a "0" badge on Android.
  - **Not yet:** the design's "Assign 62 new leads" row needs an "unassigned" filter on the leads read, which is a SQL Connect change that needs approval to deploy.
- **Contacts (2026-12-17), the first module to match the website:**
  - **Server:** `GET /api/mobile/contacts` (search, page) and `/api/mobile/contacts/[contactId]`, built on the web's own contact views (`src/modules/mobile/contacts.ts`), so who sees which contact is the database's rule: owners and admins see all; other members see the contacts of their own leads, and contacts they added that have no lead. Lead list items now carry `contactId`. No SQL Connect change.
  - **App:** Contacts (from Account, Shortcuts) and a contact screen with call, WhatsApp and email, the details, notes and the contact's leads. The lead list has no contact filter, so the contact's leads are found by searching its email, phone or name and keeping exact `contactId` matches. Read-only at first; adding and editing came on 2026-12-28, below.
- **Pipeline (2026-12-17):** the web's leads kanban on the phone (`app/(app)/pipeline.tsx`, from the Leads header and Today's Pipeline overview). One column per stage of the default pipeline, each loading its own leads by status (exact counts, paging), with the web's column value: the sum of each lead's top budget when the column shares one currency (`pipelineColumnValue`; lead list items now carry `topBudget`). Stages are changed on Lead detail. **Deal records are not built on the web yet** (its Deals page is a module preview), so the app has none either.
- **Projects and Developers (2026-12-17):** read-only, from Account → Shortcuts and the building button on the Inventory header (`app/(app)/projects.tsx`, `project/[projectId].tsx`, `developer/[developerId].tsx`). Projects show construction stage, starting price, available units and handover; a project adds about, location (only as precise as the web's `presentMapLocation` allows this member; it opens Maps), its developer and units (each opens Property detail); a developer adds call, email, website, head office and its projects. Server: `GET /api/mobile/projects[/id]` and `/api/mobile/developers[/id]` on the web's inventory reads (managers are refused, as on the web; an agent's units and available count cover the properties assigned to them, through `listInventory`). The single-project read has no availability count, so it is counted with a one-row read. No database change.
- **Phase 1 of the modern-app plan (2026-12-23):** gluestack-ui, Tamagui and NativeWind removed; every screen moved to the rich look (lead, inbox and other sheets, Notifications, Copilot history, Switch Company, Sign In, Forgot Password, App Lock, voice overlay, toasts and state screens) and `src/design` deleted. The look is written down in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). The six phases: 1 clean foundation, 2 feel instant, 3 AI in every screen, 4 native phone features, 5 website parity, 6 store readiness.
- **Phase 2, feel instant (2026-12-23), done in code:** the items down to "Empty states" were checked on the owner's Android phone, and the four after it on the same phone (Galaxy A73) with made-up data from a temporary server; real data and an iPhone are still to do. No new development build is needed (no native code or packages changed).
  - **Placeholder shapes** instead of spinners (`components/ui/skeleton.tsx`) on the Leads, Inbox, Inventory, Contacts, Projects and Notifications lists and the Lead, Property, Contact, Project and Developer details. Still with Reduce Motion; one "Loading" for screen readers.
  - **Instant changes:** a conversation's status, priority and assignee, and marking notifications read, show at once and roll back if the server refuses (`useConversationChange`'s `apply`, `markLocally`).
  - **Swipeable lead cards** (`features/leads/swipeable-lead-card.tsx`): right for Call and WhatsApp, left for Change Stage and Schedule Follow-up; the same actions for screen readers.
  - **Quick Look** (`components/ui/quick-look.tsx`): a long press on a lead, conversation or property card shows the card and its actions (`leadQuickActions`, `conversationQuickActions`, `inventoryQuickActions`).
  - **Recent searches** on Leads, Inbox and Inventory (`features/search/`): shown while the search field is focused and empty, kept per company in `Paths.document/recent-searches`, deleted on sign-out (`clearAllRecentSearches` in `auth/session.tsx`).
  - **Empty states with a way out:** "Show All Leads" (and the Inbox and Inventory equivalents) clear the search and filters; Today's "All caught up" opens Leads.
  - **One search** (`app/(app)/search.tsx`, from the search pill on Today): leads, contacts and properties together, the first three of each under All, everything of one kind from its pill or See All. It asks the three lists the app already reads, so who can find what stays the server's rule; a list the server refuses (403, such as inventory for managers) is left out, and one that fails has its own Try Again. Properties are found whatever their status. No server change.
  - **From a lead card into Lead detail** (`features/leads/lead-transition.tsx`): the screen fades in while the avatar travels from the card to the green header. The avatar waits for the screen's own transition to start (`useScreenShown`): on the phone it otherwise moved before the screen was drawn and was over before it was seen. Open leads from cards with `openLeadFromCard`; other ways in keep the platform's transition. With Reduce Motion it only fades. Lead detail is now one tree from placeholder to loaded, so the header no longer remounts when the lead arrives.
  - **Vibration only on saves** (`lib/haptics.ts`): a mutation opts in with `meta: SAVES` and the query client vibrates when the server accepts it. Toasts, Quick Look, refusals and incoming notifications are silent.
  - **Discard flows** (`lib/use-discard-guard.ts`): New Lead, Edit Lead and Schedule Follow-up share one guard that stops guarding in the same handler that lifts the router's block, which fixes the "preventRemove still true" warning.
  - **Checked on the phone (2026-12-23):** the avatar's path from Leads, Pipeline and a contact; the keyboard opening with Search; one vibration for a stage change and none for opening screens; Discard and Keep Editing on the three forms. **Still to check:** the other saves, Reduce Motion, and an iPhone.
- **Phase 3, AI in every screen (2026-12-23), done in code; looked at on the owner's Android phone with made-up data.** It brings the web's Copilot and AI Sales to the screens where the work happens. No database change and no new AI feature on the server. Rules: Claude writes only on a tap (each request counts against the company's allowance), a question is ready to finish but never sent by itself, and the server's permissions decide what is there.
  - **Ask AI from a record** (`app/(app)/ask-about.tsx`, `features/copilot/ask-subject.ts`): the sparkle button on Lead, Property, Contact and Project, on Pipeline, and in Quick Look on leads and properties. It opens a new chat over the record, with questions about it and a message box that already names it; Back returns to the record. The chat itself is `features/copilot/ask-ai-view.tsx`, shared with the tab. Listing rows do not offer it: the Copilot finds a property by the property's reference, not the listing's.
  - **AI Summary on a lead** (`features/leads/lead-ai-cards.tsx`): the last analysis Claude wrote (from the web or the phone), with actions that open the right screen, and Summarize Lead or Update Summary. It says when the lead has changed since. Recording a viewing's outcome or qualification is web only, so those suggestions are not tappable.
  - **Next Viewing on a lead:** the next scheduled viewing, with Prepare with AI for a brief. The web's draft message after the viewing is not shown.
  - **Matching Leads on a property** (`features/inventory/property-leads-card.tsx`): EstateOS rules, no AI allowance.
  - **Pipeline Summary** (`app/(app)/pipeline-summary.tsx`): the member's last summary and a button for a new one; figures that are not in the records are pointed out.
  - **Leads gone quiet on Today:** when nothing is due, Up Next offers up to three open leads with no next follow-up and nothing recorded for 14 days (the web's stale rule), high priority first. Asked for only then.
  - **Server:** `GET /api/mobile/leads/quiet`, `GET /api/mobile/pipeline-summary`, and `canAnalyze`, `analysis` and `viewing` added to `GET /api/mobile/leads/[leadId]/insights`. An app talking to an older server simply does not show these. New summaries use the web's own endpoints (`/api/ai/sales/...`).
  - **Waiting for Claude:** AI requests wait up to 130 seconds (`AI_TIMEOUT_MS`) instead of 20, including Draft a Reply in chat, because the server lets Claude write for up to two minutes. After a lost connection the app reads the stored result.
  - **Checked on the phone (Galaxy A73, 2026-12-23), made-up data and made-up AI answers:** quiet leads on Today, the lead summary and viewing brief, a suggested action opening Schedule Follow-up, Matching Leads, Pipeline Summary and the pipeline's AI menu, Ask AI from a lead and a property, sending a question and Back. Ask AI shows on Contact, Project and in a lead's Quick Look.
  - **Fixed there, older than this phase:** on Android the keyboard covered the message box in Ask AI, and the lower fields and the main button in forms; Chat, Sign In and Book Viewing had the same cause. The app draws edge to edge, so Android no longer shrinks the window; every such screen now uses `KeyboardAvoidingView behavior="padding"` on both platforms. Sign In has the change but was not opened (it would have meant signing out).
  - **Still to check:** real AI answers on real data (lead summary, viewing brief, pipeline summary, a question); dark mode and large text on the new cards; Sign In with the keyboard open; an iPhone.
  - **Left out:** AI in chat beyond Draft a Reply (the inbox assistant's full analysis is web only so far).
  - **Known:** after a Metro reload, an `estateos-dev://` link that switches tabs once crashed natively in react-native-screens ("Recursive emission" in `TabsNavigation`). Restarting the app fixed it; tapping the tabs is fine. Watch for it in normal use.
  - **Next modules, in order (Phase 5, website parity):** Meetings and the full call list (done, see below), Approvals (done, see below), Reports and Marketing (read-only; done, see below), Team (done, see below).
- **Liquid Glass look (2026-12-23, before Phase 4, at the owner's request):** a switch under System / Light / Dark in Account, off by default and stored on the phone with the mode. Rules and limits: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md#liquid-glass-account-under-appearance-off-by-default). The library the owner chose is for web pages only, so its look was rebuilt with what the app already has: no new package, no new development build. Its skill is in `.claude/skills/liquid-glass`. The web app is unchanged. **Checked on the Galaxy A73 (2026-12-23), made-up data:** Account, Today, Leads, a lead and Inventory in light and dark; Ask AI and an empty Inbox in dark; a property, Quick Look, New Lead and Schedule Follow-up in light. Blurred shadows made lists choppy there and were replaced by a drawn rim. **Still to check:** large text, Chat and email in glass, how it scrolls in a release build, an iPhone.
  - **Glass components (2026-12-23, at the owner's request):** menus, popover, dialogs, slide to confirm, switch, date wheels, grouped header buttons and the droplet on the main button. Which to use where: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md#glass-components). They show only while Liquid Glass is on. **Checked on the Galaxy A73 with Demo Realty:** in light, the menus on Today, Leads, a lead, a property and New Lead, the score popover, the Discard and Sign Out questions, the date wheels in New Lead and Book Viewing, and reopening after Back; in dark, Quick Look, the leads filter, the score popover and a lead's More menu; the slide in the component gallery (too short, refused, done). **Still to check:** the droplet while something really saves, deleting an Ask AI conversation, the message at the top (toast), Reduce Motion, large text, an iPhone.
  - **Fixed on the way:** black outlines on choice boxes on Android; light and dark changing in two steps; Android forgetting the chosen mode after leaving with Back and opening again.
  - **Footer menu and Apple's glass (2026-12-23, at the owner's request):** the Android footer was a white wash over a solid fade, so no glass showed. In Liquid Glass it is now clear at the rim with the page visible around it, and its drop can be dragged between tabs (`tabAt`, `heldBack` in `floating-tab-bar.tsx`). Round header buttons use `expo-glass-effect` on iOS 26. The skill the owner chose (zakisheriff/Claude-Liquid-Glass-Skill) is in `.claude/skills/liquid-glass-native`, updated for SDK 58 and Android; its "vibrate on every touch" rule was left out, because the app vibrates only on saves. **Checked on the Galaxy A73:** the footer in light and dark on Leads and Inventory, on Today in dark, and a drag from Leads to Inventory. **Still to check:** all of it on an iPhone; Reduce Motion.
- **Using the staging data on the phone:** Demo Realty (Sample Data) already exists on staging under the owner's account, and staging answers the app since 2026-12-24 (every `/api/mobile` route and `/api/me` ask for sign-in). It needed, in order and with the owner's approval: `main` merged into this branch (done 2026-12-23, up to `b9ef537`), the additive database change (`MobileDevice`, `pushedAt`) and connector on staging (done), the push of `main` (done). `com.estateos.app.staging` is registered in Firebase, its `google-services.json` is in EAS (`preview` environment, `eas.json` profile `staging`), and the app is installed on the owner's phone. **The first staging build crashed at launch:** release builds are shrunk (Expo 58's default), which removed constructors that WorkManager (from `react-native-maps`) creates by name; `KEEP_RULES` in `app.config.ts` keeps them, and the second build starts (Galaxy A73). Development builds are not shrunk, so open every staging build once before sharing it. The owner signed in and sees the Demo Realty leads and properties from staging (2026-12-24). **Still to check:** notifications from staging, and an iPhone build.
- **Demo Realty (Sample Data), 2026-12-23:** the demo company from `scripts/seed-demo.mjs` in the local database of the owner's second computer: 50 leads, 50 contacts, 30 properties and 90 stock photos. Staging has its own copy of the same company, made earlier.
- **Phase 4, native phone features (2026-12-23), first part done in code.** What the phone can do that the website cannot. This part needs no new development build: no package, permission or database change was added.
  - **Log Call after a call** (`features/calls/place-call.ts`, `app/(app)/log-call.tsx`): calling a lead or contact opens the phone's dialer, and Log Call opens on the way back with the customer and start time filled in. EstateOS cannot see or hear the call, so the member says how it went: result, outcome, length, notes, next follow-up. It asks once, only after at least 5 seconds away and at most 4 hours, and forgets the call when the company changes or Android closes the app. Saving uses the web's `POST /api/communications/calls` (its rules now live in `communications/call-input.ts`, and `tests/mobile-calls.test.ts` checks every choice in the form against them).
  - **Calls card** on Lead and Contact (`features/calls/calls-card.tsx`): the latest three calls, and Log a Call.
  - **Do not call:** a call from a lead's or contact's screen to a number on the company's list asks first. Calls from cards, Quick Look and Chat do not have the list and only dial.
  - **Add to Calendar and Save to Phone Contacts** (`lib/phone-cards.ts`): the next viewing, a new follow-up (a switch in the form) and a lead's or contact's details, as an .ics or .vcf file opened in the phone's own app. EstateOS never asks to read the calendar or contacts.
  - **Checked on the phone (Galaxy A73, 2026-12-23), made-up data, light mode with Liquid Glass:** the dialer opens and Log Call follows on return; saving a call; the calendar reads the viewing with its time, reminder and property; the contact file offers Contacts. **Still to check:** real data, the do-not-call question, the follow-up switch, saving a contact, dark mode, an iPhone.
- **Phase 4, second part (2026-12-24), done in code; needs the development build of 2026-12-24 or later.** Rules: [MOBILE_APP.md](../MOBILE_APP.md#photos) (photos) and [Shortcuts and widget](../MOBILE_APP.md#shortcuts-and-widget). No server or database change.
  - **Photos:** Take Photo under + in a WhatsApp chat; Add Photos on a property (camera, or up to 10 from the phone) for owners and administrators.
  - **App icon shortcuts (Android):** New Lead, Search, Ask AI, Agenda.
  - **Today widget (Android):** overdue, due today and next 7 days, with New Lead and Ask AI. Counts only, and none while App Lock is on.
  - **Packages:** `expo-image-picker`, `expo-image-manipulator` and `expo-widgets` added; Expo's own small updates for SDK 58 applied at the same time (`npx expo install --fix`), because `expo-widgets` needs them.
  - **Not included:** iPhone shortcuts and widget (they need native code and signing that cannot be tried without an iPhone); a widget that updates while the app is closed.
  - **Checked on the Galaxy A73 (2026-12-24), local Demo Realty:** the four shortcuts on the icon (Search opened from it, the others through their links); choosing a photo from the phone and adding it to a property; the widget in light and dark, its figures against Today, and its three taps. **Still to check:** Take Photo (camera permission) on a property and in a real WhatsApp chat, several photos at once, the widget with App Lock on and after signing out. **Staging build of 2026-12-24 (`5f308cd`), Galaxy A73:** installs as an update and stays signed in, opens without a crash, starts from a New Lead link while closed (Back leads to Today), and opens the photo picker. **Still to check in it:** the widget on the home screen (release builds are shrunk; see the WorkManager crash above), and a photo taken and uploaded.
- **Phase 5, first part (2026-12-24), done in code: Calls and Meetings.** No package, permission, database change or new development build. Both use the web's own routes (`/api/communications/calls`, `/api/communications/meetings`), so the server decides who sees and changes what.
  - **Calls** (`app/(app)/calls.tsx`, Account → Shortcuts, or "See All" on a customer): by Dubai day, with the web's filters; the agent filter only for owners and administrators. **Call** (`call/[callId].tsx`): details, broken calling rules, notes, follow-up; Edit for who may; Call Again waits until it knows whether the number may be called.
  - **Meetings** (`meetings.tsx`, `meeting/[meetingId].tsx`, `meeting-form.tsx`, `meeting-held.tsx`) and a card on Lead and Contact: schedule, edit, join, share, add to the phone's calendar, held with notes, did not attend, cancel, and Claude's summary with its suggestions. Nothing is sent to the customer.
  - **Only on the web:** recordings, transcripts and call summaries; accepting a suggestion that is not a follow-up (the app can dismiss it).
  - **Server fixes that reach the website with the next release:** with more than 25 upcoming meetings, the list left one out and put the soonest on the last page (`meetingPage` in `communications/meetings.ts`). The attendee list marks the member asking (`isYou`), so the app does not offer to invite them; the website's create form still does.
  - **Checked on the Galaxy A73 (2026-12-24), local Demo Realty:** logging a call, the list, a filter and Clear, a call's details and edit; scheduling a phone meeting, the refusal of a video meeting without a link, the lists, Edit opened, the cancel question (kept), Mark as Held; dark with Liquid Glass and light without. **Still to check:** joining and sharing a real video meeting, adding a meeting to the calendar, colleagues, an agent's view, Claude's summary, a long list, large text, an iPhone.
- **Phase 5, second part (2026-12-24), done in code: Approvals.** No package, permission, server, database change or new development build: the web's own routes (`/api/approvals`, `/api/approvals/[id]/decide`). Rules: [WORKFLOW_APPROVALS.md](../WORKFLOW_APPROVALS.md).
  - **Approvals** (`app/(app)/approvals.tsx`, `approval-reject.tsx`, `features/approvals/approval-card.tsx`; Account → Shortcuts, with how many wait): Waiting and History; each card shows the exact change, why, until when, and who decided and what came of it. Approve asks once more and names the change; Reject needs a reason. The buttons follow the server's `canDecide`, and each decision carries the hash of the change that was shown. Agents do not see the row, and the screen asks the server for nothing for them.
  - **An approval notification** (in the list, or a tapped push) opens Approvals, not the lead it names.
  - **Only on the web:** a note when approving; opening the workflow itself.
  - **Checked on the Galaxy A73 (2026-12-24), local Demo Realty, with real workflow runs:** the list, rejecting without and with a reason, approving a step that waits, a reassignment the server then could not apply (Demo Realty has no agent; the card says why), a lead that changed after the request (refused, closed, and a fresh request arrived with a push while the app was open), History, the count in Account, opening from Notifications; dark with Liquid Glass, and History in light without. **Still to check:** a reassignment that goes through (needs an agent in the company), an administrator's and a manager's view, a conversation reassignment, a push tapped while the app is closed, a long list, large text, an iPhone.
  - **On staging** the worker runs every minute (Cloud Scheduler job `estateos-staging-tick`), so an approved change is applied within about a minute.
- **Phase 5, third part (2026-12-24), done in code: Reports and Marketing, view only.** No package, permission, database change or new development build. New server routes, so an app talking to an older server (staging until `main` is updated) says they did not load: `GET /api/mobile/reports/leads`, `GET /api/mobile/campaigns`, `GET /api/mobile/campaigns/detail?key=`. Rules: [MOBILE_APP.md](../MOBILE_APP.md#reports-and-marketing).
  - **Reports** (`app/(app)/reports.tsx`, `features/reports/`; Account → Shortcuts): Leads (summary, new leads over time, channels, campaigns, stages, sources, agents; filters for period, agent, source, stage) and Calls and Meetings (the web's own `GET /api/communications/reports`; period and agent).
  - **Marketing** (`marketing.tsx`, `campaign.tsx`; hidden from agents): campaigns with spend, leads and costs, filters for period, status and platform, and one campaign's spend entries, details and channels.
  - **Only on the web:** adding or changing campaigns and spend, own dates, CSV downloads, filling in missing sources, connecting ad accounts.
  - **Checked on the Galaxy A73 (2026-12-24), local Demo Realty:** both reports, the stage filter, no campaigns, then two test campaigns in two currencies (removed again); dark with Liquid Glass and light without. **Still to check:** an agent's, manager's and administrator's view, the agent filter (needs agents in the company), real spend on staging, long lists, large text, an iPhone.
- **Phase 5, fourth and last part (2026-12-24), done in code: Team.** No package, permission, database change or new development build. One new read route, so an app talking to an older server (staging until `main` is updated) cannot open the list; every change uses the web's own routes. Rules: [TEAM.md](../TEAM.md) and [MOBILE_APP.md](../MOBILE_APP.md#team).
  - **Team** (`app/(app)/team.tsx`, Account → Shortcuts, owners and administrators only): members and invitations with search and status. Change a role, suspend, make a new link, revoke, invite again. **Invite** (`team-invite.tsx`): email and role. Without an email provider the private link is offered to share, once.
  - **On staging since 2026-12-24 (`f89a451`):** the server routes of all of Phase 5; no database change was needed. They answer and refuse requests without a sign-in. The EstateOS Staging app on the phone is still the Phase 4 build (`5f308cd`): Expo's free Android builds reset on 2027-01-01.
  - **Suspending cannot be undone in EstateOS**, on the web or the phone (TEAM.md lists reactivation as not implemented). The app says so before it suspends; the website's question does not.
  - **Also:** Reports names the agent instead of "Whole company" while one is chosen.
  - **Checked on the Galaxy A73 (2026-12-24), local Demo Realty with made-up colleagues (removed again):** the list, a role changed both ways, a suspension, an invitation, the one-minute wait for a new link, a new link, revoking, dark with Liquid Glass and light without. With an agent in the company: the agent filter in Reports, and a lead assigned and unassigned. **Still to check:** sharing a real link and joining with it, an emailed invitation, what administrators, managers and agents see when signed in, a long list, large text, an iPhone.
- **After hardening, first part (2026-12-25), done in code: Leads scrolling and the Inventory map.** No permission, database change or new development build. How it works: [MOBILE_APP.md](../MOBILE_APP.md#the-inventory-map).
  - **Leads scrolling:** the old swipe component took over after 10 pt sideways however far the thumb had moved up or down, so a slightly slanted scroll stopped the list. `SwipeRow` (`components/ui/swipe-row.tsx`) decides once: an up or down move is a scroll for good. Measured on the Galaxy A73: with 60 px of drift the list used to move 48 px, now 448.
  - **Inventory map** (`features/inventory/inventory-map.tsx`; the map button on the Inventory header): Properties or Listings with the list's own filters and search, grouped pins, cards with photos, and place names in English or Arabic (kept on the phone).
  - **Fixed on the way, for the website's map too:** its search looked only at the reference (or a listing's title); it now finds what the list finds.
  - **On staging since 2026-12-25 (`dcfafe2`):** the SQL Connect connector first (three changed map queries, no schema change), then `main`. The EstateOS Staging app gets the map and the scrolling fix with the January build.
  - **Checked on the Galaxy A73 (2026-12-25), local Demo Realty:** pins, groups, cards and their photos, opening a property, dragging, English and Arabic, search, dark with Liquid Glass and light with it. **Still to check:** more than 500 pins, an iPhone.
  - **Second look on the phone (2026-12-25), found and fixed, after `dcfafe2`:** at double text size the zoom buttons met the language switch and the credits covered a pin or hid behind a card (the map is now told the real height of what floats over it); without internet a new area went blurry without a word and a new search kept the old pins as if they were its results (it now says so, and recovers by itself); zooming with a card open pushed its pin out of view. An agent sees only assigned properties, and an empty map now says that as the list does.
  - **Lists without internet (2026-12-25), found and fixed, after `18e3df5`:** Leads, Inventory, Inbox, Contacts, Projects and the combined Search kept the last results as if they answered a new search or filter, and a pull to refresh turned without end. They now say "No Internet" (`components/ui/offline.tsx`) and finish by themselves once it is back; results that are right but could not be refreshed stay, with a note. Seen on the Galaxy A73: Leads, Inventory and Search; the other three in tests.
  - **The other screens (2026-12-25):** every screen with pull to refresh now does the same (Today, Agenda, Calls, Meetings, Approvals, Notifications, Team, Pipeline, Reports, Marketing and the detail pages); a test keeps it so for new ones. Today no longer says LIVE without internet. Seen on the Galaxy A73: Today, Agenda, Meetings, Reports, Pipeline, Notifications, a lead and a property. **Open:** forms that load a record first (Edit Lead, Edit Call, Edit Meeting) and the cards inside a detail page.
- **Video calls (2026-12-25), done in code.** **Needs a new development build and a new staging build** (LiveKit's native library, camera, microphone and Bluetooth permissions). No database change. How it works and what is left out: [VIDEO_CALLS.md](../VIDEO_CALLS.md#phone-app).
  - **Packages:** `@livekit/react-native`, its WebRTC and Expo plugin, `livekit-client` (the website's version line) and `expo-keep-awake` (already in Expo).
  - **Server:** a live call also rings the invited members' phones at once (`ringMobileDevices`). No new route: the app uses `/api/video/...`.
  - **Bug fixed, live on staging until `main` is updated:** the app did not know the `VIDEO_CALL` notification, so one invitation to a video call would stop the whole Notifications screen from loading. The fix is in the app; the server's part gives its push a title.
  - **Seen on the Galaxy A73 (2026-12-26), dark with Liquid Glass, without a real call:** the list, planning, the page, editing, the client link, cancelling, the contact card and the update message; and the call screen with a stand-in for LiveKit (alone, four people, a waiting guest, a shared screen, chat with the keyboard, People, the small bar). Fixed: the call's buttons sat on the home bar (`KeyboardAvoidingView` replaces its own `paddingBottom`), the client link's switches jumped back while the page reloaded, a team call's cancel question spoke of a client, and Meetings now has a calendar icon.
  - **Not seen on a phone:** the card on a lead, inviting colleagues, the ringing screen, light mode and large text.
  - **Still to check once a new build exists:** a real call between a phone and the website, sound outputs and a Bluetooth headset, the camera, the background, ringing with the app closed, a call with App Lock on, battery and heat, an iPhone. **Check the staging build on its own:** the first release build crashed because of removed code (`KEEP_RULES`), and LiveKit is new there.
- **Best Match photo (2026-12-26), fixed:** the card on a lead never asked for a photo. It now shows the property's cover, from the property's own request, so no server change. Seen on the Galaxy A73.
- **Photos in Ask AI answers (2026-12-26):** property and listing cards show the property's cover, and project cards the building icon. Listing cards now name their property (`propertyId` in `src/modules/ai/tools/cards.ts`), so those photos need the server from this commit; answers saved before keep the grey slot. Seen on the Galaxy A73 with local records placed in a saved answer, not with a new question to Claude.
- **Shortlist, viewing results and contact editing (2026-12-28), at the owner's request:** all three save through the web's own endpoints with the web's own schemas, so there is no server or database change and no staging release to wait for.
  - **Shortlist on a lead** (`features/leads/lead-properties-cards.tsx`, `lead-shortlist-add.tsx`, `lead-shortlist-item.tsx`): the saved properties with photo, interest and feedback; Add Property offers what fits the requirements, or a search; Interest and Feedback, Book Viewing and Remove are behind the three dots. A property that is no longer available says so and can only be marked not interested or removed.
  - **Viewings on a lead** (`viewing-update.tsx`): viewings without a result come first. Took place (with an optional impression), Did not attend, Cancelled or Still planned (with the customer's answer), notes, who attended and an optional follow-up. A result is final on the server, and the form says so. The AI Summary's "record the outcome" action opens the waiting viewing. The time of a viewing cannot be changed, as on the web.
  - **Contacts** (`contact-form.tsx`): the plus on Contacts and Edit on a contact, for owners and administrators. A change also updates the customer details of the contact's leads, as on the web.
  - **Fixed: Book Viewing could be refused.** The server books only properties on the lead's shortlist, and the app never saved the property there. It is now saved first.
  - **Who sees it:** the server decides. Managers have no inventory access and archived leads have no shortlist, so the cards are not there.
  - **Checked on the Galaxy A73 (2026-12-28), dark with Liquid Glass, local Demo Realty:** adding from the list and by search, feedback, removing, booking for a property marked not interested, the customer's answer, a result with a follow-up, the discard question, adding a contact (a refused phone number, the duplicate notice) and changing one. Fixed there: a saved property kept saying Save, because the inventory writes IDs without dashes and the shortlist with them; the reference now tells similar properties apart; a long notice at the top ran off the screen.
  - **Still to check:** light mode, large text, as an agent, and on an iPhone.
- **Next, in order:** the remaining screens one at a time, on the server's data, then the final check against the screenshots. Remove the gallery and `src/design` when the screens are done.

**Next:** the owner decisions marked **(check)** in STORE_LISTING.md; screenshots once the demo company exists.

**Needs the owner:** the paid Apple and Google accounts, confirmed app IDs, the staging app in Firebase, a production Firebase project and API URL; then staging and production EAS builds, TestFlight and Play internal testing.
- **AI Content (2026-12-28), at the owner's request:** the web's Content Studio on the phone, through its own endpoints, so no staging release is needed for it. How it works: [MOBILE_APP.md](../MOBILE_APP.md#ai-content).
  - **Screens:** the drafts (`ai-content.tsx`), Write with AI (`ai-content-new.tsx`), a draft (`ai-draft/[draftId].tsx`), and sheets to edit it, write a new version, and read or use an earlier one. Entry points: Account, Shortcuts; More on a lead and a property; a button on a project.
  - **Who sees it:** the server decides. Managers get WhatsApp and email drafts from their leads only. Owners and administrators can see the whole company's drafts and approve them.
  - **Checked on the Galaxy A73 (2026-12-28), dark with Liquid Glass, local Demo Realty, as the owner:** a real listing description by Claude in English and Arabic, an edit, a rewrite, using version 1 again, approving, the share sheet, deleting, and the form opened from a lead. The test draft was deleted. Fixed there: long titles were cut off, version names too, and check notes that quote Arabic were turned right to left.
  - **Not checked on the phone:** the other content types, Write an Alternative, Stop, the form from a property and a project, light mode, large text, no internet, as an agent or manager, and an iPhone.
- **Property and listing editing (2026-12-28), at the owner's request:** how it works is in [MOBILE_APP.md](../MOBILE_APP.md#adding-and-editing-properties-and-listings). No database change.
  - **Needs a staging release:** the forms ask `GET /api/mobile/inventory/options` for the agents. Without it an owner can still save, but not change the agent, and an agent cannot add a listing.
  - **Website bug fixed with it:** an agent saving their own listing could be refused, because the server compared their membership ID with and without dashes (`isOwnMembership` in `inventory/server/service.ts`).
  - **Checked on the A73** (dark, Liquid Glass, local Demo Realty): as owner, add and edit a property, add and edit a listing, Draft to Active, a wrong date, the closing and discard questions; as agent, only the assigned property, no Edit Property, an active listing locked, and adding, editing and submitting an own listing.
  - **Fixed there:** a reference already in use said "Company data could not be loaded" (website too). Inside a transaction a duplicate arrives as a query error, not `already-exists`; `mapWorkspaceDataError` now names it.
  - **Not checked on a phone:** closing or archiving a listing for real, changing the agent, buildings, light mode, large text, no internet, iPhone.
- **Staging build of 2027-01-02 (`9ce1599`), Galaxy A73:** the first release build with video calls. Installs as an update and stays signed in, starts without a crash (twice, the second time from fully closed), and shows staging data on Today, Account, Video Calls, AI Content and Inventory. **Not checked in it:** a real call, ringing, the camera, the map. Deals came after this build. **Web release of 2027-01-02 (`75c47fd`, no database change):** staging now has the server parts this build needs (listing photos in new Ask AI answers, agents in property forms, agents adding listings) and the addresses for Deals.
- **Website parity (from 2027-01-02), at the owner's request:** the phone gets what the website has, in this order.
  1. **Deals, done in code (2027-01-02):** list, deal page, create and edit, stages, won, approval, fell through, reopen, people, notes, and the cards on a lead and a property. How it works: [MOBILE_APP.md](../MOBILE_APP.md#deals). No database change; staging has its addresses since 2027-01-02; the staging app needs its next build. **Checked on the Galaxy A73 (2027-01-02), local Demo Realty, as the owner:** creating a deal from a lead, a wrong date, stages with missing papers, the property's reservation and release, a person, a note, terms, won, reopened, fell through, the list and both cards. Found and fixed there: the price was cut off in rows with a long property name. **Still to check:** what an agent sees, asking for approval, light mode, large text, no internet, an iPhone.
  2. **Deal documents, done in code (2027-01-02):** the checklist, photos, PDFs, opening, not needed, remove and delete for good. How it works: [MOBILE_APP.md](../MOBILE_APP.md#deals). No database change and no new native package. `/api/mobile/deals/[dealId]` answers in a new shape, so the staging website must be updated before the next staging app build. **Checked on the Galaxy A73 (2027-01-02), local Demo Realty, as the owner, with made-up files:** adding a photo and a PDF, the count, opening both, not needed, removing, deleting for good (also gone from storage), and the private folder empty after the page closes. Found and fixed there: a PDF was listed by an Android number instead of its name. **Still to check:** the camera, Add Another Document, what an agent and a colleague with a share see, no internet, an iPhone. Then fees and shares, and Finance.
  3. Calendar: the day's viewings, moving one, its length, clash warnings, busy time, working hours, and the client booking link.
  4. Marketing consent on contacts.
  5. Lead qualification with AI, and the full AI analysis in a chat.
  6. Workflows on and off, campaign spend, and deal figures on Today and in Reports.
  - **New look and Action Button (2027-01-02), at the owner's request:** "Ink and Emerald" colours for the whole app, a new Today (period, new leads and chart on the emerald top; four figures; leads by stage), one shared top for every screen, and Liquid Glass UI's Action Button on every main action. Rules: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md). No new native package, no server change. Also fixed: the average per day was wrong for 90 days and 12 months, whose bars are weeks and months; and the "Open" figure counted lost and won leads too, so it is now "All leads". **Checked on the Galaxy A73 (2027-01-02):** Today, Leads, a lead, a deal, sheets and Account, in light and dark, with and without Liquid Glass; Today and a sheet at double text size; the button saving, failing and trying again, frame by frame. Found and fixed there: the button crashed while moving, the clock vanished on light pages after scrolling, and words flickered as they changed. **Still to check:** Sign In, App Lock and voice with the new top, Reduce Motion, a release build, an iPhone.
  - **Stays on the website unless the owner asks:** integrations and API keys, the website builder, lead forms, property portals and company settings.

## Owner actions pending

1. **Register the staging app in Firebase (done for Android 2026-12-24; iPhone still to do):** `com.estateos.app.staging` in `estateos-staging`. (The dev app, `com.estateos.app.dev`, is registered, and its `google-services.json` is uploaded to EAS as the secret file variable `GOOGLE_SERVICES_JSON`.) iOS needs `GoogleService-Info.plist` per variant, uploaded as `GOOGLE_SERVICE_INFO_PLIST`.
2. **Confirm the app IDs** before any store upload.
3. **Approve the paid accounts** before M7: Apple Developer ($99 per year) and Google Play ($25 one-time).
4. **Approve merging `feature/mobile-app` into `main`** when wanted. No database migration so far; the new routes are `/api/me` and `/api/mobile/...` (config, leads, lead-form, inbox).

## How to work here

- **Web checks:** `npx tsc --noEmit`, `npx eslint`, `npm run build`, `npm test`.
- **Mobile checks** (run in `apps/mobile`): `npm run typecheck`, `npm run lint`, `npm test`, `npx expo-doctor`.
- **Bundle check:** `APP_VARIANT=staging npx expo export --platform android --output-dir <scratch dir>`.
- **On a new computer:** clone, `git checkout feature/mobile-app`, `npm install` at the root and in `apps/mobile`. Before the first type check, run `npx expo customize tsconfig.json` in `apps/mobile` (or start Metro once): it generates the git-ignored route types, without which `(tabs)/_layout.tsx` fails to type check. Copy `.env.local` privately (never through git or chat). Local data (`.local-data/`, including demo data and the connected inbox) is not in git: run `npm run seed:demo` and reconnect the inbox. `npm run dev:local` also needs Java and the Firebase CLI; the phone needs `adb` and USB debugging allowed for that computer.
- **Testing on the owner's phone** (the laptop has too little memory for the emulator): EAS development build, installed once; then `npm run dev:local` and `npm run mobile:start:usb` each session. A new build is only needed when native code or packages with native code change. Check new packages for an `android/` or `ios/` folder first.
- **Emulator suites:** give each run its own TEMP/TMP:

  ```bash
  W=$(cygpath -w "$PWD/.tmp/e2e-temp-mobile-$$-$RANDOM"); mkdir -p "$W"
  TEMP="$W" TMP="$W" npm run test:auth:emulator
  ```
- Read the Expo SDK 58 docs (`https://docs.expo.dev/versions/v58.0.0/`) before using an Expo API, and the bundled Next.js docs (`node_modules/next/dist/docs/`) before writing route code.
- **Add native packages with `npx expo install`.** It can't edit `app.config.ts`, so add config plugins by hand. It exits with code 2 when it tries to, which is harmless.
- **After installing packages, run `npx expo-doctor`.** If React Native drifts from the SDK's expected patch, run `npx expo install --fix`.

## Pitfalls already hit (save the time)

- **Unsigned emulator tokens.** The Firebase Auth Emulator issues unsigned ID tokens (`header.payload.`), so the bearer shape check allows an empty signature. Firebase Admin still rejects unsigned tokens outside the emulator.
- **React Native Firebase v27 on iOS** needs `expo-build-properties` with `ios.useFrameworks: "dynamic"`; static frameworks fail to build.
- **TypeScript 6** defaults `types` to `[]`. The mobile `tsconfig.json` lists `["jest", "node"]`.
- **React Native 0.88 `TextInput` refs:** type them as `ComponentRef<typeof TextInput>`.
- **React Native Testing Library v14** made `render` and `fireEvent` async, so `await` them. Use `toBeDisabled()` and `toBeBusy()`; `toHaveAccessibilityState` was removed.
- **React Compiler lint** (`react-hooks/refs`) refuses refs read during render. Keep such values in state, as the session `notice` does.
- **Windows file locks.** Renaming a folder that the editor is watching can fail with "Permission denied"; copy, then delete.
- **Kotlin for React Native Firebase on Android.** Its Firebase BoM ships `firebase-auth` built with Kotlin 2.4, which React Native 0.88's default Kotlin 2.2 cannot read (`compileDebugKotlin` fails on metadata 2.4.0). `app.config.ts` sets `expo-build-properties` `android.kotlinVersion: "2.3.21"`; Expo then picks KSP 2.3.x itself.
- **Local Android builds on Windows need long paths.** `react-native-worklets` creates C++ object paths near 300 characters. Enable `LongPathsEnabled` (admin), install CMake 3.31 or later from Android Studio's SDK Tools (its Ninja supports long paths; 3.22.1 does not), and point the build at it with `cmake.dir` in the git-ignored `apps/mobile/android/local.properties`. `expo prebuild --clean` rewrites that file.
- **Metro "Failed to start watch mode" on Windows.** Metro's fallback watcher walks every folder and gives up after 4 minutes; a Gradle build running alongside made it time out. `metro.config.js` blocks native build output (`android/`, and `build`, `.cxx` and `.gradle` inside packages).
- **`eas init` cannot write to `app.config.ts`.** With a dynamic config, add `owner` and `extra.eas.projectId` by hand (project `@estateosapp/estateos`).
- **Reanimated under Jest** needs `resolver: "react-native-reanimated/jest/resolver.js"` and the `react-native-reanimated/mock` in `jest.setup.js` (both in `apps/mobile/package.json`).
- **React Compiler lint and Reanimated:** assigning `shared.value = ...` in a handler fails `react-hooks/immutability`; use `shared.set(...)` and `shared.get()`.
- **jest-expo mocks native modules,** so `requireOptionalNativeModule` finds them under Jest; do not test the "missing module" fallback by asserting null there.
- **Strict TypeScript across shared files:** the app's `noUncheckedIndexedAccess` also checks web files reached through `packages/shared` (a regex match index in `inbox/whatsapp-templates.ts` needed a guard).
- **Use what ships with Expo first.** `expo-file-system` (in every Expo build) picks files (`File.pickFileAsync`), downloads with headers and previews files (`File.preview`); `expo-document-picker` and `expo-sharing` were not needed.
- **A native module missing from the installed build must not even be loaded.** In development, Metro reports a module that throws while loading as a crash ("Cannot find native module"), even inside `try`/`catch`, when it is first required after start-up. Check the native side first (`requireOptionalNativeModule("ExpoLocalAuthentication")`, `TurboModuleRegistry.get("AudioAPIModule")` or `"NativeRNFBTurboCrashlytics"`), then `require` the package.
- **EAS Android builds were killed while linking Skia** ("Gradle build daemon disappeared unexpectedly", 2026-12-15), on a 15.6 GB builder. `plugins/with-gradle-memory.js` fixes it: Skia's native code without debug information (`-g0`), development builds for `arm64-v8a` only (other builds `armeabi-v7a,arm64-v8a`, no emulator ABIs), two Gradle workers and in-process Kotlin. To read an EAS build log, download its `logFileUrls` entry with `curl --compressed` (it is served Brotli-compressed).
- **Reanimated CSS transitions take `cubicBezier()`**, not a CSS `"cubic-bezier(...)"` string: the string throws on device ("Invalid predefined timing function") while Jest, which mocks Reanimated, passes.
- **Skia's JavaScript crashes an older build on import** ("RNSkiaModule could not be found"). The chart and donut live in `performance-chart.tsx` and `sources-donut.tsx` and load only when `TurboModuleRegistry.get("RNSkiaModule")` finds it; otherwise the dashboard shows plain bars and the total.
- **`AppState.currentState` can be "unknown" at launch** (and is not "active" under Jest). Treat only "background" and "inactive" as hidden.
- **Toggle chips in tests:** React Native Testing Library's `toBeChecked()` does not accept the `togglebutton` role; check `accessibilityState` instead.
