# Phase 7F: campaigns and cost per lead (plan)

Status: **plan**; 7F.1 in progress. Decisions taken (2026-11-25), as recommended:
- owners, admins and managers see spend; agents never do;
- Meta syncs spend in 7F.2; Google and TikTok spend is entered by hand for now;
- campaigns appear automatically from leads;
- each currency is kept as it is, with no conversion;
- `ads_read` joins the Lead Ads App Review.

It builds on 7E (lead source attribution, [LEAD_ATTRIBUTION_PLAN.md](LEAD_ATTRIBUTION_PLAN.md)).

## Built in 7F.1 (deployed to staging 2026-11-25)

- **Data** (`dataconnect/schema/campaigns.gql`):
  - `Campaign`, unique per company and campaign key;
  - `CampaignSpend`: a period with an amount in minor units and its currency, and a source (`MANUAL` now; `META`, `GOOGLE`, `TIKTOK` for later syncs);
  - the audit actions `CAMPAIGN_CHANGED` and `CAMPAIGN_SPEND_CHANGED`, and the target `CAMPAIGN`, appended.
- **Operations** (`dataconnect/connector/campaigns.gql`):
  - `CampaignPerformance`: every campaign with a record or found in leads (newest name), with leads, qualified and won for the chosen days, and spend by currency, each entry counted by its share of days inside the period; one campaign when a key is given;
  - `GetCampaign`, and `CampaignOwners` for choosing a campaign's owner;
  - `CreateCampaign`, `UpdateCampaign` (at the revision read), `AddCampaignSpend`, `UpdateCampaignSpend` and `DeleteCampaignSpend`, with each change audited.
- **Rules checked in the database:**
  - reading needs OWNER, ADMIN or MANAGER; changing needs OWNER or ADMIN;
  - a campaign's hand-entered spend entries never overlap, so no day is counted twice;
  - only hand-entered entries can be changed or removed;
  - a campaign's owner must be an active member of the company.
- **Campaigns found in leads** are listed without a record. Adding spend gives one a record, named by its newest name. A campaign added by hand gets its key from its name, so leads tagged with that name join it. Renaming never changes the key.
- **Screens:**
  - **Marketing** (`/workspace/marketing`): the chosen days (the last 30 by default), status and platform filters, totals, and each campaign's spend, leads, qualified, won, cost per lead and cost per won;
  - **Add campaign**;
  - **the campaign page:** figures, spend entries (add, change, remove), details (edit), leads by channel, and **View leads**;
  - agents see "Campaigns are not available".
- **Reports:** for owners and admins reporting on the whole company (no source, stage or agent filter), Top campaigns and the CSV gain **Spend** and **Cost per lead**.
- **Money:** amounts are integers in minor units, never converted. Cost per lead is shown only when a campaign's spend is in one currency.

## Built in 7F.2 (deployed to staging 2026-11-26)

- **Connecting** (Marketing → **Ad accounts**, owners and admins):
  - Facebook Login for Business asks only for `ads_read`: the configuration `META_ADS_LOGIN_CONFIG_ID`, or `scope=ads_read` without one;
  - the return (`/api/campaigns/meta/callback`) is trusted only through a sealed, single-use, 10-minute state cookie bound to the member and company, and the membership is checked again in the database;
  - every ad account the person shared is connected, except one already connected to another company (an ad account belongs to one company at a time);
  - the token is encrypted per ad account (vault purpose `meta-ads-token`) with its expiry, and is never returned or logged.
