# Repository Guidelines

## Project Structure

The destination is `rssolplan/rssol-web`, migrated from `UNIS-RSSOL/RSSOL-FE`. Application source is present at D:\RSSOL\rssol-web after the user cloned it; P00 documents and configuration are applied locally. P00 preparation commits preserve the original history. After credential cleanup, the user authorized pushing main to the private destination. Base the migration on main commit `33dbb002024e62d39fe96e976adf3068630cb4f3` and preserve Git history and other branches.

The source uses React and Vite. Screens belong in `src/pages/`, reusable UI in `src/components/`, and API calls in `src/services/`. Shared logic lives in `src/hooks/` and `src/utils/`. Assets live in `src/assets/` and `public/`.

## Development Commands

For P01, after configuring fresh local settings, use `npm ci` with the existing lockfile. `npm run dev` starts Vite; `npm run lint` runs ESLint. `npm run build` creates production assets, and `npm run preview` serves the build locally. P00 does not execute builds or full functional verification; those belong to P01.

## Style and Naming

Follow the existing component and service names. Prettier specifies two spaces, single quotes, semicolons, trailing commas, and an 80-character width. Keep React components in PascalCase and hooks prefixed with `use`. Avoid unrelated formatting changes.

## Validation and Contributions

No automated test script is defined in package.json. Do not invent `npm test` or a coverage requirement. Document checks actually performed and clearly identify deferred checks. Existing commits use descriptive Korean messages without a consistent prefix. Use concise, specific messages. Pull requests should state scope, affected paths, validation, and outstanding migration work; include screenshots when later UI changes warrant them.

## P00 Constraints

Do not modify original repositories, application behavior, UI, or dependencies. Never copy production secrets or force-push. Keep local environment files untracked; Vite variables are public browser configuration. Scan every migrated ref and its history for secrets and large files before pushing. Stop migration on secret findings without printing values. Disable automatic deployments and verify external integrations before the first push.

## Current Local Security Status

The user confirmed replacement of the JWT signing secret and Redis password. Historical JWTs are expired. Local scans found no reused historical secret in current files; actual server rotation remains unverified. Preserve the original Git history. Do not print or copy credential values.

The user authorized preparation commits and normal push of main to the verified rssolplan origin. Do not push to legacy, force-push, mirror-push, rewrite history, enable deployment, install dependencies, build, or run the apps during this task. Other branches remain separately preserved locally.

Before the initial push on 2026-12-02, both target repositories were private with Actions disabled and no repository webhooks. The only organization GitHub App was chatgpt-codex-connector. Third-party service settings were not directly queried.

The legacy .env.development and .env.production were removed from main; history and other branches are preserved. Keep only .env.example tracked. Configure local VITE_API_URL and VITE_API_BASE_URL before P01 execution because Api.js retains its original API fallback.
