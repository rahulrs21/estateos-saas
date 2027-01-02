
# EstateOS - AI-Powered Real Estate CRM SaaS

## Project Vision
Build a production-ready, multi-tenant, AI-powered Real Estate CRM SaaS, initially targeting UAE real estate agencies.

The application will eventually include:
- Company, branch and agent management
- Role-based and record-level permissions
- Lead management, distribution and sales pipelines
- Developer, project and property management
- Property portal feed integrations
- Agency websites and landing page builder
- Marketing and advertising integrations
- WhatsApp, email, calling and video integrations
- AI-powered CRM Copilot
- Tasks, automation and notifications
- Finance, commissions and reporting
- Subscriptions and platform administration

## Technology Stack
- Next.js App Router
- TypeScript
- Tailwind CSS
- shadcn/ui
- Motion / Framer Motion
- Firebase Authentication
- Firebase SQL Connect with PostgreSQL
- Firebase Storage
- Firebase App Hosting
- OpenAI API for future AI features

## Architecture
- Use a modular monolith initially.
- Follow feature-based folder organization.
- Separate UI, validation, business logic and data access.
- Use server-side authorization for protected operations.
- Use a common organization-scoping mechanism.
- Keep external API credentials server-side.
- Build reusable UI components.
- Design for mobile and desktop.
- Use strict TypeScript and input validation.

## Security
- Never trust client-supplied organization IDs or roles.
- Verify identity and organization membership on the server.
- Prevent cross-tenant data access.
- Use least-privilege access.
- Protect all private routes and mutations.
- Keep secrets out of source control.
- Add audit logs for sensitive actions.
- Never use mock authorization in production code.

## Design
Create a premium, clean enterprise SaaS interface.
Use a collapsible sidebar, professional typography,
clear tables, modern forms and accessible navigation.
Support light and dark mode.
Avoid unnecessary animations.

## Development Rules
1. Implement only the requested module.
2. Review existing code before making changes.
3. Explain major architectural changes.
4. Do not introduce unnecessary dependencies.
5. Do not implement fake backend functionality.
6. Use loading, error and empty states.
7. Write tests for permissions and business rules.
8. Run lint, type checking and build after changes.
9. Fix issues before declaring a task complete.
10. Summarize changed files, tests and remaining work.
11. Do not deploy or change paid cloud resources without approval.
12. Never access or expose production secrets.

## Current Priority
Phase 10: calendar and viewing booking. Plan, decisions and
rules: docs/CALENDAR_PLAN.md. 10A (calendar page, moving
viewings, working hours, agent reminders) is on staging
since 2026-12-31. 10B (client booking link) is built, not on
staging yet. 10C (client reminders) and 10D (Google and
Outlook) are not approved for building yet.

Phase 9: deals and commissions.
Plan, decisions and rules: docs/DEALS_PLAN.md. D1 (deals,
stages, property reservation), D2 (commission, Finance) and
D3 (private documents) are on staging since 2026-12-30.
D4.1 (deal figures on the dashboard, Reports and Marketing)
is on staging since 2026-12-30. D4.2 (deals in workflows, the
public API, Zapier and the Copilot) is on staging since
2026-12-31; the owner still has to upload Zapier app 1.1.0. Deals record money owed and paid; they never move money.

Phase 8: integrations with outside apps.
Plan, order and rules: docs/INTEGRATIONS_PLAN.md.
Staging is live (estateos-staging on App Hosting).
8A (API keys, Settings → Integrations), 8B (public API and
signed webhooks) and 8C (Zapier app) are live on staging;
the Zapier app passed its main live tests (what is left:
integrations/zapier/README.md).
8D (marketing consent on contacts and website forms, Mailchimp)
is on staging since 2026-12-28; the Mailchimp live test waits
for the owner's Mailchimp account to be fixed.
8E (Gupshup WhatsApp, self-serve account) is on staging since
2026-12-28, not tested with a live account. MCP is
parked: do not build it until the owner asks.
Phase 7 (lead ads, attribution, campaigns, WhatsApp media) is
live on staging; 7H lead results to Meta is on branch
feature/meta-conversions.

Mobile app (in progress): an Expo React Native app in
`apps/mobile`, sharing pure code through `packages/shared`.
Plan, phases and rules: docs/MOBILE_APP.md. Work happens on
branch feature/mobile-app. M0 to M2 (foundation, Bearer
auth, app shell), M3 (leads), M4 (inbox), M5 (tasks,
push) and M6 (AI Copilot chat and voice) are done in
code; next is M7 (hardening and store testing).
docs/mobile/PLAN.md lists what is next.
Keep files re-exported by `packages/shared` free of React,
Next.js, Node and browser APIs (`npm run test:shared`).

Advertising integrations are allowed for lead capture,
attribution and campaigns, through official provider APIs
with server-side credentials and verified webhooks.

Do not implement payment processing or property portal
publishing yet.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