- **Data:** `MetaAdAccount` (`dataconnect/schema/campaigns.gql`) and server-only operations (`dataconnect/connector/campaigns-meta.gql`); the audit actions `META_AD_ACCOUNT_CONNECTED` and `META_AD_ACCOUNT_DISCONNECTED` and the target `META_AD_ACCOUNT`, appended.
- **Sync** (`src/modules/campaigns/server/meta-ads.ts`, pure rules in `src/modules/campaigns/meta-insights.ts`):
  - reads the account's **ad-level daily insights** (campaign, ad set, ad, spend, impressions, clicks): the last 90 days on the first sync, then the last 3 days every 6 hours from the worker, or now with **Sync now**; up to 20 pages of 500 rows;
  - adds up each campaign's day and writes all days in **one statement** (`SaveMetaSpend`), with IDs derived from the company, account, campaign and day, so a re-read replaces a day;
  - finds each campaign by Meta ID, else by key (then links it), else creates it, named by Meta;
  - **names leads by their Meta campaign:** lead-ad leads grouped by campaign ID take its name, and **WhatsApp ad leads** (grouped by headline since 7E.2) join the campaign their ad belongs to;
  - a revoked or expired token marks the account **Connect again**; Meta's rate limits retry within the hour.
- **Read-only:** EstateOS only ever sends GET requests to Meta for ad accounts.
- **Disconnect** deletes the account and its token; spend already read stays.

### Meta console steps for staging (7F.2)
1. In the Meta app (EstateOS RE), open **Facebook Login for Business → Configurations → Create configuration**. Name it *EstateOS ad accounts*, choose *User access token*, the permission **ads_read** only, and the asset type **Ad accounts**.
2. Add `https://estateos-staging--estateos-staging.us-east4.hosted.app/api/campaigns/meta/callback` to **Valid OAuth Redirect URIs**.
3. Put the configuration ID in `apphosting.staging.yaml` as `META_ADS_LOGIN_CONFIG_ID`. It's a public value, not a secret.

Until App Review grants Advanced Access, only ad accounts of people with a role on the Meta app can be read.

## Goal

For each campaign an agency runs, EstateOS shows:
- what it **cost**;
- how many leads it brought, and how many were **qualified** and **won**;
- what each lead **cost**: cost per lead, per qualified lead and per won lead.

Agencies can then compare their Meta, Google, TikTok and portal campaigns and move budget to what sells. Spend is entered by hand for any platform. For Meta, it's read automatically from the agency's ad accounts once they connect them.

## What exists today (after 7E)

| Area | Today | Gap |
| --- | --- | --- |
| Campaigns | Every lead has a source with a `campaignKey` (UTM campaign, Meta campaign, WhatsApp ad, or typed on manual leads). "Top campaigns" in Reports counts leads, qualified and won. | No campaign record: no budget, dates, status, notes or owner. |
| Spend | Nothing | No cost, so no cost per lead. |
| Meta | Lead ads give campaign, ad set and ad IDs. Names come with new leads when Meta allows. WhatsApp ads give only the ad ID and headline. | No spend. WhatsApp ads are grouped by headline, not by campaign. |
| Google, TikTok | Leads attributed through UTM tags and `gclid` / `ttclid` | No spend |
| Marketing page (`/workspace/marketing`) | A placeholder | — |

## Design

### 1. Campaign records
A new table **`Campaign`**, one row per company and campaign key:
- name, channel and platform (Meta, Google, TikTok, portal, other), status (active, paused, ended), start and end dates, planned budget, owner (a member) and notes;
- external IDs where known: the Meta campaign ID, the Google campaign ID and the TikTok campaign ID.

Campaigns appear **automatically** from leads: the first lead with a new campaign key creates the record, using the newest name it has. A member can also create one before any lead arrives, for example to enter its budget. Renaming a campaign never changes how leads are grouped; the key stays the same.

### 2. Spend
A new table **`CampaignSpend`**, one row per campaign, day and source:
- amount in minor units with its currency;
- impressions and clicks when the platform gives them;
- where it came from: entered by hand, Meta, Google or TikTok;
- unique on campaign + day + source, so a re-sync replaces a day rather than adding to it.

**Entered by hand:** a total for a date range (spread evenly over its days), or one amount per month. This works for every platform, including portals, from 7F.1.

