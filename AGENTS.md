# Repository Guidelines

## Project Structure & Module Organization

This project is a Next.js App Router POS application. Production code is in `src/app/`, shared UI in `src/components/`, shared utilities in `src/lib/`, and Supabase schema migrations in `supabase/migrations/`. Keep UI data access behind Supabase RLS and server-side account administration behind authenticated Next.js API routes.

## Build, Test, and Development Commands

Use `npm ci`, `npm run dev`, `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. Supabase local development uses `supabase start` and `supabase db reset`.

## Coding Style & Naming Conventions

For UI/UX work in this repository, use the project-local [UI/UX Pro Max skill](.agents/skills/ui-ux-pro-max/SKILL.md). Read [the page/component inventory](docs/ui-ux-inventory.md) and [design system](docs/design-system.md) first. Maintain the existing semantic tokens and shared controls; apply changes to desktop and mobile routes together. This skill is installed only in this repository.

Follow the formatter and linter selected for the project, and commit their configuration with the source. Until then, use consistent indentation within each file, descriptive names, and small modules with one clear responsibility. Use `PascalCase` for types/components where the language ecosystem expects it, and `camelCase` for variables and functions; follow established framework conventions when they are added.

## Required Table Components

Before creating or changing any table, read and follow [the required table guidelines](docs/table-guidelines.md). Row-detail clicks, pagination, left filter panels, and table toolbars must use shared components; if a shared component is missing, extract or extend it in the same change before adding page-specific markup. Update the table guidelines and component reference when the shared contract changes.

## Testing Guidelines

Vitest is used for unit tests (`npm test`). Add focused unit tests with new behavior and bug fixes, and document how to run them.

For local account browser checks, use ChatGPT's connected Chrome tab controls (`@Chrome` / the Chrome extension) by default and use the Chrome profile selected by the user. Control the browser tab directly; do not automate the whole computer or native Chrome window (for example, desktop screenshots, window activation, or Alt+Tab) for browser testing. If `@Chrome` is missing from the `@` menu, enable it under Settings > Computer Use and use the profile where the ChatGPT extension is installed. Do not copy cookies, sessions, or credentials between profiles. Use Browser Use CLI only when the user explicitly asks for it or `@Chrome` is unavailable. Follow `docs/testing.md` for the two-role, read-only checks. The local test login reads `TEST_ADMIN_EMAIL`, `TEST_EMPLOYEE_EMAIL`, and `TEST_PWD` from the development environment, with `LOCAL_TEST_ADMIN_ACCOUNT`, `LOCAL_TEST_EMPLOYEE_ACCOUNT`, and `LOCAL_TEST_PASSWORD` as fallback names; never print or commit credentials.

For application changes, run lint, typecheck, unit tests, build, and the two-role `@Chrome` checks (or the documented Browser Use CLI fallback). If a check fails, fix the cause and repeat the affected checks and the full validation gate before delivery. When checks pass, automatically commit and push the intended changes to `origin/main` without waiting for a separate push request, then verify `HEAD == origin/main`. If Louis explicitly asks to push all, include all current tracked and untracked changes after checking for credentials; otherwise preserve unrelated local notes and report any that remain uncommitted.

For broad ERP/POS smoke testing and isolated management CRUD checks, use `.agents/skills/erp-system-testing/SKILL.md` and its route/CRUD matrix. Keep connected shared-data browser checks read-only.

## Commit & Pull Request Guidelines

No Git history is available to establish existing commit conventions. Use concise imperative commit subjects, optionally prefixed by scope (for example, `docs: add contributor guide`). Pull requests should explain the change and its rationale, list validation performed, link related issues when applicable, and include screenshots for user-facing changes.

## Security & Configuration

Keep credentials and machine-specific values out of version control. Provide safe example configuration with placeholder values, and document required variables when application configuration is introduced.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
