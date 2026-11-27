# SohStx PostHog integration

## Scope and privacy

PostHog is enabled only for the public landing page and public game surfaces: `/`, `/games/*`, `/Robert/*`, `/pinball/*`, `/TireShop/*`, `/island/*`, `/night-shift/*`, and `/tire-shots-rival/*`.

Health surfaces (`/apps/*`, `/personal.html`, `/clinical*`, `/vault/*`) and private development previews are explicitly excluded. Do not add analytics to those routes.

Analytics are opt-in. The PostHog SDK is not requested until the visitor accepts. Declining is persisted locally; the visitor can reopen Privacy choices to change the decision. No autocapture, session replay, form capture, text capture, user identification, email, health records, query strings, fragments, or error messages are sent. Captured events are limited to sanitized page paths, game slugs/modes, install/open actions, and error type/source path/line.

The PostHog project has IP anonymization enabled. Session recordings and autocapture are disabled in project settings as an additional safeguard.

## Runtime configuration

The Worker reads optional environment bindings:

- `POSTHOG_PROJECT_TOKEN` — PostHog project token (Cloudflare Worker secret in production).
- `POSTHOG_API_HOST` — PostHog ingestion host (Wrangler variable).

Missing configuration never blocks site delivery. On localhost, the browser helper raises an actionable configuration error; on production it remains a no-op.

For local preview, copy `.dev.vars.example` to `.dev.vars` and populate the project token. Do not commit `.dev.vars`.

For production, configure `POSTHOG_PROJECT_TOKEN` as a Cloudflare Worker secret before a separately approved deployment. The project token is a public ingestion key, not an administrative API key.

## Events

- `$pageview` — opted-in page visit with path only.
- `sohstx_game_open` — game opened from the hub.
- `sohstx_game_install_open` — game installation instructions opened.
- `sohstx_game_mode_selected` — a pool/game mode selected.
- `sohstx_game_started` — a game start control activated.
- `sohstx_frontend_error` — browser error type and same-origin source path/line, never message or stack.
- `sohstx_unhandled_rejection` — rejection type only.

## Release gate

No production secret, deployment, merge, or monetization change is performed by local integration tests. Before release, configure the Worker secret, verify the public preview with consent accepted, confirm events in PostHog, and review the privacy notice and applicable consent requirements.

## Browser regression requirements
- Node.js and Playwright 1.65.1.
- Install Playwright in the test environment or provide its location through NODE_PATH.
- Install the matching Chromium browser using Playwright.
- Start the local Wrangler server on 127.0.0.1:8787.
- Run: node --test server/analytics.test.mjs
- Run: node server/analytics-browser-smoke.cjs

## Release validation
- Server regression: 9/9 passed.
- Browser regression: 15/15 passed.
- Live stored-event privacy sample: 30/30 passed for tested properties.
- Temporary diagnostic scripts removed.
- Production deployment remains pending.