**From Meta (7F.2):**
- an owner or admin connects the company's **ad accounts** with Facebook Login for Business: a new configuration asking only for `ads_read` (read-only, no `ads_management`);
- a daily worker job reads each account's **insights at campaign level** (spend, impressions, clicks, by day) for the last 3 days, and the last 90 days on first connect;
- rows are matched to campaigns by Meta campaign ID; campaigns not yet known are created;
- it also reads each **ad's campaign**. That gives WhatsApp ad leads their real campaign and name, replacing the headline grouping from 7E.2, and names older Meta lead ads that only had IDs.

**Currencies:**
- each ad account has one currency, and every amount is stored in its own currency;
- totals are shown per currency, and **never converted**;
- a company with a single currency, typically AED, sees one figure.

### 3. Figures
For the chosen dates, per campaign and in total:
- **leads**, **qualified** and **won**, counted the same way as the 7E report;
- **spend**;
- **cost per lead** = spend ÷ leads;
- **cost per qualified lead** and **cost per won lead** the same way;
- shown as "—" when there are no leads, never as zero or infinity.

Revenue and return on ad spend wait for the Deals and Finance phases, which will hold deal values.

### 4. Where it shows
- **Marketing page**, replacing the placeholder:
  - the campaigns list for a date range: spend, leads, qualified, won and cost per lead, with filters by platform and status, and sorting;
  - totals at the top;
  - **Add campaign** and **Add spend**.
- **Campaign page:**
  - its details and figures;
  - spend over time;
  - leads by channel;
  - a link to its leads (the leads list already filters by campaign);
  - its spend entries, which can be edited when entered by hand.
- **Reports, "Where leads come from":** spend and cost per lead in Top campaigns, and in the CSV.
- **Settings → Ad accounts** (7F.2): connect, choose accounts, see the last sync, disconnect.

### 5. Who sees what (decision 1 below)
- **Owners and admins:** everything, and they manage campaigns, spend and ad accounts.
- **Managers:** see campaigns and spend (recommended).
- **Agents:** see campaign names on their own leads, as now, but never spend.

Spend is checked in the database, like every other read.

### 6. Security
- **Least privilege:**
  - `ads_read` only, never `ads_management`;
  - EstateOS never creates, edits or pauses ads.
- **Tokens:**
  - sealed in the vault with their own purpose (`meta-ads-token`) and bound to the company and connection, server-side only;
  - disconnecting wipes the token and stops syncing, while spend already read is kept.
- **The company comes from the connection,** never from Meta's data or the browser. An ad account is connected to one company at a time.
- **Every value from Meta is untrusted:**
  - names are bounded and shown as text;
  - amounts are validated;
  - IDs must be digits.
- **Audit and limits:**
  - changes to campaigns, spend and ad accounts are audited;
  - syncs are bounded and retried with back-off, within Meta's rate limits.

### 7. Data (additive; needs a staging database deploy, with approval)
- the `Campaign` and `CampaignSpend` tables;
- the `AdAccountConnection` table (7F.2): the sealed token, the selected ad accounts, and the last sync and its result;
- new audit actions, appended.

## Build steps (each tested, then shown to you)
1. **7F.1 Campaigns and manual spend:**
   - the tables;
   - campaigns created from leads' campaign keys;
   - the Marketing page, the campaign page and manual spend;
   - cost per lead in Reports and the CSV;
   - the permissions from decision 1.

   Works without any Meta approval.
2. **7F.2 Meta ad accounts:**
   - connect with `ads_read`;
   - the daily spend sync and the 90-day first sync;
   - ad → campaign names, which also fix WhatsApp ad campaigns.

   Until App Review, Meta lets the app read only the ad accounts of people with a role on the Meta app, so it can be built and tested on staging with your own ad account.
3. **7F.3 App Review for `ads_read` Advanced Access** (package written: [META_ADS_READ_APP_REVIEW.md](META_ADS_READ_APP_REVIEW.md), to submit with the Lead Ads permissions): the package (use case, screencast, reviewer steps), like [META_LEAD_ADS_APP_REVIEW.md](META_LEAD_ADS_APP_REVIEW.md). Then other agencies can connect their own ad accounts.
4. **7F.4 Google Ads and TikTok spend (optional, decision 2):** read-only API syncs, once their access is approved. Until then, their spend is entered by hand.
5. **7F.5 Staging:** the deploy and a live test with manual spend and your Meta ad account.

