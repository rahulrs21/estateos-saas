# Store listing drafts (App Store and Google Play)

Drafts for the owner to review before the first store upload (M7). Nothing here is submitted. Text marked
**(check)** depends on a decision or a fact only the owner can confirm. The privacy wording is a starting
point for the operator's legal adviser, like the web's legal pages (`src/modules/legal/legal-page.tsx`).

Character limits are checked by `node apps/mobile/scripts/check-store-listing.mjs` (run at the repo root).

## Listing text

### Names

| Field | Store | Limit | Draft |
|---|---|---|---|
| App name | Both | 30 | EstateOS |
| Subtitle | App Store | 30 | Real estate CRM for agencies |
| Short description | Google Play | 80 | Leads, WhatsApp inbox, follow-ups and an AI copilot for real estate agencies. |
| Promotional text | App Store | 170 | Your leads, customer conversations and follow-ups in your pocket, with an AI copilot that answers from your own CRM. Sign in with your EstateOS account. |
| Keywords | App Store | 100 | real estate,crm,leads,property,agent,brokerage,whatsapp,inbox,follow-up,dubai,uae,realtor |

### Description (both stores, up to 4,000 characters)

<!-- description:start -->
EstateOS is the CRM for real estate agencies. The app puts your leads, customer conversations and follow-ups on your phone, so you can answer a buyer between viewings and never lose track of a lead.

You need an EstateOS account from your agency to sign in. Agencies set up their company on the EstateOS website and invite their team.

LEADS
• See your leads with search and filters: your own, new today and overdue follow-ups
• Open a lead to see the enquiry, requirements, contact details and full history
• Move leads through your pipeline, with the same stage rules as your team's web workspace
• Add notes, schedule follow-ups and mark them done
• Create and edit leads, and assign them to agents (managers and administrators)
• Call, WhatsApp or email a lead with one tap

INBOX
• Reply to WhatsApp and email conversations from your agency's connected channels
• Send approved WhatsApp templates, photos and documents
• Assign conversations, change their status and keep internal notes for your team
• Link a conversation to a lead, or create a lead from it

TASKS AND NOTIFICATIONS
• Your follow-ups and tasks in one list, grouped by when they are due
• Notifications for new leads, assignments, messages and approvals

AI COPILOT
• Ask questions about your leads, follow-ups, listings and projects in plain words
• Answers come only from what you are allowed to see in your agency's EstateOS
• Talk to the Copilot hands-free with voice mode, where your agency has it set up
• The Copilot only reads; it never changes your records

BUILT FOR TEAMS
• Each person sees only what their role allows, checked on the server for every request
• Optional app lock with Face ID, fingerprint or your phone's screen lock
• Light and dark mode, large text and screen reader support

EstateOS is made for agencies in the UAE, with Dubai time throughout.
<!-- description:end -->

### What's new (first release)

First release of the EstateOS app: leads, inbox, tasks, notifications and the AI Copilot.

### Store details

| Field | App Store | Google Play |
|---|---|---|
| Primary category | Business | Business |
| Secondary category | Productivity | (none) |
| Price | Free | Free |
| In-app purchases | None | None |
| Ads | None | "No, my app does not contain ads" |
| Support URL | **(check)** a page on the EstateOS website, e.g. `https://<domain>/support` | Same, plus a support email |
| Marketing URL | `https://<domain>/` **(check)** | Website: same |
| Privacy policy URL | `https://<domain>/privacy` | Same |
| Account deletion URL | (not asked; see below) | `https://<domain>/data-deletion` |
| Copyright | **(check)** © 2026 the operator's legal entity (`ESTATEOS_LEGAL_ENTITY`) | (none) |

## Privacy answers

What the app handles, from the code (M2 to M7). The web already handles the CRM data; the app adds the last
four rows.

| Data | Where it comes from | Where it goes | Why |
|---|---|---|---|
| Name, email, Firebase user ID | Sign-in | Firebase Authentication, EstateOS server | The account |
| Customer data: leads, contacts, notes, follow-ups | Entered by agency staff | EstateOS server (Google Cloud) | The service |
| Messages and files (WhatsApp, email, photos, documents, video) | Customers; staff replies and attachments picked from the phone | EstateOS server, then WhatsApp (Meta) or the connected mailbox | The inbox |
| Copilot questions and answers | Typed or spoken by staff | EstateOS server, Anthropic (the AI model) | The Copilot |
| Voice audio (voice mode only) | Microphone, only while voice mode is open | Deepgram (speech to text) and ElevenLabs (the spoken answer), with short-lived tokens; never stored on the phone | Voice mode |
| Push token | Firebase Cloud Messaging | EstateOS server (`MobileDevice`), removed at sign-out | Notifications |
| Crash reports | The app (Firebase Crashlytics): error, stack, device model, OS, app version | Firebase (Google) | Fixing crashes; no name, email, company or customer data is attached |
| App lock | Face ID, fingerprint or screen lock | Checked by the phone only; EstateOS never receives biometrics | The app lock |

