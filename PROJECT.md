---
schema_version: 2
record_type: project
project_key: "events4singles"
display_name: "Events4Singles"
classification: "client"
lifecycle_status: "active"
purpose: "An Australian directory for singles-friendly businesses, events, groups, and dating resources."
registry_entry: "D:/Config/repos.json#/repos/events4singles"
last_reviewed: "2026-12-11"
---

# Events4Singles

## Summary

Events4Singles is an Australian directory for singles-friendly businesses, events, groups, and dating resources. The active application is the `website` repository. The legacy static site is retained as a reference and must not be modified as part of active app work.

## Classification and status

- Classification: client project for Dad.
- Lifecycle: active; the site is live on Cloudflare Workers.
- Last reviewed: 2026-12-11.
- The current registry entry identifies the repo and remote, but its descriptive role still says Next.js 15 and Cloudflare Pages. The active stack and deployment target are maintained in the project source-of-truth document and `project.config.json`.

## Rules

- Read `D:\MJP22\STANDARDS.md`, `D:\MJP22\MASTER.md`, the `events4singles` entry in `D:\Config\repos.json`, this file, and the linked source-of-truth doc before project work.
- `docs/events4singles-source-of-truth.md` is the authority for project architecture, routing, data, deployment, and active decisions. Do not use retired project briefs as authority.
- Use “listings” for directory entries and “categories” for taxonomy. `analytics_events.event_type` is an analytics field and must not be renamed as a category.
- Public URLs are category-first. Database slugs use underscores; URLs use hyphens through the shared slug conversion helpers.
- Do not modify the legacy static site under `D:\Projects\Clients\Dad\Events4singles\legacy\site`.
- Advertiser data and events must be scoped to the authenticated account. Admin access requires a server-checked admin role; the local Clerk flow requires TOTP and backup codes.
- Treat credentials as secrets. Keep values in the approved credential store or secret manager. Never put them in project files, Markdown, chat, logs, or command output.
- Production deploys use the guarded process in the deployment runbook and require a clean `main` that matches `origin/main`. Do not deploy directly with raw Wrangler commands.
- For Next.js 16 changes, consult the installed Next.js docs. Keep the Cloudflare-compatible middleware packaging constraint documented in the deployment source.
- After changing source, docs, or governance, run `npm run memory:refresh` from `website`.

## Sources of truth and locations

| Subject | Canonical source |
|---|---|
| Repository path, remote, branch, registry role | `D:\Config\repos.json` → `repos.events4singles` |
| Active app configuration | `website/project.config.json` |
| Architecture, terminology, routing, data, deployment, decisions | `website/docs/events4singles-source-of-truth.md` |
| Release and operational steps | `website/docs/deployment-runbook.md` |
| Shared rules and project-record format | `D:\MJP22\STANDARDS.md` |
| Navigation to canonical machine and project sources | `D:\MJP22\MASTER.md` |
| Ports and service metadata | `D:\Config\ports.json` and `D:\Config\services.json` |
| Cloudflare account/resource metadata and credential references | `D:\Config\cloudflare.json` |
| Cloudflare secret values | Windows Credential Manager via `D:\Config\credential_store.ps1` |

## Architecture and entry points

- Next.js 16 App Router and TypeScript, deployed with OpenNext to Cloudflare Workers.
- Cloudflare D1 backs the public directory, advertiser portal, admin console, and analytics.
- Production Worker: `events4singles-v2`; D1 database: `events4singles`; bindings and IDs are in `project.config.json` and `D:\Config\cloudflare.json`.
- Public app routes live in `src/app/(public)`. Admin routes live under `src/app/admin`; advertiser routes live under `src/app/portal`; API handlers live under `src/app/api` and `src/app/admin/api`.
- Admin and advertiser identities use the same Clerk instance. App roles are stored in `advertiser_accounts.account_role`; the admin code accepts `admin` and `super_admin`. Advertisers use their own Clerk identities and advertiser accounts.
- Stripe handles advertiser checkout and billing. Eventbrite integration code is shared by admin and advertiser flows through the service documented in the source-of-truth file.

## Operations

- Local development uses the `events4singles` port entry from `D:\Config\ports.json`.
- Preferred commands: `npm run build`, `npm run cloudflare:check`, `npm run deploy:dad`, `npm run cache:purge`, and `npm run memory:refresh`.
- `npm run deploy:dad` performs the guarded build, Cloudflare build, smoke checks, and Worker deploy. The guard requires clean `main` synchronized with `origin/main`.
- D1 migrations and remote backups follow `docs/deployment-runbook.md`; keep generated backups outside Git.

## Configuration, credentials, and access

- Cloudflare project credential reference: `cloudflare.project.events4singles.production` in Windows Credential Manager. The Dad account ID is read from `D:\Config\cloudflare.json`.
- The Clerk production secret is configured on the Cloudflare Worker. Never retrieve or publish its value. Clerk Dashboard settings are managed in the Events4Singles production instance.
- The local admin migration uses Clerk sign-in, a D1 admin role lookup, and TOTP plus backup-code checks. Production still needs the migration deployed and the Clerk production MFA methods enabled. Do not enable instance-wide “Require MFA” unless advertiser MFA is intentionally required too.
- Stripe secrets and payment configuration are managed through the approved runtime secret store, not this file.

## Data and retention

- D1 stores directory listings and profiles, advertiser accounts, events, banners, billing state, integration configuration, moderation state, and analytics events.
- Advertiser account ownership is linked by Clerk user ID and enforced in server-side queries.
- The project source documents privacy and data-use behavior. A complete retention and deletion schedule is not recorded in the current project sources.

## Decisions

- The `website` repository and its source-of-truth document supersede the legacy static site and retired Next.js/Pages briefs.
- D1 is the shared source of truth for application roles and account ownership; the Clerk identity authenticates the user.
- Admin MFA is enforced by the application for admin roles only, while Clerk’s instance-wide requirement remains off for advertisers.
- Production deployments are made from a reviewed, committed, pushed `main` through the guarded deploy command.

## Current work

- Public site and Worker are live.
- Advertiser Clerk sign-in is live. The production admin login still shows the old password screen because the local Clerk admin migration has not been deployed.
- Local Clerk admin code and MFA gates build successfully. Clerk Dashboard TOTP and backup-code settings, admin enrollment, and post-deploy login verification remain outstanding.
- Phase 1, D1 migration, and phases A–E are complete. Portal and payments, events/features, and launch validation remain in progress or pending; see the source-of-truth document for current work items.

## Related documents

- [Events4Singles source of truth](docs/events4singles-source-of-truth.md)
- [Deployment runbook](docs/deployment-runbook.md)
- [Project configuration registry](project.config.json)