## 7F.4 Google Ads and TikTok spend (plan, 2026-11-30)

The same idea as Meta in 7F.2:
- an owner or administrator connects the company's ad account once, read-only;
- EstateOS reads each campaign's spend per day, 90 days back the first time and then the last 3 days every 6 hours, because platforms revise recent days;
- cost per lead then covers Google and TikTok campaigns without typing.

Manual spend stays available for any platform.

### What changed at Google (September 2026)
- **Developer tokens and manager accounts are no longer needed.** API access now belongs to the Google Cloud project that owns EstateOS's Google sign-in client.
- **Enabling the Google Ads API gives Test access** (test accounts only).
- **Explorer access is applied for on the Google Ads API Overview page in Cloud Console, and is usually approved automatically.** It reaches real accounts with **2,880 operations a day**. A paid billing account is needed, which the Blaze project has.
- **Explorer is enough for spend:** one read per account per sync, so about 700 connected accounts at 4 syncs a day.
- **Basic access** (15,000 a day) needs brand verification of the project and is applied for later, only if needed.

### Google Ads (7F.4a)
- **Connect:**
  - Settings → Marketing → **Connect Google Ads**: Google sign-in with the `adwords` scope only, PKCE and a sealed state, like the mailboxes. Google has no read-only Google Ads scope, so EstateOS enforces reading itself: it sends only `listAccessibleCustomers` and `googleAds:search` queries, never a change.
  - EstateOS lists the Google Ads accounts the person can open; the owner picks which to connect. A manager account's client accounts are listed too, read through the manager.
  - The refresh token is stored encrypted (vault), never shown or logged.
- **Sync:** one `searchStream` query per account:
  - `campaign.id`, `campaign.name`, `segments.date`, `metrics.cost_micros`, `metrics.impressions`, `metrics.clicks`;
  - over a date range, in the account's own currency and time zone.
- **Matching spend to leads:** Google has no tag for the campaign *name* in links, so two ways are supported:
  - `utm_campaign` set to the campaign name, by hand or in the campaign's URL options. It's matched like Meta's names.
  - `utm_campaign={campaignid}` in the account's **Final URL suffix**, which Google fills in automatically. A lead whose campaign is a Google campaign ID is counted under that campaign. **Recommended**, because it needs no typing per campaign.

  The Ad accounts page shows the exact suffix to paste.

### TikTok (7F.4b)
- **Connect:** TikTok for Business's advertiser authorization page, then EstateOS exchanges the code on the server for an access token, stored encrypted. The advertisers the person authorized are listed to connect.
- **Sync:** the integrated report (`report/integrated/get`), with campaign and day:
  - campaign ID and name, spend, impressions and clicks;
  - in the advertiser's currency and time zone.
- **Matching:** TikTok fills in the campaign name in links (`utm_campaign=__CAMPAIGN_NAME__`), so it's matched like Meta. The Ad accounts page shows the parameters to paste.

### Shared
- **One Ad accounts page with three sections**: Meta, Google Ads, TikTok. Each shows status, last read and errors, with Read now and Disconnect.
- **The same permissions as 7F.2:** owners and administrators connect; owners, administrators and managers see spend; agents never.
- **Data, additive:** one `AdPlatformAccount` table for Google and TikTok (platform, account ID, name, currency, time zone, the encrypted token, sync state), so later platforms need no new table. Meta keeps its own table.
- **Spend rows** use the existing sources `GOOGLE` and `TIKTOK`; synced rows replace only their own platform's rows for the days read.
- **Tests:** unit tests for the parsing and matching; database tests for permissions and tenant isolation; browser tests with fake Google and TikTok servers. The live test runs on staging with your own accounts.

