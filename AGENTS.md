# Repository Guidelines

## Project Structure & Module Organization

This project is a Next.js App Router POS application. Production code is in `src/app/`, shared UI in `src/components/`, shared utilities in `src/lib/`, and Supabase schema migrations in `supabase/migrations/`. Keep UI data access behind Supabase RLS and server-side account administration behind authenticated Next.js API routes.

## Build, Test, and Development Commands

Use `npm ci`, `npm run dev`, `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. Supabase local development uses `supabase start` and `supabase db reset`.

## Coding Style & Naming Conventions

Follow the formatter and linter selected for the project, and commit their configuration with the source. Until then, use consistent indentation within each file, descriptive names, and small modules with one clear responsibility. Use `PascalCase` for types/components where the language ecosystem expects it, and `camelCase` for variables and functions; follow established framework conventions when they are added.

## Testing Guidelines

Vitest is used for unit tests (`npm test`). Add focused unit tests with new behavior and bug fixes, and document how to run them.

For local account browser checks, use Playwright against the local app with `LOCAL_TEST_ADMIN_ACCOUNT`, `LOCAL_TEST_EMPLOYEE_ACCOUNT`, and the shared `LOCAL_TEST_PASSWORD` from `.env.local`. Keep the flow read-only and follow `docs/testing.md`; never print or commit credentials. Check both roles and their route permissions.

For application changes, run lint, typecheck, unit tests, build, and the two-role Playwright checks. If a check fails, fix the cause and repeat the affected checks and the full validation gate before delivery. When checks pass, push the intended commit to `origin/main`, then verify `HEAD == origin/main`; preserve unrelated local notes and report any that remain uncommitted.

## Commit & Pull Request Guidelines

No Git history is available to establish existing commit conventions. Use concise imperative commit subjects, optionally prefixed by scope (for example, `docs: add contributor guide`). Pull requests should explain the change and its rationale, list validation performed, link related issues when applicable, and include screenshots for user-facing changes.

## Security & Configuration

Keep credentials and machine-specific values out of version control. Provide safe example configuration with placeholder values, and document required variables when application configuration is introduced.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
