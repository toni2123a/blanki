# Repository Guidelines

## Project Structure & Module Organization
- `frontend/`: Static website files (`index.html`, `admin.html`, `styles.css`, `app.js`, legal pages, logo assets).
  - `index.html` uses a left-side navigation structure on desktop and section anchors for the main content flow.
  - Home-page specific styling lives under `body[data-page="home"]` in `styles.css`.
- `api/`: Node.js backend (`src/server.js`) with Express, session handling, and SQLite access.
- `caddy/Caddyfile`: Reverse proxy and static file serving rules.
- `docker-compose.yml`: Service orchestration (`caddy`, `api`) and persistent volumes.
- `.env.example`: Required runtime variables; copy to `.env` for local or server setup.

## Build, Test, and Development Commands
- `docker compose up -d --build`: Build and start all services.
- `docker compose down`: Stop and remove running containers.
- `docker compose logs -f api caddy`: Tail backend and proxy logs.
- `docker compose config`: Validate merged Compose configuration.
- `node --check api/src/server.js` and `node --check frontend/app.js`: Fast syntax checks before shipping changes.

## Coding Style & Naming Conventions
- Use 2-space indentation in JavaScript, HTML, and CSS.
- Keep frontend code framework-free and modular; prefer small helper functions in `frontend/app.js`.
- Preserve the established home-page layout language (left navigation + warm color theme) unless a redesign is explicitly requested.
- API routes use lowercase REST-style paths under `/api/...` (for example `/api/appointments/request`).
- Use `camelCase` for JavaScript variables/functions, and clear, descriptive names for form fields and payload keys.
- Keep comments short and only for non-obvious behavior.

## Testing Guidelines
- No automated test framework is configured yet.
- Required minimum checks before a PR:
  - Syntax checks for backend and frontend scripts.
  - `docker compose up -d --build` succeeds without errors.
  - Manual smoke tests for `/api/health`, `/api/services`, appointment creation, and admin login/update flow.
  - Verify home-page navigation behavior on desktop and mobile breakpoints.
- When adding tests later, place API tests under `api/tests/` and name files `*.test.js`.

## Commit & Pull Request Guidelines
- This workspace currently has no reliable Git history; use **Conventional Commits** (for example `feat: add appointment status filter`).
- Keep commits focused (one logical change per commit).
- PRs should include:
  - Purpose and summary of behavior changes.
  - Config changes (`.env` keys, ports, routes).
  - Manual test evidence (commands run, endpoint checks, screenshots for UI changes).

## Security & Configuration Tips
- Never commit `.env` or real credentials.
- In production, set strong `SESSION_SECRET`, change default admin credentials, and set `SESSION_COOKIE_SECURE=true` behind HTTPS.
- Avoid port overlap by setting `CADDY_HTTP_PORT` per deployment.
