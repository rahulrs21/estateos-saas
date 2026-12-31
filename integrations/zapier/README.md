# EstateOS for Zapier

The Zapier app for EstateOS. It calls the public API ([docs/PUBLIC_API.md](../../docs/PUBLIC_API.md)) with an API key.

**Status:** 1.0.0 is uploaded to Zapier as a private app. 1.1.0 adds the deal triggers and is not uploaded yet.

- **Tested with a live Zapier account on 2026-12-26 (version 1.0.0, staging):** connecting with a key, New Lead (a real event from a published Zap, and its webhook added and removed with the Zap), Create Lead (also repeated with the same Unique ID), Find Lead and Add Note to Lead.
- **Not tested live yet:** Lead Status Changed, Lead Assigned, New Contact, Viewing Scheduled, Viewing Completed, Listing Status Changed, Find or Create Lead, and the four deal triggers. They are tested on a computer against the real EstateOS API code.

| Triggers (instant) | Actions | Searches |
| --- | --- | --- |
| New lead, lead status changed, lead assigned, new contact, viewing scheduled, viewing completed, listing status changed, new deal, deal stage changed, deal won, deal fell through | Create lead, add note to lead | Find lead, find or create lead |

It has its own dependencies and is not part of the EstateOS build.

## Test it here

```powershell
npm ci
```

```powershell
npm test
```

`npm run test:integrations:e2e` in the main folder also runs this app against a local EstateOS.

## Put it on Zapier (you need a Zapier account)

First, the EstateOS version with the public API must be live at the address you use below. Node.js 22 or newer is needed. Run these in this folder.

1. Sign in. Zapier asks for your details, so do this yourself:

   ```powershell
   npx zapier-platform-cli@19.4.0 login
   ```

2. Create the private app on your account:

   ```powershell
   npx zapier-platform-cli@19.4.0 register "EstateOS"
   ```

3. Upload it:

   ```powershell
   npx zapier-platform-cli@19.4.0 push
   ```

4. Tell it where EstateOS is (use your real address):

   ```powershell
   npx zapier-platform-cli@19.4.0 env:set 1.0.0 ESTATEOS_URL=https://YOUR-ESTATEOS-ADDRESS
   ```

5. In EstateOS, open **Settings → Integrations → Zapier → Set up**, and create a key.
6. In Zapier, connect EstateOS with that key. Try every trigger and action once with test data.
7. Invite testers from the app's page on Zapier's developer site.

After testing more of it live, update the lists here, in `docs/INTEGRATIONS_PLAN.md` and in `integrations-settings.tsx`.

## Update it

For 1.1.0, once the EstateOS version with deals in its public API is live. Run these in this folder.

1. If this folder has no `.zapierapprc` file, link it to the app you already have (after `login`, as above). Choose **EstateOS** from the list, and do not use `register` again, because that makes a second app:

   ```powershell
   npx zapier-platform-cli@19.4.0 link
   ```

2. Upload the new version:

   ```powershell
   npx zapier-platform-cli@19.4.0 push
   ```

3. Tell it where EstateOS is:

   ```powershell
   npx zapier-platform-cli@19.4.0 env:set 1.1.0 ESTATEOS_URL=https://YOUR-ESTATEOS-ADDRESS
   ```

4. In EstateOS, create a new key from **Zapier → Set up**. The old key cannot read deals.
5. In Zapier, make a Zap with version 1.1.0, connect it with the new key, and try the deal triggers with test data.
6. When your Zaps work with 1.1.0, revoke the old key in EstateOS. Zaps that still use the old connection stop.

## Good to know

- Zapier publishes a Zap only when it has a real action. New Lead with only a Formatter step is refused ("Please add an action"): add another step, such as Add Note to Lead.
- Calls made by everyone who uses a **private** app count against your own Zapier plan.
- Access given through a share link cannot be taken back. Invite people by email instead.
- A public listing needs EstateOS to be fully launched. The requirements are in [docs/INTEGRATIONS_PLAN.md](../../docs/INTEGRATIONS_PLAN.md#8c-zapier).
- The app does not check the webhook signature. Zapier's addresses are private to each Zap.