### What you set up (only you can; the code is built and tested with fakes meanwhile)
1. **Google, about 15 minutes:**
   1. In Google Cloud Console, open the **estateos-staging** project, which holds the Google sign-in client. Enable the **Google Ads API**.
   2. On the **Google Ads API Overview** page, click **Apply for access** for **Explorer**.
   3. Add the `https://www.googleapis.com/auth/adwords` scope to the OAuth consent screen, and keep yourself as a test user.
   4. Add the redirect URI `https://estateos-staging--estateos-staging.us-east4.hosted.app/api/campaigns/google/callback` to the existing OAuth web client.
2. **TikTok, approval time varies:**
   1. Create a developer account on **TikTok for Business Developers** (business-api.tiktok.com), then an app with the ad account and reporting permissions.
   2. Set the redirect URI to `https://estateos-staging--estateos-staging.us-east4.hosted.app/api/campaigns/tiktok/callback` and submit it for review.
   3. Once approved, the App ID and secret are set as server secrets (I'll give the commands; you enter the values).
3. **For the live test:** a Google Ads account and a TikTok ad account with some spend, or with the test accounts each platform provides.

### Built in 7F.4a (2026-11-30)
- **Connect Google Ads** on Marketing → Ad accounts (owners and administrators), reusing EstateOS's Google sign-in client.
  - After Google's sign-in, the owner **chooses** the accounts to connect from those the person can open, client accounts of managers included. The grant waits for the choice in a sealed cookie, never in the page.
  - An account already connected to another company can't be chosen.
- **Sync** every 6 hours, 90 days back the first time, and with **Sync now**:
  - cost per campaign and day, in micros converted to minor units of the account's currency;
  - campaigns are created or linked by Google campaign ID, or by name;
  - leads tagged `utm_campaign={campaignid}` join the campaign.
- **Disconnect** deletes the account and, when it was the company's last Google account, withdraws the grant at Google. Spend already read stays.
- **Data:** `AdPlatformAccount` (platform GOOGLE or TIKTOK) and audit actions `AD_PLATFORM_ACCOUNT_CONNECTED` / `_DISCONNECTED`, both additive.
- **Server settings:** none new. The existing `INBOX_GOOGLE_CLIENT_ID` / `INBOX_GOOGLE_CLIENT_SECRET` and the vault key are reused. `GOOGLE_ADS_API_VERSION` is optional and defaults to `v26`.

### Live test of 7F.4a (2026-12-03)
- Faza Home's Google Ads account connected on staging, and its campaigns' spend shows in Marketing.
- **Google Ads has its own sign-in client** (`GOOGLE_ADS_CLIENT_ID`, plus the secret `GOOGLE_ADS_CLIENT_SECRET`) in `estateos-staging`, the project with Explorer access. The Gmail client lives in another project without Google Ads API access, so Google had refused real accounts (`CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION`).
- A refused account now shows Google's own reason.

### Built in 7F.4b (2026-12-03): TikTok
- **Connect TikTok** on Marketing → Ad accounts (owners and administrators) opens TikTok for Business's advertiser authorization for EstateOS's TikTok app. The app asks only for ad account and reporting permissions.
- **The owner chooses** which of the authorized ad accounts to connect. The access token waits for the choice in a sealed cookie, then is stored encrypted per account (`tiktok-ads-token`). TikTok receives it only in its `Access-Token` header.
- **Sync:** every 6 hours, and with **Sync now**.
  - The first read covers 90 days, split into 30-day windows, the most TikTok accepts in one daily report. Later reads cover the last 3 days.
  - Spend, impressions and clicks per campaign and day come from `report/integrated/get` (campaign level), in the advertiser's currency and time zone.
  - Campaigns are created or linked by TikTok campaign ID or by name. The Ad accounts page shows the URL parameters (`utm_campaign=__CAMPAIGN_NAME__`), so leads join their campaign.
- **Disconnect** deletes the account and, for the company's last TikTok account, withdraws the token at TikTok. Spend already read stays.
- **Data:** the same `AdPlatformAccount` table (platform TIKTOK), and spend source `TIKTOK`.
- **Server settings:** `TIKTOK_APP_ID` and the secret `TIKTOK_APP_SECRET`, once TikTok approves the app.
- **Live test:** waits for TikTok's app review.

### Build steps
1. **7F.4a Google Ads:** connect, account list, sync, ID matching, the page, tests. It can be built now and tested against a fake Google server. The live test on staging needs Explorer access.
2. **7F.4b TikTok:** the same, once the TikTok app is approved (built and tested with fakes before that).
3. **7F.4c Staging:** deploy and a live test with your accounts; spend compared with each platform's own report, as for Meta.

### Decisions for you (7F.4)
1. **Order:** recommended: **Google first (7F.4a), then TikTok (7F.4b)**. Google's access is now quick; TikTok's app review takes longer, so apply for it now.
2. **Google campaign matching:** recommended: **support both**, and show the `{campaignid}` Final URL suffix as the easy way.
3. **Sync rhythm:** recommended: **the same as Meta**: 90 days the first time, then the last 3 days every 6 hours.
4. **Google sign-in client:** recommended: **reuse the staging project's existing OAuth client** (add the scope and redirect URI) instead of a second client. Access is granted per project anyway.

## Approvals to plan for

| Platform | What is needed | Notes |
| --- | --- | --- |
| **Meta `ads_read`** | Advanced Access through App Review | Needed to read **other businesses'** ad accounts. Standard access is enough for ad accounts of people with a role on the app, so 7F.2 can be built and tested first. Meta requires Business Verification (EstateOS RE is verified) and at least one successful call with the permission within 30 days before submitting. **Recommended:** add `ads_read` to the Lead Ads review that is waiting for the WhatsApp review, so one submission covers both, once 7F.2 has made its first call. |
| **Google Ads API** | Since September 2026: the **Google Ads API enabled in EstateOS's Google Cloud project**, then **Explorer access** applied for on its Overview page | No developer token or manager account any more. Explorer (2,880 operations a day on real accounts) is usually approved automatically and is enough for spend; Basic (15,000 a day) needs brand verification. See 7F.4 above. |
| **TikTok Marketing API** | A developer app approved by TikTok, then each advertiser authorizing it | Spend comes from the integrated report. Approval timing varies. |

## Not in 7F
- Creating, editing, pausing or budgeting ads (EstateOS stays read-only towards ad platforms).
- Sending conversions back to Meta or Google (the stored click IDs make this possible later).
- Revenue and return on ad spend (needs deal values from Deals and Finance).
- Currency conversion.
- Multi-touch attribution: each lead keeps the touch that created it.

## Decisions for you
1. **Who sees spend?** Recommended: **owners, admins and managers**; agents never see spend.
2. **Which platforms get automatic spend?** Recommended: **Meta in 7F.2**; Google and TikTok entered by hand for now. If Google matters, apply for the developer token now, since its review is the slowest.
3. **Campaigns created automatically from leads' campaigns?** Recommended: **yes**, so every campaign is listed without typing, and members can still add one by hand.
4. **Currencies:** recommended: keep each account's own currency and show totals per currency, with **no conversion**.
5. **Meta App Review:** recommended: **add `ads_read` to the Lead Ads submission** once 7F.2 has made its first call, instead of a separate review later.

## Sources
- Meta: [Marketing API authorization](https://developers.facebook.com/docs/marketing-api/get-started/authorization), [access levels](https://developers.facebook.com/docs/marketing-api/access/), [permissions reference](https://developers.facebook.com/docs/permissions)
- Google: [Google Ads API access levels](https://developers.google.com/google-ads/api/docs/access-levels), [developer token sunset](https://developers.google.com/google-ads/api/docs/first-call/dev-token), [new onboarding (Sept 2026)](https://developers.google.com/ads/blog/posts/2026/09/new-onboarding-experience-for-google-ads-api), [v26 release](https://developers.google.com/ads/blog/posts/2026/10/announcing-v26-of-google-ads-api)
- TikTok: [Marketing API developer application guide](https://docs.treasuredata.com/int/guides-for-creating-tiktok-marketing-api-developer-account-and-application) (third-party; confirm on developers.tiktok.com)