No tracking: no advertising SDKs, no cross-app tracking, no data sold, no analytics beyond crash reports.

### Apple App Privacy ("nutrition label")

Answer **"Yes, we collect data"**, with **no data used to track you**. For each type: purpose **App Functionality**.

| Category | Data type | Linked to the user? |
|---|---|---|
| Contact Info | Name, Email Address | Yes |
| User Content | Emails or Text Messages; Photos or Videos; Audio Data (voice mode); Other User Content (leads, notes, Copilot questions) | Yes |
| Identifiers | User ID | Yes |
| Identifiers | Device ID (the push token) **(check)**: Apple does not always count push tokens; declaring it is the cautious choice | Yes |
| Diagnostics | Crash Data | No (no user ID is attached) |

Not collected: location, contacts (the phone's address book is never read), health, financial info, browsing
or search history, purchases, sensitive info. Customer details that agencies enter are reported as Other User
Content.

### Google Play Data safety

- **Does your app collect or share user data?** Yes, collects. **Shared:** none (Google, Meta, Anthropic, Deepgram and ElevenLabs process data on EstateOS's behalf as service providers, which Play does not count as sharing).
- **Encrypted in transit:** Yes. Release builds refuse any API address that is not `https://` (`app.config.ts`); sockets use `wss://`.
- **Can users ask for their data to be deleted?** Yes: `https://<domain>/data-deletion`.

| Play category | Data type | Collected | Optional? | Purpose |
|---|---|---|---|---|
| Personal info | Name, Email address, User IDs | Yes | Required | App functionality, Account management |
| Messages | Emails, Other in-app messages | Yes | Required for the inbox | App functionality |
| Photos and videos | Photos, Videos | Yes | Optional (only those sent) | App functionality |
| Audio | Voice or sound recordings | Yes, processed ephemerally **(check)** Deepgram's and ElevenLabs' retention settings | Optional (voice mode) | App functionality |
| Files and docs | Files and docs | Yes | Optional (only those sent) | App functionality |
| App info and performance | Crash logs, Diagnostics | Yes | Required **(check)**, or add a switch to turn crash reports off | App functionality |
| Device or other IDs | Device or other IDs (push token) | Yes | Optional (notifications) | App functionality |

### Account deletion

People cannot create an EstateOS account in the app: companies sign up on the website and invite their team.
Apple's rule 5.1.1(v) (in-app account deletion) and Play's account deletion requirement apply to apps that
create accounts, so neither strictly applies. Play still asks for a deletion URL; use `/data-deletion`. If the
app ever adds sign-up, add "Delete account" to Account first.

## Privacy policy: addition for the app (draft)

The web's `/privacy` page is the policy both stores link to. It does not yet mention the app's notifications,
crash reports, voice mode or app lock, or Deepgram and ElevenLabs (the web's voice mode uses them too). Draft
section to add to `src/app/(public)/privacy/page.tsx` after "How we use it", once the owner and their adviser
approve it, and update `LAST_UPDATED`:

> **The EstateOS mobile app**
>
> - **Notifications:** if you allow them, the app registers your phone with Firebase Cloud Messaging so EstateOS can tell you when a lead is assigned to you or needs attention. Notifications carry only a short title and a record's ID; the details load when you open them. Signing out removes the phone.
> - **Crash reports:** the app sends crash reports to Firebase Crashlytics (Google): the error, where it happened, the device model, operating system and app version. Reports do not include your name, email, company or customer data.
> - **Voice mode:** when your agency has it set up and you open voice mode, the app streams your microphone to Deepgram to turn speech into text, and the Copilot's answer is spoken by ElevenLabs. The microphone is used only while voice mode is open, and audio is not stored on the phone. The question itself goes through EstateOS like a typed question.
> - **App lock:** if you turn it on, your phone checks your Face ID, fingerprint or screen lock. EstateOS never receives biometric data.
> - **Files:** photos and documents you choose to send are uploaded to EstateOS and sent to the customer. Files you open are kept in the app's temporary storage on your phone.

And in "Where data is stored and who processes it", add: "Deepgram (speech to text) and ElevenLabs (spoken
answers) for voice mode, only when an agency sets it up."

## App review

### Apple: App Review notes (draft)

> EstateOS is a business CRM for real estate agencies. Accounts are created by agencies on our website; there is no sign-up in the app.
>
> Demo account: **(check)** `<email>` / `<password>`, a member of the "EstateOS Review" demo company with sample leads, conversations and tasks.
>
> - Leads, Inbox, Tasks and the Copilot are tabs after sign-in. **(check)** The demo company's conversations: simulated conversations show only in development builds (`includeSimulated()` in `apps/mobile/src/api/inbox.ts`), so the review build needs a test WhatsApp number or mailbox connected to the demo company, or an owner-approved way to show simulated conversations for that company. Replies must never reach real people.
> - Voice mode (microphone) opens from the microphone button in the Copilot when the box is empty. **(check)** whether it is enabled on the review server.
> - The app lock (Face ID) is in Account > Security and is off by default.
> - Push notifications are sent when a lead is assigned to the signed-in member.

Sign in with Apple is not required: the app has no third-party or social sign-in (guideline 4.8).

### Google Play: App access

"All or some functionality is restricted": give the same demo account and the notes above.

### Demo company to prepare (owner, before review)

A company on the server the release build uses, with: two members (an owner and an agent), 15 to 20 sample
leads across stages, a few follow-ups due today and overdue, a few WhatsApp and email conversations on test
channels (see the inbox note above), and the Copilot enabled with a monthly allowance. No real customer data.

## Ratings and declarations

- **Age rating:** Apple 4+ and IARC "Everyone" are expected. In the questionnaires: no violence, sexual content, gambling, drugs or profanity in the app itself; **messaging: yes** (staff exchange messages with customers through WhatsApp and email); no unrestricted web browsing; no location sharing; no digital purchases.
- **Export compliance (Apple):** the app uses only standard HTTPS and the platforms' own encryption, which is exempt. Add `ITSAppUsesNonExemptEncryption: false` to `ios.infoPlist` in `app.config.ts` before the first iOS build, so App Store Connect stops asking on every upload. **(check)**
- **Permissions shown to people:**

  | Permission | Platform | When it is asked | Text |
  |---|---|---|---|
  | Notifications | Both | When the person taps "Turn on" on Home | (system text) |
  | Microphone | Both | The first time voice mode opens | "EstateOS uses the microphone only while you speak a question to the Copilot." |
  | Face ID | iOS | When the person turns on the app lock | "EstateOS uses Face ID to unlock the app when you turn on the app lock." |
  | Photos and files | Both | Never: the system pickers need no permission | |

## Graphics

| Asset | Store | Size | Source |
|---|---|---|---|
| App icon | App Store | 1024 x 1024, no transparency | `apps/mobile/assets/images/icon.png` (already this size) |
| App icon | Google Play | 512 x 512 PNG | Resize `icon.png` **(to make)** |
| Feature graphic | Google Play (required) | 1024 x 500 | **(to make)**: the mark on the brand gradient with "EstateOS" and the subtitle |
| Phone screenshots | Google Play | 2 to 8, portrait | From the phone, release-like build |
| iPhone screenshots | App Store | 6.9" display (1320 x 2868), up to 10 | From an iPhone or the simulator on EAS **(check)** |
| iPad screenshots | App Store | 13" display | Required while `ios.supportsTablet` is `true` **(check)**: set it to `false` unless iPad layouts are tested |

**Screenshots to take** (light mode, demo company, a few in dark mode):

1. Home: greeting, today's counts and the Leads card
2. Leads list with filters
3. A lead: stage, actions and follow-ups
4. Inbox list
5. A WhatsApp conversation with a reply being written
6. Tasks grouped by due date
7. The Copilot answering a question, with lead cards
8. Voice mode, if it is enabled

## Before submitting

1. Owner: the paid Apple and Google accounts, confirmed app IDs (`com.estateos.app`), the support URL, the legal entity and contact email.
2. Approve and publish the privacy policy addition above.
3. A production Firebase project and API URL (`EXPO_PUBLIC_API_URL`), and the production app registered in it.
4. The demo company and review account.
5. Decide: iPad support, `ITSAppUsesNonExemptEncryption`, and whether crash reports get an off switch.
6. Screenshots, the Play icon and the feature graphic.
7. A production EAS build of each platform, then TestFlight and Play internal testing.
