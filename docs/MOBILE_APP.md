# EstateOS Mobile App

A native iOS and Android app for agents in the field. It is built with Expo (SDK 58) and React Native, and talks to the same EstateOS server, permissions and tenant rules as the web.

## Status

| Phase | Scope | State |
|---|---|---|
| M0 | Foundation: `apps/mobile`, `packages/shared`, purity guard, app variants, tokens | Done |
| M1 | Server accepts Firebase ID tokens (`Authorization: Bearer`) next to session cookies; public `/api/mobile/config` | Done |
| M2 | App shell: design system, sign-in, organization switcher, tabs, API client | Next |
| M3 | Leads and pipeline | Planned |
| M4 | Inbox (WhatsApp and email) | Planned |
| M5 | Tasks and push notifications (FCM through firebase-admin), including device registration | Planned |
| M6 | AI Copilot: chat, then voice after a spike | Planned |
| M7 | Hardening, store listings, TestFlight and Play internal testing | Planned |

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

## Variants

| Variant | App name | App ID | Deep-link scheme | Server |
|---|---|---|---|---|
| development | EstateOS Dev | `com.estateos.app.dev` | `estateos-dev` | `http://10.0.2.2:3000` (the Android emulator's address for this computer) |
| staging | EstateOS Staging | `com.estateos.app.staging` | `estateos-staging` | estateos-staging App Hosting |
| production | EstateOS | `com.estateos.app` | `estateos` | must be set with `EXPO_PUBLIC_API_URL` (no production backend yet) |

- `APP_VARIANT` selects the variant. EAS sets it per build profile, and it defaults to `development`.
- `EXPO_PUBLIC_API_URL` overrides the server, for example your computer's LAN address when testing on a physical phone.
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

The app uses native modules (expo-dev-client now, React Native Firebase from M1 and M2), so it runs in a **development build**, not Expo Go. Build one with `npx eas-cli@latest build --profile development --platform android` (or `ios`). Android can also build locally with `npm run android` if Android Studio is installed. iOS builds run in EAS's cloud, so no Mac is needed.

## Security rules for the app

- The app holds no secrets. Everything in `app.config.ts` `extra` and `EXPO_PUBLIC_*` ships inside the app binary.
- The app signs in with Firebase Auth and sends a fresh ID token as `Authorization: Bearer`. The server verifies it, including the revocation check, and derives the organization and role itself, exactly as for the web. Client-supplied organization IDs remain a stale-form check only. The full rules are in [AUTHENTICATION.md](AUTHENTICATION.md#mobile-app-bearer-tokens).
- A request with an `Authorization` header never uses the session cookie. Only such requests skip the browser CSRF token, and the cookie sign-in and logout endpoints refuse them.
- `GET /api/mobile/config` (public) gives the app its version policy. Set `MOBILE_MIN_SUPPORTED_VERSION` to force old builds to update, and `MOBILE_LATEST_VERSION` to suggest it. Both default to `0.1.0`. The app applies them with `updateRequirement()` from `@estateos/shared/mobile`.
- Device registration for push (a `MobileDevice` table) moved from M1 to M5, where push needs it. That keeps schema and connector changes, and a staging migration, out of this branch until they are used.
- Push notification payloads will carry only record IDs and a short title, never lead details. The record is authorized again when it opens.

## Accounts needed before store builds

These are paid or console steps, and each needs the owner's approval:

- Apple Developer Program ($99 per year)
- Google Play Console ($25 one-time)
- An Expo account (the EAS free tier to start)
- In the Firebase console (staging project): register the iOS and Android apps, and upload the APNs key
