# Events4Singles Deployment Runbook

## Source Of Truth

GitHub `main` is the source of truth. Cloudflare production must only be deployed from a clean, pushed `main` commit.

## Standard Release

Project keyword: **Release** means save the intended work, push it to GitHub, then deploy through the locked process. If Matt says "release this", "make this live", or "ship it", do the full sequence instead of asking him to name every command.

1. Work on a branch.
2. Run local checks.
3. Commit the source changes.
4. Push the branch and review.
5. Merge to `main`.
6. On a clean local `main`, run:

```powershell
npm run deploy:dad
```

The deploy script refuses to run unless:

- the current branch is `main`
- there are no uncommitted changes
- local `main` exactly matches `origin/main`
- build and admin smoke checks pass

When `E2E_BASE_URL` is not set, the deploy script prepares a synthetic local D1 smoke database and runs anonymous admin access checks against a local dev server. A development-only mode skips Clerk middleware for admin routes and makes admin identity resolution return no user; it cannot grant access and is disabled when `NODE_ENV` is `production`.

The same smoke suite checks that unauthenticated admin pages redirect to `/admin/login` and admin APIs return `401`. The authenticated admin UI checks remain available when `E2E_ADMIN_STORAGE_STATE` points to a local Playwright storage-state file for a Clerk test admin. Keep that file outside Git and use a dedicated Clerk Development instance; never use production session state for local smoke tests.

The deploy script prepares the synthetic local D1 smoke database with:

```powershell
npm run d1:prepare:local-smoke
```

This schema mirrors the production D1 table structure and inserts only synthetic smoke-test rows. Do not use production data for local smoke setup.

If another session is already using the default local smoke port `10400`, choose another port without setting `E2E_BASE_URL`:

```powershell
$env:E2E_LOCAL_PORT = "10401"
npm run deploy:dad
```

Leaving `E2E_BASE_URL` unset lets Playwright start and stop the local server itself, and still keeps the local D1 preparation inside the deploy script.

## Cloudflare

Use only the central Dad account metadata and the project credential:

```powershell
cloudflare.project.events4singles.production
D:\Config\cloudflare.json → accounts.dad.account_id
```

Do not use browser login state as the deployment authority. Do not deploy with plain `wrangler deploy` from a dirty workspace.

## D1 Migrations

Every schema change needs a committed migration file. Apply locally first, then apply remotely only as part of a release checkpoint.

Before remote migration work, export the remote D1 database through the approved project helper, which reads its token from Windows Credential Manager and injects it only for the child process. Keep the resulting SQL backup out of Git.

## Generated Files

Do not commit OpenNext output, Playwright reports, test results, local logs, or temporary stylesheet snapshots.
