# Video calls

Video calls for the team and for clients, inside EstateOS (`/video`). Audio and video run on
[LiveKit](https://docs.livekit.io), an open-source WebRTC server used either as LiveKit Cloud or on
your own server. EstateOS decides who may join, and LiveKit carries the media.

The external Zoom, Google Meet and Teams links under Communications > Meetings are separate and unchanged.

## What it does

- Start now or schedule. Invited colleagues' EstateOS rings for a minute (answer, audio only, decline).
- Clients join from a link in the browser, with no app or account. A waiting room is on by default.
- Grid and speaker view, pinning, screen sharing, chat, raised hands, device choice, mute and remove.
- Backgrounds: blur or an office photo, chosen before joining or in the call's settings, for staff and guests. The
  picture is worked out on the person's own device, and every file it needs is served by EstateOS. If a background
  fails to start, the camera stays off instead of showing the real room.
- Sound: voices are lifted and evened out in the browser's audio mixer, with a limiter against distortion
  (`components/sound.ts`). "Call volume" in the call's settings goes from 0 to 200% and is remembered on the device.
  A speaker can be chosen only where the mixer supports it (Chrome and Edge).
- Ringing: an invited colleague hears a ringtone for up to a minute (`components/ringtone.ts`), also when EstateOS is in
  a background tab, and Android phones vibrate. Browsers allow the sound once the person has clicked or tapped in
  EstateOS since opening it; until then the card says so and the ring starts at the first tap. A locked phone or a closed
  EstateOS is reached by [push](#push).
- Phones: no phone browser lets a website share the screen. On a phone the Share button offers a photo (shown to the
  others as a shared screen) or the back camera. The back camera never has a background.
- The client link card shown while the host is alone can be minimised to a small bar and maximised again.
- Past calls come 20 to a page. The page is in the address (`/video?page=2`), so going back from a call keeps the place.
- The call continues in a small floating window while staff work on other pages.
- Start a call from a lead or contact. A lead's timeline records it, and it counts as the first response.
- Afterwards: who joined and when, the length, and notes.

Not included: recording, saved chat (messages exist only during the call), dialling in
by phone, and sending the link automatically. Staff copy the link or open WhatsApp with the text filled in.

## Access

| | Team call | Client call |
| --- | --- | --- |
| See, join, invite, let guests in | host and invited colleagues | also the lead's assigned agent, owners and administrators |
| Edit, cancel, end for everyone, mute, remove, notes, change the link | host | host, owners and administrators |

The rules are enforced in the database operations (`dataconnect/connector-messaging/video-calls.gql`, built from
`scripts/sql-templates/video-calls.gql.template`) and again before any room token is signed. An owner who is not
invited cannot see a team call. Creating, inviting, ending and guest decisions are written to the audit log.

A room token is for one person and one room and is valid for 10 minutes to connect. The name and role are inside
its signature, so a guest cannot present themselves as staff. When someone joins, LiveKit's webhook makes the
server check them again. A member whose EstateOS access is removed during a call stays until they leave or are
removed from the call.

## Client links

`/call/<key>`: the call's ID and a signature made with the LiveKit secret. Nothing that opens a call is stored.
"Replace the link" raises the call's link version, and the old link stops working. Changing `LIVEKIT_API_SECRET`
invalidates every link. A wrong link, a replaced one and a missing call all look the same. Before joining, a guest
sees only the company, the title and the host's name, so do not put private details in the title.

Joining is rate limited per address and per call, and one call accepts at most 50 guests in total and 50 people at once.

## Setup

1. Create a LiveKit Cloud project, or run your own server (it needs a domain, TLS and open UDP ports).
2. Set three server-only values: `LIVEKIT_URL` (`wss://...`), `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`.
   Hosted: create the secrets in Secret Manager first, then uncomment the lines in `apphosting.staging.yaml`.
   A reference to a secret that does not exist fails the build.
3. In LiveKit, add the webhook `<APP_ORIGIN>/api/video/webhook`, signed with the same key.
   Without it, calls still work, but client join times are missing and empty calls end only when someone opens the list.
4. Deploy the database schema and both connectors before the app (docs/STAGING_DEPLOYMENT.md). The change only adds tables.

Until the values are set, the pages say video calls are not set up, and the server refuses to create one.

**UAE rules.** Internet calling is regulated by the TDRA. Whether video calls inside a business web application need a
licensed provider was not settled by the public sources checked in December 2026. Get an answer from the TDRA or a
telecoms lawyer before using this with real clients. Some UAE networks may also restrict call traffic, so test on
du and e& connections.

## API

Members (session; changes also need the CSRF token and company header): `GET/POST /api/video/calls`,
`GET/PUT /api/video/calls/:id`, `POST /api/video/calls/:id/{join,end,cancel,decline,invite,notes,link,moderate}`,
`POST /api/video/calls/:id/guests/:guestId`, `GET /api/video/subject`, `GET /api/video/ringing`.
Guests (signed link): `GET /api/public/video-calls/:key`, `POST .../guests`, `GET .../guests/:guestId` with `X-Guest-Token`.
LiveKit (signed): `POST /api/video/webhook`.

When the last person leaves, the room closes after a minute. A planned call whose time is not over returns to
Scheduled; any other call ends.

## Push

Call alerts reach a device that is locked, showing another app, or has EstateOS closed. Each person turns them on per
device, on the Video calls page or in the notification bell, and can send a test.

- Sent with Firebase Cloud Messaging through the server's own account: no key or extra service. `src/modules/push`.
- `WebPushDevice`: one row per browser, for one member of one company; the last sign-in or company on it wins. Tokens are
  read only by the server. Signing out ends all of a person's sessions, so it removes all of their devices.
- The message has the colleague's name and IDs. The call's title is left out: it may name a client.
- `public/push-sw.js` shows it. It repeats the alert every 5 seconds for up to a minute and stops when the call is
  answered elsewhere, declined or over; then it says "Missed video call" if nobody answered. It handles notifications
  only and never stores pages. If EstateOS is on the screen, only its own card is shown.
- The sound is the device's notification sound: a website cannot play its own ringtone on a locked phone, override
  silent mode or Do Not Disturb, or show a full-screen call. The phone app gets its own push ([Phone app](#phone-app)).
- iPhone and iPad (iOS 16.4 or later): only after EstateOS is added to the home screen from Safari and opened from there.
- Apple may stop the repeats early, so an iPhone can alert only once.
- Not sent in local development. Deploy order: database, connector, app.

## Phone app

The EstateOS app joins the same calls, in the same rooms and through the same routes (`/api/video/...`), so every rule
above holds there too. Code: `apps/mobile/src/features/video`, `src/api/video-calls.ts`, `app/(app)/video-call*`.

- **Library:** `@livekit/react-native`, loaded with the first call and only if the installed build has it. An older build
  can list, plan and share calls, but says to update instead of joining, and never starts a call that would ring people.
- **Same rules as the web:** requests, limits and room messages (chat, raised hands) come from `video-calls/model.ts`
  and `room-messages.ts`, shared through `packages/shared/src/video.ts`.
- **The call lives above every screen** (`video-call-provider.tsx`): full screen or a small bar, so it goes on while the
  member opens a lead. Android's Back makes it small and never hangs up. Another company or signing out leaves it.
- **In the call:** microphone, camera, front or back camera, sound output, raised hand, chat, who is there, letting
  guests in, muting and removing (for those who may), inviting, sharing the client link, leaving or ending for everyone.
  Screens shared from a computer are shown large.
- **Permissions** are asked when joining. Refusing the microphone or camera still joins, without it.
- **The camera is off while the app is in the background** and comes back with it. iPhone keeps the sound going
  (background mode `audio`). Android has no foreground service here, so it may silence the microphone after a while in
  another app.
- **Ringing:** a card with Answer, Audio Only and Decline; the phone vibrates and makes no sound of its own, which
  Android would play even on silent. With the app closed, a push (`mobile/server/push.ts`, `ringMobileDevices`) goes out
  at once, with fixed words and IDs only, and expires with the ring. It sounds like any other notification.
- **Not on the phone:** background blur or office picture, sharing the phone's screen or photos, a full-screen call on a
  locked phone.

## Testing

- `npm run test:video`: rules, links and configuration. The database permissions run with `npm run test:dataconnect`.
- `VIDEO_E2E_PART=extras`, `=sound`, `=ring`, `=push`, `=mobile` or `=calls` runs a part of the browser suite: client link, backgrounds
  and phone sharing; how loud a call plays; the ringtone; push alerts; phone widths (nothing scrolls sideways) and past-call pages; or everything else.
- `npm run test:video:e2e`: three browsers in real calls on a local LiveKit server. Put `livekit-server` from the
  [official releases](https://github.com/livekit/livekit/releases) in `.tmp/livekit`, or set `LIVEKIT_SERVER_BIN`.
  `VIDEO_E2E_UNCONFIGURED=1` checks the "not set up" state instead.
- By hand: run `livekit-server --config <file>` with your own key and a secret of at least 32 characters, and set
  `LIVEKIT_URL=ws://127.0.0.1:7880` in `.env.local`. Unencrypted `ws://` works for this computer only, never in production.
