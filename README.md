# Peer Borrow

A shared ledger for money between friends: who lent what, who paid it back, and what is still owed, kept on paper-styled notes that both sides agree on.

![The Peer Borrow ledger on a busy day: a balance note, a repayment waiting to be confirmed, the Yellow Pages friends strip and the recent entries list](docs/screenshots/01-ledger-busy-day.png)

## What it does

- **Balance at a glance.** A sticky note shows what your friends owe you, with the totals lent out and borrowed, and you can swipe through further notes.
- **Entries both sides confirm.** When a friend records a repayment, you get a slip to mark "Sounds right" or "Not right" before it counts.
- **Partial repayments.** Each entry tracks how much is left, including amounts still pending confirmation.
- **Yellow Pages for friends.** Connect peers by invite link, browse them A to Z and open each one's calling card.
- **Recent activity.** A paged list of entries, filterable by lent, borrowed and paid back.
- **Try it without an account.** `/try` runs the whole app against an in-browser mock backend, with no sign-up.
- **Sign-in.** Email accounts, plus Google OAuth behind a feature flag.
- **Light and dark themes**, and English and German translations.


## Stack

TanStack Start (React, Vite) on Cloudflare Workers, Postgres on Neon through Drizzle, Tailwind and shadcn/ui, Paraglide for i18n, and Biome, Vitest and Playwright for checks.

## Local setup

Needs Node 22 or newer and pnpm.

```bash
pnpm install
cp .env.example .env
```

1. **Database.** Put a Neon connection string in `DATABASE_URL` in `.env`. The app uses Neon's HTTP driver, so a plain local Postgres will not work. If you leave it empty, the Neon Launchpad plugin creates a throwaway database and fills it in the first time you run `pnpm dev`.
2. **Schema.** Apply the migrations:

   ```bash
   pnpm db:migrate
   ```

3. **Demo data (optional).** `pnpm db:seed` adds sample users and entries; sign in as `@alex` with `password123`.
4. **Run.**

   ```bash
   pnpm dev
   ```

   The app is at http://localhost:3000. Open `/try` to use it with no database at all.

The auth flags in `.env.example` default to password sign-in on and Google off, which is right for local work.

### Checks

```bash
pnpm check        # Biome lint and format
pnpm typecheck
pnpm test         # unit tests
```

`pnpm test:integration` and `pnpm test:e2e` need `TEST_DATABASE_URL` pointing at a separate test database (a Neon test branch works); they refuse to run against `DATABASE_URL` unless you set `ALLOW_DEFAULT_DB_FOR_TESTS=1`.

Without a Neon branch, use the throwaway database CI uses (Docker needed): plain Postgres behind a local Neon HTTP proxy.

```sh
docker compose -f docker-compose.test.yml up -d --wait
export TEST_DATABASE_URL=postgresql://peerborrow:peerborrow_test_password@db.localtest.me:5432/peer_borrow_test
export NEON_FETCH_ENDPOINT=http://127.0.0.1:4444/sql
```

For `pnpm test:e2e`, also put `DATABASE_URL` (same value) and `NEON_FETCH_ENDPOINT` in `.env`, because the dev server reads its variables from there.

After changing `src/orm/schema.ts`, run `pnpm db:generate` to write a new migration, then `pnpm db:migrate`.

## Frontend-only demo build

`pnpm build:demo` makes a static bundle in `dist-demo/` with no backend: no
Cloudflare worker, no database, no environment variables. It runs entirely on
the in-browser "Try it out" sandbox.

```sh
pnpm build:demo     # writes dist-demo/
pnpm preview:demo   # serves it at http://localhost:4173/
```

In this build the landing page only offers "Try it out", and `/login`,
`/signup`, `/app/*` and `/invite/*` redirect into `/try`. Upload `dist-demo/`
to any static host at the site root. It includes `404.html` and `_redirects`
so deep links fall back to the single-page shell.

To serve it below the site root, build and preview with `DEMO_BASE_PATH` set
to that path, for example `DEMO_BASE_PATH=my-repo pnpm build:demo`.

### GitHub Pages

`.github/workflows/pages.yml` builds this demo and publishes it on every push
to `master` (or by hand from the Actions tab). To switch it on, open the
repository's Settings, then Pages, and set Source to "GitHub Actions". The
workflow picks up the base path itself, so it works both at
`https://<user>.github.io/<repo>/` and on a custom domain.

## Server setup (Cloudflare Workers)

1. **Database.** Create a production Neon database and apply the migrations to it:

   ```bash
   DATABASE_URL="<production connection string>" pnpm db:migrate
   ```

2. **Worker name.** Set `name` in `wrangler.jsonc` (it still has the template value `tanstack-start-app`).
3. **Log in.** `pnpm wrangler login`
4. **Secrets and settings.** Set each with `pnpm wrangler secret put <NAME>`:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | production Neon connection string |
   | `APP_URL` | the site's public origin, for example `https://peer-borrow.example.com` |
   | `AUTH_PASSWORD_ENABLED` | `true` or `false` |
   | `AUTH_GOOGLE_ENABLED` | `true` to turn on Google sign-in |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | only when Google sign-in is on |

   For Google sign-in, add `<APP_URL>/api/auth/google/callback` as an authorized redirect URI on the OAuth client in Google Cloud Console.

5. **Deploy.**

   ```bash
   pnpm run deploy
   ```

   This builds and runs `wrangler deploy`. Use `pnpm run deploy`, not `pnpm deploy`, which is a different built-in pnpm command.

To ship a later schema change, run the migration against production first, then deploy.
