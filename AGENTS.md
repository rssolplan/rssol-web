# Repository Guidelines

## Project Structure

The destination is `rssolplan/rssol-web`, migrated from `UNIS-RSSOL/RSSOL-FE`. Application source is present at D:\RSSOL\rssol-web after the user cloned it; P00 documents and configuration are applied locally. P00 documentation/configuration forms a local preparation commit; history transfer and push remain blocked by the security findings. Base the migration on main commit `33dbb002024e62d39fe96e976adf3068630cb4f3` and preserve Git history and other branches.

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

History migration is blocked by credential findings. See the workspace migration-prep/P00-REPORT.md and SECURITY-AUDIT.json; no credential values belong in reports. Local P00 documentation/configuration can be committed selectively, but this does not approve history transfer. This P00 task allows local file changes and security checks only: no network, clone, fetch, push, dependency installation, build, server execution, or feature changes. Do not stage or commit unless requested.

The tracked .env.development and .env.production are prepared as deletions. Keep only .env.example tracked. Api.js still has a production URL fallback; configure local VITE_API_URL and VITE_API_BASE_URL before any P01 execution. VITE_USE_MOCK is not read by the current source.
