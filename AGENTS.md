# Repository Guidelines

## Project Structure & Module Organization

This project is a Next.js App Router POS application. Production code is in `src/app/`, shared UI in `src/components/`, shared utilities in `src/lib/`, and Supabase schema migrations in `supabase/migrations/`. Keep UI data access behind Supabase RLS and server-side account administration behind authenticated Next.js API routes.

## Build, Test, and Development Commands

Use `npm ci`, `npm run dev`, `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`. Supabase local development uses `supabase start` and `supabase db reset`.

## Coding Style & Naming Conventions

Follow the formatter and linter selected for the project, and commit their configuration with the source. Until then, use consistent indentation within each file, descriptive names, and small modules with one clear responsibility. Use `PascalCase` for types/components where the language ecosystem expects it, and `camelCase` for variables and functions; follow established framework conventions when they are added.

## Testing Guidelines

There is no test framework or coverage requirement yet. Add tests with new behavior and bug fixes once the stack is selected. Name tests after the unit or behavior they cover (for example, `auth.test.ts`) and document the command that runs them.

## Commit & Pull Request Guidelines

No Git history is available to establish existing commit conventions. Use concise imperative commit subjects, optionally prefixed by scope (for example, `docs: add contributor guide`). Pull requests should explain the change and its rationale, list validation performed, link related issues when applicable, and include screenshots for user-facing changes.

## Security & Configuration

Keep credentials and machine-specific values out of version control. Provide safe example configuration with placeholder values, and document required variables when application configuration is introduced.
