# EstateOS Mobile: Plan, Decisions and Progress

This is the handoff document for the mobile app. Read it first, then [../MOBILE_APP.md](../MOBILE_APP.md) for architecture details, and [../AUTHENTICATION.md](../AUTHENTICATION.md#mobile-app-bearer-tokens) for the server-side token rules.

Last updated: 2026-12-09, after M2.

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
| Branch | `feature/mobile-app`, created from main at `26a4248` |
| Folder | A separate git worktree, `C:\Users\Rifam\Desktop\estateos-mobile` |
| Shared folder | `C:\Users\Rifam\Desktop\estateos` is used by another session for web work (on `main`). Do not edit or commit there. |
| Status | Not pushed and not merged. Pushing `main` auto-deploys staging, so merging needs the owner's approval. |

The worktree has its own `node_modules` (installed with `npm ci`) and `apps/mobile/node_modules`. `next-env.d.ts` was copied over. There is no `.env.local`; never copy secrets.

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
   | development | `com.estateos.app.dev` | `estateos-development-f8c93` | `http://10.0.2.2:3000` |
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

## Progress

| Phase | Scope | State | Commit |
|---|---|---|---|
| M0 | Expo app, variants, `packages/shared`, purity guard, design tokens, docs | Done | `4c53e37` |
| M1 | Bearer ID-token auth, `cookieSessionOnly`, `/api/mobile/config`, version policy | Done | `d11d747` |
| M2 | `/api/me`, sign-in and reset, API client, Query setup, native tabs (Home, Account), company switcher, blocking screens, design system | Done in code; **not yet run on a device** | `825eb71` |
| M3 | Leads and pipeline | **Next** | |
| M4 | Inbox (WhatsApp and email) | Planned | |
| M5 | Tasks, device registration, push (FCM through firebase-admin) | Planned | |
| M6 | AI Copilot: chat (`expo/fetch` streaming), then a voice spike | Planned | |
| M7 | Hardening: Crashlytics, accessibility, performance, Maestro, biometric lock, icons and splash, store listings, TestFlight and Play internal testing | Planned | |

**Verified at M2:**
- Web: lint, typecheck, `npm run build`, and the full `npm test` (21 suites) pass.
- The Auth Emulator HTTP suite passes 9 of 9.
- Mobile: `tsc`, `expo lint`, 35 Jest tests, `expo-doctor` (20/20), and Android and iOS `expo export` bundles all pass.

## Next: M3 Leads and pipeline

Existing endpoints, all bearer-ready, under `/api/leads`:
- List and create: `GET`/`POST /api/leads` (filters through `parseLeadApiQuery`)
- Configuration: `/api/leads/configuration` (pipelines and stages)
- One lead: `GET`/`PATCH /api/leads/[leadId]`
- Status and stage: `/status` (PATCH) and `/stage` (POST, by `pipelineStageId`)
- Details: `/activities`, `/notes`, `/follow-up(s)`, `/viewings`, `/assignment`, `/archive`, `/properties`, `/property-interest`

Suggested order:
1. **Shared shapes.** Add zod response schemas for the list and detail views to `src/modules/mobile/api.ts`, built from the real server return types. Prefer re-exporting existing pure lead files (`leads/types.ts`, `presentation.ts`, `format-date.ts`, `status.ts` are already shared).
   - `leads/validation.ts` and `crm-validation.ts` import `../organizations/server/identifiers`, which is pure (6 lines), so they can probably be shared. Run `npm run test:shared` to confirm.
2. **Leads list.**
   - A Leads tab using `@shopify/flash-list` (install with `npx expo install`).
   - Search, stage and assignee filters, infinite scroll, and pull-to-refresh.
   - Skeleton rows and an empty state.
   - Query keys: `[companyId, "leads", filters]`.
3. **Lead detail.**
   - A header with the stage.
   - Quick actions: call (`tel:`), WhatsApp (in-app inbox later; for now the lead's phone), and email.
   - Timeline (activities), notes, follow-ups, and property matches.
4. **Stage changes** from a native form sheet. Mirror the web's logic in `src/modules/leads/components/lead-actions.tsx`: stage IDs when pipelines exist, otherwise statuses. Use an optimistic update with haptics, and roll back on error.
5. **Create and edit a lead** with the shared zod schemas, so validation matches the web exactly.
6. **Toast component** for "Lead updated" style feedback.
7. **Tests:** schema tests, component tests, and a server test proving the list and detail responses parse with the app's schemas.

All times are shown as Dubai 12-hour time ("10:41 AM"). Use the shared `format-date.ts` helpers.

## Owner actions pending

1. **Register the apps in Firebase** (Project settings, then Your apps, then Add app):
   - `com.estateos.app.dev` in `estateos-development-f8c93`
   - `com.estateos.app.staging` in `estateos-staging`

   Save `google-services.json` and `GoogleService-Info.plist` to `apps/mobile/firebase/<variant>/` (git-ignored). For EAS builds, add them as file variables `GOOGLE_SERVICES_JSON` and `GOOGLE_SERVICE_INFO_PLIST`.
2. **Decide how to make the first development build:** locally with Android Studio (`npm run android` in `apps/mobile`), or EAS with a free Expo account.
3. **Confirm the app IDs** before any store upload.
4. **Approve the paid accounts** before M7: Apple Developer ($99 per year) and Google Play ($25 one-time).
5. **Approve merging `feature/mobile-app` into `main`** when wanted. M0 to M2 need no database migration; `/api/me` and `/api/mobile/config` are new routes only.

## How to work here

- Run commands from the worktree.
- **Web checks:** `npx tsc --noEmit`, `npx eslint`, `npm run build`, `npm test`.
- **Mobile checks** (run in `apps/mobile`): `npm run typecheck`, `npm run lint`, `npm test`, `npx expo-doctor`.
- **Bundle check:** `APP_VARIANT=staging npx expo export --platform android --output-dir <scratch dir>`.
- **Emulator suites:** give each run its own TEMP/TMP, because the other session's emulators wipe the shared temp folder:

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
- **Shared git index.** Never commit in the shared `estateos` folder. Its git index is shared with the other session.
