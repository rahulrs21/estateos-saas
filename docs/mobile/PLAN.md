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
| Status | Not merged. Pushing `main` auto-deploys staging, so merging needs the owner's approval. |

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
| M6 | AI Copilot: chat (`expo/fetch` streaming), then a voice spike | **In progress:** chat done; voice spike next | |
| M7 | Hardening: Crashlytics, accessibility, performance, Maestro, biometric lock, icons and splash, store listings, TestFlight and Play internal testing | Planned | |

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

## M6 AI Copilot (in progress)

**Done:** chat (details in [../MOBILE_APP.md](../MOBILE_APP.md#ai-copilot-m6)): the `copilot` and `copilot-history` screens, `api.stream()` with Expo's native fetch, shared stream and card schemas (`src/modules/mobile/copilot.ts`, guarded against drift by `tests/mobile-copilot.test.ts`), and native rendering of the shared Markdown subset. `ai/markdown.ts` needed strict-index guards (no behaviour change; the 143 AI tests pass).

### Voice spike (in progress)

**Question:** can the phone do what the web's voice mode does: stream the microphone to Deepgram Flux (`wss://api.deepgram.com/v2/listen`, 16 kHz, 16-bit little-endian PCM, the short-lived token as the `bearer` subprotocol) and play ElevenLabs' streamed speech (24 kHz 16-bit PCM over `stream-input`), with interruption, echo cancellation and the phone's audio session?

**What the server already gives:** `POST /api/voice/deepgram-token` and `/api/voice/tts-token` use the same request checks as the chat (bearer sign-in works), refuse voice when the month's allowance is used, and never expose the API keys. The questions still go through `POST /api/ai/chat` (`mode: "voice"`). **This environment has no voice keys:** `.env.local` has no `DEEPGRAM_API_KEY`, `ELEVENLABS_API_KEY` or `ELEVENLABS_VOICE_ID`, and both are paid services (owner approval and accounts).

**Library:** `react-native-audio-api` 1.0.2 (Software Mansion; the Web Audio API for React Native, so the web engine's design carries over): `AudioRecorder.onAudioReady` delivers float PCM chunks at a requested rate (16 kHz, may differ by hardware), `AudioBufferQueueSourceNode` plays queued chunks back to back, `AudioManager` handles permission and the iOS session (`playAndRecord`, `voiceChat`, `defaultToSpeaker`). Echo cancellation: Android `androidInputPreset: "voiceCommunication"`, iOS `iosVoiceProcessing: true`. Configured with the microphone only (no background audio, no foreground service). Needs a development build.

**Done:** `features/voice/pcm.ts` (float to and from 16-bit PCM, resampling, level, chunk timing; tested) and a developer-only **Voice check** (Account → Developer): it records the microphone exactly as voice mode would send it, then plays it back exactly as streamed speech would arrive, and shows the delivered sample rate, chunk timing, data rate and whether playback was smooth. Nothing leaves the phone.

**Decision after the check on a real phone:**
- If the microphone delivers steady 100 ms chunks and playback is smooth: build **live voice** as on the web (port `voice-engine.ts`: Deepgram socket with turn detection, sentence-by-sentence ElevenLabs speech, barge-in through the level meter), once the voice keys exist.
- If not: **hold to talk** (record while the button is held, then send the clip to speech-to-text and speak the answer), which tolerates uneven chunks.
- Either way: the owner's approval and accounts for Deepgram and ElevenLabs, then voice keys in `.env.local` and, for staging, App Hosting secrets.

**Later, if agents ask:** "Ask about this lead" from the lead screen; inventory screens so property, listing and project cards open on the phone.

All times are shown as Dubai 12-hour time ("10:41 AM"). Use the shared `format-date.ts` helpers.

## Owner actions pending

1. **Register the staging app in Firebase:** `com.estateos.app.staging` in `estateos-staging`. (The dev app, `com.estateos.app.dev`, is registered, and its `google-services.json` is uploaded to EAS as the secret file variable `GOOGLE_SERVICES_JSON`.) iOS needs `GoogleService-Info.plist` per variant, uploaded as `GOOGLE_SERVICE_INFO_PLIST`.
2. **Confirm the app IDs** before any store upload.
3. **Approve the paid accounts** before M7: Apple Developer ($99 per year) and Google Play ($25 one-time).
4. **Approve merging `feature/mobile-app` into `main`** when wanted. No database migration so far; the new routes are `/api/me` and `/api/mobile/...` (config, leads, lead-form, inbox).

## How to work here

- **Web checks:** `npx tsc --noEmit`, `npx eslint`, `npm run build`, `npm test`.
- **Mobile checks** (run in `apps/mobile`): `npm run typecheck`, `npm run lint`, `npm test`, `npx expo-doctor`.
- **Bundle check:** `APP_VARIANT=staging npx expo export --platform android --output-dir <scratch dir>`.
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
- **Toggle chips in tests:** React Native Testing Library's `toBeChecked()` does not accept the `togglebutton` role; check `accessibilityState` instead.
