# Deals and commissions plan (Phase 9)

A lead that makes an offer becomes a deal: which property, what price, which stage, which documents are in, and who earns what. It replaces the "planned" pages at **Deals** and **Finance**.

**Status:** the owner approved building on 2026-12-28. **D1 is on staging** since 2026-12-30 (`3d053d5`); nobody has tried it there signed in yet. **D2 (commission) is on staging** since 2026-12-30 (`07ebb9a`), also not tried there signed in yet. **D3 (documents) is on staging** since 2026-12-30 (`75daaf3`, [how it works](#d3-plan-documents)), also not tried there signed in yet. D4 is not started.

## Decided by the owner (2026-12-28)

| Question | Answer |
| --- | --- |
| Deal types | Off-plan sales, ready property sales and rentals |
| When a lead becomes a deal | The agent selects **Create deal** when an offer is made. The lead moves to Negotiation |
| Agent's share | A fixed percentage per agent, filled in on each deal. An owner or administrator can change it on that deal |
| Who sees commission | Owners and administrators see everything. An agent sees only their own share |

## Stages

Each type has its own fixed stages in the first version. **A working broker should still confirm them:** they come from published guides ([sources](#sources)), not from the Dubai Land Department itself.

| Type | Stages | Won at |
| --- | --- | --- |
| Off-plan sale | Offer → Reserved → SPA signed → Registered (Oqood) | Registered |
| Ready property sale | Offer → Form F signed → NOC received → Transferred | Transferred |
| Rental | Offer → Contract signed → Ejari registered | Ejari registered |

- **Any stage before the last can fall through.** The agent picks a reason, and chooses whether the lead is Lost or stays in Negotiation.
- **Going back a stage** is allowed and kept in the history. A won or fallen-through deal can be reopened only by an owner or administrator.
- **Commission is tracked separately,** because the money often arrives after the deal is won.

## What a deal holds

- **Client:** the lead and its contact. More people can be added: seller, landlord, tenant, partner broker, developer.
- **Property:** one from our inventory, or typed in by hand (a developer's unit, or another agency's listing).
- **Terms:** price or yearly rent in AED, deposit, expected completion date, notes.
- **People:** one responsible agent, and any colleague with a share.
- **History:** every stage, price, share and agent change, with who and when.

**The lead**

- Creating a deal moves an open lead to Negotiation. A lead that is already Won stays Won.
- Winning the deal marks the lead Won through the change that exists today, so reports, workflows and the Meta results work (7H) keep working.
- A lead can have several deals. It becomes Lost only when the agent says so and it has no other open deal.
- Marking a lead Won by hand still works. The screen then offers to create the deal.
- Reassigning the lead does not move the deal. The deal has its own agent.

**The property** (only when it is in our inventory)

- Leaving the Offer stage marks it Reserved, and its active listing Under offer. Winning marks both Sold or Rented. Falling through restores the previous status.
- **One unit cannot be reserved twice.** The reservation succeeds only if the property is still Available, in the same transaction.
- If someone changed the property by hand in the meantime, nothing is overwritten, and the deal says so.

## Commission

1. **Fee:** who pays it (buyer, seller, landlord, tenant or developer), as a percentage or a fixed amount. A deal can have more than one.
2. **VAT:** shown separately and never shared out. 5% by default; a company that is not VAT-registered turns it off.
3. **Partner broker:** their percentage comes off first.
4. **Agent shares:** each agent's percentage of what is left. Together they cannot exceed 100%.
5. **Agency:** keeps the rest, including any rounding.

**Example:** a ready apartment sold for AED 2,000,000.

| Step | AED |
| --- | --- |
| Fee: 2% from the buyer | 40,000 |
| VAT 5%, on top | 2,000 |
| Partner broker: 25% | −10,000 |
| Left to share | 30,000 |
| Agent: 50% | 15,000 |
| Agency keeps | 15,000 |

- **Fee status:** Expected → Invoiced → Received. **Agent share status:** Not due → Due → Paid. A share becomes due when the fee is received.
- **These are records only.** EstateOS moves no money. Payment processing stays out of scope.
- **Changing an agent's usual percentage** affects new deals only.
- **After a fee is received,** changing amounts needs a reason and is audited.
- **Calculation:** whole fils and basis points (1% = 100), never decimals.

## Who can do what

| Action | OWNER, ADMIN | MANAGER, AGENT |
| --- | --- | --- |
| See deals | All | Deals they are responsible for or have a share in |
| Create a deal | From any lead | From leads assigned to them |
| Edit terms, move stages | Yes | Deals they are responsible for |
| Win a deal | Yes | Ask for approval |
| Reopen, or change the responsible agent | Yes | No |
| Set fees, shares and usual percentages | Yes | No |
| See commission | Everything | Their own share: amount and status |
| Finance page | Yes | Their own shares only |

- MANAGER matches AGENT because managers see only their own leads today ([PERMISSIONS.md](PERMISSIONS.md)).
- **Hiding is done on the server.** Totals and colleagues' shares are never sent to an agent's browser. An agent who knows the price and the usual fee can still estimate the total.
- Picking a property follows inventory access: agents see only properties assigned to them, and managers none. They can type the property in.

## How it is built

- **A fourth SQL Connect connector, `deals`.** The main one holds 699,558 bytes against our guard of 720,000. It must be deployed before the app.
- **New tables only:**

| Table | Holds |
| --- | --- |
| `Deal` | Type, stage, status, lead, contact, property, price, responsible agent, revision |
| `DealParty` | Other people and companies on the deal |
| `DealEvent` | The history, append-only |
| `DealFee` | Who pays, rate or amount, VAT, partner share, status |
| `DealShare` | Agent, percentage, amount, status |
| `AgentCommissionDefault` | Each agent's usual percentage. Kept off `Membership`, which many screens read |
| `CommissionSettings` | Whether the company adds VAT |
| `DealDocument` | Private files and the checklist item each one answers (D3) |
| `DealChecklistMark` | Checklist items marked "Not needed", with the reason (D3) |

- D1 built the first three tables. A deal has no contact of its own: it reads the client through its lead.
- Every table is keyed by company, and every operation checks membership, role and record access again in the database. Each change carries the revision the person saw, so two people cannot overwrite each other.
- Sensitive changes go to `AuditLog`. New list values there mean Firebase will probably ask for `--force` once, with the owner's approval.
- Code lives in `src/modules/deals`. The commission calculation is pure code with no database, so it can be tested on its own and shared with the mobile app.

## Phases

Each phase is released to staging separately, with the owner's approval.

| Phase | What ships |
| --- | --- |
| **D1** Deals | Create from a lead, board and list, deal page, stages, falling through, property status, history |
| **D2** Commission | Usual percentages, fees, VAT, partner and agent shares, statuses, the Finance page, CSV export |
| **D3** Documents | Private files on a deal, with a checklist for each type (for example SPA, Form F, NOC, Ejari) |
| **D4** Connections | Deal value on the dashboard and reports, campaign revenue, workflow triggers, webhooks and Zapier, read-only Copilot questions |

**Tests in each phase:** every role; two companies using each other's IDs; an agent never receiving totals or a colleague's share; reserving one unit twice at the same moment; calculations including rounding and 0% and 100%; stage rules; database, browser, lint, type and build checks.

**Not in this plan:** payments, accounting, tiered commission, editable stages, other currencies, making or e-signing contracts, tenancy renewals, and mobile screens (they follow the web version).

Official Dubai forms are stored, not produced: they are made and signed in the government's own systems.

## D1 as built

- **Pages:** `/deals` (board and list) and `/deals/<id>`, plus a deals card on each lead and property. `/workspace/deals` redirects.
- **Rules:** [model.ts](../src/modules/deals/model.ts) works out everything one move changes, with no database. The `MoveDeal` operation writes it in one transaction and checks each starting state again.
- **Leaving Offer** needs the property to be Available. It becomes Reserved, and its active listings for the same purpose become Under offer: at most four, more are refused with a message.
- **Backup offers:** a deal can name a property that is already Reserved, but cannot leave Offer until it is Available again.
- **Going back to Offer, or falling through,** gives back only what this deal reserved. If someone changed the property by hand, it stays as it is and the history says so.
- **After Offer** the kind of deal and the property are locked. The price, deposit, date and notes can still change.
- **Reopening** a won deal returns it to the stage before the last, with the property Reserved. A deal that fell through starts again at Offer.
- **The lead** goes back to Negotiation on reopening only if closing this deal is what closed it, and no other deal of the lead is won.
- **The board** shows up to 300 open deals of one kind, and the ones won in the last 30 days. The list has all of them.
- **Notifications:** owners and administrators are told of approval requests. The agent is told when someone else gives them a deal, wins, declines, closes or reopens it.
- **Installed phone apps** refuse notification kinds they do not know, so the server sends them deal notifications as a general kind. Deals have no phone screens yet.
- **Removing deals** is not possible in D1: a deal created by mistake is closed as fallen through.
- **Tests:** `npm run test:deals`, `npm run test:deals:e2e`, and the "Phase 9 deals" cases in `npm run test:dataconnect`.

## D2 as built

- **Screens:** a Commission card on each deal, `/finance` with filters, totals and a CSV export, and **Settings → Commission** for VAT and usual shares. `/workspace/finance` redirects.
- **Rules:** [commission.ts](../src/modules/deals/commission.ts) does the sums and says what may change, with no database. The browser sends percentages only: the server works out every amount from the deal's price, and the database refuses a fee worked out from an older price.
- **Rounding:** the fee, VAT and partner's part go to the nearest fils. Agents' shares round down, and the agency keeps the difference, so the parts always add up.
- **Shares belong to a fee,** so a deal with two fees can split each one differently. At most 6 fees a deal and 4 agents a fee.
- **A new price does not change a fee by itself.** Owners and administrators see a notice, and editing and saving the fee works it out again.
- **VAT:** a fee keeps the VAT it was made with. The company switch affects new fees only.
- **Corrections:** only an expected fee can be removed. Changing or undoing a received fee needs a reason. While any agent's share of it is marked paid, the fee cannot change.
- **Two paths on the server:** owners and administrators load whole fees; everyone else loads only the amount, status and paid date of their own shares, through separate operations. A percentage is not shown to agents, because with the amount it gives away the total.
- **Commission changes are not in the deal's history,** which agents read. They are in the audit log and listed on the card for owners and administrators.
- **A share opens the deal:** a colleague with a share can read the deal, but not change it. This ends when the share is removed.
- **Finance:** the dates filter on the day a fee was received (for agents, the day they were paid). Expected fees of a deal that fell through are left out.
- **Notification:** an agent is told when their share is marked paid.
- **Tests:** `npm run test:deals`, `npm run test:deals:e2e`, and the "Phase 9 deals: commission" cases in `npm run test:dataconnect`.

## D3 plan: documents

A Documents card on each deal: a checklist for the kind of deal, and the files that answer it.

### Checklists

| Stage | Off-plan sale | Ready property sale | Rental |
| --- | --- | --- | --- |
| Offer | Buyer's ID, booking form | Buyer's ID, seller's ID, Form A, Form B, title deed | Tenant's ID, landlord's ID, title deed |
| Second | Booking payment receipt | Form F, deposit receipt or cheque copy | Tenancy contract, deposit and rent cheque copies |
| Third | SPA | NOC | |
| Last | Oqood certificate | New title deed | Ejari certificate |

- **When a client is a company:** trade licence and beneficial owners' IDs, as extra items that start as optional.
- **Other:** any file that fits no item, with a name typed in.
- **Each item** is Missing, Received or Not needed. "Not needed" asks for a short reason, because the guides disagree on some papers, such as the NOC.
- **A missing document warns but does not stop a stage or a win.** The server answers the first try with what is missing, on the deal and on the board; the person can then go on anyway. Going back a stage asks nothing.
- The lists are fixed in the first version and need the same check by a working broker as the stages.

### Who can do what

| Action | OWNER, ADMIN | Responsible agent | Colleague with a share |
| --- | --- | --- | --- |
| See the checklist | Yes | Yes | Yes |
| Add a file, mark an item not needed | Yes | Yes | No |
| Open ordinary files | Yes | Yes | No |
| Open identity documents | Yes | Yes | No |
| Remove a file (it is kept and can be restored) | Yes | Their own uploads, while the deal is open | No |
| Delete a file for good | Yes, once it is removed, with a reason | No | No |

- If the deal moves to another agent, the first agent loses access to its files at once.
- Every opening of an identity document is written to the audit log: who, which and when. So are removing, restoring and deleting.

### Keeping and deleting

The Ministry of Economy said in 2022 that brokers must keep records and transaction data, with ID copies, contracts and receipts, for **at least five years**. Its 2026 guidance says the records must be available on request, and counts arranging a lease as starting a client relationship. So:

- **Nothing is deleted automatically,** and "Remove" only hides a file.
- **Deleting for good** warns about the five years. It is meant for a wrong file, or for records past the period.
- The notice does not say when the five years start. The agency's compliance adviser should confirm that, and whether rentals follow the same rule.
- EstateOS stores the papers. It does not check identities, screen people or file reports with the authorities.

### Files

- PDF, JPEG, PNG and WebP, up to 20 MB each and 60 files a deal. On a phone, the camera can be used.
- **Private:** kept in the closed storage bucket under the company's own folder, and sent only through a server route that checks the session, company, role and deal each time. There are no public or shareable links.
- The type is checked from the file's contents, not its name. Files are **not scanned for viruses**, and the screen says so. PDFs download instead of opening inside EstateOS.
- Documents do not appear on the lead or property, in search, exports, notifications, webhooks or the public API, and the Copilot cannot read them. The deal's history names the checklist item, never the file.

### How it is built

- Two new tables, with their operations in the `deals` connector. New audit and history values mean Firebase will probably ask for `--force` once more.
- Uploads follow the property files: a pending record, then the file, then active. A failed upload is cleaned up; if that fails too, or a deletion stops halfway, owners and administrators see it on the card and can finish it. The size and content checks move into one shared helper used by both.
- **Tests:** every role, a colleague with a share, two companies, an agent who lost the deal, a wrong file type, a file too large, a failed upload, remove and restore, and that opening an ID is recorded.

### Before real client documents

**Use made-up documents on staging.** It has no database backups, and its database is in the United States (`us-east4`). Before real passports are stored, the live system needs backups, protection against deleted files, and the adviser's answer on where the data may be kept.

### Not in D3

Expiry reminders, e-signature, producing forms, reading documents with AI, sending files to clients, and phone app screens.

## Open decisions

The first three were built as recommended, after the owner's "Build it". The recommendation is used unless the owner says otherwise.

| Decision | Recommendation | Needed before |
| --- | --- | --- |
| Are the stages right? | As above, after a broker has checked them | D1 |
| Can an agent mark a deal Won alone? | No. An owner or administrator approves, because it marks the property Sold and the lead Won | D1 |
| VAT | 5%, on by default, one switch per company | D2 |
| Who can open identity documents (passport, Emirates ID)? | Owners, administrators and the responsible agent | D3 |
| Does a missing document stop a deal? | No, it warns. Papers differ between deals, and "Not needed" would otherwise be used to get past it | D3 |
| How long are identity documents kept? | At least five years, and never deleted automatically. A compliance adviser confirms the start date and rentals | Real client documents |
| Where may client documents be stored? | Ask the compliance adviser before choosing the live system's region | Real client documents |

## Sources

Read as search summaries on 2026-12-28, so confirm before relying on them.

- Sale steps: [Form F (Meraas)](https://meraas.com/en/latest-post/journal/complete-guide-form-f-dubai), [transfer process (Engel & Völkers)](https://www.engelvoelkers.com/ae/en/resources/property-transfer-in-dubai-understanding-the-legal-process), [off-plan resale (Bayut)](https://www.bayut.com/mybayut/sell-off-plan-property-dubai)
- Commission: [Dubai commission guide](https://realestateclubdubai.com/blog/buying-guide/dubai-real-estate-agent-commission-who-pays-how-much-is-it-negotiable-2026). It gives 2% plus 5% VAT as usual for sales and says the law sets no rate; other guides disagree
- Official: [DLD brokerage practice guide 2024](https://dubailand.gov.ae/media/i31iv1n0/real_estate_brokerage_practice_guide_2024.pdf)

For D3, checked on 2026-12-30. The two ministry sources were read directly, the rest as search summaries.

- Record keeping: [Ministry of Economy notice, 2022](https://www.moet.gov.ae/en/-/ministry-of-economy-obligates-real-estate-brokers-agents-in-the-country-to-maintain-records-transactions-data-for-at-least-five-years), [Supplemental Guidance for Real Estate Agents and Brokers, 2026](https://www.moet.gov.ae/documents/20121/4623433/Supplemental+Guidance+for+Real+Estate+Agents+%26+Brokers+-+2026-en.pdf)
- Ready sales: [RERA forms (Bayut)](https://www.bayut.com/mybayut/guide-rera-forms-dubai/), [contracts and documents (Dubizzle)](https://www.dubizzle.com/blog/property/contracts-documentation-buying-properties-dubai/)
- Off-plan: [SPA, Oqood and escrow (fam Properties)](https://famproperties.com/dubai-real-estate-guides/off-plan-spa-oqood-escrow-dubai), [reservation forms (Mondaq)](https://www.mondaq.com/real-estate/1821222/is-a-reservation-form-binding-in-a-dubai-off-plan-purchase)
- Rentals: [Ejari registration (Property Finder)](https://www.propertyfinder.ae/blog/ejari-registration-in-dubai), [documents for renting (Dubizzle)](https://www.dubizzle.com/blog/property/documents-renting-property-dubai/)
